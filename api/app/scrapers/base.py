from __future__ import annotations

import urllib.robotparser
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any
from urllib.parse import urlparse


class ScraperError(Exception):
    """Error controlado de un conector de datos."""


class ScraperUnavailable(ScraperError):
    """El conector existe pero requiere dependencias opcionales (p. ej. Playwright)."""


class ScraperBlocked(ScraperError):
    """La fuente bloqueó la solicitud o robots.txt no permite el acceso."""


@dataclass
class ScrapedListing:
    source: str
    external_id: str
    title: str
    property_type: str
    price: float
    currency: str
    area_m2: float
    lat: float
    lng: float
    rooms: int = 0
    bathrooms: float = 0.0
    parking: int = 0
    age_years: int = 0
    condition: str = "bueno"
    paint: str = "buena"
    bathroom_condition: str = "buenos"
    floors: int = 1
    patio: bool = False
    stratum: int | None = None
    address: str | None = None
    neighborhood: str | None = None
    description: str | None = None
    url: str | None = None
    image_url: str | None = None
    published_at: datetime | None = None
    raw: dict[str, Any] = field(default_factory=dict)


class BaseScraper(ABC):
    source: str = ""
    label: str = ""
    cities: list[str] = []
    scraping_url: str | None = None

    def __init__(self) -> None:
        self._robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}

    def robots_allowed(self, url: str, user_agent: str = "*") -> bool | None:
        """Consulta robots.txt de forma best-effort.

        Devuelve True/False si robots.txt se pudo leer, o None si la fuente lo bloquea
        (algunos portales responden 403 a robots.txt). Los conectores deciden qué hacer
        ante None; la revisión legal de cada fuente es responsabilidad del operador.
        """
        parsed = urlparse(url)
        origin = f"{parsed.scheme}://{parsed.netloc}"
        if origin not in self._robots:
            import httpx

            parser: urllib.robotparser.RobotFileParser | None = None
            try:
                response = httpx.get(
                    f"{origin}/robots.txt",
                    timeout=10.0,
                    follow_redirects=True,
                    headers={"User-Agent": user_agent},
                )
                if response.status_code == 200 and "<html" not in response.text[:200].lower():
                    parser = urllib.robotparser.RobotFileParser()
                    parser.parse(response.text.splitlines())
            except httpx.HTTPError:
                parser = None
            self._robots[origin] = parser
        parser = self._robots[origin]
        if parser is None:
            return None
        try:
            return parser.can_fetch(user_agent, url)
        except Exception:  # pragma: no cover - robots mal formado
            return None

    @abstractmethod
    def fetch(self, city_code: str, limit: int, pages: int) -> list[ScrapedListing]:
        """Devuelve publicaciones normalizadas de la ciudad indicada."""
