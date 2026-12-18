"""Conector en vivo para Fincaraiz (Bogotá).

Fincaraiz renderiza la búsqueda en servidor e incrusta las publicaciones en
`__NEXT_DATA__` (JSON de Next.js). El conector hace una petición HTTP por página,
respeta un intervalo entre solicitudes y normaliza los campos al modelo interno.
Los selectores/estructura pueden cambiar cuando el portal se actualice.
"""

from __future__ import annotations

import json
import math
import re
import time
from datetime import datetime, timezone
from typing import Any

import httpx

from .base import BaseScraper, ScrapedListing, ScraperBlocked, ScraperError

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
)


def _to_float(value: Any, default: float = 0.0) -> float:
    if value is None or value == "":
        return default
    try:
        return float(str(value).replace(",", "").strip())
    except (TypeError, ValueError):
        return default


def _to_int(value: Any, default: int = 0) -> int:
    try:
        return int(round(_to_float(value, float(default))))
    except (TypeError, ValueError):
        return default


def _parse_date(value: Any) -> datetime | None:
    if not value:
        return None
    text = str(value).strip()
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
            return datetime.fromisoformat(text).replace(tzinfo=timezone.utc)
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _names_from_location(value: Any) -> list[str]:
    result: list[str] = []
    if isinstance(value, dict):
        name = value.get("name")
        if name:
            result.append(str(name))
    elif isinstance(value, list):
        for entry in value:
            if isinstance(entry, dict) and entry.get("name"):
                result.append(str(entry["name"]))
            elif isinstance(entry, str):
                result.append(entry)
    elif isinstance(value, str):
        result.append(value)
    return result


class FincaraizScraper(BaseScraper):
    source = "fincaraiz"
    label = "Fincaraiz"
    cities = ["bogota", "cali", "funza"]
    scraping_url = "https://www.fincaraiz.com.co/venta/apartamentos/bogota/bogota-dc"
    base_url = "https://www.fincaraiz.com.co"
    # Ciudad -> {tipo interno: segmento de URL de búsqueda}
    city_paths: dict[str, dict[str, str]] = {
        "bogota": {
            "apartamento": "/venta/apartamentos/bogota/bogota-dc",
            "casa": "/venta/casas/bogota/bogota-dc",
            "apartaestudio": "/venta/apartaestudios/bogota/bogota-dc",
            "lote": "/venta/lotes/bogota/bogota-dc",
        },
        "cali": {
            "apartamento": "/venta/apartamentos/cali/valle-del-cauca",
            "casa": "/venta/casas/cali/valle-del-cauca",
            "apartaestudio": "/venta/apartaestudios/cali/valle-del-cauca",
            "lote": "/venta/lotes/cali/valle-del-cauca",
        },
        "funza": {
            "apartamento": "/venta/apartamentos/funza/cundinamarca",
            "casa": "/venta/casas/funza/cundinamarca",
            "lote": "/venta/lotes/funza/cundinamarca",
        },
    }
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-CO,es;q=0.9,en;q=0.8",
    }

    def _extract_next_data(self, html: str) -> dict[str, Any]:
        match = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
        if not match:
            raise ScraperError("Fincaraiz no devolvió __NEXT_DATA__; la estructura de la página pudo cambiar.")
        try:
            return json.loads(match.group(1))
        except json.JSONDecodeError as exc:
            raise ScraperError(f"No se pudo leer el JSON incrustado de Fincaraiz: {exc}") from exc

    def fetch(self, city_code: str, limit: int = 30, pages: int = 1) -> list[ScrapedListing]:
        paths = self.city_paths.get(city_code)
        if not paths:
            raise ScraperError("El conector de Fincaraiz está configurado para Bogotá, Cali y Funza.")

        allowed = self.robots_allowed(self.base_url + next(iter(paths.values())), USER_AGENT)
        if allowed is False:
            raise ScraperBlocked("robots.txt de Fincaraiz no permite acceder a las URLs de búsqueda configuradas.")

        per_type = max(1, math.ceil(limit / len(paths)))
        collected: list[ScrapedListing] = []
        seen: set[str] = set()
        first_request = True

        with httpx.Client(headers=self.headers, timeout=35.0, follow_redirects=True) as client:
            for fallback_type, path in paths.items():
                taken = 0
                for page in range(1, pages + 1):
                    if taken >= per_type or len(collected) >= limit:
                        break
                    url = f"{self.base_url}{path}" + (f"/pagina{page}" if page > 1 else "")
                    if not first_request:
                        time.sleep(0.6)
                    first_request = False
                    try:
                        response = client.get(url)
                    except httpx.HTTPError as exc:
                        raise ScraperBlocked(f"No se pudo conectar con Fincaraiz: {exc}") from exc
                    if response.status_code in (403, 429):
                        raise ScraperBlocked(f"Fincaraiz respondió {response.status_code}; intenta más tarde o reduce la frecuencia.")
                    if response.status_code >= 400:
                        # Un tipo de inmueble puede no tener resultados en algunas páginas: continuar con el siguiente.
                        break

                    data = self._extract_next_data(response.text)
                    try:
                        raw_listings = data["props"]["pageProps"]["fetchResult"]["searchFast"]["data"] or []
                    except (KeyError, TypeError):
                        raw_listings = []
                    if not raw_listings:
                        break

                    for raw in raw_listings:
                        if taken >= per_type or len(collected) >= limit:
                            break
                        listing = self._parse(raw, fallback_type)
                        if listing is None or listing.external_id in seen:
                            continue
                        seen.add(listing.external_id)
                        collected.append(listing)
                        taken += 1
        return collected[:limit]

    def _parse(self, raw: dict[str, Any], fallback_type: str) -> ScrapedListing | None:
        try:
            property_id = raw.get("id")
            price_data = raw.get("price") or {}
            amount = _to_float(price_data.get("amount"))
            area = _to_float(raw.get("m2") or raw.get("m2Built") or raw.get("m2apto"))
            lat = _to_float(raw.get("latitude"), default=float("nan"))
            lng = _to_float(raw.get("longitude"), default=float("nan"))
            if not property_id or amount <= 0 or area <= 0 or math.isnan(lat) or math.isnan(lng):
                return None
            if not (-90 <= lat <= 90 and -180 <= lng <= 180):
                return None

            raw_type = ((raw.get("property_type") or {}).get("name") or "").lower()
            if "apartaestudio" in raw_type:
                ptype = "apartaestudio"
            elif "lote" in raw_type or "terreno" in raw_type:
                ptype = "lote"
            elif "casa" in raw_type:
                ptype = "casa"
            elif "apartamento" in raw_type:
                ptype = "apartamento"
            else:
                ptype = fallback_type

            tech = {item.get("field"): item.get("value") for item in raw.get("technicalSheet") or [] if isinstance(item, dict)}
            facilities = [str(item.get("name", "")).lower() for item in raw.get("facilities") or [] if isinstance(item, dict)]

            def has_facility(*needles: str) -> bool:
                return any(needle in name for name in facilities for needle in needles)

            state = str(tech.get("construction_state_name") or "").lower()
            condition = "excelente" if ("nuevo" in state or "construcción" in state or "construccion" in state) else "bueno"

            age = _to_int(raw.get("antiquity"))
            if age == 0 and tech.get("constructionYear"):
                age = self._age_from_construction_year(str(tech["constructionYear"]))
            if "nuevo" in state:
                age = 0

            flooring = any(
                "piso" in name and any(k in name for k in ("madera", "laminado", "baldosa", "mármol", "marmol", "alfombra"))
                for name in facilities
            )
            rooms = _to_int(raw.get("bedrooms") or raw.get("rooms") or tech.get("bedrooms"))
            bathrooms = _to_float(raw.get("bathrooms") or tech.get("bathrooms"))
            parking = _to_int(raw.get("garage") or tech.get("garage"))

            floors_raw = _to_int(tech.get("story") or tech.get("floor") or raw.get("floorsCount"))
            floors = max(1, min(10, floors_raw or 1))
            patio = has_facility("terraza", "jardín", "jardin", "balcón", "balcon", "patio")
            stratum_raw = _to_int(raw.get("stratum"))
            stratum = stratum_raw if 1 <= stratum_raw <= 6 else None

            locations = raw.get("locations") or {}
            location_names: list[str] = []
            for key in ("location_main", "neighbourhood", "locality", "commune", "zone"):
                location_names.extend(_names_from_location(locations.get(key)))
            location_names = list(dict.fromkeys(location_names))
            main_name = (locations.get("location_main") or {}).get("name") if isinstance(locations.get("location_main"), dict) else None
            neighborhood = main_name or (location_names[0] if location_names else None)

            images = raw.get("images") or []
            image_url = None
            if images and isinstance(images[0], dict):
                image_url = images[0].get("image")
            image_url = image_url or raw.get("img")

            link = raw.get("link") or ""
            url = f"{self.base_url}{link}" if link.startswith("/") else (link or None)

            title = raw.get("title") or f"{ptype.capitalize()} en venta en {neighborhood or 'Bogotá'}"
            published_at = _parse_date(raw.get("created_at")) or _parse_date(raw.get("updated_at"))
            description = (raw.get("description") or "")[:1200] or None
            address = raw.get("address") if raw.get("showAddress") else None

            price_currency = ((price_data.get("currency") or {}).get("name") or "$").upper()
            currency = "COP" if price_currency in ("$", "COP", "PESO", "PESOS") else price_currency
            # Fincaraiz Colombia publica en pesos; si el monto viniera en USD, se descarta para no mezclar monedas.
            if currency != "COP":
                return None

            if ptype == "lote":
                rooms, bathrooms, parking, age, floors, patio, stratum = 0, 0.0, 0, 0, 1, False, None
                condition = "bueno"

            return ScrapedListing(
                source=self.source,
                external_id=str(property_id),
                title=str(title)[:300],
                property_type=ptype,
                price=amount,
                currency="COP",
                area_m2=area,
                lat=lat,
                lng=lng,
                rooms=max(0, rooms),
                bathrooms=max(0.0, bathrooms),
                parking=max(0, parking),
                age_years=max(0, min(age, 150)),
                condition=condition,
                paint="buena",
                bathroom_condition="buenos",
                floors=floors,
                patio=patio,
                stratum=stratum,
                address=str(address)[:255] if address else None,
                neighborhood=str(neighborhood)[:120] if neighborhood else None,
                description=description,
                url=url,
                image_url=image_url,
                published_at=published_at,
                raw={
                    "location_names": location_names[:10],
                    "state": state or None,
                    "has_flooring_info": flooring,
                    "price_usd_ref": raw.get("price_amount_usd"),
                },
            )
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _age_from_construction_year(text: str) -> int:
        numbers = [int(n) for n in re.findall(r"\d+", text)]
        if not numbers:
            if "más de" in text or "mas de" in text:
                return 30
            return 0
        if "más de" in text or "mas de" in text:
            return numbers[0]
        if len(numbers) >= 2:
            return int(round((numbers[0] + numbers[1]) / 2))
        return numbers[0]
