"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  FlaskConical,
  Plus,
  Printer,
  Search,
  Trash2,
} from "lucide-react";
import ControlShell from "@/components/layout/ControlShell";
import LabFormModal from "@/components/modals/LabFormModal";
import LabResultModal from "@/components/modals/LabResultModal";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import { LAB_CATEGORIES } from "@/lib/clinical";
import { openPrintableLabReport } from "@/lib/labReportPrint";
import { cn, downloadCsv, formatFullDate } from "@/lib/utils";
import type { ClinicSettings, LabRecord, LabStatus } from "@/types";

export default function LabsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userAllowedTabs = useAuthStore((s) => s.user?.allowedTabs);
  const allowedTabs = userAllowedTabs ?? [];
  const canQueue = allowedTabs.includes("tab:labs_queue");
  const canCatalog = allowedTabs.includes("tab:labs_catalog");

  const [selectedView, setSelectedView] = useState<"queue" | "catalog">(
    canQueue ? "queue" : "catalog"
  );
  const view =
    (selectedView === "queue" && canQueue) ||
    (selectedView === "catalog" && canCatalog)
      ? selectedView
      : canQueue
        ? "queue"
        : "catalog";
  const setView = setSelectedView;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | LabStatus>("all");
  const [orderOpen, setOrderOpen] = useState(false);
  const [editingLab, setEditingLab] = useState<LabRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<LabRecord | null>(null);

  // Custom catalog creation state
  const [newCat, setNewCat] = useState("Chemical Pathology");
  const [newTestName, setNewTestName] = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [newRef, setNewRef] = useState("");

  const { data: rows = [], isLoading } = useQuery<LabRecord[]>({
    queryKey: ["labs"],
    queryFn: async () => {
      const res = await fetch("/api/labs");
      if (!res.ok) throw new Error("Failed to fetch labs");
      return (await res.json()).data;
    },
  });

  const { data: settings } = useQuery<ClinicSettings>({
    queryKey: ["settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings");
      return (await res.json()).data;
    },
  });

  const { data: catalog } = useQuery<{
    customTests: Array<{
      id: number;
      category: string;
      testName: string;
      defaultUnit: string | null;
      defaultRef: string | null;
      enabled: boolean;
    }>;
  }>({
    queryKey: ["lab-catalog"],
    queryFn: async () => {
      const res = await fetch("/api/labs/catalog");
      return (await res.json()).data;
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (l.ptName || "").toLowerCase().includes(q) ||
        (l.ptOpd || "").toLowerCase().includes(q) ||
        l.testName.toLowerCase().includes(q) ||
        l.requestedBy.toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter]);

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/labs/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["labs"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("Lab investigation deleted");
      setConfirmDelete(null);
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const addCatalogMut = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/labs/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: newCat,
          testName: newTestName,
          defaultUnit: newUnit,
          defaultRef: newRef,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add test");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lab-catalog"] });
      setNewTestName("");
      setNewUnit("");
      setNewRef("");
      showToast("Custom lab test added to catalog");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const removeCatalogMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/labs/catalog?id=${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete custom test");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lab-catalog"] });
      showToast("Custom test removed");
    },
  });

  const counts = useMemo(
    () => ({
      pending: rows.filter((r) => r.status === "pending").length,
      completed: rows.filter((r) => r.status === "completed").length,
      cancelled: rows.filter((r) => r.status === "cancelled").length,
    }),
    [rows]
  );

  return (
    <ControlShell
      title="Laboratory Command Center"
      subtitle={`${counts.pending} pending · ${counts.completed} completed · ${counts.cancelled} cancelled`}
      actions={
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-border bg-card p-1">
            {canQueue && (
              <button
                type="button"
                onClick={() => setView("queue")}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold",
                  view === "queue"
                    ? "bg-accent text-white"
                    : "text-ink-3 hover:text-ink"
                )}
              >
                Investigations
              </button>
            )}
            {canCatalog && (
              <button
                type="button"
                onClick={() => setView("catalog")}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold",
                  view === "catalog"
                    ? "bg-accent text-white"
                    : "text-ink-3 hover:text-ink"
                )}
              >
                Test Catalog
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              downloadCsv(
                `mediflow-labs-${new Date().toISOString().slice(0, 10)}.csv`,
                [
                  "ID",
                  "Patient",
                  "OPD",
                  "Test Name",
                  "Status",
                  "Requested By",
                  "Time Requested",
                  "Time Completed",
                  "Result",
                ],
                filtered.map((l) => [
                  l.id,
                  l.ptName ?? "",
                  l.ptOpd ?? "",
                  l.testName,
                  l.status,
                  l.requestedBy,
                  l.timeRequested,
                  l.timeCompleted ?? "",
                  l.result ?? "",
                ])
              );
              showToast("Labs exported to CSV");
            }}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => setOrderOpen(true)}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Order Labs
          </button>
        </div>
      }
    >
      {view === "queue" ? (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-4" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient, test name, or ordering clinician…"
                className="w-full rounded-xl border border-border bg-card py-2.5 pr-4 pl-10 text-xs font-medium text-ink outline-none focus:border-accent"
              />
            </div>

            <div className="flex gap-1.5">
              {(["all", "pending", "completed", "cancelled"] as const).map(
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

          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-bg/60 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Investigation</th>
                    <th className="px-4 py-3">Ordered By</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Requested</th>
                    <th className="px-4 py-3 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {isLoading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-ink-3">
                        Loading laboratory queue…
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-ink-3">
                        No lab investigations match your filter.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((l) => (
                      <tr key={l.id} className="hover:bg-bg/40">
                        <td className="px-4 py-3">
                          <Link
                            href={`/patients/${l.patientId}`}
                            className="text-sm font-bold text-ink hover:text-accent hover:underline"
                          >
                            {l.ptName}
                          </Link>
                          <div className="font-mono text-[11px] text-ink-3">
                            {l.ptOpd || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-ink">{l.testName}</div>
                          {l.result && (
                            <div className="mt-0.5 max-w-xs truncate font-mono text-[11px] text-ink-3">
                              {l.result}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-ink-2">
                          {l.requestedBy}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-block rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                              l.status === "completed"
                                ? "bg-status-normal-bg text-status-normal"
                                : l.status === "cancelled"
                                  ? "bg-status-high-bg text-status-high"
                                  : "bg-amber-100 text-amber-800"
                            )}
                          >
                            {l.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-ink-3">
                          {formatFullDate(l.timeRequested)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingLab(l)}
                              className="cursor-pointer rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-accent-hover"
                            >
                              {l.status === "pending"
                                ? "Enter Result"
                                : "Edit / Override"}
                            </button>
                            {l.status === "completed" && (
                              <button
                                type="button"
                                onClick={() =>
                                  openPrintableLabReport(
                                    [l],
                                    {
                                      name: l.ptName || "Patient",
                                      opdNumber: l.ptOpd,
                                      age: l.ptAge,
                                      gender: l.ptGender,
                                    },
                                    settings
                                  )
                                }
                                title="Print Official Lab Report"
                                className="cursor-pointer rounded-lg border border-border p-1.5 text-ink-3 hover:bg-bg-2 hover:text-ink"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(l)}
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
        </>
      ) : (
        /* Lab Catalog & Custom Test Manager */
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <h2 className="font-serif text-lg font-medium text-ink">
              Add Custom Laboratory Test
            </h2>
            <p className="mt-0.5 text-xs text-ink-3">
              Extend MediFlow&apos;s diagnostic test catalog with clinic-specific panels or reference values
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTestName.trim()) return;
                addCatalogMut.mutate();
              }}
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-5"
            >
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                className="rounded-xl border border-border bg-bg px-3 py-2 text-xs font-semibold text-ink outline-none focus:border-accent"
              >
                {LAB_CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
                <option value="Custom / Special">Custom / Special</option>
              </select>
              <input
                type="text"
                value={newTestName}
                onChange={(e) => setNewTestName(e.target.value)}
                placeholder="Test name (e.g. HbA1c Point-of-Care)"
                required
                className="rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-ink outline-none focus:border-accent sm:col-span-2"
              />
              <input
                type="text"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                placeholder="Unit (e.g. mg/dL)"
                className="rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-ink outline-none focus:border-accent"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newRef}
                  onChange={(e) => setNewRef(e.target.value)}
                  placeholder="Ref (e.g. 3.5-5.5)"
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-ink outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  disabled={addCatalogMut.isPending}
                  className="shrink-0 cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white hover:bg-accent-hover"
                >
                  Add
                </button>
              </div>
            </form>

            {(catalog?.customTests?.length ?? 0) > 0 && (
              <div className="mt-5 space-y-2 border-t border-border/60 pt-4">
                <div className="font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                  Custom Clinic Tests ({catalog?.customTests.length})
                </div>
                {catalog?.customTests.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl border border-border/70 bg-bg/50 px-3.5 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-ink">{t.testName}</span>{" "}
                      <span className="text-ink-3">· {t.category}</span>
                      {(t.defaultUnit || t.defaultRef) && (
                        <span className="ml-2 font-mono text-[11px] text-ink-3">
                          [{t.defaultUnit || ""} Ref: {t.defaultRef || "—"}]
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCatalogMut.mutate(t.id)}
                      className="cursor-pointer text-xs font-bold text-status-high hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {LAB_CATEGORIES.map((cat) => (
              <div
                key={cat.name}
                className="rounded-2xl border border-border bg-card p-5 shadow-card"
              >
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-serif text-base font-medium text-ink">
                    <FlaskConical className="h-4 w-4 text-accent" />
                    {cat.name}
                  </div>
                  <span className="font-mono text-[11px] text-ink-3">
                    {cat.tests.length} tests
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {cat.tests.map((t) => (
                    <span
                      key={t}
                      className="rounded-lg border border-border/70 bg-bg/60 px-2.5 py-1 text-[11px] font-medium text-ink-2"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <LabFormModal open={orderOpen} onClose={() => setOrderOpen(false)} />
      <LabResultModal
        open={!!editingLab}
        onClose={() => setEditingLab(null)}
        lab={editingLab}
      />
      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteMut.mutate(confirmDelete.id)}
        loading={deleteMut.isPending}
        title="Delete Lab Investigation?"
        message={`Delete "${confirmDelete?.testName}" for ${confirmDelete?.ptName}?`}
      />
    </ControlShell>
  );
}
