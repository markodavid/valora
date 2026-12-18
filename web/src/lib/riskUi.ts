import type { RiskLevel, SecurityLevel, Verdict } from "./types";

export const RISK_LEVEL_TONE: Record<RiskLevel, { label: string; chip: string; dot: string; bar: string; fill: string }> = {
  alto: {
    label: "Riesgo alto",
    chip: "border-rose-200 bg-rose-50 text-rose-700",
    dot: "bg-rose-500",
    bar: "bg-rose-500",
    fill: "#dc2626",
  },
  medio: {
    label: "Riesgo medio",
    chip: "border-amber-200 bg-amber-50 text-amber-800",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    fill: "#f59e0b",
  },
  bajo: {
    label: "Riesgo bajo",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    fill: "#10b981",
  },
};

export const SECURITY_LEVEL_TONE: Record<SecurityLevel, { label: string; chip: string; dot: string; bar: string }> = {
  alta: {
    label: "Seguridad alta",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
  },
  media: {
    label: "Seguridad media",
    chip: "border-amber-200 bg-amber-50 text-amber-800",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
  },
  baja: {
    label: "Seguridad baja",
    chip: "border-rose-200 bg-rose-50 text-rose-700",
    dot: "bg-rose-500",
    bar: "bg-rose-500",
  },
};

export interface VerdictTone {
  short: string;
  title: string;
  chip: string;
  hero: string;
  dot: string;
  bar: string;
}

export const VERDICT_TONE: Record<Verdict, VerdictTone> = {
  comprar: {
    short: "Comprar",
    title: "Buen negocio",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-700",
    hero: "border-emerald-300/50 bg-emerald-400/15 text-emerald-50",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
  },
  cautela: {
    short: "Cautela",
    title: "Negocio ajustado",
    chip: "border-amber-200 bg-amber-50 text-amber-800",
    hero: "border-amber-300/50 bg-amber-400/15 text-amber-50",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
  },
  no_comprar: {
    short: "No comprar",
    title: "No recomendado",
    chip: "border-rose-200 bg-rose-50 text-rose-700",
    hero: "border-rose-300/50 bg-rose-400/15 text-rose-50",
    dot: "bg-rose-500",
    bar: "bg-rose-500",
  },
};

export function verdictTone(verdict: string): VerdictTone {
  if (verdict === "comprar") return VERDICT_TONE.comprar;
  if (verdict === "no_comprar") return VERDICT_TONE.no_comprar;
  return VERDICT_TONE.cautela;
}

export const RISK_LAYER_COLORS = {
  alto: "#dc2626",
  medio: "#f59e0b",
  bajo: "#10b981",
} as const;
