"""Riesgo geológico y de seguridad por ubicación.

Las zonas se almacenan en `risk_zones` como polígonos GeoJSON (WGS84, [lng, lat]).
- Riesgo geológico: el punto se evalúa con point-in-polygon y se toma la zona de mayor riesgo.
- Seguridad: cada sector tiene una zona circular con `safety_score` (0-100, mayor = más seguro);
  para un punto se usa la zona de seguridad cuyo centro esté más cerca.

Los descuentos sobre el valor de compra y las primas de retorno exigido son parámetros
del modelo (ver constantes). Los datos de zonas de la semilla son demostrativos.
"""

from __future__ import annotations

import math
from typing import Any

from ..models import RiskZone
from .valuation import haversine_m

# Descuento sobre el valor de mercado para obtener el precio de compra recomendado
GEO_DISCOUNT = {"alto": 0.12, "medio": 0.06, "bajo": 0.02}
# La clave es el nivel de RIESGO (alto = seguridad baja)
SECURITY_RISK_DISCOUNT = {"alto": 0.09, "medio": 0.04, "bajo": 0.0}

# Prima adicional sobre el retorno anual exigido según el riesgo
GEO_RETURN_PREMIUM = {"alto": 0.03, "medio": 0.012, "bajo": 0.0}
SECURITY_RETURN_PREMIUM = {"alto": 0.02, "medio": 0.008, "bajo": 0.0}

LEVEL_ORDER = {"bajo": 0, "medio": 1, "alto": 2}
LEVEL_LABEL = {"alto": "Riesgo alto", "medio": "Riesgo medio", "bajo": "Riesgo bajo"}
SECURITY_LEVEL_LABEL = {"alta": "Seguridad alta", "media": "Seguridad media", "baja": "Seguridad baja"}
RISK_TO_SECURITY_LEVEL = {"alto": "baja", "medio": "media", "bajo": "alta"}
SECURITY_LEVEL_TO_RISK = {"alta": "bajo", "media": "medio", "baja": "alto"}


def security_levels_from_score(safety_score: float) -> tuple[str, str]:
    """Devuelve (nivel de riesgo, nivel de seguridad) a partir del puntaje de seguridad 0-100."""
    score = max(0.0, min(100.0, float(safety_score)))
    if score >= 70:
        return "bajo", "alta"
    if score >= 45:
        return "medio", "media"
    return "alto", "baja"


def combine_levels(first: str, second: str) -> str:
    return first if LEVEL_ORDER.get(first, 0) >= LEVEL_ORDER.get(second, 0) else second


# ----------------------------------------------------------------------------- geometría
def circle_polygon(lat: float, lng: float, radius_m: float, steps: int = 48) -> dict[str, Any]:
    d_lat = radius_m / 111_320.0
    d_lng = radius_m / (111_320.0 * math.cos(math.radians(lat)))
    ring: list[list[float]] = []
    for i in range(steps + 1):
        angle = (i % steps) / steps * 2 * math.pi
        ring.append([round(lng + d_lng * math.cos(angle), 6), round(lat + d_lat * math.sin(angle), 6)])
    return {"type": "Polygon", "coordinates": [ring]}


def buffer_polyline(trace: list[tuple[float, float]], radius_m: float, cap_steps: int = 8) -> dict[str, Any]:
    """Genera un polígono tipo cápsula alrededor de una polilínea (lat, lng) en metros."""
    lat0 = sum(point[0] for point in trace) / len(trace)
    lng0 = sum(point[1] for point in trace) / len(trace)
    kx = 111_320.0 * math.cos(math.radians(lat0))
    ky = 111_320.0
    pts: list[tuple[float, float]] = []
    for lat, lng in trace:
        xy = ((lng - lng0) * kx, (lat - lat0) * ky)
        if not pts or math.hypot(xy[0] - pts[-1][0], xy[1] - pts[-1][1]) > 1e-6:
            pts.append(xy)
    if len(pts) < 2:
        return circle_polygon(trace[0][0], trace[0][1], radius_m)

    lefts: list[tuple[float, float]] = []
    rights: list[tuple[float, float]] = []
    frames: list[tuple[float, float, float, float]] = []
    for i, (x, y) in enumerate(pts):
        if i == 0:
            dx, dy = pts[1][0] - x, pts[1][1] - y
        elif i == len(pts) - 1:
            dx, dy = x - pts[i - 1][0], y - pts[i - 1][1]
        else:
            d1 = (pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
            d2 = (pts[i + 1][0] - x, pts[i + 1][1] - y)
            l1 = math.hypot(*d1) or 1.0
            l2 = math.hypot(*d2) or 1.0
            dx, dy = d1[0] / l1 + d2[0] / l2, d1[1] / l1 + d2[1] / l2
            if abs(dx) < 1e-9 and abs(dy) < 1e-9:
                dx, dy = d2
        length = math.hypot(dx, dy) or 1.0
        ux, uy = dx / length, dy / length
        nx, ny = -uy, ux
        frames.append((ux, uy, nx, ny))
        lefts.append((x + nx * radius_m, y + ny * radius_m))
        rights.append((x - nx * radius_m, y - ny * radius_m))

    ring: list[tuple[float, float]] = list(lefts)
    x, y = pts[-1]
    ux, uy, nx, ny = frames[-1]
    for k in range(1, cap_steps):
        angle = math.pi * k / cap_steps
        vx = nx * math.cos(angle) + ux * math.sin(angle)
        vy = ny * math.cos(angle) + uy * math.sin(angle)
        ring.append((x + vx * radius_m, y + vy * radius_m))
    ring.extend(reversed(rights))
    x, y = pts[0]
    ux, uy, nx, ny = frames[0]
    for k in range(1, cap_steps):
        angle = math.pi * k / cap_steps
        vx = -nx * math.cos(angle) - ux * math.sin(angle)
        vy = -ny * math.cos(angle) - uy * math.sin(angle)
        ring.append((x + vx * radius_m, y + vy * radius_m))
    ring.append(ring[0])
    coordinates = [[round(lng0 + x / kx, 6), round(lat0 + y / ky, 6)] for x, y in ring]
    return {"type": "Polygon", "coordinates": [coordinates]}


def _point_in_ring(lng: float, lat: float, ring: list[list[float]]) -> bool:
    inside = False
    count = len(ring)
    if count < 3:
        return False
    j = count - 1
    for i in range(count):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > lat) != (yj > lat)) and (lng < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-15) + xi):
            inside = not inside
        j = i
    return inside


def point_in_geometry(lng: float, lat: float, geometry: dict[str, Any] | None) -> bool:
    if not geometry:
        return False
    gtype = geometry.get("type")
    coordinates = geometry.get("coordinates") or []
    if gtype == "Polygon":
        return bool(coordinates) and _point_in_ring(lng, lat, coordinates[0])
    if gtype == "MultiPolygon":
        return any(poly and _point_in_ring(lng, lat, poly[0]) for poly in coordinates)
    return False


# ----------------------------------------------------------------------------- evaluación
def assess_location(zones: list[RiskZone], lat: float, lng: float) -> dict[str, Any]:
    """Evalúa riesgo geológico y seguridad para un punto y calcula el descuento combinado."""
    geo_candidates = [
        zone
        for zone in zones
        if zone.kind == "geological" and zone.geometry and point_in_geometry(lng, lat, zone.geometry)
    ]
    if geo_candidates:
        zone = max(geo_candidates, key=lambda item: (LEVEL_ORDER.get(item.risk_level, 0), item.risk_score or 0.0))
        geo_level = zone.risk_level if zone.risk_level in GEO_DISCOUNT else "medio"
        geo_discount = zone.discount_pct if zone.discount_pct is not None else GEO_DISCOUNT[geo_level]
        geological = {
            "kind": "geological",
            "label": "Riesgo geológico",
            "level": geo_level,
            "level_label": LEVEL_LABEL[geo_level],
            "security_level": None,
            "security_level_label": None,
            "score": round(float(zone.risk_score or 0.0), 1),
            "safety_score": None,
            "zone_name": zone.name,
            "discount_pct": round(geo_discount * 100, 2),
            "detail": zone.description,
            "source": zone.source,
        }
    else:
        geo_level = "bajo"
        geological = {
            "kind": "geological",
            "label": "Riesgo geológico",
            "level": geo_level,
            "level_label": LEVEL_LABEL[geo_level],
            "security_level": None,
            "security_level_label": None,
            "score": 15.0,
            "safety_score": None,
            "zone_name": "Sin zona de falla identificada",
            "discount_pct": round(GEO_DISCOUNT[geo_level] * 100, 2),
            "detail": "No se identificó falla o zona de amenaza en el punto; se aplica el descuento preventivo bajo.",
            "source": None,
        }

    security_zones = [
        zone
        for zone in zones
        if zone.kind == "security" and zone.center_lat is not None and zone.center_lng is not None
    ]
    if security_zones:
        zone = min(security_zones, key=lambda item: haversine_m(lat, lng, item.center_lat or 0.0, item.center_lng or 0.0))
        safety = float(zone.safety_score) if zone.safety_score is not None else 60.0
        derived_risk, derived_security = security_levels_from_score(safety)
        risk_level = zone.risk_level if zone.risk_level in LEVEL_ORDER else derived_risk
        security_level = RISK_TO_SECURITY_LEVEL.get(risk_level, derived_security)
        sec_discount = zone.discount_pct if zone.discount_pct is not None else SECURITY_RISK_DISCOUNT.get(risk_level, 0.04)
        security = {
            "kind": "security",
            "label": "Seguridad del sector",
            "level": risk_level,
            "level_label": LEVEL_LABEL[risk_level],
            "security_level": security_level,
            "security_level_label": SECURITY_LEVEL_LABEL[security_level],
            "score": round(100.0 - safety, 1),
            "safety_score": round(safety, 1),
            "zone_name": zone.name,
            "discount_pct": round(sec_discount * 100, 2),
            "detail": zone.description,
            "source": zone.source,
        }
    else:
        risk_level, security_level = "medio", "media"
        security = {
            "kind": "security",
            "label": "Seguridad del sector",
            "level": risk_level,
            "level_label": LEVEL_LABEL[risk_level],
            "security_level": security_level,
            "security_level_label": SECURITY_LEVEL_LABEL[security_level],
            "score": 40.0,
            "safety_score": 60.0,
            "zone_name": "Sin datos de seguridad para la zona",
            "discount_pct": round(SECURITY_RISK_DISCOUNT[risk_level] * 100, 2),
            "detail": "No hay zonas de seguridad cargadas para esta ciudad; se aplica un descuento medio por defecto.",
            "source": None,
        }

    combined_discount = 1.0 - (1.0 - geological["discount_pct"] / 100.0) * (1.0 - security["discount_pct"] / 100.0)
    combined_level = combine_levels(geological["level"], security["level"])
    return {
        "geological": geological,
        "security": security,
        "combined_discount_pct": round(combined_discount * 100, 2),
        "risk_level": combined_level,
        "risk_level_label": LEVEL_LABEL[combined_level],
    }


def zone_to_dict(zone: RiskZone) -> dict[str, Any]:
    return {
        "id": zone.id,
        "city_id": zone.city_id,
        "sector_id": zone.sector_id,
        "kind": zone.kind,
        "name": zone.name,
        "risk_level": zone.risk_level,
        "risk_score": zone.risk_score,
        "safety_score": zone.safety_score,
        "discount_pct": round((zone.discount_pct or 0.0) * 100, 2),
        "description": zone.description,
        "source": zone.source,
        "center_lat": zone.center_lat,
        "center_lng": zone.center_lng,
        "radius_m": zone.radius_m,
        "geometry": zone.geometry,
    }
