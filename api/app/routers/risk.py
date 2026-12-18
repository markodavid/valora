from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import City, RiskZone, User
from ..schemas import RiskAssessment, RiskZoneOut
from ..services.risk import assess_location, zone_to_dict

router = APIRouter(prefix="/api", tags=["risk"])


def _city_or_404(db: Session, code: str) -> City:
    city = db.scalar(select(City).where(City.code == code))
    if city is None:
        raise HTTPException(status_code=404, detail="Ciudad no encontrada.")
    return city


def zones_for_city(db: Session, city_id: int) -> list[RiskZone]:
    # Orden ascendente por score: las zonas de mayor riesgo se dibujan encima.
    return list(
        db.scalars(
            select(RiskZone).where(RiskZone.city_id == city_id).order_by(RiskZone.kind, RiskZone.risk_score.asc(), RiskZone.id.asc())
        ).all()
    )


@router.get("/cities/{code}/risk-zones", response_model=list[RiskZoneOut])
def list_risk_zones(code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[dict]:
    city = _city_or_404(db, code)
    return [zone_to_dict(zone) for zone in zones_for_city(db, city.id)]


@router.get("/risk/assess", response_model=RiskAssessment)
def assess_risk(
    city: str = Query(description="Código de ciudad: bogota | cali | funza | indianapolis"),
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    city_obj = _city_or_404(db, city)
    zones = zones_for_city(db, city_obj.id)
    return assess_location(zones, lat, lng)
