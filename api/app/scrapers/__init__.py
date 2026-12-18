"""Registro de conectores de datos y metadatos de fuentes."""

from __future__ import annotations

from typing import Any

from .base import BaseScraper, ScrapedListing, ScraperBlocked, ScraperError, ScraperUnavailable
from .estately import EstatelyScraper
from .fincaraiz import FincaraizScraper

SOURCES: list[dict[str, Any]] = [
    {
        "code": "fincaraiz",
        "name": "Fincaraiz",
        "status": "live",
        "cities": ["bogota", "cali", "funza"],
        "description": (
            "Extrae apartamentos, casas, apartaestudios y lotes en venta en Bogotá, Cali y Funza desde la página de resultados. "
            "Lee el JSON estructurado (__NEXT_DATA__) que el portal incrusta en el HTML, sin navegador."
        ),
        "legal_note": (
            "Respeta robots.txt y los términos de uso de Fincaraiz. Uso previsto: referencias de mercado; "
            "revisa permisos antes de un uso comercial masivo y no revendas los datos."
        ),
        "scraping_url": FincaraizScraper.scraping_url,
    },
    {
        "code": "estately",
        "name": "Estately",
        "status": "live",
        "cities": ["indianapolis"],
        "description": (
            "Extrae casas, condos y townhouses en venta en Indianápolis leyendo el JSON de resultados "
            "del componente de mapa. Convierte pies² a m² y descarta terrenos y alquileres."
        ),
        "legal_note": (
            "Los listados provienen de MIBOR/IDX vía Estately; el aviso IDX los restringe a uso personal "
            "no comercial del consumidor. Requiere acuerdo o revisión legal antes de uso comercial."
        ),
        "scraping_url": EstatelyScraper.scraping_url,
    },
    {
        "code": "metrocuadrado",
        "name": "Metrocuadrado",
        "status": "planned",
        "cities": ["bogota"],
        "description": (
            "Portal con resultados renderizados en el cliente. El conector requiere Playwright y "
            "selectores DOM actualizados; no se activa en la demo para no simular datos."
        ),
        "legal_note": "Revisa robots.txt y términos de uso antes de implementar extracción automatizada.",
        "scraping_url": "https://www.metrocuadrado.com/apartamento/venta/bogota/bogota/",
    },
    {
        "code": "habi",
        "name": "Habi",
        "status": "planned",
        "cities": ["bogota"],
        "description": (
            "Habi comercializa inventario propio. El siguiente paso es identificar su portal de venta o "
            "un convenio/API con la empresa; el adaptador está reservado en el registro."
        ),
        "legal_note": "Requiere autorización o acuerdo con Habi para usar su inventario.",
        "scraping_url": "https://habi.co/",
    },
    {
        "code": "realtor",
        "name": "Realtor.com / Zillow",
        "status": "planned",
        "cities": ["indianapolis"],
        "description": (
            "Portales con protección anti-bot (responden 403/429 a peticiones HTTP simples). "
            "Un conector robusto requiere Playwright y aun así puede ser bloqueado; se recomienda acuerdo de datos MLS."
        ),
        "legal_note": "Términos de uso restrictivos y protección anti-bot. No implementar sin revisión legal.",
        "scraping_url": "https://www.zillow.com/indianapolis-in/",
    },
    {
        "code": "csv",
        "name": "Importación CSV",
        "status": "file",
        "cities": ["bogota", "cali", "funza", "indianapolis"],
        "description": (
            "Carga comparables propios desde un archivo CSV (plantilla disponible en la pantalla de comparables). "
            "Los datos quedan aislados por organización."
        ),
        "legal_note": "La inmobiliaria es responsable de la licitud y exactitud de los datos que importa.",
        "scraping_url": None,
    },
    {
        "code": "demo",
        "name": "Datos demo",
        "status": "internal",
        "cities": ["bogota", "cali", "funza", "indianapolis"],
        "description": (
            "Semilla sintética y determinista (1.070 publicaciones: Bogotá, Cali, Funza e Indianápolis, "
            "incluye apartamentos, casas y lotes) para probar la aplicación sin red. Se identifica con la etiqueta «Demo»."
        ),
        "legal_note": "Datos ficticios; no representan ofertas reales del mercado.",
        "scraping_url": None,
        "is_demo": True,
    },
]

_SCRAPERS: dict[str, BaseScraper] = {
    "fincaraiz": FincaraizScraper(),
    "estately": EstatelyScraper(),
}


def get_source(code: str) -> dict[str, Any] | None:
    return next((source for source in SOURCES if source["code"] == code), None)


def get_scraper(source: str) -> BaseScraper:
    scraper = _SCRAPERS.get(source)
    if scraper is not None:
        return scraper
    info = get_source(source)
    if info is None or info["status"] == "planned":
        raise ScraperUnavailable(
            f"La fuente «{source}» aún no tiene un conector activo. "
            "Consulta las notas de la fuente: requiere Playwright/selectores o un acuerdo de datos."
        )
    raise ScraperUnavailable(f"La fuente «{source}» no permite extracción automática.")


__all__ = [
    "SOURCES",
    "BaseScraper",
    "ScrapedListing",
    "ScraperBlocked",
    "ScraperError",
    "ScraperUnavailable",
    "get_source",
    "get_scraper",
]
