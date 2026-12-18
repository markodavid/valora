from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..deps import get_current_user
from ..models import City, Property, User
from ..schemas import NearbyResponse, PropertyListResponse, PropertyOut
from ..services.serializers import city_to_dict, property_to_dict
from ..services.valuation import haversine_m
from .catalog import visible_properties

router = APIRouter(prefix="/api/properties", tags=["properties"])


def _load_visible_property(db: Session, property_id: int, user: User) -> Property:
    prop = db.scalar(
        select(Property)
        .options(selectinload(Property.city), selectinload(Property.sector))
        .where(Property.id == property_id)
    )
    if prop is None or (prop.org_id is not None and prop.org_id != user.org_id):
        raise HTTPException(status_code=404, detail="Propiedad no encontrada.")
    return prop


@router.get("/nearby", response_model=NearbyResponse)
def nearby(
    city: str = Query(description="Código de ciudad: bogota | indianapolis"),
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    radius_m: float | None = Query(default=None, ge=100, le=15000),
    property_type: str | None = Query(default=None),
    q: str | None = Query(default=None),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    min_rooms: int | None = Query(default=None, ge=0),
    min_area: float | None = Query(default=None, ge=0, description="Área mínima en unidad local"),
    limit: int = Query(default=200, ge=1, le=500),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    city_obj = db.scalar(select(City).where(City.code == city))
    if city_obj is None:
        raise HTTPException(status_code=404, detail="Ciudad no encontrada.")
    radius = float(radius_m or city_obj.default_radius_m)
    query = (
        visible_properties(city_obj.id, user.org_id)
        .options(selectinload(Property.sector))
        .order_by(Property.id)
    )
    props = list(db.scalars(query).all())

    needle = (q or "").strip().lower()
    type_filter = (property_type or "").strip().lower()
    items: list[tuple[float, dict]] = []
    for prop in props:
        dist = haversine_m(lat, lng, prop.lat, prop.lng)
        if dist > radius:
            continue
        if type_filter and type_filter not in ("all", "todos") and prop.property_type != type_filter:
            continue
        if min_price is not None and prop.price < min_price:
            continue
        if max_price is not None and prop.price > max_price:
            continue
        if min_rooms is not None and prop.rooms < min_rooms:
            continue
        if min_area is not None and prop.area_m2 < (min_area * 0.09290304 if city_obj.area_unit == "sqft" else min_area):
            continue
        if needle:
            haystack = " ".join(
                filter(None, [prop.title, prop.neighborhood, prop.address, prop.property_type, prop.description])
            ).lower()
            if needle not in haystack:
                continue
        items.append((dist, property_to_dict(prop, city_obj, distance_m=dist)))

    items.sort(key=lambda pair: pair[0])
    total = len(items)
    return {
        "items": [item for _, item in items[:limit]],
        "total": total,
        "radius_m": radius,
        "center_lat": lat,
        "center_lng": lng,
        "city": city_to_dict(city_obj),
    }


@router.get("", response_model=PropertyListResponse)
def list_properties(
    city: str | None = Query(default=None),
    source: str | None = Query(default=None),
    property_type: str | None = Query(default=None),
    q: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    conditions = [Property.is_active.is_(True), or_(Property.org_id.is_(None), Property.org_id == user.org_id)]
    if city:
        city_obj = db.scalar(select(City).where(City.code == city))
        if city_obj is None:
            raise HTTPException(status_code=404, detail="Ciudad no encontrada.")
        conditions.append(Property.city_id == city_obj.id)
    if source and source not in ("all", "todas"):
        conditions.append(Property.source == source)
    if property_type and property_type not in ("all", "todos"):
        conditions.append(Property.property_type == property_type)
    if q and q.strip():
        like = f"%{q.strip()}%"
        conditions.append(
            or_(
                Property.title.ilike(like),
                Property.neighborhood.ilike(like),
                Property.address.ilike(like),
                Property.external_id.ilike(like),
            )
        )

    total = int(db.scalar(select(func.count(Property.id)).where(*conditions)) or 0)
    page = list(
        db.scalars(
            select(Property)
            .options(selectinload(Property.city), selectinload(Property.sector))
            .where(*conditions)
            .order_by(Property.scraped_at.desc(), Property.id.desc())
            .offset(offset)
            .limit(limit)
        )
        .unique()
        .all()
    )
    return {
        "items": [property_to_dict(prop) for prop in page],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/{property_id}", response_model=PropertyOut)
def get_property(property_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    prop = _load_visible_property(db, property_id, user)
    return property_to_dict(prop)
