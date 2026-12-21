"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw, TrendingUp, X } from "lucide-react";
import { Badge, Button, Field, Input } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { cx, formatCurrency, formatDate } from "@/lib/format";
import type { EstimateOut, ProjectStatus } from "@/lib/types";

const STEPS: { key: ProjectStatus; label: string }[] = [
  { key: "analisis", label: "En análisis" },
  { key: "comprado", label: "Comprada" },
  { key: "vendido", label: "Vendida" },
];

const STATUS_BADGE: Record<ProjectStatus, { label: string; tone: "slate" | "sky" | "emerald" }> = {
  analisis: { label: "En análisis", tone: "slate" },
  comprado: { label: "Comprada", tone: "sky" },
  vendido: { label: "Vendida", tone: "emerald" },
};

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function ProjectLifecycleBar({
  estimate,
  onEstimateChange,
}: {
  estimate: EstimateOut;
  onEstimateChange: (estimate: EstimateOut) => void;
}) {
  const status: ProjectStatus = estimate.status ?? "analisis";
  const currentIndex = Math.max(0, STEPS.findIndex((step) => step.key === status));
  const badge = STATUS_BADGE[status];
  const currency = estimate.currency;
  const [modal, setModal] = useState<"buy" | "sell" | null>(null);
  const [date, setDate] = useState(todayIso());
  const [salePrice, setSalePrice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const today = todayIso();

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) setModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal, submitting]);

  const openBuy = () => {
    setModal("buy");
    setDate(todayIso());
    setError(null);
    setNotice(null);
  };

  const openSell = () => {
    setModal("sell");
    setDate(todayIso());
    setSalePrice(String(Math.round(estimate.result.sale_price)));
    setError(null);
    setNotice(null);
  };

  const confirmBuy = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api<EstimateOut>(`/api/estimates/${estimate.id}/purchase`, {
        method: "POST",
        body: { purchase_date: date || null },
      });
      onEstimateChange(updated);
      setModal(null);
      setNotice(`Inmueble marcado como comprado el ${formatDate(updated.purchased_at)}. Ya puedes registrar adecuaciones y, cuando la vendas, marcarla como vendida.`);
    } catch (err) {
      setError(errorMessage(err, "No se pudo marcar el inmueble como comprado."));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmSell = async () => {
    if (submitting) return;
    const price = Number(salePrice);
    if (!Number.isFinite(price) || price <= 0) {
      setError("Ingresa el precio real de venta (mayor que cero).");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api<EstimateOut>(`/api/estimates/${estimate.id}/sell`, {
        method: "POST",
        body: { sale_price: price, sale_date: date || null },
      });
      onEstimateChange(updated);
      setModal(null);
      const profit = updated.realized?.net_profit ?? 0;
      setNotice(
        `Venta registrada el ${formatDate(updated.sold_at)}. Resultado realizado: ${profit >= 0 ? "+" : "−"}${formatCurrency(Math.abs(profit), currency)} (ROI ${(updated.realized?.roi_pct ?? 0).toFixed(1)}%).`,
      );
    } catch (err) {
      setError(errorMessage(err, "No se pudo registrar la venta."));
    } finally {
      setSubmitting(false);
    }
  };

  const reopen = async () => {
    const message =
      status === "vendido"
        ? "¿Reabrir la venta? El proyecto volverá a estado «Comprada» y se borrará el resultado de la venta."
        : "¿Volver a análisis? Se borrarán la fecha de compra y el precio final fijado.";
    if (!window.confirm(message)) return;
    setError(null);
    setNotice(null);
    try {
      const updated = await api<EstimateOut>(`/api/estimates/${estimate.id}/reopen`, { method: "POST" });
      onEstimateChange(updated);
      setNotice(status === "vendido" ? "Venta reabierta: el proyecto vuelve a estar comprado." : "El proyecto volvió a estado en análisis.");
    } catch (err) {
      setError(errorMessage(err, "No se pudo reabrir el proyecto."));
    }
  };

  const realized = estimate.realized;
  const purchasePrice = estimate.purchase_price_final ?? estimate.result.investment.purchase_price;

  let description: string;
  if (status === "comprado") {
    description = `Comprada el ${formatDate(estimate.purchased_at)} por ${formatCurrency(purchasePrice, currency)}. Registra las adecuaciones y, cuando la vendas, usa «Marcar como vendida».`;
  } else if (status === "vendido" && realized) {
    const annualized = realized.annualized_return_pct != null ? ` · ${realized.annualized_return_pct.toFixed(1)}% anualizado` : "";
    description = `Vendida el ${formatDate(estimate.sold_at)} por ${formatCurrency(realized.sale_price, currency)}. Utilidad realizada: ${realized.net_profit >= 0 ? "+" : "−"}${formatCurrency(Math.abs(realized.net_profit), currency)} (ROI ${realized.roi_pct.toFixed(1)}%${annualized}).`;
  } else if (status === "vendido") {
    description = `Vendida el ${formatDate(estimate.sold_at)} por ${formatCurrency(estimate.actual_sale_price ?? 0, currency)}.`;
  } else {
    description = "Aún no has comprado este inmueble. Ajusta el precio final de compra en la calculadora y, cuando lo compres, pulsa «Comprar inmueble».";
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <ol className="flex flex-wrap items-center gap-1.5" aria-label="Estado del proyecto">
              {STEPS.map((step, index) => {
                const isCurrent = index === currentIndex;
                const isDone = index < currentIndex;
                return (
                  <li key={step.key} className="flex items-center gap-1.5">
                    {index > 0 && <span className={cx("h-px w-4 sm:w-6", isDone || isCurrent ? "bg-brand-300" : "bg-stone-200")} aria-hidden />}
                    <span
                      className={cx(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-bold",
                        isCurrent
                          ? "border-brand-900 bg-brand-900 text-white"
                          : isDone
                            ? "border-brand-200 bg-brand-50 text-brand-800"
                            : "border-stone-200 bg-stone-50 text-stone-400",
                      )}
                      aria-current={isCurrent ? "step" : undefined}
                    >
                      {isDone ? <CheckCircle2 className="h-3 w-3" /> : <span className={cx("grid h-4 w-4 place-items-center rounded-full text-[10px] font-extrabold", isCurrent ? "bg-white/20" : "bg-white")}>{index + 1}</span>}
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
            <Badge tone={badge.tone} className="hidden sm:inline-flex">
              {badge.label}
            </Badge>
          </div>
          <p className="text-[12.5px] leading-relaxed text-stone-600">{description}</p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {status === "analisis" && (
            <Button type="button" size="md" onClick={openBuy}>
              <CheckCircle2 className="h-4 w-4" /> Comprar inmueble
            </Button>
          )}
          {status === "comprado" && (
            <>
              <Button type="button" size="md" onClick={openSell}>
                <TrendingUp className="h-4 w-4" /> Marcar como vendida
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => void reopen()}>
                Volver a análisis
              </Button>
            </>
          )}
          {status === "vendido" && (
            <Button type="button" size="sm" variant="outline" onClick={() => void reopen()}>
              <RotateCcw className="h-3.5 w-3.5" /> Reabrir venta
            </Button>
          )}
        </div>
      </div>

      {error && !modal && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[12.5px] font-medium text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      {modal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-brand-950/55 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lifecycle-modal-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submitting) setModal(null);
          }}
        >
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-5 shadow-float sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white", modal === "buy" ? "bg-brand-900" : "bg-emerald-700")}>
                  {modal === "buy" ? <CheckCircle2 className="h-5 w-5" /> : <TrendingUp className="h-5 w-5" />}
                </span>
                <div>
                  <h3 id="lifecycle-modal-title" className="font-display text-[19px] font-extrabold tracking-tight text-brand-950">
                    {modal === "buy" ? "Comprar inmueble" : "Marcar como vendida"}
                  </h3>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-stone-500">
                    {modal === "buy" ? "Confirma la compra para pasar el proyecto al estado «Comprada»." : "Registra el precio real y la fecha de venta para cerrar el proyecto."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setModal(null)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              {modal === "buy" ? (
                <>
                  <div className="rounded-2xl bg-brand-50 px-4 py-3">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-brand-700/70">Precio final de compra</p>
                    <p className="mt-1 font-display text-[26px] font-extrabold leading-none tracking-tight text-brand-950">{formatCurrency(estimate.result.investment.purchase_price, currency)}</p>
                    <p className="mt-1.5 text-[11.5px] leading-snug text-brand-800/70">
                      Se fijará este precio. Si quieres cambiarlo, cancela y ajústalo con la barra deslizable antes de comprar.
                    </p>
                  </div>
                  <Field label="Fecha de compra" htmlFor="lifecycle-purchase-date">
                    <Input id="lifecycle-purchase-date" type="date" value={date} max={today} onChange={(event) => setDate(event.target.value)} />
                  </Field>
                  <p className="text-[11.5px] leading-relaxed text-stone-500">
                    Después de comprar podrás seguir registrando adecuaciones, perfil público y documentos. El precio final de compra quedará bloqueado.
                  </p>
                </>
              ) : (
                <>
                  <Field label={`Precio real de venta (${currency})`} htmlFor="lifecycle-sale-price" hint={`Precio de venta estimado: ${formatCurrency(estimate.result.sale_price, currency)} (puedes vender por encima o por debajo).`}>
                    <Input
                      id="lifecycle-sale-price"
                      type="number"
                      min={1}
                      step={currency === "COP" ? 100000 : 1000}
                      inputMode="numeric"
                      value={salePrice}
                      onChange={(event) => setSalePrice(event.target.value)}
                      autoFocus
                    />
                  </Field>
                  <Field label="Fecha de venta" htmlFor="lifecycle-sale-date">
                    <Input id="lifecycle-sale-date" type="date" value={date} min={estimate.purchased_at ?? undefined} max={today} onChange={(event) => setDate(event.target.value)} />
                  </Field>
                  <p className="rounded-xl bg-stone-50 px-3 py-2 text-[11.5px] leading-relaxed text-stone-500">
                    Al confirmar se calcularán la utilidad, el ROI y el retorno anualizado realizados. Las adecuaciones quedarán congeladas como parte del histórico.
                  </p>
                </>
              )}

              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] text-rose-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => setModal(null)} disabled={submitting}>
                  Cancelar
                </Button>
                <Button type="button" loading={submitting} onClick={() => void (modal === "buy" ? confirmBuy() : confirmSell())}>
                  {modal === "buy" ? "Confirmar compra" : "Confirmar venta"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
