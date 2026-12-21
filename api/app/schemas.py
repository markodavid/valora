from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


# ---------- Auth / organización ----------
class RegisterRequest(BaseModel):
    org_name: str = Field(min_length=2, max_length=120)
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: str
    org_id: int


class OrganizationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    plan: str


class OrganizationDetail(OrganizationOut):
    created_at: datetime
    member_count: int = 0
    estimates_count: int = 0
    listings_count: int = 0
    private_listings_count: int = 0


class OrganizationUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)


class MemberCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Literal["admin", "agent"] = "agent"


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
    organization: OrganizationOut


class MeResponse(BaseModel):
    user: UserOut
    organization: OrganizationOut


# ---------- Catálogo ----------
class CityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    country: str
    currency: str
    area_unit: str
    default_radius_m: float
    center_lat: float
    center_lng: float
    default_zoom: float
    locale: str
    buy_cost_pct: float = 0.035
    sell_cost_pct: float = 0.04
    base_hurdle_pct: float = 0.05


class SectorOut(BaseModel):
    id: int
    city_id: int
    city_code: str
    name: str
    reference_price_m2: float
    avg_price_m2: float | None = None
    listing_count: int = 0
    price_per_local_unit: float | None = None
    center_lat: float
    center_lng: float
    appreciation_pct: float = 0.06
    security_score: float = 60.0
    security_level: str = "media"


class RiskZoneOut(BaseModel):
    id: int
    city_id: int
    sector_id: int | None = None
    kind: str
    name: str
    risk_level: str
    risk_score: float
    safety_score: float | None = None
    discount_pct: float
    description: str | None = None
    source: str | None = None
    center_lat: float | None = None
    center_lng: float | None = None
    radius_m: float | None = None
    geometry: dict[str, Any] | None = None


class RiskComponent(BaseModel):
    kind: str
    label: str
    level: Literal["alto", "medio", "bajo"]
    level_label: str
    security_level: Literal["alta", "media", "baja"] | None = None
    security_level_label: str | None = None
    score: float
    safety_score: float | None = None
    zone_name: str
    discount_pct: float
    detail: str | None = None
    source: str | None = None


class RiskAssessment(BaseModel):
    geological: RiskComponent
    security: RiskComponent
    combined_discount_pct: float
    risk_level: Literal["alto", "medio", "bajo"]
    risk_level_label: str


Verdict = Literal["comprar", "cautela", "no_comprar"]


class InvestmentAnalysis(BaseModel):
    horizon_years: int
    annual_appreciation_pct: float
    buy_cost_pct: float
    sell_cost_pct: float
    recommended_purchase_price: float = 0.0
    purchase_price: float = Field(description="Precio final de compra usado en el análisis de inversión")
    price_vs_recommended_pct: float = 0.0
    renovation_total: float = 0.0
    total_investment: float
    sale_price: float
    sale_costs: float
    net_sale_proceeds: float
    net_profit: float
    total_return_pct: float
    annualized_return_pct: float
    required_return_pct: float
    spread_pp: float
    break_even_purchase_price: float
    verdict: Verdict
    verdict_label: str
    recommended_action: str
    summary: str
    reasons: list[str]
    risk_level: Literal["alto", "medio", "bajo"]
    risk_level_label: str


# ---------- Propiedades ----------
class PropertyOut(BaseModel):
    id: int
    org_id: int | None = None
    is_private: bool = False
    city_id: int
    city_code: str | None = None
    sector_id: int | None = None
    sector_name: str | None = None
    source: str
    external_id: str
    title: str
    property_type: str
    operation: str = "venta"
    price: float
    currency: str
    area_m2: float
    area_local: float
    area_unit: str
    price_per_m2: float
    price_per_local_unit: float
    rooms: int
    bathrooms: float
    parking: int
    age_years: int
    condition: str
    paint: str
    bathroom_condition: str
    floors: int
    patio: bool
    stratum: int | None = None
    lat: float
    lng: float
    address: str | None = None
    neighborhood: str | None = None
    url: str | None = None
    image_url: str | None = None
    description: str | None = None
    published_at: datetime | None = None
    scraped_at: datetime | None = None
    is_active: bool = True
    distance_m: float | None = None


class PropertyListResponse(BaseModel):
    items: list[PropertyOut]
    total: int
    limit: int
    offset: int


class NearbyResponse(BaseModel):
    items: list[PropertyOut]
    total: int
    radius_m: float
    center_lat: float
    center_lng: float
    city: CityOut


# ---------- Estimación ----------
Condition = Literal["excelente", "bueno", "regular", "malo"]
Paint = Literal["recien_pintada", "buena", "requiere_pintura"]
BathroomCondition = Literal["remodelados", "buenos", "regulares"]


class EstimateRequest(BaseModel):
    city_code: str
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    sector_id: int | None = None
    property_type: str = "apartamento"
    area: float = Field(gt=0, description="Área en la unidad local de la ciudad (m² en Bogotá, ft² en Indianápolis)")
    rooms: int = Field(default=3, ge=0, le=20)
    bathrooms: float = Field(default=2, ge=0, le=15)
    parking: int = Field(default=1, ge=0, le=10)
    age_years: int = Field(default=10, ge=0, le=150)
    condition: Condition = "bueno"
    paint: Paint = "buena"
    bathroom_condition: BathroomCondition = "buenos"
    floors: int = Field(default=1, ge=1, le=10)
    patio: bool = False
    stratum: int | None = Field(default=None, ge=1, le=6)
    radius_m: float | None = Field(default=None, ge=100, le=15000)
    horizon_years: int = Field(default=3, ge=1, le=15, description="Horizonte de inversión para el precio de venta y el veredicto")
    final_purchase_price: float | None = Field(
        default=None,
        gt=0,
        description="Precio final de compra a evaluar. Si se omite, se usa el precio de compra recomendado.",
    )
    label: str | None = Field(default=None, max_length=200)

    @field_validator("property_type")
    @classmethod
    def _clean_type(cls, value: str) -> str:
        return value.strip().lower()


class BreakdownItem(BaseModel):
    key: str
    label: str
    factor: float
    impact_pct: float
    detail: str


class ComparableOut(BaseModel):
    id: int
    title: str
    source: str
    url: str | None = None
    image_url: str | None = None
    property_type: str
    sector_name: str | None = None
    lat: float
    lng: float
    distance_m: float
    price: float
    area_m2: float
    area_local: float
    price_per_m2: float
    adjusted_price_per_m2: float
    adjusted_price: float
    weight: float
    weight_pct: float
    rooms: int
    bathrooms: float
    parking: int
    age_years: int
    condition: str
    paint: str
    bathroom_condition: str
    floors: int
    patio: bool
    stratum: int | None = None
    published_at: datetime | None = None
    scraped_at: datetime | None = None


class SectorSnapshot(BaseModel):
    id: int | None = None
    name: str
    avg_price_m2: float | None = None
    reference_price_m2: float | None = None
    listings: int = 0
    source: str = "sector"
    appreciation_pct: float = 0.06
    security_score: float | None = None


class ValuationResult(BaseModel):
    currency: str
    area_unit: str
    area_input: float
    area_m2: float
    estimate: float
    low: float
    high: float
    price_per_m2: float
    price_per_local_unit: float
    sector_price_per_local_unit: float | None = None
    requested_radius_m: float
    effective_radius_m: float
    comps_considered: int
    comps_used: int
    confidence: Literal["alta", "media", "baja"]
    dispersion_pct: float
    breakdown: list[BreakdownItem]
    comparables: list[ComparableOut]
    sector: SectorSnapshot | None = None
    methodology: str
    generated_at: datetime
    warnings: list[str] = Field(default_factory=list)

    # Valoración de riesgo e inversión (v2)
    market_value: float = Field(description="Valor de mercado por comparables, antes de riesgo (= estimate)")
    risk: RiskAssessment
    purchase_price: float = Field(description="Precio de compra recomendado: valor de mercado ajustado por riesgo")
    purchase_low: float
    purchase_high: float
    purchase_price_per_local_unit: float
    final_purchase_price: float = Field(description="Precio final de compra con el que se evalúa el negocio (por defecto, el recomendado)")
    sale_price: float = Field(description="Precio de venta estimado al horizonte de inversión")
    sale_price_per_local_unit: float
    investment: InvestmentAnalysis


class FinalPriceRequest(BaseModel):
    final_purchase_price: float = Field(gt=0, le=1e13, description="Precio final de compra que se pagaría por el inmueble")


class PurchaseRequest(BaseModel):
    purchase_date: date | None = Field(default=None, description="Fecha de compra (por defecto, hoy)")


class SellRequest(BaseModel):
    sale_price: float = Field(gt=0, le=1e13, description="Precio real al que se vendió el inmueble")
    sale_date: date | None = Field(default=None, description="Fecha de venta (por defecto, hoy)")


class RealizedSale(BaseModel):
    currency: str
    purchase_price: float
    recommended_purchase_price: float
    renovation_total: float
    buy_cost_pct: float
    sell_cost_pct: float
    total_investment: float
    sale_price: float
    sale_costs: float
    net_sale_proceeds: float
    net_profit: float
    roi_pct: float
    annualized_return_pct: float | None = None
    holding_days: int
    purchased_at: date | None = None
    sold_at: date
    estimated_sale_price: float
    estimated_net_profit: float
    sale_vs_estimated_pct: float


class EstimateOut(BaseModel):
    id: int
    created_at: datetime
    label: str | None = None
    city_code: str
    lat: float
    lng: float
    sector_id: int | None = None
    sector_name: str | None = None
    property_type: str
    area_m2: float
    currency: str
    input: dict[str, Any]
    result: ValuationResult
    status: Literal["analisis", "comprado", "vendido"] = "analisis"
    purchased_at: date | None = None
    sold_at: date | None = None
    purchase_price_final: float | None = None
    actual_sale_price: float | None = None
    realized: RealizedSale | None = None


class EstimateSummary(BaseModel):
    id: int
    created_at: datetime
    label: str | None = None
    city_code: str
    city_name: str
    sector_name: str | None = None
    property_type: str
    area_local: float
    area_unit: str
    currency: str
    estimate: float = Field(description="Precio de compra recomendado")
    final_purchase_price: float = 0.0
    low: float
    high: float
    market_value: float
    sale_price: float
    verdict: str
    verdict_label: str
    comps_used: int
    confidence: str
    status: str = "analisis"
    purchased_at: date | None = None
    sold_at: date | None = None
    purchase_price_final: float | None = None
    actual_sale_price: float | None = None
    renovation_total: float = 0.0
    total_investment: float = 0.0
    net_profit: float = 0.0
    annualized_return_pct: float = 0.0
    realized_profit: float | None = None
    realized_roi_pct: float | None = None
    realized_annualized_pct: float | None = None
    realized_investment: float | None = None


class PortfolioCounts(BaseModel):
    all: int = 0
    analisis: int = 0
    comprado: int = 0
    vendido: int = 0


class PortfolioStats(BaseModel):
    active_investment: float = 0.0
    active_renovations: float = 0.0
    realized_profit: float = 0.0
    realized_investment: float = 0.0
    realized_roi_pct: float | None = None


class PortfolioResponse(BaseModel):
    counts: PortfolioCounts
    stats: PortfolioStats
    items: list[EstimateSummary]


# ---------- Scraping / importación ----------
class SourceInfo(BaseModel):
    code: str
    name: str
    status: Literal["live", "planned", "internal", "file"]
    cities: list[str]
    description: str
    legal_note: str
    is_demo: bool = False
    scraping_url: str | None = None


class ScrapeRequest(BaseModel):
    source: str
    city_code: str
    limit: int = Field(default=30, ge=1, le=200)
    pages: int = Field(default=1, ge=1, le=10)


class ScrapeJobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source: str
    city_code: str
    status: str
    limit_count: int
    pages: int
    found_count: int
    created_count: int
    updated_count: int
    error: str | None = None
    message: str | None = None
    created_at: datetime
    started_at: datetime | None = None
    finished_at: datetime | None = None


class CsvImportResult(BaseModel):
    total_rows: int
    created: int
    updated: int
    skipped: int
    errors: list[str] = Field(default_factory=list)


# ---------- Proyecto: adecuaciones, perfil público y jurídico ----------
RenovationCategory = Literal["pintura", "banos", "cocina", "pisos", "electrico", "plomeria", "carpinteria", "ventanas", "fachada", "jardin", "otros"]
RenovationStatus = Literal["planeado", "comprado", "instalado"]


class RenovationBase(BaseModel):
    description: str = Field(min_length=1, max_length=220)
    category: RenovationCategory = "otros"
    supplier: str | None = Field(default=None, max_length=180)
    amount: float = Field(gt=0, le=1e13)
    purchase_date: date | None = None
    status: RenovationStatus = "comprado"
    notes: str | None = Field(default=None, max_length=2000)


class RenovationCreate(RenovationBase):
    pass


class RenovationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    estimate_id: int
    description: str
    category: str
    supplier: str | None = None
    amount: float
    currency: str
    purchase_date: date | None = None
    status: str
    notes: str | None = None
    created_at: datetime
    updated_at: datetime


class RenovationsResponse(BaseModel):
    items: list[RenovationOut]
    total: float
    count: int
    currency: str
    estimate: EstimateOut


class PublicProfileUpdate(BaseModel):
    is_published: bool | None = None
    headline: str | None = Field(default=None, max_length=220)
    description: str | None = Field(default=None, max_length=6000)
    price_override: float | None = Field(default=None, gt=0, le=1e13)
    contact_name: str | None = Field(default=None, max_length=160)
    contact_phone: str | None = Field(default=None, max_length=60)
    contact_email: EmailStr | None = None


class ProfilePhotoOut(BaseModel):
    id: int
    file_name: str
    content_type: str
    size: int
    sort_order: int
    created_at: datetime
    url_path: str


class PublicProfileOut(BaseModel):
    estimate_id: int
    slug: str
    public_path: str
    is_published: bool
    headline: str
    description: str | None = None
    price_override: float | None = None
    suggested_price: float
    currency: str
    contact_name: str | None = None
    contact_phone: str | None = None
    contact_email: str | None = None
    photos: list[ProfilePhotoOut] = Field(default_factory=list)
    updated_at: datetime


class PublicProfilePublicOut(BaseModel):
    slug: str
    headline: str
    description: str | None = None
    price: float
    currency: str
    price_is_estimated: bool
    property_type: str
    area_input: float
    area_unit: str
    rooms: int
    bathrooms: float
    parking: int
    floors: int
    patio: bool
    stratum: int | None = None
    age_years: int
    condition: str
    city_name: str
    sector_name: str | None = None
    location_label: str
    approx_lat: float | None = None
    approx_lng: float | None = None
    photos: list[dict[str, Any]] = Field(default_factory=list)
    contact_name: str | None = None
    contact_phone: str | None = None
    contact_email: str | None = None
    organization_name: str | None = None
    published_at: datetime | None = None
    updated_at: datetime


class LegalDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    estimate_id: int
    title: str
    doc_type: str
    status: str
    issued_at: date | None = None
    notes: str | None = None
    external_url: str | None = None
    file_name: str | None = None
    content_type: str | None = None
    file_size: int | None = None
    has_file: bool = False
    created_at: datetime
    updated_at: datetime
