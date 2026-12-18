from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import City, Property, Sector, User
from ..schemas import CityOut, SectorOut
from ..services.serializers import city_to_dict, sector_to_dict

router = APIRouter(prefix="/api", tags=["catalog"])


def visible_properties(city_id: int, org_id: int):
    return select(Property).where(
        Property.city_id == city_id,
        Property.is_active.is_(True),
        or_(Property.org_id.is_(None), Property.org_id == org_id),
    )


@router.get("/cities", response_model=list[CityOut])
def list_cities(db: Session = Depends(get_db)) -> list[dict]:
    cities = db.scalars(select(City).order_by(City.id)).all()
    return [city_to_dict(city) for city in cities]


@router.get("/cities/{code}/sectors", response_model=list[SectorOut])
def list_sectors(code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[dict]:
    city = db.scalar(select(City).where(City.code == code))
    if city is None:
        raise HTTPException(status_code=404, detail="Ciudad no encontrada.")
    sectors = db.scalars(select(Sector).where(Sector.city_id == city.id).order_by(Sector.name)).all()
    properties = list(db.scalars(visible_properties(city.id, user.org_id)).all())
    return [sector_to_dict(sector, city, properties) for sector in sectors]


@router.get("/cities/{code}/sectors/{sector_id}", response_model=SectorOut)
def get_sector(code: str, sector_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    city = db.scalar(select(City).where(City.code == code))
    if city is None:
        raise HTTPException(status_code=404, detail="Ciudad no encontrada.")
    sector = db.get(Sector, sector_id)
    if sector is None or sector.city_id != city.id:
        raise HTTPException(status_code=404, detail="Sector no encontrado.")
    properties = list(db.scalars(visible_properties(city.id, user.org_id)).all())
    return sector_to_dict(sector, city, properties)
