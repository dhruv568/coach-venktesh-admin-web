"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { registerAuthHandlers } from "@/lib/api/client";
import { ConfirmActionDialog, type ConfirmOptions } from "@/components/layout/confirm-action-dialog";
import { StepUpOtpDialog } from "@/components/layout/step-up-dialog";

type ToastKind = "success" | "error" | "info";

interface ToastMessage {
  id: number;
  kind: ToastKind;
  text: string;
}

interface AdminUiContextValue {
  toast: (text: string, kind?: ToastKind) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  triggerStepUp: () => Promise<boolean>;
  theme: "light" | "dark";
  toggleTheme: () => void;
}

const AdminUiContext = React.createContext<AdminUiContextValue | null>(null);

export function useAdminUi() {
  const ctx = React.useContext(AdminUiContext);
  if (!ctx) {
    throw new Error("useAdminUi must be used inside AppProviders");
  }
  return ctx;
}

function subscribeThemeStore(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("cv-theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("cv-theme-change", callback);
  };
}

function getThemeSnapshot(): "light" | "dark" {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function getThemeServerSnapshot(): "light" | "dark" {
  return "light";
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            gcTime: 5 * 60_000,
            retry: (failureCount, err) => {
              const status = (err as { status?: number })?.status;
              if (status && status >= 400 && status < 500) return false;
              return failureCount < 1;
            },
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const theme = React.useSyncExternalStore(
    subscribeThemeStore,
    getThemeSnapshot,
    getThemeServerSnapshot,
  );
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = React.useState<{
    open: boolean;
    options: ConfirmOptions | null;
    resolver: ((v: boolean) => void) | null;
  }>({ open: false, options: null, resolver: null });

  const [stepUpState, setStepUpState] = React.useState<{
    open: boolean;
    resolver: ((v: boolean) => void) | null;
  }>({ open: false, resolver: null });

  const toggleTheme = React.useCallback(() => {
    const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("cv-admin-theme", next);
    } catch {}
    window.dispatchEvent(new Event("cv-theme-change"));
  }, []);

  const toast = React.useCallback((text: string, kind: ToastKind = "success") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const confirm = React.useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ open: true, options, resolver: resolve });
    });
  }, []);

  const triggerStepUp = React.useCallback(() => {
    return new Promise<boolean>((resolve) => {
      setStepUpState({ open: true, resolver: resolve });
    });
  }, []);

  React.useEffect(() => {
    registerAuthHandlers({
      onStepUpRequired: triggerStepUp,
      onSessionExpired: (code, message) => {
        queryClient.clear();
        const reason = code || "UNAUTHORIZED";
        toast(message || "Session ended. Please sign in again.", "error");
        router.replace(`/login?reason=${encodeURIComponent(reason)}`);
      },
    });
  }, [queryClient, router, toast, triggerStepUp]);

  const value = React.useMemo<AdminUiContextValue>(
    () => ({ toast, confirm, triggerStepUp, theme, toggleTheme }),
    [toast, confirm, triggerStepUp, theme, toggleTheme],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AdminUiContext.Provider value={value}>
        {children}

        <ConfirmActionDialog
          open={confirmState.open}
          options={confirmState.options}
          onResolve={(result) => {
            confirmState.resolver?.(result);
            setConfirmState({ open: false, options: null, resolver: null });
          }}
        />

        <StepUpOtpDialog
          open={stepUpState.open}
          onResolve={(verified) => {
            if (verified) toast("Identity re-verified for sensitive actions.", "success");
            stepUpState.resolver?.(verified);
            setStepUpState({ open: false, resolver: null });
          }}
        />

        <div
          aria-live="polite"
          className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-full max-w-sm flex-col gap-2"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex items-start gap-2.5 rounded-2xl border border-[var(--border-gold)] bg-[var(--bg-surface)] px-4 py-3 text-sm shadow-xl animate-fade-up"
            >
              {t.kind === "error" ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#b3261e] dark:text-[#fca5a5]" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1f6e43] dark:text-[#4ade80]" />
              )}
              <span className="flex-1 text-[var(--text-primary)]">{t.text}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="rounded-md p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </AdminUiContext.Provider>
    </QueryClientProvider>
  );
}
