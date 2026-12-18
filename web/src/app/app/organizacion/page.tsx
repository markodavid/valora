"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Database,
  History,
  Lock,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge, Button, Field, Input, Select, Skeleton } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatNumber } from "@/lib/format";
import type { OrganizationDetail, User } from "@/lib/types";

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function OrganizationPage() {
  const { user, refresh } = useAuth();
  const [org, setOrg] = useState<OrganizationDetail | null>(null);
  const [members, setMembers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [orgName, setOrgName] = useState("");
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgMessage, setOrgMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"agent" | "admin">("agent");
  const [adding, setAdding] = useState(false);
  const [memberMessage, setMemberMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [removingId, setRemovingId] = useState<number | null>(null);

  const isAdmin = user?.role === "admin";

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [orgData, memberData] = await Promise.all([
        api<OrganizationDetail>("/api/org"),
        api<User[]>("/api/org/members"),
      ]);
      setOrg(orgData);
      setOrgName(orgData.name);
      setMembers(memberData);
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : "No se pudo cargar la organización.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveOrgName = async () => {
    if (!orgName.trim() || orgName.trim().length < 2) {
      setOrgMessage({ type: "error", text: "El nombre debe tener al menos 2 caracteres." });
      return;
    }
    setSavingOrg(true);
    setOrgMessage(null);
    try {
      const updated = await api<OrganizationDetail>("/api/org", { method: "PATCH", body: { name: orgName.trim() } });
      setOrg(updated);
      setOrgName(updated.name);
      await refresh();
      setOrgMessage({ type: "ok", text: "Nombre de la organización actualizado." });
    } catch (error) {
      setOrgMessage({ type: "error", text: error instanceof ApiError ? error.message : "No se pudo actualizar la organización." });
    } finally {
      setSavingOrg(false);
    }
  };

  const addMember = async () => {
    setMemberMessage(null);
    if (newPassword.length < 8) {
      setMemberMessage({ type: "error", text: "La contraseña debe tener al menos 8 caracteres." });
      return;
    }
    setAdding(true);
    try {
      await api<User>("/api/org/members", {
        method: "POST",
        body: { full_name: newName.trim(), email: newEmail.trim(), password: newPassword, role: newRole },
      });
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewRole("agent");
      setMemberMessage({ type: "ok", text: "Miembro agregado. Ya puede iniciar sesión con su correo y contraseña." });
      await load();
    } catch (error) {
      setMemberMessage({ type: "error", text: error instanceof ApiError ? error.message : "No se pudo agregar el miembro." });
    } finally {
      setAdding(false);
    }
  };

  const removeMember = async (member: User) => {
    if (!window.confirm(`¿Eliminar a ${member.full_name} de la organización? Sus estimaciones históricas se conservarán.`)) return;
    setRemovingId(member.id);
    setMemberMessage(null);
    try {
      await api<void>(`/api/org/members/${member.id}`, { method: "DELETE" });
      setMemberMessage({ type: "ok", text: `${member.full_name} fue eliminado de la organización.` });
      await load();
    } catch (error) {
      setMemberMessage({ type: "error", text: error instanceof ApiError ? error.message : "No se pudo eliminar el miembro." });
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <div>
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-brand-700">Espacio de trabajo</p>
        <h1 className="mt-1 font-display text-[28px] font-extrabold tracking-tight text-brand-950 sm:text-[32px]">Organización</h1>
        <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-stone-500">
          Administra los datos de tu inmobiliaria, los miembros del equipo y revisa el aislamiento de la información.
        </p>
      </div>

      {loadError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[12.5px] text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {loadError}
        </div>
      )}

      {loading || !org ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-24 w-full rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Users, label: "Miembros", value: formatNumber(org.member_count), hint: "Con acceso a tu espacio" },
              { icon: History, label: "Estimaciones", value: formatNumber(org.estimates_count), hint: "Guardadas en el historial" },
              { icon: Database, label: "Comparables visibles", value: formatNumber(org.listings_count), hint: "Catálogo compartido + privados" },
              { icon: Lock, label: "Comparables privados", value: formatNumber(org.private_listings_count), hint: "Importados por tu organización" },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div key={stat.label} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-semibold uppercase tracking-wide text-stone-400">{stat.label}</span>
                    <Icon className="h-4 w-4 text-brand-600" />
                  </div>
                  <p className="mt-2 font-display text-[28px] font-extrabold leading-none tracking-tight text-brand-950">{stat.value}</p>
                  <p className="mt-1.5 text-[11.5px] text-stone-400">{stat.hint}</p>
                </div>
              );
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
            <section className="space-y-4">
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-900 text-white">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Datos de la organización</h2>
                    <p className="text-[12px] text-stone-500">Identificador y plan del espacio de trabajo.</p>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-2.5 text-[12.5px]">
                  <div className="rounded-xl bg-stone-50 px-3 py-2.5">
                    <dt className="text-[10.5px] uppercase tracking-wide text-stone-400">Identificador</dt>
                    <dd className="mt-0.5 truncate font-semibold text-stone-800">{org.slug}</dd>
                  </div>
                  <div className="rounded-xl bg-stone-50 px-3 py-2.5">
                    <dt className="text-[10.5px] uppercase tracking-wide text-stone-400">Plan</dt>
                    <dd className="mt-0.5 font-semibold capitalize text-stone-800">{org.plan}</dd>
                  </div>
                  <div className="col-span-2 rounded-xl bg-stone-50 px-3 py-2.5">
                    <dt className="text-[10.5px] uppercase tracking-wide text-stone-400">Creada</dt>
                    <dd className="mt-0.5 font-semibold text-stone-800">{formatDate(org.created_at)}</dd>
                  </div>
                </dl>

                {isAdmin ? (
                  <div className="mt-4 space-y-2.5 border-t border-stone-100 pt-4">
                    <Field label="Nombre de la inmobiliaria" htmlFor="org-name">
                      <Input id="org-name" value={orgName} onChange={(event) => setOrgName(event.target.value)} maxLength={120} />
                    </Field>
                    {orgMessage && (
                      <p className={`flex items-start gap-1.5 text-[12px] ${orgMessage.type === "ok" ? "text-emerald-700" : "text-rose-700"}`}>
                        {orgMessage.type === "ok" ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                        {orgMessage.text}
                      </p>
                    )}
                    <Button type="button" size="sm" loading={savingOrg} onClick={() => void saveOrgName()} disabled={orgName.trim() === org.name}>
                      Guardar nombre
                    </Button>
                  </div>
                ) : (
                  <p className="mt-4 flex items-center gap-1.5 border-t border-stone-100 pt-3.5 text-[12px] text-stone-400">
                    <Lock className="h-3.5 w-3.5" /> Solo un administrador puede editar los datos de la organización.
                  </p>
                )}
              </div>

              <div className="rounded-3xl border border-brand-100 bg-brand-50/50 p-5">
                <h3 className="flex items-center gap-2 text-[13px] font-bold text-brand-950">
                  <ShieldCheck className="h-4 w-4 text-brand-700" /> Aislamiento multi-inmobiliaria
                </h3>
                <ul className="mt-2.5 space-y-2 text-[12px] leading-relaxed text-stone-600">
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
                    Las estimaciones, el historial y los trabajos de extracción están asociados a tu organización y no son visibles para otras.
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
                    Los comparables importados por CSV son privados; el catálogo demo y el extraído de portales es compartido.
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
                    Los roles <span className="font-semibold text-stone-700">administrador</span> y <span className="font-semibold text-stone-700">agente</span> limitan la gestión de miembros.
                  </li>
                </ul>
              </div>
            </section>

            <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[17px] font-bold tracking-tight text-brand-950">Equipo</h2>
                  <p className="text-[12px] text-stone-500">{org.member_count} {org.member_count === 1 ? "persona" : "personas"} con acceso a {org.name}.</p>
                </div>
                <Badge tone="brand">{isAdmin ? "Administrador" : "Agente"}</Badge>
              </div>

              <ul className="mt-4 divide-y divide-stone-100">
                {members.map((member) => (
                  <li key={member.id} className="flex items-center gap-3 py-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-[11.5px] font-bold text-brand-900">
                      {initials(member.full_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-stone-800">
                        {member.full_name}
                        {member.id === user?.id && <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-500">Tú</span>}
                      </p>
                      <p className="truncate text-[11.5px] text-stone-400">{member.email}</p>
                    </div>
                    <Badge tone={member.role === "admin" ? "amber" : "slate"}>{member.role === "admin" ? "Administrador" : "Agente"}</Badge>
                    {isAdmin && member.id !== user?.id && (
                      <button
                        type="button"
                        onClick={() => void removeMember(member)}
                        disabled={removingId === member.id}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-stone-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        title={`Eliminar a ${member.full_name}`}
                        aria-label={`Eliminar a ${member.full_name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>

              {isAdmin ? (
                <div className="mt-4 space-y-3 border-t border-stone-100 pt-4">
                  <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-stone-700">
                    <UserPlus className="h-4 w-4 text-brand-700" /> Agregar miembro
                  </h3>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <Field label="Nombre completo" htmlFor="member-name">
                      <Input id="member-name" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Ej. Camila Torres" />
                    </Field>
                    <Field label="Correo" htmlFor="member-email">
                      <Input id="member-email" type="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="camila@inmobiliaria.com" />
                    </Field>
                    <Field label="Contraseña temporal" htmlFor="member-password">
                      <Input id="member-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Mínimo 8 caracteres" autoComplete="new-password" />
                    </Field>
                    <Field label="Rol" htmlFor="member-role">
                      <Select id="member-role" value={newRole} onChange={(event) => setNewRole(event.target.value as "agent" | "admin")}>
                        <option value="agent">Agente</option>
                        <option value="admin">Administrador</option>
                      </Select>
                    </Field>
                  </div>
                  {memberMessage && (
                    <p className={`flex items-start gap-1.5 text-[12px] ${memberMessage.type === "ok" ? "text-emerald-700" : "text-rose-700"}`}>
                      {memberMessage.type === "ok" ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                      {memberMessage.text}
                    </p>
                  )}
                  <Button type="button" size="md" loading={adding} onClick={() => void addMember()} disabled={!newName.trim() || !newEmail.trim() || !newPassword}>
                    <UserPlus className="h-4 w-4" /> Agregar al equipo
                  </Button>
                  <p className="flex items-center gap-1.5 text-[11px] text-stone-400">
                    <Clock className="h-3 w-3" /> Comparte la contraseña temporal por un canal seguro; el miembro podrá iniciar sesión de inmediato.
                  </p>
                </div>
              ) : (
                <p className="mt-4 flex items-center gap-1.5 border-t border-stone-100 pt-3.5 text-[12px] text-stone-400">
                  <Lock className="h-3.5 w-3.5" /> Solo los administradores pueden agregar o eliminar miembros.
                </p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
