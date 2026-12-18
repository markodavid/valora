"""Conector en vivo para Estately (Indianápolis, EE. UU.).

Estately incrusta los resultados de Indianápolis en el componente
`MapPage-react-component` (JSON de React on Rails). El conector lee ese JSON,
normaliza pies² a metros² y descarta terrenos y alquileres.

Nota legal: los datos provienen de MIBOR (MLS) vía Estately/IDX y su aviso indica
que son para uso personal y no comercial del consumidor. Antes de usar este conector
en producción con fines comerciales, revisa términos de uso y permisos con la fuente.
"""

from __future__ import annotations

import json
import math
import re
import time
from datetime import datetime, timezone
from typing import Any

import httpx

from ..services.valuation import SQFT_TO_M2
from .base import BaseScraper, ScrapedListing, ScraperBlocked, ScraperError

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
)

TYPE_MAP = {
    "house": "single_family",
    "single_family": "single_family",
    "single family": "single_family",
    "singlefamilyresidence": "single_family",
    "condo": "condo",
    "condominium": "condo",
    "townhouse": "townhouse",
    "townhome": "townhouse",
    "multi_family": "single_family",
    "duplex": "single_family",
    "land": "lote",
    "lots_land": "lote",
    "unimproved_land": "lote",
}


def _parse_price(value: Any) -> float:
    if isinstance(value, (int, float)):
        return float(value)
    digits = re.sub(r"[^\d.]", "", str(value or ""))
    try:
        return float(digits) if digits else 0.0
    except ValueError:
        return 0.0


def _parse_dt(value: Any) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


class EstatelyScraper(BaseScraper):
    source = "estately"
    label = "Estately (Indianápolis)"
    cities = ["indianapolis"]
    scraping_url = "https://www.estately.com/IN/Indianapolis"
    base_url = "https://www.estately.com"
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
    }

    def _extract_data(self, html: str) -> dict[str, Any]:
        match = re.search(r'<script[^>]*id="MapPage-react-component"[^>]*>(.*?)</script>', html, re.S)
        if not match:
            # Algunas respuestas usan el atributo data-react-class / data-react-props.
            alt = re.search(r'data-react-props="([^"]*mapPageData[^"]*)"', html)
            if not alt:
                raise ScraperError("Estately no devolvió el componente de resultados; la página pudo cambiar.")
            import html as html_lib

            return json.loads(html_lib.unescape(alt.group(1)))
        try:
            return json.loads(match.group(1))
        except json.JSONDecodeError as exc:
            raise ScraperError(f"No se pudo leer el JSON incrustado de Estately: {exc}") from exc

    def fetch(self, city_code: str, limit: int = 30, pages: int = 1) -> list[ScrapedListing]:
        if city_code != "indianapolis":
            raise ScraperError("El conector de Estately solo está configurado para Indianápolis.")

        allowed = self.robots_allowed(self.scraping_url, USER_AGENT)
        if allowed is False:
            raise ScraperBlocked("robots.txt de Estately no permite acceder a la URL de búsqueda configurada.")

        results: list[ScrapedListing] = []
        seen: set[str] = set()
        with httpx.Client(headers=self.headers, timeout=35.0, follow_redirects=True) as client:
            for page in range(1, pages + 1):
                if len(results) >= limit:
                    break
                if page > 1:
                    time.sleep(0.6)
                url = self.scraping_url + (f"?page={page}" if page > 1 else "")
                try:
                    response = client.get(url)
                except httpx.HTTPError as exc:
                    raise ScraperBlocked(f"No se pudo conectar con Estately: {exc}") from exc
                if response.status_code in (403, 429):
                    raise ScraperBlocked(f"Estately respondió {response.status_code}; intenta más tarde o reduce la frecuencia.")
                if response.status_code >= 400:
                    raise ScraperError(f"Estately respondió {response.status_code} para la página {page}.")
                data = self._extract_data(response.text)
                raw_listings = ((data.get("mapPageData") or {}).get("data")) or []
                if not raw_listings:
                    break
                for item in raw_listings:
                    if len(results) >= limit:
                        break
                    listing = self._parse(item)
                    if listing is None or listing.external_id in seen:
                        continue
                    seen.add(listing.external_id)
                    results.append(listing)
        return results

    def _parse(self, item: dict[str, Any]) -> ScrapedListing | None:
        prop = item.get("property") or {}
        if not prop or prop.get("rental") or prop.get("soldDate"):
            return None
        status = str(prop.get("status") or "")
        if status and status.lower() not in ("active", "for sale", "new"):
            return None
        raw_type = str(prop.get("propertyType") or "").lower()
        ptype = TYPE_MAP.get(raw_type)
        if ptype is None:
            return None  # terrenos, multifamiliares no residenciales, etc.

        price = _parse_price(prop.get("price"))
        sqft = prop.get("sqft")
        try:
            sqft = float(sqft)
        except (TypeError, ValueError):
            return None
        coords = prop.get("coords") or {}
        try:
            lat, lng = float(coords.get("lat")), float(coords.get("lng"))
        except (TypeError, ValueError):
            return None
        if price <= 0 or sqft <= 0 or math.isnan(lat) or math.isnan(lng):
            return None
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            return None

        seo_ld = str((item.get("seo") or {}).get("jsonLd") or "")
        year_match = re.search(r'"yearBuilt"\s*:\s*(\d{4})', seo_ld)
        current_year = datetime.now(timezone.utc).year
        age = current_year - int(year_match.group(1)) if year_match else 25
        age = max(0, min(age, 150))
        valid_from = _parse_dt((re.search(r'"validFrom"\s*:\s*"([^"]+)"', seo_ld) or [None, None])[1])

        rooms = int(prop.get("bedrooms") or 0)
        bathrooms = float(prop.get("bathrooms") or 0)
        if ptype == "lote":
            rooms, bathrooms, age, parking, floors, patio = 0, 0.0, 0, 0, 1, False
        else:
            parking = 1 if ptype in ("single_family", "townhouse") else 0
            floors = 2 if ptype == "townhouse" else 1
            patio = ptype in ("single_family", "townhouse")

        address = prop.get("address")
        city_name = prop.get("city") or "Indianapolis"
        state = prop.get("state") or "IN"
        zip_code = prop.get("zip")
        full_address = ", ".join(part for part in [address, f"{city_name}, {state} {zip_code or ''}".strip()] if part)

        link = prop.get("path") or ""
        url = f"{self.base_url}{link}" if link.startswith("/") else (link or None)
        images = prop.get("featuredImage") or []
        image_url = None
        if images:
            preferred = next((img for img in images if isinstance(img, dict) and img.get("width") == 636), images[0])
            if isinstance(preferred, dict):
                image_url = preferred.get("url")

        title_parts = [str(address or "Propiedad")]
        title = f"{title_parts[0]} · {rooms} bd · {sqft:.0f} sqft"[:300]
        external_id = str((item.get("mls") or {}).get("listingId") or (prop.get("lnForDisplay")) or item.get("id"))
        if not external_id or external_id == "None":
            external_id = str(item.get("id") or url or "")
        if not external_id:
            return None

        return ScrapedListing(
            source=self.source,
            external_id=external_id,
            title=title,
            property_type=ptype,
            price=price,
            currency="USD",
            area_m2=round(sqft * SQFT_TO_M2, 2),
            lat=lat,
            lng=lng,
            rooms=max(0, rooms),
            bathrooms=max(0.0, bathrooms),
            parking=parking,
            age_years=age,
            condition="bueno",
            paint="buena",
            bathroom_condition="buenos",
            floors=floors,
            patio=patio,
            stratum=None,
            address=full_address[:255] if full_address else None,
            neighborhood=None,
            description=None,
            url=url,
            image_url=image_url,
            published_at=valid_from or datetime.now(timezone.utc),
            raw={
                "location_names": [],
                "mls": (item.get("mls") or {}).get("acronym"),
                "estately_id": item.get("id"),
                "year_built": int(year_match.group(1)) if year_match else None,
            },
        )
