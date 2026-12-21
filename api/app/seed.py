"""Semilla de datos: ciudades, sectores, zonas de riesgo, organización demo y publicaciones sintéticas.

Las publicaciones con source="demo" son datos generados de forma determinista para que la
aplicación funcione sin depender de scraping. Las extracciones reales (Fincaraiz, Estately)
se agregan con source="fincaraiz" / "estately" y se diferencian en la interfaz.

Las zonas de riesgo (fallas geológicas, inundación y seguridad por sector) son DATOS DEMO
ilustrativos: las trazas son aproximaciones públicas y los puntajes de seguridad son
construidos para la demostración. Deben reemplazarse por fuentes oficiales (SGC, FEMA/USGS,
Policía Nacional, DANE, etc.) antes de cualquier uso real.
"""

from __future__ import annotations

import math
import random
import re
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import Base, SessionLocal, engine
from .models import City, Organization, Property, RiskZone, Sector, User
from .security import hash_password
from .services.risk import (
    GEO_DISCOUNT,
    SECURITY_RISK_DISCOUNT,
    buffer_polyline,
    circle_polygon,
    security_levels_from_score,
)
from .services.valuation import (
    AREA_ELASTICITY,
    BATHROOM_FACTOR,
    CONDITION_FACTOR,
    LAND_AREA_ELASTICITY,
    PAINT_FACTOR,
    PATIO_FACTOR,
    SQFT_TO_M2,
    age_factor,
    normalize_text,
    type_label,
)

CITIES = [
    {
        "code": "bogota",
        "name": "Bogotá",
        "country": "Colombia",
        "currency": "COP",
        "area_unit": "sqm",
        "default_radius_m": 1200.0,
        "center_lat": 4.6486,
        "center_lng": -74.0850,
        "default_zoom": 11.3,
        "locale": "es-CO",
        "buy_cost_pct": 0.035,
        "sell_cost_pct": 0.04,
        "base_hurdle_pct": 0.05,
    },
    {
        "code": "cali",
        "name": "Cali",
        "country": "Colombia",
        "currency": "COP",
        "area_unit": "sqm",
        "default_radius_m": 1200.0,
        "center_lat": 3.4516,
        "center_lng": -76.5320,
        "default_zoom": 11.7,
        "locale": "es-CO",
        "buy_cost_pct": 0.035,
        "sell_cost_pct": 0.04,
        "base_hurdle_pct": 0.05,
    },
    {
        "code": "funza",
        "name": "Funza",
        "country": "Colombia",
        "currency": "COP",
        "area_unit": "sqm",
        "default_radius_m": 1500.0,
        "center_lat": 4.7164,
        "center_lng": -74.2117,
        "default_zoom": 12.4,
        "locale": "es-CO",
        "buy_cost_pct": 0.035,
        "sell_cost_pct": 0.04,
        "base_hurdle_pct": 0.05,
    },
    {
        "code": "indianapolis",
        "name": "Indianápolis",
        "country": "Estados Unidos",
        "currency": "USD",
        "area_unit": "sqft",
        "default_radius_m": 2000.0,
        "center_lat": 39.7684,
        "center_lng": -86.1581,
        "default_zoom": 11.2,
        "locale": "en-US",
        "buy_cost_pct": 0.025,
        "sell_cost_pct": 0.05,
        "base_hurdle_pct": 0.05,
    },
]

# (nombre, lat, lng, precio de referencia por m² en COP, plusvalía anual esperada, seguridad 0-100)
BOGOTA_SECTORS = [
    ("Chapinero", 4.6480, -74.0550, 7_200_000, 0.065, 72),
    ("Usaquén", 4.7200, -74.0350, 8_000_000, 0.068, 74),
    ("Suba", 4.7450, -74.0850, 5_100_000, 0.064, 60),
    ("Engativá", 4.6980, -74.1050, 4_600_000, 0.060, 56),
    ("Kennedy", 4.6280, -74.1500, 4_300_000, 0.056, 46),
    ("Teusaquillo", 4.6300, -74.0800, 6_000_000, 0.062, 70),
    ("Fontibón", 4.6750, -74.1450, 5_000_000, 0.063, 60),
    ("Ciudad Bolívar", 4.5700, -74.1400, 3_200_000, 0.050, 36),
    ("Bosa", 4.6100, -74.1900, 3_300_000, 0.054, 40),
    ("La Candelaria", 4.5960, -74.0730, 5_400_000, 0.052, 52),
    ("Barrios Unidos", 4.6650, -74.0750, 5_600_000, 0.060, 66),
    ("Antonio Nariño", 4.5900, -74.1000, 4_400_000, 0.055, 52),
]

CALI_SECTORS = [
    ("Granada", 3.4510, -76.5325, 7_800_000, 0.078, 78),
    ("El Peñón", 3.4475, -76.5365, 7_200_000, 0.074, 74),
    ("San Antonio", 3.4440, -76.5415, 6_600_000, 0.070, 72),
    ("Versalles", 3.4690, -76.5305, 6_300_000, 0.073, 76),
    ("Santa Mónica", 3.4620, -76.5480, 6_000_000, 0.066, 70),
    ("Ciudad Jardín", 3.3760, -76.5450, 5_900_000, 0.068, 73),
    ("El Ingenio", 3.4250, -76.5420, 5_200_000, 0.062, 64),
    ("Juanambú", 3.4560, -76.5260, 5_600_000, 0.066, 68),
    ("Aguablanca", 3.4250, -76.4900, 3_600_000, 0.053, 42),
    ("Siloé", 3.4350, -76.5600, 3_300_000, 0.049, 38),
]

FUNZA_SECTORS = [
    ("Centro", 4.7160, -74.2120, 5_400_000, 0.076, 70),
    ("La Perla", 4.7220, -74.2040, 5_900_000, 0.084, 72),
    ("El Hato", 4.7080, -74.2180, 5_200_000, 0.078, 64),
    ("Sabana Norte", 4.7300, -74.2150, 5_600_000, 0.086, 68),
    ("San Andrés", 4.7120, -74.2000, 5_000_000, 0.075, 62),
    ("El Cacique", 4.7050, -74.2250, 4_800_000, 0.079, 58),
    ("Villa Nueva", 4.7250, -74.2250, 4_900_000, 0.080, 60),
    ("La Fría", 4.7000, -74.2100, 4_500_000, 0.072, 50),
]

# (nombre, lat, lng, precio de referencia por pie² en USD, plusvalía anual esperada, seguridad 0-100)
INDIANAPOLIS_SECTORS = [
    ("Downtown", 39.7684, -86.1581, 285, 0.052, 54),
    ("Broad Ripple", 39.8667, -86.1417, 265, 0.055, 64),
    ("Fountain Square", 39.7520, -86.1400, 225, 0.056, 56),
    ("Irvington", 39.7610, -86.0770, 175, 0.050, 60),
    ("Meridian-Kessler", 39.8350, -86.1300, 250, 0.052, 72),
    ("Speedway", 39.8020, -86.2050, 195, 0.049, 63),
    ("Lawrence", 39.8650, -86.0250, 165, 0.047, 55),
    ("Eagle Creek", 39.8300, -86.2600, 180, 0.050, 70),
    ("Garfield Park", 39.7350, -86.1550, 170, 0.056, 44),
    ("Near Northside", 39.7950, -86.1550, 300, 0.053, 62),
]

# Trazas ilustrativas de fallas / corredores de inundación por ciudad.
# (nombre, [(lat, lng), ...], buffer_alto_m, buffer_medio_m, score_alto, score_medio, descripción, fuente)
FAULTS = {
    "bogota": [
        (
            "Falla de Usme",
            [(4.575, -74.120), (4.555, -74.112), (4.530, -74.104), (4.505, -74.098)],
            700,
            2200,
            80,
            55,
            "Zona de influencia de la Falla de Usme (buffer ilustrativo).",
            "Capa demo: traza aproximada de falla; validar con el Servicio Geológico Colombiano (SGC).",
        ),
        (
            "Falla de Soacha",
            [(4.585, -74.205), (4.570, -74.185), (4.555, -74.165), (4.540, -74.148)],
            700,
            2400,
            78,
            52,
            "Zona de influencia de la Falla de Soacha (buffer ilustrativo).",
            "Capa demo: traza aproximada de falla; validar con el Servicio Geológico Colombiano (SGC).",
        ),
        (
            "Falla de Torca",
            [(4.775, -74.045), (4.750, -74.030), (4.725, -74.018), (4.700, -74.005)],
            700,
            2200,
            76,
            50,
            "Zona de influencia de la Falla de Torca (buffer ilustrativo).",
            "Capa demo: traza aproximada de falla; validar con el Servicio Geológico Colombiano (SGC).",
        ),
    ],
    "cali": [
        (
            "Falla de Cali",
            [(3.515, -76.558), (3.475, -76.550), (3.435, -76.558), (3.400, -76.562), (3.370, -76.565)],
            700,
            2200,
            82,
            56,
            "Zona de influencia de la Falla de Cali (buffer ilustrativo).",
            "Capa demo: traza aproximada de falla; validar con el Servicio Geológico Colombiano (SGC).",
        ),
        (
            "Falla de Aguablanca",
            [(3.478, -76.505), (3.450, -76.488), (3.420, -76.478), (3.395, -76.470)],
            650,
            2000,
            78,
            54,
            "Zona de influencia de la Falla de Aguablanca (buffer ilustrativo).",
            "Capa demo: traza aproximada de falla; validar con el Servicio Geológico Colombiano (SGC).",
        ),
    ],
    "funza": [
        (
            "Falla de Subachoque",
            [(4.770, -74.252), (4.742, -74.240), (4.715, -74.230), (4.692, -74.218)],
            600,
            1900,
            76,
            52,
            "Zona de influencia de la Falla de Subachoque (buffer ilustrativo).",
            "Capa demo: traza aproximada de falla; validar con el Servicio Geológico Colombiano (SGC).",
        ),
    ],
    "indianapolis": [
        (
            "Corredor del río White",
            [(39.845, -86.235), (39.815, -86.195), (39.782, -86.170), (39.752, -86.142), (39.722, -86.115)],
            0,
            900,
            0,
            48,
            "Llanura de inundación del río White (buffer ilustrativo).",
            "Capa demo: zona aproximada de inundación; validar con FEMA/USGS.",
        ),
    ],
}

SECURITY_RADIUS_M = {"bogota": 1500.0, "cali": 1300.0, "funza": 1600.0, "indianapolis": 1800.0}

LISTINGS_PER_SECTOR = 22
LOTS_PER_SECTOR = {"bogota": 5, "cali": 5, "funza": 5, "indianapolis": 4}

STREETS = ["Maple", "Oak", "Pine", "Washington", "Meridian", "College", "Rural", "Michigan", "Keystone", "Madison"]
ZIPS = ["46201", "46202", "46203", "46204", "46205", "46208", "46219", "46220", "46224", "46226", "46227", "46235", "46240", "46260"]


def slugify(value: str) -> str:
    text = normalize_text(value)
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text or "organizacion"


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _round_price(value: float, step: float) -> float:
    return float(max(step, math.floor(value / step + 0.5) * step))


# ----------------------------------------------------------------------------- propiedades
def _colombia_listings(
    city: City,
    sectors: list[Sector],
    rng_seed: int,
    type_weights: dict[str, int],
    lot_ratio: float,
    lot_typical_area: float,
    age_scale: float = 14.0,
) -> list[Property]:
    rng = random.Random(rng_seed)
    now = datetime.now(timezone.utc)
    properties: list[Property] = []
    types = list(type_weights.keys())
    weights = list(type_weights.values())

    for sector in sectors:
        ppsqm_ref = sector.reference_price_m2
        if ppsqm_ref >= 7_000_000:
            strata = [5, 6, 6]
        elif ppsqm_ref >= 5_500_000:
            strata = [4, 5, 5, 6]
        elif ppsqm_ref >= 4_500_000:
            strata = [3, 4, 4, 5]
        elif ppsqm_ref >= 3_700_000:
            strata = [2, 3, 3, 4]
        else:
            strata = [2, 2, 3]

        for i in range(LISTINGS_PER_SECTOR):
            ptype = rng.choices(types, weights=weights)[0]
            condition = rng.choices(["excelente", "bueno", "regular", "malo"], weights=[18, 55, 23, 4])[0]
            paint = rng.choices(["recien_pintada", "buena", "requiere_pintura"], weights=[25, 55, 20])[0]
            bathcond = rng.choices(["remodelados", "buenos", "regulares"], weights=[22, 58, 20])[0]
            if ptype == "apartamento":
                typical, area = 85.0, _clamp(rng.lognormvariate(math.log(85), 0.32), 42, 190)
                rooms = rng.choice([2, 3, 3, 3, 4])
                baths = rng.choice([1, 2, 2, 2, 3])
                parking = rng.choice([0, 1, 1, 1, 2, 2, 3])
                floors = rng.choice([1, 1, 1, 2, 3])
                patio = rng.random() < 0.35
            elif ptype == "casa":
                typical, area = 165.0, _clamp(rng.lognormvariate(math.log(165), 0.33), 95, 340)
                rooms = rng.choice([3, 3, 4, 4, 5])
                baths = rng.choice([2, 2, 3, 3, 4])
                parking = rng.choice([1, 1, 2, 2, 3])
                floors = rng.choice([1, 2, 2, 3])
                patio = rng.random() < 0.85
            else:
                typical, area = 35.0, _clamp(rng.lognormvariate(math.log(34), 0.2), 24, 55)
                rooms, baths = 1, 1
                parking = rng.choice([0, 0, 1])
                floors = rng.choice([1, 1, 2])
                patio = rng.random() < 0.2
            area = round(area)
            age = int(_clamp(rng.expovariate(1 / age_scale), 0, 50))
            stratum = rng.choice(strata)
            mods = (area / typical) ** (AREA_ELASTICITY - 1)
            mods *= 1 + 0.035 * (rooms - 3) + 0.04 * (baths - 2) + 0.03 * parking + 0.02 * (floors - 1)
            mods *= PATIO_FACTOR if patio else 1.0
            mods *= CONDITION_FACTOR[condition]
            mods *= PAINT_FACTOR[paint]
            mods *= BATHROOM_FACTOR[bathcond]
            mods *= age_factor(age) / age_factor(14)
            mods *= 1 + 0.025 * (stratum - 4)
            noise = rng.lognormvariate(0, 0.08)
            price = _round_price(ppsqm_ref * area * mods * noise, 500_000)
            lat = sector.center_lat + rng.gauss(0, 0.0105)
            lng = sector.center_lng + rng.gauss(0, 0.0105)
            label = type_label(ptype)
            published = now - timedelta(days=rng.randint(0, 95), hours=rng.randint(0, 23))
            properties.append(
                Property(
                    city_id=city.id,
                    sector_id=sector.id,
                    source="demo",
                    external_id=f"demo-{city.code}-{slugify(sector.name)}-{i + 1:02d}",
                    title=f"{label} en venta en {sector.name} · {rooms} hab · {area:.0f} m²",
                    property_type=ptype,
                    operation="venta",
                    price=price,
                    currency="COP",
                    area_m2=float(area),
                    rooms=rooms,
                    bathrooms=float(baths),
                    parking=parking,
                    age_years=age,
                    condition=condition,
                    paint=paint,
                    bathroom_condition=bathcond,
                    floors=floors,
                    patio=patio,
                    stratum=stratum,
                    lat=round(lat, 6),
                    lng=round(lng, 6),
                    address=f"Calle {rng.randint(10, 170)} #{rng.randint(1, 120)}-{rng.randint(1, 99)}, {sector.name}",
                    neighborhood=sector.name,
                    description="Publicación sintética de demostración con características típicas del sector.",
                    published_at=published,
                    scraped_at=now - timedelta(hours=rng.randint(0, 48)),
                    is_active=True,
                    raw={"demo": True},
                )
            )

        # Lotes urbanos del sector
        for i in range(LOTS_PER_SECTOR.get(city.code, 5)):
            area = float(round(_clamp(rng.lognormvariate(math.log(lot_typical_area), 0.4), 120, 2000)))
            lot_ppsqm = ppsqm_ref * lot_ratio
            mods = (area / lot_typical_area) ** (LAND_AREA_ELASTICITY - 1) * rng.lognormvariate(0, 0.1)
            price = _round_price(lot_ppsqm * area * mods, 500_000)
            lat = sector.center_lat + rng.gauss(0, 0.011)
            lng = sector.center_lng + rng.gauss(0, 0.011)
            published = now - timedelta(days=rng.randint(0, 110), hours=rng.randint(0, 23))
            properties.append(
                Property(
                    city_id=city.id,
                    sector_id=sector.id,
                    source="demo",
                    external_id=f"demo-{city.code}-lote-{slugify(sector.name)}-{i + 1:02d}",
                    title=f"Lote en venta en {sector.name} · {area:.0f} m²",
                    property_type="lote",
                    operation="venta",
                    price=price,
                    currency="COP",
                    area_m2=area,
                    rooms=0,
                    bathrooms=0.0,
                    parking=0,
                    age_years=0,
                    condition="bueno",
                    paint="buena",
                    bathroom_condition="buenos",
                    floors=1,
                    patio=False,
                    stratum=None,
                    lat=round(lat, 6),
                    lng=round(lng, 6),
                    address=f"Lote {rng.randint(1, 40)} · Sector {sector.name}",
                    neighborhood=sector.name,
                    description="Lote urbano sintético de demostración; se valora por área, ubicación y riesgo.",
                    published_at=published,
                    scraped_at=now - timedelta(hours=rng.randint(0, 48)),
                    is_active=True,
                    raw={"demo": True, "lot": True},
                )
            )
    return properties


def _indianapolis_listings(city: City, sectors: list[Sector]) -> list[Property]:
    rng = random.Random(20261216)
    now = datetime.now(timezone.utc)
    properties: list[Property] = []
    for sector in sectors:
        ppsqm_ref = sector.reference_price_m2
        for i in range(LISTINGS_PER_SECTOR):
            ptype = rng.choices(["single_family", "condo", "townhouse"], weights=[64, 20, 16])[0]
            condition = rng.choices(["excelente", "bueno", "regular", "malo"], weights=[20, 52, 23, 5])[0]
            paint = rng.choices(["recien_pintada", "buena", "requiere_pintura"], weights=[22, 55, 23])[0]
            bathcond = rng.choices(["remodelados", "buenos", "regulares"], weights=[25, 55, 20])[0]
            if ptype == "single_family":
                typical_sqft, sqft = 1750.0, _clamp(rng.lognormvariate(math.log(1750), 0.33), 900, 3900)
                rooms = rng.choice([2, 3, 3, 3, 4, 4, 5])
                baths = rng.choice([1, 1.5, 2, 2, 2.5, 3])
                parking = rng.choice([1, 1, 2, 2])
                floors = rng.choice([1, 1, 2])
                patio = rng.random() < 0.85
            elif ptype == "condo":
                typical_sqft, sqft = 950.0, _clamp(rng.lognormvariate(math.log(950), 0.28), 550, 1800)
                rooms = rng.choice([1, 2, 2, 2, 3])
                baths = rng.choice([1, 1, 1.5, 2, 2])
                parking = rng.choice([0, 0, 1])
                floors = 1
                patio = rng.random() < 0.25
            else:
                typical_sqft, sqft = 1400.0, _clamp(rng.lognormvariate(math.log(1400), 0.25), 900, 2400)
                rooms = rng.choice([2, 3, 3, 4])
                baths = rng.choice([1.5, 2, 2, 2.5, 3])
                parking = rng.choice([1, 1, 2])
                floors = 2
                patio = rng.random() < 0.6
            sqft = round(sqft)
            area_m2 = sqft * SQFT_TO_M2
            age = int(_clamp(rng.triangular(0, 120, 35), 0, 125))
            mods = (sqft / typical_sqft) ** (AREA_ELASTICITY - 1)
            mods *= 1 + 0.035 * (rooms - 3) + 0.045 * (baths - 2) + 0.035 * (parking - 1) + 0.015 * (floors - 1)
            mods *= PATIO_FACTOR if patio else 1.0
            mods *= CONDITION_FACTOR[condition]
            mods *= PAINT_FACTOR[paint]
            mods *= BATHROOM_FACTOR[bathcond]
            mods *= age_factor(age) / age_factor(25)
            noise = rng.lognormvariate(0, 0.075)
            price = _round_price(ppsqm_ref * area_m2 * mods * noise, 1_000)
            lat = sector.center_lat + rng.gauss(0, 0.017)
            lng = sector.center_lng + rng.gauss(0, 0.017)
            label = type_label(ptype)
            published = now - timedelta(days=rng.randint(0, 95), hours=rng.randint(0, 23))
            properties.append(
                Property(
                    city_id=city.id,
                    sector_id=sector.id,
                    source="demo",
                    external_id=f"demo-{city.code}-{slugify(sector.name)}-{i + 1:02d}",
                    title=f"{label} for sale in {sector.name} · {rooms} bd · {sqft:,} sqft",
                    property_type=ptype,
                    operation="venta",
                    price=price,
                    currency="USD",
                    area_m2=round(area_m2, 2),
                    rooms=rooms,
                    bathrooms=float(baths),
                    parking=parking,
                    age_years=age,
                    condition=condition,
                    paint=paint,
                    bathroom_condition=bathcond,
                    floors=floors,
                    patio=patio,
                    stratum=None,
                    lat=round(lat, 6),
                    lng=round(lng, 6),
                    address=f"{rng.randint(100, 9800)} {rng.choice(STREETS)} {rng.choice(['St', 'Ave', 'Blvd', 'Dr'])}, Indianapolis, IN {rng.choice(ZIPS)}",
                    neighborhood=sector.name,
                    description="Synthetic demo listing with typical characteristics for this neighborhood.",
                    published_at=published,
                    scraped_at=now - timedelta(hours=rng.randint(0, 48)),
                    is_active=True,
                    raw={"demo": True},
                )
            )

        # Lotes (lots / land) del sector
        for i in range(LOTS_PER_SECTOR.get("indianapolis", 4)):
            sqft = float(round(_clamp(rng.lognormvariate(math.log(9000), 0.35), 4000, 30000)))
            area_m2 = sqft * SQFT_TO_M2
            ppsf_ref = ppsqm_ref * SQFT_TO_M2
            mods = (sqft / 9000.0) ** (LAND_AREA_ELASTICITY - 1) * rng.lognormvariate(0, 0.09)
            price = _round_price(ppsf_ref * 0.085 * sqft * mods, 1_000)
            lat = sector.center_lat + rng.gauss(0, 0.018)
            lng = sector.center_lng + rng.gauss(0, 0.018)
            published = now - timedelta(days=rng.randint(0, 110), hours=rng.randint(0, 23))
            properties.append(
                Property(
                    city_id=city.id,
                    sector_id=sector.id,
                    source="demo",
                    external_id=f"demo-{city.code}-lote-{slugify(sector.name)}-{i + 1:02d}",
                    title=f"Lot for sale in {sector.name} · {sqft:,.0f} sqft",
                    property_type="lote",
                    operation="venta",
                    price=price,
                    currency="USD",
                    area_m2=round(area_m2, 2),
                    rooms=0,
                    bathrooms=0.0,
                    parking=0,
                    age_years=0,
                    condition="bueno",
                    paint="buena",
                    bathroom_condition="buenos",
                    floors=1,
                    patio=False,
                    stratum=None,
                    lat=round(lat, 6),
                    lng=round(lng, 6),
                    address=f"{rng.randint(100, 9800)} {rng.choice(STREETS)} {rng.choice(['St', 'Ave', 'Rd'])}, Indianapolis, IN {rng.choice(ZIPS)}",
                    neighborhood=sector.name,
                    description="Synthetic demo lot; valued by area, location and risk.",
                    published_at=published,
                    scraped_at=now - timedelta(hours=rng.randint(0, 48)),
                    is_active=True,
                    raw={"demo": True, "lot": True},
                )
            )
    return properties


# ----------------------------------------------------------------------------- zonas de riesgo
def _seed_risk_zones(db: Session, cities: dict[str, City], sectors_by_city: dict[str, list[Sector]]) -> None:
    for city_code, city in cities.items():
        for name, trace, high_m, medium_m, high_score, medium_score, description, source in FAULTS.get(city_code, []):
            if medium_m > 0:
                db.add(
                    RiskZone(
                        city_id=city.id,
                        kind="geological",
                        name=f"{name} — influencia media",
                        risk_level="medio",
                        risk_score=float(medium_score),
                        discount_pct=GEO_DISCOUNT["medio"],
                        description=f"{description} Buffer medio de {medium_m:,.0f} m.".replace(",", "."),
                        source=source,
                        center_lat=sum(p[0] for p in trace) / len(trace),
                        center_lng=sum(p[1] for p in trace) / len(trace),
                        geometry=buffer_polyline(trace, float(medium_m)),
                    )
                )
            if high_m > 0:
                db.add(
                    RiskZone(
                        city_id=city.id,
                        kind="geological",
                        name=f"{name} — influencia alta",
                        risk_level="alto",
                        risk_score=float(high_score),
                        discount_pct=GEO_DISCOUNT["alto"],
                        description=f"{description} Buffer alto de {high_m:,.0f} m.".replace(",", "."),
                        source=source,
                        center_lat=sum(p[0] for p in trace) / len(trace),
                        center_lng=sum(p[1] for p in trace) / len(trace),
                        geometry=buffer_polyline(trace, float(high_m)),
                    )
                )

        radius = SECURITY_RADIUS_M.get(city_code, 1500.0)
        for sector in sectors_by_city[city_code]:
            safety = float(sector.security_score)
            risk_level, security_level = security_levels_from_score(safety)
            db.add(
                RiskZone(
                    city_id=city.id,
                    sector_id=sector.id,
                    kind="security",
                    name=sector.name,
                    risk_level=risk_level,
                    risk_score=round(100.0 - safety, 1),
                    safety_score=safety,
                    discount_pct=SECURITY_RISK_DISCOUNT[risk_level],
                    description=f"{sector.name}: seguridad {security_level} ({safety:.0f}/100).",
                    source="Índice demo de seguridad por sector; integrar datos oficiales (Policía Nacional, DANE o equivalentes locales).",
                    center_lat=sector.center_lat,
                    center_lng=sector.center_lng,
                    radius_m=radius,
                    geometry=circle_polygon(sector.center_lat, sector.center_lng, radius),
                )
            )


# ----------------------------------------------------------------------------- semilla
def seed_database(db: Session, include_demo_org: bool = True) -> None:
    if db.scalar(select(City).limit(1)) is not None:
        return

    cities: dict[str, City] = {}
    for payload in CITIES:
        city = City(**payload)
        db.add(city)
        cities[city.code] = city
    db.flush()

    sector_specs = {
        "bogota": BOGOTA_SECTORS,
        "cali": CALI_SECTORS,
        "funza": FUNZA_SECTORS,
        "indianapolis": INDIANAPOLIS_SECTORS,
    }
    sectors_by_city: dict[str, list[Sector]] = {code: [] for code in cities}
    for city_code, specs in sector_specs.items():
        city = cities[city_code]
        for name, lat, lng, price, appreciation, security in specs:
            if city_code == "indianapolis":
                reference_m2 = price / SQFT_TO_M2
                description = f"Precio de referencia: ${price}/ft²"
            else:
                reference_m2 = float(price)
                description = f"Precio de referencia: ${price / 1_000_000:.1f} M COP por m²"
            sector = Sector(
                city_id=city.id,
                name=name,
                reference_price_m2=reference_m2,
                center_lat=lat,
                center_lng=lng,
                description=description,
                appreciation_pct=appreciation,
                security_score=float(security),
            )
            db.add(sector)
            sectors_by_city[city_code].append(sector)
    db.flush()

    _seed_risk_zones(db, cities, sectors_by_city)
    db.flush()

    if include_demo_org:
        org = Organization(name="Inmobiliaria Demo", slug="inmobiliaria-demo", plan="pro")
        db.add(org)
        db.flush()
        db.add_all(
            [
                User(
                    org_id=org.id,
                    email="demo@valora.app",
                    hashed_password=hash_password("demo1234"),
                    full_name="Laura Gómez",
                    role="admin",
                ),
                User(
                    org_id=org.id,
                    email="agente@valora.app",
                    hashed_password=hash_password("demo1234"),
                    full_name="Andrés Martínez",
                    role="agent",
                ),
            ]
        )

    db.add_all(
        _colombia_listings(cities["bogota"], sectors_by_city["bogota"], 20261215, {"apartamento": 62, "casa": 23, "apartaestudio": 15}, 0.52, 280.0)
    )
    db.add_all(
        _colombia_listings(cities["cali"], sectors_by_city["cali"], 20261217, {"apartamento": 58, "casa": 27, "apartaestudio": 15}, 0.48, 320.0, age_scale=16.0)
    )
    db.add_all(
        _colombia_listings(cities["funza"], sectors_by_city["funza"], 20261218, {"apartamento": 42, "casa": 58, "apartaestudio": 0}, 0.40, 350.0, age_scale=12.0)
    )
    db.add_all(_indianapolis_listings(cities["indianapolis"], sectors_by_city["indianapolis"]))
    db.commit()


def ensure_schema_upgrades() -> None:
    """Agrega columnas nuevas a tablas existentes (migración ligera sin Alembic).

    Permite que bases SQLite creadas con versiones anteriores sigan funcionando al añadir
    el ciclo de vida del proyecto (estado, compra y venta) sin borrar datos.
    """
    from sqlalchemy import inspect, text

    inspector = inspect(engine)
    if "estimates" not in inspector.get_table_names():
        return
    existing = {column["name"] for column in inspector.get_columns("estimates")}
    additions = {
        "status": "VARCHAR(20) NOT NULL DEFAULT 'analisis'",
        "purchased_at": "DATE",
        "sold_at": "DATE",
        "purchase_price_final": "FLOAT",
        "actual_sale_price": "FLOAT",
        "realized": "JSON",
    }
    with engine.begin() as connection:
        for name, ddl in additions.items():
            if name not in existing:
                connection.execute(text(f"ALTER TABLE estimates ADD COLUMN {name} {ddl}"))


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    ensure_schema_upgrades()
    from .config import settings

    if settings.seed_on_startup:
        with SessionLocal() as db:
            seed_database(db)


if __name__ == "__main__":  # pragma: no cover
    init_db()
    print("Base de datos inicializada y semilla cargada.")
