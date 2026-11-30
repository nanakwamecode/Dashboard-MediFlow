"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Edit3, Plus, Search, Trash2 } from "lucide-react";
import ControlShell from "@/components/layout/ControlShell";
import ConsultationFormModal from "@/components/modals/ConsultationFormModal";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useToast } from "@/components/common/ToastProvider";
import { downloadCsv, formatFullDate } from "@/lib/utils";
import type { ConsultationRecord } from "@/types";

export default function ConsultationsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ConsultationRecord | null>(null);
  const [confirmDelete, setConfirmDelete] =
    useState<ConsultationRecord | null>(null);

  const { data: rows = [], isLoading } = useQuery<ConsultationRecord[]>({
    queryKey: ["consultations"],
    queryFn: async () => {
      const res = await fetch("/api/consultations");
      if (!res.ok) throw new Error("Failed to load consultations");
      return (await res.json()).data;
    },
  });

  const doctors = useMemo(
    () =>
      Array.from(
        new Set(rows.map((r) => r.doctorId).filter(Boolean))
      ).sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((c) => {
      if (doctorFilter !== "all" && c.doctorId !== doctorFilter) return false;
      if (!q) return true;
      return (
        (c.ptName || "").toLowerCase().includes(q) ||
        (c.ptOpd || "").toLowerCase().includes(q) ||
        (c.doctorId || "").toLowerCase().includes(q) ||
        (c.diagnosis || "").toLowerCase().includes(q) ||
        (c.symptoms || "").toLowerCase().includes(q)
      );
    });
  }, [rows, search, doctorFilter]);

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/consultations/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete consultation");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["consultations"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("Consultation deleted");
      setConfirmDelete(null);
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  return (
    <ControlShell
      title="Consultations & Encounters"
      subtitle={`${rows.length} clinical consultations recorded · Filter by attending clinician or diagnosis`}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              downloadCsv(
                `mediflow-consultations-${new Date().toISOString().slice(0, 10)}.csv`,
                [
                  "ID",
                  "Patient",
                  "OPD",
                  "Clinician",
                  "Time",
                  "Symptoms",
                  "Diagnosis",
                  "Notes",
                ],
                filtered.map((c) => [
                  c.id,
                  c.ptName ?? "",
                  c.ptOpd ?? "",
                  c.doctorId,
                  c.time,
                  c.symptoms ?? "",
                  c.diagnosis ?? "",
                  c.notes ?? "",
                ])
              );
              showToast("Consultations exported to CSV");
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
            New Consultation
          </button>
        </div>
      }
    >
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-4" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient, symptoms, diagnosis, clinician…"
            className="w-full rounded-xl border border-border bg-card py-2.5 pr-4 pl-10 text-xs font-medium text-ink outline-none focus:border-accent"
          />
        </div>
        <select
          value={doctorFilter}
          onChange={(e) => setDoctorFilter(e.target.value)}
          className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs font-bold text-ink outline-none focus:border-accent"
        >
          <option value="all">All Clinicians ({doctors.length})</option>
          {doctors.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3">
        {isLoading ? (
          <div className="rounded-2xl border border-border bg-card p-12 text-center text-xs text-ink-3">
            Loading consultations…
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-12 text-center text-xs text-ink-3">
            No consultations match the current filter.
          </div>
        ) : (
          filtered.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-border bg-card p-5 shadow-card transition-shadow hover:shadow-lg"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/patients/${c.patientId}`}
                      className="text-sm font-bold text-ink hover:text-accent hover:underline"
                    >
                      {c.ptName}
                    </Link>
                    {c.ptOpd && (
                      <span className="font-mono text-[11px] text-ink-3">
                        ({c.ptOpd})
                      </span>
                    )}
                    <span className="rounded-full bg-blue-bg px-2.5 py-0.5 font-mono text-[11px] font-bold text-blue">
                      {c.doctorId}
                    </span>
                  </div>
                  <div className="mt-1 font-serif text-base font-medium text-ink">
                    {c.diagnosis || "Diagnosis not specified"}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-ink-3">
                    {formatFullDate(c.time)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(c);
                      setModalOpen(true);
                    }}
                    className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:bg-bg-2 hover:text-ink"
                    title="Edit consultation"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(c)}
                    className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:border-status-high-border hover:bg-status-high-bg hover:text-status-high"
                    title="Delete consultation"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {(c.symptoms || c.notes) && (
                <div className="mt-3 grid grid-cols-1 gap-3 border-t border-border/60 pt-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="font-mono text-[10px] font-bold text-ink-3 uppercase">
                      Symptoms:
                    </span>{" "}
                    <span className="text-ink-2">{c.symptoms || "—"}</span>
                  </div>
                  <div>
                    <span className="font-mono text-[10px] font-bold text-ink-3 uppercase">
                      Clinical Notes:
                    </span>{" "}
                    <span className="text-ink-2">{c.notes || "—"}</span>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <ConsultationFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        consultation={editing}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteMut.mutate(confirmDelete.id)}
        loading={deleteMut.isPending}
        title="Delete Consultation Record?"
        message={`Delete consultation #${confirmDelete?.id} for ${confirmDelete?.ptName}?`}
      />
    </ControlShell>
  );
}
