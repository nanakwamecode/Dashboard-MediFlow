"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Edit3,
  KeyRound,
  Plus,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import ControlShell from "@/components/layout/ControlShell";
import Modal from "@/components/common/Modal";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import { STAFF_ROLES } from "@/lib/clinical";
import { cn, formatFullDate } from "@/lib/utils";
import type { OtpCodeRow, StaffMember } from "@/types";

export default function UsersPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const currentUser = useAuthStore((s) => s.user);

  const [tab, setTab] = useState<"staff" | "otps">("staff");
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
  });

  const { data: otps = [], isLoading: otpsLoading } = useQuery<OtpCodeRow[]>({
    queryKey: ["otps"],
    queryFn: async () => {
      const res = await fetch("/api/otps");
      if (!res.ok) throw new Error("Failed to fetch OTPs");
      return (await res.json()).data;
    },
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

  return (
    <ControlShell
      title="Staff Accounts & OTP Security"
      subtitle={`${staff.length} registered MediFlow operators · Role management, password resets & OTP audit`}
      actions={
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setTab("staff")}
              className={cn(
                "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold",
                tab === "staff"
                  ? "bg-accent text-white"
                  : "text-ink-3 hover:text-ink"
              )}
            >
              Staff ({staff.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("otps")}
              className={cn(
                "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold",
                tab === "otps"
                  ? "bg-accent text-white"
                  : "text-ink-3 hover:text-ink"
              )}
            >
              OTP Monitor ({otps.length})
            </button>
          </div>
          {tab === "staff" && (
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
      {tab === "staff" ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-bg/60 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3">Role & Dept</th>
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
                          <div className="font-bold capitalize text-ink-2">
                            {m.role.replace("_", " ")}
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
                              title="Edit / Reset Password"
                              className="flex cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-bold text-ink-2 hover:bg-bg-2"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit / Reset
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
          currentUserId={currentUser?.id}
          onClose={() => setModalOpen(false)}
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
  currentUserId,
  onClose,
}: {
  editing: StaffMember | null;
  currentUserId?: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [username, setUsername] = useState(editing?.username ?? "");
  const [displayName, setDisplayName] = useState(editing?.displayName ?? "");
  const [phone, setPhone] = useState(editing?.phone ?? "");
  const [role, setRole] = useState(editing?.role ?? "doctor");
  const [department, setDepartment] = useState(
    editing?.department ?? "General OPD"
  );
  const [status, setStatus] = useState<"active" | "suspended">(
    editing?.status ?? "active"
  );
  const [password, setPassword] = useState("");
  const [notes, setNotes] = useState(editing?.notes ?? "");

  const saveMut = useMutation({
    mutationFn: async () => {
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
                }
          ),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save staff account");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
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
          ? `Manage Staff — @${editing.username}`
          : "Create MediFlow Staff Account"
      }
      maxWidth="max-w-lg"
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
            <label className={labelClass}>Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className={inputClass}
            >
              {STAFF_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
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
