"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Eye, EyeOff, Sparkles } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field, Input } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const DEMO_EMAIL = "demo@valora.app";
const DEMO_PASSWORD = "demo1234";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoDemoRef = useRef(false);

  useEffect(() => {
    if (!loading && user) router.replace("/app");
  }, [loading, user, router]);

  const attemptLogin = async (loginEmail: string, loginPassword: string) => {
    setSubmitting(true);
    setError(null);
    try {
      await login(loginEmail, loginPassword);
      router.replace("/app");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo iniciar sesión. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (autoDemoRef.current || loading || user) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") !== "1") return;
    autoDemoRef.current = true;
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    void attemptLogin(DEMO_EMAIL, DEMO_PASSWORD);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user]);

  return (
    <AuthShell>
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-700">Bienvenido de vuelta</p>
        <h1 className="mt-2 font-display text-[32px] font-extrabold tracking-tight text-brand-950">Inicia sesión en Valora</h1>
        <p className="mt-2 text-[14px] text-stone-500">Entra para explorar comparables, calcular precios y revisar el historial de tu organización.</p>

        <form
          className="mt-8 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void attemptLogin(email.trim(), password);
          }}
        >
          <Field label="Correo electrónico" htmlFor="login-email">
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="tu@inmobiliaria.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>
          <Field label="Contraseña" htmlFor="login-password">
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </Field>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12.5px] text-rose-700">
              {error}
            </div>
          )}

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            {!submitting && <ArrowRight className="h-4 w-4" />}
            {submitting ? "Ingresando…" : "Entrar"}
          </Button>
        </form>

        <div className="mt-6 rounded-2xl border border-dashed border-brand-200 bg-brand-50/60 p-4">
          <div className="flex items-start gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-amber-600 shadow-sm">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-brand-950">¿Quieres probar sin crear cuenta?</p>
              <p className="mt-0.5 text-[12px] leading-snug text-stone-500">
                Usa la inmobiliaria demo con datos en Bogotá, Cali, Funza e Indianápolis. {" "}
                <span className="whitespace-nowrap font-medium text-stone-600">demo@valora.app · demo1234</span>
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setEmail(DEMO_EMAIL);
                  setPassword(DEMO_PASSWORD);
                  void attemptLogin(DEMO_EMAIL, DEMO_PASSWORD);
                }}
                className="mt-2.5 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-brand-800 underline decoration-brand-300 underline-offset-4 hover:text-brand-950 disabled:opacity-50"
              >
                Entrar con la cuenta demo <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <p className="mt-7 text-center text-[13px] text-stone-500">
          ¿Tu inmobiliaria aún no tiene cuenta?{" "}
          <Link href="/register" className="font-semibold text-brand-800 underline decoration-brand-300 underline-offset-4 hover:text-brand-950">
            Crear organización
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
