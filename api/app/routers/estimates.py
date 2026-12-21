from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..deps import get_current_user
from ..models import City, Estimate, Property, RiskZone, Sector, User
from ..schemas import (
    EstimateOut,
    EstimateRequest,
    EstimateSummary,
    FinalPriceRequest,
    PurchaseRequest,
    RealizedSale,
    SellRequest,
    ValuationResult,
)
from ..services.projects import get_owned_estimate, renovation_total_for
from ..services.valuation import (
    _rounding_steps,
    analyze_realized_sale,
    area_to_local,
    area_to_m2,
    reassess_final_price,
    type_label,
    valuate,
)
from .catalog import visible_properties

router = APIRouter(prefix="/api/estimates", tags=["estimates"])

ALLOWED_TYPES = {
    "bogota": {"apartamento", "casa", "apartaestudio", "lote"},
    "cali": {"apartamento", "casa", "apartaestudio", "lote"},
    "funza": {"apartamento", "casa", "apartaestudio", "lote"},
    "indianapolis": {"single_family", "condo", "townhouse", "lote"},
}


def _today():
    return datetime.now(timezone.utc).date()


def _estimate_out(row: Estimate, city: City) -> dict:
    return {
        "id": row.id,
        "created_at": row.created_at,
        "label": row.label,
        "city_code": city.code,
        "lat": row.lat,
        "lng": row.lng,
        "sector_id": row.sector_id,
        "sector_name": row.sector.name if row.sector else None,
        "property_type": row.property_type,
        "area_m2": row.area_m2,
        "currency": row.currency,
        "input": row.input,
        "result": row.result,
        "status": row.status or "analisis",
        "purchased_at": row.purchased_at,
        "sold_at": row.sold_at,
        "purchase_price_final": row.purchase_price_final,
        "actual_sale_price": row.actual_sale_price,
        "realized": row.realized,
    }


def estimate_summary(row: Estimate) -> dict:
    """Resumen de un proyecto para historial y portafolio."""
    city = row.city
    result = row.result or {}
    investment = result.get("investment") or {}
    realized = row.realized or None
    recommended = result.get("purchase_price", result.get("estimate", 0))
    final_price = row.purchase_price_final if row.purchase_price_final is not None else result.get(
        "final_purchase_price", recommended
    )
    return {
        "id": row.id,
        "created_at": row.created_at,
        "label": row.label,
        "city_code": city.code,
        "city_name": city.name,
        "sector_name": row.sector.name if row.sector else None,
        "property_type": row.property_type,
        "area_local": round(area_to_local(row.area_m2, city), 1),
        "area_unit": city.area_unit,
        "currency": row.currency,
        "estimate": recommended,
        "final_purchase_price": final_price,
        "low": result.get("purchase_low", result.get("low", 0)),
        "high": result.get("purchase_high", result.get("high", 0)),
        "market_value": result.get("market_value", result.get("estimate", 0)),
        "sale_price": result.get("sale_price", recommended),
        "verdict": investment.get("verdict", "cautela"),
        "verdict_label": investment.get("verdict_label", ""),
        "comps_used": result.get("comps_used", 0),
        "confidence": result.get("confidence", "baja"),
        "status": row.status or "analisis",
        "purchased_at": row.purchased_at,
        "sold_at": row.sold_at,
        "purchase_price_final": row.purchase_price_final,
        "actual_sale_price": row.actual_sale_price,
        "renovation_total": float(investment.get("renovation_total") or 0.0),
        "total_investment": float(investment.get("total_investment") or 0.0),
        "net_profit": float(investment.get("net_profit") or 0.0),
        "annualized_return_pct": float(investment.get("annualized_return_pct") or 0.0),
        "realized_profit": float(realized["net_profit"]) if realized else None,
        "realized_roi_pct": float(realized["roi_pct"]) if realized else None,
        "realized_annualized_pct": realized.get("annualized_return_pct") if realized else None,
        "realized_investment": float(realized["total_investment"]) if realized else None,
    }


@router.post("", response_model=EstimateOut, status_code=status.HTTP_201_CREATED)
def create_estimate(
    payload: EstimateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    city = db.scalar(select(City).where(City.code == payload.city_code))
    if city is None:
        raise HTTPException(status_code=404, detail="Ciudad no encontrada.")

    allowed = ALLOWED_TYPES.get(city.code)
    if allowed and payload.property_type not in allowed:
        raise HTTPException(
            status_code=422,
            detail=f"Tipo de inmueble no válido para {city.name}. Usa: {', '.join(sorted(allowed))}.",
        )

    sector: Sector | None = None
    if payload.sector_id is not None:
        sector = db.get(Sector, payload.sector_id)
        if sector is None or sector.city_id != city.id:
            raise HTTPException(status_code=422, detail="El sector no pertenece a la ciudad seleccionada.")

    area_local = float(payload.area)
    area_m2 = area_to_m2(area_local, city)
    is_lot = payload.property_type == "lote"
    if is_lot:
        # Los lotes se valoran por área, ubicación y riesgo; los acabados no aplican.
        rooms, bathrooms, parking, age_years = 0, 0.0, 0, 0
        condition, paint, bathroom_condition, floors, patio = "bueno", "buena", "buenos", 1, False
        stratum = None
    else:
        rooms, bathrooms, parking, age_years = payload.rooms, payload.bathrooms, payload.parking, payload.age_years
        condition, paint, bathroom_condition, floors, patio = (
            payload.condition,
            payload.paint,
            payload.bathroom_condition,
            payload.floors,
            payload.patio,
        )
        stratum = payload.stratum if city.currency == "COP" else None

    subject = {
        "lat": payload.lat,
        "lng": payload.lng,
        "area_m2": area_m2,
        "area_local": area_local,
        "property_type": payload.property_type,
        "rooms": rooms,
        "bathrooms": bathrooms,
        "parking": parking,
        "age_years": age_years,
        "condition": condition,
        "paint": paint,
        "bathroom_condition": bathroom_condition,
        "floors": floors,
        "patio": patio,
        "stratum": stratum,
    }

    properties = list(
        db.scalars(
            visible_properties(city.id, user.org_id).options(selectinload(Property.sector))
        ).all()
    )
    sectors = list(db.scalars(select(Sector).where(Sector.city_id == city.id)).all())
    risk_zones = list(db.scalars(select(RiskZone).where(RiskZone.city_id == city.id)).all())
    try:
        result = valuate(
            city,
            subject,
            properties,
            sectors,
            sector=sector,
            radius_m=payload.radius_m,
            risk_zones=risk_zones,
            horizon_years=payload.horizon_years,
        )
        if payload.final_purchase_price is not None:
            result = reassess_final_price(result, payload.final_purchase_price)
        result_clean = ValuationResult.model_validate(result).model_dump(mode="json")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    resolved_sector_id = result_clean.get("sector", {}).get("id") if result_clean.get("sector") else None
    resolved_sector = db.get(Sector, resolved_sector_id) if resolved_sector_id else None
    unit_label = "ft²" if city.area_unit == "sqft" else "m²"
    auto_label = (
        f"{type_label(payload.property_type)} · {resolved_sector.name if resolved_sector else city.name} · "
        f"{area_local:,.0f} {unit_label}".replace(",", ".")
    )
    row = Estimate(
        org_id=user.org_id,
        user_id=user.id,
        city_id=city.id,
        sector_id=resolved_sector.id if resolved_sector else None,
        label=(payload.label or auto_label)[:200],
        lat=payload.lat,
        lng=payload.lng,
        property_type=payload.property_type,
        area_m2=round(area_m2, 2),
        currency=city.currency,
        attributes=subject,
        input=payload.model_dump(mode="json"),
        result=result_clean,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    if row.sector_id:
        db.refresh(row, attribute_names=["sector"])
    return _estimate_out(row, city)


@router.get("", response_model=list[EstimateSummary])
def list_estimates(
    limit: int = Query(default=30, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status", description="Filtra por estado: analisis | comprado | vendido"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    query = (
        select(Estimate)
        .options(selectinload(Estimate.city), selectinload(Estimate.sector))
        .where(Estimate.org_id == user.org_id)
    )
    if status_filter and status_filter not in ("all", "analisis", "comprado", "vendido"):
        raise HTTPException(status_code=422, detail="Estado no válido. Usa: analisis, comprado o vendido.")
    if status_filter and status_filter != "all":
        query = query.where(Estimate.status == status_filter)
    rows = db.scalars(query.order_by(Estimate.created_at.desc(), Estimate.id.desc()).limit(limit)).all()
    return [estimate_summary(row) for row in rows]


@router.get("/{estimate_id}", response_model=EstimateOut)
def get_estimate(
    estimate_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    row = db.scalar(
        select(Estimate)
        .options(selectinload(Estimate.city), selectinload(Estimate.sector))
        .where(Estimate.id == estimate_id, Estimate.org_id == user.org_id)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Estimación no encontrada.")
    return _estimate_out(row, row.city)


@router.patch("/{estimate_id}/final-price", response_model=EstimateOut)
def update_final_purchase_price(
    estimate_id: int,
    payload: FinalPriceRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Recalcula y guarda el veredicto de negocio con un precio final de compra elegido."""
    row = get_owned_estimate(db, estimate_id, user.org_id)
    if (row.status or "analisis") != "analisis":
        raise HTTPException(
            status_code=409,
            detail="El precio final de compra ya quedó fijado: el proyecto fue comprado o vendido.",
        )
    try:
        new_result = reassess_final_price(row.result, payload.final_purchase_price)
        result_clean = ValuationResult.model_validate(new_result).model_dump(mode="json")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    new_input = dict(row.input or {})
    new_input["final_purchase_price"] = result_clean["final_purchase_price"]
    row.result = result_clean
    row.input = new_input
    db.commit()
    db.refresh(row)
    return _estimate_out(row, row.city)


@router.post("/{estimate_id}/purchase", response_model=EstimateOut)
def purchase_project(
    estimate_id: int,
    payload: PurchaseRequest | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Marca el proyecto como comprado y fija el precio final de compra actual."""
    row = get_owned_estimate(db, estimate_id, user.org_id)
    if (row.status or "analisis") != "analisis":
        raise HTTPException(status_code=409, detail="El proyecto ya fue comprado o vendido.")
    purchase_date = (payload.purchase_date if payload else None) or _today()
    if purchase_date > _today():
        raise HTTPException(status_code=422, detail="La fecha de compra no puede ser futura.")
    result = row.result or {}
    investment = result.get("investment") or {}
    purchase_price = float(
        result.get("final_purchase_price") or investment.get("purchase_price") or result.get("purchase_price") or 0.0
    )
    if purchase_price <= 0:
        raise HTTPException(status_code=422, detail="El proyecto no tiene un precio final de compra válido.")

    row.status = "comprado"
    row.purchased_at = purchase_date
    row.purchase_price_final = purchase_price
    row.sold_at = None
    row.actual_sale_price = None
    row.realized = None
    db.commit()
    db.refresh(row)
    return _estimate_out(row, row.city)


@router.post("/{estimate_id}/sell", response_model=EstimateOut)
def sell_project(
    estimate_id: int,
    payload: SellRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Marca el proyecto como vendido con el precio real de venta y calcula el resultado realizado."""
    row = get_owned_estimate(db, estimate_id, user.org_id)
    if (row.status or "analisis") != "comprado":
        raise HTTPException(status_code=409, detail="Solo se puede vender un proyecto que esté marcado como comprado.")
    sold_at = payload.sale_date or _today()
    if sold_at > _today():
        raise HTTPException(status_code=422, detail="La fecha de venta no puede ser futura.")
    purchased_at = row.purchased_at
    if purchased_at is not None and sold_at < purchased_at:
        raise HTTPException(status_code=422, detail="La fecha de venta no puede ser anterior a la fecha de compra.")

    result = row.result or {}
    investment = result.get("investment") or {}
    purchase_price = float(
        row.purchase_price_final
        or result.get("final_purchase_price")
        or investment.get("purchase_price")
        or result.get("purchase_price")
        or 0.0
    )
    renovation_total = renovation_total_for(db, row.id)
    step_total, _ = _rounding_steps(row.currency)
    try:
        realized = analyze_realized_sale(
            purchase_price=purchase_price,
            recommended_price=float(result.get("purchase_price") or purchase_price),
            sale_price=float(payload.sale_price),
            estimated_sale_price=float(result.get("sale_price") or 0.0),
            estimated_net_profit=float(investment.get("net_profit") or 0.0),
            renovation_total=renovation_total,
            buy_cost=float(investment.get("buy_cost_pct") or 0.0) / 100.0,
            sell_cost=float(investment.get("sell_cost_pct") or 0.0) / 100.0,
            purchased_at=purchased_at,
            sold_at=sold_at,
            currency=row.currency,
            step_total=step_total,
        )
        realized_clean = RealizedSale.model_validate(realized).model_dump(mode="json")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    row.status = "vendido"
    row.sold_at = sold_at
    row.actual_sale_price = realized_clean["sale_price"]
    row.realized = realized_clean
    db.commit()
    db.refresh(row)
    return _estimate_out(row, row.city)


@router.post("/{estimate_id}/reopen", response_model=EstimateOut)
def reopen_project(
    estimate_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Revierte un paso del ciclo de vida: vendido -> comprado, o comprado -> análisis."""
    row = get_owned_estimate(db, estimate_id, user.org_id)
    current = row.status or "analisis"
    if current == "vendido":
        row.status = "comprado"
        row.sold_at = None
        row.actual_sale_price = None
        row.realized = None
    elif current == "comprado":
        row.status = "analisis"
        row.purchased_at = None
        row.purchase_price_final = None
    else:
        raise HTTPException(status_code=409, detail="El proyecto ya está en análisis.")
    db.commit()
    db.refresh(row)
    return _estimate_out(row, row.city)
