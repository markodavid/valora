import { areaPresetsForType, cityUI, defaultAreaForType, HORIZON_OPTIONS } from "./cityConfig";
import type { City, EstimateOut, EstimateRequest, Property } from "./types";

export interface EstimateFormState {
  propertyType: string;
  area: string;
  rooms: string;
  bathrooms: string;
  parking: string;
  ageYears: string;
  condition: string;
  paint: string;
  bathroomCondition: string;
  floors: string;
  patio: boolean;
  stratum: string;
  radiusM: string;
  horizonYears: string;
}

export function defaultForm(cityCode: string, radius?: number): EstimateFormState {
  const ui = cityUI(cityCode);
  return {
    propertyType: ui.defaultType,
    area: String(defaultAreaForType(ui, ui.defaultType)),
    rooms: "3",
    bathrooms: "2",
    parking: "1",
    ageYears: "10",
    condition: "bueno",
    paint: "buena",
    bathroomCondition: "buenos",
    floors: "1",
    patio: false,
    stratum: ui.showStratum ? "4" : "",
    radiusM: String(Math.round(radius ?? ui.defaultRadius)),
    horizonYears: "3",
  };
}

export function formFromProperty(
  property: Property,
  cityCode: string,
  radius?: number,
  horizonYears?: string,
): EstimateFormState {
  const ui = cityUI(cityCode);
  const allowedTypes = ui.propertyTypes.map((type) => type.value);
  return {
    propertyType: allowedTypes.includes(property.property_type) ? property.property_type : ui.defaultType,
    area: String(Math.round(property.area_local)),
    rooms: String(property.rooms),
    bathrooms: String(property.bathrooms),
    parking: String(property.parking),
    ageYears: String(property.age_years),
    condition: ["excelente", "bueno", "regular", "malo"].includes(property.condition) ? property.condition : "bueno",
    paint: ["recien_pintada", "buena", "requiere_pintura"].includes(property.paint) ? property.paint : "buena",
    bathroomCondition: ["remodelados", "buenos", "regulares"].includes(property.bathroom_condition)
      ? property.bathroom_condition
      : "buenos",
    floors: String(Math.max(1, property.floors)),
    patio: Boolean(property.patio),
    stratum: property.stratum != null ? String(property.stratum) : ui.showStratum ? "4" : "",
    radiusM: String(Math.round(radius ?? ui.defaultRadius)),
    horizonYears: horizonYears && HORIZON_OPTIONS.some((option) => option.value === horizonYears) ? horizonYears : "3",
  };
}

export function formFromEstimate(detail: EstimateOut): EstimateFormState {
  const ui = cityUI(detail.city_code);
  const input = detail.input;
  return {
    propertyType: input.property_type,
    area: String(input.area),
    rooms: String(input.rooms),
    bathrooms: String(input.bathrooms),
    parking: String(input.parking),
    ageYears: String(input.age_years),
    condition: input.condition,
    paint: input.paint,
    bathroomCondition: input.bathroom_condition,
    floors: String(input.floors),
    patio: Boolean(input.patio),
    stratum: input.stratum != null ? String(input.stratum) : ui.showStratum ? "4" : "",
    radiusM: String(Math.round(input.radius_m ?? ui.defaultRadius)),
    horizonYears: String(input.horizon_years ?? 3),
  };
}

function toNumber(value: string, fallback: number): number {
  const parsed = Number(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function validateForm(form: EstimateFormState, city: City): string | null {
  const ui = cityUI(city.code);
  const allowed = ui.propertyTypes.map((type) => type.value);
  if (!allowed.includes(form.propertyType)) return "Selecciona un tipo de inmueble válido para la ciudad.";
  const area = toNumber(form.area, NaN);
  if (!Number.isFinite(area) || area <= 0) {
    return `Ingresa un área válida mayor que cero (en ${ui.areaWord}).`;
  }
  const presets = areaPresetsForType(ui, form.propertyType);
  const maxArea = Math.max(ui.areaMax, ...presets) * 3;
  if (area > maxArea) return `El área parece demasiado grande para ${city.name}. Revisa el valor en ${ui.areaWord}.`;
  if (form.propertyType !== "lote") {
    if (toNumber(form.rooms, -1) < 0) return "Las habitaciones no pueden ser negativas.";
    if (toNumber(form.bathrooms, -1) < 0) return "Los baños no pueden ser negativos.";
    if (toNumber(form.parking, -1) < 0) return "Los parqueaderos no pueden ser negativos.";
    if (toNumber(form.ageYears, -1) < 0) return "La antigüedad no puede ser negativa.";
    if (toNumber(form.floors, 0) < 1) return "Debe haber al menos un piso o nivel.";
  }
  if (toNumber(form.radiusM, 0) < 100) return "El radio de búsqueda debe ser de al menos 100 m.";
  if (toNumber(form.horizonYears, 0) < 1) return "El horizonte de inversión debe ser de al menos 1 año.";
  return null;
}

export function formToRequest(
  city: City,
  form: EstimateFormState,
  center: { lat: number; lng: number },
  sectorId: string | null,
): EstimateRequest {
  const ui = cityUI(city.code);
  const isLot = form.propertyType === "lote";
  const stratumValue = !isLot && ui.showStratum ? Math.min(6, Math.max(1, Math.round(toNumber(form.stratum, 4)))) : null;
  return {
    city_code: city.code,
    lat: center.lat,
    lng: center.lng,
    sector_id: sectorId ? Number(sectorId) : null,
    property_type: form.propertyType,
    area: toNumber(form.area, defaultAreaForType(ui, form.propertyType)),
    rooms: isLot ? 0 : Math.max(0, Math.min(20, Math.round(toNumber(form.rooms, 3)))),
    bathrooms: isLot ? 0 : Math.max(0, Math.min(15, toNumber(form.bathrooms, 2))),
    parking: isLot ? 0 : Math.max(0, Math.min(10, Math.round(toNumber(form.parking, 1)))),
    age_years: isLot ? 0 : Math.max(0, Math.min(150, Math.round(toNumber(form.ageYears, 10)))),
    condition: isLot ? "bueno" : form.condition,
    paint: isLot ? "buena" : form.paint,
    bathroom_condition: isLot ? "buenos" : form.bathroomCondition,
    floors: isLot ? 1 : Math.max(1, Math.min(10, Math.round(toNumber(form.floors, 1)))),
    patio: isLot ? false : form.patio,
    stratum: stratumValue,
    radius_m: Math.max(100, Math.min(15000, Math.round(toNumber(form.radiusM, city.default_radius_m)))),
    horizon_years: Math.max(1, Math.min(15, Math.round(toNumber(form.horizonYears, 3)))),
  };
}
