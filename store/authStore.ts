import { create } from "zustand";

export interface OperatorUser {
  id: string;
  username: string;
  displayName: string;
  phone?: string | null;
  role: string;
  department?: string;
  allowedNavs: string[];
  allowedTabs: string[];
  hasCustomOverride?: boolean;
}

interface AuthState {
  isLoggedIn: boolean;
  user: OperatorUser | null;
  isLoading: boolean;
  error: string | null;
  checkSession: () => Promise<void>;
  login: (data: { username: string; password: string }) => Promise<boolean>;
  bootstrapAdmin: (data: {
    username: string;
    password: string;
    displayName?: string;
  }) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  isLoggedIn: false,
  user: null,
  isLoading: true,
  error: null,

  checkSession: async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const json = await res.json();
        set({ isLoggedIn: true, user: json.user, isLoading: false });
      } else {
        set({ isLoggedIn: false, user: null, isLoading: false });
      }
    } catch {
      set({ isLoggedIn: false, user: null, isLoading: false });
    }
  },

  login: async (data) => {
    set({ error: null, isLoading: true });
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        set({ error: json.error || "Sign in failed.", isLoading: false });
        return false;
      }
      set({ isLoggedIn: true, user: json.user, isLoading: false });
      return true;
    } catch {
      set({ error: "Network error. Please try again.", isLoading: false });
      return false;
    }
  },

  bootstrapAdmin: async (data) => {
    set({ error: null, isLoading: true });
    try {
      const res = await fetch("/api/auth/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        set({ error: json.error || "Setup failed.", isLoading: false });
        return false;
      }
      set({ isLoggedIn: true, user: json.user, isLoading: false });
      return true;
    } catch {
      set({ error: "Network error. Please try again.", isLoading: false });
      return false;
    }
  },

  logout: async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    set({ isLoggedIn: false, user: null, error: null });
  },

  clearError: () => set({ error: null }),
}));
