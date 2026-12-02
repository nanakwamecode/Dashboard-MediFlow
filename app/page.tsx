"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Pill,
  Plus,
  ShieldCheck,
  Stethoscope,
  Users,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ControlShell from "@/components/layout/ControlShell";
import PatientFormModal from "@/components/modals/PatientFormModal";
import VitalsFormModal from "@/components/modals/VitalsFormModal";
import ConsultationFormModal from "@/components/modals/ConsultationFormModal";
import LabFormModal from "@/components/modals/LabFormModal";
import LabResultModal from "@/components/modals/LabResultModal";
import PrescriptionFormModal from "@/components/modals/PrescriptionFormModal";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import { cn, formatFullDate, formatRelativeTime } from "@/lib/utils";
import type { AuditLogRow, LabRecord, PrescriptionRecord } from "@/types";

interface OverviewData {
  stats: Record<string, number>;
  dailySeries: Array<{
    date: string;
    label: string;
    vitals: number;
    consultations: number;
    labs: number;
    prescriptions: number;
  }>;
  bpDistribution: Array<{ name: string; value: number; color: string }>;
  topTests: Array<{ name: string; value: number }>;
  topMedications: Array<{ name: string; value: number }>;
  topDiagnoses: Array<{ name: string; value: number }>;
  pendingLabQueue: LabRecord[];
  pendingRxQueue: PrescriptionRecord[];
  clinicalAlerts: Array<{
    id: number;
    patientId: string;
    ptName: string;
    ptOpd: string | null;
    time: string;
    severity: "critical" | "warning";
    reasons: string[];
  }>;
  recentAudit: AuditLogRow[];
  dbHealth: { connected: boolean; latencyMs: number; checkedAt: string };
}

export default function CommandCenterPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);
  const allowedNavs = user?.allowedNavs ?? [];
  const hasOverview = allowedNavs.includes("overview");

  const [queueTab, setQueueTab] = useState<"labs" | "pharmacy">("labs");
  const [patientModal, setPatientModal] = useState(false);
  const [vitalsModal, setVitalsModal] = useState(false);
  const [consultModal, setConsultModal] = useState(false);
  const [labModal, setLabModal] = useState(false);
  const [rxModal, setRxModal] = useState(false);
  const [activeLabForResult, setActiveLabForResult] =
    useState<LabRecord | null>(null);

  const { data, isLoading } = useQuery<OverviewData>({
    queryKey: ["overview"],
    queryFn: async () => {
      const res = await fetch("/api/overview");
      if (!res.ok) throw new Error("Failed to load overview");
      return (await res.json()).data;
    },
    enabled: hasOverview,
    refetchInterval: 30000,
  });

  const dispenseMut = useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: number;
      status: "dispensed" | "cancelled";
    }) => {
      const res = await fetch(`/api/prescriptions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to update prescription");
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["prescriptions"] });
      showToast(
        vars.status === "dispensed"
          ? "Prescription dispensed"
          : "Prescription cancelled"
      );
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const cancelLabMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/labs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (!res.ok) throw new Error("Failed to cancel lab");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["labs"] });
      showToast("Lab investigation cancelled");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const stats = data?.stats ?? {};

  return (
    <ControlShell
      title="MediFlow Command Center"
      subtitle="Real-time operational control across all clinical departments, staff, and policies"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {allowedNavs.includes("vitals") && (
            <button
              type="button"
              onClick={() => setVitalsModal(true)}
              className="cursor-pointer rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-ink transition-colors hover:bg-bg-2"
            >
              + Vitals
            </button>
          )}
          {allowedNavs.includes("consultations") && (
            <button
              type="button"
              onClick={() => setConsultModal(true)}
              className="cursor-pointer rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-ink transition-colors hover:bg-bg-2"
            >
              + Consult
            </button>
          )}
          {allowedNavs.includes("labs") && (
            <button
              type="button"
              onClick={() => setLabModal(true)}
              className="cursor-pointer rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-ink transition-colors hover:bg-bg-2"
            >
              + Lab
            </button>
          )}
          {allowedNavs.includes("pharmacy") && (
            <button
              type="button"
              onClick={() => setRxModal(true)}
              className="cursor-pointer rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-ink transition-colors hover:bg-bg-2"
            >
              + Rx
            </button>
          )}
          {allowedNavs.includes("patients") && (
            <button
              type="button"
              onClick={() => setPatientModal(true)}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              New Patient
            </button>
          )}
        </div>
      }
    >
      {isLoading || !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : (
        <div className="animate-fade-in space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <KpiCard
              href="/patients"
              label="Patients"
              value={stats.totalPatients ?? 0}
              meta="Master Registry"
              icon={<Users className="h-4 w-4 text-accent" />}
              iconBg="bg-accent/10"
            />
            <KpiCard
              href="/vitals"
              label="Vitals Logs"
              value={stats.totalVitals ?? 0}
              meta={`${stats.crisisVitals ?? 0} crisis · ${stats.febrileVitals ?? 0} fever`}
              alert={(stats.crisisVitals ?? 0) > 0}
              icon={<Activity className="h-4 w-4 text-status-crisis" />}
              iconBg="bg-status-crisis-bg"
            />
            <KpiCard
              href="/consultations"
              label="Consultations"
              value={stats.totalConsultations ?? 0}
              meta={`${stats.todayConsultations ?? 0} recorded today`}
              icon={<Stethoscope className="h-4 w-4 text-blue" />}
              iconBg="bg-blue-bg"
            />
            <KpiCard
              href="/labs"
              label="Pending Labs"
              value={stats.pendingLabs ?? 0}
              meta={`${stats.completedLabs ?? 0} completed`}
              alert={(stats.pendingLabs ?? 0) > 0}
              icon={<FlaskConical className="h-4 w-4 text-status-elevated" />}
              iconBg="bg-status-elevated-bg"
            />
            <KpiCard
              href="/pharmacy"
              label="Pharmacy Queue"
              value={stats.pendingPrescriptions ?? 0}
              meta={`${stats.dispensedPrescriptions ?? 0} dispensed`}
              alert={(stats.pendingPrescriptions ?? 0) > 0}
              icon={<Pill className="h-4 w-4 text-status-normal" />}
              iconBg="bg-status-normal-bg"
            />
            <KpiCard
              href="/users"
              label="Staff Accounts"
              value={`${stats.activeUsers ?? 0}/${stats.totalUsers ?? 0}`}
              meta={`${stats.activeOtps ?? 0} active OTPs`}
              icon={<ShieldCheck className="h-4 w-4 text-ink-2" />}
              iconBg="bg-bg-2"
            />
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-card lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-lg font-medium text-ink">
                    14-Day Clinic Throughput
                  </h2>
                  <p className="text-xs text-ink-3">
                    Daily vitals, consultations, lab orders, and prescriptions
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 font-mono text-[10px]">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#c8392b]" />
                    Vitals
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#1e517e]" />
                    Consults
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#b85418]" />
                    Labs
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#1f6e42]" />
                    Rx
                  </span>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: "#544e46" }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "#544e46" }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#dad2c5",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="vitals"
                      stroke="#c8392b"
                      fill="#c8392b"
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="consultations"
                      stroke="#1e517e"
                      fill="#1e517e"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="labs"
                      stroke="#b85418"
                      fill="#b85418"
                      fillOpacity={0.1}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="prescriptions"
                      stroke="#1f6e42"
                      fill="#1f6e42"
                      fillOpacity={0.1}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="mb-3">
                <h2 className="font-serif text-lg font-medium text-ink">
                  Blood Pressure Risk Mix
                </h2>
                <p className="text-xs text-ink-3">
                  Classification across all recorded BP readings
                </p>
              </div>
              {data.bpDistribution.every((d) => d.value === 0) ? (
                <div className="flex h-52 items-center justify-center text-xs text-ink-3">
                  No BP readings recorded yet.
                </div>
              ) : (
                <>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.bpDistribution}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={45}
                          outerRadius={70}
                          paddingAngle={3}
                        >
                          {data.bpDistribution.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {data.bpDistribution.map((b) => (
                      <div
                        key={b.name}
                        className="flex items-center justify-between rounded-lg border border-border/60 bg-bg/50 px-2.5 py-1.5 text-xs"
                      >
                        <span className="flex items-center gap-1.5 font-semibold text-ink-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: b.color }}
                          />
                          {b.name}
                        </span>
                        <span className="font-mono font-bold text-ink">
                          {b.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Live Action Queues + Clinical Alerts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Action Queues (2 cols) */}
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-bg/40 px-5 py-4">
                <div>
                  <h2 className="font-serif text-lg font-medium text-ink">
                    Live Clinical Action Dispatch
                  </h2>
                  <p className="text-xs text-ink-3">
                    Enter results, dispense prescriptions, or override queue items directly
                  </p>
                </div>
                <div className="flex rounded-xl border border-border bg-card p-1">
                  <button
                    type="button"
                    onClick={() => setQueueTab("labs")}
                    className={cn(
                      "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors",
                      queueTab === "labs"
                        ? "bg-accent text-white"
                        : "text-ink-3 hover:text-ink"
                    )}
                  >
                    Pending Labs ({data.pendingLabQueue.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQueueTab("pharmacy")}
                    className={cn(
                      "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors",
                      queueTab === "pharmacy"
                        ? "bg-status-normal text-white"
                        : "text-ink-3 hover:text-ink"
                    )}
                  >
                    Pending Rx ({data.pendingRxQueue.length})
                  </button>
                </div>
              </div>

              <div className="divide-y divide-border/60 p-4">
                {queueTab === "labs" ? (
                  data.pendingLabQueue.length === 0 ? (
                    <div className="py-10 text-center text-xs font-semibold text-ink-3">
                      All laboratory investigations are clear.
                    </div>
                  ) : (
                    data.pendingLabQueue.map((l) => (
                      <div
                        key={l.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/patients/${l.patientId}`}
                              className="text-sm font-bold text-ink hover:text-accent hover:underline"
                            >
                              {l.ptName}
                            </Link>
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                              {l.testName}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-ink-3">
                            By {l.requestedBy} ·{" "}
                            {formatFullDate(l.timeRequested)}
                          </div>
                        </div>
                        {allowedNavs.includes("labs") && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveLabForResult(l)}
                              className="cursor-pointer rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-white hover:bg-accent-hover"
                            >
                              Enter Result
                            </button>
                            <button
                              type="button"
                              onClick={() => cancelLabMut.mutate(l.id)}
                              className="cursor-pointer rounded-lg border border-border px-2.5 py-1.5 text-xs font-bold text-ink-3 hover:bg-status-high-bg hover:text-status-high"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )
                ) : data.pendingRxQueue.length === 0 ? (
                  <div className="py-10 text-center text-xs font-semibold text-ink-3">
                    Pharmacy dispensing queue is clear.
                  </div>
                ) : (
                  data.pendingRxQueue.map((rx) => (
                    <div
                      key={rx.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/patients/${rx.patientId}`}
                            className="text-sm font-bold text-ink hover:text-accent hover:underline"
                          >
                            {rx.ptName}
                          </Link>
                          <span className="rounded-full border border-status-normal-border bg-status-normal-bg px-2.5 py-0.5 text-[11px] font-bold text-status-normal">
                            {rx.medication}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-ink-3">
                          {rx.dosage} · {rx.instructions} · By {rx.prescribedBy}
                        </div>
                      </div>
                      {allowedNavs.includes("pharmacy") && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              dispenseMut.mutate({ id: rx.id, status: "dispensed" })
                            }
                            className="flex cursor-pointer items-center gap-1 rounded-lg bg-status-normal px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Dispense
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              dispenseMut.mutate({ id: rx.id, status: "cancelled" })
                            }
                            className="flex cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-bold text-ink-3 hover:bg-status-high-bg hover:text-status-high"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Clinical Triage Alerts */}
            <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-serif text-lg font-medium text-ink">
                  Vitals Surveillance Alerts
                </h2>
                <Link
                  href="/vitals"
                  className="text-xs font-bold text-accent hover:underline"
                >
                  View all
                </Link>
              </div>
              {data.clinicalAlerts.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-3">
                  No abnormal vitals alerts detected.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.clinicalAlerts.slice(0, 6).map((a) => (
                    <Link
                      key={a.id}
                      href={`/patients/${a.patientId}`}
                      className={cn(
                        "block rounded-xl border p-3 transition-colors",
                        a.severity === "critical"
                          ? "border-status-high-border bg-status-high-bg/60 hover:bg-status-high-bg"
                          : "border-amber-200 bg-amber-50/60 hover:bg-amber-50"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                          <AlertTriangle
                            className={cn(
                              "h-3.5 w-3.5",
                              a.severity === "critical"
                                ? "text-status-crisis"
                                : "text-status-elevated"
                            )}
                          />
                          {a.ptName}
                        </span>
                        <span className="font-mono text-[10px] text-ink-3">
                          {formatRelativeTime(a.time)}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-ink-2">
                        {a.reasons.join(" · ")}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Intelligence & Audit Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <LeaderList
              title="Top Lab Investigations"
              items={data.topTests}
              empty="No lab orders yet"
            />
            <LeaderList
              title="Top Prescribed Medications"
              items={data.topMedications}
              empty="No prescriptions yet"
            />
            <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-serif text-lg font-medium text-ink">
                  Recent Governance Audit
                </h2>
                <Link
                  href="/audit"
                  className="text-xs font-bold text-accent hover:underline"
                >
                  Full Log
                </Link>
              </div>
              {data.recentAudit.length === 0 ? (
                <div className="py-6 text-center text-xs text-ink-3">
                  No control actions logged yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.recentAudit.slice(0, 6).map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-border/60 bg-bg/40 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold text-accent uppercase">
                          {log.action}
                        </span>
                        <span className="font-mono text-[10px] text-ink-4">
                          {formatRelativeTime(log.createdAt)}
                        </span>
                      </div>
                      <div className="mt-0.5 font-medium text-ink">
                        {log.summary}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <PatientFormModal
        open={patientModal}
        onClose={() => setPatientModal(false)}
      />
      <VitalsFormModal
        open={vitalsModal}
        onClose={() => setVitalsModal(false)}
      />
      <ConsultationFormModal
        open={consultModal}
        onClose={() => setConsultModal(false)}
      />
      <LabFormModal open={labModal} onClose={() => setLabModal(false)} />
      <PrescriptionFormModal
        open={rxModal}
        onClose={() => setRxModal(false)}
      />
      <LabResultModal
        open={!!activeLabForResult}
        onClose={() => setActiveLabForResult(null)}
        lab={activeLabForResult}
      />
    </ControlShell>
  );
}

function KpiCard({
  href,
  label,
  value,
  meta,
  alert,
  icon,
  iconBg,
}: {
  href: string;
  label: string;
  value: string | number;
  meta: string;
  alert?: boolean;
  icon: React.ReactNode;
  iconBg: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col justify-between rounded-2xl border bg-card p-4 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lg",
        alert ? "border-accent/40" : "border-border hover:border-border-2"
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-ink-3 group-hover:text-ink">
          {label}
        </span>
        <div
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-xl",
            iconBg
          )}
        >
          {icon}
        </div>
      </div>
      <div className="mt-3">
        <div className="font-serif text-2xl font-medium text-ink group-hover:text-accent">
          {value}
        </div>
        <div className="mt-0.5 truncate font-mono text-[11px] text-ink-3">
          {meta}
        </div>
      </div>
    </Link>
  );
}

function LeaderList({
  title,
  items,
  empty,
}: {
  title: string;
  items: Array<{ name: string; value: number }>;
  empty: string;
}) {
  const max = items[0]?.value || 1;
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <h2 className="mb-3 font-serif text-lg font-medium text-ink">{title}</h2>
      {items.length === 0 ? (
        <div className="py-6 text-center text-xs text-ink-3">{empty}</div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.name}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="truncate font-semibold text-ink">
                  {item.name}
                </span>
                <span className="font-mono font-bold text-ink-2">
                  {item.value}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-bg-2">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${Math.round((item.value / max) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
