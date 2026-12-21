"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bath,
  BedDouble,
  Building2,
  Car,
  Home,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Ruler,
  ShieldCheck,
  Trees,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { API_URL, api, errorMessage } from "@/lib/api";
import {
  CONDITION_LABELS,
  PROPERTY_TYPE_LABELS,
  cx,
  formatArea,
  formatCurrency,
  formatNumber,
  propertyTypeLabel,
  unitShort,
} from "@/lib/format";
import type { PublicProfileView, PublicProfilePhotoView } from "@/lib/types";

function photoSrc(photo: PublicProfilePhotoView): string {
  return `${API_URL}${photo.url_path}`;
}

export default function PublicProfilePage() {
  const params = useParams();
  const rawSlug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const slug = decodeURIComponent(String(rawSlug ?? ""));
  const [profile, setProfile] = useState<PublicProfileView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePhoto, setActivePhoto] = useState(0);

  useEffect(() => {
    if (!slug) {
      setError("Perfil no disponible.");
      setLoading(false);
      return;
    }
    let ignore = false;
    setLoading(true);
    setError(null);
    api<PublicProfileView>(`/api/public/profiles/${encodeURIComponent(slug)}`, { auth: false })
      .then((data) => {
        if (ignore) return;
        setProfile(data);
        setActivePhoto(0);
      })
      .catch((err) => {
        if (!ignore) setError(errorMessage(err, "Perfil no disponible."));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [slug]);

  useEffect(() => {
    if (profile) {
      document.title = `${profile.headline} · ${formatCurrency(profile.price, profile.currency)}`;
    } else if (error) {
      document.title = "Perfil no disponible · Valora";
    }
  }, [profile, error]);

  const isLot = profile?.property_type === "lote";
  const facts = useMemo(() => {
    if (!profile) return [];
    const items: { icon: typeof Ruler; label: string; value: string }[] = [
      { icon: Ruler, label: "Área", value: formatArea(profile.area_input, profile.area_unit) },
    ];
    if (!isLot) {
      items.push(
        { icon: BedDouble, label: "Habitaciones", value: String(profile.rooms) },
        { icon: Bath, label: "Baños", value: String(profile.bathrooms) },
        { icon: Car, label: "Parqueaderos", value: String(profile.parking) },
      );
    }
    return items;
  }, [profile, isLot]);

  const whatsappHref = useMemo(() => {
    if (!profile?.contact_phone) return null;
    const digits = profile.contact_phone.replace(/\D/g, "");
    if (digits.length < 8) return null;
    const text = encodeURIComponent(`Hola, me interesa el inmueble "${profile.headline}". ¿Sigue disponible?`);
    return `https://wa.me/${digits}?text=${text}`;
  }, [profile]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f7f6f2]">
        <div className="flex items-center gap-2.5 rounded-full border border-stone-200 bg-white px-5 py-3 text-[13px] font-medium text-stone-500 shadow-card">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-200 border-t-brand-700" /> Cargando inmueble…
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#f7f6f2]">
        <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
        </header>
        <main className="mx-auto max-w-lg px-5 py-20 text-center">
          <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-card">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-stone-100 text-stone-400">
              <Home className="h-5 w-5" />
            </span>
            <h1 className="mt-4 font-display text-[24px] font-extrabold tracking-tight text-brand-950">Este perfil no está disponible</h1>
            <p className="mt-2 text-[13.5px] leading-relaxed text-stone-500">
              {error ?? "El inmueble no está publicado o el enlace cambió."} Si tienes el enlace de un asesor, pídele uno actualizado.
            </p>
            <Link href="/" className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-900 px-4 text-sm font-semibold text-white hover:bg-brand-800">
              Conocer Valora <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const photos = profile.photos;
  const currentPhoto = photos[Math.min(activePhoto, Math.max(photos.length - 1, 0))] ?? null;
  const unit = unitShort(profile.area_unit);
  const description =
    profile.description && profile.description.trim()
      ? profile.description
      : `${propertyTypeLabel(profile.property_type)} en venta en ${profile.location_label}. ${formatArea(profile.area_input, profile.area_unit)}${isLot ? "" : `, ${profile.rooms} habitaciones, ${profile.bathrooms} baños y ${profile.parking} parqueaderos`}.`;

  const characteristics: { label: string; value: string }[] = [
    { label: "Tipo de inmueble", value: propertyTypeLabel(profile.property_type) },
    { label: "Área", value: formatArea(profile.area_input, profile.area_unit) },
  ];
  if (profile.area_unit === "sqft") {
    characteristics.push({ label: "Área en m²", value: `${formatNumber(profile.area_input * 0.09290304, 1)} m²` });
  }
  if (!isLot) {
    characteristics.push(
      { label: "Habitaciones", value: String(profile.rooms) },
      { label: "Baños", value: String(profile.bathrooms) },
      { label: "Parqueaderos", value: String(profile.parking) },
      { label: "Pisos / niveles", value: String(profile.floors) },
      { label: "Patio / terraza", value: profile.patio ? "Sí" : "No" },
      { label: "Antigüedad", value: `${profile.age_years} ${profile.age_years === 1 ? "año" : "años"}` },
      { label: "Estado general", value: CONDITION_LABELS[profile.condition] ?? profile.condition },
    );
    if (profile.stratum != null) characteristics.push({ label: "Estrato", value: String(profile.stratum) });
  }
  characteristics.push({ label: "Sector", value: profile.sector_name ?? profile.city_name });
  if (isLot) characteristics.push({ label: "Uso", value: "Lote / terreno" });

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-stone-900">
      <header className="border-b border-stone-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5">
          <Logo />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11.5px] font-semibold text-stone-600">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-700" />
            {profile.organization_name ? `Publicado por ${profile.organization_name}` : "Perfil verificado"}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-7 sm:py-9">
        <div className="grid items-start gap-7 lg:grid-cols-[1.12fr_0.88fr]">
          {/* Galería */}
          <div>
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[28px] border border-stone-200 bg-gradient-to-br from-brand-100 via-brand-50 to-sand-200 shadow-card">
              <div className="absolute inset-0 grid place-items-center text-brand-700/35">
                {isLot ? <Trees className="h-16 w-16" /> : profile.property_type === "casa" || profile.property_type === "single_family" || profile.property_type === "townhouse" ? <Home className="h-16 w-16" /> : <Building2 className="h-16 w-16" />}
              </div>
              {currentPhoto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={currentPhoto.id}
                  src={photoSrc(currentPhoto)}
                  alt={`${profile.headline} · foto ${activePhoto + 1}`}
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              )}
              {!currentPhoto && (
                <span className="absolute bottom-4 left-4 rounded-full bg-white/85 px-3 py-1.5 text-[11.5px] font-semibold text-stone-600 backdrop-blur">
                  Fotografías del inmueble próximamente
                </span>
              )}
              {photos.length > 1 && (
                <span className="absolute right-4 top-4 rounded-full bg-brand-950/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                  {activePhoto + 1} / {photos.length}
                </span>
              )}
            </div>

            {photos.length > 1 && (
              <div className="scroll-slim mt-3 flex gap-2 overflow-x-auto pb-1">
                {photos.map((photo, index) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setActivePhoto(index)}
                    className={cx(
                      "relative h-20 w-28 shrink-0 overflow-hidden rounded-xl border-2 bg-brand-50 transition-all",
                      index === activePhoto ? "border-brand-800 shadow-md" : "border-transparent opacity-75 hover:opacity-100",
                    )}
                    aria-label={`Ver foto ${index + 1}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoSrc(photo)}
                      alt=""
                      className="h-full w-full object-cover"
                      onError={(event) => {
                        event.currentTarget.style.display = "none";
                      }}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Información principal */}
          <div className="space-y-4">
            <div className="rounded-[28px] border border-stone-200 bg-white p-5 shadow-card sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11.5px] font-semibold text-brand-800">
                  <MapPin className="h-3.5 w-3.5" /> {profile.location_label}
                </span>
                <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-1 text-[11.5px] font-semibold text-stone-600">
                  {propertyTypeLabel(profile.property_type)}
                </span>
              </div>

              <h1 className="mt-3 font-display text-[28px] font-extrabold leading-[1.1] tracking-tight text-brand-950 sm:text-[33px]">{profile.headline}</h1>

              <div className="mt-4 border-y border-stone-100 py-4">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-stone-400">
                  {profile.price_is_estimated ? "Precio de venta estimado" : "Precio de venta"}
                </p>
                <p className="mt-1 font-display text-[34px] font-extrabold leading-none tracking-tight text-brand-950 sm:text-[38px]">
                  {formatCurrency(profile.price, profile.currency)}
                </p>
                <p className="mt-1.5 text-[11.5px] text-stone-400">
                  {formatNumber(profile.price / Math.max(profile.area_input, 1), 0)} {profile.currency}/{unit}
                  {profile.price_is_estimated ? " · valor referencial de mercado" : ""}
                </p>
              </div>

              <div className={cx("mt-4 grid gap-2", facts.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-1")}>
                {facts.map((fact) => {
                  const Icon = fact.icon;
                  return (
                    <div key={fact.label} className="rounded-2xl bg-stone-50 px-3 py-2.5">
                      <span className="flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wide text-stone-400">
                        <Icon className="h-3.5 w-3.5" /> {fact.label}
                      </span>
                      <span className="mt-1 block font-display text-[17px] font-bold text-brand-950">{fact.value}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5">
                <h2 className="font-display text-[16px] font-bold tracking-tight text-brand-950">Sobre este inmueble</h2>
                <p className="mt-2 whitespace-pre-line text-[13.5px] leading-relaxed text-stone-600">{description}</p>
              </div>
            </div>

            {/* Contacto */}
            {(profile.contact_name || profile.contact_phone || profile.contact_email) && (
              <div className="relative overflow-hidden rounded-[28px] bg-brand-950 p-5 text-white shadow-float sm:p-6">
                <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-brand-400/20 blur-3xl" />
                <div className="relative">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-300/90">Contacto directo</p>
                  <h2 className="mt-1 font-display text-[21px] font-extrabold leading-tight tracking-tight">¿Te interesa este inmueble?</h2>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-brand-100/75">
                    {profile.contact_name ? `Habla con ${profile.contact_name}` : "Escríbenos"}
                    {profile.organization_name ? ` · ${profile.organization_name}` : ""}. Agenda una visita o pide más información.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {whatsappHref && (
                      <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-500 px-3 text-[13px] font-bold text-white transition-colors hover:bg-emerald-400">
                        <MessageCircle className="h-4 w-4" /> WhatsApp
                      </a>
                    )}
                    {profile.contact_phone && (
                      <a href={`tel:${profile.contact_phone.replace(/[^\d+]/g, "")}`} className="inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/20 bg-white/5 px-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/10">
                        <Phone className="h-4 w-4" /> Llamar
                      </a>
                    )}
                    {profile.contact_email && (
                      <a
                        href={`mailto:${profile.contact_email}?subject=${encodeURIComponent(`Interés en: ${profile.headline}`)}`}
                        className="inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/20 bg-white/5 px-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/10"
                      >
                        <Mail className="h-4 w-4" /> Escribir
                      </a>
                    )}
                  </div>
                  {profile.contact_phone && <p className="mt-3 text-[11.5px] text-brand-100/60">Teléfono / WhatsApp: {profile.contact_phone}</p>}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Características */}
        <section className="rounded-[28px] border border-stone-200 bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-50 text-brand-800">
              <Layers className="h-4 w-4" />
            </span>
            <h2 className="font-display text-[19px] font-bold tracking-tight text-brand-950">Características del inmueble</h2>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {characteristics.map((item) => (
              <div key={item.label} className="rounded-2xl bg-stone-50 px-3.5 py-3">
                <dt className="text-[10.5px] font-medium uppercase tracking-wide text-stone-400">{item.label}</dt>
                <dd className="mt-1 text-[13.5px] font-semibold text-stone-800">{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Ubicación */}
        <section className="rounded-[28px] border border-stone-200 bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-brand-900 text-white">
                <MapPin className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-[19px] font-bold tracking-tight text-brand-950">Ubicación aproximada</h2>
                <p className="mt-1 text-[13.5px] font-semibold text-stone-700">{profile.location_label}</p>
                <p className="mt-0.5 max-w-xl text-[12px] leading-relaxed text-stone-500">
                  La dirección exacta y la disponibilidad para visitas se comparten con el asesor del inmueble.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.sector_name && <span className="rounded-full bg-brand-50 px-3 py-1.5 text-[11.5px] font-semibold text-brand-800">Sector {profile.sector_name}</span>}
              <span className="rounded-full bg-stone-100 px-3 py-1.5 text-[11.5px] font-semibold text-stone-600">{profile.city_name}</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-8 border-t border-stone-200/80 bg-white/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-center sm:flex-row sm:text-left">
          <div>
            <Logo />
            <p className="mt-1.5 text-[11.5px] text-stone-400">Perfil publicado con Valora · Información referencial sujeta a verificación y disponibilidad.</p>
          </div>
          <Link href="/" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-brand-800 hover:text-brand-950">
            ¿Quieres publicar tu inmueble? <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </footer>
    </div>
  );
}
