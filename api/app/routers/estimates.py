from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..deps import get_current_user
from ..models import City, Estimate, Property, RiskZone, Sector, User
from ..schemas import EstimateOut, EstimateRequest, EstimateSummary, FinalPriceRequest, ValuationResult
from ..services.valuation import (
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
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    rows = db.scalars(
        select(Estimate)
        .options(selectinload(Estimate.city), selectinload(Estimate.sector))
        .where(Estimate.org_id == user.org_id)
        .order_by(Estimate.created_at.desc(), Estimate.id.desc())
        .limit(limit)
    ).all()
    out: list[dict] = []
    for row in rows:
        city = row.city
        result = row.result or {}
        investment = result.get("investment") or {}
        out.append(
            {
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
                "estimate": result.get("purchase_price", result.get("estimate", 0)),
                "final_purchase_price": result.get("final_purchase_price", result.get("purchase_price", result.get("estimate", 0))),
                "low": result.get("purchase_low", result.get("low", 0)),
                "high": result.get("purchase_high", result.get("high", 0)),
                "market_value": result.get("market_value", result.get("estimate", 0)),
                "sale_price": result.get("sale_price", result.get("purchase_price", 0)),
                "verdict": investment.get("verdict", "cautela"),
                "verdict_label": investment.get("verdict_label", ""),
                "comps_used": result.get("comps_used", 0),
                "confidence": result.get("confidence", "baja"),
            }
        )
    return out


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
    row = db.scalar(
        select(Estimate)
        .options(selectinload(Estimate.city), selectinload(Estimate.sector))
        .where(Estimate.id == estimate_id, Estimate.org_id == user.org_id)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Estimación no encontrada.")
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
