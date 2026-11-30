"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Edit3,
  ExternalLink,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import ControlShell from "@/components/layout/ControlShell";
import PatientFormModal from "@/components/modals/PatientFormModal";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useToast } from "@/components/common/ToastProvider";
import { classifyBp } from "@/lib/clinical";
import { cn, downloadCsv, formatDateOnly, getInitials } from "@/lib/utils";
import type { Patient } from "@/types";

export default function PatientsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Patient | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const { data: patients = [], isLoading } = useQuery<Patient[]>({
    queryKey: ["patients"],
    queryFn: async () => {
      const res = await fetch("/api/patients");
      if (!res.ok) throw new Error("Failed to fetch patients");
      return (await res.json()).data;
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      if (genderFilter !== "all" && (p.gender || "") !== genderFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.opdNumber || "").toLowerCase().includes(q) ||
        (p.phone || "").toLowerCase().includes(q) ||
        (p.town || "").toLowerCase().includes(q)
      );
    });
  }, [patients, search, genderFilter]);

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/patients/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete patient");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("Patient record deleted");
      setConfirmDelete(null);
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const bulkDeleteMut = useMutation({
    mutationFn: async (ids: string[]) => {
      const res = await fetch("/api/patients/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", ids }),
      });
      if (!res.ok) throw new Error("Bulk delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      showToast("Selected patient records deleted");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const toggleAll = () => {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((p) => p.id));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleExportCsv = () => {
    downloadCsv(
      `mediflow-patients-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "ID",
        "Name",
        "OPD Number",
        "Age",
        "Gender",
        "Phone",
        "Town",
        "Notes",
        "Vitals",
        "Consults",
        "Pending Labs",
        "Pending Rx",
        "Created",
      ],
      filtered.map((p) => [
        p.id,
        p.name,
        p.opdNumber ?? "",
        p.age ?? "",
        p.gender ?? "",
        p.phone ?? "",
        p.town ?? "",
        p.notes ?? "",
        p.vitalsCount ?? 0,
        p.consultationsCount ?? 0,
        p.pendingLabs ?? 0,
        p.pendingPrescriptions ?? 0,
        p.createdAt ?? "",
      ])
    );
    showToast("Patients exported to CSV");
  };

  return (
    <ControlShell
      title="Patients Master Registry"
      subtitle={`${patients.length} registered patient records · Full demographic & clinical chart control`}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Register Patient
          </button>
        </div>
      }
    >
      {/* Filters & Bulk Actions Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-4" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, OPD number, phone, or town…"
              className="w-full rounded-xl border border-border bg-card py-2.5 pr-4 pl-10 text-xs font-medium text-ink outline-none focus:border-accent"
            />
          </div>
          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs font-bold text-ink outline-none focus:border-accent"
          >
            <option value="all">All Genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-status-high-border bg-status-high-bg px-3 py-1.5">
            <span className="text-xs font-bold text-status-high">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => setConfirmBulkDelete(true)}
              className="cursor-pointer rounded-lg bg-accent px-2.5 py-1 text-[11px] font-bold text-white hover:bg-accent-hover"
            >
              Bulk Delete
            </button>
          </div>
        )}
      </div>

      {/* Table */}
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
                <th className="px-4 py-3">Demographics</th>
                <th className="px-4 py-3">Latest BP</th>
                <th className="px-4 py-3">Activity</th>
                <th className="px-4 py-3">Registered</th>
                <th className="px-4 py-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-ink-3">
                    Loading patient registry…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-ink-3">
                    No patients match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const bp =
                    p.latestVitals?.sys && p.latestVitals?.dia
                      ? classifyBp(p.latestVitals.sys, p.latestVitals.dia)
                      : null;

                  return (
                    <tr key={p.id} className="hover:bg-bg/40">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleOne(p.id)}
                          className="accent-accent"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/12 font-serif text-xs font-bold text-accent">
                            {getInitials(p.name)}
                          </div>
                          <div>
                            <Link
                              href={`/patients/${p.id}`}
                              className="text-sm font-bold text-ink hover:text-accent hover:underline"
                            >
                              {p.name}
                            </Link>
                            <div className="font-mono text-[11px] text-ink-3">
                              {p.opdNumber || "No OPD#"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink-2">
                        <div>
                          {[
                            p.age ? `${p.age}y` : null,
                            p.gender || null,
                            p.town || null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </div>
                        <div className="font-mono text-[11px] text-ink-3">
                          {p.phone || "No phone"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {p.latestVitals?.sys && p.latestVitals?.dia ? (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold",
                              bp?.cls === "crisis"
                                ? "bg-status-crisis-bg text-status-crisis"
                                : bp?.cls === "high"
                                  ? "bg-status-high-bg text-status-high"
                                  : bp?.cls === "elevated"
                                    ? "bg-status-elevated-bg text-status-elevated"
                                    : "bg-status-normal-bg text-status-normal"
                            )}
                          >
                            {p.latestVitals.sys}/{p.latestVitals.dia} ·{" "}
                            {bp?.label}
                          </span>
                        ) : (
                          <span className="text-ink-4">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                          <span className="rounded bg-bg-2 px-2 py-0.5 text-ink-2">
                            V:{p.vitalsCount ?? 0}
                          </span>
                          <span className="rounded bg-blue-bg px-2 py-0.5 text-blue">
                            C:{p.consultationsCount ?? 0}
                          </span>
                          <span
                            className={cn(
                              "rounded px-2 py-0.5",
                              (p.pendingLabs ?? 0) > 0
                                ? "bg-amber-100 font-bold text-amber-800"
                                : "bg-bg-2 text-ink-3"
                            )}
                          >
                            Lab:{p.pendingLabs ?? 0}/{p.labsTotal ?? 0}
                          </span>
                          <span
                            className={cn(
                              "rounded px-2 py-0.5",
                              (p.pendingPrescriptions ?? 0) > 0
                                ? "bg-status-normal-bg font-bold text-status-normal"
                                : "bg-bg-2 text-ink-3"
                            )}
                          >
                            Rx:{p.pendingPrescriptions ?? 0}/
                            {p.prescriptionsTotal ?? 0}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-ink-3">
                        {formatDateOnly(p.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/patients/${p.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-bold text-ink-2 hover:bg-bg-2"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Chart
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(p);
                              setModalOpen(true);
                            }}
                            className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:bg-bg-2 hover:text-ink"
                            title="Edit patient"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(p)}
                            className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:border-status-high-border hover:bg-status-high-bg hover:text-status-high"
                            title="Delete patient"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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

      <PatientFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        patient={editing}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteMut.mutate(confirmDelete.id)}
        loading={deleteMut.isPending}
        title="Delete Patient & All Records?"
        message={`Deleting ${confirmDelete?.name} will permanently erase all their vitals, consultations, lab investigations, and prescriptions from MediFlow.`}
        confirmLabel="Delete Permanently"
      />

      <ConfirmDialog
        open={confirmBulkDelete}
        onClose={() => setConfirmBulkDelete(false)}
        onConfirm={() => bulkDeleteMut.mutate(selectedIds)}
        loading={bulkDeleteMut.isPending}
        title="Bulk Delete Patients?"
        message={`Permanently delete ${selectedIds.length} selected patient(s) and all associated clinical records?`}
        confirmLabel={`Delete ${selectedIds.length} Patients`}
      />
    </ControlShell>
  );
}
