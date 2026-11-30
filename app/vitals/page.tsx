"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Edit3, Plus, Search, Trash2 } from "lucide-react";
import ControlShell from "@/components/layout/ControlShell";
import VitalsFormModal from "@/components/modals/VitalsFormModal";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useToast } from "@/components/common/ToastProvider";
import { classifyBp, classifyPulse, classifyTemp } from "@/lib/clinical";
import { cn, downloadCsv, formatFullDate } from "@/lib/utils";
import type { VitalsRecord } from "@/types";

export default function VitalsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "all" | "crisis" | "high" | "elevated" | "fever" | "tachy"
  >("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VitalsRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<VitalsRecord | null>(null);

  const { data: rows = [], isLoading } = useQuery<VitalsRecord[]>({
    queryKey: ["vitals"],
    queryFn: async () => {
      const res = await fetch("/api/vitals");
      if (!res.ok) throw new Error("Failed to fetch vitals");
      return (await res.json()).data;
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((v) => {
      if (q) {
        const match =
          (v.ptName || "").toLowerCase().includes(q) ||
          (v.ptOpd || "").toLowerCase().includes(q) ||
          (v.notes || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      if (filter === "crisis") {
        return (
          v.sys != null &&
          v.dia != null &&
          classifyBp(v.sys, v.dia).label === "Crisis"
        );
      }
      if (filter === "high") {
        return (
          v.sys != null &&
          v.dia != null &&
          classifyBp(v.sys, v.dia).label === "High"
        );
      }
      if (filter === "elevated") {
        return (
          v.sys != null &&
          v.dia != null &&
          classifyBp(v.sys, v.dia).label === "Elevated"
        );
      }
      if (filter === "fever") {
        return v.temperature != null && classifyTemp(v.temperature).alert;
      }
      if (filter === "tachy") {
        return v.pulse != null && classifyPulse(v.pulse).alert;
      }
      return true;
    });
  }, [rows, search, filter]);

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/vitals/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete vital");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vitals"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("Vital entry deleted");
      setConfirmDelete(null);
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  return (
    <ControlShell
      title="Vitals & Triage Surveillance"
      subtitle={`${rows.length} vital sign logs across MediFlow · Clinical threshold monitoring & full editing`}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              downloadCsv(
                `mediflow-vitals-${new Date().toISOString().slice(0, 10)}.csv`,
                [
                  "ID",
                  "Patient",
                  "OPD",
                  "Time",
                  "SYS",
                  "DIA",
                  "Pulse",
                  "Temp",
                  "RR",
                  "Weight",
                  "Height",
                  "BMI",
                  "Notes",
                ],
                filtered.map((v) => [
                  v.id,
                  v.ptName ?? "",
                  v.ptOpd ?? "",
                  v.time,
                  v.sys ?? "",
                  v.dia ?? "",
                  v.pulse ?? "",
                  v.temperature ?? "",
                  v.respiratoryRate ?? "",
                  v.weight ?? "",
                  v.height ?? "",
                  v.bmi ?? "",
                  v.notes ?? "",
                ])
              );
              showToast("Vitals exported to CSV");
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
            Log Vitals
          </button>
        </div>
      }
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-4" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by patient, OPD#, or notes…"
            className="w-full rounded-xl border border-border bg-card py-2.5 pr-4 pl-10 text-xs font-medium text-ink outline-none focus:border-accent"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "all", label: "All Readings" },
              { key: "crisis", label: "BP Crisis" },
              { key: "high", label: "High BP" },
              { key: "elevated", label: "Elevated BP" },
              { key: "fever", label: "Temp Alert" },
              { key: "tachy", label: "Pulse Alert" },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                "cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition-colors",
                filter === f.key
                  ? "border-accent bg-accent text-white"
                  : "border-border bg-card text-ink-2 hover:bg-bg-2"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-bg/60 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Blood Pressure</th>
                <th className="px-4 py-3">Pulse / Temp / RR</th>
                <th className="px-4 py-3">Anthropometry</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-ink-3">
                    Loading vitals surveillance feed…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-ink-3">
                    No vitals records match the selected criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((v) => {
                  const bp =
                    v.sys != null && v.dia != null
                      ? classifyBp(v.sys, v.dia)
                      : null;
                  return (
                    <tr key={v.id} className="hover:bg-bg/40">
                      <td className="px-4 py-3">
                        <Link
                          href={`/patients/${v.patientId}`}
                          className="text-sm font-bold text-ink hover:text-accent hover:underline"
                        >
                          {v.ptName}
                        </Link>
                        <div className="font-mono text-[11px] text-ink-3">
                          {v.ptOpd || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {bp ? (
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold",
                              bp.cls === "crisis"
                                ? "bg-status-crisis-bg text-status-crisis"
                                : bp.cls === "high"
                                  ? "bg-status-high-bg text-status-high"
                                  : bp.cls === "elevated"
                                    ? "bg-status-elevated-bg text-status-elevated"
                                    : "bg-status-normal-bg text-status-normal"
                            )}
                          >
                            {v.sys}/{v.dia} · {bp.label}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-ink-2">
                        HR: {v.pulse ?? "—"} · T: {v.temperature ?? "—"}°C · RR:{" "}
                        {v.respiratoryRate ?? "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-ink-2">
                        {v.weight ?? "—"}kg / {v.height ?? "—"}cm · BMI{" "}
                        {v.bmi ?? "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-ink-3">
                        {formatFullDate(v.time)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(v);
                              setModalOpen(true);
                            }}
                            className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:bg-bg-2 hover:text-ink"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(v)}
                            className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:border-status-high-border hover:bg-status-high-bg hover:text-status-high"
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

      <VitalsFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        vital={editing}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteMut.mutate(confirmDelete.id)}
        loading={deleteMut.isPending}
        title="Delete Vitals Record?"
        message={`Delete vitals entry #${confirmDelete?.id} for ${confirmDelete?.ptName}?`}
      />
    </ControlShell>
  );
}
