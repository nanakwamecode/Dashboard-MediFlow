"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Download, Search } from "lucide-react";
import ControlShell from "@/components/layout/ControlShell";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import { cn, downloadCsv, formatFullDate } from "@/lib/utils";
import type { AuditLogRow } from "@/types";

interface ClinicalFeedItem {
  uid: string;
  type: "Vitals" | "Consultation" | "Lab" | "Prescription";
  time: string;
  patientId: string;
  ptName: string;
  ptOpd?: string | null;
  title: string;
  subtitle: string;
}

export default function AuditAndRecordsPage() {
  const { showToast } = useToast();
  const userAllowedTabs = useAuthStore((s) => s.user?.allowedTabs);
  const allowedTabs = userAllowedTabs ?? [];
  const canAudit = allowedTabs.includes("tab:audit_governance");
  const canRecords = allowedTabs.includes("tab:audit_clinical");

  const [selectedTab, setSelectedTab] = useState<"audit" | "records">(
    canAudit ? "audit" : "records"
  );
  const tab =
    (selectedTab === "audit" && canAudit) ||
    (selectedTab === "records" && canRecords)
      ? selectedTab
      : canAudit
        ? "audit"
        : "records";
  const setTab = setSelectedTab;
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const { data, isLoading } = useQuery<{
    auditLogs: AuditLogRow[];
    clinicalFeed: ClinicalFeedItem[];
  }>({
    queryKey: ["audit"],
    queryFn: async () => {
      const res = await fetch("/api/audit?limit=250");
      if (!res.ok) throw new Error("Failed to load audit & records");
      return (await res.json()).data;
    },
  });

  const filteredAudit = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.auditLogs ?? []).filter((a) => {
      if (typeFilter !== "all" && a.entityType !== typeFilter) return false;
      if (!q) return true;
      return (
        a.actorName.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q)
      );
    });
  }, [data?.auditLogs, search, typeFilter]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.clinicalFeed ?? []).filter((r) => {
      if (typeFilter !== "all" && r.type !== typeFilter) return false;
      if (!q) return true;
      return (
        r.ptName.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q)
      );
    });
  }, [data?.clinicalFeed, search, typeFilter]);

  const handleExport = () => {
    if (tab === "audit") {
      downloadCsv(
        `mediflow-audit-${new Date().toISOString().slice(0, 10)}.csv`,
        ["ID", "Actor", "Action", "Entity Type", "Entity ID", "Summary", "Time"],
        filteredAudit.map((a) => [
          a.id,
          a.actorName,
          a.action,
          a.entityType,
          a.entityId ?? "",
          a.summary,
          a.createdAt,
        ])
      );
    } else {
      downloadCsv(
        `mediflow-clinical-records-${new Date().toISOString().slice(0, 10)}.csv`,
        ["Type", "Patient", "OPD", "Event", "Attribution", "Time"],
        filteredRecords.map((r) => [
          r.type,
          r.ptName,
          r.ptOpd ?? "",
          r.title,
          r.subtitle,
          r.time,
        ])
      );
    }
    showToast("Exported to CSV");
  };

  return (
    <ControlShell
      title="Audit Trail & Clinical Records"
      subtitle="Immutable control-plane audit logs alongside unified MediFlow clinical activity"
      actions={
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-border bg-card p-1">
            {canAudit && (
              <button
                type="button"
                onClick={() => {
                  setTab("audit");
                  setTypeFilter("all");
                }}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold",
                  tab === "audit"
                    ? "bg-accent text-white"
                    : "text-ink-3 hover:text-ink"
                )}
              >
                Governance Audit
              </button>
            )}
            {canRecords && (
              <button
                type="button"
                onClick={() => {
                  setTab("records");
                  setTypeFilter("all");
                }}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold",
                  tab === "records"
                    ? "bg-accent text-white"
                    : "text-ink-3 hover:text-ink"
                )}
              >
                Clinical Records
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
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
            placeholder={
              tab === "audit"
                ? "Search operator, action, or summary…"
                : "Search patient name, diagnosis, lab test, or medication…"
            }
            className="w-full rounded-xl border border-border bg-card py-2.5 pr-4 pl-10 text-xs font-medium text-ink outline-none focus:border-accent"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs font-bold text-ink outline-none focus:border-accent"
        >
          <option value="all">All Categories</option>
          {tab === "audit" ? (
            <>
              <option value="patient">patient</option>
              <option value="vitals">vitals</option>
              <option value="consultation">consultation</option>
              <option value="lab">lab</option>
              <option value="prescription">prescription</option>
              <option value="user">user</option>
              <option value="otp">otp</option>
              <option value="settings">settings</option>
              <option value="catalog">catalog</option>
            </>
          ) : (
            <>
              <option value="Vitals">Vitals</option>
              <option value="Consultation">Consultation</option>
              <option value="Lab">Lab</option>
              <option value="Prescription">Prescription</option>
            </>
          )}
        </select>
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center text-xs text-ink-3">
          Loading logs…
        </div>
      ) : tab === "audit" ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-bg/60 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Operator</th>
                <th className="px-4 py-3">Summary</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredAudit.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-ink-3">
                    No audit entries match.
                  </td>
                </tr>
              ) : (
                filteredAudit.map((a) => (
                  <tr key={a.id} className="hover:bg-bg/40">
                    <td className="px-4 py-3">
                      <span className="rounded-lg bg-accent/10 px-2 py-0.5 font-mono text-[11px] font-bold text-accent">
                        {a.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-ink">
                      {a.actorName}
                    </td>
                    <td className="px-4 py-3 text-ink-2">{a.summary}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-3">
                      {formatFullDate(a.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredRecords.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center text-xs text-ink-3">
              No clinical records found.
            </div>
          ) : (
            filteredRecords.map((r) => (
              <div
                key={r.uid}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-card"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                        r.type === "Vitals"
                          ? "bg-status-high-bg text-status-high"
                          : r.type === "Consultation"
                            ? "bg-blue-bg text-blue"
                            : r.type === "Lab"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-status-normal-bg text-status-normal"
                      )}
                    >
                      {r.type}
                    </span>
                    <Link
                      href={`/patients/${r.patientId}`}
                      className="text-sm font-bold text-ink hover:text-accent hover:underline"
                    >
                      {r.ptName}
                    </Link>
                    {r.ptOpd && (
                      <span className="font-mono text-[11px] text-ink-3">
                        ({r.ptOpd})
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs font-medium text-ink">
                    {r.title}
                  </div>
                  <div className="text-[11px] text-ink-3">{r.subtitle}</div>
                </div>
                <div className="font-mono text-[11px] text-ink-3">
                  {formatFullDate(r.time)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </ControlShell>
  );
}
