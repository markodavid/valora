"use client";

import { ShieldAlert, ShieldCheck, Waves } from "lucide-react";
import { RISK_LEVEL_TONE, SECURITY_LEVEL_TONE } from "@/lib/riskUi";
import type { RiskAssessment } from "@/lib/types";
import { cx } from "@/lib/format";
import { Skeleton } from "./ui";

/**
 * Resumen compacto del riesgo de la ubicación (geológico + seguridad) con su descuento
 * combinado sobre el valor de compra. Se usa en Explorar y en el formulario de estimación.
 */
export function RiskPreviewStrip({ risk, loading = false }: { risk: RiskAssessment | null; loading?: boolean }) {
  if (!risk) {
    return loading ? <Skeleton className="h-[118px] w-full rounded-2xl" /> : null;
  }
  const geological = risk.geological;
  const security = risk.security;
  const geoRisk = RISK_LEVEL_TONE[geological.level];
  const secTone = security.security_level ? SECURITY_LEVEL_TONE[security.security_level] : RISK_LEVEL_TONE[security.level];
  const GeoIcon = geological.level === "alto" ? ShieldAlert : Waves;
  const SecIcon = security.security_level === "alta" ? ShieldCheck : ShieldAlert;

  return (
    <div className={cx("rounded-2xl border border-stone-200 bg-white p-3 shadow-card transition-opacity", loading && "opacity-60")}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-stone-400">Riesgo de la ubicación</p>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10.5px] font-bold text-stone-700">
          Descuento compra {risk.combined_discount_pct.toFixed(1)}%
        </span>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="min-w-0 rounded-xl border border-stone-100 bg-stone-50/70 px-2.5 py-2">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-stone-500">
              <GeoIcon className="h-3 w-3" /> Geológico
            </span>
            <span className={cx("rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold leading-none", geoRisk.chip)}>{geological.level_label.replace("Riesgo ", "")}</span>
          </div>
          <p className="mt-1.5 truncate text-[11.5px] font-semibold text-stone-800" title={geological.zone_name}>
            {geological.zone_name}
          </p>
          <p className="text-[10.5px] text-stone-400">Descuento {geological.discount_pct.toFixed(1)}%</p>
        </div>
        <div className="min-w-0 rounded-xl border border-stone-100 bg-stone-50/70 px-2.5 py-2">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-stone-500">
              <SecIcon className="h-3 w-3" /> Seguridad
            </span>
            <span className={cx("rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold leading-none", secTone.chip)}>
              {security.security_level_label?.replace("Seguridad ", "") ?? security.level_label.replace("Riesgo ", "")}
            </span>
          </div>
          <p className="mt-1.5 truncate text-[11.5px] font-semibold text-stone-800" title={security.zone_name}>
            {security.zone_name}
          </p>
          <p className="text-[10.5px] text-stone-400">
            {security.safety_score != null ? `${security.safety_score.toFixed(0)}/100 · ` : ""}Descuento {security.discount_pct.toFixed(1)}%
          </p>
        </div>
      </div>
    </div>
  );
}
