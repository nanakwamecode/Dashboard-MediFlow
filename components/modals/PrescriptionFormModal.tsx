"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Modal from "@/components/common/Modal";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import type { Patient, PrescriptionRecord, PrescriptionStatus } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  prescription?: PrescriptionRecord | null;
  presetPatientId?: string;
}

export default function PrescriptionFormModal({
  open,
  onClose,
  prescription,
  presetPatientId,
}: Props) {
  if (!open) return null;
  return (
    <PrescriptionFormInner
      key={prescription?.id ?? `new-${presetPatientId ?? "any"}`}
      onClose={onClose}
      prescription={prescription}
      presetPatientId={presetPatientId}
    />
  );
}

function PrescriptionFormInner({
  onClose,
  prescription,
  presetPatientId,
}: {
  onClose: () => void;
  prescription?: PrescriptionRecord | null;
  presetPatientId?: string;
}) {
  const isEdit = !!prescription;
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);

  const [patientId, setPatientId] = useState(
    prescription?.patientId ?? presetPatientId ?? ""
  );
  const [medication, setMedication] = useState(prescription?.medication ?? "");
  const [dosage, setDosage] = useState(prescription?.dosage ?? "");
  const [instructions, setInstructions] = useState(
    prescription?.instructions ?? ""
  );
  const [prescribedBy, setPrescribedBy] = useState(
    prescription?.prescribedBy ?? user?.displayName ?? ""
  );
  const [status, setStatus] = useState<PrescriptionStatus>(
    prescription?.status ?? "pending"
  );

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
      const res = await fetch(
        isEdit
          ? `/api/prescriptions/${prescription!.id}`
          : "/api/prescriptions",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            patientId,
            medication,
            dosage,
            instructions,
            prescribedBy,
            status,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save prescription");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prescriptions"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      if (patientId) {
        queryClient.invalidateQueries({ queryKey: ["patient", patientId] });
      }
      showToast(isEdit ? "Prescription updated" : "Prescription issued");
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
          ? `Edit Prescription #${prescription?.id}`
          : "Issue New Prescription"
      }
      maxWidth="max-w-xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!isEdit && !patientId) {
            showToast("Select a patient first", "error");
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
            <label className={labelClass}>Medication *</label>
            <input
              type="text"
              value={medication}
              onChange={(e) => setMedication(e.target.value)}
              placeholder="e.g. Amoxicillin 500mg Caps"
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Dosage *</label>
            <input
              type="text"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder="e.g. 1 tab TDS x 7 days"
              required
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Dispensing Instructions *</label>
          <textarea
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Take after meals, complete full course..."
            required
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Prescribed By *</label>
            <input
              type="text"
              value={prescribedBy}
              onChange={(e) => setPrescribedBy(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Dispensing Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PrescriptionStatus)}
              className={inputClass}
            >
              <option value="pending">pending</option>
              <option value="dispensed">dispensed</option>
              <option value="cancelled">cancelled</option>
            </select>
          </div>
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
                ? "Update Rx"
                : "Issue Rx"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
