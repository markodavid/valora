import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { Logo } from "./Logo";

const BENEFITS = [
  "Comparables cercanos sobre el mapa, con radio configurable.",
  "Ajustes explicables por atributos, riesgo geológico y seguridad del sector.",
  "Historial compartido por organización y datos privados aislados.",
];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.02fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.7) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <div className="pointer-events-none absolute -right-24 top-10 h-80 w-80 rounded-full bg-brand-400/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-amber-400/10 blur-3xl" />

        <div className="relative">
          <Logo light href="/" />
        </div>

        <div className="relative max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-100/80">
            Valoración por comparables
          </span>
          <h2 className="mt-5 font-display text-[34px] font-extrabold leading-[1.12] tracking-tight xl:text-[40px]">
            Cada precio, respaldado por el mercado que lo rodea.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-brand-100/75">
            Valora convierte publicaciones cercanas en una estimación clara, con rango probable y el detalle de cada ajuste.
          </p>
          <ul className="mt-7 space-y-3">
            {BENEFITS.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5 text-[13.5px] leading-snug text-brand-50/90">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                {benefit}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center justify-between text-[11.5px] text-brand-100/50">
          <span>Bogotá · Cali · Funza · Indianápolis</span>
          <span>Avalúo referencial, no oficial</span>
        </div>
      </aside>

      <main className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px]">
          <div className="mb-9 lg:hidden">
            <Logo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
