"""Motor de valoración por comparables (enfoque de mercado / CMA) con riesgo e inversión.

Flujo:
1. Comparables cercanos -> valor de mercado (`estimate`, `low`, `high`).
2. Riesgo geológico y seguridad del punto -> descuento combinado -> precio de compra recomendado.
3. Plusvalía del sector a un horizonte -> precio de venta estimado.
4. Análisis de inversión: costos, utilidad neta, retorno anualizado vs. retorno exigido -> veredicto.

La estimación es explicable: cada ajuste se muestra con su factor e impacto porcentual.
"""

from __future__ import annotations

import math
import unicodedata
from datetime import date, datetime, timezone
from statistics import median, pstdev
from typing import TYPE_CHECKING, Any

from ..models import City, Property, Sector

if TYPE_CHECKING:  # pragma: no cover
    from ..models import RiskZone

SQFT_TO_M2 = 0.09290304
AREA_ELASTICITY = 0.92
LAND_AREA_ELASTICITY = 0.90
MIN_COMPS = 4
MAX_COMPS_RETURNED = 12

CONDITION_FACTOR = {"excelente": 1.08, "bueno": 1.0, "regular": 0.90, "malo": 0.78}
PAINT_FACTOR = {"recien_pintada": 1.035, "buena": 1.0, "requiere_pintura": 0.945}
BATHROOM_FACTOR = {"remodelados": 1.05, "buenos": 1.0, "regulares": 0.93}

CONDITION_LABEL = {"excelente": "Excelente", "bueno": "Bueno", "regular": "Regular", "malo": "Malo"}
PAINT_LABEL = {"recien_pintada": "Recién pintada", "buena": "Buena", "requiere_pintura": "Requiere pintura"}
BATHROOM_LABEL = {"remodelados": "Remodelados", "buenos": "Buenos", "regulares": "Regulares"}

TYPE_LABEL = {
    "apartamento": "Apartamento",
    "apartaestudio": "Apartaestudio",
    "casa": "Casa",
    "lote": "Lote",
    "single_family": "Single family",
    "condo": "Condo",
    "townhouse": "Townhouse",
}
TYPE_GROUP = {
    "apartamento": "apartamento",
    "apartaestudio": "apartamento",
    "condo": "apartamento",
    "casa": "casa",
    "single_family": "casa",
    "townhouse": "casa",
    "lote": "lote",
}

# (coeficiente, mínimo, máximo) para atributos expresados como diferencia de conteo
COUNT_COEFFS = {
    "rooms": (0.035, 0.72, 1.35),
    "bathrooms": (0.045, 0.75, 1.35),
    "parking": (0.035, 0.80, 1.25),
    "floors": (0.015, 0.85, 1.20),
}
STRATUM_COEFF = 0.02
PATIO_FACTOR = 1.035

METHODOLOGY = (
    "Enfoque de comparación de mercado (CMA) con ajuste por riesgo: se toman publicaciones activas dentro de un radio, "
    "se ajusta el precio por m² de cada comparable según las características del inmueble y se pondera por cercanía, "
    "similitud de área y vigencia. Luego se aplican los descuentos por riesgo geológico y seguridad del sector para obtener "
    "el precio de compra recomendado, y se proyecta el precio de venta con la plusvalía del sector menos los costos de "
    "transacción. El resultado es un avalúo referencial, no un avalúo oficial ni una recomendación de inversión personalizada."
)


# ----------------------------------------------------------------------------- utilidades
def normalize_text(value: str | None) -> str:
    if not value:
        return ""
    decomposed = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch)).strip().lower()


def group_of(property_type: str) -> str:
    return TYPE_GROUP.get(property_type, "apartamento")


def type_label(property_type: str) -> str:
    return TYPE_LABEL.get(property_type, property_type.replace("_", " ").capitalize())


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    earth_radius = 6_371_000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * earth_radius * math.asin(min(1.0, math.sqrt(a)))


def area_to_local(area_m2: float, city: City) -> float:
    return area_m2 / SQFT_TO_M2 if city.area_unit == "sqft" else area_m2


def area_to_m2(area_local: float, city: City) -> float:
    return area_local * SQFT_TO_M2 if city.area_unit == "sqft" else area_local


def price_per_local_unit(price_per_m2: float, city: City) -> float:
    return price_per_m2 * SQFT_TO_M2 if city.area_unit == "sqft" else price_per_m2


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def age_factor(age: int | float) -> float:
    return 0.70 + 0.30 * math.exp(-max(float(age), 0.0) / 35.0)


def round_to(value: float, step: float) -> float:
    return float(math.floor(value / step + 0.5) * step)


def _rounding_steps(currency: str) -> tuple[float, float]:
    if currency == "COP":
        return 100_000.0, 1_000.0
    return 1_000.0, 5.0


def _money(value: float, currency: str) -> str:
    if currency == "COP":
        return "$ " + f"{round(value):,.0f}".replace(",", ".")
    return "$" + f"{round(value):,.0f}"


def weighted_quantile(values: list[float], weights: list[float], q: float) -> float:
    pairs = sorted(zip(values, weights), key=lambda item: item[0])
    total = sum(w for _, w in pairs)
    if total <= 0:
        return median(values)
    target = q * total
    cumulative = 0.0
    for value, weight in pairs:
        cumulative += weight
        if cumulative >= target:
            return value
    return pairs[-1][0]


def weighted_mean(values: list[float], weights: list[float]) -> float:
    total = sum(weights)
    if total <= 0:
        return sum(values) / len(values)
    return sum(v * w for v, w in zip(values, weights)) / total


def find_nearest_sector(sectors: list[Sector], lat: float, lng: float, max_km: float | None = None) -> Sector | None:
    best: Sector | None = None
    best_dist = float("inf")
    for sector in sectors:
        dist = haversine_m(lat, lng, sector.center_lat, sector.center_lng)
        if dist < best_dist:
            best, best_dist = sector, dist
    if best is None:
        return None
    if max_km is not None and best_dist > max_km * 1000:
        return None
    return best


# ----------------------------------------------------------------------------- ajustes
def _comparable_adjustment(subject: dict[str, Any], comp: Property, include_stratum: bool) -> dict[str, float]:
    """Factores que llevan el precio del comparable al inmueble sujeto."""
    if group_of(subject["property_type"]) == "lote":
        # Un lote solo se ajusta por área (y ubicación/riesgo a nivel de cartera de comparables).
        return {"area": (subject["area_m2"] / comp.area_m2) ** (LAND_AREA_ELASTICITY - 1)}

    factors: dict[str, float] = {}
    factors["area"] = (subject["area_m2"] / comp.area_m2) ** (AREA_ELASTICITY - 1)
    for key, (coeff, low, high) in COUNT_COEFFS.items():
        factors[key] = clamp(1 + coeff * (subject[key] - getattr(comp, key)), low, high)
    factors["condition"] = CONDITION_FACTOR[subject["condition"]] / CONDITION_FACTOR.get(comp.condition, 1.0)
    factors["paint"] = PAINT_FACTOR[subject["paint"]] / PAINT_FACTOR.get(comp.paint, 1.0)
    factors["bathroom_condition"] = BATHROOM_FACTOR[subject["bathroom_condition"]] / BATHROOM_FACTOR.get(
        comp.bathroom_condition, 1.0
    )
    factors["age"] = age_factor(subject["age_years"]) / age_factor(comp.age_years)
    factors["patio"] = (PATIO_FACTOR if subject["patio"] else 1.0) / (PATIO_FACTOR if comp.patio else 1.0)
    if include_stratum and comp.stratum is not None:
        factors["stratum"] = clamp(1 + STRATUM_COEFF * (subject["stratum"] - comp.stratum), 0.85, 1.15)
    return factors


def _breakdown(
    subject: dict[str, Any],
    city: City,
    used: list[tuple[Property, float, float, float]],
    include_stratum: bool,
) -> list[dict[str, Any]]:
    """Explica los ajustes de atributos frente al comparable promedio ponderado."""
    weights = [item[1] for item in used]
    comps = [item[0] for item in used]
    n = len(comps)
    avg = lambda fn: sum(w * fn(c) for c, w in zip(comps, weights)) / sum(weights) if n else 0.0

    area_unit = "ft²" if city.area_unit == "sqft" else "m²"
    subj_area_local = subject["area_local"]
    is_lot = group_of(subject["property_type"]) == "lote"

    avg_area = avg(lambda c: c.area_m2)
    area_item = {
        "key": "area",
        "label": "Área del lote / tamaño" if is_lot else "Área / tamaño",
        "factor": 1.0,
        "impact_pct": 0.0,
        "detail": "",
    }
    if is_lot:
        area_factor = (subject["area_m2"] / avg_area) ** (LAND_AREA_ELASTICITY - 1) if avg_area else 1.0
        area_item.update(
            {
                "factor": round(area_factor, 4),
                "impact_pct": round((area_factor - 1) * 100, 1),
                "detail": (
                    f"{subj_area_local:,.0f} {area_unit} vs. promedio {area_to_local(avg_area, city):,.0f} {area_unit}"
                ).replace(",", "."),
            }
        )
        return [area_item]

    area_factor = (subject["area_m2"] / avg_area) ** (AREA_ELASTICITY - 1) if avg_area else 1.0
    area_item.update(
        {
            "factor": round(area_factor, 4),
            "impact_pct": round((area_factor - 1) * 100, 1),
            "detail": (
                f"{subj_area_local:,.0f} {area_unit} vs. promedio {area_to_local(avg_area, city):,.0f} {area_unit}"
            ).replace(",", "."),
        }
    )

    def count_item(key: str, label: str, unit: str = "") -> dict[str, Any]:
        coeff, low, high = COUNT_COEFFS[key]
        avg_val = avg(lambda c: getattr(c, key))
        factor = clamp(1 + coeff * (subject[key] - avg_val), low, high)
        return {
            "key": key,
            "label": label,
            "factor": round(factor, 4),
            "impact_pct": round((factor - 1) * 100, 1),
            "detail": f"{subject[key]:g}{unit} vs. promedio de comparables {avg_val:.1f}{unit}",
        }

    items: list[dict[str, Any]] = [
        area_item,
        count_item("rooms", "Habitaciones"),
        count_item("bathrooms", "Baños"),
        count_item("parking", "Parqueaderos"),
        count_item("floors", "Pisos / niveles"),
    ]

    items.append(
        {
            "key": "age",
            "label": "Antigüedad",
            "factor": round(age_factor(subject["age_years"]) / avg(lambda c: age_factor(c.age_years)), 4),
            "impact_pct": round((age_factor(subject["age_years"]) / avg(lambda c: age_factor(c.age_years)) - 1) * 100, 1),
            "detail": f"{subject['age_years']} años vs. promedio {avg(lambda c: c.age_years):.0f} años",
        }
    )

    for key, label, table, avg_fn in (
        ("condition", "Estado general", CONDITION_FACTOR, lambda c: c.condition),
        ("paint", "Pintura", PAINT_FACTOR, lambda c: c.paint),
        ("bathroom_condition", "Estado de baños", BATHROOM_FACTOR, lambda c: c.bathroom_condition),
    ):
        avg_comp_factor = avg(lambda c, fn=avg_fn, t=table: t.get(fn(c), 1.0))
        factor = table[subject[key]] / avg_comp_factor if avg_comp_factor else 1.0
        items.append(
            {
                "key": key,
                "label": label,
                "factor": round(factor, 4),
                "impact_pct": round((factor - 1) * 100, 1),
                "detail": f"Sujeto: {subject[key].replace('_', ' ')} vs. promedio de comparables",
            }
        )

    avg_patio_factor = avg(lambda c: PATIO_FACTOR if c.patio else 1.0)
    patio_factor = (PATIO_FACTOR if subject["patio"] else 1.0) / avg_patio_factor if avg_patio_factor else 1.0
    patio_share = avg(lambda c: 1.0 if c.patio else 0.0) * 100
    items.append(
        {
            "key": "patio",
            "label": "Patio / terraza",
            "factor": round(patio_factor, 4),
            "impact_pct": round((patio_factor - 1) * 100, 1),
            "detail": f"Sujeto: {'con patio' if subject['patio'] else 'sin patio'} · comparables con patio: {patio_share:.0f}%",
        }
    )

    if include_stratum:
        avg_stratum = avg(lambda c: c.stratum if c.stratum is not None else (subject["stratum"] or 4))
        factor = clamp(1 + STRATUM_COEFF * (subject["stratum"] - avg_stratum), 0.85, 1.15)
        items.append(
            {
                "key": "stratum",
                "label": "Estrato",
                "factor": round(factor, 4),
                "impact_pct": round((factor - 1) * 100, 1),
                "detail": f"Estrato {subject['stratum']} vs. promedio {avg_stratum:.1f}",
            }
        )

    return items


def _risk_breakdown_item(key: str, label: str, component: dict[str, Any]) -> dict[str, Any]:
    factor = 1.0 - float(component["discount_pct"]) / 100.0
    tag = component.get("security_level_label") if component["kind"] == "security" else component.get("level_label")
    return {
        "key": key,
        "label": label,
        "factor": round(factor, 4),
        "impact_pct": round((factor - 1) * 100, 1),
        "detail": f"{tag or component.get('level_label', '')} · {component['zone_name']}",
    }


# ----------------------------------------------------------------------------- inversión
def analyze_investment(
    *,
    purchase_price: float,
    recommended_price: float,
    sale_price: float,
    horizon_years: int,
    annual_appreciation: float,
    buy_cost: float,
    sell_cost: float,
    required_return: float,
    currency: str,
    sector_name: str,
    risk_level: str,
    risk_level_label: str,
    step_total: float,
    renovation_total: float = 0.0,
) -> dict[str, Any]:
    """Analiza el negocio de compra-venta para un precio de compra final y adecuaciones dadas.

    `sale_price` es el precio de venta esperado al horizonte y no depende de lo que se pague hoy.
    `renovation_total` son las compras/adecuaciones que se suman a la inversión total.
    El veredicto compara el retorno anualizado (después de costos y adecuaciones) contra `required_return`.
    """
    horizon = max(1, int(horizon_years))
    horizon_label = "año" if horizon == 1 else "años"
    renovation_total = max(0.0, float(renovation_total or 0.0))
    total_investment = purchase_price * (1.0 + buy_cost) + renovation_total
    sale_costs = sale_price * sell_cost
    net_sale_proceeds = sale_price - sale_costs
    net_profit = net_sale_proceeds - total_investment
    total_return = net_profit / total_investment if total_investment > 0 else 0.0
    annualized_return = (1.0 + total_return) ** (1.0 / horizon) - 1.0 if total_return > -1.0 else -1.0
    spread = annualized_return - required_return
    break_even_purchase = (
        max(0.0, (net_sale_proceeds - renovation_total) / (1.0 + buy_cost)) if (1.0 + buy_cost) > 0 else purchase_price
    )
    price_vs_recommended = (purchase_price / recommended_price - 1.0) if recommended_price > 0 else 0.0

    if spread >= 0.0:
        verdict = "comprar"
        if risk_level == "alto":
            verdict_label = "Buen negocio, pero con riesgo alto"
            recommended_action = (
                "Los números respaldan la compra a este precio, aunque el riesgo es alto: verifica el riesgo con un experto "
                "y mantén un margen de seguridad."
            )
        else:
            verdict_label = "Buen negocio: comprar"
            recommended_action = "Los números respaldan la compra a este precio (o por debajo)."
    elif spread >= -0.02:
        verdict = "cautela"
        verdict_label = "Negocio ajustado: comprar con cautela"
        recommended_action = "Solo tiene sentido si se negocia por debajo de este precio o si mejoran las condiciones del inmueble."
    else:
        verdict = "no_comprar"
        verdict_label = "No recomendado: no comprar para este horizonte"
        recommended_action = "El retorno esperado no compensa el riesgo y los costos de transacción en el horizonte elegido."

    risk_hint = ""
    if risk_level == "alto":
        risk_hint = " El riesgo de la ubicación es alto; el retorno exigido incluye una prima adicional."

    renovation_phrase = (
        f" (compra + costos de cierre + {_money(renovation_total, currency)} en adecuaciones)"
        if renovation_total > 0
        else ""
    )
    summary_text = (
        f"Con un precio final de compra de {_money(purchase_price, currency)}, un horizonte de {horizon} {horizon_label} "
        f"y una plusvalía anual esperada de {annual_appreciation * 100:.1f}%, el precio de venta estimado es {_money(sale_price, currency)}. "
        f"Tras costos de compra ({buy_cost * 100:.1f}%), venta ({sell_cost * 100:.1f}%)"
        + (f" y {_money(renovation_total, currency)} en adecuaciones" if renovation_total > 0 else "")
        + f", la utilidad neta sería {_money(net_profit, currency)} sobre una inversión total de {_money(total_investment, currency)}{renovation_phrase} "
        f"({annualized_return * 100:.1f}% anualizado, frente a un retorno exigido de {required_return * 100:.1f}%).{risk_hint}"
    )
    reasons = [
        (
            f"Precio final de compra: {_money(purchase_price, currency)} "
            f"({price_vs_recommended * 100:+.1f}% frente al precio recomendado de {_money(recommended_price, currency)})."
        ),
        f"Plusvalía anual esperada del sector ({sector_name}): {annual_appreciation * 100:.1f}% durante {horizon} {horizon_label}.",
        f"Costos de transacción estimados: compra {buy_cost * 100:.1f}% y venta {sell_cost * 100:.1f}%.",
    ]
    if renovation_total > 0:
        reasons.append(f"Adecuaciones y compras incluidas en la inversión: {_money(renovation_total, currency)}.")
    reasons += [
        (
            f"Retorno anualizado esperado {annualized_return * 100:.1f}% frente a un retorno exigido de "
            f"{required_return * 100:.1f}% (brecha {spread * 100:+.1f} puntos porcentuales)."
        ),
        f"Precio de compra máximo para no perder dinero en el horizonte: {_money(break_even_purchase, currency)}.",
    ]
    return {
        "horizon_years": horizon,
        "annual_appreciation_pct": round(annual_appreciation * 100, 2),
        "buy_cost_pct": round(buy_cost * 100, 2),
        "sell_cost_pct": round(sell_cost * 100, 2),
        "recommended_purchase_price": round_to(recommended_price, step_total),
        "purchase_price": purchase_price,
        "price_vs_recommended_pct": round(price_vs_recommended * 100, 2),
        "renovation_total": round(renovation_total, 2),
        "total_investment": round(total_investment, 2),
        "sale_price": sale_price,
        "sale_costs": round(sale_costs, 2),
        "net_sale_proceeds": round(net_sale_proceeds, 2),
        "net_profit": round(net_profit, 2),
        "total_return_pct": round(total_return * 100, 2),
        "annualized_return_pct": round(annualized_return * 100, 2),
        "required_return_pct": round(required_return * 100, 2),
        "spread_pp": round(spread * 100, 2),
        "break_even_purchase_price": round_to(break_even_purchase, step_total),
        "verdict": verdict,
        "verdict_label": verdict_label,
        "recommended_action": recommended_action,
        "summary": summary_text,
        "reasons": reasons,
        "risk_level": risk_level,
        "risk_level_label": risk_level_label,
    }


def analyze_realized_sale(
    *,
    purchase_price: float,
    recommended_price: float,
    sale_price: float,
    estimated_sale_price: float,
    estimated_net_profit: float,
    renovation_total: float,
    buy_cost: float,
    sell_cost: float,
    purchased_at: date | None,
    sold_at: date,
    currency: str,
    step_total: float,
) -> dict[str, Any]:
    """Calcula el resultado real de una venta (utilidad y retorno realizados).

    Usa el precio final de compra fijado al comprar, las adecuaciones registradas, el precio
    real de venta y los costos de transacción. El retorno anualizado usa los días de tenencia.
    """
    purchase_price = max(0.0, round_to(float(purchase_price), step_total))
    sale_price = round_to(max(float(sale_price), step_total), step_total)
    renovation_total = max(0.0, float(renovation_total or 0.0))
    total_investment = purchase_price * (1.0 + buy_cost) + renovation_total
    sale_costs = sale_price * sell_cost
    net_sale_proceeds = sale_price - sale_costs
    net_profit = net_sale_proceeds - total_investment
    total_return = net_profit / total_investment if total_investment > 0 else 0.0
    holding_days = max((sold_at - purchased_at).days, 0) if purchased_at is not None else 0
    annualized = None
    if holding_days > 0 and total_return > -1.0:
        annualized = (1.0 + total_return) ** (365.0 / holding_days) - 1.0
    sale_vs_estimated = ((sale_price / estimated_sale_price - 1.0) * 100.0) if estimated_sale_price > 0 else 0.0
    return {
        "currency": currency,
        "purchase_price": purchase_price,
        "recommended_purchase_price": round_to(recommended_price, step_total),
        "renovation_total": round(renovation_total, 2),
        "buy_cost_pct": round(buy_cost * 100, 2),
        "sell_cost_pct": round(sell_cost * 100, 2),
        "total_investment": round(total_investment, 2),
        "sale_price": sale_price,
        "sale_costs": round(sale_costs, 2),
        "net_sale_proceeds": round(net_sale_proceeds, 2),
        "net_profit": round(net_profit, 2),
        "roi_pct": round(total_return * 100.0, 2),
        "annualized_return_pct": round(annualized * 100.0, 2) if annualized is not None else None,
        "holding_days": holding_days,
        "purchased_at": purchased_at.isoformat() if purchased_at is not None else None,
        "sold_at": sold_at.isoformat(),
        "estimated_sale_price": round(estimated_sale_price, 2),
        "estimated_net_profit": round(estimated_net_profit, 2),
        "sale_vs_estimated_pct": round(sale_vs_estimated, 2),
    }


def reassess_final_price(
    result: dict[str, Any],
    final_purchase_price: float,
    renovation_total: float | None = None,
) -> dict[str, Any]:
    """Recalcula el análisis de inversión con un precio final de compra y adecuaciones distintos.

    Mantiene valor de mercado, riesgo, precio de venta estimado, plusvalía, horizonte y costos;
    cambia lo que se paga hoy por el inmueble y/o el total de adecuaciones, y con ello la utilidad,
    el retorno y el veredicto. Si `renovation_total` es None, conserva el valor guardado en el resultado.
    """
    if final_purchase_price <= 0:
        raise ValueError("El precio final de compra debe ser mayor que cero.")
    currency = str(result.get("currency", "COP"))
    step_total, _ = _rounding_steps(currency)
    price = max(step_total, round_to(float(final_purchase_price), step_total))
    inv = result.get("investment") or {}
    recommended = float(result.get("purchase_price") or inv.get("recommended_purchase_price") or price)
    sale_price = float(result.get("sale_price") or inv.get("sale_price") or 0.0)
    if renovation_total is None:
        renovation_total = float(inv.get("renovation_total") or 0.0)
    investment = analyze_investment(
        purchase_price=price,
        recommended_price=recommended,
        sale_price=sale_price,
        horizon_years=int(inv.get("horizon_years") or 3),
        annual_appreciation=float(inv.get("annual_appreciation_pct") or 0.0) / 100.0,
        buy_cost=float(inv.get("buy_cost_pct") or 0.0) / 100.0,
        sell_cost=float(inv.get("sell_cost_pct") or 0.0) / 100.0,
        required_return=float(inv.get("required_return_pct") or 0.0) / 100.0,
        currency=currency,
        sector_name=str((result.get("sector") or {}).get("name") or "Zona"),
        risk_level=str(inv.get("risk_level") or (result.get("risk") or {}).get("risk_level") or "medio"),
        risk_level_label=str(inv.get("risk_level_label") or "Riesgo medio"),
        step_total=step_total,
        renovation_total=float(renovation_total),
    )
    new_result = dict(result)
    new_result["investment"] = investment
    new_result["final_purchase_price"] = price
    return new_result


# ----------------------------------------------------------------------------- motor
def valuate(
    city: City,
    subject: dict[str, Any],
    properties: list[Property],
    sectors: list[Sector],
    sector: Sector | None = None,
    radius_m: float | None = None,
    risk_zones: list["RiskZone"] | None = None,
    horizon_years: int = 3,
) -> dict[str, Any]:
    """Calcula valor de mercado, precio de compra con riesgo, precio de venta y veredicto.

    `properties`: publicaciones activas visibles de la ciudad.
    `subject`: lat, lng, area_m2, area_local, property_type, rooms, bathrooms, parking, age_years,
    condition, paint, bathroom_condition, floors, patio, stratum.
    """
    from .risk import GEO_RETURN_PREMIUM, SECURITY_RETURN_PREMIUM, assess_location

    requested_radius = float(radius_m or city.default_radius_m)
    subject_type = subject["property_type"]
    subject_group = group_of(subject_type)
    is_lot = subject_group == "lote"
    include_stratum = (
        not is_lot and subject.get("stratum") is not None and (getattr(city, "currency", "COP") == "COP")
    )
    horizon = max(1, min(15, int(horizon_years or 3)))

    def candidates(radius: float, same_group_only: bool) -> list[tuple[Property, float]]:
        found: list[tuple[Property, float]] = []
        for prop in properties:
            if not prop.is_active or prop.area_m2 <= 0 or prop.price <= 0:
                continue
            same_group = group_of(prop.property_type) == subject_group
            if same_group_only and not same_group:
                continue
            dist = haversine_m(subject["lat"], subject["lng"], prop.lat, prop.lng)
            if dist <= radius:
                found.append((prop, dist))
        return found

    effective_radius = requested_radius
    pool = candidates(effective_radius, True)
    for multiplier in (1.5, 2.0, 3.0, 4.5, 7.0, 10.0):
        if len(pool) >= MIN_COMPS:
            break
        effective_radius = requested_radius * multiplier
        pool = candidates(effective_radius, True)

    relaxed_types = False
    if len(pool) < MIN_COMPS:
        effective_radius = max(effective_radius, requested_radius * 10.0)
        relaxed = candidates(effective_radius, False)
        if len(relaxed) > len(pool):
            pool = relaxed
            relaxed_types = any(group_of(p.property_type) != subject_group for p, _ in pool)

    if len(pool) < 2:
        raise ValueError(
            "No hay comparables suficientes cerca de esta ubicación. "
            "Amplía el radio, importa comparables o ejecuta una extracción de datos."
        )

    now = datetime.now(timezone.utc)
    scored: list[dict[str, Any]] = []
    for prop, dist in pool:
        factors = _comparable_adjustment(subject, prop, include_stratum)
        attr_factor = 1.0
        for value in factors.values():
            attr_factor *= value
        base_ppsqm = prop.price / prop.area_m2
        adjusted_ppsqm = base_ppsqm * attr_factor
        same_group = group_of(prop.property_type) == subject_group
        type_weight = 1.0 if prop.property_type == subject_type else (0.8 if same_group else 0.2)

        dist_weight = max(math.exp(-0.5 * (dist / (effective_radius * 0.6)) ** 2), 0.05)
        published = prop.published_at or prop.scraped_at or now
        if published.tzinfo is None:
            published = published.replace(tzinfo=timezone.utc)
        months_old = max(0.0, (now - published).days / 30.44)
        recency_weight = 0.4 + 0.6 * math.exp(-months_old / 24.0)
        area_ratio = subject["area_m2"] / prop.area_m2
        area_weight = math.exp(-0.5 * (math.log(area_ratio) / 0.6) ** 2)
        weight = dist_weight * recency_weight * area_weight * type_weight

        scored.append(
            {
                "prop": prop,
                "distance_m": dist,
                "factors": factors,
                "base_ppsqm": base_ppsqm,
                "adjusted_ppsqm": adjusted_ppsqm,
                "adjusted_price": adjusted_ppsqm * subject["area_m2"],
                "weight": weight,
                "type_weight": type_weight,
            }
        )

    adjusted_values = [item["adjusted_ppsqm"] for item in scored]
    all_weights = [item["weight"] for item in scored]
    w_median = weighted_quantile(adjusted_values, all_weights, 0.5)
    low_bound, high_bound = 0.62 * w_median, 1.55 * w_median
    kept = [item for item in scored if low_bound <= item["adjusted_ppsqm"] <= high_bound]
    if len(kept) < 3:
        kept = sorted(scored, key=lambda item: abs(item["adjusted_ppsqm"] - w_median))[: max(3, min(len(scored), 6))]
    kept.sort(key=lambda item: item["weight"], reverse=True)

    kept_values = [item["adjusted_ppsqm"] for item in kept]
    kept_weights = [item["weight"] for item in kept]
    mean_adj_ppsqm = weighted_mean(kept_values, kept_weights)
    q25 = weighted_quantile(kept_values, kept_weights, 0.25)
    q75 = weighted_quantile(kept_values, kept_weights, 0.75)

    estimate_raw = mean_adj_ppsqm * subject["area_m2"]
    low_raw = min(q25, mean_adj_ppsqm) * subject["area_m2"]
    high_raw = max(q75, mean_adj_ppsqm) * subject["area_m2"]
    dispersion = ((q75 - q25) / mean_adj_ppsqm * 100.0) if mean_adj_ppsqm else 0.0

    step_total, step_unit = _rounding_steps(city.currency)
    estimate = round_to(estimate_raw, step_total)  # valor de mercado (sin riesgo)
    low = round_to(low_raw, step_total)
    high = round_to(high_raw, step_total)
    estimate_ppsqm = round_to(estimate_raw / subject["area_m2"], step_unit)

    comps_used = len(kept)
    if comps_used >= 8 and dispersion <= 22 and effective_radius <= requested_radius * 1.5:
        confidence = "alta"
    elif comps_used >= 4 and dispersion <= 40 and effective_radius <= requested_radius * 2.5:
        confidence = "media"
    else:
        confidence = "baja"

    warnings: list[str] = []
    if effective_radius > requested_radius * 1.01:
        warnings.append(
            f"Se amplió el radio de búsqueda de {requested_radius:,.0f} m a {effective_radius:,.0f} m para encontrar comparables suficientes.".replace(",", ".")
        )
    if comps_used < MIN_COMPS:
        warnings.append("Pocos comparables disponibles: interpreta el resultado con cautela.")
    if relaxed_types:
        warnings.append("No había suficientes comparables del mismo tipo; se incluyeron otros tipos de inmueble con menor peso.")
    if dispersion > 38:
        warnings.append("Los comparables tienen precios muy dispersos; el rango de estimación es amplio.")

    # Sector (precio medio, plusvalía y seguridad)
    all_sector = sector or find_nearest_sector(
        sectors, subject["lat"], subject["lng"], max_km=4.5 if city.area_unit == "sqm" else 9.0
    )
    default_growth = 0.06 if city.currency == "COP" else 0.05
    if all_sector is not None:
        # El promedio del sector se calcula con inmuebles del mismo grupo (lotes con lotes;
        # construidos con construidos) para que la comparación sea homogénea.
        same_sector = [p for p in properties if p.is_active and p.sector_id == all_sector.id and p.area_m2 > 0]
        reference = [p.price / p.area_m2 for p in same_sector if group_of(p.property_type) == subject_group]
        if not reference:
            reference = [
                p.price / p.area_m2
                for p in same_sector
                if (group_of(p.property_type) == "lote") == is_lot
            ]
        avg_sector = median(reference) if reference else all_sector.reference_price_m2
        sector_snapshot: dict[str, Any] = {
            "id": all_sector.id,
            "name": all_sector.name,
            "avg_price_m2": avg_sector,
            "reference_price_m2": all_sector.reference_price_m2,
            "listings": len(reference),
            "source": "sector" if reference else "referencia",
            "appreciation_pct": float(getattr(all_sector, "appreciation_pct", default_growth) or default_growth),
            "security_score": float(all_sector.security_score) if getattr(all_sector, "security_score", None) is not None else None,
        }
    else:
        in_radius = [item["base_ppsqm"] for item in scored]
        sector_snapshot = {
            "id": None,
            "name": "Zona del inmueble",
            "avg_price_m2": median(in_radius) if in_radius else None,
            "reference_price_m2": None,
            "listings": len(in_radius),
            "source": "radio",
            "appreciation_pct": default_growth,
            "security_score": None,
        }
    if all_sector is None:
        warnings.append("No se identificó un sector para esta ubicación; se usó el radio de comparables y la plusvalía por defecto.")

    # Riesgo de la ubicación y precio de compra recomendado
    risk = assess_location(risk_zones or [], subject["lat"], subject["lng"])
    combined_pct = float(risk["combined_discount_pct"])
    risk_factor = 1.0 - combined_pct / 100.0
    geological = risk["geological"]
    security = risk["security"]

    purchase_raw = estimate_raw * risk_factor
    purchase_price = round_to(purchase_raw, step_total)
    purchase_low = round_to(low_raw * risk_factor, step_total)
    purchase_high = round_to(high_raw * risk_factor, step_total)
    purchase_ppsqm = round_to(purchase_raw / subject["area_m2"], step_unit)

    # Plusvalía, precio de venta y análisis de inversión
    appreciation = float(sector_snapshot.get("appreciation_pct") or default_growth)
    growth_factor = (1.0 + appreciation) ** horizon
    sale_raw = purchase_raw * growth_factor
    sale_price = round_to(sale_raw, step_total)
    sale_ppsqm = round_to(sale_raw / subject["area_m2"], step_unit)

    buy_cost = float(getattr(city, "buy_cost_pct", 0.035) or 0.0)
    sell_cost = float(getattr(city, "sell_cost_pct", 0.04) or 0.0)
    base_hurdle = float(getattr(city, "base_hurdle_pct", 0.05) or 0.05)

    required_return = (
        base_hurdle
        + GEO_RETURN_PREMIUM.get(geological["level"], 0.0)
        + SECURITY_RETURN_PREMIUM.get(security["level"], 0.0)
    )
    investment = analyze_investment(
        purchase_price=purchase_price,
        recommended_price=purchase_price,
        sale_price=sale_price,
        horizon_years=horizon,
        annual_appreciation=appreciation,
        buy_cost=buy_cost,
        sell_cost=sell_cost,
        required_return=required_return,
        currency=city.currency,
        sector_name=sector_snapshot["name"],
        risk_level=risk["risk_level"],
        risk_level_label=risk["risk_level_label"],
        step_total=step_total,
    )

    if geological["level"] == "alto":
        warnings.append(
            f"Riesgo geológico alto ({geological['zone_name']}): se aplica un descuento de {geological['discount_pct']:.1f}% sobre el valor de mercado."
        )
    if security["level"] == "alto":
        warnings.append(
            f"Seguridad baja en el sector ({security['zone_name']}, {security['safety_score']:.0f}/100): se aplica un descuento de {security['discount_pct']:.1f}%."
        )

    # Base y desglose: atributos + riesgo
    base_ppsqm_raw = weighted_mean([item["base_ppsqm"] for item in kept], kept_weights)
    used_for_breakdown = [(item["prop"], item["weight"], item["adjusted_ppsqm"], item["base_ppsqm"]) for item in kept]
    breakdown = _breakdown(subject, city, used_for_breakdown, include_stratum)
    breakdown.append(_risk_breakdown_item("geological_risk", "Riesgo geológico", geological))
    breakdown.append(_risk_breakdown_item("security_risk", "Seguridad del sector", security))

    total_weight = sum(kept_weights) or 1.0
    comparable_outs: list[dict[str, Any]] = []
    for item in kept[:MAX_COMPS_RETURNED]:
        prop: Property = item["prop"]
        comparable_outs.append(
            {
                "id": prop.id,
                "title": prop.title,
                "source": prop.source,
                "url": prop.url,
                "image_url": prop.image_url,
                "property_type": prop.property_type,
                "sector_name": prop.sector.name if prop.sector else None,
                "lat": prop.lat,
                "lng": prop.lng,
                "distance_m": round(item["distance_m"], 1),
                "price": prop.price,
                "area_m2": round(prop.area_m2, 2),
                "area_local": round(area_to_local(prop.area_m2, city), 1),
                "price_per_m2": round(item["base_ppsqm"], 2),
                "adjusted_price_per_m2": round(item["adjusted_ppsqm"], 2),
                "adjusted_price": round(item["adjusted_price"], 2),
                "weight": round(item["weight"], 4),
                "weight_pct": round(item["weight"] / total_weight * 100, 1),
                "rooms": prop.rooms,
                "bathrooms": prop.bathrooms,
                "parking": prop.parking,
                "age_years": prop.age_years,
                "condition": prop.condition,
                "paint": prop.paint,
                "bathroom_condition": prop.bathroom_condition,
                "floors": prop.floors,
                "patio": prop.patio,
                "stratum": prop.stratum,
                "published_at": prop.published_at,
                "scraped_at": prop.scraped_at,
            }
        )

    return {
        "currency": city.currency,
        "area_unit": city.area_unit,
        "area_input": round(subject["area_local"], 2),
        "area_m2": round(subject["area_m2"], 2),
        # Valor de mercado por comparables (sin ajuste de riesgo)
        "estimate": estimate,
        "low": low,
        "high": high,
        "market_value": estimate,
        "price_per_m2": estimate_ppsqm,
        "price_per_local_unit": round(price_per_local_unit(estimate_ppsqm, city), 2),
        "sector_price_per_local_unit": (
            round(price_per_local_unit(sector_snapshot["avg_price_m2"], city), 2)
            if sector_snapshot and sector_snapshot.get("avg_price_m2")
            else None
        ),
        # Riesgo, compra, venta e inversión
        "risk": risk,
        "purchase_price": purchase_price,
        "purchase_low": purchase_low,
        "purchase_high": purchase_high,
        "purchase_price_per_local_unit": round(price_per_local_unit(purchase_ppsqm, city), 2),
        "final_purchase_price": purchase_price,
        "sale_price": sale_price,
        "sale_price_per_local_unit": round(price_per_local_unit(sale_ppsqm, city), 2),
        "investment": investment,
        "requested_radius_m": requested_radius,
        "effective_radius_m": round(effective_radius, 1),
        "comps_considered": len(scored),
        "comps_used": comps_used,
        "confidence": confidence,
        "dispersion_pct": round(dispersion, 1),
        "breakdown": breakdown,
        "comparables": comparable_outs,
        "sector": sector_snapshot,
        "base_price_per_m2": round(base_ppsqm_raw, 2),
        "methodology": METHODOLOGY,
        "generated_at": now,
        "warnings": warnings,
    }


def city_stats(properties: list[Property]) -> dict[str, Any]:
    """Estadísticas simples para pruebas y depuración."""
    if not properties:
        return {"count": 0, "median_price_m2": None, "stdev_price_m2": None}
    values = [p.price / p.area_m2 for p in properties if p.area_m2 > 0]
    return {
        "count": len(values),
        "median_price_m2": median(values) if values else None,
        "stdev_price_m2": pstdev(values) if len(values) > 1 else 0.0,
    }
