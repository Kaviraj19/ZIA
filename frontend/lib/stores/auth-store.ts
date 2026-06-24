import { create } from "zustand";
import type { User } from "@/lib/types";
import { REFRESH_TOKEN_KEY } from "@/lib/config";

/**
 * Auth state.
 *
 * - accessToken lives in memory only (short-lived; never persisted).
 * - refreshToken is persisted to localStorage so sessions survive reloads.
 * - status drives the route guard: 'loading' until bootstrap resolves.
 * - effectiveRole distinguishes platform_user (has assignments) from
 *   business_member (end user with only a Member record, no assignments).
 */
type AuthStatus = "loading" | "authenticated" | "unauthenticated";
export type EffectiveRole = "super_admin" | "platform_user" | "business_member";

interface AuthState {
  user: User | null;
  accessToken: string | null;
  status: AuthStatus;
  effectiveRole: EffectiveRole | null;

  // Read the persisted refresh token (client-side only).
  getRefreshToken: () => string | null;

  // Set the full session after login / refresh.
  setSession: (params: {
    user?: User | null;
    accessToken: string;
    refreshToken: string;
  }) => void;

  setUser: (user: User) => void;
  setAccessToken: (token: string) => void;
  setStatus: (status: AuthStatus) => void;
  setEffectiveRole: (role: EffectiveRole) => void;

  // Wipe everything (logout / failed refresh).
  clearSession: () => void;
}

function persistRefreshToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  status: "loading",
  effectiveRole: null,

  getRefreshToken: () => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  },

  setSession: ({ user, accessToken, refreshToken }) => {
    persistRefreshToken(refreshToken);
    set((prev) => ({
      accessToken,
      user: user !== undefined ? user : prev.user,
      status: "authenticated",
    }));
  },

  setUser: (user) => set({ user }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setStatus: (status) => set({ status }),
  setEffectiveRole: (effectiveRole) => set({ effectiveRole }),

  clearSession: () => {
    persistRefreshToken(null);
    set({ user: null, accessToken: null, status: "unauthenticated", effectiveRole: null });
  },
}));
