"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Lock, ShieldCheck, UserPlus } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import BrandLogo from "@/components/common/BrandLogo";

export default function LoginPage() {
  const router = useRouter();
  const { isLoggedIn, isLoading, login, bootstrapAdmin, error, clearError } =
    useAuthStore();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data: bootstrapInfo } = useQuery<{ hasUsers: boolean }>({
    queryKey: ["auth-bootstrap"],
    queryFn: async () => {
      const res = await fetch("/api/auth/bootstrap");
      return res.json();
    },
  });

  const isBootstrapMode = bootstrapInfo?.hasUsers === false;

  useEffect(() => {
    if (!isLoading && isLoggedIn) {
      router.replace("/");
    }
  }, [isLoading, isLoggedIn, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setSubmitting(true);
    const ok = isBootstrapMode
      ? await bootstrapAdmin({ username, password, displayName })
      : await login({ username, password });
    setSubmitting(false);
    if (ok) {
      router.replace("/");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo size="lg" className="mb-4" />
          <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent/10 px-3 py-1 font-mono text-[10px] font-bold tracking-widest text-accent uppercase">
            <ShieldCheck className="h-3.5 w-3.5" />
            MediFlow Control Tower
          </div>
          <h1 className="mt-3 font-serif text-3xl font-medium text-ink">
            {isBootstrapMode
              ? "Initialize Control Admin"
              : "Operator Sign In"}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-3">
            {isBootstrapMode
              ? "No staff accounts exist yet. Create the master administrator account for MediFlow."
              : "Sign in with your MediFlow staff credentials to manage patients, clinical queues, staff, and policies."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-status-high-border bg-status-high-bg px-4 py-3 text-xs font-semibold text-status-high">
              {error}
            </div>
          )}

          {isBootstrapMode && (
            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink-2">
                Full Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Dr. Kwame Mensah"
                className="w-full rounded-xl border border-border bg-bg px-4 py-3 text-sm font-medium text-ink outline-none focus:border-accent"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink-2">
              MediFlow Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              required
              autoFocus
              className="w-full rounded-xl border border-border bg-bg px-4 py-3 text-sm font-medium text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink-2">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
              className="w-full rounded-xl border border-border bg-bg px-4 py-3 text-sm font-medium text-ink outline-none focus:border-accent"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent py-3 text-xs font-bold tracking-wide text-white uppercase shadow-md shadow-accent/20 transition-all hover:bg-accent-hover disabled:opacity-50"
          >
            {isBootstrapMode ? (
              <UserPlus className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            {submitting
              ? "Authenticating…"
              : isBootstrapMode
                ? "Create Admin & Launch Control Tower"
                : "Sign In to Control Dashboard"}
          </button>
        </form>

        <div className="mt-6 border-t border-border/70 pt-4 text-center font-mono text-[11px] text-ink-4">
          Connected directly to MediFlow Neon PostgreSQL
        </div>
      </div>
    </div>
  );
}
