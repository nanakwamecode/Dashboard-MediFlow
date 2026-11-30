"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Modal from "@/components/common/Modal";
import { useToast } from "@/components/common/ToastProvider";
import type { LabRecord, LabStatus } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  lab: LabRecord | null;
}

export default function LabResultModal({ open, onClose, lab }: Props) {
  if (!open || !lab) return null;
  return <LabResultInner key={lab.id} onClose={onClose} lab={lab} />;
}

function LabResultInner({
  onClose,
  lab,
}: {
  onClose: () => void;
  lab: LabRecord;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [testName, setTestName] = useState(lab.testName);
  const [status, setStatus] = useState<LabStatus>(
    lab.status === "pending" ? "completed" : lab.status
  );
  const [result, setResult] = useState(lab.result ?? "");
  const [notes, setNotes] = useState(lab.notes ?? "");

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/labs/${lab.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testName, status, result, notes }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update lab");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["labs"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["patient", lab.patientId] });
      showToast("Lab investigation updated");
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
      title={`Lab Control — ${lab.testName}`}
      subtitle={`Patient: ${lab.ptName || lab.patientId} · Lab #${lab.id}`}
      maxWidth="max-w-2xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Investigation Name</label>
            <input
              type="text"
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Status Override</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as LabStatus)}
              className={inputClass}
            >
              <option value="pending">pending</option>
              <option value="completed">completed</option>
              <option value="cancelled">cancelled</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass}>
            Laboratory Result / Report Findings
          </label>
          <textarea
            rows={7}
            value={result}
            onChange={(e) => setResult(e.target.value)}
            placeholder="Enter findings, quantitative panels, or narrative report…"
            className="w-full rounded-xl border border-border bg-bg p-3.5 font-mono text-xs leading-relaxed text-ink outline-none focus:border-accent"
          />
        </div>

        <div>
          <label className={labelClass}>Lab Notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Internal lab technician notes…"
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
            {mutation.isPending ? "Saving…" : "Save Lab Report"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
