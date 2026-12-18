"use client";

import { Calculator, History, Info, MapPin } from "lucide-react";
import {
  BATHROOM_OPTIONS,
  CONDITION_OPTIONS,
  HORIZON_OPTIONS,
  PAINT_OPTIONS,
  areaPresetsForType,
  cityUI,
} from "@/lib/cityConfig";
import type { EstimateFormState } from "@/lib/estimateForm";
import { cx, formatCurrency, formatRadius, unitShort } from "@/lib/format";
import type { City, RiskAssessment, Sector } from "@/lib/types";
import { RiskPreviewStrip } from "./RiskPreview";
import { Button, Field, Input, Select, Toggle } from "./ui";

interface EstimateFormProps {
  city: City;
  sectors: Sector[];
  form: EstimateFormState;
  sectorId: string;
  center: { lat: number; lng: number };
  riskPreview: RiskAssessment | null;
  riskLoading?: boolean;
  onChange: (patch: Partial<EstimateFormState>) => void;
  onSectorChange: (sectorId: string) => void;
  onSubmit: () => void;
  loading: boolean;
  error: string | null;
}

export function EstimateForm({
  city,
  sectors,
  form,
  sectorId,
  center,
  riskPreview,
  riskLoading = false,
  onChange,
  onSectorChange,
  onSubmit,
  loading,
  error,
}: EstimateFormProps) {
  const ui = cityUI(city.code);
  const unit = unitShort(city.area_unit);
  const isLot = form.propertyType === "lote";
  const areaPresets = areaPresetsForType(ui, form.propertyType);
  const areaStep = isLot ? (city.area_unit === "sqft" ? 100 : 10) : ui.areaStep === 1 ? 1 : 5;
  const horizonValues = Array.from(new Set([...HORIZON_OPTIONS.map((option) => option.value), form.horizonYears])).sort((a, b) => Number(a) - Number(b));

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="space-y-4"
    >
      <Field label="Sector / zona" htmlFor="estimate-sector">
        <Select id="estimate-sector" value={sectorId} onChange={(event) => onSectorChange(event.target.value)}>
          <option value="">Detección automática según la ubicación</option>
          {sectors.map((sector) => (
            <option key={sector.id} value={String(sector.id)}>
              {sector.name}
              {sector.price_per_local_unit ? ` · ${formatCurrency(sector.price_per_local_unit, city.currency)}/${unit}` : ""}
            </option>
          ))}
        </Select>
      </Field>

      <div className="flex items-start gap-1.5 rounded-xl bg-brand-50/70 px-3 py-2 text-[11.5px] leading-snug text-brand-800">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Punto: <span className="font-semibold tabular-nums">{center.lat.toFixed(5)}, {center.lng.toFixed(5)}</span>. Haz clic en el mapa para moverlo.
        </span>
      </div>

      <RiskPreviewStrip risk={riskPreview} loading={riskLoading} />

      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo de inmueble" htmlFor="estimate-type">
          <Select id="estimate-type" value={form.propertyType} onChange={(event) => onChange({ propertyType: event.target.value })}>
            {ui.propertyTypes.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={`${isLot ? "Área del lote" : "Área"} (${ui.areaWord})`} htmlFor="estimate-area">
          <Input
            id="estimate-area"
            type="number"
            inputMode="decimal"
            min={1}
            step={areaStep}
            value={form.area}
            onChange={(event) => onChange({ area: event.target.value })}
            required
          />
        </Field>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {areaPresets.map((preset) => {
          const active = Number(form.area) === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChange({ area: String(preset) })}
              className={cx(
                "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                active
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-stone-200 bg-white text-stone-500 hover:border-stone-300 hover:text-stone-800",
              )}
            >
              {preset.toLocaleString("es-CO")} {unit}
            </button>
          );
        })}
      </div>

      {isLot ? (
        <div className="flex items-start gap-2 rounded-xl border border-brand-100 bg-brand-50/60 px-3 py-2.5 text-[11.5px] leading-relaxed text-brand-900">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700" />
          <span>
            Los <strong className="font-semibold">lotes</strong> se valoran por área, ubicación, plusvalía del sector y riesgo. No se ajustan por habitaciones, baños, acabados ni antigüedad.
          </span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            <Field label="Habitaciones" htmlFor="estimate-rooms">
              <Input id="estimate-rooms" type="number" min={0} max={20} step={1} value={form.rooms} onChange={(event) => onChange({ rooms: event.target.value })} />
            </Field>
            <Field label="Baños" htmlFor="estimate-bathrooms">
              <Input id="estimate-bathrooms" type="number" min={0} max={15} step={0.5} value={form.bathrooms} onChange={(event) => onChange({ bathrooms: event.target.value })} />
            </Field>
            <Field label="Parqueaderos" htmlFor="estimate-parking">
              <Input id="estimate-parking" type="number" min={0} max={10} step={1} value={form.parking} onChange={(event) => onChange({ parking: event.target.value })} />
            </Field>
          </div>

          <div className={cx("grid gap-2.5", ui.showStratum ? "grid-cols-3" : "grid-cols-2")}>
            <Field label="Antigüedad (años)" htmlFor="estimate-age">
              <Input id="estimate-age" type="number" min={0} max={150} step={1} value={form.ageYears} onChange={(event) => onChange({ ageYears: event.target.value })} />
            </Field>
            <Field label="Pisos / niveles" htmlFor="estimate-floors">
              <Input id="estimate-floors" type="number" min={1} max={10} step={1} value={form.floors} onChange={(event) => onChange({ floors: event.target.value })} />
            </Field>
            {ui.showStratum && (
              <Field label="Estrato" htmlFor="estimate-stratum">
                <Select id="estimate-stratum" value={form.stratum} onChange={(event) => onChange({ stratum: event.target.value })}>
                  {[1, 2, 3, 4, 5, 6].map((value) => (
                    <option key={value} value={String(value)}>
                      Estrato {value}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <Field label="Estado general" htmlFor="estimate-condition">
              <Select id="estimate-condition" value={form.condition} onChange={(event) => onChange({ condition: event.target.value })} className="px-2.5">
                {CONDITION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Pintura" htmlFor="estimate-paint">
              <Select id="estimate-paint" value={form.paint} onChange={(event) => onChange({ paint: event.target.value })} className="px-2.5">
                {PAINT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Estado de baños" htmlFor="estimate-bathroom-condition">
              <Select id="estimate-bathroom-condition" value={form.bathroomCondition} onChange={(event) => onChange({ bathroomCondition: event.target.value })} className="px-2.5">
                {BATHROOM_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Toggle checked={form.patio} onChange={(value) => onChange({ patio: value })} label="Patio / terraza" />
        </>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <Field label="Radio de búsqueda de comparables" htmlFor="estimate-radius">
          <Select id="estimate-radius" value={form.radiusM} onChange={(event) => onChange({ radiusM: event.target.value })}>
            {Array.from(new Set([...ui.radiusPresets, Number(form.radiusM) || city.default_radius_m]))
              .sort((a, b) => a - b)
              .map((value) => (
                <option key={value} value={String(value)}>
                  {formatRadius(value)}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Horizonte de inversión" htmlFor="estimate-horizon">
          <Select id="estimate-horizon" value={form.horizonYears} onChange={(event) => onChange({ horizonYears: event.target.value })}>
            {horizonValues.map((value) => {
              const option = HORIZON_OPTIONS.find((item) => item.value === value);
              const label = option ? option.label : `${value} años`;
              return (
                <option key={value} value={value}>
                  {label}
                </option>
              );
            })}
          </Select>
        </Field>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] leading-snug text-rose-700">
          {error}
        </div>
      )}

      <Button type="submit" size="lg" loading={loading} className="w-full">
        {!loading && <Calculator className="h-4 w-4" />}
        {loading ? "Calculando precio…" : "Calcular precio y negocio"}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-stone-400">
        <History className="h-3 w-3" /> La estimación se guarda en el historial de tu organización.
      </p>
    </form>
  );
}
