"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import ControlShell from "@/components/layout/ControlShell";
import PrescriptionFormModal from "@/components/modals/PrescriptionFormModal";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useToast } from "@/components/common/ToastProvider";
import { cn, downloadCsv, formatFullDate } from "@/lib/utils";
import type { PrescriptionRecord, PrescriptionStatus } from "@/types";

export default function PharmacyPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | PrescriptionStatus
  >("all");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PrescriptionRecord | null>(null);
  const [confirmDelete, setConfirmDelete] =
    useState<PrescriptionRecord | null>(null);

  const { data: rows = [], isLoading } = useQuery<PrescriptionRecord[]>({
    queryKey: ["prescriptions"],
    queryFn: async () => {
      const res = await fetch("/api/prescriptions");
      if (!res.ok) throw new Error("Failed to fetch prescriptions");
      return (await res.json()).data;
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (r.ptName || "").toLowerCase().includes(q) ||
        (r.ptOpd || "").toLowerCase().includes(q) ||
        r.medication.toLowerCase().includes(q) ||
        r.prescribedBy.toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter]);

  const statusMut = useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: number;
      status: PrescriptionStatus;
    }) => {
      const res = await fetch(`/api/prescriptions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to update status");
    },
    onSuccess: (_d, v) => {
      queryClient.invalidateQueries({ queryKey: ["prescriptions"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast(`Prescription marked ${v.status}`);
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const bulkMut = useMutation({
    mutationFn: async (action: "dispense" | "cancel" | "delete") => {
      const res = await fetch("/api/prescriptions/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids: selectedIds }),
      });
      if (!res.ok) throw new Error("Bulk action failed");
    },
    onSuccess: (_d, action) => {
      queryClient.invalidateQueries({ queryKey: ["prescriptions"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      setSelectedIds([]);
      showToast(`Bulk ${action} completed`);
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/prescriptions/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prescriptions"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("Prescription deleted");
      setConfirmDelete(null);
    },
  });

  const toggleAll = () => {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((r) => r.id));
    }
  };

  const toggleOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <ControlShell
      title="Pharmacy & Dispensing Control"
      subtitle={`${rows.filter((r) => r.status === "pending").length} pending · ${rows.filter((r) => r.status === "dispensed").length} dispensed`}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              downloadCsv(
                `mediflow-pharmacy-${new Date().toISOString().slice(0, 10)}.csv`,
                [
                  "ID",
                  "Patient",
                  "OPD",
                  "Medication",
                  "Dosage",
                  "Instructions",
                  "Prescribed By",
                  "Status",
                  "Prescribed At",
                  "Dispensed At",
                ],
                filtered.map((r) => [
                  r.id,
                  r.ptName ?? "",
                  r.ptOpd ?? "",
                  r.medication,
                  r.dosage,
                  r.instructions,
                  r.prescribedBy,
                  r.status,
                  r.timePrescribed,
                  r.timeDispensed ?? "",
                ])
              );
              showToast("Prescriptions exported to CSV");
            }}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Issue Rx
          </button>
        </div>
      }
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-4" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, medication, or prescriber…"
              className="w-full rounded-xl border border-border bg-card py-2.5 pr-4 pl-10 text-xs font-medium text-ink outline-none focus:border-accent"
            />
          </div>

          <div className="flex gap-1.5">
            {(["all", "pending", "dispensed", "cancelled"] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    "cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold capitalize transition-colors",
                    statusFilter === st
                      ? "border-accent bg-accent text-white"
                      : "border-border bg-card text-ink-2 hover:bg-bg-2"
                  )}
                >
                  {st}
                </button>
              )
            )}
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5 shadow-sm">
            <span className="text-xs font-bold text-ink">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => bulkMut.mutate("dispense")}
              className="cursor-pointer rounded-lg bg-status-normal px-2.5 py-1 text-[11px] font-bold text-white"
            >
              Bulk Dispense
            </button>
            <button
              type="button"
              onClick={() => bulkMut.mutate("cancel")}
              className="cursor-pointer rounded-lg border border-border px-2.5 py-1 text-[11px] font-bold text-ink-2 hover:bg-bg-2"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => bulkMut.mutate("delete")}
              className="cursor-pointer rounded-lg bg-accent px-2.5 py-1 text-[11px] font-bold text-white"
            >
              Delete
            </button>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-bg/60 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={
                      filtered.length > 0 &&
                      selectedIds.length === filtered.length
                    }
                    onChange={toggleAll}
                    className="accent-accent"
                  />
                </th>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Medication & Dosage</th>
                <th className="px-4 py-3">Prescriber</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Prescribed</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-ink-3">
                    Loading pharmacy prescriptions…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-ink-3">
                    No prescriptions found.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-bg/40">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(r.id)}
                        onChange={() => toggleOne(r.id)}
                        className="accent-accent"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/patients/${r.patientId}`}
                        className="text-sm font-bold text-ink hover:text-accent hover:underline"
                      >
                        {r.ptName}
                      </Link>
                      <div className="font-mono text-[11px] text-ink-3">
                        {r.ptOpd || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-ink">
                        {r.medication}{" "}
                        <span className="font-mono text-[11px] font-normal text-ink-2">
                          · {r.dosage}
                        </span>
                      </div>
                      <div className="max-w-xs truncate text-ink-3">
                        {r.instructions}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-2">{r.prescribedBy}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-block rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                          r.status === "dispensed"
                            ? "bg-status-normal-bg text-status-normal"
                            : r.status === "cancelled"
                              ? "bg-status-high-bg text-status-high"
                              : "bg-amber-100 text-amber-800"
                        )}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-3">
                      {formatFullDate(r.timePrescribed)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {r.status === "pending" && (
                          <button
                            type="button"
                            onClick={() =>
                              statusMut.mutate({ id: r.id, status: "dispensed" })
                            }
                            className="flex cursor-pointer items-center gap-1 rounded-lg bg-status-normal px-2.5 py-1.5 text-[11px] font-bold text-white"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Dispense
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(r);
                            setModalOpen(true);
                          }}
                          className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:bg-bg-2 hover:text-ink"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(r)}
                          className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:border-status-high-border hover:bg-status-high-bg hover:text-status-high"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PrescriptionFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        prescription={editing}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteMut.mutate(confirmDelete.id)}
        loading={deleteMut.isPending}
        title="Delete Prescription?"
        message={`Delete ${confirmDelete?.medication} prescription for ${confirmDelete?.ptName}?`}
      />
    </ControlShell>
  );
}
