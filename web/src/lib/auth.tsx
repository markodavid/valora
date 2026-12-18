"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, getToken, setToken } from "./api";
import type { MeResponse, Organization, TokenResponse, User } from "./types";

interface AuthContextValue {
  user: User | null;
  organization: Organization | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: { org_name: string; full_name: string; email: string; password: string }) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    setOrganization(null);
  }, []);

  const refresh = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setOrganization(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api<MeResponse>("/api/auth/me");
      setUser(me.user);
      setOrganization(me.organization);
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    void refresh();
    const onUnauthorized = () => {
      setUser(null);
      setOrganization(null);
    };
    window.addEventListener("valora:unauthorized", onUnauthorized);
    return () => window.removeEventListener("valora:unauthorized", onUnauthorized);
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await api<TokenResponse>("/api/auth/login", {
      method: "POST",
      body: { email, password },
      auth: false,
    });
    setToken(response.access_token);
    setUser(response.user);
    setOrganization(response.organization);
  }, []);

  const register = useCallback(
    async (payload: { org_name: string; full_name: string; email: string; password: string }) => {
      const response = await api<TokenResponse>("/api/auth/register", {
        method: "POST",
        body: payload,
        auth: false,
      });
      setToken(response.access_token);
      setUser(response.user);
      setOrganization(response.organization);
    },
    [],
  );

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, organization, loading, login, register, logout, refresh }),
    [user, organization, loading, login, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return context;
}
