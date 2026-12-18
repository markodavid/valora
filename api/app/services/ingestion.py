"""Ingesta y normalización de publicaciones (scraping y CSV)."""

from __future__ import annotations

import csv
import io
import re
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import SessionLocal
from ..models import City, Property, ScrapeJob, Sector
from ..scrapers import ScraperError, ScrapedListing, get_scraper
from .valuation import SQFT_TO_M2, find_nearest_sector, normalize_text, type_label

TYPE_SYNONYMS = {
    "apartamento": "apartamento",
    "apartment": "apartamento",
    "apto": "apartamento",
    "apartaestudio": "apartaestudio",
    "apartamento_estudio": "apartaestudio",
    "studio": "apartaestudio",
    "estudio": "apartaestudio",
    "casa": "casa",
    "house": "casa",
    "single_family": "single_family",
    "singlefamily": "single_family",
    "single_family_residence": "single_family",
    "townhouse": "townhouse",
    "townhome": "townhouse",
    "adosado": "townhouse",
    "casa_adosada": "townhouse",
    "condo": "condo",
    "condominio": "condo",
    "condominium": "condo",
    "lote": "lote",
    "lot": "lote",
    "land": "lote",
    "terreno": "lote",
    "lote_urbano": "lote",
}

CONDITION_SYNONYMS = {
    "excelente": "excelente",
    "nuevo": "excelente",
    "nueva": "excelente",
    "a_estrenar": "excelente",
    "bueno": "bueno",
    "buena": "bueno",
    "regular": "regular",
    "malo": "malo",
    "mala": "malo",
    "para_remodelar": "malo",
    "para_remodelar_o_reformar": "malo",
}
PAINT_SYNONYMS = {
    "recien_pintada": "recien_pintada",
    "recien_pintado": "recien_pintada",
    "nueva": "recien_pintada",
    "buena": "buena",
    "bueno": "buena",
    "requiere_pintura": "requiere_pintura",
    "regular": "requiere_pintura",
    "mala": "requiere_pintura",
}
BATHROOM_SYNONYMS = {
    "remodelados": "remodelados",
    "remodelado": "remodelados",
    "buenos": "buenos",
    "bueno": "buenos",
    "regulares": "regulares",
    "regular": "regulares",
}


def normalize_property_type(value: Any, city: City | None = None) -> str:
    key = normalize_text(str(value or "")).replace(" ", "_").replace("-", "_")
    if key in TYPE_SYNONYMS:
        return TYPE_SYNONYMS[key]
    if city is not None and city.area_unit == "sqft":
        return "single_family"
    return "apartamento"


def normalize_attribute(value: Any, table: dict[str, str], default: str) -> str:
    key = normalize_text(str(value or "")).replace(" ", "_").replace("-", "_")
    return table.get(key, default)


def assign_sector(db: Session, city: City, lat: float, lng: float, names: list[str] | None = None) -> Sector | None:
    sectors = list(db.scalars(select(Sector).where(Sector.city_id == city.id)))
    if not sectors:
        return None
    normalized_names = [normalize_text(name) for name in (names or []) if name]
    for sector in sectors:
        pattern = re.compile(rf"\b{re.escape(normalize_text(sector.name))}\b")
        if any(pattern.search(name) for name in normalized_names):
            return sector
    max_km = 12.0 if city.area_unit == "sqm" else 20.0
    return find_nearest_sector(sectors, lat, lng, max_km=max_km)


def _listing_fields(listing: ScrapedListing) -> dict[str, Any]:
    return {
        "source": listing.source,
        "external_id": listing.external_id,
        "title": listing.title,
        "property_type": listing.property_type,
        "operation": "venta",
        "price": listing.price,
        "currency": listing.currency,
        "area_m2": listing.area_m2,
        "rooms": listing.rooms,
        "bathrooms": listing.bathrooms,
        "parking": listing.parking,
        "age_years": listing.age_years,
        "condition": listing.condition,
        "paint": listing.paint,
        "bathroom_condition": listing.bathroom_condition,
        "floors": listing.floors,
        "patio": listing.patio,
        "stratum": listing.stratum,
        "lat": listing.lat,
        "lng": listing.lng,
        "address": listing.address,
        "neighborhood": listing.neighborhood,
        "url": listing.url,
        "image_url": listing.image_url,
        "description": listing.description,
        "published_at": listing.published_at,
        "raw": listing.raw or {},
    }


def upsert_listing(
    db: Session, city: City, listing: ScrapedListing, org_id: int | None = None
) -> tuple[str, Property]:
    now = datetime.now(timezone.utc)
    names = [listing.neighborhood or ""] + list((listing.raw or {}).get("location_names") or [])
    sector = assign_sector(db, city, listing.lat, listing.lng, names)
    fields = _listing_fields(listing)
    existing = db.scalar(
        select(Property).where(Property.source == listing.source, Property.external_id == listing.external_id)
    )
    if existing is not None:
        for key, value in fields.items():
            setattr(existing, key, value)
        existing.sector_id = sector.id if sector else None
        existing.scraped_at = now
        existing.is_active = True
        return "updated", existing

    prop = Property(
        org_id=org_id,
        city_id=city.id,
        sector_id=sector.id if sector else None,
        scraped_at=now,
        is_active=True,
        **fields,
    )
    db.add(prop)
    return "created", prop


# ----------------------------------------------------------------------------- trabajos de scraping
def run_scrape_job(job_id: int) -> None:
    """Ejecuta un trabajo de scraping en segundo plano usando su propia sesión."""
    db = SessionLocal()
    try:
        job = db.get(ScrapeJob, job_id)
        if job is None:
            return
        job.status = "running"
        job.started_at = datetime.now(timezone.utc)
        db.commit()

        city = db.scalar(select(City).where(City.code == job.city_code))
        if city is None:
            raise ScraperError(f"Ciudad desconocida: {job.city_code}")
        scraper = get_scraper(job.source)
        listings = scraper.fetch(job.city_code, limit=job.limit_count, pages=job.pages)

        created = updated = 0
        for listing in listings:
            try:
                with db.begin_nested():
                    status, _ = upsert_listing(db, city, listing, org_id=None)
                if status == "created":
                    created += 1
                else:
                    updated += 1
            except Exception:
                continue

        job = db.get(ScrapeJob, job_id)
        if job is not None:
            job.found_count = len(listings)
            job.created_count = created
            job.updated_count = updated
            job.status = "success"
            job.message = (
                f"{len(listings)} publicaciones procesadas: {created} nuevas y {updated} actualizadas."
                if listings
                else "La fuente respondió sin publicaciones nuevas."
            )
            job.finished_at = datetime.now(timezone.utc)
            db.commit()
    except ScraperError as exc:
        db.rollback()
        job = db.get(ScrapeJob, job_id)
        if job is not None:
            job.status = "error"
            job.error = str(exc)
            job.finished_at = datetime.now(timezone.utc)
            db.commit()
    except Exception as exc:  # pragma: no cover - red / parseo inesperado
        db.rollback()
        job = db.get(ScrapeJob, job_id)
        if job is not None:
            job.status = "error"
            job.error = f"Error inesperado durante la extracción: {exc}"
            job.finished_at = datetime.now(timezone.utc)
            db.commit()
    finally:
        db.close()


# ----------------------------------------------------------------------------- CSV
HEADER_ALIASES: dict[str, set[str]] = {
    "title": {"titulo", "title", "nombre", "name"},
    "property_type": {"tipo", "tipo_inmueble", "tipo_de_inmueble", "property_type", "type"},
    "price": {"precio", "price", "valor", "value", "precio_venta"},
    "currency": {"moneda", "currency"},
    "area": {"area", "area_m2", "m2", "metros", "metros_cuadrados", "area_local", "area_sqft", "sqft", "pies2", "ft2"},
    "area_unit": {"unidad_area", "area_unit", "unidad"},
    "rooms": {"habitaciones", "cuartos", "rooms", "bedrooms", "alcobas"},
    "bathrooms": {"banos", "bathrooms", "baths", "banos_totales"},
    "parking": {"parqueaderos", "parking", "garajes", "garage", "parqueadero"},
    "age_years": {"antiguedad", "age", "age_years", "anos", "edad"},
    "condition": {"estado", "estado_general", "condition"},
    "paint": {"pintura", "paint"},
    "bathroom_condition": {"estado_banos", "estado_de_banos", "estado_del_bano", "bathroom_condition"},
    "floors": {"pisos", "floors", "niveles"},
    "patio": {"patio", "terraza", "patio_terraza"},
    "stratum": {"estrato", "stratum"},
    "lat": {"lat", "latitud", "latitude"},
    "lng": {"lng", "lon", "longitud", "longitude"},
    "address": {"direccion", "address"},
    "neighborhood": {"barrio", "sector", "neighborhood", "zona"},
    "url": {"url", "link", "enlace"},
    "image_url": {"imagen", "image_url", "image", "foto"},
    "external_id": {"external_id", "id", "codigo"},
    "description": {"descripcion", "description"},
    "published_at": {"fecha_publicacion", "published_at", "fecha"},
}

TRUE_VALUES = {"1", "true", "si", "yes", "y", "x", "con", "sí"}


def _norm_header(value: str) -> str:
    return normalize_text(value).replace(" ", "_").replace("-", "_").strip("_")


def _parse_float(value: Any) -> float | None:
    if value is None:
        return None
    text = str(value).strip().replace(" ", "")
    if not text:
        return None
    # Acepta "1.200.000" (miles con punto) y "1,5" (decimal con coma).
    if text.count(",") == 1 and text.count(".") >= 1 and text.rfind(",") > text.rfind("."):
        text = text.replace(".", "").replace(",", ".")
    elif text.count(",") == 1 and text.count(".") == 0:
        text = text.replace(",", ".")
    else:
        text = text.replace(",", "")
    try:
        return float(text)
    except ValueError:
        return None


def _parse_bool(value: Any) -> bool:
    return normalize_text(str(value or "")) in TRUE_VALUES


def _parse_date(value: Any) -> datetime | None:
    text = str(value or "").strip()
    if not text:
        return None
    for fmt in (None, "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d"):
        try:
            if fmt is None:
                parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
            else:
                parsed = datetime.strptime(text, fmt)
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return None


def import_csv_text(db: Session, org_id: int, city: City, text: str) -> dict[str, Any]:
    sample = text[:4096]
    delimiter = ","
    try:
        delimiter = csv.Sniffer().sniff(sample, delimiters=",;\t|").delimiter
    except csv.Error:
        counts = {d: sample.count(d) for d in (",", ";", "\t", "|")}
        delimiter = max(counts, key=counts.get) if any(counts.values()) else ","

    reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    if not reader.fieldnames:
        return {"total_rows": 0, "created": 0, "updated": 0, "skipped": 0, "errors": ["El archivo está vacío o no tiene encabezados."]}

    header_map: dict[str, str] = {}
    for original in reader.fieldnames:
        normalized = _norm_header(original or "")
        canonical = next((key for key, aliases in HEADER_ALIASES.items() if normalized in aliases), None)
        if canonical and canonical not in header_map.values():
            header_map[original] = canonical

    default_type = "single_family" if city.area_unit == "sqft" else "apartamento"
    now = datetime.now(timezone.utc)
    created = updated = skipped = 0
    errors: list[str] = []
    total_rows = 0

    for row_number, raw_row in enumerate(reader, start=2):
        if not any(str(v or "").strip() for v in raw_row.values()):
            continue
        total_rows += 1
        row: dict[str, Any] = {}
        area_header = ""
        for original, canonical in header_map.items():
            value = raw_row.get(original)
            if value is not None and str(value).strip() != "":
                row[canonical] = str(value).strip()
                if canonical == "area":
                    area_header = _norm_header(original)

        def fail(message: str) -> None:
            nonlocal skipped
            skipped += 1
            if len(errors) < 25:
                errors.append(f"Fila {row_number}: {message}")

        price = _parse_float(row.get("price"))
        area = _parse_float(row.get("area"))
        lat = _parse_float(row.get("lat"))
        lng = _parse_float(row.get("lng"))
        if price is None or price <= 0:
            fail("precio inválido o faltante.")
            continue
        if area is None or area <= 0:
            fail("área inválida o faltante.")
            continue
        if lat is None or lng is None or not (-90 <= lat <= 90 and -180 <= lng <= 180):
            fail("latitud/longitud inválidas o faltantes.")
            continue

        currency = (row.get("currency") or city.currency).upper()
        if currency in ("$", "PESOS", "COP$"):
            currency = "COP"
        if currency == "US$":
            currency = "USD"
        if currency != city.currency:
            fail(f"moneda {currency} no coincide con la ciudad ({city.currency}).")
            continue

        unit = normalize_text(row.get("area_unit") or "")
        if unit in ("sqft", "ft2", "pies2", "pie2"):
            area_unit = "sqft"
        elif unit in ("sqm", "m2", "metros", "metros_cuadrados"):
            area_unit = "sqm"
        elif area_header in ("area_sqft", "sqft", "pies2", "ft2"):
            area_unit = "sqft"
        elif area_header in ("area_m2", "m2", "metros_cuadrados"):
            area_unit = "sqm"
        else:
            area_unit = city.area_unit
        area_m2 = area * SQFT_TO_M2 if area_unit == "sqft" else area

        raw_id = row.get("external_id")
        external_id = f"org{org_id}-{raw_id}" if raw_id else f"org{org_id}-{uuid.uuid4().hex[:12]}"
        ptype = normalize_property_type(row.get("property_type"), city) if row.get("property_type") else default_type
        neighborhood = row.get("neighborhood")
        sector = assign_sector(db, city, lat, lng, [neighborhood] if neighborhood else [])
        title = row.get("title") or f"{type_label(ptype)} en venta en {neighborhood or city.name}"

        fields = {
            "source": "csv",
            "external_id": external_id,
            "title": title[:300],
            "property_type": ptype,
            "operation": "venta",
            "price": round(price, 2),
            "currency": city.currency,
            "area_m2": round(area_m2, 2),
            "rooms": max(0, int(_parse_float(row.get("rooms")) or 0)),
            "bathrooms": max(0.0, _parse_float(row.get("bathrooms")) or 0.0),
            "parking": max(0, int(_parse_float(row.get("parking")) or 0)),
            "age_years": max(0, min(150, int(_parse_float(row.get("age_years")) or 0))),
            "condition": normalize_attribute(row.get("condition"), CONDITION_SYNONYMS, "bueno"),
            "paint": normalize_attribute(row.get("paint"), PAINT_SYNONYMS, "buena"),
            "bathroom_condition": normalize_attribute(row.get("bathroom_condition"), BATHROOM_SYNONYMS, "buenos"),
            "floors": max(1, min(10, int(_parse_float(row.get("floors")) or 1))),
            "patio": _parse_bool(row.get("patio")),
            "stratum": int(_parse_float(row.get("stratum"))) if row.get("stratum") and _parse_float(row.get("stratum")) else None,
            "lat": lat,
            "lng": lng,
            "address": (row.get("address") or None),
            "neighborhood": neighborhood,
            "url": row.get("url") or None,
            "image_url": row.get("image_url") or None,
            "description": row.get("description") or "Comparable importado desde CSV.",
            "published_at": _parse_date(row.get("published_at")) or now,
            "raw": {"import": "csv"},
        }

        try:
            with db.begin_nested():
                existing = db.scalar(
                    select(Property).where(
                        Property.source == "csv",
                        Property.external_id == external_id,
                        Property.org_id == org_id,
                    )
                )
                if existing is not None:
                    for key, value in fields.items():
                        setattr(existing, key, value)
                    existing.sector_id = sector.id if sector else None
                    existing.scraped_at = now
                    existing.is_active = True
                    updated += 1
                else:
                    db.add(
                        Property(
                            org_id=org_id,
                            city_id=city.id,
                            sector_id=sector.id if sector else None,
                            scraped_at=now,
                            is_active=True,
                            **fields,
                        )
                    )
                    created += 1
        except Exception as exc:  # pragma: no cover
            skipped += 1
            if len(errors) < 25:
                errors.append(f"Fila {row_number}: no se pudo guardar ({exc}).")

    db.commit()
    if not header_map:
        errors.insert(0, "No se reconocieron columnas. Usa la plantilla de importación.")
    return {"total_rows": total_rows, "created": created, "updated": updated, "skipped": skipped, "errors": errors}


def import_csv_bytes(db: Session, org_id: int, city: City, content: bytes) -> dict[str, Any]:
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = content.decode("latin-1", errors="replace")
    return import_csv_text(db, org_id, city, text)


CSV_TEMPLATE_HEADERS = [
    "titulo",
    "tipo",
    "precio",
    "area",
    "habitaciones",
    "banos",
    "parqueaderos",
    "antiguedad",
    "estado",
    "pintura",
    "estado_banos",
    "pisos",
    "patio",
    "estrato",
    "lat",
    "lng",
    "barrio",
    "direccion",
    "url",
    "imagen",
]
