"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Home,
  ArrowLeft,
  Zap,
  ShieldCheck,
  Flame,
  HelpCircle,
} from "lucide-react";

export default function NotFound() {
  const router = useRouter();

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] dark:bg-[#0A0A0A] flex flex-col justify-between font-body text-slate-900 dark:text-slate-100 relative overflow-hidden">
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] sm:w-[520px] h-[320px] sm:h-[520px] bg-[#00AA5B]/10 dark:bg-[#00AA5B]/15 rounded-full blur-3xl"
      />

      {/* Top Navigation Bar */}
      <header className="relative z-10 w-full border-b border-slate-200/70 dark:border-white/[0.07] bg-white/80 dark:bg-[#111111]/80 backdrop-blur-md">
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
            <span className="font-headline font-bold text-base tracking-tight text-slate-900 dark:text-white">
              MarketPoint<span className="text-[#00AA5B]">ID</span>
            </span>
          </Link>

          <Link
            href="/support"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#00AA5B] transition-colors"
          >
            <HelpCircle className="w-4 h-4" />
            <span>Bantuan</span>
          </Link>
        </div>
      </header>

      {/* Main Centered Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-lg text-center flex flex-col items-center animate-in fade-in zoom-in-95 duration-300">
          {/* Compact Mascot Illustration */}
          <div className="relative w-44 h-44 sm:w-56 sm:h-56 mb-4 drop-shadow-md">
            <Image
              src="/assets/img/404.png"
              alt="404 Halaman Tidak Ditemukan"
              fill
              priority
              className="object-contain"
              sizes="(max-width: 640px) 176px, 224px"
            />
          </div>

          {/* Status Pill */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-[#00AA5B]/15 border border-emerald-200/80 dark:border-[#00AA5B]/30 text-[#00AA5B] text-[11px] font-bold tracking-wider uppercase mb-3">
            <span>Error 404</span>
            <span className="opacity-40">•</span>
            <span>Tidak Ditemukan</span>
          </div>

          {/* Headline & Copy */}
          <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold font-headline tracking-tight text-slate-900 dark:text-white">
            Halaman Tidak Ditemukan
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-md leading-relaxed">
            Tautan yang Anda tuju tidak tersedia, sudah dipindahkan, atau alamat toko/halaman salah ketik.
          </p>

          {/* Primary Actions */}
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full max-w-xs sm:max-w-sm">
            <Button
              asChild
              className="w-full sm:w-auto h-10 px-6 rounded-xl bg-[#00AA5B] hover:bg-[#00924E] text-white text-xs font-bold gap-2 shadow-sm shadow-[#00AA5B]/20"
            >
              <Link href="/">
                <Home className="w-4 h-4" />
                <span>Ke Beranda</span>
              </Link>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
              className="w-full sm:w-auto h-10 px-5 rounded-xl border-slate-200/90 dark:border-white/[0.1] bg-white dark:bg-[#141414] hover:bg-slate-50 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-bold gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Halaman Sebelumnya</span>
            </Button>
          </div>

          {/* Quick Shortcuts */}
          <div className="mt-8 pt-6 border-t border-slate-200/70 dark:border-white/[0.07] w-full">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3">
              Jelajahi Menu Populer
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/topup"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-white/[0.08] hover:border-[#00AA5B]/50 hover:text-[#00AA5B] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>Top Up & Tagihan</span>
              </Link>
              <Link
                href="/deals"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-white/[0.08] hover:border-[#00AA5B]/50 hover:text-[#00AA5B] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                <Flame className="w-3.5 h-3.5 text-rose-500" />
                <span>Deals & Flash Sale</span>
              </Link>
              <Link
                href="/official"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-white/[0.08] hover:border-[#00AA5B]/50 hover:text-[#00AA5B] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#00AA5B]" />
                <span>Official Store</span>
              </Link>
            </div>
          </div>
        </div>
      </main>

      {/* Compact Footer */}
      <footer className="relative z-10 py-4 text-center text-[11px] text-slate-400 dark:text-slate-500">
        © {new Date().getFullYear()} MarketPointID • StarVale Technology Solution
      </footer>
    </div>
  );
}
