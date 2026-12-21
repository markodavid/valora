"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  Info,
  Layers,
  Loader2,
  Lock,
  MapPin,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Waves,
  XCircle,
} from "lucide-react";
import {
  BATHROOM_LABELS,
  CONDITION_LABELS,
  PAINT_LABELS,
  cx,
  formatArea,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatDistance,
  formatNumber,
  formatPricePerArea,
  formatRadius,
  propertyTypeLabel,
  sourceLabel,
  unitShort,
} from "@/lib/format";
import { RISK_LEVEL_TONE, SECURITY_LEVEL_TONE, verdictTone } from "@/lib/riskUi";
import type { ComparableItem, Confidence, EstimateOut, ValuationResult } from "@/lib/types";
import { Badge } from "./ui";

const CONFIDENCE_STYLES: Record<Confidence, string> = {
  alta: "border-emerald-300/40 bg-emerald-400/15 text-emerald-100",
  media: "border-amber-300/40 bg-amber-400/15 text-amber-100",
  baja: "border-rose-300/40 bg-rose-400/15 text-rose-100",
};

const CONFIDENCE_TEXT: Record<Confidence, string> = {
  alta: "Confianza alta",
  media: "Confianza media",
  baja: "Confianza baja",
};

function horizonLabel(years: number): string {
  return years === 1 ? "1 año" : `${years} años`;
}

function comparableUnitPrice(comparable: ComparableItem, result: ValuationResult, adjusted = false): number {
  const ppsm = adjusted ? comparable.adjusted_price_per_m2 : comparable.price_per_m2;
  return result.area_unit === "sqft" ? ppsm * 0.09290304 : ppsm;
}

function isLotType(propertyType: string): boolean {
  return propertyType === "lote";
}

/* ------------------------------------------------------------------ Desglose */
function Breakdown({ result }: { result: ValuationResult }) {
  const unit = unitShort(result.area_unit);
  const maxImpact = Math.max(1, ...result.breakdown.map((item) => Math.abs(item.impact_pct)));
  const basePerLocal = result.base_price_per_m2 != null
    ? result.area_unit === "sqft"
      ? result.base_price_per_m2 * 0.09290304
      : result.base_price_per_m2
    : null;

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-700">
          <TrendingUp className="h-4 w-4" />
        </span>
        <div>
          <h3 className="font-display text-[15px] font-bold text-brand-950">¿Por qué este precio?</h3>
          <p className="text-[11.5px] text-stone-500">Atributos del inmueble + descuentos por riesgo, frente al promedio de comparables.</p>
        </div>
      </div>

      {basePerLocal != null && (
        <div className="mt-3 flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2.5">
          <span className="text-[12.5px] font-medium text-stone-600">Precio base de comparables (sin riesgo)</span>
          <span className="text-[13px] font-bold text-stone-900">{formatPricePerArea(basePerLocal, result.currency, unit)}</span>
        </div>
      )}

      <ul className="mt-3 space-y-2.5">
        {result.breakdown.map((item) => {
          const isRisk = item.key === "geological_risk" || item.key === "security_risk";
          const positive = item.impact_pct > 0.05;
          const negative = item.impact_pct < -0.05;
          const width = Math.max(0, Math.min(100, (Math.abs(item.impact_pct) / maxImpact) * 100));
          return (
            <li key={item.key}>
              {item.key === "geological_risk" && (
                <div className="mb-2 mt-3 flex items-center gap-2 border-t border-dashed border-stone-200 pt-3">
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-stone-400">Ajustes por riesgo</span>
                  <span className="h-px flex-1 bg-stone-100" />
                </div>
              )}
              <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
                <div className="min-w-0">
                  <p className={cx("text-[12.5px] font-semibold", isRisk ? "text-stone-900" : "text-stone-800")}>
                    {item.label}
                    {isRisk && <span className="ml-1.5 rounded-full bg-stone-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-stone-500">riesgo</span>}
                  </p>
                  <p className="truncate text-[11px] text-stone-400" title={item.detail}>
                    {item.detail}
                  </p>
                </div>
                <span
                  className={cx(
                    "h-fit rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                    positive && "bg-emerald-50 text-emerald-700",
                    negative && "bg-rose-50 text-rose-700",
                    !positive && !negative && "bg-stone-100 text-stone-500",
                  )}
                >
                  {item.impact_pct > 0 ? "+" : ""}
                  {item.impact_pct.toFixed(1)}%
                </span>
                <div className="col-span-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
                  <div
                    className={cx("h-full rounded-full transition-all duration-500", positive ? "bg-emerald-500/80" : negative ? "bg-rose-400/80" : "bg-stone-300")}
                    style={{ width: `${width}%` }}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-stone-100 pt-3 text-[12px]">
        <div className="rounded-xl bg-stone-50 px-3 py-2">
          <span className="block text-[10.5px] text-stone-400">Valor de mercado (sin riesgo)</span>
          <span className="font-display text-[15px] font-bold text-stone-800">{formatCurrency(result.market_value, result.currency)}</span>
        </div>
        <div className="rounded-xl bg-brand-50 px-3 py-2">
          <span className="block text-[10.5px] text-brand-700/70">Precio de compra recomendado</span>
          <span className="font-display text-[15px] font-extrabold text-brand-950">{formatCurrency(result.purchase_price, result.currency)}</span>
        </div>
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-snug text-stone-400">
        <Info className="mt-0.5 h-3 w-3 shrink-0" />
        Los ajustes de atributos se multiplican entre sí para obtener el valor de mercado; luego los descuentos por riesgo geológico y seguridad producen el precio de compra recomendado.
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ Riesgo */
function RiskSection({ result }: { result: ValuationResult }) {
  const { geological, security } = result.risk;
  const geoTone = RISK_LEVEL_TONE[geological.level];
  const secTone = security.security_level ? SECURITY_LEVEL_TONE[security.security_level] : RISK_LEVEL_TONE[security.level];
  const GeoIcon = geological.level === "alto" ? ShieldAlert : Waves;
  const SecIcon = security.security_level === "alta" ? ShieldCheck : ShieldAlert;
  const riskDiscountAmount = result.market_value - result.purchase_price;

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-rose-50 text-rose-600">
            <ShieldAlert className="h-4 w-4" />
          </span>
          <div>
            <h3 className="font-display text-[15px] font-bold text-brand-950">Riesgo de la ubicación</h3>
            <p className="text-[11.5px] text-stone-500">Porcentaje que se descuenta del valor de mercado al comprar.</p>
          </div>
        </div>
        <span className={cx("rounded-full border px-2.5 py-1 text-[11px] font-bold", RISK_LEVEL_TONE[result.risk.risk_level].chip)}>
          {result.risk.risk_level_label}
        </span>
      </div>

      <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-stone-50/50 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-stone-800">
              <GeoIcon className="h-4 w-4 text-stone-500" /> Riesgo geológico
            </span>
            <span className={cx("rounded-full border px-2 py-0.5 text-[10.5px] font-bold", geoTone.chip)}>{geological.level_label}</span>
          </div>
          <p className="mt-2 text-[13px] font-semibold leading-snug text-brand-950">{geological.zone_name}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">{geological.detail}</p>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-stone-200/70">
            <span className="text-[11.5px] text-stone-500">Descuento en compra</span>
            <span className={cx("text-[14px] font-extrabold tabular-nums", geological.level === "bajo" ? "text-emerald-700" : geological.level === "medio" ? "text-amber-700" : "text-rose-700")}>
              −{geological.discount_pct.toFixed(1)}%
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[10.5px] text-stone-400">
            <span>Intensidad del riesgo</span>
            <span className="font-semibold text-stone-500">{geological.score.toFixed(0)}/100</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-200/70">
            <div className={cx("h-full rounded-full", geoTone.bar)} style={{ width: `${Math.max(4, Math.min(100, geological.score))}%` }} />
          </div>
          {geological.source && (
            <p className="mt-2.5 flex items-start gap-1 text-[10px] leading-snug text-stone-400">
              <Info className="mt-0.5 h-3 w-3 shrink-0" /> {geological.source}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-stone-50/50 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-stone-800">
              <SecIcon className="h-4 w-4 text-stone-500" /> Seguridad del sector
            </span>
            <span className={cx("rounded-full border px-2 py-0.5 text-[10.5px] font-bold", secTone.chip)}>{security.security_level_label ?? security.level_label}</span>
          </div>
          <p className="mt-2 text-[13px] font-semibold leading-snug text-brand-950">{security.zone_name}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">{security.detail}</p>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-stone-200/70">
            <span className="text-[11.5px] text-stone-500">Descuento en compra</span>
            <span className={cx("text-[14px] font-extrabold tabular-nums", security.level === "bajo" ? "text-emerald-700" : security.level === "medio" ? "text-amber-700" : "text-rose-700")}>
              −{security.discount_pct.toFixed(1)}%
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[10.5px] text-stone-400">
            <span>Índice de seguridad</span>
            <span className="font-semibold text-stone-500">{security.safety_score != null ? `${security.safety_score.toFixed(0)}/100` : "—"}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-200/70">
            <div className={cx("h-full rounded-full", secTone.bar)} style={{ width: `${Math.max(4, Math.min(100, security.safety_score ?? 50))}%` }} />
          </div>
          {security.source && (
            <p className="mt-2.5 flex items-start gap-1 text-[10px] leading-snug text-stone-400">
              <Info className="mt-0.5 h-3 w-3 shrink-0" /> {security.source}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 rounded-2xl border border-rose-100 bg-rose-50/60 px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span className="text-[12.5px] font-bold text-stone-800">
            Descuento combinado por riesgo: <span className="text-rose-700">−{result.risk.combined_discount_pct.toFixed(1)}%</span>
          </span>
          <span className="text-[11.5px] text-stone-500">
            {formatCurrency(result.market_value, result.currency)} → {formatCurrency(result.purchase_price, result.currency)} (−
            {formatCurrency(Math.max(0, riskDiscountAmount), result.currency)})
          </span>
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-stone-500">
          Fórmula: precio de compra = valor de mercado × (1 − descuento geológico) × (1 − descuento por seguridad). Activa las capas de riesgo en el mapa para ver las zonas.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Precio final */
function FinalPriceControl({
  result,
  finalPrice,
  onChange,
  pending,
  error,
  locked = false,
}: {
  result: ValuationResult;
  finalPrice: number;
  onChange: (price: number) => void;
  pending: boolean;
  error: string | null;
  locked?: boolean;
}) {
  const recommended = result.purchase_price;
  const breakEven = result.investment.break_even_purchase_price;
  const step = result.currency === "COP" ? 100_000 : 1_000;
  const floorAnchor = Math.min(recommended, breakEven);
  const ceilAnchor = Math.max(recommended, breakEven, result.market_value);
  const min = Math.max(step, Math.floor((Math.min(floorAnchor, finalPrice) * 0.8) / step) * step);
  const max = Math.ceil((Math.max(ceilAnchor, finalPrice) * 1.05) / step) * step;
  const clamped = Math.max(min, Math.min(max, finalPrice));
  const [inputText, setInputText] = useState<string>(() => formatNumber(Math.round(finalPrice)));

  useEffect(() => {
    setInputText(formatNumber(Math.round(finalPrice)));
  }, [finalPrice]);

  const deltaPct = recommended > 0 ? (finalPrice / recommended - 1) * 100 : 0;
  const deltaAmount = finalPrice - recommended;
  const isEqual = Math.abs(deltaPct) < 0.05;
  const isBelow = deltaPct < -0.05;
  const toneClass = isEqual
    ? "border-stone-200 bg-stone-50 text-stone-600"
    : isBelow
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-amber-200 bg-amber-50 text-amber-800";

  const commitInput = () => {
    if (locked) {
      setInputText(formatNumber(Math.round(finalPrice)));
      return;
    }
    const parsed = Number(inputText.replace(/\D/g, ""));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setInputText(formatNumber(Math.round(finalPrice)));
      return;
    }
    const rounded = Math.max(step, Math.round(parsed / step) * step);
    setInputText(formatNumber(rounded));
    if (rounded !== finalPrice) onChange(rounded);
  };

  return (
    <section className="rounded-2xl border border-brand-200/70 bg-gradient-to-br from-brand-50/80 to-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-900 text-white">
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 className="font-display text-[15px] font-bold text-brand-950">Precio final de compra</h3>
            <p className="text-[11.5px] leading-snug text-stone-500">
              Mueve la barra o escribe cuánto pagarías realmente. El veredicto y la utilidad se recalculan con este precio.
            </p>
          </div>
        </div>
        {pending && (
          <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-medium text-brand-700">
            <Loader2 className="h-3 w-3 animate-spin" /> Actualizando…
          </span>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[190px] flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] font-bold text-stone-400">$</span>
          <input
            type="text"
            inputMode="numeric"
            aria-label="Precio final de compra"
            value={inputText}
            disabled={locked}
            onChange={(event) => !locked && setInputText(event.target.value.replace(/\D/g, ""))}
            onBlur={commitInput}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commitInput();
              }
            }}
            className="h-11 w-full rounded-xl border border-stone-200 bg-white pl-7 pr-3 font-display text-[19px] font-extrabold tracking-tight text-brand-950 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-500"
          />
        </div>
        <span className="text-[11px] text-stone-400">Se redondea a {formatCurrency(step, result.currency)}</span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className={cx("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold", toneClass)}>
          {isEqual
            ? "Igual al precio recomendado"
            : isBelow
              ? `${deltaPct.toFixed(1)}% por debajo del recomendado · ahorras ${formatCurrency(Math.abs(deltaAmount), result.currency)}`
              : `+${deltaPct.toFixed(1)}% por encima del recomendado · pagas ${formatCurrency(deltaAmount, result.currency)} más`}
        </span>
        {!locked && !isEqual && (
          <button
            type="button"
            onClick={() => onChange(recommended)}
            className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50"
          >
            <RotateCcw className="h-3 w-3" /> Usar recomendado
          </button>
        )}
        {!locked && Math.abs(finalPrice - breakEven) >= step && (
          <button
            type="button"
            onClick={() => onChange(breakEven)}
            className="inline-flex items-center rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50"
          >
            Usar punto de equilibrio
          </button>
        )}
      </div>

      {locked && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-stone-100 px-3 py-2 text-[11px] leading-snug text-stone-500">
          <Lock className="mt-0.5 h-3 w-3 shrink-0" /> Precio fijado: el inmueble ya fue comprado o vendido. Para cambiarlo, reabre el proyecto desde su página.
        </p>
      )}

      <div className="mt-4">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamped}
          disabled={locked}
          onChange={(event) => !locked && onChange(Number(event.target.value))}
          aria-label="Ajustar precio final de compra"
          className="h-2 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        />
        <div className="mt-1 flex items-center justify-between text-[10px] tabular-nums text-stone-400">
          <span>{formatCompactCurrency(min, result.currency)}</span>
          <span>{formatCompactCurrency(max, result.currency)}</span>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-stone-200/70">
          <span className="block text-[10px] text-stone-400">Precio de compra recomendado</span>
          <span className="font-semibold text-stone-800">{formatCurrency(recommended, result.currency)}</span>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-stone-200/70">
          <span className="block text-[10px] text-stone-400">Punto de equilibrio (utilidad 0)</span>
          <span className="font-semibold text-stone-800">{formatCurrency(breakEven, result.currency)}</span>
        </div>
      </div>

      {result.investment.renovation_total > 0 && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-amber-50/80 px-3 py-2 text-[11px] leading-snug text-amber-900">
          <Info className="mt-0.5 h-3 w-3 shrink-0" />
          Este proyecto incluye {formatCurrency(result.investment.renovation_total, result.currency)} en adecuaciones registradas; ya están sumadas a la inversión y al veredicto.
        </p>
      )}

      {error && (
        <p role="alert" className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ Inversión */
function InvestmentSection({ result, estimate }: { result: ValuationResult; estimate: EstimateOut }) {
  const inv = result.investment;
  const tone = verdictTone(inv.verdict);
  const hLabel = horizonLabel(inv.horizon_years);
  const VerdictIcon = inv.verdict === "comprar" ? TrendingUp : inv.verdict === "cautela" ? AlertTriangle : XCircle;
  const verdictBox = inv.verdict === "comprar"
    ? "border-emerald-200 bg-emerald-50/70"
    : inv.verdict === "cautela"
      ? "border-amber-200 bg-amber-50/70"
      : "border-rose-200 bg-rose-50/70";
  const verdictTitle = inv.verdict === "comprar" ? "text-emerald-900" : inv.verdict === "cautela" ? "text-amber-900" : "text-rose-900";

  return (
    <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-card">
      <div className="grid gap-0 sm:grid-cols-2">
        <div className="border-b border-stone-100 p-4 sm:border-b-0 sm:border-r">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-stone-400">Precio de venta estimado</p>
          <p className="mt-1 whitespace-nowrap font-display text-[22px] font-extrabold leading-none tracking-tight text-brand-950 xl:text-[25px]">
            {formatCurrency(result.sale_price, result.currency)}
          </p>
          <p className="mt-2 text-[11.5px] leading-snug text-stone-500">
            En {hLabel}, con plusvalía anual esperada de <span className="font-semibold text-stone-700">{inv.annual_appreciation_pct.toFixed(1)}%</span>
            {result.sector?.name ? ` en ${result.sector.name}` : ""}. Precio de venta por {unitShort(result.area_unit)}:{" "}
            <span className="font-semibold text-stone-700">{formatCurrency(result.sale_price_per_local_unit, result.currency)}</span>.
          </p>
        </div>
        <div className="p-4">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-stone-400">Utilidad neta estimada</p>
          <p className={cx("mt-1 whitespace-nowrap font-display text-[22px] font-extrabold leading-none tracking-tight xl:text-[25px]", inv.net_profit >= 0 ? "text-emerald-700" : "text-rose-700")}>
            {inv.net_profit >= 0 ? "+" : "−"}
            {formatCurrency(Math.abs(inv.net_profit), result.currency)}
          </p>
          <p className="mt-2 text-[11.5px] leading-snug text-stone-500">
            Después de costos de compra ({inv.buy_cost_pct.toFixed(1)}%) y venta ({inv.sell_cost_pct.toFixed(1)}%). Retorno total{" "}
            <span className="font-semibold text-stone-700">
              {inv.total_return_pct > 0 ? "+" : ""}
              {inv.total_return_pct.toFixed(1)}%
            </span>{" "}
            en {hLabel}.
          </p>
        </div>
      </div>

      <div className={cx("border-t-2 p-4", verdictBox)}>
        <div className="flex items-start gap-3">
          <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white shadow-sm", tone.bar)}>
            <VerdictIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={cx("font-display text-[19px] font-extrabold leading-tight tracking-tight", verdictTitle)}>{inv.verdict_label}</h3>
            </div>
            <p className={cx("mt-1 text-[12.5px] font-medium leading-snug", verdictTitle)}>{inv.recommended_action}</p>
            <p className="mt-2 text-[11.5px] leading-snug text-stone-500">
              Veredicto calculado con un precio final de compra de{" "}
              <span className="font-bold text-stone-800">{formatCurrency(inv.purchase_price, result.currency)}</span>
              {Math.abs(inv.price_vs_recommended_pct) >= 0.05
                ? ` (${inv.price_vs_recommended_pct > 0 ? "+" : ""}${inv.price_vs_recommended_pct.toFixed(1)}% frente al recomendado)`
                : " (igual al recomendado)"}
              .
            </p>
            <p className="mt-2 text-[12px] leading-relaxed text-stone-600">{inv.summary}</p>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-inset ring-black/[0.04]">
            <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">Inversión total</dt>
            <dd className="mt-0.5 font-display text-[15px] font-bold text-stone-900">{formatCurrency(inv.total_investment, result.currency)}</dd>
            <dd className="text-[10.5px] text-stone-400">
              {inv.renovation_total > 0
                ? `Compra + cierre + adecuaciones (${formatCurrency(inv.renovation_total, result.currency)})`
                : "Compra + costos de cierre"}
            </dd>
          </div>
          <div className="rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-inset ring-black/[0.04]">
            <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">Retorno anualizado</dt>
            <dd className="mt-0.5 font-display text-[15px] font-bold text-stone-900">
              {inv.annualized_return_pct > 0 ? "+" : ""}
              {inv.annualized_return_pct.toFixed(1)}%
            </dd>
            <dd className="text-[10.5px] text-stone-400">Exigido por el riesgo: {inv.required_return_pct.toFixed(1)}%</dd>
          </div>
          <div className="rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-inset ring-black/[0.04]">
            <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">Brecha vs. exigido</dt>
            <dd className={cx("mt-0.5 font-display text-[15px] font-bold", inv.spread_pp >= 0 ? "text-emerald-700" : inv.spread_pp >= -2 ? "text-amber-700" : "text-rose-700")}>
              {inv.spread_pp > 0 ? "+" : ""}
              {inv.spread_pp.toFixed(1)} pp
            </dd>
            <dd className="text-[10.5px] text-stone-400">Retorno esperado − retorno exigido</dd>
          </div>
          <div className="rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-inset ring-black/[0.04]">
            <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">Precio de venta</dt>
            <dd className="mt-0.5 font-display text-[15px] font-bold text-stone-900">{formatCurrency(inv.sale_price, result.currency)}</dd>
            <dd className="text-[10.5px] text-stone-400">En {hLabel} · {inv.sale_price === result.sale_price ? "estimado" : ""}</dd>
          </div>
          <div className="rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-inset ring-black/[0.04]">
            <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">Costos de venta</dt>
            <dd className="mt-0.5 font-display text-[15px] font-bold text-stone-900">{formatCurrency(inv.sale_costs, result.currency)}</dd>
            <dd className="text-[10.5px] text-stone-400">{inv.sell_cost_pct.toFixed(1)}% del precio de venta</dd>
          </div>
          <div className="rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-inset ring-black/[0.04]">
            <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">Precio máximo para no perder</dt>
            <dd className="mt-0.5 font-display text-[15px] font-bold text-stone-900">{formatCurrency(inv.break_even_purchase_price, result.currency)}</dd>
            <dd className="text-[10.5px] text-stone-400">Punto de equilibrio al vender en {hLabel}</dd>
          </div>
        </dl>

        <ul className="mt-3.5 space-y-1.5">
          {inv.reasons.map((reason) => (
            <li key={reason} className="flex items-start gap-2 text-[11.5px] leading-snug text-stone-600">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
              {reason}
            </li>
          ))}
        </ul>

        <p className="mt-3 flex items-start gap-1.5 text-[10.5px] leading-snug text-stone-500">
          <Info className="mt-0.5 h-3 w-3 shrink-0" />
          Veredicto calculado con el precio final de compra indicado (por defecto, el recomendado), las adecuaciones registradas en el proyecto y la reventa al horizonte elegido. El precio de venta esperado no cambia al modificar lo que pagas hoy ni por las adecuaciones. No incluye arriendo, impuestos locales detallados ni costos de mantenimiento; es un análisis referencial para {propertyTypeLabel(estimate.property_type).toLowerCase()} con horizonte de {hLabel}.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Comparables */
function Comparables({
  result,
  selectedCompId,
  onSelectComp,
}: {
  result: ValuationResult;
  selectedCompId: string | null;
  onSelectComp: (id: string | null) => void;
}) {
  const unit = unitShort(result.area_unit);
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-700">
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <h3 className="font-display text-[15px] font-bold text-brand-950">Comparables usados</h3>
            <p className="text-[11.5px] text-stone-500">
              {result.comps_used} de {result.comps_considered} candidatos · ordenados por peso
            </p>
          </div>
        </div>
        <Badge tone="brand">Radio {formatRadius(result.effective_radius_m)}</Badge>
      </div>

      <ul className="mt-3 divide-y divide-stone-100">
        {result.comparables.map((comp, index) => {
          const id = `comp-${comp.id}`;
          const open = selectedCompId === id;
          const lot = isLotType(comp.property_type);
          return (
            <li key={comp.id}>
              <button
                type="button"
                onClick={() => onSelectComp(open ? null : id)}
                className={cx("flex w-full items-start gap-2.5 rounded-xl px-1.5 py-2.5 text-left transition-colors hover:bg-stone-50", open && "bg-brand-50/50")}
                aria-expanded={open}
              >
                <span
                  className={cx(
                    "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                    open ? "bg-brand-800 text-white" : "bg-stone-100 text-stone-600",
                  )}
                >
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-stone-800">{comp.title}</span>
                  <span className="mt-0.5 block text-[11px] text-stone-500">
                    {comp.sector_name ?? "Zona"} · {formatDistance(comp.distance_m)} · {formatArea(comp.area_local, result.area_unit)}
                    {!lot && ` · ${comp.rooms} hab · ${comp.bathrooms} baños`}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone={comp.source === "demo" ? "slate" : "brand"}>{sourceLabel(comp.source)}</Badge>
                    <span className="text-[10.5px] font-medium text-stone-400">Peso {comp.weight_pct.toFixed(1)}%</span>
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-display text-[13.5px] font-extrabold text-brand-950">{formatCurrency(comp.price, result.currency)}</span>
                  <span className="block text-[10.5px] text-stone-400">
                    {formatCurrency(comparableUnitPrice(comp, result), result.currency)}/{unit}
                  </span>
                </span>
              </button>

              {open && (
                <div className="mb-2 ml-8 space-y-2 rounded-xl border border-stone-200 bg-white p-3">
                  <div className="grid grid-cols-2 gap-1.5 text-[11.5px] sm:grid-cols-3">
                    <div className="rounded-lg bg-stone-50 px-2 py-1.5">
                      <span className="block text-[10px] text-stone-400">Precio ajustado</span>
                      <span className="font-semibold text-stone-800">{formatCurrency(comp.adjusted_price, result.currency)}</span>
                    </div>
                    <div className="rounded-lg bg-stone-50 px-2 py-1.5">
                      <span className="block text-[10px] text-stone-400">Ajustado / {unit}</span>
                      <span className="font-semibold text-stone-800">
                        {formatCurrency(comparableUnitPrice(comp, result, true), result.currency)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-stone-50 px-2 py-1.5">
                      <span className="block text-[10px] text-stone-400">Tipo</span>
                      <span className="font-semibold text-stone-800">{propertyTypeLabel(comp.property_type)}</span>
                    </div>
                    {!lot && (
                      <>
                        <div className="rounded-lg bg-stone-50 px-2 py-1.5">
                          <span className="block text-[10px] text-stone-400">Habitaciones / baños</span>
                          <span className="font-semibold text-stone-800">{comp.rooms} · {comp.bathrooms}</span>
                        </div>
                        <div className="rounded-lg bg-stone-50 px-2 py-1.5">
                          <span className="block text-[10px] text-stone-400">Parqueaderos / pisos</span>
                          <span className="font-semibold text-stone-800">{comp.parking} · {comp.floors}</span>
                        </div>
                        <div className="rounded-lg bg-stone-50 px-2 py-1.5">
                          <span className="block text-[10px] text-stone-400">Antigüedad</span>
                          <span className="font-semibold text-stone-800">{comp.age_years} años</span>
                        </div>
                        <div className="rounded-lg bg-stone-50 px-2 py-1.5">
                          <span className="block text-[10px] text-stone-400">Estado</span>
                          <span className="font-semibold text-stone-800">{CONDITION_LABELS[comp.condition] ?? comp.condition}</span>
                        </div>
                        <div className="rounded-lg bg-stone-50 px-2 py-1.5">
                          <span className="block text-[10px] text-stone-400">Pintura</span>
                          <span className="font-semibold text-stone-800">{PAINT_LABELS[comp.paint] ?? comp.paint}</span>
                        </div>
                        <div className="rounded-lg bg-stone-50 px-2 py-1.5">
                          <span className="block text-[10px] text-stone-400">Baños · patio</span>
                          <span className="font-semibold text-stone-800">
                            {BATHROOM_LABELS[comp.bathroom_condition] ?? comp.bathroom_condition} · {comp.patio ? "Sí" : "No"}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] text-stone-400">
                      Publicado {formatDate(comp.published_at ?? comp.scraped_at)}
                      {comp.stratum != null ? ` · Estrato ${comp.stratum}` : ""}
                    </span>
                    {comp.url && (
                      <a
                        href={comp.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-[11px] font-semibold text-stone-600 hover:bg-stone-50"
                      >
                        <ExternalLink className="h-3 w-3" /> Ver publicación
                      </a>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ Resultado */
export function EstimateResult({
  estimate,
  selectedCompId,
  onSelectComp,
  finalPrice,
  onFinalPriceChange,
  finalPricePending = false,
  finalPriceError = null,
  finalPriceLocked = false,
}: {
  estimate: EstimateOut;
  selectedCompId: string | null;
  onSelectComp: (id: string | null) => void;
  finalPrice: number;
  onFinalPriceChange: (price: number) => void;
  finalPricePending?: boolean;
  finalPriceError?: string | null;
  finalPriceLocked?: boolean;
}) {
  const result = estimate.result;
  const inv = result.investment;
  const unit = unitShort(result.area_unit);
  const span = result.purchase_high - result.purchase_low;
  const position = span > 0 ? Math.max(0, Math.min(100, ((result.purchase_price - result.purchase_low) / span) * 100)) : 50;
  const vsSector =
    result.sector_price_per_local_unit && result.sector_price_per_local_unit > 0
      ? (result.purchase_price_per_local_unit / result.sector_price_per_local_unit - 1) * 100
      : null;
  const lot = isLotType(estimate.property_type);
  const hLabel = horizonLabel(inv.horizon_years);

  return (
    <div className="animate-rise space-y-3.5">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 p-5 text-white shadow-float">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-300/90">Precio de compra recomendado</p>
              <p className="mt-0.5 line-clamp-2 text-[12.5px] font-medium text-brand-100/90">{estimate.label}</p>
            </div>
            <span className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold", CONFIDENCE_STYLES[result.confidence])}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {CONFIDENCE_TEXT[result.confidence]}
            </span>
          </div>

          <p className="mt-3 font-display text-[38px] font-extrabold leading-none tracking-tight sm:text-[42px]">
            {formatCurrency(result.purchase_price, result.currency)}
          </p>
          <p className="mt-2 text-[12.5px] text-brand-100/80">
            Rango de compra: <span className="font-semibold text-white">{formatCurrency(result.purchase_low, result.currency)}</span> –{" "}
            <span className="font-semibold text-white">{formatCurrency(result.purchase_high, result.currency)}</span>
          </p>

          <div className="relative mt-4 h-2 rounded-full bg-white/15">
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-brand-300/50 to-amber-300/70" style={{ width: `${position}%` }} />
            <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-900 bg-amber-400 shadow" style={{ left: `${position}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[10.5px] text-brand-100/60">
            <span>Mín. {formatCurrency(result.purchase_low, result.currency)}</span>
            <span>Máx. {formatCurrency(result.purchase_high, result.currency)}</span>
          </div>

          <p className="mt-3 text-[11.5px] leading-snug text-brand-100/75">
            Valor de mercado por comparables: <span className="font-semibold text-white">{formatCurrency(result.market_value, result.currency)}</span> · Descuento por riesgo:{" "}
            <span className="font-semibold text-amber-300">−{result.risk.combined_discount_pct.toFixed(1)}%</span> · Venta estimada en {hLabel}:{" "}
            <span className="font-semibold text-white">{formatCurrency(result.sale_price, result.currency)}</span>
          </p>

          <dl className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-white/[0.08] px-3 py-2.5 ring-1 ring-inset ring-white/10">
              <dt className="text-[10.5px] text-brand-100/70">Compra recomendada / {unit}</dt>
              <dd className="mt-0.5 font-display text-[17px] font-bold tracking-tight">{formatCurrency(result.purchase_price_per_local_unit, result.currency)}</dd>
            </div>
            <div className="rounded-xl bg-white/[0.08] px-3 py-2.5 ring-1 ring-inset ring-white/10">
              <dt className="text-[10.5px] text-brand-100/70">Mercado (sin riesgo) / {unit}</dt>
              <dd className="mt-0.5 font-display text-[17px] font-bold tracking-tight">{formatCurrency(result.price_per_local_unit, result.currency)}</dd>
            </div>
            <div className="rounded-xl bg-white/[0.08] px-3 py-2.5 ring-1 ring-inset ring-white/10">
              <dt className="text-[10.5px] text-brand-100/70">Venta estimada / {unit} (en {hLabel})</dt>
              <dd className="mt-0.5 font-display text-[17px] font-bold tracking-tight">{formatCurrency(result.sale_price_per_local_unit, result.currency)}</dd>
            </div>
            <div className="rounded-xl bg-white/[0.08] px-3 py-2.5 ring-1 ring-inset ring-white/10">
              <dt className="text-[10.5px] text-brand-100/70">Comparables usados</dt>
              <dd className="mt-0.5 font-display text-[17px] font-bold tracking-tight">
                {result.comps_used}
                <span className="ml-1 text-[11px] font-medium text-brand-100/60">de {result.comps_considered} · ±{result.dispersion_pct.toFixed(1)}%</span>
              </dd>
            </div>
          </dl>

          {vsSector != null && (
            <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-snug text-brand-100/80">
              <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span>
                El precio de compra recomendado se estima{" "}
                <span className="font-semibold text-white">
                  {vsSector >= 0 ? "+" : ""}
                  {vsSector.toFixed(1)}%
                </span>{" "}
                frente al promedio del sector
                {result.sector?.name ? (
                  <>
                    {" "}· <span className="font-semibold text-white">{result.sector.name}</span>
                  </>
                ) : null}
              </span>
            </p>
          )}
        </div>
      </section>

      <FinalPriceControl
        result={result}
        finalPrice={finalPrice}
        onChange={onFinalPriceChange}
        pending={finalPricePending}
        error={finalPriceError}
        locked={finalPriceLocked}
      />

      <InvestmentSection result={result} estimate={estimate} />

      {result.warnings.length > 0 && (
        <div className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3">
          {result.warnings.map((warning) => (
            <p key={warning} className="flex items-start gap-2 text-[12px] leading-snug text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              {warning}
            </p>
          ))}
        </div>
      )}

      <RiskSection result={result} />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-stone-200 bg-white px-3.5 py-2.5 text-[11.5px] text-stone-500 shadow-card">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-brand-600" />
          {result.sector?.name ?? "Zona"} · radio efectivo {formatRadius(result.effective_radius_m)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Building2 className="h-3.5 w-3.5 text-brand-600" />
          {propertyTypeLabel(estimate.property_type)} · {formatArea(result.area_input, result.area_unit)}
          {result.area_unit === "sqft" ? ` (${formatNumber(result.area_m2, 1)} m²)` : ""}
          {lot ? " · sin acabados" : ""}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-brand-600" />
          Guardada {formatDate(estimate.created_at, true)}
        </span>
      </div>

      <Breakdown result={result} />
      <Comparables result={result} selectedCompId={selectedCompId} onSelectComp={onSelectComp} />

      <p className="flex items-start gap-2 rounded-2xl border border-stone-200/80 bg-stone-100/60 px-3.5 py-3 text-[11px] leading-relaxed text-stone-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{result.methodology}</span>
      </p>
    </div>
  );
}
