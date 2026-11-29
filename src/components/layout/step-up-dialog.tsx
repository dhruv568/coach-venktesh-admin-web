"use client";

import * as React from "react";
import { KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { adminApi } from "@/lib/api/endpoints";

export function StepUpOtpDialog({
  open,
  onResolve,
}: {
  open: boolean;
  onResolve: (verified: boolean) => void;
}) {
  const [challengeId, setChallengeId] = React.useState<string | null>(null);
  const [devOtp, setDevOtp] = React.useState<string | null>(null);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [requesting, setRequesting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [cooldown, setCooldown] = React.useState(0);

  const requestChallenge = React.useCallback(async () => {
    setRequesting(true);
    setError(null);
    try {
      const res = await adminApi.requestStepUpOtp();
      setChallengeId(res.challengeId);
      setDevOtp(res.devOtp ?? null);
      const sec = Math.max(0, Math.ceil((new Date(res.resendAt).getTime() - Date.now()) / 1000));
      setCooldown(sec);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send step-up OTP.");
    } finally {
      setRequesting(false);
    }
  }, []);

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    adminApi
      .requestStepUpOtp()
      .then((res) => {
        if (!active) return;
        setCode("");
        setError(null);
        setChallengeId(res.challengeId);
        setDevOtp(res.devOtp ?? null);
        const sec = Math.max(0, Math.ceil((new Date(res.resendAt).getTime() - Date.now()) / 1000));
        setCooldown(sec);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : "Could not send step-up OTP.");
      });
    return () => {
      active = false;
    };
  }, [open]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId || !/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit verification code.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminApi.verifyStepUpOtp(challengeId, code.trim());
      onResolve(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setChallengeId(null);
          setCode("");
          setError(null);
          onResolve(false);
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-[#42144f] text-[#f6e7ba]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <DialogTitle>Step-Up OTP Verification Required</DialogTitle>
          <DialogDescription>
            Sensitive administrative operations require recent OTP verification. Enter the 6-digit
            code sent to your Super Admin mobile number.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleVerify} className="space-y-4">
          {requesting || (!challengeId && !error) ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-3 text-sm text-[var(--text-muted)]">
              Requesting verification code…
            </div>
          ) : (
            <div>
              <Label htmlFor="stepup-otp-input">6-Digit OTP Verification Code</Label>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <Input
                  id="stepup-otp-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  className="pl-10 tracking-[0.35em] font-semibold text-base"
                  autoFocus
                />
              </div>
              {devOtp && (
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  Test OTP: <span className="font-mono font-semibold">{devOtp}</span>
                </p>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#b3261e]/35 bg-[#b3261e]/10 px-3 py-2 text-xs font-medium text-[#b3261e] dark:text-[#fca5a5]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              disabled={requesting || cooldown > 0}
              onClick={() => void requestChallenge()}
              className="inline-flex items-center gap-1 font-semibold text-[#42144f] hover:underline disabled:opacity-50 dark:text-[#f6e7ba] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Code"}
            </button>
            <span className="text-[var(--text-muted)]">Valid for 15 minutes</span>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onResolve(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={requesting || code.length !== 6}>
              Verify & Continue
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
