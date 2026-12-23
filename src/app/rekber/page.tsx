"use client";

import React, { useState } from "react";
import Link from "next/link";
import { LegalHeader } from "@/components/legal-header";
import { MarketFooter } from "@/components/market-footer";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck,
  CreditCard,
  PackageCheck,
  CheckCircle2,
  Wallet,
  AlertTriangle,
  ChevronDown,
  ArrowRight,
  Lock,
  Scale,
  Clock,
  Store,
  ShoppingBag,
  MessageCircle,
  RefreshCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ESCROW_STEPS = [
  {
    step: "01",
    title: "Pembeli Membayar Pesanan",
    description:
      "Saat checkout di MarketPointID, dana pembayaran masuk ke rekening bersama (escrow) platform — bukan langsung ke penjual.",
    icon: CreditCard,
    accent: "bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B]",
  },
  {
    step: "02",
    title: "Penjual Memproses & Mengirim",
    description:
      "Penjual menerima notifikasi pembayaran terverifikasi dan langsung memproses serta mengirimkan produk digital Anda.",
    icon: PackageCheck,
    accent: "bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400",
  },
  {
    step: "03",
    title: "Pembeli Cek & Konfirmasi",
    description:
      "Pembeli memeriksa produk, lisensi, atau layanan yang diterima. Jika sudah sesuai, tekan tombol Konfirmasi Selesai.",
    icon: CheckCircle2,
    accent: "bg-violet-50 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400",
  },
  {
    step: "04",
    title: "Dana Diteruskan ke Penjual",
    description:
      "Setelah pesanan dikonfirmasi selesai (atau melewati batas pengecekan tanpa kendala), dana otomatis cair ke saldo penjual.",
    icon: Wallet,
    accent: "bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
];

const FAQS = [
  {
    q: "Apakah semua toko di MarketPointID dilindungi sistem rekber?",
    a: "Ya. Seluruh transaksi yang dilakukan melalui halaman checkout resmi MarketPointID — baik di toko reguler, Toko Terverifikasi, maupun Official Store — otomatis dilindungi oleh sistem rekber tanpa perlu aktivasi tambahan.",
  },
  {
    q: "Apakah pembeli dikenakan biaya tambahan untuk menggunakan rekber?",
    a: "Tidak ada biaya rekber tambahan bagi pembeli. Anda hanya membayar sesuai harga produk (dan biaya metode pembayaran apabila berlaku pada kanal tertentu) yang ditampilkan transparan sebelum membayar.",
  },
  {
    q: "Bagaimana jika produk tidak dikirim atau tidak sesuai deskripsi?",
    a: "Jangan tekan tombol konfirmasi selesai. Ajukan laporan kendala langsung dari halaman detail pesanan Anda sebelum masa pengecekan berakhir. Dana akan tetap ditahan selama tim MarketPointID melakukan mediasi dan pengecekan bukti.",
  },
  {
    q: "Kapan dana otomatis cair jika pembeli lupa menekan konfirmasi?",
    a: "Untuk menjaga keadilan bagi penjual, apabila produk telah dikirim dengan bukti valid dan tidak ada laporan kendala dari pembeli hingga batas waktu pengecekan berakhir, sistem akan menyelesaikan pesanan dan meneruskan dana ke penjual secara otomatis.",
  },
  {
    q: "Apakah transaksi lewat transfer langsung di luar web ikut terlindungi?",
    a: "Tidak. Sistem rekber hanya dapat melindungi dan memediasi transaksi yang dibayar dan tercatat melalui sistem pembayaran resmi MarketPointID. Selalu hindari ajakan transfer langsung di luar platform.",
  },
];

export default function RekberSystemPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0A0A] flex flex-col font-body text-[#212121] dark:text-slate-100">
      <LegalHeader title="Sistem Rekber" badge="MarketPointID Care" />

      <main className="flex-1 w-full pt-6 sm:pt-10 pb-16">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
          {/* 1. HERO BANNER */}
          <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#00AA5B] via-[#00944F] to-[#047857] text-white p-6 sm:p-10 lg:p-12 shadow-lg shadow-[#00AA5B]/15">
            <div
              className="absolute inset-0 opacity-15 pointer-events-none"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(255,255,255,0.65) 1px, transparent 1px)",
                backgroundSize: "20px 20px",
              }}
            />
            <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/15 blur-3xl pointer-events-none" />
            <div className="absolute -left-12 -bottom-16 w-64 h-64 rounded-full bg-emerald-300/15 blur-3xl pointer-events-none" />

            <div className="relative z-10 max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-[11px] font-bold tracking-wider uppercase text-white">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-100" />
                <span>Sistem Rekber Otomatis MarketPointID</span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold font-headline tracking-tight leading-tight">
                Transaksi Lebih Tenang dengan Perlindungan Rekening Bersama
              </h1>

              <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed max-w-xl">
                Dana pembayaran Anda disimpan aman oleh MarketPointID dan baru diteruskan ke penjual setelah pesanan benar-benar Anda terima dan konfirmasi.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Button
                  asChild
                  className="h-10 px-5 rounded-xl bg-white text-[#00AA5B] hover:bg-emerald-50 font-bold text-xs gap-1.5 shadow-sm"
                >
                  <Link href="/">
                    <span>Mulai Belanja Aman</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-10 px-5 rounded-xl bg-white/10 hover:bg-white/20 text-white border-white/30 hover:text-white font-bold text-xs gap-1.5 backdrop-blur-sm"
                >
                  <Link href="/support">
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Hubungi Bantuan</span>
                  </Link>
                </Button>
              </div>
            </div>

            {/* 3 Quick Trust Pills */}
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 mt-8 pt-6 border-t border-white/15">
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Dana Ditahan Aman</p>
                  <p className="text-[11px] text-emerald-100/85">Terisolasi hingga pesanan selesai</p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Scale className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Adil untuk Kedua Pihak</p>
                  <p className="text-[11px] text-emerald-100/85">Melindungi pembeli & penjual</p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Otomatis 24 Jam</p>
                  <p className="text-[11px] text-emerald-100/85">Aktif di setiap transaksi checkout</p>
                </div>
              </div>
            </div>
          </section>

          {/* 2. CARA KERJA REKBER (4 STEPS) */}
          <section className="space-y-5">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#00AA5B]">
                Alur Transaksi
              </span>
              <h2 className="text-xl sm:text-2xl font-bold font-headline text-slate-900 dark:text-white tracking-tight">
                Bagaimana Cara Kerja Rekber MarketPointID?
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Empat langkah sederhana yang memastikan uang dan produk sama-sama terlindungi.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {ESCROW_STEPS.map((item) => {
                const IconComp = item.icon;
                return (
                  <div
                    key={item.step}
                    className="p-5 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-white/[0.07] flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div
                          className={cn(
                            "w-10 h-10 rounded-xl flex items-center justify-center",
                            item.accent
                          )}
                        >
                          <IconComp className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-extrabold font-mono text-slate-300 dark:text-white/20">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. MANFAAT UNTUK PEMBELI & PENJUAL */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Pembeli */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-white/[0.07] space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-headline text-slate-900 dark:text-white">
                    Perlindungan untuk Pembeli
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Belanja produk digital tanpa khawatir penipuan
                  </p>
                </div>
              </div>

              <ul className="space-y-2.5 pt-1">
                {[
                  "Dana tidak langsung masuk ke penjual sebelum pesanan Anda terima.",
                  "Berhak mengajukan komplain & refund bila produk gagal aktivasi atau tidak sesuai.",
                  "Bukti invoice, riwayat chat, dan log pengiriman tercatat rapi sebagai bukti mediasi.",
                  "Berlaku otomatis di semua toko tanpa biaya rekber tambahan.",
                ].map((point, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Penjual */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-white/[0.07] space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-headline text-slate-900 dark:text-white">
                    Keamanan untuk Penjual
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Kepastian pembayaran sebelum produk dikirim
                  </p>
                </div>
              </div>

              <ul className="space-y-2.5 pt-1">
                {[
                  "Pembayaran pembeli diverifikasi otomatis oleh sistem — bebas bukti transfer palsu.",
                  "Meningkatkan kepercayaan calon pembeli baru terhadap toko Anda.",
                  "Dana cair otomatis ke saldo toko setelah pesanan dikonfirmasi atau selesai masa cek.",
                  "Mediasi objektif berbasis bukti pengiriman jika terjadi perselisihan pesanan.",
                ].map((point, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
                  >
                    <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* 4. ATURAN PENCAIRAN & REFUND */}
          <section className="rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-white/[0.07] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-white/[0.06] flex items-center gap-2.5">
              <RefreshCcw className="w-4 h-4 text-[#00AA5B]" />
              <h2 className="text-sm sm:text-base font-bold font-headline text-slate-900 dark:text-white">
                Ketentuan Pengembalian Dana (Refund) & Pencairan
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-white/[0.06]">
              <div className="p-6 space-y-2.5">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10.5px] font-bold">
                  Dana Dikembalikan ke Pembeli
                </span>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-disc pl-4">
                  <li>Penjual membatalkan pesanan karena stok habis atau kendala teknis.</li>
                  <li>Pesanan tidak diproses atau tidak dikirim melewati batas waktu yang ditentukan.</li>
                  <li>Laporan kendala pembeli disetujui tim mediasi berdasarkan bukti valid.</li>
                </ul>
              </div>

              <div className="p-6 space-y-2.5">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] text-[10.5px] font-bold">
                  Dana Diteruskan ke Penjual
                </span>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-disc pl-4">
                  <li>Pembeli menekan tombol <strong>Konfirmasi Pesanan Diterima</strong>.</li>
                  <li>Batas waktu pengecekan pesanan berakhir tanpa adanya laporan kendala.</li>
                  <li>Hasil mediasi menyatakan produk sudah dikirim sesuai deskripsi dan berfungsi normal.</li>
                </ul>
              </div>
            </div>
          </section>

          {/* 5. PENTING / WARNING BANNER */}
          <section className="p-5 rounded-2xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-amber-900 dark:text-amber-300">
                Waspada Transaksi di Luar MarketPointID
              </h3>
              <p className="text-xs text-amber-800/90 dark:text-amber-200/80 leading-relaxed">
                Jangan pernah mengirimkan uang langsung ke rekening pribadi penjual atau menyelesaikan pembayaran melalui WhatsApp/Telegram di luar platform. Perlindungan rekber MarketPointID <strong>hanya berlaku</strong> untuk pesanan yang dibayar melalui halaman checkout resmi MarketPointID.
              </p>
            </div>
          </section>

          {/* 6. FAQ */}
          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-bold font-headline text-slate-900 dark:text-white tracking-tight">
                Pertanyaan yang Sering Diajukan
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Jawaban cepat seputar keamanan dana dan proses rekber di MarketPointID.
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-white/[0.07] divide-y divide-slate-100 dark:divide-white/[0.06] overflow-hidden">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
                    >
                      <span className="text-xs sm:text-[13.5px] font-bold text-slate-900 dark:text-white">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={cn(
                          "w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200",
                          isOpen && "rotate-180 text-[#00AA5B]"
                        )}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      <MarketFooter />
    </div>
  );
}
