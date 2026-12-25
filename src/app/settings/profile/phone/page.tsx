"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { doc, updateDoc } from "firebase/firestore";
import {
  ChevronLeft,
  Smartphone,
  ShieldCheck,
  Loader2,
  Delete,
  ClipboardPaste,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { MarketHeader } from "@/components/market-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const OTP_LENGTH = 6;

function PhoneVerificationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: isUserLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const redirectUrl = searchParams.get("redirect") || "/settings/profile";

  const userDocRef = useMemoFirebase(() => {
    if (!db || !user?.uid) return null;
    return doc(db, "users", user.uid);
  }, [db, user?.uid]);
  const { data: userData } = useDoc(userDocRef);

  const [step, setStep] = useState<"input" | "verify">("input");
  const [phoneInput, setPhoneInput] = useState("");
  const [formattedPhoneTarget, setFormattedPhoneTarget] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [initializedPhone, setInitializedPhone] = useState(false);

  const desktopInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!initializedPhone && userData) {
      const existing = String(
        userData.phoneNumber || userData.phone || user?.phoneNumber || ""
      ).trim();
      if (existing) setPhoneInput(existing);
      setInitializedPhone(true);
    }
  }, [userData, user?.phoneNumber, initializedPhone]);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace(`/login?redirect=${encodeURIComponent("/settings/profile/phone")}`);
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [countdown]);

  const otpCode = otpDigits.join("");
  const activeDigitIndex = Math.min(
    otpDigits.findIndex((d) => d === "") === -1 ? OTP_LENGTH - 1 : otpDigits.findIndex((d) => d === ""),
    OTP_LENGTH - 1
  );

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = phoneInput.trim();
    if (!cleaned || cleaned.replace(/\D/g, "").length < 10) {
      toast({
        variant: "destructive",
        title: "Nomor WhatsApp Tidak Valid",
        description: "Masukkan nomor WhatsApp aktif minimal 10 digit (contoh: 081234567890).",
      });
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch("/api/wa-bot/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleaned, purpose: "profile_phone" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal mengirim kode OTP WhatsApp.");
      }

      setFormattedPhoneTarget(data.phone || cleaned);
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setStep("verify");
      setCountdown(60);
      toast({
        title: "Kode OTP Terkirim",
        description: data.message || "Periksa pesan WhatsApp Anda untuk melihat kode 6 digit.",
      });

      setTimeout(() => {
        desktopInputRefs.current[0]?.focus();
      }, 120);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mengirim OTP",
        description: err.message || "Pastikan nomor terdaftar di WhatsApp dan coba lagi.",
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleVerifyOtp = async (codeOverride?: string) => {
    const code = (codeOverride ?? otpCode).trim();
    if (code.length < OTP_LENGTH) {
      toast({
        variant: "destructive",
        title: "Kode OTP Belum Lengkap",
        description: "Masukkan seluruh 6 digit kode OTP dari WhatsApp Anda.",
      });
      return;
    }
    if (!user || !db) return;

    setIsVerifying(true);
    try {
      const token = await user.getIdToken();
      const oldPhoneVal = String(
        userData?.phoneNumber || userData?.phone || user?.phoneNumber || ""
      ).trim();
      const isChange = Boolean(oldPhoneVal);
      const targetEmail = userData?.email || user.email || "";
      const displayName = userData?.displayName || user.displayName || "Pengguna";

      const res = await fetch("/api/wa-bot/otp/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          phone: phoneInput.trim(),
          code,
          purpose: "profile_phone",
          displayName,
          email: targetEmail,
          isChange,
          oldPhone: oldPhoneVal,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Kode OTP tidak valid atau sudah kedaluwarsa.");
      }

      const verifiedPhone = phoneInput.trim();
      await updateDoc(doc(db, "users", user.uid), {
        phoneNumber: verifiedPhone,
        phoneVerified: true,
        phoneVerifiedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      toast({
        title: "Nomor WhatsApp Terverifikasi",
        description: "Nomor HP Anda berhasil diverifikasi via WhatsApp dan disimpan.",
      });

      router.replace(redirectUrl);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Verifikasi Gagal",
        description: err.message || "Kode OTP salah atau sudah kedaluwarsa.",
      });
    } finally {
      setIsVerifying(false);
    }
  };

  // Desktop 6-box input handlers
  const handleDesktopDigitChange = (index: number, rawVal: string) => {
    const digitsOnly = rawVal.replace(/\D/g, "");
    if (!digitsOnly) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }

    if (digitsOnly.length > 1) {
      // Handle paste or autofill into one box
      const next = [...otpDigits];
      for (let i = 0; i < digitsOnly.length && index + i < OTP_LENGTH; i++) {
        next[index + i] = digitsOnly[i];
      }
      setOtpDigits(next);
      const focusIdx = Math.min(index + digitsOnly.length, OTP_LENGTH - 1);
      desktopInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly[0];
    setOtpDigits(next);
    if (index < OTP_LENGTH - 1) {
      desktopInputRefs.current[index + 1]?.focus();
    }
  };

  const handleDesktopKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = "";
        setOtpDigits(next);
      } else if (index > 0) {
        const next = [...otpDigits];
        next[index - 1] = "";
        setOtpDigits(next);
        desktopInputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === "ArrowLeft" && index > 0) {
      desktopInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      desktopInputRefs.current[index + 1]?.focus();
    } else if (e.key === "Enter" && otpCode.length === OTP_LENGTH) {
      handleVerifyOtp();
    }
  };

  const handlePasteOtp = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill("");
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setOtpDigits(next);
    const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
    desktopInputRefs.current[focusIdx]?.focus();
  };

  // Mobile custom numeric keypad handlers
  const handleKeypadDigit = (digit: string) => {
    if (isVerifying) return;
    const emptyIdx = otpDigits.findIndex((d) => d === "");
    if (emptyIdx === -1) return;
    const next = [...otpDigits];
    next[emptyIdx] = digit;
    setOtpDigits(next);
  };

  const handleKeypadBackspace = () => {
    if (isVerifying) return;
    const next = [...otpDigits];
    for (let i = OTP_LENGTH - 1; i >= 0; i--) {
      if (next[i] !== "") {
        next[i] = "";
        setOtpDigits(next);
        return;
      }
    }
  };

  const handleKeypadClear = () => {
    if (isVerifying) return;
    setOtpDigits(Array(OTP_LENGTH).fill(""));
  };

  const handleMobilePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const digits = text.replace(/\D/g, "").slice(0, OTP_LENGTH);
      if (!digits) {
        toast({
          variant: "destructive",
          title: "Clipboard Kosong",
          description: "Tidak ditemukan angka kode OTP di clipboard Anda.",
        });
        return;
      }
      const next = Array(OTP_LENGTH).fill("");
      for (let i = 0; i < digits.length; i++) next[i] = digits[i];
      setOtpDigits(next);
    } catch {
      toast({
        variant: "destructive",
        title: "Tidak Dapat Membaca Clipboard",
        description: "Silakan masukkan kode OTP menggunakan tombol angka di bawah.",
      });
    }
  };

  const hasExistingVerifiedPhone = Boolean(
    userData?.phoneNumber && userData?.phoneVerified === true
  );

  return (
    <div className="min-h-screen bg-white md:bg-[#F8FAFC] dark:bg-[#0A0A0A] flex flex-col font-body text-slate-900 dark:text-neutral-100">
      {/* Desktop Header */}
      <div className="hidden md:block">
        <MarketHeader />
      </div>

      {/* Mobile Sticky Top Bar */}
      <header className="md:hidden sticky top-0 z-40 h-[52px] bg-white dark:bg-[#0A0A0A] border-b border-slate-200/80 dark:border-neutral-800 px-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (step === "verify") {
              setStep("input");
              setOtpDigits(Array(OTP_LENGTH).fill(""));
            } else {
              router.back();
            }
          }}
          aria-label="Kembali"
          className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-sm font-bold text-slate-900 dark:text-white truncate">
          {step === "input"
            ? hasExistingVerifiedPhone
              ? "Ubah Nomor WhatsApp"
              : "Verifikasi Nomor WhatsApp"
            : "Masukkan Kode OTP"}
        </h1>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex flex-col md:items-center md:justify-center md:pt-24 md:pb-12 md:px-4">
        <div className="flex-1 md:flex-initial w-full md:max-w-[440px] flex flex-col justify-between md:bg-white md:dark:bg-[#141414] md:border md:border-slate-200/80 md:dark:border-neutral-800 md:rounded-3xl md:shadow-sm md:p-7">
          {/* Top / Content Section */}
          <div className="px-5 pt-6 pb-4 md:p-0 space-y-6">
            {/* Desktop Back Link */}
            <div className="hidden md:flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  if (step === "verify") {
                    setStep("input");
                    setOtpDigits(Array(OTP_LENGTH).fill(""));
                  } else {
                    router.back();
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{step === "verify" ? "Ubah Nomor" : "Kembali ke Profil"}</span>
              </button>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00AA5B] bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5" />
                OTP WhatsApp
              </span>
            </div>

            {step === "input" ? (
              <form onSubmit={handleSendOtp} className="space-y-5">
                <div className="space-y-2 text-center md:text-left">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] flex items-center justify-center mx-auto md:mx-0">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <h2 className="text-lg md:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {hasExistingVerifiedPhone ? "Ubah Nomor WhatsApp" : "Tambahkan Nomor WhatsApp"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
                    Kami akan mengirimkan kode OTP 6 digit ke WhatsApp Anda untuk memastikan nomor aktif dan benar milik Anda.
                  </p>
                </div>

                {hasExistingVerifiedPhone && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="text-[10.5px] text-slate-400">Nomor Saat Ini</p>
                      <p className="font-bold text-slate-800 dark:text-neutral-100 truncate">
                        {userData?.phoneNumber}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-[#00AA5B] text-[10px] font-bold shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      Terverifikasi
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-neutral-300">
                    Nomor WhatsApp Aktif
                  </label>
                  <Input
                    type="tel"
                    inputMode="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="h-12 rounded-xl text-sm font-semibold border-slate-200 dark:border-neutral-700 bg-slate-50/70 dark:bg-neutral-900 focus-visible:ring-1 focus-visible:ring-[#00AA5B] focus-visible:border-[#00AA5B]"
                    autoFocus
                  />
                  <p className="text-[11px] text-slate-400">
                    Gunakan awalan 08 atau 628 yang terdaftar di WhatsApp.
                  </p>
                </div>

                <Button
                  type="submit"
                  disabled={isSending}
                  className="w-full h-11 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold text-sm shadow-none cursor-pointer"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      Mengirim Kode OTP...
                    </>
                  ) : (
                    "Kirim Kode OTP WhatsApp"
                  )}
                </Button>

                <div className="text-center">
                  <Link
                    href={redirectUrl}
                    className="text-xs font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-neutral-200"
                  >
                    Batal &amp; Kembali
                  </Link>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="space-y-1.5 text-center">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] flex items-center justify-center mx-auto">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Verifikasi Kode OTP
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
                    Masukkan 6 digit kode yang dikirim via WhatsApp ke{" "}
                    <strong className="text-slate-900 dark:text-white">
                      +{formattedPhoneTarget || phoneInput}
                    </strong>
                  </p>
                </div>

                {/* Desktop: 6 Separate Interactive Input Boxes */}
                <div
                  className="hidden md:flex items-center justify-center gap-2.5"
                  onPaste={handlePasteOtp}
                >
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        desktopInputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? "one-time-code" : "off"}
                      maxLength={OTP_LENGTH}
                      value={digit}
                      onChange={(e) => handleDesktopDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => handleDesktopKeyDown(idx, e)}
                      aria-label={`Digit OTP ke-${idx + 1}`}
                      className={cn(
                        "w-12 h-14 rounded-xl border-2 text-center text-xl font-extrabold tabular-nums outline-none transition-all bg-slate-50/70 dark:bg-neutral-900",
                        digit
                          ? "border-[#00AA5B] bg-emerald-50/40 dark:bg-emerald-950/30 text-slate-900 dark:text-white"
                          : "border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white focus:border-[#00AA5B] focus:bg-white dark:focus:bg-neutral-900 focus:ring-2 focus:ring-[#00AA5B]/20"
                      )}
                    />
                  ))}
                </div>

                {/* Mobile: 6 Separate Visual Boxes (Driven by Custom Numeric Keypad below) */}
                <div className="md:hidden space-y-3">
                  <div className="grid grid-cols-6 gap-2 max-w-[330px] mx-auto">
                    {otpDigits.map((digit, idx) => {
                      const isActive = idx === activeDigitIndex && !digit;
                      return (
                        <div
                          key={idx}
                          className={cn(
                            "h-[52px] rounded-xl border-2 flex items-center justify-center text-xl font-extrabold tabular-nums transition-all select-none",
                            digit
                              ? "border-[#00AA5B] bg-emerald-50/50 dark:bg-emerald-950/30 text-slate-900 dark:text-white"
                              : isActive
                              ? "border-[#00AA5B] bg-white dark:bg-neutral-900 ring-2 ring-[#00AA5B]/20"
                              : "border-slate-200 dark:border-neutral-700 bg-slate-50/70 dark:bg-neutral-900 text-slate-400"
                          )}
                        >
                          {digit ? (
                            digit
                          ) : isActive ? (
                            <span className="w-0.5 h-5 bg-[#00AA5B] animate-pulse rounded-full" />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Paste Helper on Mobile */}
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleMobilePasteFromClipboard}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-neutral-800 text-[11px] font-semibold text-slate-600 dark:text-neutral-300 active:scale-95 transition-transform"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5 text-[#00AA5B]" />
                      <span>Tempel Kode</span>
                    </button>
                  </div>
                </div>

                {/* Resend & Change Number Row */}
                <div className="flex items-center justify-between text-xs px-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("input");
                      setOtpDigits(Array(OTP_LENGTH).fill(""));
                    }}
                    className="font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Ganti Nomor
                  </button>
                  <button
                    type="button"
                    disabled={countdown > 0 || isSending}
                    onClick={() => handleSendOtp()}
                    className={cn(
                      "font-bold transition-colors",
                      countdown > 0
                        ? "text-slate-400 cursor-not-allowed"
                        : "text-[#00AA5B] hover:underline"
                    )}
                  >
                    {countdown > 0 ? `Kirim ulang (${countdown}d)` : "Kirim Ulang OTP"}
                  </button>
                </div>

                {/* Primary Verify Button */}
                <Button
                  type="button"
                  onClick={() => handleVerifyOtp()}
                  disabled={isVerifying || otpCode.length < OTP_LENGTH}
                  className="w-full h-11 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold text-sm shadow-none disabled:opacity-50 cursor-pointer"
                >
                  {isVerifying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      Memverifikasi...
                    </>
                  ) : (
                    "Verifikasi & Simpan Nomor"
                  )}
                </Button>
              </div>
            )}
          </div>

          {/* Mobile Custom Numeric Keypad (1-9, Reset, 0, Backspace) — Only during OTP Verify Step */}
          {step === "verify" && (
            <div className="md:hidden bg-slate-50/90 dark:bg-[#111111] border-t border-slate-200/80 dark:border-neutral-800 px-3 pt-3 pb-5 pb-safe mt-auto">
              <div className="grid grid-cols-3 gap-2 max-w-sm mx-auto">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleKeypadDigit(num)}
                    className="h-[52px] rounded-2xl bg-white dark:bg-[#1C1C1C] border border-slate-200/70 dark:border-neutral-800 shadow-2xs text-xl font-extrabold text-slate-900 dark:text-white active:scale-95 active:bg-emerald-50 dark:active:bg-emerald-950/40 active:border-[#00AA5B]/40 transition-all select-none"
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleKeypadClear}
                  aria-label="Hapus semua"
                  className="h-[52px] rounded-2xl bg-slate-100/90 dark:bg-neutral-900 border border-slate-200/60 dark:border-neutral-800 flex items-center justify-center text-slate-500 dark:text-neutral-400 active:scale-95 transition-all select-none"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleKeypadDigit("0")}
                  className="h-[52px] rounded-2xl bg-white dark:bg-[#1C1C1C] border border-slate-200/70 dark:border-neutral-800 shadow-2xs text-xl font-extrabold text-slate-900 dark:text-white active:scale-95 active:bg-emerald-50 dark:active:bg-emerald-950/40 active:border-[#00AA5B]/40 transition-all select-none"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleKeypadBackspace}
                  aria-label="Hapus satu digit"
                  className="h-[52px] rounded-2xl bg-slate-100/90 dark:bg-neutral-900 border border-slate-200/60 dark:border-neutral-800 flex items-center justify-center text-slate-700 dark:text-neutral-200 active:scale-95 transition-all select-none"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function PhoneVerificationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#0A0A0A]">
          <Loader2 className="w-6 h-6 animate-spin text-[#00AA5B]" />
        </div>
      }
    >
      <PhoneVerificationContent />
    </Suspense>
  );
}
