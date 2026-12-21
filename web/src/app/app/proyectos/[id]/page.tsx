"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Globe, Hammer, Scale } from "lucide-react";
import { ProjectLegal } from "@/components/project/ProjectLegal";
import { ProjectLifecycleBar } from "@/components/project/ProjectLifecycleBar";
import { ProjectPublicProfile } from "@/components/project/ProjectPublicProfile";
import { ProjectRenovations } from "@/components/project/ProjectRenovations";
import { Badge, Skeleton } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { cx, formatArea, formatCurrency, formatDate, propertyTypeLabel } from "@/lib/format";
import { verdictTone } from "@/lib/riskUi";
import type { EstimateOut } from "@/lib/types";

const CITY_NAMES: Record<string, string> = { bogota: "Bogotá", cali: "Cali", funza: "Funza", indianapolis: "Indianápolis" };

type TabKey = "renovations" | "profile" | "legal";

const TABS: { key: TabKey; label: string; icon: typeof Hammer }[] = [
  { key: "renovations", label: "Adecuaciones y compras", icon: Hammer },
  { key: "profile", label: "Perfil público", icon: Globe },
  { key: "legal", label: "Jurídico y documentos", icon: Scale },
];

export default function ProjectPage() {
  const params = useParams();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const estimateId = Number(rawId);
  const [estimate, setEstimate] = useState<EstimateOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("renovations");

  useEffect(() => {
    if (!Number.isFinite(estimateId) || estimateId <= 0) {
      setLoadError("El proyecto solicitado no es válido.");
      setLoading(false);
      return;
    }
    const hash = window.location.hash.replace("#", "");
    if (hash === "perfil") setTab("profile");
    else if (hash === "juridico") setTab("legal");
    let ignore = false;
    setLoading(true);
    setLoadError(null);
    api<EstimateOut>(`/api/estimates/${estimateId}`)
      .then((data) => {
        if (!ignore) setEstimate(data);
      })
      .catch((error) => {
        if (!ignore) setLoadError(errorMessage(error, "No se pudo cargar el proyecto."));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [estimateId]);

  const handleEstimateChange = useCallback((updated: EstimateOut) => {
    setEstimate(updated);
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-16 w-full rounded-3xl" />
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <Skeleton key={item} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-3xl" />
      </div>
    );
  }

  if (!estimate) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-card">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <h1 className="mt-4 font-display text-[22px] font-extrabold tracking-tight text-brand-950">Proyecto no disponible</h1>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-stone-500">
            {loadError ?? "La estimación no existe o pertenece a otra organización."}
          </p>
          <Link href="/app" className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-900 px-4 text-sm font-semibold text-white hover:bg-brand-800">
            <ArrowLeft className="h-4 w-4" /> Volver a la calculadora
          </Link>
        </div>
      </div>
    );
  }

  const result = estimate.result;
  const inv = result.investment;
  const tone = verdictTone(inv.verdict);
  const horizonLabel = `${inv.horizon_years} ${inv.horizon_years === 1 ? "año" : "años"}`;
  const renovationTotal = inv.renovation_total ?? 0;
  const realized = estimate.realized;
  const isSold = estimate.status === "vendido" && realized !== null;

  const headerChip = isSold
    ? {
        classes: realized.net_profit >= 0 ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700",
        dot: realized.net_profit >= 0 ? "bg-emerald-500" : "bg-rose-500",
        label: `Venta cerrada: ${realized.net_profit >= 0 ? "+" : "−"}${formatCurrency(Math.abs(realized.net_profit), estimate.currency)}`,
        sub: `Utilidad realizada · ROI ${realized.roi_pct.toFixed(1)}%${realized.annualized_return_pct != null ? ` · ${realized.annualized_return_pct.toFixed(1)}% anual` : ""}`,
      }
    : {
        classes: tone.chip,
        dot: tone.dot,
        label: inv.verdict_label,
        sub: `Veredicto con precio final y ${renovationTotal > 0 ? "adecuaciones registradas" : "sin adecuaciones"}`,
      };

  const projectedStats: { label: string; value: string; sub: string; valueClass?: string }[] = [
    {
      label: "Precio final de compra",
      value: formatCurrency(inv.purchase_price, estimate.currency),
      sub: `Recomendado: ${formatCurrency(result.purchase_price, estimate.currency)}`,
    },
    {
      label: "Adecuaciones",
      value: formatCurrency(renovationTotal, estimate.currency),
      sub: renovationTotal > 0 ? "Incluidas en la inversión" : "Sin compras registradas",
      valueClass: renovationTotal > 0 ? "text-amber-800" : undefined,
    },
    {
      label: "Inversión total",
      value: formatCurrency(inv.total_investment, estimate.currency),
      sub: "Compra + cierre + adecuaciones",
    },
    {
      label: "Venta estimada",
      value: formatCurrency(result.sale_price, estimate.currency),
      sub: `En ${horizonLabel} · ${inv.annual_appreciation_pct.toFixed(1)}% anual`,
    },
    {
      label: "Utilidad neta",
      value: `${inv.net_profit >= 0 ? "+" : "−"}${formatCurrency(Math.abs(inv.net_profit), estimate.currency)}`,
      sub: `Retorno total ${inv.total_return_pct > 0 ? "+" : ""}${inv.total_return_pct.toFixed(1)}%`,
      valueClass: inv.net_profit >= 0 ? "text-emerald-700" : "text-rose-700",
    },
    {
      label: "Retorno anualizado",
      value: `${inv.annualized_return_pct > 0 ? "+" : ""}${inv.annualized_return_pct.toFixed(1)}%`,
      sub: `Exigido ${inv.required_return_pct.toFixed(1)}% · brecha ${inv.spread_pp > 0 ? "+" : ""}${inv.spread_pp.toFixed(1)} pp`,
      valueClass: inv.spread_pp >= 0 ? "text-emerald-700" : inv.spread_pp >= -2 ? "text-amber-700" : "text-rose-700",
    },
  ];

  const realizedStats: { label: string; value: string; sub: string; valueClass?: string }[] = isSold
    ? [
        {
          label: "Precio de compra",
          value: formatCurrency(realized.purchase_price, estimate.currency),
          sub: realized.purchased_at ? `Comprada el ${formatDate(realized.purchased_at)}` : "Fecha de compra no registrada",
        },
        {
          label: "Adecuaciones",
          value: formatCurrency(realized.renovation_total, estimate.currency),
          sub: realized.renovation_total > 0 ? "Invertidas antes de vender" : "Sin compras registradas",
          valueClass: realized.renovation_total > 0 ? "text-amber-800" : undefined,
        },
        {
          label: "Inversión total",
          value: formatCurrency(realized.total_investment, estimate.currency),
          sub: "Compra + cierre + adecuaciones",
        },
        {
          label: "Precio real de venta",
          value: formatCurrency(realized.sale_price, estimate.currency),
          sub: `Vendida el ${formatDate(realized.sold_at)} · ${realized.holding_days} ${realized.holding_days === 1 ? "día" : "días"}`,
        },
        {
          label: "Utilidad realizada",
          value: `${realized.net_profit >= 0 ? "+" : "−"}${formatCurrency(Math.abs(realized.net_profit), estimate.currency)}`,
          sub: `ROI ${realized.roi_pct.toFixed(1)}% · vs. estimado ${realized.sale_vs_estimated_pct >= 0 ? "+" : ""}${realized.sale_vs_estimated_pct.toFixed(1)}%`,
          valueClass: realized.net_profit >= 0 ? "text-emerald-700" : "text-rose-700",
        },
        {
          label: "Retorno realizado",
          value: realized.annualized_return_pct != null ? `${realized.annualized_return_pct >= 0 ? "+" : ""}${realized.annualized_return_pct.toFixed(1)}%` : "—",
          sub: `Anualizado según ${realized.holding_days} ${realized.holding_days === 1 ? "día" : "días"} de tenencia`,
          valueClass: (realized.annualized_return_pct ?? 0) >= 0 ? "text-emerald-700" : "text-rose-700",
        },
      ]
    : [];

  const stats = isSold ? realizedStats : projectedStats;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <div>
        <Link href="/app" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand-700 transition-colors hover:text-brand-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Volver al mapa y calculadora
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[26px] font-extrabold tracking-tight text-brand-950 sm:text-[30px]">Proyecto · {estimate.label ?? "Inmueble"}</h1>
            <p className="mt-1 text-[13px] text-stone-500">
              {CITY_NAMES[estimate.city_code] ?? estimate.city_code}
              {result.sector?.name ? ` · ${result.sector.name}` : ""} · {propertyTypeLabel(estimate.property_type)} · {formatArea(result.area_input, result.area_unit)} · Creado {formatDate(estimate.created_at)}
            </p>
          </div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-bold", headerChip.classes)}>
              <span className={cx("h-2 w-2 rounded-full", headerChip.dot)} /> {headerChip.label}
            </span>
            <span className="text-[11px] text-stone-400">{headerChip.sub}</span>
          </div>
        </div>
      </div>

      <ProjectLifecycleBar estimate={estimate} onEstimateChange={handleEstimateChange} />

      {/* Resumen económico */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-card">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">{stat.label}</p>
            <p className={cx("mt-1.5 font-display text-[17px] font-extrabold leading-tight tracking-tight text-brand-950", stat.valueClass)}>{stat.value}</p>
            <p className="mt-1 text-[10.5px] leading-snug text-stone-400">{stat.sub}</p>
          </div>
        ))}
      </section>

      {/* Pestañas */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-0">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setTab(item.key);
                const hash = item.key === "profile" ? "#perfil" : item.key === "legal" ? "#juridico" : "#adecuaciones";
                window.history.replaceState(null, "", `${window.location.pathname}${hash}`);
              }}
              className={cx(
                "-mb-px inline-flex items-center gap-2 rounded-t-xl border-b-2 px-3.5 py-2.5 text-[13px] font-semibold transition-colors",
                active
                  ? "border-brand-800 bg-white text-brand-950"
                  : "border-transparent text-stone-500 hover:bg-white/60 hover:text-stone-800",
              )}
              aria-selected={active}
              role="tab"
            >
              <Icon className="h-4 w-4" /> {item.label}
            </button>
          );
        })}
        <div className="ml-auto hidden pb-2 text-[11px] text-stone-400 sm:block">
          <Badge tone="brand">{CITY_NAMES[estimate.city_code] ?? estimate.city_code}</Badge>
        </div>
      </div>

      {tab === "renovations" && <ProjectRenovations estimate={estimate} onEstimateChange={handleEstimateChange} locked={estimate.status === "vendido"} />}
      {tab === "profile" && <ProjectPublicProfile estimate={estimate} />}
      {tab === "legal" && <ProjectLegal estimate={estimate} />}
    </div>
  );
}
