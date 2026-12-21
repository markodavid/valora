from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .routers import (
    auth,
    catalog,
    comparables,
    estimates,
    legal,
    org,
    portfolio,
    profiles,
    properties,
    renovations,
    risk,
    scraping,
)
from .seed import init_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Valora API",
    version="0.1.0",
    description=(
        "API de valoración inmobiliaria por comparables para Bogotá, Cali, Funza e Indianápolis. "
        "Incluye catálogo geoespacial, riesgo geológico y seguridad, análisis de compra-venta, "
        "ingesta CSV y conectores de scraping."
    ),
    lifespan=lifespan,
)

origins = [origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", tags=["health"])
def health() -> dict:
    return {"status": "ok", "service": settings.app_name, "version": "0.1.0"}


for router in (
    auth.router,
    catalog.router,
    risk.router,
    properties.router,
    estimates.router,
    portfolio.router,
    renovations.router,
    profiles.router,
    legal.router,
    scraping.router,
    comparables.router,
    org.router,
):
    app.include_router(router)
