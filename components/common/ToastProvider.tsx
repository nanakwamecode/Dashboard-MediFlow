"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { cn } from "@/lib/utils";

interface ToastItem {
  id: number;
  message: string;
  tone: "success" | "error" | "info";
}

interface ToastContextValue {
  showToast: (
    message: string,
    toneOrIcon?: "success" | "error" | "info" | string
  ) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback(
    (message: string, toneOrIcon?: "success" | "error" | "info" | string) => {
      const tone: ToastItem["tone"] =
        toneOrIcon === "error" || toneOrIcon === "⚠"
          ? "error"
          : toneOrIcon === "info" || toneOrIcon === "◈"
            ? "info"
            : "success";
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="pointer-events-none fixed right-5 bottom-5 z-[100] flex max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto animate-fade-in flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg",
              t.tone === "error"
                ? "border-status-high-border bg-status-high-bg text-status-high"
                : t.tone === "info"
                  ? "border-blue/30 bg-blue-bg text-blue"
                  : "border-status-normal-border bg-status-normal-bg text-status-normal"
            )}
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-current" />
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
