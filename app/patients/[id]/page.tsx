"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FlaskConical,
  Pill,
  Plus,
  Printer,
  Stethoscope,
  Trash2,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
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
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import { classifyBp } from "@/lib/clinical";
import { openPrintableLabReport } from "@/lib/labReportPrint";
import { cn, formatFullDate, getInitials } from "@/lib/utils";
import type {
  ClinicSettings,
  ConsultationRecord,
  LabRecord,
  Patient,
  PrescriptionRecord,
  VitalsRecord,
} from "@/types";

interface PatientChartPayload {
  patient: Patient;
  vitals: VitalsRecord[];
  consultations: ConsultationRecord[];
  labs: LabRecord[];
  prescriptions: PrescriptionRecord[];
}

export default function PatientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userAllowedTabs = useAuthStore((s) => s.user?.allowedTabs);
  const allowedTabs = userAllowedTabs ?? [];

  const canVitals = allowedTabs.includes("tab:patient_vitals");
  const canConsults = allowedTabs.includes("tab:patient_consultations");
  const canLabs = allowedTabs.includes("tab:patient_labs");
  const canPharmacy = allowedTabs.includes("tab:patient_pharmacy");

  const defaultTab: "vitals" | "consultations" | "labs" | "pharmacy" =
    canVitals
      ? "vitals"
      : canConsults
        ? "consultations"
        : canLabs
          ? "labs"
          : "pharmacy";

  const [selectedTab, setSelectedTab] = useState<
    "vitals" | "consultations" | "labs" | "pharmacy"
  >(defaultTab);
  const tab =
    (selectedTab === "vitals" && canVitals) ||
    (selectedTab === "consultations" && canConsults) ||
    (selectedTab === "labs" && canLabs) ||
    (selectedTab === "pharmacy" && canPharmacy)
      ? selectedTab
      : defaultTab;
  const setTab = setSelectedTab;

  const [editPtOpen, setEditPtOpen] = useState(false);
  const [confirmDeletePt, setConfirmDeletePt] = useState(false);

  const [vitalsModalOpen, setVitalsModalOpen] = useState(false);
  const [editingVital, setEditingVital] = useState<VitalsRecord | null>(null);

  const [consultModalOpen, setConsultModalOpen] = useState(false);
  const [editingConsult, setEditingConsult] =
    useState<ConsultationRecord | null>(null);

  const [labModalOpen, setLabModalOpen] = useState(false);
  const [activeLabForResult, setActiveLabForResult] =
    useState<LabRecord | null>(null);

  const [rxModalOpen, setRxModalOpen] = useState(false);
  const [editingRx, setEditingRx] = useState<PrescriptionRecord | null>(null);

  const { data, isLoading } = useQuery<PatientChartPayload>({
    queryKey: ["patient", id],
    queryFn: async () => {
      const res = await fetch(`/api/patients/${id}`);
      if (!res.ok) throw new Error("Patient not found");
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

  const deletePatientMut = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/patients/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("Patient deleted");
      router.push("/patients");
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const deleteEntityMut = useMutation({
    mutationFn: async ({
      endpoint,
    }: {
      endpoint: string;
      label: string;
    }) => {
      const res = await fetch(endpoint, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete record");
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ["patient", id] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast(`${vars.label} deleted`);
    },
    onError: (e: Error) => showToast(e.message, "error"),
  });

  const dispenseMut = useMutation({
    mutationFn: async (rxId: number) => {
      const res = await fetch(`/api/prescriptions/${rxId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "dispensed" }),
      });
      if (!res.ok) throw new Error("Failed to dispense");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patient", id] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      showToast("Prescription dispensed");
    },
  });

  if (isLoading || !data) {
    return (
      <ControlShell title="Patient 360° Chart">
        <div className="py-20 text-center text-xs font-semibold text-ink-3">
          Loading full clinical chart…
        </div>
      </ControlShell>
    );
  }

  const { patient, vitals, consultations, labs, prescriptions } = data;
  const chartVitals = [...vitals]
    .reverse()
    .filter((v) => v.sys && v.dia)
    .map((v) => ({
      date: new Date(v.time).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
      }),
      sys: v.sys,
      dia: v.dia,
      pulse: v.pulse,
    }));

  const completedLabs = labs.filter((l) => l.status === "completed");

  return (
    <ControlShell
      title={patient.name}
      subtitle={`OPD: ${patient.opdNumber || "N/A"} · Master 360° Patient Control`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/patients"
            className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Registry
          </Link>
          <button
            type="button"
            onClick={() => setEditPtOpen(true)}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-ink-2 hover:bg-bg-2"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Demographics
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeletePt(true)}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-status-high-border bg-status-high-bg px-3 py-2 text-xs font-bold text-status-high"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Patient
          </button>
        </div>
      }
    >
      {/* Demographics Hero Card */}
      <div className="mb-6 rounded-2xl border border-border bg-card p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/15 font-serif text-2xl font-bold text-accent">
              {getInitials(patient.name)}
            </div>
            <div>
              <h2 className="font-serif text-2xl font-medium text-ink">
                {patient.name}
              </h2>
              <div className="mt-1 flex flex-wrap gap-3 font-mono text-xs text-ink-3">
                <span>OPD: {patient.opdNumber || "—"}</span>
                <span>Age: {patient.age || "—"}</span>
                <span>Gender: {patient.gender || "—"}</span>
                <span>Phone: {patient.phone || "—"}</span>
                <span>Town: {patient.town || "—"}</span>
              </div>
              {patient.notes && (
                <div className="mt-2 inline-block rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                  Flag: {patient.notes}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {canVitals && (
              <button
                type="button"
                onClick={() => {
                  setEditingVital(null);
                  setVitalsModalOpen(true);
                }}
                className="flex cursor-pointer items-center gap-1 rounded-xl bg-accent px-3 py-2 text-xs font-bold text-white hover:bg-accent-hover"
              >
                <Plus className="h-3.5 w-3.5" /> Vitals
              </button>
            )}
            {canConsults && (
              <button
                type="button"
                onClick={() => {
                  setEditingConsult(null);
                  setConsultModalOpen(true);
                }}
                className="flex cursor-pointer items-center gap-1 rounded-xl border border-border bg-bg px-3 py-2 text-xs font-bold text-ink hover:bg-bg-2"
              >
                <Plus className="h-3.5 w-3.5" /> Consult
              </button>
            )}
            {canLabs && (
              <button
                type="button"
                onClick={() => setLabModalOpen(true)}
                className="flex cursor-pointer items-center gap-1 rounded-xl border border-border bg-bg px-3 py-2 text-xs font-bold text-ink hover:bg-bg-2"
              >
                <Plus className="h-3.5 w-3.5" /> Lab
              </button>
            )}
            {canPharmacy && (
              <button
                type="button"
                onClick={() => {
                  setEditingRx(null);
                  setRxModalOpen(true);
                }}
                className="flex cursor-pointer items-center gap-1 rounded-xl border border-border bg-bg px-3 py-2 text-xs font-bold text-ink hover:bg-bg-2"
              >
                <Plus className="h-3.5 w-3.5" /> Rx
              </button>
            )}
          </div>
        </div>

        {/* BP Trend Chart if >= 2 readings */}
        {chartVitals.length >= 2 && (
          <div className="mt-6 border-t border-border/70 pt-5">
            <div className="mb-2 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
              Blood Pressure & Pulse Trajectory
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartVitals}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="sys"
                    stroke="#c8392b"
                    strokeWidth={2}
                    name="Systolic"
                  />
                  <Line
                    type="monotone"
                    dataKey="dia"
                    stroke="#1e517e"
                    strokeWidth={2}
                    name="Diastolic"
                  />
                  <Line
                    type="monotone"
                    dataKey="pulse"
                    stroke="#1f6e42"
                    strokeWidth={1.5}
                    name="Pulse"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {(
          [
            canVitals && {
              key: "vitals" as const,
              label: `Vitals (${vitals.length})`,
              icon: Activity,
            },
            canConsults && {
              key: "consultations" as const,
              label: `Consultations (${consultations.length})`,
              icon: Stethoscope,
            },
            canLabs && {
              key: "labs" as const,
              label: `Labs (${labs.length})`,
              icon: FlaskConical,
            },
            canPharmacy && {
              key: "pharmacy" as const,
              label: `Prescriptions (${prescriptions.length})`,
              icon: Pill,
            },
          ].filter(Boolean) as Array<{
            key: "vitals" | "consultations" | "labs" | "pharmacy";
            label: string;
            icon: React.ComponentType<{ className?: string }>;
          }>
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition-all",
                tab === t.key
                  ? "border-accent bg-accent text-white shadow-sm"
                  : "border-border bg-card text-ink-2 hover:bg-bg-2"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === "vitals" && (
        <div className="space-y-3">
          {vitals.length === 0 ? (
            <EmptyBox text="No vitals logged for this patient." />
          ) : (
            vitals.map((v) => {
              const bp =
                v.sys && v.dia ? classifyBp(v.sys, v.dia) : null;
              return (
                <div
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 shadow-card"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {bp && (
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold",
                            bp.cls === "crisis"
                              ? "bg-status-crisis-bg text-status-crisis"
                              : bp.cls === "high"
                                ? "bg-status-high-bg text-status-high"
                                : bp.cls === "elevated"
                                  ? "bg-status-elevated-bg text-status-elevated"
                                  : "bg-status-normal-bg text-status-normal"
                          )}
                        >
                          BP {v.sys}/{v.dia} ({bp.label})
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold text-ink">
                        Pulse: {v.pulse ?? "—"} bpm · Temp:{" "}
                        {v.temperature ?? "—"} °C · RR:{" "}
                        {v.respiratoryRate ?? "—"} · Wt: {v.weight ?? "—"} kg ·
                        Ht: {v.height ?? "—"} cm · BMI: {v.bmi ?? "—"}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-ink-3">
                      {formatFullDate(v.time)}
                      {v.notes ? ` · ${v.notes}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingVital(v);
                        setVitalsModalOpen(true);
                      }}
                      className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-ink-2 hover:bg-bg-2"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        deleteEntityMut.mutate({
                          endpoint: `/api/vitals/${v.id}`,
                          label: "Vitals entry",
                        })
                      }
                      className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-status-high hover:bg-status-high-bg"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === "consultations" && (
        <div className="space-y-3">
          {consultations.length === 0 ? (
            <EmptyBox text="No clinical consultations recorded." />
          ) : (
            consultations.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-border bg-card p-5 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-ink">
                      {c.diagnosis || "General Consultation"}
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-ink-3">
                      Clinician: {c.doctorId} · {formatFullDate(c.time)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingConsult(c);
                        setConsultModalOpen(true);
                      }}
                      className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-ink-2 hover:bg-bg-2"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        deleteEntityMut.mutate({
                          endpoint: `/api/consultations/${c.id}`,
                          label: "Consultation",
                        })
                      }
                      className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-status-high hover:bg-status-high-bg"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {c.symptoms && (
                  <p className="mt-3 text-xs text-ink-2">
                    <strong>Symptoms:</strong> {c.symptoms}
                  </p>
                )}
                {c.notes && (
                  <p className="mt-1 text-xs text-ink-3">
                    <strong>Notes:</strong> {c.notes}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "labs" && (
        <div className="space-y-3">
          {completedLabs.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  openPrintableLabReport(completedLabs, patient, settings)
                }
                className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-xs font-bold text-ink hover:bg-bg-2"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Combined Report ({completedLabs.length})
              </button>
            </div>
          )}
          {labs.length === 0 ? (
            <EmptyBox text="No laboratory investigations ordered." />
          ) : (
            labs.map((l) => (
              <div
                key={l.id}
                className="rounded-2xl border border-border bg-card p-5 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-ink">
                        {l.testName}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                          l.status === "completed"
                            ? "bg-status-normal-bg text-status-normal"
                            : l.status === "cancelled"
                              ? "bg-status-high-bg text-status-high"
                              : "bg-amber-100 text-amber-800"
                        )}
                      >
                        {l.status}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-ink-3">
                      Requested: {formatFullDate(l.timeRequested)} · By{" "}
                      {l.requestedBy}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveLabForResult(l)}
                      className="cursor-pointer rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-white hover:bg-accent-hover"
                    >
                      {l.status === "pending" ? "Enter Result" : "Edit / Override"}
                    </button>
                    {l.status === "completed" && (
                      <button
                        type="button"
                        onClick={() =>
                          openPrintableLabReport([l], patient, settings)
                        }
                        className="cursor-pointer rounded-lg border border-border px-2.5 py-1.5 text-xs font-bold text-ink-2 hover:bg-bg-2"
                      >
                        Print
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        deleteEntityMut.mutate({
                          endpoint: `/api/labs/${l.id}`,
                          label: "Lab investigation",
                        })
                      }
                      className="cursor-pointer rounded-lg border border-border px-2.5 py-1.5 text-xs font-bold text-status-high hover:bg-status-high-bg"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {l.result && (
                  <pre className="mt-3 max-h-40 overflow-y-auto rounded-xl border border-border bg-bg p-3 font-mono text-xs whitespace-pre-wrap text-ink">
                    {l.result}
                  </pre>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "pharmacy" && (
        <div className="space-y-3">
          {prescriptions.length === 0 ? (
            <EmptyBox text="No prescriptions recorded." />
          ) : (
            prescriptions.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 shadow-card"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-ink">
                      {r.medication}
                    </span>
                    <span className="rounded-lg bg-bg-2 px-2 py-0.5 font-mono text-xs font-semibold text-ink-2">
                      {r.dosage}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                        r.status === "dispensed"
                          ? "bg-status-normal-bg text-status-normal"
                          : r.status === "cancelled"
                            ? "bg-status-high-bg text-status-high"
                            : "bg-amber-100 text-amber-800"
                      )}
                    >
                      {r.status}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-ink-2">
                    {r.instructions}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-ink-3">
                    Prescribed by {r.prescribedBy} ·{" "}
                    {formatFullDate(r.timePrescribed)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {r.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => dispenseMut.mutate(r.id)}
                      className="flex cursor-pointer items-center gap-1 rounded-lg bg-status-normal px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Dispense
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRx(r);
                      setRxModalOpen(true);
                    }}
                    className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-ink-2 hover:bg-bg-2"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      deleteEntityMut.mutate({
                        endpoint: `/api/prescriptions/${r.id}`,
                        label: "Prescription",
                      })
                    }
                    className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-status-high hover:bg-status-high-bg"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <PatientFormModal
        open={editPtOpen}
        onClose={() => setEditPtOpen(false)}
        patient={patient}
      />
      <VitalsFormModal
        open={vitalsModalOpen}
        onClose={() => setVitalsModalOpen(false)}
        vital={editingVital}
        presetPatientId={id}
      />
      <ConsultationFormModal
        open={consultModalOpen}
        onClose={() => setConsultModalOpen(false)}
        consultation={editingConsult}
        presetPatientId={id}
      />
      <LabFormModal
        open={labModalOpen}
        onClose={() => setLabModalOpen(false)}
        presetPatientId={id}
      />
      <LabResultModal
        open={!!activeLabForResult}
        onClose={() => setActiveLabForResult(null)}
        lab={activeLabForResult}
      />
      <PrescriptionFormModal
        open={rxModalOpen}
        onClose={() => setRxModalOpen(false)}
        prescription={editingRx}
        presetPatientId={id}
      />
      <ConfirmDialog
        open={confirmDeletePt}
        onClose={() => setConfirmDeletePt(false)}
        onConfirm={() => deletePatientMut.mutate()}
        loading={deletePatientMut.isPending}
        title="Delete Patient Permanently?"
        message={`This will permanently remove ${patient.name} and all their vitals, consultations, lab orders, and prescriptions.`}
        confirmLabel="Delete Patient"
      />
    </ControlShell>
  );
}

function EmptyBox({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border-2 bg-card/60 p-10 text-center text-xs font-semibold text-ink-3">
      {text}
    </div>
  );
}
