import math
from types import SimpleNamespace

import pytest

from app.models import RiskZone
from app.services.risk import circle_polygon
from datetime import date

from app.services.valuation import (
    SQFT_TO_M2,
    age_factor,
    analyze_realized_sale,
    area_to_local,
    area_to_m2,
    haversine_m,
    reassess_final_price,
    valuate,
    weighted_quantile,
)

BOGOTA = SimpleNamespace(
    id=1,
    code="bogota",
    name="Bogotá",
    currency="COP",
    area_unit="sqm",
    default_radius_m=1200.0,
    buy_cost_pct=0.035,
    sell_cost_pct=0.04,
    base_hurdle_pct=0.05,
)
INDIANAPOLIS = SimpleNamespace(
    id=2,
    code="indianapolis",
    name="Indianapolis",
    currency="USD",
    area_unit="sqft",
    default_radius_m=2000.0,
    buy_cost_pct=0.025,
    sell_cost_pct=0.05,
    base_hurdle_pct=0.05,
)


def _sector(sector_id=1, name="Chapinero", lat=4.648, lng=-74.055, ref=7_000_000, city_id=1, appreciation=0.065, security=72):
    return SimpleNamespace(
        id=sector_id,
        city_id=city_id,
        name=name,
        center_lat=lat,
        center_lng=lng,
        reference_price_m2=ref,
        appreciation_pct=appreciation,
        security_score=security,
    )


def _risk_zone(kind, *, lat=4.648, lng=-74.055, radius_m=600, level="alto", score=80.0, safety=None, discount=0.12, name="Zona de prueba"):
    return RiskZone(
        id=1,
        city_id=1,
        kind=kind,
        name=name,
        risk_level=level,
        risk_score=score,
        safety_score=safety,
        discount_pct=discount,
        center_lat=lat,
        center_lng=lng,
        radius_m=radius_m,
        geometry=circle_polygon(lat, lng, radius_m),
        description=None,
        source=None,
    )


def _prop(prop_id, lat, lng, price, area_m2, *, sector_id=1, ptype="apartamento", **overrides):
    base = dict(
        id=prop_id,
        org_id=None,
        city_id=1,
        sector_id=sector_id,
        source="test",
        external_id=f"p{prop_id}",
        title=f"Propiedad {prop_id}",
        property_type=ptype,
        operation="venta",
        price=price,
        currency="COP",
        area_m2=area_m2,
        rooms=3,
        bathrooms=2.0,
        parking=1,
        age_years=10,
        condition="bueno",
        paint="buena",
        bathroom_condition="buenos",
        floors=1,
        patio=False,
        stratum=4,
        lat=lat,
        lng=lng,
        address=None,
        neighborhood="Chapinero",
        url=None,
        image_url=None,
        description=None,
        published_at=None,
        scraped_at=None,
        is_active=True,
        raw=None,
    )
    base.update(overrides)
    prop = SimpleNamespace(**base)
    prop.sector = None
    return prop


def _subject(**overrides):
    data = dict(
        lat=4.648,
        lng=-74.055,
        area_m2=90.0,
        area_local=90.0,
        property_type="apartamento",
        rooms=3,
        bathrooms=2.0,
        parking=1,
        age_years=10,
        condition="bueno",
        paint="buena",
        bathroom_condition="buenos",
        floors=1,
        patio=False,
        stratum=4,
    )
    data.update(overrides)
    return data


def _sample_props():
    # 8 apartamentos alrededor de Chapinero con precios por m² de ~6.0 a 7.2 M COP.
    specs = [
        (4.6480, -74.0550, 630_000_000, 90, 1),
        (4.6490, -74.0560, 560_000_000, 80, 1),
        (4.6470, -74.0540, 700_000_000, 100, 1),
        (4.6500, -74.0530, 612_000_000, 85, 1),
        (4.6460, -74.0570, 648_000_000, 96, 1),
        (4.6520, -74.0550, 590_000_000, 78, 1),
        (4.6440, -74.0520, 594_000_000, 90, 1),
        (4.6485, -74.0510, 666_000_000, 95, 1),
    ]
    return [
        _prop(i + 1, lat, lng, price, area, sector_id=sector)
        for i, (lat, lng, price, area, sector) in enumerate(specs)
    ]


def test_haversine_distance():
    assert haversine_m(4.648, -74.055, 4.648, -74.055) == pytest.approx(0.0, abs=1e-6)
    # ~1 km de separación en latitud
    assert haversine_m(4.648, -74.055, 4.657, -74.055) == pytest.approx(1001, abs=15)


def test_area_conversion_units():
    assert area_to_local(100, BOGOTA) == 100
    assert area_to_m2(100, BOGOTA) == 100
    assert area_to_local(100, INDIANAPOLIS) == pytest.approx(100 / SQFT_TO_M2)
    assert area_to_m2(1000, INDIANAPOLIS) == pytest.approx(92.90304)


def test_age_factor_decreases_with_age():
    assert age_factor(0) == pytest.approx(1.0)
    assert age_factor(20) < age_factor(5)
    assert age_factor(200) > 0.70


def test_weighted_quantile_basic():
    values = [10, 20, 30, 40]
    weights = [1, 1, 1, 1]
    assert weighted_quantile(values, weights, 0.5) == 20
    assert weighted_quantile(values, weights, 0.25) == 10
    assert weighted_quantile(values, weights, 0.75) == 30


def test_valuation_returns_coherent_range_and_breakdown():
    props = _sample_props()
    sector = _sector()
    result = valuate(BOGOTA, _subject(), props, [sector])

    assert result["low"] <= result["estimate"] <= result["high"]
    assert result["currency"] == "COP"
    assert result["price_per_m2"] > 0
    assert result["comps_used"] >= 4
    assert result["comps_considered"] == len(props)
    assert result["confidence"] in ("alta", "media", "baja")
    assert result["sector"]["name"] == "Chapinero"
    assert result["sector"]["listings"] == len(props)
    assert result["comparables"]
    assert result["comparables"][0]["distance_m"] <= result["effective_radius_m"]

    keys = {item["key"] for item in result["breakdown"]}
    assert {"area", "rooms", "bathrooms", "parking", "floors", "age", "condition", "paint", "bathroom_condition", "patio", "stratum"} <= keys
    # 90 m² a ~6.9 M COP/m² debe rondar 620 M COP
    assert 520_000_000 <= result["estimate"] <= 720_000_000


def test_valuation_adjusts_for_condition_and_paint():
    props = _sample_props()
    sector = _sector()
    base = valuate(BOGOTA, _subject(), props, [sector])["estimate"]
    excellent = valuate(
        BOGOTA,
        _subject(condition="excelente", paint="recien_pintada", bathroom_condition="remodelados"),
        props,
        [sector],
    )["estimate"]
    poor = valuate(
        BOGOTA,
        _subject(condition="regular", paint="requiere_pintura", bathroom_condition="regulares"),
        props,
        [sector],
    )["estimate"]
    assert excellent > base > poor


def test_valuation_adjusts_for_more_rooms_and_parking():
    props = _sample_props()
    sector = _sector()
    base = valuate(BOGOTA, _subject(), props, [sector])["estimate"]
    bigger = valuate(BOGOTA, _subject(rooms=4, parking=2, bathrooms=3), props, [sector])["estimate"]
    assert bigger > base


def test_valuation_expands_radius_when_few_comparables():
    # Solo un comparable dentro del radio pedido; el motor debe ampliar el radio.
    props = [
        _prop(1, 4.6480, -74.0550, 630_000_000, 90),
        _prop(2, 4.6800, -74.0800, 520_000_000, 85),
        _prop(3, 4.6830, -74.0830, 540_000_000, 88),
        _prop(4, 4.6860, -74.0860, 560_000_000, 92),
    ]
    result = valuate(BOGOTA, _subject(), props, [_sector()], radius_m=500)
    assert result["effective_radius_m"] > result["requested_radius_m"]
    assert result["comps_used"] >= 3
    assert any("amplió el radio" in warning for warning in result["warnings"])


def test_valuation_raises_without_comparables():
    with pytest.raises(ValueError):
        valuate(BOGOTA, _subject(), [], [_sector()])


def test_valuation_indianapolis_uses_sqft_display_but_m2_internally():
    prop = _prop(
        1,
        39.7684,
        -86.1581,
        300_000,
        185.80608,
        sector_id=10,
        ptype="single_family",
        stratum=None,
        currency="USD",
        city_id=2,
    )
    props = [prop]
    for i in range(2, 7):
        extra = _prop(
            i,
            39.7684 + 0.002 * i,
            -86.1581 + 0.002 * i,
            (280_000 + 12_000 * i),
            170 + 8 * i,
            sector_id=10,
            ptype="single_family",
            stratum=None,
            currency="USD",
            city_id=2,
        )
        props.append(extra)
    sector = _sector(10, "Downtown", 39.7684, -86.1581, 285 / SQFT_TO_M2, city_id=2)
    subject = _subject(
        lat=39.7684,
        lng=-86.1581,
        area_m2=1600 * SQFT_TO_M2,
        area_local=1600,
        property_type="single_family",
        stratum=None,
        patio=True,
    )
    result = valuate(INDIANAPOLIS, subject, props, [sector])
    assert result["currency"] == "USD"
    assert result["area_unit"] == "sqft"
    assert result["area_input"] == 1600
    # El precio por unidad local debe ser el precio por ft² (~200 USD/ft²), no por m².
    assert 150 <= result["price_per_local_unit"] <= 300
    assert result["price_per_local_unit"] == pytest.approx(result["price_per_m2"] * SQFT_TO_M2, abs=1)
    assert all(item["key"] != "stratum" for item in result["breakdown"])
    assert math.isfinite(result["estimate"])


def test_valuation_applies_risk_discount_and_builds_investment_analysis():
    props = _sample_props()
    sector = _sector(appreciation=0.07, security=80)
    zones = [
        _risk_zone("geological", lat=4.648, lng=-74.055, radius_m=700, level="alto", score=82, discount=0.12, name="Falla de prueba — influencia alta"),
        _risk_zone("security", lat=4.648, lng=-74.055, radius_m=2500, level="bajo", score=20, safety=80, discount=0.0, name="Chapinero"),
    ]
    result = valuate(BOGOTA, _subject(), props, [sector], risk_zones=zones, horizon_years=3)

    # Valor de mercado (CMA) sin riesgo
    assert result["estimate"] == result["market_value"]
    # Riesgo: 12% geológico, 0% seguridad -> combinado 12%
    assert result["risk"]["geological"]["level"] == "alto"
    assert result["risk"]["geological"]["discount_pct"] == 12.0
    assert result["risk"]["security"]["security_level"] == "alta"
    assert result["risk"]["combined_discount_pct"] == 12.0
    assert result["risk"]["risk_level"] == "alto"

    # Precio de compra recomendado = mercado * (1 - riesgo)
    assert result["purchase_price"] < result["estimate"]
    assert result["purchase_price"] == pytest.approx(result["estimate"] * 0.88, rel=0.01)
    assert result["purchase_low"] <= result["purchase_price"] <= result["purchase_high"]
    # Precio de venta = compra * (1 + plusvalía)^horizonte
    assert result["sale_price"] == pytest.approx(result["purchase_price"] * (1.07 ** 3), rel=0.01)
    assert result["sale_price"] > result["purchase_price"]

    investment = result["investment"]
    assert investment["horizon_years"] == 3
    assert investment["annual_appreciation_pct"] == 7.0
    assert investment["net_sale_proceeds"] == pytest.approx(result["sale_price"] * 0.96, abs=1)
    assert investment["total_investment"] == pytest.approx(result["purchase_price"] * 1.035, abs=1)
    assert investment["net_profit"] == pytest.approx(investment["net_sale_proceeds"] - investment["total_investment"], abs=1)
    # Retorno exigido = base 5% + prima por riesgo geológico alto 3% = 8%
    assert investment["required_return_pct"] == pytest.approx(8.0)
    assert investment["spread_pp"] == pytest.approx(investment["annualized_return_pct"] - 8.0, abs=0.05)
    assert investment["verdict"] == "no_comprar"
    assert investment["break_even_purchase_price"] > 0
    assert len(investment["reasons"]) >= 4

    # El desglose incluye los ajustes de riesgo al final
    keys = [item["key"] for item in result["breakdown"]]
    assert keys[-2:] == ["geological_risk", "security_risk"]
    geo_item = next(item for item in result["breakdown"] if item["key"] == "geological_risk")
    assert geo_item["impact_pct"] == -12.0
    assert result["warnings"] and any("Riesgo geológico alto" in warning for warning in result["warnings"])


def test_valuation_high_appreciation_safe_zone_is_good_business():
    props = _sample_props()
    sector = _sector(appreciation=0.11, security=85)
    zones = [
        _risk_zone("geological", lat=4.9, lng=-74.3, radius_m=300, level="alto", score=80, discount=0.12, name="Falla lejana"),
        _risk_zone("security", lat=4.648, lng=-74.055, radius_m=2500, level="bajo", score=15, safety=85, discount=0.0, name="Chapinero"),
    ]
    result = valuate(BOGOTA, _subject(), props, [sector], risk_zones=zones, horizon_years=3)
    assert result["risk"]["geological"]["level"] == "bajo"  # fuera de la falla
    assert result["risk"]["combined_discount_pct"] == 2.0
    investment = result["investment"]
    assert investment["annualized_return_pct"] > investment["required_return_pct"]
    assert investment["verdict"] == "comprar"
    assert "Buen negocio" in investment["verdict_label"]


def test_valuation_lot_only_adjusts_area_and_risk():
    lots = [
        _prop(1, 4.6480, -74.0550, 600_000_000, 300, ptype="lote", sector_id=1, rooms=0, bathrooms=0, parking=0, age_years=0, patio=False, stratum=None),
        _prop(2, 4.6490, -74.0560, 520_000_000, 250, ptype="lote", sector_id=1, rooms=0, bathrooms=0, parking=0, age_years=0, patio=False, stratum=None),
        _prop(3, 4.6470, -74.0540, 720_000_000, 360, ptype="lote", sector_id=1, rooms=0, bathrooms=0, parking=0, age_years=0, patio=False, stratum=None),
        _prop(4, 4.6500, -74.0530, 650_000_000, 320, ptype="lote", sector_id=1, rooms=0, bathrooms=0, parking=0, age_years=0, patio=False, stratum=None),
        _prop(5, 4.6460, -74.0570, 480_000_000, 230, ptype="lote", sector_id=1, rooms=0, bathrooms=0, parking=0, age_years=0, patio=False, stratum=None),
    ]
    subject = _subject(
        property_type="lote", area_m2=300.0, area_local=300.0, rooms=0, bathrooms=0.0, parking=0, age_years=0, floors=1, patio=False, stratum=None
    )
    result = valuate(BOGOTA, subject, lots, [_sector()])
    keys = [item["key"] for item in result["breakdown"]]
    assert keys == ["area", "geological_risk", "security_risk"]
    assert result["comparables"] and all(item["property_type"] == "lote" for item in result["comparables"])
    assert 500_000_000 <= result["market_value"] <= 700_000_000
    assert result["purchase_price"] == pytest.approx(result["market_value"] * (1 - result["risk"]["combined_discount_pct"] / 100), rel=0.01)


def test_default_final_price_is_recommended_and_reassess_updates_verdict():
    props = _sample_props()
    sector = _sector(appreciation=0.07, security=80)
    zones = [
        _risk_zone("security", lat=4.648, lng=-74.055, radius_m=2500, level="bajo", score=20, safety=80, discount=0.0, name="Chapinero"),
    ]
    base = valuate(BOGOTA, _subject(), props, [sector], risk_zones=zones, horizon_years=3)
    # Por defecto se evalúa con el precio de compra recomendado
    assert base["final_purchase_price"] == base["purchase_price"]
    assert base["investment"]["purchase_price"] == base["purchase_price"]
    assert base["investment"]["recommended_purchase_price"] == base["purchase_price"]
    assert base["investment"]["price_vs_recommended_pct"] == 0.0
    # Con plusvalía del 7% el negocio no alcanza el retorno exigido del 5%
    assert base["investment"]["verdict"] == "cautela"

    # Si se compra 25% por debajo del recomendado, el retorno sube y el veredicto mejora
    cheaper = reassess_final_price(base, round(base["purchase_price"] * 0.75, -4))
    assert cheaper["purchase_price"] == base["purchase_price"]  # el recomendado no cambia
    assert cheaper["sale_price"] == base["sale_price"]  # la venta esperada tampoco cambia
    assert cheaper["final_purchase_price"] < base["purchase_price"]
    assert cheaper["investment"]["purchase_price"] == cheaper["final_purchase_price"]
    assert cheaper["investment"]["recommended_purchase_price"] == base["purchase_price"]
    assert cheaper["investment"]["price_vs_recommended_pct"] == pytest.approx(-25.0, abs=0.3)
    assert cheaper["investment"]["total_investment"] < base["investment"]["total_investment"]
    assert cheaper["investment"]["net_profit"] > base["investment"]["net_profit"]
    assert cheaper["investment"]["annualized_return_pct"] > base["investment"]["annualized_return_pct"]
    assert cheaper["investment"]["verdict"] == "comprar"
    assert cheaper["investment"]["required_return_pct"] == base["investment"]["required_return_pct"]

    # Si se paga 30% por encima del recomendado, el negocio empeora
    pricier = reassess_final_price(base, round(base["purchase_price"] * 1.30, -4))
    assert pricier["sale_price"] == base["sale_price"]
    assert pricier["investment"]["purchase_price"] > base["investment"]["purchase_price"]
    assert pricier["investment"]["net_profit"] < base["investment"]["net_profit"]
    assert pricier["investment"]["annualized_return_pct"] < base["investment"]["annualized_return_pct"]
    assert pricier["investment"]["verdict"] == "no_comprar"

    # El punto de equilibrio no depende del precio pagado
    assert cheaper["investment"]["break_even_purchase_price"] == base["investment"]["break_even_purchase_price"]
    assert cheaper["investment"]["reasons"][0].startswith("Precio final de compra:")

    with pytest.raises(ValueError):
        reassess_final_price(base, 0)


def test_renovation_total_is_added_to_investment_and_lowers_break_even_and_verdict():
    props = _sample_props()
    sector = _sector(appreciation=0.11, security=85)
    zones = [
        _risk_zone("geological", lat=4.9, lng=-74.3, radius_m=300, level="alto", score=80, discount=0.12, name="Falla lejana"),
        _risk_zone("security", lat=4.648, lng=-74.055, radius_m=2500, level="bajo", score=15, safety=85, discount=0.0, name="Chapinero"),
    ]
    base = valuate(BOGOTA, _subject(), props, [sector], risk_zones=zones, horizon_years=3)
    assert base["investment"]["verdict"] == "comprar"
    assert base["investment"]["renovation_total"] == 0.0

    renovation = 40_000_000.0
    with_renov = reassess_final_price(base, base["purchase_price"], renovation_total=renovation)
    inv = with_renov["investment"]
    assert inv["renovation_total"] == renovation
    assert with_renov["purchase_price"] == base["purchase_price"]  # recomendado intacto
    assert with_renov["sale_price"] == base["sale_price"]  # la venta esperada no cambia
    assert inv["purchase_price"] == base["purchase_price"]
    assert inv["total_investment"] == pytest.approx(base["investment"]["total_investment"] + renovation, abs=1)
    assert inv["net_profit"] == pytest.approx(base["investment"]["net_profit"] - renovation, abs=1)
    assert inv["annualized_return_pct"] < base["investment"]["annualized_return_pct"]
    assert inv["break_even_purchase_price"] == pytest.approx(
        ((base["sale_price"] * 0.96 - renovation) / 1.035), abs=100_000
    )
    assert inv["break_even_purchase_price"] < base["investment"]["break_even_purchase_price"]
    assert any("Adecuaciones" in reason for reason in inv["reasons"])

    # Re-evaluar solo el precio final conserva las adecuaciones ya guardadas
    cheaper = reassess_final_price(with_renov, round(with_renov["purchase_price"] * 0.8, -4))
    assert cheaper["investment"]["renovation_total"] == renovation
    assert cheaper["investment"]["total_investment"] == pytest.approx(
        cheaper["final_purchase_price"] * 1.035 + renovation, abs=1
    )

    # Con suficientes adecuaciones el negocio deja de ser bueno
    heavy = reassess_final_price(base, base["purchase_price"], renovation_total=250_000_000.0)
    assert heavy["investment"]["net_profit"] < 0
    assert heavy["investment"]["verdict"] == "no_comprar"
    assert heavy["investment"]["break_even_purchase_price"] >= 0


def test_analyze_realized_sale_computes_realized_profit_roi_and_annualized():
    realized = analyze_realized_sale(
        purchase_price=500_000_000,
        recommended_price=520_000_000,
        sale_price=650_000_000,
        estimated_sale_price=640_000_000,
        estimated_net_profit=100_000_000,
        renovation_total=30_000_000,
        buy_cost=0.035,
        sell_cost=0.04,
        purchased_at=date(2025, 1, 1),
        sold_at=date(2026, 1, 1),
        currency="COP",
        step_total=100_000,
    )
    assert realized["purchase_price"] == 500_000_000
    assert realized["sale_price"] == 650_000_000
    assert realized["total_investment"] == pytest.approx(547_500_000)
    assert realized["sale_costs"] == pytest.approx(26_000_000)
    assert realized["net_sale_proceeds"] == pytest.approx(624_000_000)
    assert realized["net_profit"] == pytest.approx(76_500_000)
    assert realized["roi_pct"] == pytest.approx(76_500_000 / 547_500_000 * 100, abs=0.01)
    assert realized["holding_days"] == 365
    assert realized["annualized_return_pct"] == pytest.approx(realized["roi_pct"], abs=0.01)
    assert realized["sale_vs_estimated_pct"] == pytest.approx((650 / 640 - 1) * 100, abs=0.01)
    assert realized["estimated_sale_price"] == 640_000_000
    assert realized["estimated_net_profit"] == 100_000_000
    assert realized["purchased_at"] == "2025-01-01" and realized["sold_at"] == "2026-01-01"

    # Venta con pérdida y sin días de tenencia: ROI negativo y anualizado nulo
    loss = analyze_realized_sale(
        purchase_price=500_000_000,
        recommended_price=520_000_000,
        sale_price=480_000_000,
        estimated_sale_price=640_000_000,
        estimated_net_profit=100_000_000,
        renovation_total=30_000_000,
        buy_cost=0.035,
        sell_cost=0.04,
        purchased_at=date(2026, 3, 1),
        sold_at=date(2026, 3, 1),
        currency="COP",
        step_total=100_000,
    )
    assert loss["net_profit"] < 0 and loss["roi_pct"] < 0
    assert loss["holding_days"] == 0 and loss["annualized_return_pct"] is None
