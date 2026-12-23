"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Home,
  RefreshCw,
  HelpCircle,
  ServerCrash,
  ShieldAlert,
  RotateCcw,
} from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[APP_ERROR_BOUNDARY]", error);
  }, [error]);

  const handleHardReload = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white dark:bg-[#0A0A0A] flex flex-col justify-between font-body text-foreground relative overflow-hidden">
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] sm:w-[520px] h-[320px] sm:h-[520px] bg-rose-500/10 dark:bg-rose-500/10 rounded-full blur-3xl"
      />

      {/* Top Navigation Bar */}
      <header className="relative z-10 w-full border-b border-border/70 dark:border-white/[0.08] bg-white/85 dark:bg-[#0A0A0A]/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 group transition-opacity hover:opacity-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/img/logo.png"
              alt="MarketPointID"
              className="h-8 w-auto object-contain"
            />
            <span className="font-headline font-bold text-base tracking-tight text-foreground">
              MarketPoint<span className="text-[#00AA5B]">ID</span>
            </span>
          </Link>

          <Link
            href="/support"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-[#00AA5B] transition-colors"
          >
            <HelpCircle className="w-4 h-4" />
            <span>Bantuan</span>
          </Link>
        </div>
      </header>

      {/* Main Centered Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-lg text-center flex flex-col items-center animate-in fade-in zoom-in-95 duration-300">
          {/* Emblem */}
          <div className="relative mb-5 flex flex-col items-center">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center shadow-sm mb-3">
              <ServerCrash className="w-10 h-10 sm:w-12 sm:h-12 text-rose-500" />
            </div>
            <span className="font-headline font-black text-5xl sm:text-6xl tracking-tighter text-foreground/90 tabular-nums leading-none select-none">
              505
            </span>
          </div>

          {/* Status Pill */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-[11px] font-bold tracking-wider uppercase mb-3">
            <span>Terjadi Gangguan</span>
            <span className="opacity-40">·</span>
            <span>Kesalahan Sistem</span>
          </div>

          {/* Headline & Copy */}
          <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold font-headline tracking-tight text-foreground">
            Ups, Halaman Mengalami Kendala
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-2.5 max-w-md leading-relaxed">
            Terjadi kesalahan tak terduga saat memuat halaman ini. Anda dapat mencoba memuat ulang atau kembali ke beranda.
          </p>

          {error?.digest && (
            <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FAFAFA] dark:bg-[#141414] border border-border/80 dark:border-white/[0.08] text-[11px] font-mono text-muted-foreground">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span>Kode Referensi: {error.digest}</span>
            </div>
          )}

          {/* Primary Actions */}
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full max-w-xs sm:max-w-md">
            <Button
              type="button"
              onClick={() => reset()}
              className="w-full sm:w-auto h-10 px-6 rounded-xl bg-[#00AA5B] hover:bg-[#00924E] text-white text-xs font-bold gap-2 shadow-sm shadow-[#00AA5B]/20 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Coba Lagi</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={handleHardReload}
              className="w-full sm:w-auto h-10 px-5 rounded-xl border-border dark:border-white/10 bg-white dark:bg-[#141414] hover:bg-muted/60 text-foreground text-xs font-bold gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Muat Ulang</span>
            </Button>

            <Button
              asChild
              variant="outline"
              className="w-full sm:w-auto h-10 px-5 rounded-xl border-border dark:border-white/10 bg-white dark:bg-[#141414] hover:bg-muted/60 text-foreground text-xs font-bold gap-2"
            >
              <Link href="/">
                <Home className="w-4 h-4" />
                <span>Beranda</span>
              </Link>
            </Button>
          </div>
        </div>
      </main>

      {/* Compact Footer */}
      <footer className="relative z-10 py-4 text-center text-[11px] text-muted-foreground">
        © {new Date().getFullYear()} MarketPointID · StarVale Technology Solution
      </footer>
    </div>
  );
}
