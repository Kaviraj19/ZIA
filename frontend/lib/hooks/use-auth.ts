"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/stores/auth-store";
import * as authApi from "@/lib/api/auth";

/**
 * High-level auth actions for components. Wraps the store + API:
 *  - login()    : authenticate, persist tokens, hydrate user
 *  - logout()   : revoke session, clear store, redirect to /login
 *  - bootstrap(): on app load, restore a session from the saved refresh token
 */
export function useAuth() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);
  const setSession = useAuthStore((s) => s.setSession);
  const setUser = useAuthStore((s) => s.setUser);
  const setStatus = useAuthStore((s) => s.setStatus);
  const clearSession = useAuthStore((s) => s.clearSession);
  const getRefreshToken = useAuthStore((s) => s.getRefreshToken);

  const login = useCallback(
    async (email: string, password: string) => {
      const tokens = await authApi.login(email, password);
      setSession({
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
      });
      const me = await authApi.getMe();
      setUser(me);
      setStatus("authenticated");
      return me;
    },
    [setSession, setUser, setStatus],
  );

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      // Best-effort server revoke; clear locally regardless.
      await authApi.logout(refreshToken).catch(() => undefined);
    }
    clearSession();
    router.replace("/login");
  }, [getRefreshToken, clearSession, router]);

  const bootstrap = useCallback(async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      setStatus("unauthenticated");
      return;
    }
    try {
      // apiFetch will trigger a refresh automatically when /auth/me 401s,
      // but on a cold load we have no access token yet — so fetch /me, which
      // 401s, refreshes using the stored token, then retries.
      const me = await authApi.getMe();
      setUser(me);
      setStatus("authenticated");
    } catch {
      clearSession();
    }
  }, [getRefreshToken, setUser, setStatus, clearSession]);

  return { user, status, login, logout, bootstrap };
}
