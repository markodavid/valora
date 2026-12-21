"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, Globe, ImagePlus, Loader2, Star, Trash2, Upload } from "lucide-react";
import { Badge, Button, Field, Input, Skeleton, Spinner, Textarea, Toggle } from "@/components/ui";
import { API_URL, api, errorMessage, getToken } from "@/lib/api";
import { cx, formatCurrency, formatDate } from "@/lib/format";
import type { EstimateOut, ProfilePhoto, PublicProfile, PublicProfileUpdate } from "@/lib/types";

interface ProfileFormState {
  headline: string;
  description: string;
  priceOverride: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
}

function formFromProfile(profile: PublicProfile): ProfileFormState {
  return {
    headline: profile.headline,
    description: profile.description ?? "",
    priceOverride: profile.price_override != null ? String(Math.round(profile.price_override)) : "",
    contactName: profile.contact_name ?? "",
    contactPhone: profile.contact_phone ?? "",
    contactEmail: profile.contact_email ?? "",
  };
}

function fileSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function ProjectPublicProfile({ estimate }: { estimate: EstimateOut }) {
  const estimateId = estimate.id;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [form, setForm] = useState<ProfileFormState>({ headline: "", description: "", priceOverride: "", contactName: "", contactPhone: "", contactEmail: "" });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoBusyId, setPhotoBusyId] = useState<number | null>(null);
  const [previews, setPreviews] = useState<Record<number, string>>({});
  const [origin, setOrigin] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<Record<number, string>>({});

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setLoadError(null);
    api<PublicProfile>(`/api/estimates/${estimateId}/profile`)
      .then((data) => {
        if (ignore) return;
        setProfile(data);
        setForm(formFromProfile(data));
      })
      .catch((error) => {
        if (!ignore) setLoadError(errorMessage(error, "No se pudo cargar el perfil público."));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [estimateId]);

  // Vistas previas de las fotos para el propietario (incluye borradores): se descargan con JWT.
  useEffect(() => {
    if (!profile) return;
    const missing = profile.photos.filter((photo) => !objectUrlsRef.current[photo.id]);
    if (missing.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const photo of missing) {
        try {
          const response = await fetch(`${API_URL}/api/profile/photos/${photo.id}/content`, {
            headers: { Authorization: `Bearer ${getToken() ?? ""}` },
          });
          if (!response.ok || cancelled) continue;
          const blob = await response.blob();
          if (cancelled) continue;
          const url = URL.createObjectURL(blob);
          objectUrlsRef.current[photo.id] = url;
          setPreviews((previous) => ({ ...previous, [photo.id]: url }));
        } catch {
          /* la foto se mostrará con el marcador de posición */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profile]);

  useEffect(
    () => () => {
      Object.values(objectUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current = {};
    },
    [],
  );

  const update = (patch: Partial<ProfileFormState>) => {
    setForm((previous) => ({ ...previous, ...patch }));
    setFormError(null);
    setNotice(null);
  };

  const save = async () => {
    if (!profile) return;
    setFormError(null);
    setNotice(null);
    const headline = form.headline.trim();
    if (!headline) {
      setFormError("El titular del perfil no puede estar vacío.");
      return;
    }
    const priceText = form.priceOverride.replace(/[^\d.]/g, "");
    let priceOverride: number | null = null;
    if (form.priceOverride.trim() !== "") {
      const parsed = Number(priceText);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setFormError("El precio publicado debe ser mayor que cero (o déjalo vacío para usar el precio estimado).");
        return;
      }
      priceOverride = parsed;
    }
    const payload: PublicProfileUpdate = {
      headline,
      description: form.description.trim() || null,
      price_override: priceOverride,
      contact_name: form.contactName.trim() || null,
      contact_phone: form.contactPhone.trim() || null,
      contact_email: form.contactEmail.trim() || null,
    };
    setSaving(true);
    try {
      const updated = await api<PublicProfile>(`/api/estimates/${estimateId}/profile`, { method: "PATCH", body: payload });
      setProfile(updated);
      setForm(formFromProfile(updated));
      setNotice("Perfil guardado.");
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo guardar el perfil público."));
    } finally {
      setSaving(false);
    }
  };

  const togglePublished = async (next: boolean) => {
    if (!profile) return;
    setFormError(null);
    setNotice(null);
    setPublishing(true);
    try {
      const updated = await api<PublicProfile>(`/api/estimates/${estimateId}/profile`, { method: "PATCH", body: { is_published: next } });
      setProfile(updated);
      setNotice(next ? "Perfil publicado: ya se puede compartir el enlace." : "Perfil despublicado: el enlace deja de estar disponible.");
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo cambiar el estado de publicación."));
    } finally {
      setPublishing(false);
    }
  };

  const copyLink = async () => {
    if (!profile) return;
    const url = `${origin}${profile.public_path}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Enlace público copiado al portapapeles.");
    } catch {
      setFormError("No se pudo copiar automáticamente; selecciona y copia el enlace manualmente.");
    }
  };

  const uploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setFormError(null);
    setNotice(null);
    try {
      let latest: PublicProfile | null = null;
      for (const file of Array.from(files)) {
        const formData = new FormData();
        formData.append("file", file);
        latest = await api<PublicProfile>(`/api/estimates/${estimateId}/profile/photos`, { method: "POST", formData });
      }
      if (latest) {
        setProfile(latest);
        setNotice("Fotos actualizadas.");
      }
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo subir la foto. Usa JPG, PNG o WebP de hasta 8 MB."));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const setCover = async (photo: ProfilePhoto) => {
    setPhotoBusyId(photo.id);
    setFormError(null);
    setNotice(null);
    try {
      const updated = await api<PublicProfile>(`/api/profile/photos/${photo.id}/cover`, { method: "POST" });
      setProfile(updated);
      setNotice("Portada actualizada.");
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo cambiar la portada."));
    } finally {
      setPhotoBusyId(null);
    }
  };

  const removePhoto = async (photo: ProfilePhoto) => {
    if (!window.confirm(`¿Eliminar la foto «${photo.file_name}» del perfil público?`)) return;
    setPhotoBusyId(photo.id);
    setFormError(null);
    setNotice(null);
    try {
      const updated = await api<PublicProfile>(`/api/profile/photos/${photo.id}`, { method: "DELETE" });
      setProfile(updated);
      setPreviews((previous) => {
        const next = { ...previous };
        delete next[photo.id];
        return next;
      });
      setNotice("Foto eliminada.");
    } catch (error) {
      setFormError(errorMessage(error, "No se pudo eliminar la foto."));
    } finally {
      setPhotoBusyId(null);
    }
  };

  if (loading || !profile) {
    return (
      <div className="space-y-4">
        {loadError ? (
          <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {loadError}
          </div>
        ) : (
          <>
            <Skeleton className="h-28 w-full rounded-3xl" />
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
              <Skeleton className="h-96 w-full rounded-3xl" />
              <Skeleton className="h-96 w-full rounded-3xl" />
            </div>
          </>
        )}
      </div>
    );
  }

  const publicUrl = `${origin}${profile.public_path}`;

  return (
    <div className="space-y-4">
      {/* Estado de publicación y enlace */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-900 text-white">
              <Globe className="h-4 w-4" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Perfil público del inmueble</h2>
                <Badge tone={profile.is_published ? "emerald" : "slate"}>{profile.is_published ? "Publicado" : "Borrador"}</Badge>
              </div>
              <p className="mt-0.5 max-w-xl text-[12px] leading-snug text-stone-500">
                Ficha comercial para mostrar la casa a clientes. No expone riesgo, inversión, comparables ni documentos jurídicos.
              </p>
            </div>
          </div>
          <div className="w-full max-w-[260px]">
            <Toggle
              checked={profile.is_published}
              onChange={(value) => {
                if (!publishing) void togglePublished(value);
              }}
              label={publishing ? "Actualizando…" : profile.is_published ? "Perfil publicado" : "Publicar perfil"}
              description={profile.is_published ? "Visible con el enlace público" : "Solo visible para tu organización"}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2">
            <Globe className="h-3.5 w-3.5 shrink-0 text-stone-400" />
            <span className="truncate text-[12px] font-medium text-stone-600" title={publicUrl || profile.public_path}>
              {publicUrl || profile.public_path}
            </span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => void copyLink()}>
            <Copy className="h-3.5 w-3.5" /> Copiar enlace
          </Button>
          {profile.is_published ? (
            <a
              href={profile.public_path}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-800"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Abrir perfil público
            </a>
          ) : (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-stone-300 px-3 text-[11.5px] font-medium text-stone-400">
              Publica para compartir
            </span>
          )}
        </div>
      </section>

      {formError && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {formError}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Ficha */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Contenido de la ficha</h2>
          <p className="mt-0.5 text-[12px] text-stone-500">Así verán el inmueble quienes reciban el enlace.</p>

          <div className="mt-4 space-y-3.5">
            <Field label="Titular del anuncio" htmlFor="profile-headline">
              <Input id="profile-headline" value={form.headline} onChange={(event) => update({ headline: event.target.value })} maxLength={220} placeholder="Ej. Apartamento remodelado en Chapinero" />
            </Field>
            <Field label="Descripción" htmlFor="profile-description" hint="Cuenta lo mejor del inmueble, el sector y las adecuaciones realizadas.">
              <Textarea
                id="profile-description"
                value={form.description}
                onChange={(event) => update({ description: event.target.value })}
                maxLength={6000}
                className="min-h-[130px]"
                placeholder="Luminoso apartamento de 3 habitaciones, recién pintado y con baños remodelados…"
              />
            </Field>
            <Field
              label={`Precio de venta publicado (${profile.currency}, opcional)`}
              htmlFor="profile-price"
              hint={`Si lo dejas vacío se muestra el precio de venta estimado: ${formatCurrency(profile.suggested_price, profile.currency)}.`}
            >
              <Input
                id="profile-price"
                type="number"
                min={0}
                step={1000}
                inputMode="numeric"
                value={form.priceOverride}
                onChange={(event) => update({ priceOverride: event.target.value })}
                placeholder={String(Math.round(profile.suggested_price))}
              />
            </Field>

            <div className="border-t border-stone-100 pt-3.5">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-stone-500">Datos de contacto</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nombre del asesor" htmlFor="profile-contact-name">
                  <Input id="profile-contact-name" value={form.contactName} onChange={(event) => update({ contactName: event.target.value })} maxLength={160} placeholder="Tu nombre" />
                </Field>
                <Field label="Teléfono / WhatsApp" htmlFor="profile-contact-phone">
                  <Input id="profile-contact-phone" value={form.contactPhone} onChange={(event) => update({ contactPhone: event.target.value })} maxLength={60} placeholder="+57 300 123 4567" />
                </Field>
                <Field label="Correo de contacto" htmlFor="profile-contact-email" className="sm:col-span-2">
                  <Input id="profile-contact-email" type="email" value={form.contactEmail} onChange={(event) => update({ contactEmail: event.target.value })} placeholder="ventas@inmobiliaria.com" />
                </Field>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button type="button" loading={saving} onClick={() => void save()}>
                {saving ? "Guardando…" : "Guardar cambios"}
              </Button>
              <span className="text-[11px] text-stone-400">Última actualización: {formatDate(profile.updated_at, true)}</span>
            </div>
          </div>
        </section>

        {/* Fotos */}
        <section className="h-fit rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Fotos del inmueble</h2>
              <p className="text-[12px] text-stone-500">{profile.photos.length} {profile.photos.length === 1 ? "foto" : "fotos"} · la primera es la portada</p>
            </div>
            {uploading && <Loader2 className="h-4 w-4 animate-spin text-brand-700" />}
          </div>

          <input
            ref={fileInputRef}
            id="profile-photos-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(event) => void uploadPhotos(event.target.files)}
          />
          <label
            htmlFor="profile-photos-input"
            className={cx(
              "mt-3.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-colors",
              uploading ? "border-brand-200 bg-brand-50/40" : "border-stone-300 bg-stone-50/60 hover:border-brand-300 hover:bg-brand-50/40",
            )}
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-brand-700 shadow-sm">
              {uploading ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
            </span>
            <span className="mt-2 text-[12.5px] font-semibold text-stone-700">{uploading ? "Subiendo fotos…" : "Haz clic para subir fotos"}</span>
            <span className="mt-0.5 text-[11px] text-stone-400">JPG, PNG o WebP · máximo 8 MB por foto</span>
          </label>

          {profile.photos.length === 0 ? (
            <div className="mt-3.5 rounded-2xl bg-stone-50 px-4 py-5 text-center">
              <ImagePlus className="mx-auto h-6 w-6 text-stone-300" />
              <p className="mt-2 text-[12px] leading-relaxed text-stone-500">
                Sin fotos todavía. El perfil público mostrará un marcador de posición hasta que subas la primera.
              </p>
            </div>
          ) : (
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              {profile.photos.map((photo, index) => {
                const isCoverSlot = index === 0;
                const busy = photoBusyId === photo.id;
                return (
                  <div key={photo.id} className="group relative overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
                    <div className="relative aspect-[4/3] w-full overflow-hidden">
                      {previews[photo.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={previews[photo.id]} alt={photo.file_name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="grid h-full w-full place-items-center bg-gradient-to-br from-brand-50 to-sand-200 text-brand-300">
                          <ImagePlus className="h-6 w-6" />
                        </div>
                      )}
                      {isCoverSlot && (
                        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-brand-950/90 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                          <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> Portada
                        </span>
                      )}
                      {busy && (
                        <div className="absolute inset-0 grid place-items-center bg-white/60">
                          <Spinner className="h-5 w-5" />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                      <span className="truncate text-[10.5px] text-stone-500" title={photo.file_name}>
                        {photo.file_name} · {fileSizeLabel(photo.size)}
                      </span>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {!isCoverSlot && (
                          <button
                            type="button"
                            onClick={() => void setCover(photo)}
                            disabled={busy}
                            className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-amber-50 hover:text-amber-700 disabled:opacity-40"
                            title="Usar como portada"
                            aria-label="Usar como portada"
                          >
                            <Star className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void removePhoto(photo)}
                          disabled={busy}
                          className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                          title="Eliminar foto"
                          aria-label="Eliminar foto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-stone-400">
            Las fotos se sirven solo cuando el perfil está publicado. Mientras sea borrador, únicamente tu organización puede verlas.
          </p>
        </section>
      </div>
    </div>
  );
}
