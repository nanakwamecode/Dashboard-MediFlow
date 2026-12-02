"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Edit3,
  KeyRound,
  Plus,
  ShieldAlert,
  Sliders,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import ControlShell from "@/components/layout/ControlShell";
import Modal from "@/components/common/Modal";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import RolePermissionsMatrix from "@/components/users/RolePermissionsMatrix";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import { NAV_PERMISSIONS, TAB_PERMISSIONS } from "@/lib/permissions";
import { cn, formatFullDate } from "@/lib/utils";
import type { OtpCodeRow, RolePermission, StaffMember } from "@/types";

export default function UsersPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const currentUser = useAuthStore((s) => s.user);
  const checkSession = useAuthStore((s) => s.checkSession);

  const allowedTabs = currentUser?.allowedTabs ?? [];
  const canStaff = allowedTabs.includes("tab:users_staff");
  const canRoles = allowedTabs.includes("tab:users_roles");
  const canOtps = allowedTabs.includes("tab:users_otps");

  const defaultTab = canStaff ? "staff" : canRoles ? "roles" : "otps";
  const [selectedTab, setSelectedTab] = useState<"staff" | "roles" | "otps">(
    defaultTab
  );
  const tab =
    (selectedTab === "staff" && canStaff) ||
    (selectedTab === "roles" && canRoles) ||
    (selectedTab === "otps" && canOtps)
      ? selectedTab
      : defaultTab;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<StaffMember | null>(null);

  const { data: staff = [], isLoading: staffLoading } = useQuery<StaffMember[]>({
    queryKey: ["staff"],
    queryFn: async () => {
      const res = await fetch("/api/users");
      if (!res.ok) throw new Error("Failed to fetch staff");
      return (await res.json()).data;
    },
    enabled: canStaff,
  });

  const { data: rolesData, isLoading: rolesLoading } = useQuery<{
    roles: RolePermission[];
  }>({
    queryKey: ["roles"],
    queryFn: async () => {
      const res = await fetch("/api/roles");
      if (!res.ok) throw new Error("Failed to fetch roles");
      return (await res.json()).data;
    },
  });

  const roles = rolesData?.roles ?? [];

  const { data: otps = [], isLoading: otpsLoading } = useQuery<OtpCodeRow[]>({
    queryKey: ["otps"],
    queryFn: async () => {
      const res = await fetch("/api/otps");
      if (!res.ok) throw new Error("Failed to fetch OTPs");
      return (await res.json()).data;
    },
    enabled: canOtps,
  });

  const toggleStatusMut = useMutation({
    mutationFn: async (member: StaffMember) => {
      const next = member.status === "active" ? "suspended" : "active";
      const res = await fetch(`/api/users/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Status change failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("Account status updated");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      setConfirmDelete(null);
      showToast("Staff account deleted");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const otpActionMut = useMutation({
    mutationFn: async (payload: {
      action: "purge_expired" | "invalidate_active" | "delete_one";
      id?: number;
    }) => {
      const res = await fetch("/api/otps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "OTP action failed");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["otps"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("OTP security action completed");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const roleLabelMap = new Map(roles.map((r) => [r.role, r.label]));

  return (
    <ControlShell
      title="Staff, Roles & Access Control"
      subtitle={`${staff.length} registered MediFlow operators · Control which navs & tabs every role or user can access`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-border bg-card p-1">
            {canStaff && (
              <button
                type="button"
                onClick={() => setSelectedTab("staff")}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold",
                  tab === "staff"
                    ? "bg-accent text-white"
                    : "text-ink-3 hover:text-ink"
                )}
              >
                Staff ({staff.length})
              </button>
            )}
            {canRoles && (
              <button
                type="button"
                onClick={() => setSelectedTab("roles")}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold",
                  tab === "roles"
                    ? "bg-accent text-white"
                    : "text-ink-3 hover:text-ink"
                )}
              >
                Role Access ({roles.length})
              </button>
            )}
            {canOtps && (
              <button
                type="button"
                onClick={() => setSelectedTab("otps")}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold",
                  tab === "otps"
                    ? "bg-accent text-white"
                    : "text-ink-3 hover:text-ink"
                )}
              >
                OTP Monitor ({otps.length})
              </button>
            )}
          </div>
          {tab === "staff" && canStaff && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Staff
            </button>
          )}
        </div>
      }
    >
      {!canStaff && !canRoles && !canOtps ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-xs font-semibold text-ink-3">
          No sub-tabs under Staff & Roles are enabled for your account.
        </div>
      ) : tab === "staff" ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-bg/60 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3">Role & Access</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Clinical Attribution</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {staffLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-ink-3">
                      Loading staff directory…
                    </td>
                  </tr>
                ) : (
                  staff.map((m) => {
                    const isSelf = m.id === currentUser?.id;
                    const hasCustom =
                      Array.isArray(m.customNavs) ||
                      Array.isArray(m.customTabs);
                    return (
                      <tr key={m.id} className="hover:bg-bg/40">
                        <td className="px-4 py-3">
                          <div className="text-sm font-bold text-ink">
                            {m.displayName}{" "}
                            {isSelf && (
                              <span className="ml-1 rounded bg-accent/12 px-1.5 py-0.5 font-mono text-[10px] text-accent">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-ink-3">
                            @{m.username}
                            {m.phone ? ` · ${m.phone}` : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-ink-2">
                              {roleLabelMap.get(m.role) ||
                                m.role.replace("_", " ")}
                            </span>
                            {hasCustom && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-bg px-2 py-0.5 font-mono text-[10px] font-bold text-blue">
                                <Sliders className="h-2.5 w-2.5" />
                                Custom Override
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-ink-3">
                            {m.department}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-block rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                              m.status === "suspended"
                                ? "bg-status-high-bg text-status-high"
                                : "bg-status-normal-bg text-status-normal"
                            )}
                          >
                            {m.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-ink-2">
                          Consults:{m.consultationsCount} · Labs:
                          {m.labsRequestedCount} · Rx:{m.prescriptionsCount}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-ink-3">
                          {formatFullDate(m.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(m);
                                setModalOpen(true);
                              }}
                              title="Edit Role / Access / Reset Password"
                              className="flex cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-bold text-ink-2 hover:bg-bg-2"
                            >
                              <Edit3 className="h-3 w-3" />
                              Role & Access
                            </button>
                            {!isSelf && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => toggleStatusMut.mutate(m)}
                                  title={
                                    m.status === "active"
                                      ? "Suspend Account"
                                      : "Activate Account"
                                  }
                                  className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:bg-bg-2 hover:text-ink"
                                >
                                  {m.status === "active" ? (
                                    <UserX className="h-3.5 w-3.5" />
                                  ) : (
                                    <UserCheck className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete(m)}
                                  className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:border-status-high-border hover:bg-status-high-bg hover:text-status-high"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "roles" ? (
        rolesLoading ? (
          <div className="rounded-2xl border border-border bg-card p-12 text-center text-xs text-ink-3">
            Loading role permission matrix…
          </div>
        ) : (
          <RolePermissionsMatrix roles={roles} />
        )
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
            <div className="flex items-center gap-2 text-xs text-ink-2">
              <ShieldAlert className="h-4 w-4 text-accent" />
              <span>
                Monitor SMS OTP registration & password-reset tokens issued by MediFlow
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => otpActionMut.mutate({ action: "purge_expired" })}
                className="cursor-pointer rounded-xl border border-border bg-bg px-3 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
              >
                Purge Expired
              </button>
              <button
                type="button"
                onClick={() =>
                  otpActionMut.mutate({ action: "invalidate_active" })
                }
                className="cursor-pointer rounded-xl bg-accent px-3 py-2 text-xs font-bold text-white hover:bg-accent-hover"
              >
                Invalidate All Active
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-bg/60 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {otpsLoading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-ink-3">
                      Loading OTP records…
                    </td>
                  </tr>
                ) : otps.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-ink-3">
                      No OTP verification logs found.
                    </td>
                  </tr>
                ) : (
                  otps.map((o) => {
                    const expired = new Date(o.expiresAt) <= new Date();
                    const state =
                      o.used === 1
                        ? "used"
                        : expired
                          ? "expired"
                          : "active";
                    return (
                      <tr key={o.id} className="hover:bg-bg/40">
                        <td className="px-4 py-3 font-mono font-bold text-ink">
                          {o.phone}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] uppercase text-ink-2">
                          {o.type}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-ink">
                          {o.code}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                              state === "active"
                                ? "bg-status-normal-bg text-status-normal"
                                : "bg-bg-2 text-ink-3"
                            )}
                          >
                            {state}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-ink-3">
                          {formatFullDate(o.expiresAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              otpActionMut.mutate({
                                action: "delete_one",
                                id: o.id,
                              })
                            }
                            className="cursor-pointer rounded-lg border border-border px-2.5 py-1 text-[11px] font-bold text-status-high hover:bg-status-high-bg"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <StaffModalForm
          key={editing?.id ?? "new-staff"}
          editing={editing}
          roles={roles}
          currentUserId={currentUser?.id}
          onClose={() => setModalOpen(false)}
          onSaved={checkSession}
        />
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteMut.mutate(confirmDelete.id)}
        loading={deleteMut.isPending}
        title="Delete Staff Account?"
        message={`Permanently delete @${confirmDelete?.username} (${confirmDelete?.displayName})? They will immediately lose access to MediFlow.`}
      />
    </ControlShell>
  );
}

function StaffModalForm({
  editing,
  roles,
  currentUserId,
  onClose,
  onSaved,
}: {
  editing: StaffMember | null;
  roles: RolePermission[];
  currentUserId?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const initialRole = editing?.role ?? "doctor";
  const roleDefaults = roles.find((r) => r.role === initialRole);

  const [username, setUsername] = useState(editing?.username ?? "");
  const [displayName, setDisplayName] = useState(editing?.displayName ?? "");
  const [phone, setPhone] = useState(editing?.phone ?? "");
  const [role, setRole] = useState(initialRole);
  const [department, setDepartment] = useState(
    editing?.department ?? "General OPD"
  );
  const [status, setStatus] = useState<"active" | "suspended">(
    editing?.status ?? "active"
  );
  const [password, setPassword] = useState("");
  const [notes, setNotes] = useState(editing?.notes ?? "");

  const hasInitialOverride =
    Array.isArray(editing?.customNavs) || Array.isArray(editing?.customTabs);
  const [useCustomOverride, setUseCustomOverride] = useState(hasInitialOverride);
  const [customNavs, setCustomNavs] = useState<string[]>(
    editing?.customNavs ?? roleDefaults?.allowedNavs ?? []
  );
  const [customTabs, setCustomTabs] = useState<string[]>(
    editing?.customTabs ?? roleDefaults?.allowedTabs ?? []
  );

  const selectedRoleDef = roles.find((r) => r.role === role);

  const handleRoleChange = (nextRole: string) => {
    setRole(nextRole);
    const found = roles.find((r) => r.role === nextRole);
    if (found && !useCustomOverride) {
      setCustomNavs(found.allowedNavs);
      setCustomTabs(found.allowedTabs);
    }
  };

  const handleToggleOverride = (enabled: boolean) => {
    setUseCustomOverride(enabled);
    if (enabled && selectedRoleDef) {
      setCustomNavs((prev) =>
        prev.length > 0 ? prev : selectedRoleDef.allowedNavs
      );
      setCustomTabs((prev) =>
        prev.length > 0 ? prev : selectedRoleDef.allowedTabs
      );
    }
  };

  const toggleCustomNav = (key: string) => {
    setCustomNavs((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleCustomTab = (key: string) => {
    setCustomTabs((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      const overridePayload = useCustomOverride
        ? { customNavs, customTabs }
        : { customNavs: null, customTabs: null };

      const res = await fetch(
        editing ? `/api/users/${editing.id}` : "/api/users",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editing
              ? {
                  displayName,
                  phone,
                  role,
                  department,
                  status,
                  notes,
                  ...overridePayload,
                  ...(password.trim() ? { newPassword: password } : {}),
                }
              : {
                  username,
                  displayName,
                  phone,
                  role,
                  department,
                  password,
                  notes,
                  ...overridePayload,
                }
          ),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save staff account");
      return json.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
      await onSaved();
      showToast(editing ? "Staff account updated" : "Staff account created");
      onClose();
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const inputClass =
    "w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-accent";
  const labelClass =
    "mb-1 block font-mono text-[10px] font-semibold tracking-wider text-ink-3 uppercase";

  return (
    <Modal
      open
      onClose={onClose}
      title={
        editing
          ? `Manage Staff & Access — @${editing.username}`
          : "Create MediFlow Staff Account"
      }
      maxWidth="max-w-2xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMut.mutate();
        }}
        className="space-y-4"
      >
        {!editing && (
          <div>
            <label className={labelClass}>Username *</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className={inputClass}
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Display Name *</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Assigned Role</label>
            <select
              value={role}
              onChange={(e) => handleRoleChange(e.target.value)}
              className={inputClass}
            >
              {roles.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Department</label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {/* Role preview & optional per-user custom nav/tab overrides */}
        <div className="rounded-xl border border-border bg-bg/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-ink">
                Nav & Tab Access Control
              </div>
              <div className="text-[11px] text-ink-3">
                {useCustomOverride
                  ? "Custom per-user permissions active (overrides role defaults)"
                  : `Inherits "${selectedRoleDef?.label ?? role}" role permissions`}
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-ink-2">
              <input
                type="checkbox"
                checked={useCustomOverride}
                onChange={(e) => handleToggleOverride(e.target.checked)}
                className="accent-accent"
              />
              <span>Custom Override</span>
            </label>
          </div>

          {!useCustomOverride ? (
            <div className="flex flex-wrap gap-1.5">
              {(selectedRoleDef?.allowedNavs ?? []).map((n) => {
                const def = NAV_PERMISSIONS.find((x) => x.key === n);
                return (
                  <span
                    key={n}
                    className="rounded-lg border border-border bg-card px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-2"
                  >
                    {def?.label || n}
                  </span>
                );
              })}
              {(selectedRoleDef?.allowedNavs?.length ?? 0) === 0 && (
                <span className="text-[11px] text-ink-4">
                  No navigation items granted by this role yet.
                </span>
              )}
            </div>
          ) : (
            <div className="space-y-3 border-t border-border/60 pt-3">
              <div>
                <div className="mb-1.5 font-mono text-[10px] font-bold text-ink-3 uppercase">
                  Allowed Sidebar Nav Items
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {NAV_PERMISSIONS.map((n) => {
                    const checked = customNavs.includes(n.key);
                    return (
                      <label
                        key={n.key}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold",
                          checked
                            ? "border-accent/40 bg-accent/10 text-ink"
                            : "border-border bg-card text-ink-3"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCustomNav(n.key)}
                          className="accent-accent"
                        />
                        <span className="truncate">{n.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-mono text-[10px] font-bold text-ink-3 uppercase">
                  Allowed Module Sub-Tabs
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {TAB_PERMISSIONS.map((t) => {
                    const checked = customTabs.includes(t.key);
                    return (
                      <label
                        key={t.key}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold",
                          checked
                            ? "border-status-normal-border bg-status-normal-bg text-ink"
                            : "border-border bg-card text-ink-3"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCustomTab(t.key)}
                          className="accent-accent"
                        />
                        <span className="truncate">{t.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {editing && (
          <div>
            <label className={labelClass}>Account Status</label>
            <select
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as "active" | "suspended")
              }
              disabled={editing.id === currentUserId}
              className={inputClass}
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        )}

        <div>
          <label className={labelClass}>
            {editing ? (
              <span className="inline-flex items-center gap-1">
                <KeyRound className="h-3 w-3" /> Reset Password (leave blank to
                keep current)
              </span>
            ) : (
              "Initial Password * (min 4 chars)"
            )}
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required={!editing}
            minLength={editing && !password ? undefined : 4}
            placeholder={editing ? "Optional new password…" : "Password"}
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Staff Notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saveMut.isPending}
            className="cursor-pointer rounded-xl bg-accent px-5 py-2 text-xs font-bold text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {saveMut.isPending
              ? "Saving…"
              : editing
                ? "Update Account"
                : "Create Staff"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
