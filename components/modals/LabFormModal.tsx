"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Modal from "@/components/common/Modal";
import { useToast } from "@/components/common/ToastProvider";
import { useAuthStore } from "@/store/authStore";
import { LAB_CATEGORIES } from "@/lib/clinical";
import { cn } from "@/lib/utils";
import type { Patient } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  presetPatientId?: string;
}

export default function LabFormModal({
  open,
  onClose,
  presetPatientId,
}: Props) {
  if (!open) return null;
  return (
    <LabFormInner
      key={presetPatientId ?? "lab-order"}
      onClose={onClose}
      presetPatientId={presetPatientId}
    />
  );
}

function LabFormInner({
  onClose,
  presetPatientId,
}: {
  onClose: () => void;
  presetPatientId?: string;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const user = useAuthStore((s) => s.user);

  const [patientId, setPatientId] = useState(presetPatientId ?? "");
  const [requestedBy, setRequestedBy] = useState(user?.displayName ?? "");
  const [selectedTests, setSelectedTests] = useState<string[]>([]);
  const [customTest, setCustomTest] = useState("");
  const [notes, setNotes] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>(
    LAB_CATEGORIES[0].name
  );

  const { data: patients = [] } = useQuery<Patient[]>({
    queryKey: ["patients"],
    queryFn: async () => {
      const res = await fetch("/api/patients");
      return (await res.json()).data ?? [];
    },
    enabled: !presetPatientId,
  });

  const { data: catalogData } = useQuery<{
    customTests: Array<{
      id: number;
      category: string;
      testName: string;
      enabled: boolean;
    }>;
  }>({
    queryKey: ["lab-catalog"],
    queryFn: async () => {
      const res = await fetch("/api/labs/catalog");
      return (await res.json()).data ?? { customTests: [] };
    },
  });

  const toggleTest = (name: string) => {
    setSelectedTests((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const tests = [
        ...selectedTests,
        ...(customTest.trim() ? [customTest.trim()] : []),
      ];
      const res = await fetch("/api/labs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId,
          requestedBy: requestedBy.trim(),
          testNames: tests,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to order labs");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["labs"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      if (patientId) {
        queryClient.invalidateQueries({ queryKey: ["patient", patientId] });
      }
      showToast("Lab investigation(s) ordered");
      onClose();
    },
    onError: (err: Error) => showToast(err.message, "error"),
  });

  const categoryObj = LAB_CATEGORIES.find((c) => c.name === activeCategory);
  const customEnabled = (catalogData?.customTests ?? []).filter(
    (c) => c.enabled
  );

  const inputClass =
    "w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-accent";
  const labelClass =
    "mb-1 block font-mono text-[10px] font-semibold tracking-wider text-ink-3 uppercase";

  return (
    <Modal
      open
      onClose={onClose}
      title="Order Lab Investigations"
      subtitle="Select multiple tests from MediFlow's 7-department catalog or enter a custom test"
      maxWidth="max-w-3xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!patientId) {
            showToast("Select a patient first", "error");
            return;
          }
          if (selectedTests.length === 0 && !customTest.trim()) {
            showToast("Select or enter at least one lab test", "error");
            return;
          }
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!presetPatientId && (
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
          <div className={presetPatientId ? "sm:col-span-2" : ""}>
            <label className={labelClass}>Requested By *</label>
            <input
              type="text"
              value={requestedBy}
              onChange={(e) => setRequestedBy(e.target.value)}
              required
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {LAB_CATEGORIES.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => setActiveCategory(cat.name)}
              className={cn(
                "cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all",
                activeCategory === cat.name
                  ? "border-accent bg-accent text-white"
                  : "border-border bg-bg text-ink-2 hover:bg-bg-2"
              )}
            >
              {cat.name}
            </button>
          ))}
          {customEnabled.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveCategory("Custom Clinic Tests")}
              className={cn(
                "cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all",
                activeCategory === "Custom Clinic Tests"
                  ? "border-accent bg-accent text-white"
                  : "border-border bg-bg text-ink-2 hover:bg-bg-2"
              )}
            >
              Custom ({customEnabled.length})
            </button>
          )}
        </div>

        <div className="max-h-56 overflow-y-auto rounded-xl border border-border bg-bg/50 p-3">
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {(activeCategory === "Custom Clinic Tests"
              ? customEnabled.map((t) => t.testName)
              : categoryObj?.tests ?? []
            ).map((test) => {
              const checked = selectedTests.includes(test);
              return (
                <label
                  key={test}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
                    checked
                      ? "border-accent/40 bg-accent/10 font-bold text-ink"
                      : "border-transparent bg-card hover:border-border"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTest(test)}
                    className="accent-accent"
                  />
                  <span>{test}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Custom Test Name (Optional)</label>
            <input
              type="text"
              value={customTest}
              onChange={(e) => setCustomTest(e.target.value)}
              placeholder="Any additional investigation…"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Clinical Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Fasting, urgent, specimen note..."
              className={inputClass}
            />
          </div>
        </div>

        {selectedTests.length > 0 && (
          <div className="text-xs font-semibold text-ink-2">
            Selected ({selectedTests.length}):{" "}
            <span className="font-normal text-ink-3">
              {selectedTests.join(", ")}
            </span>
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
            {mutation.isPending ? "Ordering…" : "Order Investigation(s)"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
