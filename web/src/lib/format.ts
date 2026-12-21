import type { AreaUnit } from "./types";

export function formatCurrency(value: number, currency: string): string {
  const locale = currency === "COP" ? "es-CO" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  })
    .format(value)
    .replace(/\u00a0/g, " ");
}

export function formatCompactCurrency(value: number, currency: string): string {
  if (currency === "COP") {
    if (value >= 1_000_000_000) {
      return `$${(value / 1_000_000_000).toLocaleString("es-CO", { maximumFractionDigits: 2 })} mil M`;
    }
    if (value >= 1_000_000) {
      return `$${Math.round(value / 1_000_000).toLocaleString("es-CO")} M`;
    }
    return `$${Math.round(value / 1_000).toLocaleString("es-CO")} K`;
  }
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${Math.round(value / 1_000)}K`;
  return `$${Math.round(value)}`;
}

export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat("es-CO", { maximumFractionDigits: decimals, minimumFractionDigits: 0 }).format(value);
}

export function unitShort(unit: AreaUnit | string): string {
  return unit === "sqft" ? "ft²" : "m²";
}

export function unitLong(unit: AreaUnit | string): string {
  return unit === "sqft" ? "pies cuadrados" : "metros cuadrados";
}

export function formatArea(areaLocal: number, unit: AreaUnit | string): string {
  const decimals = Math.abs(areaLocal - Math.round(areaLocal)) > 0.05 ? 1 : 0;
  return `${formatNumber(areaLocal, decimals)} ${unitShort(unit)}`;
}

export function formatPricePerArea(value: number, currency: string, unit: AreaUnit | string): string {
  return `${formatCurrency(value, currency)}/${unitShort(unit)}`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${formatNumber(meters / 1000, 2)} km`;
}

export function formatRadius(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${formatNumber(meters / 1000, meters % 1000 === 0 ? 0 : 1)} km`;
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  // Las fechas sin hora (AAAA-MM-DD) se interpretan en calendario local para evitar desfases por zona horaria.
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = dateOnly ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10))) : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = Math.max(0, (Date.now() - date.getTime()) / 1000);
  if (seconds < 3600) return "hace minutos";
  if (seconds < 86400) return `hace ${Math.floor(seconds / 3600)} h`;
  const days = Math.floor(seconds / 86400);
  if (days === 1) return "ayer";
  if (days < 30) return `hace ${days} días`;
  const months = Math.floor(days / 30.44);
  return `hace ${months} ${months === 1 ? "mes" : "meses"}`;
}

export const PROPERTY_TYPE_LABELS: Record<string, string> = {
  apartamento: "Apartamento",
  apartaestudio: "Apartaestudio",
  casa: "Casa",
  lote: "Lote",
  single_family: "Single family",
  condo: "Condo",
  townhouse: "Townhouse",
};

export function propertyTypeLabel(type: string): string {
  return PROPERTY_TYPE_LABELS[type] ?? type.replace(/_/g, " ");
}

export const CONDITION_LABELS: Record<string, string> = {
  excelente: "Excelente",
  bueno: "Bueno",
  regular: "Regular",
  malo: "Malo / para remodelar",
};

export const PAINT_LABELS: Record<string, string> = {
  recien_pintada: "Recién pintada",
  buena: "Buena",
  requiere_pintura: "Requiere pintura",
};

export const BATHROOM_LABELS: Record<string, string> = {
  remodelados: "Remodelados",
  buenos: "Buenos",
  regulares: "Regulares",
};

export const SOURCE_LABELS: Record<string, string> = {
  demo: "Demo",
  fincaraiz: "Fincaraiz",
  estately: "Estately",
  csv: "CSV propio",
  manual: "Manual",
};

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}

export function confidenceLabel(confidence: string): string {
  if (confidence === "alta") return "Confianza alta";
  if (confidence === "media") return "Confianza media";
  return "Confianza baja";
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
