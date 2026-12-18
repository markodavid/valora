"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field, Input } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function RegisterPage() {
  const router = useRouter();
  const { user, loading, register } = useAuth();
  const [orgName, setOrgName] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) router.replace("/app");
  }, [loading, user, router]);

  const handleSubmit = async () => {
    setError(null);
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    setSubmitting(true);
    try {
      await register({ org_name: orgName.trim(), full_name: fullName.trim(), email: email.trim(), password });
      router.replace("/app");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo crear la cuenta. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-700">Empieza hoy</p>
        <h1 className="mt-2 font-display text-[32px] font-extrabold tracking-tight text-brand-950">Crea tu organización</h1>
        <p className="mt-2 text-[14px] text-stone-500">
          Tendrás tu propio espacio aislado, con historial, comparables privados e invitación de agentes.
        </p>

        <form
          className="mt-8 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit();
          }}
        >
          <Field label="Nombre de la inmobiliaria" htmlFor="register-org">
            <Input
              id="register-org"
              placeholder="Ej. Inmobiliaria Andina"
              value={orgName}
              onChange={(event) => setOrgName(event.target.value)}
              minLength={2}
              required
            />
          </Field>
          <Field label="Tu nombre completo" htmlFor="register-name">
            <Input
              id="register-name"
              placeholder="Ej. Laura Gómez"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              minLength={2}
              required
            />
          </Field>
          <Field label="Correo corporativo" htmlFor="register-email">
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="tu@inmobiliaria.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>
          <Field label="Contraseña" htmlFor="register-password" hint="Mínimo 8 caracteres. Serás administrador de tu organización.">
            <div className="relative">
              <Input
                id="register-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Crea una contraseña segura"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="pr-10"
                minLength={8}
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
            {submitting ? "Creando organización…" : "Crear cuenta y entrar"}
          </Button>
        </form>

        <p className="mt-7 text-center text-[13px] text-stone-500">
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="font-semibold text-brand-800 underline decoration-brand-300 underline-offset-4 hover:text-brand-950">
            Inicia sesión
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
