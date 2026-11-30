"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Modal from "@/components/common/Modal";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import { nowLocalISO, toLocalInputISO } from "@/lib/utils";
import type { ConsultationRecord, Patient } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  consultation?: ConsultationRecord | null;
  presetPatientId?: string;
}

export default function ConsultationFormModal({
  open,
  onClose,
  consultation,
  presetPatientId,
}: Props) {
  if (!open) return null;
  return (
    <ConsultationFormInner
      key={consultation?.id ?? `new-${presetPatientId ?? "any"}`}
      onClose={onClose}
      consultation={consultation}
      presetPatientId={presetPatientId}
    />
  );
}

function ConsultationFormInner({
  onClose,
  consultation,
  presetPatientId,
}: {
  onClose: () => void;
  consultation?: ConsultationRecord | null;
  presetPatientId?: string;
}) {
  const isEdit = !!consultation;
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);

  const [patientId, setPatientId] = useState(
    consultation?.patientId ?? presetPatientId ?? ""
  );
  const [doctorId, setDoctorId] = useState(
    consultation?.doctorId ?? user?.displayName ?? ""
  );
  const [time, setTime] = useState(
    consultation ? toLocalInputISO(consultation.time) : nowLocalISO()
  );
  const [symptoms, setSymptoms] = useState(consultation?.symptoms ?? "");
  const [diagnosis, setDiagnosis] = useState(consultation?.diagnosis ?? "");
  const [notes, setNotes] = useState(consultation?.notes ?? "");

  const { data: patients = [] } = useQuery<Patient[]>({
    queryKey: ["patients"],
    queryFn: async () => {
      const res = await fetch("/api/patients");
      return (await res.json()).data ?? [];
    },
    enabled: !isEdit && !presetPatientId,
  });

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        patientId,
        doctorId: doctorId.trim(),
        time: time ? new Date(time).toISOString() : undefined,
        symptoms,
        diagnosis,
        notes,
      };
      const res = await fetch(
        isEdit
          ? `/api/consultations/${consultation!.id}`
          : "/api/consultations",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save consultation");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["consultations"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      if (patientId) {
        queryClient.invalidateQueries({ queryKey: ["patient", patientId] });
      }
      showToast(isEdit ? "Consultation updated" : "Consultation recorded");
      onClose();
    },
    onError: (err: Error) => showToast(err.message, "error"),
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
        isEdit
          ? `Edit Consultation #${consultation?.id}`
          : "Record Consultation"
      }
      maxWidth="max-w-2xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!isEdit && !patientId) {
            showToast("Please select a patient", "error");
            return;
          }
          mutation.mutate();
        }}
        className="space-y-4"
      >
        {!isEdit && !presetPatientId && (
          <div>
            <label className={labelClass}>Patient *</label>
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              required
              className={inputClass}
            >
              <option value="">Select patient…</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.opdNumber ? `(${p.opdNumber})` : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Attending Clinician *</label>
            <input
              type="text"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Encounter Date & Time</label>
            <input
              type="datetime-local"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Presenting Symptoms</label>
          <textarea
            rows={2}
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            placeholder="Chief complaints, duration, severity..."
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Diagnosis / Impression</label>
          <input
            type="text"
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            placeholder="Primary & differential diagnosis..."
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Clinical Plan & Notes</label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Treatment plan, follow-up instructions..."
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
            disabled={mutation.isPending}
            className="cursor-pointer rounded-xl bg-accent px-5 py-2 text-xs font-bold text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {mutation.isPending
              ? "Saving…"
              : isEdit
                ? "Save Consultation"
                : "Record Encounter"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
