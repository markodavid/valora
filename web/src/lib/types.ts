export type AreaUnit = "sqm" | "sqft";

export interface City {
  id: number;
  code: string;
  name: string;
  country: string;
  currency: string;
  area_unit: AreaUnit;
  default_radius_m: number;
  center_lat: number;
  center_lng: number;
  default_zoom: number;
  locale: string;
  buy_cost_pct: number;
  sell_cost_pct: number;
  base_hurdle_pct: number;
}

export interface Sector {
  id: number;
  city_id: number;
  city_code: string;
  name: string;
  reference_price_m2: number;
  avg_price_m2: number | null;
  listing_count: number;
  price_per_local_unit: number | null;
  center_lat: number;
  center_lng: number;
  appreciation_pct: number;
  security_score: number;
  security_level: SecurityLevel;
}

export type RiskLevel = "alto" | "medio" | "bajo";
export type SecurityLevel = "alta" | "media" | "baja";

export interface RiskGeometry {
  type: string;
  coordinates: unknown;
}

export interface RiskZone {
  id: number;
  city_id: number;
  sector_id: number | null;
  kind: "geological" | "security" | string;
  name: string;
  risk_level: RiskLevel;
  risk_score: number;
  safety_score: number | null;
  discount_pct: number;
  description: string | null;
  source: string | null;
  center_lat: number | null;
  center_lng: number | null;
  radius_m: number | null;
  geometry: RiskGeometry | null;
}

export interface RiskComponent {
  kind: "geological" | "security" | string;
  label: string;
  level: RiskLevel;
  level_label: string;
  security_level: SecurityLevel | null;
  security_level_label: string | null;
  score: number;
  safety_score: number | null;
  zone_name: string;
  discount_pct: number;
  detail: string | null;
  source: string | null;
}

export interface RiskAssessment {
  geological: RiskComponent;
  security: RiskComponent;
  combined_discount_pct: number;
  risk_level: RiskLevel;
  risk_level_label: string;
}

export type Verdict = "comprar" | "cautela" | "no_comprar";

export interface InvestmentAnalysis {
  horizon_years: number;
  annual_appreciation_pct: number;
  buy_cost_pct: number;
  sell_cost_pct: number;
  recommended_purchase_price: number;
  purchase_price: number;
  price_vs_recommended_pct: number;
  renovation_total: number;
  total_investment: number;
  sale_price: number;
  sale_costs: number;
  net_sale_proceeds: number;
  net_profit: number;
  total_return_pct: number;
  annualized_return_pct: number;
  required_return_pct: number;
  spread_pp: number;
  break_even_purchase_price: number;
  verdict: Verdict;
  verdict_label: string;
  recommended_action: string;
  summary: string;
  reasons: string[];
  risk_level: RiskLevel;
  risk_level_label: string;
}

export interface Property {
  id: number;
  org_id: number | null;
  is_private: boolean;
  city_id: number;
  city_code: string | null;
  sector_id: number | null;
  sector_name: string | null;
  source: string;
  external_id: string;
  title: string;
  property_type: string;
  operation: string;
  price: number;
  currency: string;
  area_m2: number;
  area_local: number;
  area_unit: AreaUnit;
  price_per_m2: number;
  price_per_local_unit: number;
  rooms: number;
  bathrooms: number;
  parking: number;
  age_years: number;
  condition: string;
  paint: string;
  bathroom_condition: string;
  floors: number;
  patio: boolean;
  stratum: number | null;
  lat: number;
  lng: number;
  address: string | null;
  neighborhood: string | null;
  url: string | null;
  image_url: string | null;
  description: string | null;
  published_at: string | null;
  scraped_at: string | null;
  is_active: boolean;
  distance_m: number | null;
}

export interface PropertyListResponse {
  items: Property[];
  total: number;
  limit: number;
  offset: number;
}

export interface NearbyResponse {
  items: Property[];
  total: number;
  radius_m: number;
  center_lat: number;
  center_lng: number;
  city: City;
}

export interface BreakdownItem {
  key: string;
  label: string;
  factor: number;
  impact_pct: number;
  detail: string;
}

export interface ComparableItem {
  id: number;
  title: string;
  source: string;
  url: string | null;
  image_url: string | null;
  property_type: string;
  sector_name: string | null;
  lat: number;
  lng: number;
  distance_m: number;
  price: number;
  area_m2: number;
  area_local: number;
  price_per_m2: number;
  adjusted_price_per_m2: number;
  adjusted_price: number;
  weight: number;
  weight_pct: number;
  rooms: number;
  bathrooms: number;
  parking: number;
  age_years: number;
  condition: string;
  paint: string;
  bathroom_condition: string;
  floors: number;
  patio: boolean;
  stratum: number | null;
  published_at: string | null;
  scraped_at: string | null;
}

export interface SectorSnapshot {
  id: number | null;
  name: string;
  avg_price_m2: number | null;
  reference_price_m2: number | null;
  listings: number;
  source: string;
}

export type Confidence = "alta" | "media" | "baja";

export interface ValuationResult {
  currency: string;
  area_unit: AreaUnit;
  area_input: number;
  area_m2: number;
  estimate: number;
  low: number;
  high: number;
  price_per_m2: number;
  price_per_local_unit: number;
  sector_price_per_local_unit: number | null;
  requested_radius_m: number;
  effective_radius_m: number;
  comps_considered: number;
  comps_used: number;
  confidence: Confidence;
  dispersion_pct: number;
  breakdown: BreakdownItem[];
  comparables: ComparableItem[];
  sector: SectorSnapshot | null;
  base_price_per_m2?: number;
  methodology: string;
  generated_at: string;
  warnings: string[];
  market_value: number;
  risk: RiskAssessment;
  purchase_price: number;
  purchase_low: number;
  purchase_high: number;
  purchase_price_per_local_unit: number;
  final_purchase_price: number;
  sale_price: number;
  sale_price_per_local_unit: number;
  investment: InvestmentAnalysis;
}

export interface EstimateRequest {
  city_code: string;
  lat: number;
  lng: number;
  sector_id?: number | null;
  property_type: string;
  area: number;
  rooms: number;
  bathrooms: number;
  parking: number;
  age_years: number;
  condition: string;
  paint: string;
  bathroom_condition: string;
  floors: number;
  patio: boolean;
  stratum?: number | null;
  radius_m?: number | null;
  horizon_years?: number;
  final_purchase_price?: number | null;
  label?: string | null;
}

export interface EstimateInput {
  city_code: string;
  lat: number;
  lng: number;
  sector_id: number | null;
  property_type: string;
  area: number;
  rooms: number;
  bathrooms: number;
  parking: number;
  age_years: number;
  condition: string;
  paint: string;
  bathroom_condition: string;
  floors: number;
  patio: boolean;
  stratum: number | null;
  radius_m: number | null;
  horizon_years: number;
  final_purchase_price?: number | null;
  label: string | null;
}

export type ProjectStatus = "analisis" | "comprado" | "vendido";

export interface RealizedSale {
  currency: string;
  purchase_price: number;
  recommended_purchase_price: number;
  renovation_total: number;
  buy_cost_pct: number;
  sell_cost_pct: number;
  total_investment: number;
  sale_price: number;
  sale_costs: number;
  net_sale_proceeds: number;
  net_profit: number;
  roi_pct: number;
  annualized_return_pct: number | null;
  holding_days: number;
  purchased_at: string | null;
  sold_at: string;
  estimated_sale_price: number;
  estimated_net_profit: number;
  sale_vs_estimated_pct: number;
}

export interface EstimateOut {
  id: number;
  created_at: string;
  label: string | null;
  city_code: string;
  lat: number;
  lng: number;
  sector_id: number | null;
  sector_name: string | null;
  property_type: string;
  area_m2: number;
  currency: string;
  input: EstimateInput;
  result: ValuationResult;
  status: ProjectStatus;
  purchased_at: string | null;
  sold_at: string | null;
  purchase_price_final: number | null;
  actual_sale_price: number | null;
  realized: RealizedSale | null;
}

export interface EstimateSummary {
  id: number;
  created_at: string;
  label: string | null;
  city_code: string;
  city_name: string;
  sector_name: string | null;
  property_type: string;
  area_local: number;
  area_unit: AreaUnit;
  currency: string;
  estimate: number;
  final_purchase_price: number;
  low: number;
  high: number;
  market_value: number;
  sale_price: number;
  verdict: Verdict | string;
  verdict_label: string;
  comps_used: number;
  confidence: Confidence;
  status: ProjectStatus;
  purchased_at: string | null;
  sold_at: string | null;
  purchase_price_final: number | null;
  actual_sale_price: number | null;
  renovation_total: number;
  total_investment: number;
  net_profit: number;
  annualized_return_pct: number;
  realized_profit: number | null;
  realized_roi_pct: number | null;
  realized_annualized_pct: number | null;
  realized_investment: number | null;
}

export interface PortfolioCounts {
  all: number;
  analisis: number;
  comprado: number;
  vendido: number;
}

export interface PortfolioStats {
  active_investment: number;
  active_renovations: number;
  realized_profit: number;
  realized_investment: number;
  realized_roi_pct: number | null;
}

export interface PortfolioResponse {
  counts: PortfolioCounts;
  stats: PortfolioStats;
  items: EstimateSummary[];
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: "admin" | "agent" | string;
  org_id: number;
}

export interface Organization {
  id: number;
  name: string;
  slug: string;
  plan: string;
}

export interface OrganizationDetail extends Organization {
  created_at: string;
  member_count: number;
  estimates_count: number;
  listings_count: number;
  private_listings_count: number;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
  organization: Organization;
}

export interface MeResponse {
  user: User;
  organization: Organization;
}

export interface SourceInfo {
  code: string;
  name: string;
  status: "live" | "planned" | "internal" | "file";
  cities: string[];
  description: string;
  legal_note: string;
  is_demo?: boolean;
  scraping_url: string | null;
}

export interface ScrapeJob {
  id: number;
  source: string;
  city_code: string;
  status: "queued" | "running" | "success" | "error";
  limit_count: number;
  pages: number;
  found_count: number;
  created_count: number;
  updated_count: number;
  error: string | null;
  message: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface CsvImportResult {
  total_rows: number;
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
}


// ---------- Proyecto: adecuaciones, perfil público y jurídico ----------
export type RenovationCategory =
  | "pintura"
  | "banos"
  | "cocina"
  | "pisos"
  | "electrico"
  | "plomeria"
  | "carpinteria"
  | "ventanas"
  | "fachada"
  | "jardin"
  | "otros";

export type RenovationStatus = "planeado" | "comprado" | "instalado";

export interface RenovationItem {
  id: number;
  estimate_id: number;
  description: string;
  category: RenovationCategory | string;
  supplier: string | null;
  amount: number;
  currency: string;
  purchase_date: string | null;
  status: RenovationStatus | string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface RenovationPayload {
  description: string;
  category: string;
  supplier?: string | null;
  amount: number;
  purchase_date?: string | null;
  status: string;
  notes?: string | null;
}

export interface RenovationsResponse {
  items: RenovationItem[];
  total: number;
  count: number;
  currency: string;
  estimate: EstimateOut;
}

export interface ProfilePhoto {
  id: number;
  file_name: string;
  content_type: string;
  size: number;
  sort_order: number;
  created_at: string;
  url_path: string;
}

export interface PublicProfile {
  estimate_id: number;
  slug: string;
  public_path: string;
  is_published: boolean;
  headline: string;
  description: string | null;
  price_override: number | null;
  suggested_price: number;
  currency: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  photos: ProfilePhoto[];
  updated_at: string;
}

export interface PublicProfileUpdate {
  is_published?: boolean;
  headline?: string;
  description?: string | null;
  price_override?: number | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
}

export interface PublicProfilePhotoView {
  id: number;
  url_path: string;
  is_cover: boolean;
}

export interface PublicProfileView {
  slug: string;
  headline: string;
  description: string | null;
  price: number;
  currency: string;
  price_is_estimated: boolean;
  property_type: string;
  area_input: number;
  area_unit: AreaUnit;
  rooms: number;
  bathrooms: number;
  parking: number;
  floors: number;
  patio: boolean;
  stratum: number | null;
  age_years: number;
  condition: string;
  city_name: string;
  sector_name: string | null;
  location_label: string;
  approx_lat: number | null;
  approx_lng: number | null;
  photos: PublicProfilePhotoView[];
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  organization_name: string | null;
  published_at: string | null;
  updated_at: string;
}

export type LegalDocStatus = "pendiente" | "recibido" | "firmado" | "radicado";

export interface LegalDocument {
  id: number;
  estimate_id: number;
  title: string;
  doc_type: string;
  status: LegalDocStatus | string;
  issued_at: string | null;
  notes: string | null;
  external_url: string | null;
  file_name: string | null;
  content_type: string | null;
  file_size: number | null;
  has_file: boolean;
  created_at: string;
  updated_at: string;
}
