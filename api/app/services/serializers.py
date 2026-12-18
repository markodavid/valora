from typing import Any

from ..models import City, Property, Sector
from .risk import security_levels_from_score, zone_to_dict
from .valuation import SQFT_TO_M2, area_to_local, price_per_local_unit


def property_to_dict(prop: Property, city: City | None = None, distance_m: float | None = None) -> dict[str, Any]:
    city = city or prop.city
    area_local = area_to_local(prop.area_m2, city)
    ppsqm = prop.price / prop.area_m2 if prop.area_m2 else 0.0
    return {
        "id": prop.id,
        "org_id": prop.org_id,
        "is_private": prop.org_id is not None,
        "city_id": prop.city_id,
        "city_code": city.code,
        "sector_id": prop.sector_id,
        "sector_name": prop.sector.name if prop.sector else None,
        "source": prop.source,
        "external_id": prop.external_id,
        "title": prop.title,
        "property_type": prop.property_type,
        "operation": prop.operation,
        "price": prop.price,
        "currency": prop.currency,
        "area_m2": round(prop.area_m2, 2),
        "area_local": round(area_local, 1),
        "area_unit": city.area_unit,
        "price_per_m2": round(ppsqm, 2),
        "price_per_local_unit": round(price_per_local_unit(ppsqm, city), 2),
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
        "lat": prop.lat,
        "lng": prop.lng,
        "address": prop.address,
        "neighborhood": prop.neighborhood,
        "url": prop.url,
        "image_url": prop.image_url,
        "description": prop.description,
        "published_at": prop.published_at,
        "scraped_at": prop.scraped_at,
        "is_active": prop.is_active,
        "distance_m": round(distance_m, 1) if distance_m is not None else None,
    }


def sector_to_dict(sector: Sector, city: City, properties: list[Property]) -> dict[str, Any]:
    # El precio del sector muestra inmuebles construidos (los lotes tienen otra escala por m²).
    values = [
        p.price / p.area_m2
        for p in properties
        if p.area_m2 > 0 and p.sector_id == sector.id and p.property_type != "lote"
    ]
    if not values:
        values = [p.price / p.area_m2 for p in properties if p.area_m2 > 0 and p.sector_id == sector.id]
    avg = sum(values) / len(values) if values else None
    return {
        "id": sector.id,
        "city_id": sector.city_id,
        "city_code": city.code,
        "name": sector.name,
        "reference_price_m2": round(sector.reference_price_m2, 2),
        "avg_price_m2": round(avg, 2) if avg else None,
        "listing_count": len(values),
        "price_per_local_unit": round(price_per_local_unit(avg, city), 2) if avg else None,
        "center_lat": sector.center_lat,
        "center_lng": sector.center_lng,
        "appreciation_pct": float(getattr(sector, "appreciation_pct", 0.06) or 0.06),
        "security_score": float(getattr(sector, "security_score", 60.0) or 60.0),
        "security_level": security_levels_from_score(float(getattr(sector, "security_score", 60.0) or 60.0))[1],
    }


def city_to_dict(city: City) -> dict[str, Any]:
    return {
        "id": city.id,
        "code": city.code,
        "name": city.name,
        "country": city.country,
        "currency": city.currency,
        "area_unit": city.area_unit,
        "default_radius_m": city.default_radius_m,
        "center_lat": city.center_lat,
        "center_lng": city.center_lng,
        "default_zoom": city.default_zoom,
        "locale": city.locale,
        "buy_cost_pct": float(getattr(city, "buy_cost_pct", 0.035) or 0.035),
        "sell_cost_pct": float(getattr(city, "sell_cost_pct", 0.04) or 0.04),
        "base_hurdle_pct": float(getattr(city, "base_hurdle_pct", 0.05) or 0.05),
    }


__all__ = ["SQFT_TO_M2", "property_to_dict", "sector_to_dict", "city_to_dict", "zone_to_dict"]
