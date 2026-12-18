"use client";

import { Bath, BedDouble, Building2, Car, ExternalLink, Home, MapPin, Ruler, Sparkles } from "lucide-react";
import {
  BATHROOM_LABELS,
  CONDITION_LABELS,
  PAINT_LABELS,
  cx,
  formatArea,
  formatCurrency,
  formatDate,
  formatDistance,
  formatPricePerArea,
  propertyTypeLabel,
  sourceLabel,
  timeAgo,
} from "@/lib/format";
import type { AreaUnit, Property } from "@/lib/types";
import { Badge } from "./ui";

function PropertyImage({ property, tall = false }: { property: Property; tall?: boolean }) {
  const isHouse = ["casa", "single_family", "townhouse"].includes(property.property_type);
  const Icon = isHouse ? Home : Building2;
  return (
    <div className={cx("relative shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-brand-100 via-brand-50 to-sand-200", tall ? "h-36 w-full" : "h-16 w-16")}>
      <div className="absolute inset-0 grid place-items-center text-brand-700/40">
        <Icon className={tall ? "h-10 w-10" : "h-6 w-6"} />
      </div>
      {property.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={property.image_url}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
      {tall && property.sector_name && (
        <span className="absolute bottom-2 left-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-stone-700 backdrop-blur">
          {property.sector_name}
        </span>
      )}
    </div>
  );
}

function Attr({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-stone-50 px-2.5 py-2">
      <dt className="text-[10.5px] font-medium uppercase tracking-wide text-stone-400">{label}</dt>
      <dd className="mt-0.5 truncate text-xs font-semibold text-stone-800">{value}</dd>
    </div>
  );
}

export function PropertyCard({
  property,
  currency,
  areaUnit,
  expanded,
  selected,
  onToggle,
  onUseAsBase,
}: {
  property: Property;
  currency: string;
  areaUnit: AreaUnit | string;
  expanded: boolean;
  selected: boolean;
  onToggle: () => void;
  onUseAsBase?: () => void;
}) {
  const demo = property.source === "demo";
  const isLot = property.property_type === "lote";
  return (
    <article
      className={cx(
        "rounded-2xl border bg-white transition-all duration-200",
        selected ? "border-brand-500/60 shadow-[0_0_0_3px_rgba(35,100,97,0.08)]" : "border-stone-200 hover:border-stone-300",
      )}
    >
      <button type="button" onClick={onToggle} className="flex w-full items-start gap-3 p-3 text-left" aria-expanded={expanded}>
        <PropertyImage property={property} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-display text-[17px] font-extrabold leading-tight tracking-tight text-brand-950">
              {formatCurrency(property.price, currency)}
            </p>
            <Badge tone={demo ? "slate" : "brand"}>{sourceLabel(property.source)}</Badge>
          </div>
          <p className="mt-0.5 line-clamp-1 text-[13px] font-medium text-stone-700">{property.title}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-stone-500">
            <span className="inline-flex items-center gap-1">
              <Ruler className="h-3.5 w-3.5" /> {formatArea(property.area_local, areaUnit)}
            </span>
            {isLot ? (
              <span className="inline-flex items-center gap-1 font-medium text-brand-800">
                <Home className="h-3.5 w-3.5" /> Lote / terreno
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1">
                  <BedDouble className="h-3.5 w-3.5" /> {property.rooms}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Bath className="h-3.5 w-3.5" /> {property.bathrooms}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Car className="h-3.5 w-3.5" /> {property.parking}
                </span>
              </>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-stone-500">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {property.sector_name ?? "Zona"} · {formatDistance(property.distance_m ?? 0)}
            </span>
          </div>
        </div>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-stone-100 px-3 pb-3 pt-3">
          <PropertyImage property={property} tall />
          <div className="grid grid-cols-2 gap-1.5 text-[12px] sm:grid-cols-4">
            <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
              <span className="block text-[10.5px] text-stone-400">Precio / {areaUnit === "sqft" ? "ft²" : "m²"}</span>
              <span className="font-semibold text-stone-800">{formatCurrency(property.price_per_local_unit, currency)}</span>
            </div>
            <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
              <span className="block text-[10.5px] text-stone-400">Tipo</span>
              <span className="font-semibold text-stone-800">{propertyTypeLabel(property.property_type)}</span>
            </div>
            <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
              <span className="block text-[10.5px] text-stone-400">Área</span>
              <span className="font-semibold text-stone-800">{formatArea(property.area_local, areaUnit)}</span>
            </div>
            <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
              <span className="block text-[10.5px] text-stone-400">{isLot ? "Área en m²" : "Antigüedad"}</span>
              <span className="font-semibold text-stone-800">
                {isLot ? `${property.area_m2.toLocaleString("es-CO", { maximumFractionDigits: 0 })} m²` : `${property.age_years} años`}
              </span>
            </div>
          </div>
          {isLot ? (
            <p className="rounded-xl bg-brand-50/60 px-3 py-2 text-[11.5px] leading-snug text-brand-900">
              Lote en venta: se valora por área, ubicación, plusvalía del sector y riesgo. Los acabados y habitaciones no aplican.
            </p>
          ) : (
            <dl className="grid grid-cols-3 gap-1.5">
              <Attr label="Estado" value={CONDITION_LABELS[property.condition] ?? property.condition} />
              <Attr label="Pintura" value={PAINT_LABELS[property.paint] ?? property.paint} />
              <Attr label="Baños" value={BATHROOM_LABELS[property.bathroom_condition] ?? property.bathroom_condition} />
              <Attr label="Pisos" value={String(property.floors)} />
              <Attr label="Patio / terraza" value={property.patio ? "Sí" : "No"} />
              {property.stratum != null ? <Attr label="Estrato" value={String(property.stratum)} /> : <Attr label="Parqueaderos" value={String(property.parking)} />}
            </dl>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
            <span>
              {formatPricePerArea(property.price_per_local_unit, currency, areaUnit)} · Publicado {timeAgo(property.published_at ?? property.scraped_at)}
            </span>
            {property.published_at && <span>{formatDate(property.published_at)}</span>}
          </div>
          <div className="flex items-center gap-2">
            {onUseAsBase && (
              <button
                type="button"
                onClick={onUseAsBase}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-800"
              >
                <Sparkles className="h-3.5 w-3.5" /> Estimar una similar
              </button>
            )}
            {property.url && (
              <a
                href={property.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Ver publicación
              </a>
            )}
          </div>
          {property.address && <p className="text-[11.5px] text-stone-500">{property.address}</p>}
        </div>
      )}
    </article>
  );
}
