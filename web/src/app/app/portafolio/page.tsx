"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import { Badge, buttonClasses, Skeleton, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { cx, formatArea, formatCurrency, formatDate, propertyTypeLabel } from "@/lib/format";
import type { EstimateSummary, PortfolioResponse, ProjectStatus } from "@/lib/types";

const STATUS_META: Record<ProjectStatus, { label: string; tone: "slate" | "sky" | "emerald" }> = {
  analisis: { label: "En análisis", tone: "slate" },
  comprado: { label: "Comprada", tone: "sky" },
  vendido: { label: "Vendida", tone: "emerald" },
};

type FilterKey = "all" | ProjectStatus;

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "analisis", label: "En análisis" },
  { key: "comprado", label: "Compradas" },
  { key: "vendido", label: "Vendidas" },
];

interface CurrencySummary {
  activeInvestment: number;
  activeRenovations: number;
  realizedProfit: number;
  realizedInvestment: number;
}

function ProjectCard({ item }: { item: EstimateSummary }) {
  const status = ((item.status ?? "analisis") as ProjectStatus) ?? "analisis";
  const meta = STATUS_META[status] ?? STATUS_META.analisis;
  const currency = item.currency;
  const isSold = status === "vendido";
  const purchase = item.purchase_price_final ?? item.final_purchase_price;
  const saleValue = isSold ? item.actual_sale_price ?? item.sale_price : item.sale_price;
  const profit = isSold && item.realized_profit != null ? item.realized_profit : item.net_profit;
  const returnText = isSold
    ? `ROI ${item.realized_roi_pct != null ? item.realized_roi_pct.toFixed(1) : "—"}%${
        item.realized_annualized_pct != null ? ` · ${item.realized_annualized_pct.toFixed(1)}% anual` : ""
      }`
    : `Retorno ${item.annualized_return_pct > 0 ? "+" : ""}${item.annualized_return_pct.toFixed(1)}% anual`;
  const dateText =
    status === "vendido"
      ? `Vendida el ${formatDate(item.sold_at)}`
      : status === "comprado"
        ? `Comprada el ${formatDate(item.purchased_at)}`
        : `Creado el ${formatDate(item.created_at)}`;

  return (
    <Link
      href={`/app/proyectos/${item.id}`}
      className="group flex flex-col rounded-3xl border border-stone-200 bg-white p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-float"
    >
      <div className="flex items-center justify-between gap-2">
        <Badge tone={meta.tone}>{meta.label}</Badge>
        <span className="text-[11px] font-medium text-stone-400">{item.city_name}</span>
      </div>
      <h3 className="mt-3 line-clamp-2 font-display text-[17px] font-bold leading-snug tracking-tight text-brand-950">{item.label ?? "Proyecto sin título"}</h3>
      <p className="mt-1 text-[12px] text-stone-500">
        {item.sector_name ? `${item.sector_name} · ` : ""}
        {propertyTypeLabel(item.property_type)} · {formatArea(item.area_local, item.area_unit)}
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-stone-50 p-3">
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">{status === "analisis" ? "Precio final" : "Compra final"}</dt>
          <dd className="mt-0.5 font-display text-[14px] font-bold text-stone-900">{formatCurrency(purchase, currency)}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">Adecuaciones</dt>
          <dd className="mt-0.5 font-display text-[14px] font-bold text-stone-900">{formatCurrency(item.renovation_total, currency)}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">{isSold ? "Venta real" : "Venta estimada"}</dt>
          <dd className="mt-0.5 font-display text-[14px] font-bold text-stone-900">{formatCurrency(saleValue, currency)}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">{isSold ? "Utilidad realizada" : "Utilidad estimada"}</dt>
          <dd className={cx("mt-0.5 font-display text-[14px] font-extrabold", profit >= 0 ? "text-emerald-700" : "text-rose-700")}>
            {profit >= 0 ? "+" : "−"}
            {formatCurrency(Math.abs(profit), currency)}
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-stone-500">
        <span>{dateText}</span>
        <span className={cx("font-semibold", profit >= 0 ? "text-emerald-700" : "text-rose-700")}>{returnText}</span>
      </div>

      <div className="mt-3.5 flex items-center justify-between border-t border-stone-100 pt-3">
        <span className="text-[12px] text-stone-400">{item.status === "analisis" ? "Aún sin comprar" : item.status === "comprado" ? "En tu inventario" : "Venta cerrada"}</span>
        <span className="inline-flex items-center gap-1 text-[12.5px] font-bold text-brand-800">
          Abrir proyecto <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

export default function PortfolioPage() {
  const [data, setData] = useState<PortfolioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api<PortfolioResponse>("/api/portfolio"));
    } catch (err) {
      setError(errorMessage(err, "No se pudo cargar el portafolio de propiedades."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const items = data?.items ?? [];
  const counts = data?.counts ?? { all: 0, analisis: 0, comprado: 0, vendido: 0 };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && (item.status ?? "analisis") !== filter) return false;
      if (!needle) return true;
      const haystack = [item.label, item.city_name, item.sector_name, item.property_type, propertyTypeLabel(item.property_type), item.status]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [items, filter, query]);

  const currencyStats = useMemo(() => {
    const map = new Map<string, CurrencySummary>();
    for (const item of items) {
      const entry = map.get(item.currency) ?? { activeInvestment: 0, activeRenovations: 0, realizedProfit: 0, realizedInvestment: 0 };
      if (item.status === "comprado") {
        entry.activeInvestment += item.total_investment;
        entry.activeRenovations += item.renovation_total;
      } else if (item.status === "vendido") {
        entry.realizedProfit += item.realized_profit ?? 0;
        entry.realizedInvestment += item.realized_investment ?? 0;
      }
      map.set(item.currency, entry);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [items]);

  const activeInvestmentText = currencyStats
    .filter(([, value]) => value.activeInvestment > 0)
    .map(([currency, value]) => formatCurrency(value.activeInvestment, currency))
    .join(" · ");
  const realizedProfitText = currencyStats
    .filter(([, value]) => value.realizedInvestment > 0)
    .map(([currency, value]) => `${value.realizedProfit >= 0 ? "+" : "−"}${formatCurrency(Math.abs(value.realizedProfit), currency)}`)
    .join(" · ");
  const realizedRoiText = currencyStats
    .filter(([, value]) => value.realizedInvestment > 0)
    .map(([currency, value]) => `${currency} ${((value.realizedProfit / value.realizedInvestment) * 100).toFixed(1)}%`)
    .join(" · ");

  const overviewCards: { label: string; value: string; sub: string; valueClass?: string }[] = [
    {
      label: "En análisis",
      value: String(counts.analisis),
      sub: counts.analisis === 0 ? "Sin oportunidades en evaluación" : counts.analisis === 1 ? "Oportunidad en evaluación" : "Oportunidades en evaluación",
    },
    {
      label: "Compradas",
      value: String(counts.comprado),
      sub: activeInvestmentText ? `Inversión activa: ${activeInvestmentText}` : "Aún no tienes propiedades compradas",
      valueClass: counts.comprado > 0 ? "text-sky-700" : undefined,
    },
    {
      label: "Vendidas",
      value: String(counts.vendido),
      sub: realizedProfitText ? `Ganancia realizada: ${realizedProfitText}` : "Aún no hay ventas cerradas",
      valueClass: counts.vendido > 0 ? "text-emerald-700" : undefined,
    },
    {
      label: "Retorno realizado",
      value: realizedRoiText || "—",
      sub: realizedRoiText ? "Utilidad / inversión en ventas cerradas" : "Aparece cuando marques tu primera venta",
      valueClass: realizedRoiText ? "text-emerald-700" : "text-stone-400",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-brand-700">Portafolio</p>
          <h1 className="mt-1 font-display text-[28px] font-extrabold tracking-tight text-brand-950 sm:text-[32px]">Casas compradas, vendidas y en análisis</h1>
          <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-stone-500">
            Consulta el histórico de inmuebles que has comprado y vendido, revisa la utilidad realizada y retoma los proyectos que aún estás evaluando.
          </p>
        </div>
        <Link href="/app" className={buttonClasses("primary", "md")}>
          <Plus className="h-4 w-4" /> Nueva valoración
        </Link>
      </div>

      {error && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </span>
          <button type="button" onClick={() => void load()} className="shrink-0 font-semibold underline underline-offset-2">
            Reintentar
          </button>
        </div>
      )}

      {/* Totales */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {loading && !data
          ? [0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-[108px] w-full rounded-2xl" />)
          : overviewCards.map((card) => (
              <div key={card.label} className="rounded-3xl border border-stone-200 bg-white p-4 shadow-card">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-stone-400">{card.label}</p>
                <p className={cx("mt-1.5 font-display text-[27px] font-extrabold leading-none tracking-tight text-brand-950", card.valueClass)}>{card.value}</p>
                <p className="mt-2 text-[11.5px] leading-snug text-stone-500">{card.sub}</p>
              </div>
            ))}
      </section>

      {/* Filtros */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-stone-100 p-1">
          {FILTERS.map((item) => {
            const count = counts[item.key];
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                aria-pressed={active}
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px] font-semibold transition-colors",
                  active ? "bg-white text-brand-900 shadow-sm" : "text-stone-500 hover:text-stone-800",
                )}
              >
                {item.label}
                <span className={cx("rounded-full px-1.5 py-0.5 text-[10.5px] font-bold", active ? "bg-brand-50 text-brand-800" : "bg-white/70 text-stone-500")}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <div className="relative min-w-[220px] flex-1 sm:max-w-[320px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar proyecto, sector o ciudad…"
              aria-label="Buscar en el portafolio"
              className="h-10 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-9 text-sm text-stone-900 shadow-[0_1px_1px_rgba(15,23,42,0.03)] placeholder:text-stone-400 hover:border-stone-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                aria-label="Limpiar búsqueda"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50 disabled:opacity-50"
          >
            <RefreshCw className={cx("h-3.5 w-3.5", loading && "animate-spin")} /> Actualizar
          </button>
        </div>
      </section>

      {/* Lista */}
      {loading && !data ? (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-[290px] w-full rounded-3xl" />
          ))}
        </section>
      ) : counts.all === 0 ? (
        <section className="rounded-3xl border border-dashed border-brand-200 bg-white px-6 py-14 text-center shadow-card">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-800">
            <Briefcase className="h-6 w-6" />
          </span>
          <h2 className="mt-4 font-display text-[22px] font-extrabold tracking-tight text-brand-950">Aún no tienes proyectos en tu portafolio</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-stone-500">
            Haz una valoración, ábrela y márcala como comprada cuando adquieras el inmueble. Cuando la vendas, regístrala como vendida y aquí verás la utilidad y el retorno realizados.
          </p>
          <Link href="/app" className={buttonClasses("primary", "md", "mt-5")}>
            Ir a la calculadora <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      ) : filtered.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center shadow-card">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-stone-100 text-stone-400">
            <Search className="h-5 w-5" />
          </span>
          <h2 className="mt-3 font-display text-[19px] font-bold tracking-tight text-brand-950">
            {query.trim() ? "No encontramos proyectos con esa búsqueda" : `No hay proyectos en estado «${FILTERS.find((f) => f.key === filter)?.label.toLowerCase()}»`}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-[12.5px] leading-relaxed text-stone-500">
            Prueba con otro filtro o limpia la búsqueda para ver todos tus inmuebles.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              setQuery("");
            }}
            className={buttonClasses("outline", "sm", "mt-4")}
          >
            Ver todos los proyectos
          </button>
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <ProjectCard key={item.id} item={item} />
          ))}
        </section>
      )}

      {/* Ayuda */}
      <section className="grid gap-3 rounded-3xl border border-stone-200 bg-white p-5 shadow-card sm:grid-cols-3">
        {[
          {
            icon: TrendingUp,
            title: "Comprar",
            text: "En la página del proyecto pulsa «Comprar inmueble»: se fija el precio final de compra y el proyecto pasa al estado Comprada.",
          },
          {
            icon: Briefcase,
            title: "Adecuar y vender",
            text: "Con el proyecto comprado agrega las adecuaciones. Cuando vendas, pulsa «Marcar como vendida» e ingresa el precio real y la fecha.",
          },
          {
            icon: CheckCircle2,
            title: "Resultado realizado",
            text: "Al cerrar la venta verás utilidad, ROI y retorno anualizado reales, y el histórico quedará disponible en este portafolio.",
          },
        ].map((step) => {
          const Icon = step.icon;
          return (
            <div key={step.title} className="flex items-start gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-800">
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[12.5px] font-bold text-brand-950">{step.title}</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-stone-500">{step.text}</p>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
