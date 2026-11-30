"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Modal from "@/components/common/Modal";
import { useToast } from "@/components/common/ToastProvider";
import { calculateBmi, classifyBp } from "@/lib/clinical";
import { nowLocalISO, toLocalInputISO } from "@/lib/utils";
import type { Patient, VitalsRecord } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  vital?: VitalsRecord | null;
  presetPatientId?: string;
}

export default function VitalsFormModal({
  open,
  onClose,
  vital,
  presetPatientId,
}: Props) {
  if (!open) return null;
  return (
    <VitalsFormInner
      key={vital?.id ?? `new-${presetPatientId ?? "any"}`}
      onClose={onClose}
      vital={vital}
      presetPatientId={presetPatientId}
    />
  );
}

function VitalsFormInner({
  onClose,
  vital,
  presetPatientId,
}: {
  onClose: () => void;
  vital?: VitalsRecord | null;
  presetPatientId?: string;
}) {
  const isEdit = !!vital;
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [patientId, setPatientId] = useState(
    vital?.patientId ?? presetPatientId ?? ""
  );
  const [time, setTime] = useState(
    vital ? toLocalInputISO(vital.time) : nowLocalISO()
  );
  const [sys, setSys] = useState(vital?.sys != null ? String(vital.sys) : "");
  const [dia, setDia] = useState(vital?.dia != null ? String(vital.dia) : "");
  const [pulse, setPulse] = useState(
    vital?.pulse != null ? String(vital.pulse) : ""
  );
  const [temperature, setTemperature] = useState(
    vital?.temperature != null ? String(vital.temperature) : ""
  );
  const [respiratoryRate, setRespiratoryRate] = useState(
    vital?.respiratoryRate != null ? String(vital.respiratoryRate) : ""
  );
  const [weight, setWeight] = useState(
    vital?.weight != null ? String(vital.weight) : ""
  );
  const [height, setHeight] = useState(
    vital?.height != null ? String(vital.height) : ""
  );
  const [notes, setNotes] = useState(vital?.notes ?? "");

  const { data: patients = [] } = useQuery<Patient[]>({
    queryKey: ["patients"],
    queryFn: async () => {
      const res = await fetch("/api/patients");
      return (await res.json()).data ?? [];
    },
    enabled: !isEdit && !presetPatientId,
  });

  const parsedNum = (s: string) => {
    if (!s.trim()) return null;
    const v = Number(s);
    return isNaN(v) ? null : v;
  };

  const liveBmi = calculateBmi(parsedNum(weight), parsedNum(height));
  const sysNum = parsedNum(sys);
  const diaNum = parsedNum(dia);
  const bpPreview =
    sysNum !== null && diaNum !== null ? classifyBp(sysNum, diaNum) : null;

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        patientId,
        time: time ? new Date(time).toISOString() : undefined,
        sys: parsedNum(sys),
        dia: parsedNum(dia),
        pulse: parsedNum(pulse),
        temperature: parsedNum(temperature),
        respiratoryRate: parsedNum(respiratoryRate),
        weight: parsedNum(weight),
        height: parsedNum(height),
        bmi: liveBmi,
        notes,
      };
      const res = await fetch(
        isEdit ? `/api/vitals/${vital!.id}` : "/api/vitals",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save vitals");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vitals"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      if (patientId) {
        queryClient.invalidateQueries({ queryKey: ["patient", patientId] });
      }
      showToast(isEdit ? "Vitals updated" : "Vitals logged");
      onClose();
    },
    onError: (err: Error) => showToast(err.message, "error"),
  });

  const inputClass =
    "w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm font-medium text-ink outline-none focus:border-accent";
  const labelClass =
    "mb-1 block font-mono text-[10px] font-semibold tracking-wider text-ink-3 uppercase";

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? `Edit Vitals #${vital?.id}` : "Log Patient Vitals"}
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
          <div className={!isEdit && !presetPatientId ? "" : "sm:col-span-2"}>
            <label className={labelClass}>Recorded Date & Time</label>
            <input
              type="datetime-local"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className={labelClass}>Systolic (mmHg)</label>
            <input
              type="number"
              value={sys}
              onChange={(e) => setSys(e.target.value)}
              placeholder="120"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Diastolic (mmHg)</label>
            <input
              type="number"
              value={dia}
              onChange={(e) => setDia(e.target.value)}
              placeholder="80"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Pulse (bpm)</label>
            <input
              type="number"
              value={pulse}
              onChange={(e) => setPulse(e.target.value)}
              placeholder="72"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Temp (°C)</label>
            <input
              type="number"
              step="0.1"
              value={temperature}
              onChange={(e) => setTemperature(e.target.value)}
              placeholder="36.6"
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className={labelClass}>Resp Rate (cpm)</label>
            <input
              type="number"
              value={respiratoryRate}
              onChange={(e) => setRespiratoryRate(e.target.value)}
              placeholder="16"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="70"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Height (cm)</label>
            <input
              type="number"
              step="0.1"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              placeholder="172"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Auto BMI</label>
            <div className="flex h-[38px] items-center rounded-xl border border-border bg-bg-2/70 px-3 font-mono text-sm font-bold text-ink">
              {liveBmi ?? "—"}
            </div>
          </div>
        </div>

        {bpPreview && (
          <div className="rounded-xl border border-border bg-bg/60 px-3.5 py-2 text-xs">
            Live BP Classification:{" "}
            <span className="font-bold text-accent">{bpPreview.label}</span>
          </div>
        )}

        <div>
          <label className={labelClass}>Triage / Clinical Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Observations, orthostatic notes..."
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
                ? "Update Vitals"
                : "Log Vitals"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
