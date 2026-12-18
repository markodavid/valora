import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Check,
  Database,
  FileSpreadsheet,
  GitCompareArrows,
  History,
  Layers,
  MapPin,
  PlayCircle,
  Scale,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Users,
  Waves,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { buttonClasses } from "@/components/ui";

const STEPS = [
  {
    number: "01",
    icon: MapPin,
    title: "Ubica el inmueble",
    text: "Elige sector o haz clic en el mapa. Buscamos publicaciones activas en un radio configurable (500 m a 5 km) y lo ampliamos si faltan comparables.",
  },
  {
    number: "02",
    icon: SlidersHorizontal,
    title: "Describe la propiedad",
    text: "Apartamento, casa o lote. Área, habitaciones, baños, parqueaderos, antigüedad, estado, pintura, baños, pisos, patio, estrato… o solo el área si es un lote.",
  },
  {
    number: "03",
    icon: TrendingUp,
    title: "Compra, venta y veredicto",
    text: "Valor de mercado, descuento por riesgo geológico y seguridad, precio de compra recomendado, precio de venta proyectado y veredicto: comprar, con cautela o no comprar.",
  },
];

const ADJUSTMENTS = [
  { label: "Estado general excelente", value: "+8,0%", width: 80, positive: true },
  { label: "Baños remodelados", value: "+5,0%", width: 50, positive: true },
  { label: "Pintura recién pintada", value: "+3,5%", width: 35, positive: true },
  { label: "Patio o terraza", value: "+3,5%", width: 35, positive: true },
  { label: "Parqueadero adicional", value: "+3,5%", width: 35, positive: true },
  { label: "Antigüedad frente a comparables", value: "−4,5%", width: 45, positive: false },
  { label: "Riesgo geológico bajo", value: "−2,0%", width: 20, positive: false },
  { label: "Seguridad del sector alta", value: "0,0%", width: 0, positive: true },
];

const RISK_PILLARS = [
  {
    icon: Waves,
    title: "Capa de riesgo geológico",
    text: "Polígonos de influencia de fallas, sismicidad o inundación. Si el punto cae en zona alta se descuenta 12% del valor de mercado; 6% en zona media y 2% como descuento preventivo bajo.",
    tone: "bg-rose-50 text-rose-700",
  },
  {
    icon: ShieldCheck,
    title: "Capa de seguridad del sector",
    text: "Índice de seguridad por sector (0–100). Seguridad alta: sin descuento; media: 4%; baja: 9%. La capa se activa por separado en el mapa.",
    tone: "bg-amber-50 text-amber-700",
  },
  {
    icon: TrendingUp,
    title: "¿Buen negocio o no?",
    text: "Proyectamos el precio de venta con la plusvalía del sector, restamos costos de compra y venta y comparamos el retorno anualizado con el retorno exigido según el riesgo. Horizonte de 1, 3 o 5 años.",
    tone: "bg-emerald-50 text-emerald-700",
  },
];

const FEATURES = [
  {
    icon: Building2,
    title: "Multi-inmobiliaria de verdad",
    text: "Cada organización tiene usuarios, roles e historial propios. Los comparables importados por CSV son privados de tu inmobiliaria.",
  },
  {
    icon: GitCompareArrows,
    title: "Comparables ponderados",
    text: "El motor da más peso a las publicaciones más cercanas, parecidas en área y recientes, y descarta valores atípicos.",
  },
  {
    icon: Scale,
    title: "Cuatro ciudades, dos monedas",
    text: "Bogotá, Cali y Funza en pesos y m²; Indianápolis en dólares y ft². Apartamentos, casas, apartaestudios y lotes.",
  },
  {
    icon: Database,
    title: "Conectores enchufables",
    text: "Fincaraiz activo en Bogotá, Cali y Funza (incluye lotes); Estately activo en Indianápolis. Metrocuadrado, Habi y portales de EE. UU. tienen su adaptador reservado.",
  },
  {
    icon: FileSpreadsheet,
    title: "Tus propios datos",
    text: "Importa comparables por CSV con plantilla incluida. Ideal para cierres, avalúos internos o zonas sin cobertura de portales.",
  },
  {
    icon: History,
    title: "Historial y trazabilidad",
    text: "Cada estimación guarda los datos de entrada, el resultado, el veredicto y los comparables usados. Vuelve a abrirla cuando quieras.",
  },
];

const ATTRIBUTE_CHIPS = [
  "Estado general",
  "Pintura",
  "Estado de baños",
  "Antigüedad",
  "Pisos / niveles",
  "Parqueaderos",
  "Habitaciones",
  "Baños",
  "Patio / terraza",
  "Estrato",
  "Área",
  "Tipo: apto, casa o lote",
  "Riesgo geológico",
  "Seguridad del sector",
];

function HeroPreview() {
  return (
    <div className="relative h-[460px] overflow-hidden rounded-[28px] border border-white/60 bg-white shadow-float sm:h-[500px]">
      <div className="absolute inset-0 bg-gradient-to-br from-[#e8efe9] via-[#eef0e9] to-[#e7e2d7]">
        <svg viewBox="0 0 640 480" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <rect width="640" height="480" fill="#edf0ea" />
          <path d="M0 110 C160 70 300 150 430 110 S600 60 640 90 L640 0 L0 0 Z" fill="#dfe9df" />
          <path d="M0 380 C140 340 250 420 420 380 S590 350 640 370 L640 480 L0 480 Z" fill="#e3ead9" />
          <circle cx="535" cy="150" r="78" fill="#dcebd9" />
          <circle cx="96" cy="330" r="62" fill="#dcebd9" />
          <path d="M-20 250 C120 210 230 290 350 250 S560 200 680 240" fill="none" stroke="#cfd9d5" strokeWidth="18" />
          <path d="M-30 175 C150 250 260 120 420 190 S590 250 680 140" fill="none" stroke="#dc2626" strokeOpacity="0.28" strokeWidth="46" strokeLinecap="round" />
          <path d="M-30 175 C150 250 260 120 420 190 S590 250 680 140" fill="none" stroke="#dc2626" strokeOpacity="0.55" strokeWidth="2.5" strokeDasharray="7 7" />
          <g stroke="#ffffff" strokeWidth="10" strokeLinecap="round" opacity="0.95">
            <path d="M40 0 L110 480" />
            <path d="M210 0 L260 480" />
            <path d="M400 0 L370 480" />
            <path d="M560 0 L530 480" />
            <path d="M0 90 L640 60" />
            <path d="M0 300 L640 270" />
            <path d="M0 395 L640 420" />
          </g>
          <circle cx="330" cy="262" r="150" fill="rgba(15,118,110,0.06)" stroke="#0f766e" strokeWidth="1.6" strokeDasharray="6 6" />
        </svg>
      </div>

      <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/90 px-3 py-1.5 text-[11.5px] font-semibold text-stone-700 shadow-sm backdrop-blur">
          <MapPin className="h-3.5 w-3.5 text-brand-700" /> Chapinero, Bogotá
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200/70 bg-white/90 px-3 py-1.5 text-[11.5px] font-semibold text-rose-700 shadow-sm backdrop-blur">
          <Layers className="h-3.5 w-3.5" /> Riesgo geológico activo
        </span>
      </div>

      <div className="absolute left-[8%] top-[30%] rounded-full border-[1.5px] border-white bg-white px-2.5 py-1 text-[11px] font-bold text-stone-800 shadow-[0_2px_10px_rgba(15,23,42,0.18)]">$420 M</div>
      <div className="absolute left-[63%] top-[20%] rounded-full border-[1.5px] border-white bg-white px-2.5 py-1 text-[11px] font-bold text-stone-800 shadow-[0_2px_10px_rgba(15,23,42,0.18)]">$615 M</div>
      <div className="absolute left-[73%] top-[44%] rounded-full border-[1.5px] border-white bg-teal-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-[0_2px_10px_rgba(15,23,42,0.22)]">$538 M</div>
      <div className="absolute left-[20%] top-[56%] rounded-full border-[1.5px] border-white bg-teal-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-[0_2px_10px_rgba(15,23,42,0.22)]">$590 M</div>
      <div className="absolute left-[44%] top-[40%] flex flex-col items-center">
        <span className="mb-1 rounded-full border-[1.5px] border-white bg-brand-950 px-2 py-0.5 text-[10px] font-bold text-white shadow-md">A valorar · $589 M</span>
        <span className="h-5 w-5 rotate-[-45deg] rounded-full rounded-br-none border-2 border-white bg-brand-950 shadow-md" />
      </div>

      <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-white/80 bg-white/95 p-4 shadow-float backdrop-blur sm:left-4 sm:right-auto sm:w-[318px]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-400">Precio de compra recomendado</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Buen negocio
          </span>
        </div>
        <p className="mt-1.5 font-display text-[28px] font-extrabold leading-none tracking-tight text-brand-950">$589.000.000</p>
        <p className="mt-1.5 text-[11.5px] leading-snug text-stone-500">
          Mercado $642 M · Riesgo −8,2% · Venta en 3 años <span className="font-semibold text-stone-700">$742 M</span>
        </p>
        <div className="relative mt-3 h-1.5 rounded-full bg-stone-100">
          <div className="absolute inset-y-0 left-0 w-[58%] rounded-full bg-gradient-to-r from-brand-300 to-amber-400" />
          <span className="absolute left-[58%] top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-900 shadow" />
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-2.5 text-[11px] text-stone-500">
          <span className="inline-flex items-center gap-1"><Layers className="h-3 w-3" /> 8 comparables</span>
          <span className="inline-flex items-center gap-1 font-semibold text-brand-800">Retorno 6,4% anual <ArrowRight className="h-3 w-3" /></span>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#f7f6f2]">
      <header className="sticky top-0 z-40 border-b border-stone-200/70 bg-[#f7f6f2]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <nav className="hidden items-center gap-7 text-[13.5px] font-medium text-stone-600 md:flex">
            <a href="#como-funciona" className="transition-colors hover:text-brand-900">Cómo funciona</a>
            <a href="#riesgo" className="transition-colors hover:text-brand-900">Riesgo y negocio</a>
            <a href="#fuentes" className="transition-colors hover:text-brand-900">Fuentes y cobertura</a>
          </nav>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <span className="hidden sm:block">
              <Link href="/login" className={buttonClasses("ghost", "md")}>
                Iniciar sesión
              </Link>
            </span>
            <Link href="/register" className={buttonClasses("primary", "md")}>
              Crear cuenta
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-40 top-0 h-[420px] w-[420px] rounded-full bg-brand-200/40 blur-3xl" />
        <div className="pointer-events-none absolute -right-32 top-40 h-[380px] w-[380px] rounded-full bg-amber-200/40 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 lg:grid-cols-[1.02fr_0.98fr] lg:pb-24 lg:pt-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200/70 bg-white/70 px-3 py-1.5 text-[11.5px] font-semibold text-brand-800 shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Comparables + riesgo + negocio · 4 ciudades
            </span>
            <h1 className="mt-5 font-display text-[40px] font-extrabold leading-[1.04] tracking-tight text-brand-950 sm:text-[52px] xl:text-[56px]">
              Precios de propiedad con{" "}
              <span className="relative whitespace-nowrap text-brand-700">
                evidencia
                <svg className="absolute -bottom-1.5 left-0 h-2.5 w-full text-amber-400" viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden>
                  <path d="M2 7 C50 2 120 9 198 3" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                </svg>
              </span>
              , no con corazonadas.
            </h1>
            <p className="mt-6 max-w-xl text-[16px] leading-relaxed text-stone-600">
              Valora calcula el valor de un inmueble con publicaciones cercanas, ajusta por estado, pintura, antigüedad, baños, parqueaderos y más, descuenta el{" "}
              <span className="font-semibold text-stone-800">riesgo geológico y de seguridad</span>, proyecta su precio de venta y te dice si es{" "}
              <span className="font-semibold text-stone-800">buen negocio</span>.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/register" className={buttonClasses("amber", "lg", "px-7")}>
                Crear cuenta gratis <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login?demo=1" className={buttonClasses("outline", "lg", "px-6")}>
                <PlayCircle className="h-4 w-4" /> Ver demo con datos
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-stone-500">
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600" /> Apartamentos, casas y lotes</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600" /> Bogotá, Cali, Funza e Indianápolis</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600" /> Multi-inmobiliaria</span>
            </div>
          </div>
          <div className="relative">
            <div className="absolute -inset-4 -z-0 rounded-[36px] bg-gradient-to-br from-brand-100/60 to-transparent blur-xl" />
            <div className="relative">
              <HeroPreview />
            </div>
          </div>
        </div>
      </section>

      {/* Cifras */}
      <section className="border-y border-stone-200/80 bg-white/60">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-5 py-8 sm:grid-cols-4">
          {[
            ["4", "ciudades: Bogotá, Cali, Funza e Indianápolis"],
            ["12+", "atributos ajustables + riesgo geológico y seguridad"],
            ["2", "conectores de scraping activos en vivo"],
            ["1.070", "publicaciones demo con apartamentos, casas y lotes"],
          ].map(([value, label]) => (
            <div key={label}>
              <p className="font-display text-[30px] font-extrabold leading-none tracking-tight text-brand-950">{value}</p>
              <p className="mt-2 text-[12.5px] leading-snug text-stone-500">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Cómo funciona */}
      <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <div className="max-w-2xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-700">Cómo funciona</p>
          <h2 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight text-brand-950 sm:text-[38px]">
            Del mapa a la decisión de compra, en tres pasos.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-stone-600">
            Un enfoque de comparación de mercado (CMA) automatizado, con capas de riesgo y análisis de inversión, pensado para el día a día de una inmobiliaria.
          </p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.number} className="relative rounded-3xl border border-stone-200 bg-white p-6 shadow-card">
                <div className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-900 text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-display text-[13px] font-extrabold tracking-[0.18em] text-stone-300">{step.number}</span>
                </div>
                <h3 className="mt-5 font-display text-[19px] font-bold tracking-tight text-brand-950">{step.title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-stone-600">{step.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Ajustes y desglose */}
      <section id="ajustes" className="scroll-mt-20 bg-brand-950 py-20 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[1fr_0.95fr]">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-amber-400">Motor explicable</p>
            <h2 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight sm:text-[38px]">
              Ajusta lo que de verdad mueve el precio.
            </h2>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-brand-100/75">
              Cada comparable se ajusta a las características del inmueble y se pondera por cercanía, similitud de área y vigencia. Para lotes solo se ajusta el área. Después se aplican los descuentos por riesgo geológico y seguridad para llegar al precio de compra recomendado.
            </p>
            <div className="mt-7 flex flex-wrap gap-2">
              {ATTRIBUTE_CHIPS.map((chip) => (
                <span key={chip} className="rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5 text-[12px] font-medium text-brand-50/90">
                  {chip}
                </span>
              ))}
            </div>
            <p className="mt-7 flex items-start gap-2 text-[12px] leading-relaxed text-brand-100/55">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              Las estimaciones son referenciales y no reemplazan un avalúo certificado. El veredicto de compra es un análisis de reventa: no incluye arriendo ni impuestos detallados.
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-float backdrop-blur sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-100/60">Ejemplo de desglose</p>
                <p className="mt-0.5 font-display text-[18px] font-bold">Apartamento · 92 m² · Chapinero</p>
              </div>
              <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200">Ajustes relativos</span>
            </div>
            <ul className="mt-5 space-y-3">
              {ADJUSTMENTS.map((item) => (
                <li key={item.label} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5">
                  <span className="text-[13px] font-medium text-brand-50/90">{item.label}</span>
                  <span className={`text-[12.5px] font-bold tabular-nums ${item.positive ? "text-emerald-300" : "text-rose-300"}`}>{item.value}</span>
                  <div className="col-span-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className={`h-full rounded-full ${item.positive ? "bg-emerald-400/80" : "bg-rose-400/80"}`} style={{ width: `${item.width}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-[12px]">
              <div className="flex items-center justify-between text-brand-100/65">
                <span>Valor de mercado por comparables</span>
                <span className="font-semibold text-white">$642.000.000</span>
              </div>
              <div className="flex items-center justify-between text-brand-100/65">
                <span>Precio de compra recomendado</span>
                <span className="font-display text-[18px] font-extrabold text-amber-300">$589.200.000</span>
              </div>
              <div className="flex items-center justify-between text-brand-100/65">
                <span>Venta estimada en 3 años</span>
                <span className="font-semibold text-white">$742.000.000</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Riesgo y negocio */}
      <section id="riesgo" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <div className="max-w-2xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-700">Riesgo y decisión</p>
          <h2 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight text-brand-950 sm:text-[38px]">
            Dos capas de riesgo en el mapa y un veredicto claro.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-stone-600">
            El riesgo no es un adorno: tiene un porcentaje directo sobre el valor de compra y cambia el retorno que se le exige a la inversión.
          </p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {RISK_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.title} className="rounded-3xl border border-stone-200 bg-white p-6 shadow-card">
                <span className={`grid h-11 w-11 place-items-center rounded-2xl ${pillar.tone}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display text-[19px] font-bold tracking-tight text-brand-950">{pillar.title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-stone-600">{pillar.text}</p>
              </div>
            );
          })}
        </div>
        <div className="mt-5 grid gap-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-card sm:grid-cols-3">
          <div className="rounded-2xl bg-stone-50 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">Descuento sobre el valor de compra</p>
            <p className="mt-1 text-[13px] leading-relaxed text-stone-600">
              <span className="font-bold text-rose-700">Geológico:</span> alto 12% · medio 6% · bajo 2%.<br />
              <span className="font-bold text-amber-700">Seguridad:</span> baja 9% · media 4% · alta 0%.
            </p>
          </div>
          <div className="rounded-2xl bg-stone-50 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">Retorno anual exigido</p>
            <p className="mt-1 text-[13px] leading-relaxed text-stone-600">
              Base 5,0% + prima por riesgo geológico (hasta +3,0%) + prima por seguridad (hasta +2,0%). El veredicto compara el retorno esperado contra ese umbral.
            </p>
          </div>
          <div className="rounded-2xl bg-stone-50 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">Veredicto</p>
            <p className="mt-1 text-[13px] leading-relaxed text-stone-600">
              <span className="font-bold text-emerald-700">Buen negocio:</span> retorno ≥ exigido.{" "}
              <span className="font-bold text-amber-700">Ajustado:</span> hasta 2 pp por debajo.{" "}
              <span className="font-bold text-rose-700">No recomendado:</span> más de 2 pp por debajo.
            </p>
          </div>
        </div>
        <p className="mt-5 flex items-start gap-2 rounded-2xl border border-amber-200/70 bg-amber-50/60 px-4 py-3 text-[12px] leading-relaxed text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong className="font-semibold">Datos de riesgo:</strong> las trazas de fallas, el corredor de inundación y los índices de seguridad por sector son datos demo ilustrativos construidos para mostrar el flujo. Antes de un uso real deben reemplazarse por fuentes oficiales (Servicio Geológico Colombiano, FEMA/USGS, Policía Nacional, DANE y autoridades locales).
          </span>
        </p>
      </section>

      {/* Fuentes */}
      <section id="fuentes" className="scroll-mt-20 border-y border-stone-200/80 bg-white/60 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-700">Fuentes y cobertura</p>
            <h2 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight text-brand-950 sm:text-[38px]">
              Cuatro ciudades, datos conectados.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-stone-600">
              Extracción en vivo donde la fuente lo permite, importación CSV para tus propios comparables y una semilla demo para trabajar sin red.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-400">Colombia</p>
                  <h3 className="mt-1 font-display text-[24px] font-extrabold tracking-tight text-brand-950">Bogotá</h3>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">COP</span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">m²</span>
                </div>
              </div>
              <ul className="mt-5 space-y-2.5 text-[13px]">
                <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 font-semibold text-stone-800"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Fincaraiz</span>
                  <span className="text-[11.5px] text-stone-500">En vivo: aptos, casas, aptoestudios y lotes</span>
                </li>
                <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 font-semibold text-stone-800"><FileSpreadsheet className="h-4 w-4 text-stone-400" /> CSV + demo</span>
                  <span className="text-[11.5px] text-stone-500">324 publicaciones demo</span>
                </li>
              </ul>
              <p className="mt-4 text-[12.5px] leading-relaxed text-stone-500">
                12 sectores: Chapinero, Usaquén, Suba, Engativá, Kennedy, Teusaquillo, Fontibón, Ciudad Bolívar, Bosa, La Candelaria, Barrios Unidos y Antonio Nariño. Fallas demo: Usme, Soacha y Torca.
              </p>
            </div>

            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-400">Colombia · Valle del Cauca</p>
                  <h3 className="mt-1 font-display text-[24px] font-extrabold tracking-tight text-brand-950">Cali</h3>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">COP</span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">m²</span>
                </div>
              </div>
              <ul className="mt-5 space-y-2.5 text-[13px]">
                <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 font-semibold text-stone-800"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Fincaraiz</span>
                  <span className="text-[11.5px] text-stone-500">En vivo: aptos, casas, aptoestudios y lotes</span>
                </li>
                <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 font-semibold text-stone-800"><FileSpreadsheet className="h-4 w-4 text-stone-400" /> CSV + demo</span>
                  <span className="text-[11.5px] text-stone-500">270 publicaciones demo</span>
                </li>
              </ul>
              <p className="mt-4 text-[12.5px] leading-relaxed text-stone-500">
                10 sectores: Granada, El Peñón, San Antonio, Versalles, Santa Mónica, Ciudad Jardín, El Ingenio, Juanambú, Aguablanca y Siloé. Fallas demo: Cali y Aguablanca (riesgo alto cerca de Siloé y Aguablanca).
              </p>
            </div>

            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-400">Colombia · Sabana de Bogotá</p>
                  <h3 className="mt-1 font-display text-[24px] font-extrabold tracking-tight text-brand-950">Funza</h3>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">COP</span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">m²</span>
                </div>
              </div>
              <ul className="mt-5 space-y-2.5 text-[13px]">
                <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 font-semibold text-stone-800"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Fincaraiz</span>
                  <span className="text-[11.5px] text-stone-500">En vivo: aptos, casas y lotes</span>
                </li>
                <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 font-semibold text-stone-800"><FileSpreadsheet className="h-4 w-4 text-stone-400" /> CSV + demo</span>
                  <span className="text-[11.5px] text-stone-500">216 publicaciones demo</span>
                </li>
              </ul>
              <p className="mt-4 text-[12.5px] leading-relaxed text-stone-500">
                8 sectores: Centro, La Perla, El Hato, Sabana Norte, San Andrés, El Cacique, Villa Nueva y La Fría. Falla demo: Subachoque. Municipio con alta plusvalía esperada en la semilla.
              </p>
            </div>

            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-400">Estados Unidos</p>
                  <h3 className="mt-1 font-display text-[24px] font-extrabold tracking-tight text-brand-950">Indianápolis</h3>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">USD</span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">ft²</span>
                </div>
              </div>
              <ul className="mt-5 space-y-2.5 text-[13px]">
                <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 font-semibold text-stone-800"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Estately</span>
                  <span className="text-[11.5px] text-stone-500">En vivo (MIBOR/IDX)</span>
                </li>
                <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-2 font-semibold text-stone-800"><FileSpreadsheet className="h-4 w-4 text-stone-400" /> CSV + demo</span>
                  <span className="text-[11.5px] text-stone-500">260 publicaciones demo</span>
                </li>
              </ul>
              <p className="mt-4 text-[12.5px] leading-relaxed text-stone-500">
                10 zonas: Downtown, Broad Ripple, Fountain Square, Irvington, Meridian-Kessler, Speedway, Lawrence, Eagle Creek, Garfield Park y Near Northside. Riesgo demo: corredor del río White (inundación).
              </p>
            </div>
          </div>

          <p className="mt-5 flex items-start gap-2 rounded-2xl border border-amber-200/70 bg-amber-50/60 px-4 py-3 text-[12px] leading-relaxed text-amber-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong className="font-semibold">Nota de datos:</strong> la extracción respeta robots.txt y debe revisarse frente a los términos de uso de cada portal antes de un uso comercial. El aviso IDX de Estately/MIBOR restringe sus datos al uso personal no comercial del consumidor. Metrocuadrado, Habi y portales como Zillow o Realtor.com están registrados como pendientes (requieren Playwright o un acuerdo de datos) y no se simulan.
            </span>
          </p>
        </div>
      </section>

      {/* Multi-inmobiliaria */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-700">Hecho para equipos</p>
            <h2 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight text-brand-950 sm:text-[38px]">
              Pensada para inmobiliarias, no para un solo escritorio.
            </h2>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-800">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-display text-[16px] font-bold tracking-tight text-brand-950">{feature.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-stone-600">{feature.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section className="mx-auto max-w-6xl px-5 pb-20">
        <div className="relative overflow-hidden rounded-[32px] bg-brand-950 px-6 py-12 text-center text-white shadow-float sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-brand-400/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-10 h-64 w-64 rounded-full bg-amber-400/15 blur-3xl" />
          <div className="relative mx-auto max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-100/80">
              <Users className="h-3.5 w-3.5 text-amber-400" /> Tu próxima valoración toma minutos
            </span>
            <h2 className="mt-5 font-display text-[32px] font-extrabold leading-tight tracking-tight sm:text-[42px]">
              Deja de adivinar cuánto vale una propiedad.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-brand-100/75">
              Crea tu organización, explora el mapa con capas de riesgo, valora apartamentos, casas y lotes, y decide con números si la compra es buen negocio.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href="/register" className={buttonClasses("amber", "lg", "px-7")}>
                Crear mi organización <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login?demo=1" className={buttonClasses("outline", "lg", "border-white/20 bg-white/5 text-white hover:border-white/30 hover:bg-white/10")}>
                <PlayCircle className="h-4 w-4" /> Probar la demo
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-stone-200/80 bg-white/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 sm:flex-row">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="text-[12px] text-stone-400">Valoración inmobiliaria referencial</span>
          </div>
          <div className="flex items-center gap-5 text-[12.5px] text-stone-500">
            <Link href="/login" className="hover:text-brand-900">Iniciar sesión</Link>
            <Link href="/register" className="hover:text-brand-900">Crear cuenta</Link>
            <a href="http://localhost:8000/docs" target="_blank" rel="noopener noreferrer" className="hover:text-brand-900">API docs</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
