"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  LockKeyhole,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { adminApi } from "@/lib/api/endpoints";
import { PhoneCountries, PhoneFormSchema, OtpVerifySchema } from "@/lib/validation/schemas";
import { maskPhoneDisplay } from "@/lib/utils";
import { useAdminUi } from "@/components/providers/app-providers";
import { BrandEmblem, CelestialLotusWatermark } from "@/components/layout/brand-emblem";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";

type PhoneFormValues = z.infer<typeof PhoneFormSchema>;
type OtpFormValues = z.infer<typeof OtpVerifySchema>;

const REASON_MESSAGES: Record<string, string> = {
  SESSION_REPLACED:
    "Your previous session was replaced because this account signed in on another device.",
  SESSION_EXPIRED: "Your administrative session expired. Please verify with OTP again.",
  SESSION_REVOKED: "Your session was revoked. Please sign in again.",
  SESSION_LOGGED_OUT: "You have been securely signed out.",
  SUPER_ADMIN_REQUIRED: "Access restricted to authorized SUPER_ADMIN accounts.",
};

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, toggleTheme, toast } = useAdminUi();

  const nextPath = React.useMemo(() => {
    const raw = searchParams.get("next");
    if (raw && raw.startsWith("/") && !raw.startsWith("//")) return raw;
    return "/dashboard";
  }, [searchParams]);

  const reasonCode = searchParams.get("reason") || "";
  const reasonBanner = REASON_MESSAGES[reasonCode] || null;

  const [step, setStep] = React.useState<"phone" | "otp">("phone");
  const [formattedPhone, setFormattedPhone] = React.useState("");
  const [challenge, setChallenge] = React.useState<{
    challengeId: string;
    expiresAt: string;
    resendAt: string;
    devOtp?: string;
  } | null>(null);
  const [resendSeconds, setResendSeconds] = React.useState(0);
  const [expirySeconds, setExpirySeconds] = React.useState(0);
  const [serverError, setServerError] = React.useState<string | null>(reasonBanner);

  const phoneForm = useForm<PhoneFormValues>({
    resolver: zodResolver(PhoneFormSchema),
    defaultValues: { dialCode: "+91", nationalNumber: "" },
  });

  const otpForm = useForm<OtpFormValues>({
    resolver: zodResolver(OtpVerifySchema),
    defaultValues: { code: "" },
  });

  React.useEffect(() => {
    if (!challenge) return;
    const tick = () => {
      const now = Date.now();
      setResendSeconds(Math.max(0, Math.ceil((new Date(challenge.resendAt).getTime() - now) / 1000)));
      setExpirySeconds(Math.max(0, Math.ceil((new Date(challenge.expiresAt).getTime() - now) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [challenge]);

  const formatTimer = (sec: number) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, "0");
    const ss = String(sec % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  };

  const requestOtpForPhone = async (values: PhoneFormValues) => {
    setServerError(null);
    const country = PhoneCountries.find((c) => c.dialCode === values.dialCode) ?? PhoneCountries[0];
    if (country.dialCode !== "+91") {
      setServerError("SMS verification via MyProFunnels requires an Indian mobile number (+91).");
      return;
    }
    if (!country.pattern.test(values.nationalNumber.trim())) {
      setServerError(`Enter a valid ${country.digits}-digit ${country.label} mobile number.`);
      return;
    }

    const fullPhone = `${values.dialCode}${values.nationalNumber.trim()}`;
    try {
      const res = await adminApi.requestOtp(fullPhone);
      setFormattedPhone(fullPhone);
      setChallenge(res);
      otpForm.reset({ code: "" });
      setStep("otp");
      toast("6-digit verification code sent.", "info");
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "Could not request verification code.");
    }
  };

  const handleResend = async () => {
    if (!formattedPhone || resendSeconds > 0) return;
    setServerError(null);
    try {
      const res = await adminApi.requestOtp(formattedPhone);
      setChallenge(res);
      otpForm.reset({ code: "" });
      toast("A fresh 6-digit OTP has been sent.", "info");
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "Could not resend verification code.");
    }
  };

  const verifySubmittedOtp = async (values: OtpFormValues) => {
    if (!challenge) return;
    setServerError(null);
    try {
      await adminApi.verifyOtp(challenge.challengeId, values.code.trim());
      toast("Welcome back to the Super Admin Portal.", "success");
      router.replace(nextPath);
      router.refresh();
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "Verification failed.");
    }
  };

  const otpDigits = otpForm.watch("code") || "";

  return (
    <main className="relative flex min-h-screen flex-col lg:flex-row">
      {/* Left Brand Showcase Panel */}
      <section className="relative hidden lg:flex lg:w-[48%] xl:w-[50%] flex-col justify-between overflow-hidden brand-hero-gradient p-10 text-[#fff9ed]">
        <CelestialLotusWatermark className="absolute -top-16 -right-16 h-80 w-80 text-[#d8a83e]/12" />
        <CelestialLotusWatermark className="absolute -bottom-24 -left-16 h-96 w-96 text-[#d8a83e]/10" />

        <div className="relative z-10 flex items-center gap-3.5">
          <BrandEmblem size={54} />
          <div>
            <p className="text-xs font-semibold tracking-[0.22em] uppercase text-[#d8a83e]">
              Official Administrative Extension
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#fff9ed]">
              Coach Dr. Venktesh
            </h2>
          </div>
        </div>

        <div className="relative z-10 my-auto flex flex-col items-center text-center py-6">
          <div className="relative mb-6 w-60 overflow-hidden rounded-[26px] border border-[#d8a83e]/45 shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
            <Image
              src="/brand/welcome_approved.png"
              alt="Coach Dr. Venktesh — Spiritual Angel Healer Sanctuary"
              width={480}
              height={986}
              className="h-auto w-full object-cover"
              priority
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1c0725]/65 via-transparent to-transparent" />
          </div>

          <p className="font-display text-2xl font-semibold text-[#f6e7ba]">
            Spiritual Divine Energy Centre
          </p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#e9dfec]">
            Steward courses, live Zoom gatherings, consultations, remote app configuration,
            and platform diagnostics from a unified, audited command center.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 text-left text-xs">
            {[
              "Spiritual Healing",
              "Energy Balance",
              "Angel Guidance",
              "Divine Transformation",
            ].map((pillar) => (
              <div
                key={pillar}
                className="flex items-center gap-2 rounded-xl border border-[#d8a83e]/25 bg-white/5 px-3 py-2 backdrop-blur-xs"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#d8a83e]" aria-hidden="true" />
                <span className="font-medium text-[#fff9ed]">{pillar}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-[#d8a83e]/20 pt-4 text-xs text-[#cbbcd3]">
          <span>Protected by HttpOnly Sessions &amp; Step-Up OTP</span>
          <span>Single-Device Governance Active</span>
        </div>
      </section>

      {/* Right Authentication Form Panel */}
      <section className="relative flex flex-1 flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 lg:hidden">
            <BrandEmblem size={42} />
            <div>
              <p className="font-display text-base font-bold text-[var(--text-heading)]">
                Coach Dr. Venktesh
              </p>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                Spiritual Angel Healer
              </p>
            </div>
          </div>
          <div className="hidden lg:flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <ShieldCheck className="h-4 w-4 text-[#d8a83e]" aria-hidden="true" />
            <span>Super Admin Web Portal</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-8 animate-fade-up">
          <div className="rounded-2xl border border-[var(--border-gold)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-[0_18px_48px_-18px_rgba(66,20,79,0.18)]">
            <div className="mb-6 flex flex-col items-center text-center">
              <BrandEmblem size={76} className="mb-4" />
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d8a83e]/40 bg-[#f6e7ba]/45 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase text-[#42144f] dark:bg-[#d8a83e]/15 dark:text-[#f6e7ba]">
                <LockKeyhole className="h-3 w-3" aria-hidden="true" />
                Super Admin Access
              </span>
              <h1 className="mt-3 font-display text-3xl font-semibold text-[var(--text-heading)]">
                {step === "phone" ? "Welcome Back" : "OTP Verification"}
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                {step === "phone"
                  ? "Sign in with your authorized Super Admin mobile number."
                  : "Enter the 6-digit verification code sent via MyProFunnels SMS."}
              </p>
            </div>

            {serverError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-[#b3261e]/40 bg-[#fde8e8] px-3.5 py-2.5 text-xs font-medium text-[#b3261e] dark:bg-[#b3261e]/15 dark:text-[#fca5a5]"
              >
                {serverError}
              </div>
            )}

            {step === "phone" ? (
              <form
                onSubmit={phoneForm.handleSubmit(requestOtpForPhone)}
                className="space-y-4"
                noValidate
              >
                <div className="grid grid-cols-[112px_1fr] gap-3">
                  <div>
                    <Label htmlFor="dialCode">Code</Label>
                    <Select id="dialCode" {...phoneForm.register("dialCode")}>
                      {PhoneCountries.map((c) => (
                        <option key={c.code} value={c.dialCode}>
                          {c.dialCode} {c.code}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="nationalNumber">Mobile number</Label>
                    <Input
                      id="nationalNumber"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      placeholder="10-digit number"
                      {...phoneForm.register("nationalNumber", {
                        onChange: (e) => {
                          e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
                          if (serverError) setServerError(null);
                        },
                      })}
                    />
                  </div>
                </div>
                {phoneForm.formState.errors.nationalNumber && (
                  <p className="text-xs font-medium text-[#b3261e] dark:text-[#fca5a5]">
                    {phoneForm.formState.errors.nationalNumber.message}
                  </p>
                )}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={phoneForm.formState.isSubmitting}
                >
                  Get OTP
                </Button>

                <p className="text-center text-xs leading-relaxed text-[var(--text-muted)]">
                  Signing in here replaces any active mobile Super Admin session under the
                  platform&apos;s single-device security policy.
                </p>
              </form>
            ) : (
              <form
                onSubmit={otpForm.handleSubmit(verifySubmittedOtp)}
                className="space-y-5"
                noValidate
              >
                <div className="text-center text-sm font-semibold text-[var(--text-heading)]">
                  {maskPhoneDisplay(formattedPhone)}
                </div>

                {/* 6-digit accessible OTP input */}
                <div className="relative">
                  <div className="grid grid-cols-6 gap-2" aria-hidden="true">
                    {Array.from({ length: 6 }).map((_, i) => {
                      const active = i === Math.min(otpDigits.length, 5);
                      return (
                        <div
                          key={i}
                          className={`flex h-13 items-center justify-center rounded-xl border text-xl font-bold transition-all ${
                            active
                              ? "border-2 border-[#42144f] bg-[var(--bg-surface)] dark:border-[#d8a83e]"
                              : "border-[#d8a83e]/70 bg-[var(--bg-surface)]"
                          }`}
                        >
                          {otpDigits[i] || ""}
                        </div>
                      );
                    })}
                  </div>
                  <input
                    aria-label="Six-digit verification code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    className="absolute inset-0 h-full w-full cursor-text opacity-0"
                    {...otpForm.register("code", {
                      onChange: (e) => {
                        e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6);
                        if (serverError) setServerError(null);
                      },
                    })}
                  />
                </div>

                {otpForm.formState.errors.code && (
                  <p className="text-center text-xs font-medium text-[#b3261e] dark:text-[#fca5a5]">
                    {otpForm.formState.errors.code.message}
                  </p>
                )}

                {challenge?.devOtp && (
                  <p className="text-center text-xs text-[var(--text-muted)]">
                    Development OTP: <span className="font-mono font-bold">{challenge.devOtp}</span>
                  </p>
                )}

                <div className="text-center text-xs font-medium text-[var(--text-muted)]">
                  {expirySeconds === 0 ? (
                    <span className="text-[#b3261e] dark:text-[#fca5a5]">
                      This verification code has expired. Request a new code.
                    </span>
                  ) : (
                    <span>Code expires in {formatTimer(expirySeconds)}</span>
                  )}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={otpForm.formState.isSubmitting}
                  disabled={otpDigits.length !== 6 || expirySeconds === 0}
                >
                  Verify &amp; Continue
                </Button>

                <div className="flex flex-col items-center gap-2 pt-1 text-xs">
                  <button
                    type="button"
                    disabled={resendSeconds > 0}
                    onClick={handleResend}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#42144f] hover:underline disabled:opacity-50 dark:text-[#f6e7ba] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    {resendSeconds > 0
                      ? `Resend OTP in ${formatTimer(resendSeconds)}`
                      : "Resend OTP"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("phone");
                      setChallenge(null);
                      setServerError(null);
                    }}
                    className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text-heading)] cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Change mobile number
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        <footer className="text-center text-xs text-[var(--text-muted)]">
          Coach Dr. Venktesh — Spiritual Angel Healer · Super Admin Portal
        </footer>
      </section>
    </main>
  );
}
