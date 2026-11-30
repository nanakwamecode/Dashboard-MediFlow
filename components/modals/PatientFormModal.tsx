"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Modal from "@/components/common/Modal";
import { useToast } from "@/components/common/ToastProvider";
import { calculateBmi } from "@/lib/clinical";
import type { Patient } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  patient?: Patient | null;
}

export default function PatientFormModal({ open, onClose, patient }: Props) {
  if (!open) return null;
  return (
    <PatientFormInner
      key={patient?.id ?? "new-patient"}
      onClose={onClose}
      patient={patient}
    />
  );
}

function PatientFormInner({
  onClose,
  patient,
}: {
  onClose: () => void;
  patient?: Patient | null;
}) {
  const isEdit = !!patient;
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [name, setName] = useState(patient?.name ?? "");
  const [opdNumber, setOpdNumber] = useState(patient?.opdNumber ?? "");
  const [age, setAge] = useState(patient?.age ?? "");
  const [phone, setPhone] = useState(patient?.phone ?? "");
  const [town, setTown] = useState(patient?.town ?? "");
  const [gender, setGender] = useState(patient?.gender ?? "");
  const [dob, setDob] = useState(patient?.dob ?? "");
  const [notes, setNotes] = useState(patient?.notes ?? "");

  const [sys, setSys] = useState("");
  const [dia, setDia] = useState("");
  const [pulse, setPulse] = useState("");
  const [temperature, setTemperature] = useState("");
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");

  const handleDobChange = (val: string) => {
    setDob(val);
    if (!val) return;
    const birth = new Date(val);
    if (isNaN(birth.getTime())) return;
    const now = new Date();
    let years = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) years -= 1;
    if (years >= 0) setAge(String(years));
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        opdNumber,
        age,
        phone,
        town,
        gender,
        dob,
        notes,
      };
      if (!isEdit) {
        const n = (v: string) => {
          const parsed = parseFloat(v);
          return isNaN(parsed) ? undefined : parsed;
        };
        const w = n(weight);
        const h = n(height);
        payload.initialVitals = {
          sys: n(sys),
          dia: n(dia),
          pulse: n(pulse),
          temperature: n(temperature),
          weight: w,
          height: h,
          bmi: calculateBmi(w, h) ?? undefined,
        };
      }

      const res = await fetch(
        isEdit ? `/api/patients/${patient!.id}` : "/api/patients",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save patient");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      if (patient?.id) {
        queryClient.invalidateQueries({ queryKey: ["patient", patient.id] });
      }
      showToast(isEdit ? "Patient record updated" : "New patient registered");
      onClose();
    },
    onError: (err: Error) => {
      showToast(err.message, "error");
    },
  });

  const inputClass =
    "w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-accent";
  const labelClass =
    "mb-1 block font-mono text-[10px] font-semibold tracking-wider text-ink-3 uppercase";

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? `Edit Patient — ${patient?.name}` : "Register New Patient"}
      subtitle="Writes directly to the shared MediFlow clinical database"
      maxWidth="max-w-2xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) {
            showToast("Patient name is required", "error");
            return;
          }
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className={labelClass}>Full Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Akosua Mensah"
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>OPD Number</label>
            <input
              type="text"
              value={opdNumber}
              onChange={(e) => setOpdNumber(e.target.value)}
              placeholder="OPD-0042"
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className={labelClass}>Date of Birth</label>
            <input
              type="date"
              value={dob}
              onChange={(e) => handleDobChange(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Age</label>
            <input
              type="text"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="42"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Gender</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className={inputClass}
            >
              <option value="">Select…</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+233 20..."
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Town / City</label>
            <input
              type="text"
              value={town}
              onChange={(e) => setTown(e.target.value)}
              placeholder="Accra"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Clinical Notes / Flags</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Allergies, chronic conditions..."
              className={inputClass}
            />
          </div>
        </div>

        {!isEdit && (
          <div className="rounded-xl border border-border/80 bg-bg/60 p-4">
            <div className="mb-2.5 font-mono text-[10px] font-bold tracking-wider text-ink-3 uppercase">
              Initial Triage Vitals (Optional)
            </div>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              <div>
                <label className={labelClass}>SYS</label>
                <input
                  type="number"
                  value={sys}
                  onChange={(e) => setSys(e.target.value)}
                  placeholder="120"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>DIA</label>
                <input
                  type="number"
                  value={dia}
                  onChange={(e) => setDia(e.target.value)}
                  placeholder="80"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Pulse</label>
                <input
                  type="number"
                  value={pulse}
                  onChange={(e) => setPulse(e.target.value)}
                  placeholder="72"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Temp °C</label>
                <input
                  type="number"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(e.target.value)}
                  placeholder="36.6"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Wt kg</label>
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
                <label className={labelClass}>Ht cm</label>
                <input
                  type="number"
                  step="0.1"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  placeholder="172"
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}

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
                ? "Save Changes"
                : "Register Patient"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
