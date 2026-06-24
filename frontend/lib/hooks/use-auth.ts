"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { EffectiveRole } from "@/lib/stores/auth-store";
import type { User } from "@/lib/types";
import * as authApi from "@/lib/api/auth";
import * as businessesApi from "@/lib/api/businesses";
import * as assignmentsApi from "@/lib/api/assignments";

/**
 * Determines the effective UI role for a platform_user.
 * - If the user appears in any business's platform-users list → "platform_user"
 * - If not found in any business (or all 403) → "business_member"
 */
async function resolveEffectiveRole(user: User): Promise<EffectiveRole> {
  if (user.platform_role === "super_admin") return "super_admin";
  try {
    const businesses = await businessesApi.listBusinesses({ limit: 100, offset: 0 });
    for (const biz of businesses.items) {
      try {
        const assignments = await assignmentsApi.listAssignments(biz.id, {
          limit: 100,
          offset: 0,
        });
        if (assignments.items.some((a) => a.user_id === user.id)) {
          return "platform_user";
        }
      } catch {
        // 403 or network error for this business — not a platform user here
      }
    }
    return "business_member";
  } catch {
    return "platform_user"; // safe fallback: don't accidentally restrict a real platform user
  }
}

/**
 * High-level auth actions for components. Wraps the store + API:
 *  - login()    : authenticate, persist tokens, hydrate user, resolve effective role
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
  const setEffectiveRole = useAuthStore((s) => s.setEffectiveRole);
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
      const role = await resolveEffectiveRole(me);
      setEffectiveRole(role);
      setStatus("authenticated");
      return me;
    },
    [setSession, setUser, setStatus, setEffectiveRole],
  );

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    if (refreshToken) {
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
      const me = await authApi.getMe();
      setUser(me);
      const role = await resolveEffectiveRole(me);
      setEffectiveRole(role);
      setStatus("authenticated");
    } catch {
      clearSession();
    }
  }, [getRefreshToken, setUser, setStatus, setEffectiveRole, clearSession]);

  return { user, status, login, logout, bootstrap };
}
