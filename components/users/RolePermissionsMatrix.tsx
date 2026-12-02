"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckSquare,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Square,
  Trash2,
} from "lucide-react";
import Modal from "@/components/common/Modal";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import {
  ALL_NAV_KEYS,
  ALL_TAB_KEYS,
  NAV_PERMISSIONS,
  TAB_PERMISSIONS,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { RolePermission } from "@/types";

interface Props {
  roles: RolePermission[];
}

export default function RolePermissionsMatrix({ roles }: Props) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const checkSession = useAuthStore((s) => s.checkSession);

  const [drafts, setDrafts] = useState<
    Record<string, { allowedNavs: string[]; allowedTabs: string[] }>
  >({});
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [newRoleLabel, setNewRoleLabel] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteRole, setConfirmDeleteRole] =
    useState<RolePermission | null>(null);

  const getRolePerms = (r: RolePermission) => {
    return (
      drafts[r.role] ?? {
        allowedNavs: r.allowedNavs ?? [],
        allowedTabs: r.allowedTabs ?? [],
      }
    );
  };

  const isDirty = (r: RolePermission) => {
    const d = drafts[r.role];
    if (!d) return false;
    const origNavs = [...(r.allowedNavs ?? [])].sort().join(",");
    const curNavs = [...d.allowedNavs].sort().join(",");
    const origTabs = [...(r.allowedTabs ?? [])].sort().join(",");
    const curTabs = [...d.allowedTabs].sort().join(",");
    return origNavs !== curNavs || origTabs !== curTabs;
  };

  const toggleNav = (r: RolePermission, navKey: string) => {
    if (r.role === "admin" && (navKey === "users" || navKey === "settings")) {
      showToast(
        "Administrator must retain Staff/Roles and Settings access.",
        "info"
      );
      return;
    }
    const cur = getRolePerms(r);
    const exists = cur.allowedNavs.includes(navKey);
    const nextNavs = exists
      ? cur.allowedNavs.filter((k) => k !== navKey)
      : [...cur.allowedNavs, navKey];
    setDrafts((prev) => ({
      ...prev,
      [r.role]: { ...cur, allowedNavs: nextNavs },
    }));
  };

  const toggleTab = (r: RolePermission, tabKey: string) => {
    if (
      r.role === "admin" &&
      (tabKey === "tab:users_roles" || tabKey === "tab:users_staff")
    ) {
      showToast(
        "Administrator must retain Staff Directory and Role Access tabs.",
        "info"
      );
      return;
    }
    const cur = getRolePerms(r);
    const exists = cur.allowedTabs.includes(tabKey);
    const nextTabs = exists
      ? cur.allowedTabs.filter((k) => k !== tabKey)
      : [...cur.allowedTabs, tabKey];
    setDrafts((prev) => ({
      ...prev,
      [r.role]: { ...cur, allowedTabs: nextTabs },
    }));
  };

  const setAllForRole = (r: RolePermission, grantAll: boolean) => {
    if (grantAll) {
      setDrafts((prev) => ({
        ...prev,
        [r.role]: {
          allowedNavs: [...ALL_NAV_KEYS],
          allowedTabs: [...ALL_TAB_KEYS],
        },
      }));
    } else {
      setDrafts((prev) => ({
        ...prev,
        [r.role]: {
          allowedNavs: r.role === "admin" ? ["users", "settings"] : [],
          allowedTabs:
            r.role === "admin" ? ["tab:users_staff", "tab:users_roles"] : [],
        },
      }));
    }
  };

  const saveRoleMut = useMutation({
    mutationFn: async (r: RolePermission) => {
      const perms = getRolePerms(r);
      const res = await fetch("/api/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: r.role,
          allowedNavs: perms.allowedNavs,
          allowedTabs: perms.allowedTabs,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update role");
      return json.data;
    },
    onSuccess: async (_data, r) => {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[r.role];
        return next;
      });
      await queryClient.invalidateQueries({ queryKey: ["roles"] });
      await checkSession();
      showToast(`Saved permissions for "${r.label}"`);
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const saveAllDirtyMut = useMutation({
    mutationFn: async () => {
      const dirtyRoles = roles.filter(isDirty);
      for (const r of dirtyRoles) {
        const perms = getRolePerms(r);
        const res = await fetch("/api/roles", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: r.role,
            allowedNavs: perms.allowedNavs,
            allowedTabs: perms.allowedTabs,
          }),
        });
        if (!res.ok) {
          const json = await res.json();
          throw new Error(json.error || `Failed saving ${r.label}`);
        }
      }
    },
    onSuccess: async () => {
      setDrafts({});
      await queryClient.invalidateQueries({ queryKey: ["roles"] });
      await checkSession();
      showToast("All role permissions updated");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const resetDefaultsMut = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetDefaults: true }),
      });
      if (!res.ok) throw new Error("Failed to reset defaults");
    },
    onSuccess: async () => {
      setDrafts({});
      setConfirmReset(false);
      await queryClient.invalidateQueries({ queryKey: ["roles"] });
      await checkSession();
      showToast("Reset standard role permissions to defaults");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const createRoleMut = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newRoleLabel,
          description: newRoleDesc,
          allowedNavs: ["overview", "patients"],
          allowedTabs: ["tab:patient_vitals"],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create role");
      return json.data;
    },
    onSuccess: () => {
      setNewRoleLabel("");
      setNewRoleDesc("");
      setNewRoleOpen(false);
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      showToast("Custom role created");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const deleteRoleMut = useMutation({
    mutationFn: async (roleKey: string) => {
      const res = await fetch(
        `/api/roles?role=${encodeURIComponent(roleKey)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete role");
    },
    onSuccess: () => {
      setConfirmDeleteRole(null);
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      showToast("Custom role removed");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const anyDirty = roles.some(isDirty);

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-center gap-2.5 text-xs text-ink-2">
          <Shield className="h-4 w-4 text-accent" />
          <span>
            Toggle exactly which <strong>Sidebar Navigation Pages</strong> and{" "}
            <strong>Module Sub-Tabs</strong> each role can access across MediFlow Control Tower.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={() => setNewRoleOpen(true)}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2 text-xs font-bold text-ink hover:bg-bg-2"
          >
            <Plus className="h-3.5 w-3.5" />
            Custom Role
          </button>
          {anyDirty && (
            <button
              type="button"
              onClick={() => saveAllDirtyMut.mutate()}
              disabled={saveAllDirtyMut.isPending}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-accent-hover disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saveAllDirtyMut.isPending ? "Saving…" : "Save All Changes"}
            </button>
          )}
        </div>
      </div>

      {/* Role Cards Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {roles.map((r) => {
          const perms = getRolePerms(r);
          const dirty = isDirty(r);
          return (
            <div
              key={r.role}
              className={cn(
                "flex flex-col justify-between rounded-2xl border bg-card p-4 shadow-card",
                dirty ? "border-accent" : "border-border"
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-serif text-base font-medium text-ink">
                      {r.label}
                    </div>
                    <div className="font-mono text-[10px] text-ink-3 uppercase">
                      {r.role}
                      {r.isSystem ? "" : " · Custom"}
                    </div>
                  </div>
                  {!r.isSystem && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRole(r)}
                      className="cursor-pointer rounded-lg p-1 text-ink-4 hover:bg-status-high-bg hover:text-status-high"
                      title="Delete custom role"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-ink-3">
                  {r.description || "Custom role access profile."}
                </p>
              </div>

              <div className="mt-3 space-y-2 border-t border-border/60 pt-2.5">
                <div className="font-mono text-[10px] font-semibold text-ink-2">
                  {perms.allowedNavs.length}/{NAV_PERMISSIONS.length} Navs ·{" "}
                  {perms.allowedTabs.length}/{TAB_PERMISSIONS.length} Tabs
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllForRole(r, true)}
                    className="cursor-pointer rounded-md border border-border px-2 py-0.5 text-[10px] font-bold text-ink-2 hover:bg-bg-2"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllForRole(r, false)}
                    className="cursor-pointer rounded-md border border-border px-2 py-0.5 text-[10px] font-bold text-ink-3 hover:bg-bg-2"
                  >
                    Clear
                  </button>
                  {dirty && (
                    <button
                      type="button"
                      onClick={() => saveRoleMut.mutate(r)}
                      disabled={saveRoleMut.isPending}
                      className="ml-auto cursor-pointer rounded-md bg-accent px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-accent-hover"
                    >
                      Save
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Matrix 1: Sidebar Navigation Permissions */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="border-b border-border bg-bg/50 px-5 py-3.5">
          <h3 className="font-serif text-base font-medium text-ink">
            Sidebar Navigation & Page Access
          </h3>
          <p className="text-[11px] text-ink-3">
            Controls which sidebar links, routes, and backend endpoints each role can open
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-bg/30 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                <th className="min-w-[210px] px-4 py-3">Navigation Item</th>
                {roles.map((r) => (
                  <th key={r.role} className="px-4 py-3 text-center">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {NAV_PERMISSIONS.map((nav) => (
                <tr key={nav.key} className="hover:bg-bg/40">
                  <td className="px-4 py-2.5">
                    <div className="font-bold text-ink">{nav.label}</div>
                    <div className="font-mono text-[10px] text-ink-4">
                      {nav.href} · {nav.group}
                    </div>
                  </td>
                  {roles.map((r) => {
                    const checked = getRolePerms(r).allowedNavs.includes(
                      nav.key
                    );
                    const locked =
                      r.role === "admin" &&
                      (nav.key === "users" || nav.key === "settings");
                    return (
                      <td key={r.role} className="px-4 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => toggleNav(r, nav.key)}
                          title={
                            locked
                              ? "Required for Admin"
                              : `Toggle ${nav.label} for ${r.label}`
                          }
                          className={cn(
                            "inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 transition-colors",
                            checked
                              ? "text-accent hover:bg-accent/10"
                              : "text-ink-4 hover:bg-bg-2 hover:text-ink-2"
                          )}
                        >
                          {locked ? (
                            <Lock className="h-4 w-4 text-accent" />
                          ) : checked ? (
                            <CheckSquare className="h-4 w-4" />
                          ) : (
                            <Square className="h-4 w-4" />
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Matrix 2: Module Sub-Tabs Access */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="border-b border-border bg-bg/50 px-5 py-3.5">
          <h3 className="font-serif text-base font-medium text-ink">
            Module Sub-Tabs Access
          </h3>
          <p className="text-[11px] text-ink-3">
            Fine-grained control over tabs inside Patient 360° Charts, Laboratory, Staff & OTPs, and Audit & Records
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-bg/30 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                <th className="min-w-[230px] px-4 py-3">Tab Name</th>
                {roles.map((r) => (
                  <th key={r.role} className="px-4 py-3 text-center">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {TAB_PERMISSIONS.map((tab) => (
                <tr key={tab.key} className="hover:bg-bg/40">
                  <td className="px-4 py-2.5">
                    <div className="font-bold text-ink">{tab.label}</div>
                    <div className="font-mono text-[10px] text-ink-4">
                      Parent Nav: {tab.module}
                    </div>
                  </td>
                  {roles.map((r) => {
                    const checked = getRolePerms(r).allowedTabs.includes(
                      tab.key
                    );
                    const locked =
                      r.role === "admin" &&
                      (tab.key === "tab:users_roles" ||
                        tab.key === "tab:users_staff");
                    return (
                      <td key={r.role} className="px-4 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => toggleTab(r, tab.key)}
                          title={
                            locked
                              ? "Required for Admin"
                              : `Toggle ${tab.label} for ${r.label}`
                          }
                          className={cn(
                            "inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 transition-colors",
                            checked
                              ? "text-status-normal hover:bg-status-normal-bg"
                              : "text-ink-4 hover:bg-bg-2 hover:text-ink-2"
                          )}
                        >
                          {locked ? (
                            <Lock className="h-4 w-4 text-accent" />
                          ) : checked ? (
                            <CheckSquare className="h-4 w-4" />
                          ) : (
                            <Square className="h-4 w-4" />
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Custom Role Modal */}
      <Modal
        open={newRoleOpen}
        onClose={() => setNewRoleOpen(false)}
        title="Create Custom Staff Role"
        subtitle="Define a new role that can be assigned to staff and configured in the permission matrix"
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRoleMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block font-mono text-[10px] font-semibold tracking-wider text-ink-3 uppercase">
              Role Display Name *
            </label>
            <input
              type="text"
              value={newRoleLabel}
              onChange={(e) => setNewRoleLabel(e.target.value)}
              placeholder="e.g. Front Desk Receptionist"
              required
              className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="mb-1 block font-mono text-[10px] font-semibold tracking-wider text-ink-3 uppercase">
              Description
            </label>
            <textarea
              rows={2}
              value={newRoleDesc}
              onChange={(e) => setNewRoleDesc(e.target.value)}
              placeholder="Summary of responsibilities…"
              className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-accent"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewRoleOpen(false)}
              className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createRoleMut.isPending}
              className="cursor-pointer rounded-xl bg-accent px-5 py-2 text-xs font-bold text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {createRoleMut.isPending ? "Creating…" : "Create Role"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => resetDefaultsMut.mutate()}
        loading={resetDefaultsMut.isPending}
        title="Reset Role Permissions to Defaults?"
        message="This will restore the standard navigation & tab permissions for Administrator, Doctor, Lab Scientist, Pharmacist, and Nurse. Custom roles will remain untouched."
        confirmLabel="Reset Defaults"
      />

      <ConfirmDialog
        open={!!confirmDeleteRole}
        onClose={() => setConfirmDeleteRole(null)}
        onConfirm={() =>
          confirmDeleteRole && deleteRoleMut.mutate(confirmDeleteRole.role)
        }
        loading={deleteRoleMut.isPending}
        title="Delete Custom Role?"
        message={`Delete "${confirmDeleteRole?.label}"? Any staff members currently assigned to this role will be reassigned to Doctor / Clinician.`}
      />
    </div>
  );
}
