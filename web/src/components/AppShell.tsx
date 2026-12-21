"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Briefcase, Building2, Database, LogOut, Map as MapIcon } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";
import { Logo } from "./Logo";
import { Spinner } from "./ui";

const NAV = [
  { href: "/app", label: "Mapa y calculadora", icon: MapIcon },
  { href: "/app/portafolio", label: "Portafolio", icon: Briefcase },
  { href: "/app/comparables", label: "Comparables y fuentes", icon: Database },
  { href: "/app/organizacion", label: "Organización", icon: Building2 },
];

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, organization, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white px-5 py-4 text-sm text-stone-500 shadow-card">
          <Spinner /> Cargando tu espacio de trabajo…
        </div>
      </div>
    );
  }
  if (!user) return null;

  const isActive = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));
  const handleLogout = () => {
    logout();
    router.replace("/login");
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-white/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1680px] items-center gap-4 px-4 sm:px-6">
          <Logo href="/app" />
          <nav className="ml-2 hidden items-center gap-1 lg:flex">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cx(
                    "inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
                    active ? "bg-brand-50 text-brand-900" : "text-stone-500 hover:bg-stone-100 hover:text-stone-900",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-[180px] truncate text-sm font-semibold leading-tight text-stone-800">{organization?.name}</p>
              <p className="text-[11.5px] text-stone-500">
                {user.full_name} · {user.role === "admin" ? "Administrador" : "Agente"}
              </p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-900" title={user.full_name}>
              {initials(user.full_name)}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="grid h-9 w-9 place-items-center rounded-xl border border-stone-200 text-stone-500 transition-colors hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        <nav className="scroll-slim flex items-center gap-1 overflow-x-auto border-t border-stone-100 px-4 py-1.5 lg:hidden">
          {NAV.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cx(
                  "whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold",
                  active ? "bg-brand-50 text-brand-900" : "text-stone-500",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
