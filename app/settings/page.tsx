"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Database,
  Download,
  Lock,
  Save,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import ControlShell from "@/components/layout/ControlShell";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useToast } from "@/components/common/ToastProvider";
import { MEDIFLOW_MODULES } from "@/lib/clinical";
import { cn, downloadJson, formatFullDate } from "@/lib/utils";
import type { ClinicSettings } from "@/types";

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [draft, setDraft] = useState<Partial<ClinicSettings>>({});
  const [confirmMaint, setConfirmMaint] = useState<{
    action: string;
    title: string;
    message: string;
  } | null>(null);

  const { data: settings, isLoading } = useQuery<ClinicSettings>({
    queryKey: ["settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings");
      if (!res.ok) throw new Error("Failed to load settings");
      return (await res.json()).data;
    },
  });

  const form: Partial<ClinicSettings> = {
    ...(settings ?? {}),
    ...draft,
  };

  const updateField = <K extends keyof ClinicSettings>(
    key: K,
    val: ClinicSettings[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings");
      return json.data;
    },
    onSuccess: () => {
      setDraft({});
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("Clinic settings & policy saved");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const maintMut = useMutation({
    mutationFn: async (action: string) => {
      const res = await fetch("/api/system/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Maintenance action failed");
      return json.data;
    },
    onSuccess: (d) => {
      queryClient.invalidateQueries();
      setConfirmMaint(null);
      showToast(d.message);
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const handleFullExport = async () => {
    try {
      const res = await fetch("/api/system/export");
      if (!res.ok) throw new Error("Export failed");
      const snapshot = await res.json();
      downloadJson(
        `mediflow-full-backup-${new Date().toISOString().slice(0, 10)}.json`,
        snapshot
      );
      showToast("Full database JSON backup downloaded");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Export failed", "error");
    }
  };

  const toggleModuleLock = (key: string) => {
    const current = form.lockedModules ?? [];
    const next = current.includes(key)
      ? current.filter((x) => x !== key)
      : [...current, key];
    updateField("lockedModules", next);
  };

  const inputClass =
    "w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-accent";
  const labelClass =
    "mb-1 block font-mono text-[10px] font-semibold tracking-wider text-ink-3 uppercase";

  return (
    <ControlShell
      title="System Policy & Clinic Configuration"
      subtitle="Control MediFlow facility letterhead, PinGate security policy, maintenance mode, and database hygiene"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleFullExport}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
          >
            <Download className="h-3.5 w-3.5" />
            Full JSON Backup
          </button>
          <button
            type="button"
            onClick={() => saveMut.mutate()}
            disabled={saveMut.isPending || isLoading}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-accent-hover disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saveMut.isPending ? "Saving…" : "Save All Settings"}
          </button>
        </div>
      }
    >
      {isLoading ? (
        <div className="py-16 text-center text-xs text-ink-3">
          Loading configuration…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <div className="mb-4 flex items-center gap-2 border-b border-border/70 pb-3">
              <ShieldCheck className="h-4 w-4 text-accent" />
              <h2 className="font-serif text-lg font-medium text-ink">
                Clinic & Lab Report Letterhead
              </h2>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className={labelClass}>Facility Name</label>
                <input
                  type="text"
                  value={form.facilityName ?? ""}
                  onChange={(e) => updateField("facilityName", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Address</label>
                  <input
                    type="text"
                    value={form.address ?? ""}
                    onChange={(e) => updateField("address", e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Telephone</label>
                  <input
                    type="text"
                    value={form.tel ?? ""}
                    onChange={(e) => updateField("tel", e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Lab Email</label>
                  <input
                    type="email"
                    value={form.email ?? ""}
                    onChange={(e) => updateField("email", e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Website</label>
                  <input
                    type="text"
                    value={form.website ?? ""}
                    onChange={(e) => updateField("website", e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>Default Signatory</label>
                  <input
                    type="text"
                    value={form.signedBy ?? ""}
                    onChange={(e) => updateField("signedBy", e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Rank / Title</label>
                  <input
                    type="text"
                    value={form.rank ?? ""}
                    onChange={(e) => updateField("rank", e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Reg / Membership</label>
                  <input
                    type="text"
                    value={form.membership ?? ""}
                    onChange={(e) => updateField("membership", e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <div className="mb-4 flex items-center gap-2 border-b border-border/70 pb-3">
              <Lock className="h-4 w-4 text-accent" />
              <h2 className="font-serif text-lg font-medium text-ink">
                PinGate Security & Access Policy
              </h2>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg/50 px-4 py-3">
                <div>
                  <div className="text-xs font-bold text-ink">
                    Enforce Module PIN Gate
                  </div>
                  <div className="text-[11px] text-ink-3">
                    Require security PIN before viewing protected modules
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={!!form.pinEnabled}
                  onChange={(e) => updateField("pinEnabled", e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Security PIN Code</label>
                  <input
                    type="text"
                    value={form.pinCode ?? ""}
                    onChange={(e) =>
                      updateField("pinCode", e.target.value.toUpperCase())
                    }
                    className={cn(inputClass, "font-mono tracking-widest")}
                  />
                </div>
                <div>
                  <label className={labelClass}>Auto-Lock Timeout (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={form.pinTimeoutMinutes ?? 10}
                    onChange={(e) =>
                      updateField(
                        "pinTimeoutMinutes",
                        parseInt(e.target.value, 10) || 10
                      )
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>PIN-Protected Modules</label>
                <div className="grid grid-cols-2 gap-2">
                  {MEDIFLOW_MODULES.map((m) => {
                    const locked = (form.lockedModules ?? []).includes(m.key);
                    return (
                      <label
                        key={m.key}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold",
                          locked
                            ? "border-accent/40 bg-accent/10 text-ink"
                            : "border-border bg-bg/40 text-ink-3"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={locked}
                          onChange={() => toggleModuleLock(m.key)}
                          className="accent-accent"
                        />
                        <span>{m.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border bg-bg/50 px-4 py-3">
                <div>
                  <div className="text-xs font-bold text-ink">
                    Allow Self-Registration
                  </div>
                  <div className="text-[11px] text-ink-3">
                    Toggle open staff registration vs admin-only provisioning
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={!!form.allowSelfRegistration}
                  onChange={(e) =>
                    updateField("allowSelfRegistration", e.target.checked)
                  }
                  className="h-4 w-4 accent-accent"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-accent/25 bg-accent/5 px-4 py-3">
                <div>
                  <div className="text-xs font-bold text-ink">
                    Role Navigation & Tab Permissions
                  </div>
                  <div className="text-[11px] text-ink-3">
                    Configure which sidebar items and module tabs each role can access
                  </div>
                </div>
                <Link
                  href="/users"
                  className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-bold text-white hover:bg-accent-hover"
                >
                  Open Matrix
                </Link>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <div className="mb-4 flex items-center gap-2 border-b border-border/70 pb-3">
              <Wrench className="h-4 w-4 text-accent" />
              <h2 className="font-serif text-lg font-medium text-ink">
                Clinic Operations & Maintenance Banner
              </h2>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                <div>
                  <div className="text-xs font-bold text-amber-950">
                    Maintenance Mode
                  </div>
                  <div className="text-[11px] text-amber-800">
                    Broadcast system maintenance banner across Control Tower
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={!!form.maintenanceMode}
                  onChange={(e) =>
                    updateField("maintenanceMode", e.target.checked)
                  }
                  className="h-4 w-4 accent-accent"
                />
              </div>

              <div>
                <label className={labelClass}>Maintenance Banner Message</label>
                <textarea
                  rows={2}
                  value={form.maintenanceMessage ?? ""}
                  onChange={(e) =>
                    updateField("maintenanceMessage", e.target.value)
                  }
                  className={inputClass}
                />
              </div>

              <div className="rounded-xl border border-border/70 bg-bg/50 px-4 py-3 font-mono text-[11px] text-ink-3">
                Last policy update: {formatFullDate(settings?.updatedAt)} by{" "}
                <strong className="text-ink">{settings?.updatedBy}</strong>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <div className="mb-4 flex items-center gap-2 border-b border-border/70 pb-3">
              <Database className="h-4 w-4 text-accent" />
              <h2 className="font-serif text-lg font-medium text-ink">
                Database Hygiene & Maintenance Tools
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  setConfirmMaint({
                    action: "recalculate_bmis",
                    title: "Recalculate Missing BMIs?",
                    message:
                      "Scan all vitals rows that have weight & height recorded and populate any missing BMI values.",
                  })
                }
                className="cursor-pointer rounded-xl border border-border bg-bg p-3.5 text-left transition-colors hover:bg-bg-2"
              >
                <div className="text-xs font-bold text-ink">
                  Recalculate Missing BMIs
                </div>
                <div className="mt-0.5 text-[11px] text-ink-3">
                  Backfill BMI across vitals rows with weight & height
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setConfirmMaint({
                    action: "purge_expired_otps",
                    title: "Purge Expired OTPs?",
                    message:
                      "Remove all expired OTP verification codes from the database.",
                  })
                }
                className="cursor-pointer rounded-xl border border-border bg-bg p-3.5 text-left transition-colors hover:bg-bg-2"
              >
                <div className="text-xs font-bold text-ink">
                  Purge Expired OTP Codes
                </div>
                <div className="mt-0.5 text-[11px] text-ink-3">
                  Clean up expired registration & reset tokens
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setConfirmMaint({
                    action: "purge_cancelled_labs",
                    title: "Purge Cancelled Labs?",
                    message:
                      "Permanently delete all lab investigation rows with status 'cancelled'.",
                  })
                }
                className="cursor-pointer rounded-xl border border-status-high-border bg-status-high-bg/50 p-3.5 text-left transition-colors hover:bg-status-high-bg"
              >
                <div className="text-xs font-bold text-status-high">
                  Purge Cancelled Lab Orders
                </div>
                <div className="mt-0.5 text-[11px] text-ink-3">
                  Delete archived cancelled lab investigations
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setConfirmMaint({
                    action: "purge_cancelled_prescriptions",
                    title: "Purge Cancelled Prescriptions?",
                    message:
                      "Permanently delete all prescription rows with status 'cancelled'.",
                  })
                }
                className="cursor-pointer rounded-xl border border-status-high-border bg-status-high-bg/50 p-3.5 text-left transition-colors hover:bg-status-high-bg"
              >
                <div className="text-xs font-bold text-status-high">
                  Purge Cancelled Prescriptions
                </div>
                <div className="mt-0.5 text-[11px] text-ink-3">
                  Delete archived cancelled pharmacy orders
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmMaint}
        onClose={() => setConfirmMaint(null)}
        onConfirm={() => confirmMaint && maintMut.mutate(confirmMaint.action)}
        loading={maintMut.isPending}
        title={confirmMaint?.title ?? "Run Maintenance"}
        message={confirmMaint?.message ?? ""}
        confirmLabel="Execute"
        danger={confirmMaint?.action.startsWith("purge_cancelled") ?? false}
      />
    </ControlShell>
  );
}
