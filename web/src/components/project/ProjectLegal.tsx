"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, FileText, Pencil, Plus, Scale, Trash2, Upload, X } from "lucide-react";
import { Badge, Button, Field, Input, Select, Skeleton, Spinner, Textarea } from "@/components/ui";
import { api, downloadWithAuth, errorMessage } from "@/lib/api";
import { cx, formatDate } from "@/lib/format";
import type { EstimateOut, LegalDocument } from "@/lib/types";

const DOC_TYPE_OPTIONS = [
  "Certificado de tradición y libertad",
  "Escritura pública",
  "Contrato de compraventa",
  "Promesa de compraventa",
  "Contrato de arrendamiento",
  "Poder",
  "Licencia de construcción",
  "Impuesto predial / recibo",
  "Acta de entrega",
  "Otro",
];

const STATUS_OPTIONS: { value: string; label: string; tone: "slate" | "sky" | "emerald" | "violet" }[] = [
  { value: "pendiente", label: "Pendiente", tone: "slate" },
  { value: "recibido", label: "Recibido", tone: "sky" },
  { value: "firmado", label: "Firmado", tone: "emerald" },
  { value: "radicado", label: "Radicado", tone: "violet" },
];

const SUGGESTED_DOCS = ["Certificado de tradición y libertad", "Escritura pública", "Contrato de compraventa", "Impuesto predial / recibo"];

function statusMeta(value: string): { label: string; tone: "slate" | "sky" | "emerald" | "violet" } {
  return STATUS_OPTIONS.find((option) => option.value === value) ?? { label: value, tone: "slate" };
}

function fileSizeLabel(bytes: number | null): string {
  if (bytes == null) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface LegalFormState {
  title: string;
  docType: string;
  status: string;
  issuedAt: string;
  notes: string;
  externalUrl: string;
}

function emptyForm(): LegalFormState {
  return { title: "", docType: "Certificado de tradición y libertad", status: "pendiente", issuedAt: "", notes: "", externalUrl: "" };
}

export function ProjectLegal({ estimate }: { estimate: EstimateOut }) {
  const estimateId = estimate.id;
  const [docs, setDocs] = useState<LegalDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<LegalFormState>(emptyForm);
  const [file, setFile] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setDocs(await api<LegalDocument[]>(`/api/estimates/${estimateId}/legal-documents`));
    } catch (error) {
      setLoadError(errorMessage(error, "No se pudieron cargar los documentos jurídicos."));
    } finally {
      setLoading(false);
    }
  }, [estimateId]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  const update = (patch: Partial<LegalFormState>) => {
    setForm((previous) => ({ ...previous, ...patch }));
    setFormError(null);
    setNotice(null);
  };

  const resetForm = () => {
    setForm(emptyForm());
    setFile(null);
    setEditingId(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const startEdit = (doc: LegalDocument) => {
    setEditingId(doc.id);
    setForm({
      title: doc.title,
      docType: DOC_TYPE_OPTIONS.includes(doc.doc_type) ? doc.doc_type : "Otro",
      status: STATUS_OPTIONS.some((option) => option.value === doc.status) ? doc.status : "pendiente",
      issuedAt: doc.issued_at ?? "",
      notes: doc.notes ?? "",
      externalUrl: doc.external_url ?? "",
    });
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setFormError(null);
    setNotice(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const submit = async () => {
    setFormError(null);
    setNotice(null);
    const title = form.title.trim();
    if (!title) {
      setFormError("Escribe un título para el documento.");
      return;
    }
    const formData = new FormData();
    formData.append("title", title);
    formData.append("doc_type", form.docType);
    formData.append("status", form.status);
    formData.append("issued_at", form.issuedAt || "");
    formData.append("notes", form.notes.trim());
    formData.append("external_url", form.externalUrl.trim());
    if (file) formData.append("file", file);

    setSaving(true);
    try {
      if (editingId === null) {
        const created = await api<LegalDocument>(`/api/estimates/${estimateId}/legal-documents`, { method: "POST", formData });
        setDocs((previous) => [created, ...previous]);
        setNotice("Documento registrado en la sección jurídica.");
      } else {
        const updated = await api<LegalDocument>(`/api/legal-documents/${editingId}`, { method: "PATCH", formData });
        setDocs((previous) => previous.map((doc) => (doc.id === updated.id ? updated : doc)));
        setNotice("Documento actualizado.");
      }
      resetForm();
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo guardar el documento."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (doc: LegalDocument) => {
    if (!window.confirm(`¿Eliminar «${doc.title}»?${doc.has_file ? " También se borrará el archivo adjunto." : ""}`)) return;
    setDeletingId(doc.id);
    setFormError(null);
    setNotice(null);
    try {
      await api<void>(`/api/legal-documents/${doc.id}`, { method: "DELETE" });
      setDocs((previous) => previous.filter((item) => item.id !== doc.id));
      if (editingId === doc.id) resetForm();
      setNotice("Documento eliminado.");
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo eliminar el documento."));
    } finally {
      setDeletingId(null);
    }
  };

  const download = async (doc: LegalDocument) => {
    setDownloadingId(doc.id);
    setFormError(null);
    try {
      await downloadWithAuth(`/api/legal-documents/${doc.id}/download`, doc.file_name || "documento");
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo descargar el archivo."));
    } finally {
      setDownloadingId(null);
    }
  };

  const counts = useMemo(() => {
    const result: Record<string, number> = { pendiente: 0, recibido: 0, firmado: 0, radicado: 0 };
    for (const doc of docs) result[doc.status] = (result[doc.status] ?? 0) + 1;
    return result;
  }, [docs]);

  const editingDoc = editingId !== null ? docs.find((doc) => doc.id === editingId) ?? null : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[380px_minmax(0,1fr)]">
      {/* Formulario */}
      <section ref={formRef} className="h-fit scroll-mt-24 rounded-3xl border border-stone-200 bg-white p-5 shadow-card lg:sticky lg:top-24">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700">
              <Scale className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">{editingId === null ? "Registrar documento o contrato" : "Editar documento o contrato"}</h2>
              <p className="text-[12px] leading-snug text-stone-500">Archivo y trazabilidad para la administración jurídica de la casa.</p>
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
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-stone-400">Documentos sugeridos</p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_DOCS.map((docType) => (
                <button
                  key={docType}
                  type="button"
                  onClick={() => update({ docType, title: docType, status: "pendiente" })}
                  className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-900"
                >
                  + {docType}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 space-y-3.5">
          <Field label="Título del documento" htmlFor="legal-title">
            <Input id="legal-title" value={form.title} onChange={(event) => update({ title: event.target.value })} placeholder="Ej. Escritura pública 245" maxLength={220} />
          </Field>

          <Field label="Tipo de documento o contrato" htmlFor="legal-type">
            <Select id="legal-type" value={form.docType} onChange={(event) => update({ docType: event.target.value })}>
              {DOC_TYPE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Estado" htmlFor="legal-status">
              <Select id="legal-status" value={form.status} onChange={(event) => update({ status: event.target.value })}>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Fecha del documento" htmlFor="legal-date">
              <Input id="legal-date" type="date" value={form.issuedAt} onChange={(event) => update({ issuedAt: event.target.value })} />
            </Field>
          </div>

          <Field label="Archivo adjunto (opcional)" htmlFor="legal-file" hint="PDF, Word, imagen, Excel o TXT · máximo 15 MB.">
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/60 px-3 py-2.5">
              <input
                ref={fileInputRef}
                id="legal-file"
                type="file"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.xlsx,.xls,.txt"
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setFormError(null);
                }}
                className="block w-full text-[12px] text-stone-500 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-2.5 file:py-1.5 file:text-[11.5px] file:font-semibold file:text-brand-800 file:shadow-sm hover:file:bg-brand-50"
              />
              {file && (
                <p className="mt-1.5 flex items-center gap-1.5 text-[11.5px] font-medium text-brand-800">
                  <FileText className="h-3.5 w-3.5" /> {file.name} · {fileSizeLabel(file.size)}
                </p>
              )}
              {editingDoc?.has_file && !file && (
                <p className="mt-1.5 text-[11px] text-stone-500">
                  Archivo actual: <span className="font-medium text-stone-700">{editingDoc.file_name}</span>. Si no eliges otro, se conserva.
                </p>
              )}
            </div>
          </Field>

          <Field label="Enlace externo (opcional)" htmlFor="legal-url" hint="Para documentos en la nube o portales de la entidad.">
            <Input id="legal-url" type="url" value={form.externalUrl} onChange={(event) => update({ externalUrl: event.target.value })} placeholder="https://…" />
          </Field>

          <Field label="Notas (opcional)" htmlFor="legal-notes">
            <Textarea id="legal-notes" value={form.notes} onChange={(event) => update({ notes: event.target.value })} placeholder="Notaría, número de radicado, observaciones…" maxLength={2000} className="min-h-[76px]" />
          </Field>

          {formError && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12px] text-rose-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {formError}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" size="md" loading={saving} onClick={() => void submit()} className="flex-1">
              {!saving && (editingId === null ? <Plus className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />)}
              {editingId === null ? "Registrar documento" : "Guardar cambios"}
            </Button>
            {editingId !== null && (
              <Button type="button" size="md" variant="outline" onClick={resetForm}>
                Cancelar
              </Button>
            )}
          </div>
          <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-stone-400">
            <Upload className="mt-0.5 h-3 w-3 shrink-0" />
            Los documentos son privados de tu organización. Solo se descargan con autenticación; nunca se incluyen en el perfil público.
          </p>
        </div>
      </section>

      {/* Lista */}
      <div className="space-y-4">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Documentos y contratos</h2>
              <p className="text-[12px] text-stone-500">Expediente jurídico y administrativo de la casa.</p>
            </div>
            {loading && <Spinner className="h-4 w-4" />}
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STATUS_OPTIONS.map((option) => (
              <div key={option.value} className="rounded-xl bg-stone-50 px-3 py-2">
                <span className="block text-[10px] font-medium uppercase tracking-wide text-stone-400">{option.label}</span>
                <span className="mt-0.5 block font-display text-[18px] font-extrabold text-brand-950">{counts[option.value] ?? 0}</span>
              </div>
            ))}
          </div>

          {notice && (
            <p className="mt-3 flex items-center gap-1.5 text-[12px] font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> {notice}
            </p>
          )}
        </section>

        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          {loadError && (
            <div role="alert" className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] text-rose-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {loadError}
            </div>
          )}

          {loading && docs.length === 0 ? (
            <div className="space-y-2.5">
              <Skeleton className="h-20 w-full rounded-2xl" />
              <Skeleton className="h-20 w-full rounded-2xl" />
            </div>
          ) : docs.length === 0 && !loadError ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/60 px-5 py-9 text-center">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-white text-stone-400 shadow-sm">
                <Scale className="h-5 w-5" />
              </span>
              <p className="mt-3 text-[14px] font-bold text-brand-950">Aún no hay documentos registrados</p>
              <p className="mx-auto mt-1 max-w-[380px] text-[12.5px] leading-relaxed text-stone-500">
                Agrega el certificado de tradición, la escritura, el contrato de compraventa o cualquier soporte administrativo. Puedes adjuntar el archivo o guardar un enlace.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {docs.map((doc) => {
                const status = statusMeta(doc.status);
                return (
                  <li key={doc.id} className="rounded-2xl border border-stone-200 p-3.5 transition-colors hover:border-stone-300">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700">
                          <FileText className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={status.tone}>{status.label}</Badge>
                            <Badge tone="slate">{doc.doc_type}</Badge>
                          </div>
                          <p className="mt-1.5 text-[13.5px] font-semibold text-stone-800">{doc.title}</p>
                          <p className="mt-0.5 text-[11.5px] text-stone-400">
                            {doc.issued_at ? formatDate(doc.issued_at) : "Sin fecha"}
                            {doc.file_name ? ` · ${doc.file_name} (${fileSizeLabel(doc.file_size)})` : ""}
                            {!doc.has_file && doc.external_url ? " · Enlace externo" : ""}
                          </p>
                          {doc.notes && <p className="mt-1.5 text-[12px] leading-relaxed text-stone-500">{doc.notes}</p>}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                        {doc.has_file && (
                          <Button type="button" size="sm" variant="secondary" loading={downloadingId === doc.id} onClick={() => void download(doc)}>
                            {downloadingId !== doc.id && <Download className="h-3.5 w-3.5" />} Descargar
                          </Button>
                        )}
                        {doc.external_url && (
                          <a
                            href={doc.external_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-semibold text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Abrir enlace
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => startEdit(doc)}
                          className={cx("grid h-8 w-8 place-items-center rounded-lg text-stone-400 transition-colors hover:bg-brand-50 hover:text-brand-800")}
                          title="Editar documento"
                          aria-label={`Editar ${doc.title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(doc)}
                          disabled={deletingId === doc.id}
                          className="grid h-8 w-8 place-items-center rounded-lg text-stone-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                          title="Eliminar documento"
                          aria-label={`Eliminar ${doc.title}`}
                        >
                          {deletingId === doc.id ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
