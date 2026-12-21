"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Hammer, Lock, Pencil, Plus, Trash2, Wrench, X } from "lucide-react";
import { Badge, Button, Field, Input, Select, Skeleton, Spinner, Textarea } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { cx, formatCurrency, formatDate } from "@/lib/format";
import { verdictTone } from "@/lib/riskUi";
import type { EstimateOut, RenovationItem, RenovationPayload, RenovationsResponse } from "@/lib/types";

const CATEGORY_OPTIONS = [
  { value: "pintura", label: "Pintura" },
  { value: "banos", label: "Baños" },
  { value: "cocina", label: "Cocina" },
  { value: "pisos", label: "Pisos" },
  { value: "electrico", label: "Eléctrico" },
  { value: "plomeria", label: "Plomería" },
  { value: "carpinteria", label: "Carpintería" },
  { value: "ventanas", label: "Ventanas" },
  { value: "fachada", label: "Fachada" },
  { value: "jardin", label: "Jardín" },
  { value: "otros", label: "Otros" },
];

const STATUS_OPTIONS: { value: string; label: string; tone: "slate" | "amber" | "emerald" }[] = [
  { value: "planeado", label: "Planeado", tone: "slate" },
  { value: "comprado", label: "Comprado", tone: "amber" },
  { value: "instalado", label: "Instalado", tone: "emerald" },
];

const QUICK_PRESETS: { description: string; category: string }[] = [
  { description: "Pintura general interior y exterior", category: "pintura" },
  { description: "Remodelación de baños", category: "banos" },
  { description: "Adecuación de cocina", category: "cocina" },
  { description: "Cambio de pisos", category: "pisos" },
  { description: "Instalación eléctrica", category: "electrico" },
];

function categoryLabel(value: string): string {
  return CATEGORY_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

function statusMeta(value: string): { label: string; tone: "slate" | "amber" | "emerald" } {
  return STATUS_OPTIONS.find((option) => option.value === value) ?? { label: value, tone: "slate" };
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

interface FormState {
  description: string;
  category: string;
  supplier: string;
  amount: string;
  purchaseDate: string;
  status: string;
  notes: string;
}

function emptyForm(): FormState {
  return { description: "", category: "pintura", supplier: "", amount: "", purchaseDate: todayIso(), status: "comprado", notes: "" };
}

export function ProjectRenovations({
  estimate,
  onEstimateChange,
  locked = false,
}: {
  estimate: EstimateOut;
  onEstimateChange: (estimate: EstimateOut) => void;
  locked?: boolean;
}) {
  const estimateId = estimate.id;
  const currency = estimate.currency;
  const [items, setItems] = useState<RenovationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement | null>(null);

  const applyResponse = useCallback(
    (response: RenovationsResponse) => {
      setItems(response.items);
      setTotal(response.total);
      onEstimateChange(response.estimate);
    },
    [onEstimateChange],
  );

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setLoadError(null);
    api<RenovationsResponse>(`/api/estimates/${estimateId}/renovations`)
      .then((response) => {
        if (!ignore) applyResponse(response);
      })
      .catch((error) => {
        if (!ignore) setLoadError(errorMessage(error, "No se pudieron cargar las adecuaciones del proyecto."));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [estimateId, applyResponse]);

  const update = (patch: Partial<FormState>) => {
    setForm((previous) => ({ ...previous, ...patch }));
    setFormError(null);
  };

  const resetForm = () => {
    setForm(emptyForm());
    setEditingId(null);
    setFormError(null);
  };

  const startEdit = (item: RenovationItem) => {
    if (locked) return;
    setEditingId(item.id);
    setForm({
      description: item.description,
      category: CATEGORY_OPTIONS.some((option) => option.value === item.category) ? item.category : "otros",
      supplier: item.supplier ?? "",
      amount: String(Math.round(item.amount)),
      purchaseDate: item.purchase_date ?? "",
      status: STATUS_OPTIONS.some((option) => option.value === item.status) ? item.status : "comprado",
      notes: item.notes ?? "",
    });
    setFormError(null);
    setNotice(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const submit = async () => {
    if (locked) return;
    setFormError(null);
    setNotice(null);
    const description = form.description.trim();
    const amount = Number(form.amount);
    if (!description) {
      setFormError("Describe la compra o adecuación.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Ingresa un monto mayor que cero.");
      return;
    }
    const payload: RenovationPayload = {
      description,
      category: form.category,
      supplier: form.supplier.trim() || null,
      amount,
      purchase_date: form.purchaseDate || null,
      status: form.status,
      notes: form.notes.trim() || null,
    };
    setSaving(true);
    try {
      const response =
        editingId === null
          ? await api<RenovationsResponse>(`/api/estimates/${estimateId}/renovations`, { method: "POST", body: payload })
          : await api<RenovationsResponse>(`/api/estimates/${estimateId}/renovations/${editingId}`, { method: "PUT", body: payload });
      applyResponse(response);
      setNotice(editingId === null ? "Compra registrada. El proyecto se recalculó con la adecuación." : "Compra actualizada. El proyecto se recalculó.");
      resetForm();
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo guardar la compra."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item: RenovationItem) => {
    if (locked) return;
    if (!window.confirm(`¿Eliminar «${item.description}» de las adecuaciones?`)) return;
    setDeletingId(item.id);
    setFormError(null);
    setNotice(null);
    try {
      const response = await api<RenovationsResponse>(`/api/estimates/${estimateId}/renovations/${item.id}`, { method: "DELETE" });
      applyResponse(response);
      if (editingId === item.id) resetForm();
      setNotice("Compra eliminada. El proyecto se recalculó.");
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo eliminar la compra."));
    } finally {
      setDeletingId(null);
    }
  };

  const investment = estimate.result.investment;
  const tone = verdictTone(investment.verdict);
  const grouped = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) map.set(item.category, (map.get(item.category) ?? 0) + item.amount);
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [items]);

  return (
    <div className="grid gap-4 lg:grid-cols-[380px_minmax(0,1fr)]">
      {/* Formulario */}
      {locked ? (
        <section className="h-fit rounded-3xl border border-stone-200 bg-white p-5 shadow-card lg:sticky lg:top-24">
          <div className="flex items-start gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-stone-100 text-stone-500">
              <Lock className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Adecuaciones congeladas</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500">
                El proyecto está vendido: las compras de adecuaciones quedaron guardadas como histórico y ya no se pueden agregar, editar ni eliminar.
                Si necesitas corregirlas, reabre la venta desde la barra de estado del proyecto.
              </p>
            </div>
          </div>
        </section>
      ) : (
      <section ref={formRef} className="h-fit scroll-mt-24 rounded-3xl border border-stone-200 bg-white p-5 shadow-card lg:sticky lg:top-24">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
              <Hammer className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">{editingId === null ? "Registrar compra de adecuación" : "Editar compra de adecuación"}</h2>
              <p className="text-[12px] leading-snug text-stone-500">Cada compra se suma a la inversión del proyecto y recalcula utilidad, retorno y veredicto.</p>
            </div>
          </div>
          {editingId !== null && (
            <button type="button" onClick={resetForm} className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700" title="Cancelar edición" aria-label="Cancelar edición">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {editingId === null && (
          <div className="mt-3.5">
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-stone-400">Sugerencias rápidas</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.description}
                  type="button"
                  onClick={() => update({ description: preset.description, category: preset.category })}
                  className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-900"
                >
                  + {preset.description}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 space-y-3.5">
          <Field label="Descripción de la compra" htmlFor="renov-description">
            <Input
              id="renov-description"
              value={form.description}
              onChange={(event) => update({ description: event.target.value })}
              placeholder="Ej. Pintura general, cambio de enchapes del baño…"
              maxLength={220}
            />
          </Field>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Categoría" htmlFor="renov-category">
              <Select id="renov-category" value={form.category} onChange={(event) => update({ category: event.target.value })}>
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={`Monto (${currency})`} htmlFor="renov-amount">
              <Input
                id="renov-amount"
                type="number"
                min={1}
                step={1000}
                inputMode="numeric"
                value={form.amount}
                onChange={(event) => update({ amount: event.target.value })}
                placeholder={currency === "COP" ? "Ej. 6000000" : "Ej. 3500"}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Proveedor (opcional)" htmlFor="renov-supplier">
              <Input id="renov-supplier" value={form.supplier} onChange={(event) => update({ supplier: event.target.value })} placeholder="Ferretería, contratista…" maxLength={180} />
            </Field>
            <Field label="Fecha de compra" htmlFor="renov-date">
              <Input id="renov-date" type="date" value={form.purchaseDate} onChange={(event) => update({ purchaseDate: event.target.value })} />
            </Field>
          </div>

          <Field label="Estado" htmlFor="renov-status">
            <div className="grid grid-cols-3 gap-1.5">
              {STATUS_OPTIONS.map((option) => {
                const active = form.status === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => update({ status: option.value })}
                    className={cx(
                      "rounded-xl border px-2 py-2 text-[12px] font-semibold transition-colors",
                      active
                        ? option.value === "instalado"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : option.value === "comprado"
                            ? "border-amber-300 bg-amber-50 text-amber-800"
                            : "border-brand-300 bg-brand-50 text-brand-900"
                        : "border-stone-200 bg-white text-stone-500 hover:border-stone-300",
                    )}
                    aria-pressed={active}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Notas (opcional)" htmlFor="renov-notes">
            <Textarea id="renov-notes" value={form.notes} onChange={(event) => update({ notes: event.target.value })} placeholder="Detalles de la compra, garantía, factura…" maxLength={2000} className="min-h-[76px]" />
          </Field>

          {formError && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12px] text-rose-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {formError}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" size="md" loading={saving} onClick={() => void submit()} className="flex-1">
              {!saving && (editingId === null ? <Plus className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />)}
              {editingId === null ? "Agregar compra" : "Guardar cambios"}
            </Button>
            {editingId !== null && (
              <Button type="button" size="md" variant="outline" onClick={resetForm}>
                Cancelar
              </Button>
            )}
          </div>
        </div>
      </section>

      )}

      {/* Resumen + lista */}
      <div className="space-y-4">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-stone-400">Total en adecuaciones</p>
              <p className="mt-1 font-display text-[30px] font-extrabold leading-none tracking-tight text-brand-950">{formatCurrency(total, currency)}</p>
              <p className="mt-1.5 text-[12px] text-stone-500">
                {items.length} {items.length === 1 ? "compra registrada" : "compras registradas"} · se suman a la inversión total del proyecto
              </p>
            </div>
            {locked ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-[12px] font-bold text-stone-600">
                <Lock className="h-3 w-3" /> Proyecto vendido
              </span>
            ) : (
              <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-bold", tone.chip)}>
                <span className={cx("h-2 w-2 rounded-full", tone.dot)} /> {investment.verdict_label}
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl bg-stone-50 px-3 py-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-wide text-stone-400">{locked ? "Precio de compra" : "Precio final de compra"}</span>
              <span className="mt-0.5 block font-display text-[14px] font-bold text-stone-900">{formatCurrency(investment.purchase_price, currency)}</span>
            </div>
            <div className="rounded-xl bg-amber-50/70 px-3 py-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-wide text-amber-800/70">Adecuaciones</span>
              <span className="mt-0.5 block font-display text-[14px] font-bold text-amber-900">{formatCurrency(investment.renovation_total ?? total, currency)}</span>
            </div>
            <div className="rounded-xl bg-brand-50 px-3 py-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-wide text-brand-700/70">Inversión total</span>
              <span className="mt-0.5 block font-display text-[14px] font-bold text-brand-950">{formatCurrency(investment.total_investment, currency)}</span>
            </div>
            <div className="rounded-xl bg-stone-50 px-3 py-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-wide text-stone-400">{locked ? "Utilidad proyectada" : "Utilidad neta"}</span>
              <span className={cx("mt-0.5 block font-display text-[14px] font-bold", investment.net_profit >= 0 ? "text-emerald-700" : "text-rose-700")}>
                {investment.net_profit >= 0 ? "+" : "−"}
                {formatCurrency(Math.abs(investment.net_profit), currency)}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-stone-500">
            <span>
              {locked ? "Retorno proyectado" : "Retorno anualizado"}:{" "}
              <strong className={investment.spread_pp >= 0 ? "text-emerald-700" : investment.spread_pp >= -2 ? "text-amber-700" : "text-rose-700"}>
                {investment.annualized_return_pct > 0 ? "+" : ""}
                {investment.annualized_return_pct.toFixed(1)}%
              </strong>{" "}
              (exigido {investment.required_return_pct.toFixed(1)}%)
            </span>
            <span>
              {locked ? "Venta estimada original" : "Venta estimada"}: <strong className="text-stone-700">{formatCurrency(estimate.result.sale_price, currency)}</strong> en {investment.horizon_years} {investment.horizon_years === 1 ? "año" : "años"}
            </span>
          </div>
          <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-stone-50 px-3 py-2 text-[11px] leading-relaxed text-stone-500">
            <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
            {locked
              ? "Estas cifras son la proyección original del proyecto con las adecuaciones registradas. El resultado real de la venta (utilidad, ROI y retorno anualizado) aparece en el resumen del proyecto y en el portafolio."
              : "Las adecuaciones son costo de inversión: el precio de venta estimado no cambia automáticamente. Si las obras mejoran el estado del inmueble, vuelve a la calculadora y estima con el estado final para reflejarlo en el precio de venta."}
          </p>
          {notice && !locked && (
            <p className="mt-2.5 flex items-center gap-1.5 text-[12px] font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> {notice}
            </p>
          )}
        </section>

        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Compras y adecuaciones</h2>
              <p className="text-[12px] text-stone-500">Detalle de lo comprado o planeado para la casa.</p>
            </div>
            {loading && <Spinner className="h-4 w-4" />}
          </div>

          {loadError && (
            <div role="alert" className="mt-3.5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] text-rose-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {loadError}
            </div>
          )}

          {loading && items.length === 0 ? (
            <div className="mt-4 space-y-2.5">
              <Skeleton className="h-20 w-full rounded-2xl" />
              <Skeleton className="h-20 w-full rounded-2xl" />
            </div>
          ) : items.length === 0 && !loadError ? (
            <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-stone-50/60 px-5 py-9 text-center">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-white text-stone-400 shadow-sm">
                <Hammer className="h-5 w-5" />
              </span>
              <p className="mt-3 text-[14px] font-bold text-brand-950">Aún no hay compras de adecuaciones</p>
              <p className="mx-auto mt-1 max-w-[360px] text-[12.5px] leading-relaxed text-stone-500">
                Registra pintura, baños, cocina, pisos o cualquier compra para la casa. Cada gasto se suma a la inversión y actualiza el veredicto del negocio.
              </p>
            </div>
          ) : (
            <ul className="mt-3.5 space-y-2.5">
              {items.map((item) => {
                const status = statusMeta(item.status);
                return (
                  <li key={item.id} className="rounded-2xl border border-stone-200 p-3.5 transition-colors hover:border-stone-300">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={status.tone}>{status.label}</Badge>
                          <Badge tone="brand">{categoryLabel(item.category)}</Badge>
                        </div>
                        <p className="mt-1.5 text-[13.5px] font-semibold text-stone-800">{item.description}</p>
                        <p className="mt-0.5 text-[11.5px] text-stone-400">
                          {item.supplier ? `${item.supplier} · ` : ""}
                          {item.purchase_date ? formatDate(item.purchase_date) : "Sin fecha de compra"}
                        </p>
                        {item.notes && <p className="mt-1.5 text-[12px] leading-relaxed text-stone-500">{item.notes}</p>}
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <span className="font-display text-[16px] font-extrabold tracking-tight text-brand-950">{formatCurrency(item.amount, item.currency)}</span>
                        {!locked && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              className="grid h-8 w-8 place-items-center rounded-lg text-stone-400 transition-colors hover:bg-brand-50 hover:text-brand-800"
                              title="Editar compra"
                              aria-label={`Editar ${item.description}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void remove(item)}
                              disabled={deletingId === item.id}
                              className="grid h-8 w-8 place-items-center rounded-lg text-stone-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                              title="Eliminar compra"
                              aria-label={`Eliminar ${item.description}`}
                            >
                              {deletingId === item.id ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {grouped.length > 1 && (
            <div className="mt-4 border-t border-stone-100 pt-3.5">
              <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-wide text-stone-400">Por categoría</p>
              <div className="flex flex-wrap gap-1.5">
                {grouped.map(([category, amount]) => (
                  <span key={category} className="inline-flex items-center gap-1.5 rounded-full bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-600 ring-1 ring-stone-200/70">
                    {categoryLabel(category)}
                    <span className="font-bold text-stone-800">{formatCurrency(amount, currency)}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
