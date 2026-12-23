"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { LegalHeader } from "@/components/legal-header";
import { MarketFooter } from "@/components/market-footer";
import { MarketBottomNav } from "@/components/market-bottom-nav";
import { useIsMobile } from "@/hooks/use-mobile";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Scale,
  FileText,
  HelpCircle,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Search,
  X,
  CreditCard,
  Lock,
  Headphones,
  Store,
  Layers,
  ArrowRight,
  Clock,
  ShieldAlert,
  Award,
  Ban,
  BadgeCheck,
  Landmark,
  Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";

type TabType = "terms" | "tos" | "settlement" | "risk" | "faq";

const SETTLEMENT_TIERS_TABLE = [
  {
    tier: "Restricted",
    name: "Pengawasan Risiko",
    days: "H+15",
    criteria: "Rasio komplain ≥ 5%, indikasi anomali/pelanggaran, atau sedang dalam evaluasi tim risiko",
    subscriptionNote: "Seluruh akselerasi subscription dibekukan sementara sampai status risiko pulih.",
    withdrawLimit: "Maks. Rp 250.000 / hari",
    badgeClass: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25",
  },
  {
    tier: "Reguler",
    name: "Seller Baru (Probation)",
    days: "H+7",
    criteria: "< 10 transaksi unik selesai atau usia toko < 14 hari",
    subscriptionNote: "Wajib melewati masa probation. Subscription tidak dapat mem-bypass tier ini.",
    withdrawLimit: "Maks. Rp 500.000 / hari",
    badgeClass: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20",
  },
  {
    tier: "Standard",
    name: "Seller Aktif",
    days: "H+5 (Free) / H+4 (Sub)",
    criteria: "≥ 10 transaksi unik selesai, usia ≥ 14 hari, rating ≥ 4.5, komplain < 5%",
    subscriptionNote: "Pelanggan Verified / Official yang lolos Reguler mendapat akselerasi -1 hari (H+4).",
    withdrawLimit: "Maks. Rp 2.000.000 / hari",
    badgeClass: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20",
  },
  {
    tier: "Express",
    name: "Seller Terpercaya",
    days: "H+3",
    criteria: "≥ 50 transaksi unik selesai (≥ 30 utk Sub), usia ≥ 30 hari, rating ≥ 4.8, komplain < 2%",
    subscriptionNote: "Syarat jumlah transaksi lebih ringan (30 transaksi) bagi pelanggan Verified / Official.",
    withdrawLimit: "Maks. Rp 10.000.000 / hari",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  },
  {
    tier: "Priority",
    name: "Official Partner",
    days: "H+2 (Batas Xendit)",
    criteria: "≥ 100 transaksi unik selesai, usia ≥ 60 hari, rating ≥ 4.9, komplain < 1% + kurasi admin",
    subscriptionNote: "Khusus pelanggan Official Store (Prime) yang lolos kurasi manual tim risiko.",
    withdrawLimit: "Maks. Rp 25.000.000 / hari",
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
  },
];

// 1. TERMS & CONDITIONS (UMUM & PEMBELI)
const TERMS_SECTIONS = [
  {
    id: "tc-1",
    title: "1. Penerimaan & Ketentuan Penggunaan",
    icon: CheckCircle2,
    content: [
      "Dengan mendaftar, mengakses, atau menggunakan seluruh layanan di MarketPointID (termasuk situs web, API, dan fitur terkait), Anda menyatakan telah berusia minimal 18 tahun atau memiliki persetujuan wali hukum yang sah, serta setuju untuk terikat oleh seluruh Syarat & Ketentuan ini beserta kebijakan turunannya (Terms of Service, Settlement Policy, dan Risk Management Policy).",
      "Apabila Anda tidak menyetujui salah satu klausul dalam dokumen ini, Anda diwajibkan untuk segera menghentikan penggunaan platform MarketPointID.",
    ],
  },
  {
    id: "tc-2",
    title: "2. Akun Pengguna & Keamanan Kredensial",
    icon: Lock,
    content: [
      "Pengguna wajib memberikan informasi kontak (email & nomor aktif) yang valid dan dapat dipertanggungjawabkan saat melakukan registrasi akun.",
      "Anda bertanggung jawab penuh atas kerahasiaan kata sandi, kode OTP, dan seluruh aktivitas yang terjadi di bawah akun Anda. MarketPointID tidak bertanggung jawab atas kerugian finansial akibat kelalaian pengguna atau penyerahan akses kepada pihak ketiga.",
      "Setiap indikasi akses tidak sah atau penyusupan akun wajib segera dilaporkan kepada tim MarketPointID Care.",
    ],
  },
  {
    id: "tc-3",
    title: "3. Transaksi Produk Digital & Hak Lisensi",
    icon: Layers,
    content: [
      "Produk digital yang diperjualbelikan (lisensi software, serial key, source code aplikasi, aset desain, voucher, top up, dan akun layanan digital) bersifat non-fisik dan diserahterimakan melalui sistem pengiriman otomatis maupun manual di dalam platform.",
      "Pembelian produk digital memberikan hak penggunaan (Right to Use) sesuai ketentuan lisensi pada deskripsi etalase penjual. Pembeli dilarang mendistribusikan ulang, membajak, atau menyalahgunakan produk melanggar hak cipta.",
      "MarketPointID bertindak sebagai penyedia platform perantara transaksi (marketplace) dan sistem rekening bersama yang memfasilitasi transaksi aman antara pembeli dan penjual.",
    ],
  },
  {
    id: "tc-4",
    title: "4. Sistem Rekber (Escrow), Pembayaran & Batas Tanggung Jawab",
    icon: CreditCard,
    content: [
      "Seluruh pembayaran resmi diproses melalui gerbang pembayaran terverifikasi (Xendit: QRIS, Virtual Account bank, E-Wallet) serta Saldo MarketPoint Pay. Dana pembeli diamankan terlebih dahulu oleh Sistem Rekber MarketPointID.",
      "Jaminan perlindungan dana pembeli berlaku penuh SELAMA dana masih berada di dalam Sistem Rekber / masa settlement transaksi. Setelah masa settlement berakhir tanpa laporan sengketa dan dana diteruskan ke penjual, transaksi dianggap selesai dan tanggung jawab purnajual beralih kepada penjual.",
      "Transaksi di luar sistem checkout resmi MarketPointID (seperti transfer langsung ke rekening pribadi penjual via chat/WhatsApp) berada DI LUAR perlindungan Sistem Rekber dan sepenuhnya menjadi risiko pengguna.",
    ],
  },
  {
    id: "tc-5",
    title: "5. Garansi, Standar Bukti Sengketa (Dispute Evidence) & Refund",
    icon: ShieldCheck,
    content: [
      "Mengingat sifat produk digital yang tidak dapat dikembalikan secara fisik, transaksi yang sudah berfungsi normal bersifat final. Pengembalian dana (refund) atau penggantian produk hanya berlaku apabila:",
      "a. Produk/lisensi terbukti cacat, sudah digunakan, kadaluarsa saat diterima, atau tidak dapat diaktivasi dan penjual gagal mengganti dalam 1×24 jam.",
      "b. Terjadi kegagalan pengiriman setelah pembayaran terverifikasi sukses.",
      "c. Produk yang dikirimkan berbeda secara substansial dari deskripsi etalase penjual.",
      "Standar Bukti Wajib Pembeli: Klaim sengketa wajib diajukan sebelum masa settlement berakhir disertai bukti objektif (rekaman layar / screenshot tanpa jeda saat pertama kali login atau aktivasi dalam 1×24 jam setelah pengiriman). Tanpa bukti valid, tim Rekber berhak menolak klaim.",
    ],
  },
  {
    id: "tc-6",
    title: "6. Transparansi Sifat Verifikasi Toko (Non-KYC)",
    icon: BadgeCheck,
    content: [
      "MarketPointID merupakan platform digital yang tidak mewajibkan pengumpulan data kependudukan (KTP/KYC) untuk pembukaan toko.",
      "Badge 'Toko Terverifikasi' maupun 'Official Store' didasarkan pada kurasi reputasi digital, keanggotaan paket layanan, konsistensi performa, serta standar operasional di dalam platform — bukan merupakan verifikasi identitas kependudukan fisik.",
      "Lapisan perlindungan utama bagi pembeli di seluruh toko MarketPointID adalah Sistem Rekber (Escrow), Settlement Policy, dan Risk Management Policy.",
    ],
  },
  {
    id: "tc-7",
    title: "7. Larangan Penggunaan & Produk Ilegal",
    icon: AlertCircle,
    content: [
      "Pengguna dilarang keras memperjualbelikan atau menggunakan platform untuk:",
      "a. Perangkat lunak berbahaya (malware, ransomware, trojan, keylogger, backdoor, dsb).",
      "b. Akun, voucher, atau lisensi hasil peretasan, pencurian data, phishing, cracking, maupun carding.",
      "c. Konten yang melanggar hak cipta berat, pornografi, perjudian, ujaran kebencian, atau hukum Republik Indonesia.",
      "Pelanggaran mengakibatkan pemblokiran akun permanen, pembekuan saldo untuk pengembalian kepada pihak yang dirugikan, dan pelaporan kepada otoritas berwenang bila diperlukan.",
    ],
  },
  {
    id: "tc-8",
    title: "8. Batasan Tanggung Jawab & Hukum yang Berlaku",
    icon: Scale,
    content: [
      "MarketPointID tidak bertanggung jawab atas kerugian tidak langsung, kehilangan keuntungan bisnis, atau gangguan operasional yang timbul dari penggunaan produk digital pihak ketiga di luar lingkup platform.",
      "Syarat dan Ketentuan ini tunduk pada hukum Republik Indonesia. Setiap perselisihan akan diupayakan selesai secara musyawarah melalui mediasi MarketPointID Care sebelum menempuh jalur hukum yang berlaku.",
    ],
  },
];

// 2. TERMS OF SERVICE (KHUSUS MITRA MERCHANT / PENJUAL)
const TOS_SECTIONS = [
  {
    id: "tos-1",
    title: "1. Ketentuan Pendaftaran Mitra Merchant (Non-KYC)",
    icon: Store,
    content: [
      "Setiap pengguna dapat mengaktifkan Toko Saya tanpa persyaratan unggah KTP (Non-KYC), namun wajib menggunakan alamat email terverifikasi, kontak aktif, serta rekening bank atau e-wallet penarikan yang sah.",
      "Merchant bertanggung jawab penuh secara hukum dan finansial atas keaslian, keabsahan, fungsionalitas, serta pemenuhan garansi dari setiap produk digital yang dijual di etalase tokonya.",
    ],
  },
  {
    id: "tos-2",
    title: "2. Standar Produk, Deskripsi Etalase & SLA Layanan",
    icon: FileText,
    content: [
      "Merchant wajib mencantumkan deskripsi yang jujur, lengkap, dan transparan mengenai durasi layanan, jenis akun (private/shared), syarat perangkat, serta masa garansi produk.",
      "File source code, script, atau aset digital yang diunggah wajib bebas dari kode berbahaya (virus/backdoor) dan dilengkapi panduan penggunaan yang jelas.",
      "Merchant wajib merespons chat atau komplain pembeli maksimal dalam 1×24 jam. Pengabaian terhadap komplain aktif dapat menyebabkan keputusan refund sepihak bagi pembeli dan penurunan tier toko.",
    ],
  },
  {
    id: "tos-3",
    title: "3. Paket Langganan (Verified / Official Store) & Batasannya",
    icon: Award,
    content: [
      "Pembelian paket langganan berbayar (Plus, Pro, Prime / Verified / Official Store) memberikan manfaat fitur etalase, penurunan komisi platform, serta akselerasi syarat tier settlement setelah toko lolos masa probation.",
      "TEGAS: Paket langganan TIDAK memberikan hak bypass masa probation (tier Reguler H+7) dan TIDAK mengecualikan toko dari audit risiko maupun pembatasan status Restricted (H+15).",
      "Biaya langganan yang telah dibayarkan bersifat final dan tidak dapat dikembalikan (non-refundable) apabila toko dibekukan atau dihentikan akibat pelanggaran, penipuan, atau manipulasi sistem.",
    ],
  },
  {
    id: "tos-4",
    title: "4. Kebijakan Komisi Platform & Perhitungan Bersih",
    icon: CreditCard,
    content: [
      "MarketPointID mengenakan biaya layanan platform sesuai paket/tier toko yang berlaku, dihitung dari subtotal penjualan bersih setelah diskon voucher toko.",
      "Untuk produk yang mengikuti Flash Sale, komisi platform dihitung dari harga jual Flash Sale (potongan Flash Sale tidak dikurangi dua kali).",
    ],
  },
  {
    id: "tos-5",
    title: "5. Larangan Bypass Rekber & Pengalihan Transaksi",
    icon: Ban,
    content: [
      "Merchant dilarang mengarahkan, membujuk, atau memaksa pembeli untuk melakukan pembayaran langsung di luar sistem checkout resmi MarketPointID (seperti transfer pribadi melalui chat atau WhatsApp).",
      "Pelanggaran terhadap ketentuan ini dapat dikenakan sanksi penurunan tier ke Restricted (H+15) hingga penangguhan toko permanen.",
    ],
  },
];

// 3. SETTLEMENT POLICY (KEBIJAKAN PENCAIRAN & TIER SETTLEMENT)
const SETTLEMENT_SECTIONS = [
  {
    id: "sp-1",
    title: "1. Prinsip Dasar Settlement & Siklus Kliring Xendit",
    icon: Landmark,
    content: [
      "Seluruh dana hasil penjualan tidak langsung tersedia di saldo aktif, melainkan masuk ke Saldo Tertahan terlebih dahulu untuk melindungi pembeli selama masa pengamanan garansi sekaligus mengikuti siklus kliring gerbang pembayaran resmi (Xendit & perbankan).",
      "Batas minimal masa settlement di MarketPointID adalah H+2 hari kerja (tier Priority). MarketPointID tidak menyediakan pencairan instan H+0 atau H+1.",
      "Estimasi tanggal pencairan dapat menyesuaikan apabila bertepatan dengan hari libur nasional, akhir pekan, atau pemeliharaan sistem perbankan/Xendit.",
    ],
  },
  {
    id: "sp-2",
    title: "2. Kriteria Evaluasi Kenaikan Tier Settlement",
    icon: Clock,
    content: [
      "Evaluasi tier settlement dilakukan secara otomatis berdasarkan rekam jejak riil toko: jumlah pembeli unik berbeda (unique buyers), usia toko, rata-rata rating ulasan, dan rasio komplain/sengketa.",
      "Hanya transaksi berstatus selesai (PAID/COMPLETED/SETTLED) dari pembeli unik berbeda dengan nominal wajar (minimal Rp 10.000 per transaksi) yang dihitung dalam persyaratan kenaikan tier.",
      "Khusus tier Priority (H+2), selain memenuhi seluruh metrik reputasi (≥ 100 pembeli unik, usia ≥ 60 hari, rating ≥ 4.9, komplain < 1%), toko wajib berlangganan Official Store (Prime) dan lolos kurasi manual tim risiko.",
    ],
  },
  {
    id: "sp-3",
    title: "3. Peran Subscription dalam Akselerasi Settlement",
    icon: Award,
    content: [
      "Toko baru tetap wajib melewati masa probation di tier Reguler (H+7) tanpa pengecualian, meskipun langsung membeli paket Verified atau Official Store.",
      "Setelah lolos ke tier Standard, pelanggan Verified/Official otomatis memperoleh akselerasi -1 hari (menjadi H+4, dibanding H+5 untuk akun Free) serta syarat transaksi lebih ringan untuk mencapai tier Express (30 pembeli unik dibanding 50).",
    ],
  },
  {
    id: "sp-4",
    title: "4. Batas Penarikan Dana (Payout) & Jadwal Pencairan",
    icon: CreditCard,
    content: [
      "Dana yang telah melewati masa settlement otomatis berpindah ke Saldo Aktif dan dapat ditarik ke rekening bank atau e-wallet terdaftar sesuai batas penarikan harian pada masing-masing tier.",
      "Apabila saldo aktif melebihi batas penarikan harian tier saat ini, sisa saldo tetap aman di dompet toko dan dapat ditarik kembali pada hari berikutnya.",
    ],
  },
];

// 4. RISK MANAGEMENT POLICY (KEBIJAKAN MANAJEMEN RISIKO & ANTI-PENIPUAN)
const RISK_SECTIONS = [
  {
    id: "rm-1",
    title: "1. Status Restricted (H+15) & Auto-Downgrade",
    icon: ShieldAlert,
    content: [
      "Toko yang memiliki rasio komplain/sengketa ≥ 5%, tingkat pengembalian dana tinggi, laporan akun revoke berulang, atau indikasi pelanggaran kebijakan akan otomatis diturunkan ke tier Restricted dengan masa tahan dana H+15 dan batas penarikan harian maksimal Rp 250.000/hari.",
      "Selama berada pada status Restricted, seluruh manfaat akselerasi settlement dari paket langganan dibekukan sementara hingga performa toko kembali memenuhi ambang aman dan disetujui tim risiko.",
    ],
  },
  {
    id: "rm-2",
    title: "2. Auto-Freeze Komplain & Anomaly Hold",
    icon: Activity,
    content: [
      "Auto-Freeze: Begitu pembeli mengajukan komplain atau sengketa sebelum waktu settlement berakhir, hitungan mundur pencairan dana transaksi tersebut otomatis dibekukan sampai proses mediasi selesai.",
      "Anomaly Hold: Apabila terdeteksi lonjakan omzet yang tidak wajar pada toko baru (tier Reguler) atau pola transaksi berisiko tinggi, MarketPointID berhak melakukan penahanan dana sementara (review manual) hingga 14–30 hari kalender untuk audit keamanan.",
    ],
  },
  {
    id: "rm-3",
    title: "3. Pencegahan Manipulasi Reputasi (Anti-Fake Order / Wash Trading)",
    icon: Ban,
    content: [
      "MarketPointID melarang keras transaksi fiktif menggunakan akun kloningan atau kerja sama pihak tertentu untuk mempercepat kenaikan tier settlement, menaikkan jumlah terjual, atau memanipulasi rating.",
      "Sistem memvalidasi keunikan pembeli (unique buyers) dan nominal transaksi. Toko yang terbukti melakukan fake order dikenakan sanksi penurunan langsung ke Restricted (H+15), penahanan dana hingga 30 hari, atau pemblokiran permanen.",
    ],
  },
  {
    id: "rm-4",
    title: "4. Cooldown Perubahan Rekening & Rolling Reserve",
    icon: Lock,
    content: [
      "Cooldown Rekening: Setiap perubahan nomor rekening bank atau e-wallet penarikan dikenakan masa jeda keamanan (cooldown 24–48 jam) dan verifikasi OTP email untuk mencegah pengurasan saldo apabila akun penjual diretas.",
      "Rolling Reserve: Bagi toko yang pernah mengalami insiden revoke massal namun masih diberi kesempatan beroperasi, platform berhak menerapkan dana cadangan garansi sebesar 15%–20% dari saldo selama 14 hari.",
    ],
  },
  {
    id: "rm-5",
    title: "5. Hak Pemotongan Saldo (Clawback) & Blacklist Rekening Permanen",
    icon: AlertCircle,
    content: [
      "Clawback Saldo: Jika setelah dana cair terbukti terjadi penipuan, pengiriman produk curian/ilegal, atau revoke massal yang merugikan pembeli, MarketPointID berhak memotong saldo aktif maupun saldo tertahan penjual yang masih tersisa untuk pengembalian dana kepada pembeli.",
      "Blacklist Rekening (Payout Fingerprint): Meskipun pembukaan toko bersifat Non-KYC, setiap nomor rekening bank atau e-wallet yang terkait dengan toko penipu akan dimasukkan ke dalam daftar hitam (blacklist) permanen agar tidak dapat digunakan kembali pada toko baru.",
    ],
  },
];

// 5. FAQ
const FAQ_ITEMS = [
  {
    id: "faq-1",
    question: "Bagaimana cara membeli lisensi atau produk digital di MarketPointID?",
    answer:
      "Pilih produk digital yang Anda inginkan di katalog, klik tombol 'Beli Sekarang' atau '+ Keranjang', lalu pilih metode pembayaran (QRIS, Virtual Account, E-Wallet, atau Saldo MarketPoint Pay). Setelah pembayaran terverifikasi otomatis, akses produk atau kode lisensi langsung tampil di halaman detail pesanan Anda.",
  },
  {
    id: "faq-2",
    question: "Apakah semua transaksi di MarketPointID dilindungi Sistem Rekber?",
    answer:
      "Ya, 100%. Seluruh transaksi melalui checkout resmi MarketPointID otomatis dilindungi Sistem Rekening Bersama (Rekber). Dana ditahan selama masa settlement sesuai tier toko dan tidak langsung diteruskan ke penjual sebelum melewati masa pengamanan garansi.",
  },
  {
    id: "faq-3",
    question: "Apa perbedaan tier Restricted, Reguler, Standard, Express, dan Priority?",
    answer:
      "Restricted (H+15) untuk toko dalam pengawasan risiko/komplain tinggi; Reguler (H+7) untuk Seller Baru masa probation; Standard (H+5 Free / H+4 Sub) untuk Seller Aktif; Express (H+3) untuk Seller Terpercaya; dan Priority (H+2, batas minimal kliring Xendit) untuk Official Partner yang lolos kurasi admin.",
  },
  {
    id: "faq-4",
    question: "Jika saya berlangganan Verified atau Official Store, apakah saldo langsung cair cepat?",
    answer:
      "Tidak secara otomatis jika toko masih baru. Toko baru tetap wajib melewati tier Reguler (H+7) minimal 10 pembeli unik dan usia toko 14 hari. Setelah lolos, status langganan Verified/Official mempercepat settlement (H+4 di Standard, syarat lebih ringan untuk H+3 di Express, serta akses H+2 di Priority).",
  },
  {
    id: "faq-5",
    question: "Bukti apa yang dibutuhkan jika saya ingin mengajukan komplain produk digital?",
    answer:
      "Ajukan komplain melalui halaman transaksi atau MarketPointID Care sebelum masa settlement berakhir dengan melampirkan bukti jelas (rekaman layar atau screenshot tanpa jeda saat pertama kali login/aktivasi dalam 1×24 jam). Dana akan otomatis dibekukan (freeze) selama proses mediasi.",
  },
  {
    id: "faq-6",
    question: "Bagaimana jika penjual mengajak transfer langsung lewat WhatsApp atau di luar web?",
    answer:
      "Jangan lakukan transfer di luar platform. Transaksi di luar checkout resmi MarketPointID tidak tercatat di Sistem Rekber sehingga tidak dapat kami lindungi atau kembalikan dananya. Segera laporkan toko tersebut ke tim Support kami.",
  },
  {
    id: "faq-7",
    question: "Apakah membuka toko di MarketPointID memerlukan foto KTP?",
    answer:
      "Tidak. MarketPointID tidak mewajibkan unggah KTP untuk membuka toko. Sebagai gantinya, keamanan ekosistem dijaga melalui Sistem Rekber, Settlement Policy berbasis reputasi, Risk Management Policy (Auto-Freeze, Anomaly Hold, Restricted H+15), serta blacklist rekening penarikan bagi pelanggar.",
  },
  {
    id: "faq-8",
    question: "Bagaimana cara kerja potongan komisi platform untuk penjual?",
    answer:
      "Komisi platform dihitung dari subtotal penjualan bersih setelah diskon voucher sesuai paket toko Anda. Jika Anda mengadakan Flash Sale, komisi hanya dihitung dari harga jual Flash Sale (tidak memotong diskon Flash Sale dua kali).",
  },
];

export default function TermsPage() {
  const isMobile = useIsMobile();
  const [activeTab, setActiveTab] = useState<TabType>("terms");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam === "terms" || tabParam === "tos" || tabParam === "settlement" || tabParam === "risk" || tabParam === "faq") {
      setActiveTab(tabParam);
    }
  }, []);

  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const filterText = searchQuery.toLowerCase().trim();

  const filterSections = <T extends { title: string; content: string[] }>(sections: T[]) =>
    sections.filter((sec) => {
      if (!filterText) return true;
      return (
        sec.title.toLowerCase().includes(filterText) ||
        sec.content.some((c) => c.toLowerCase().includes(filterText))
      );
    });

  const filteredTerms = filterSections(TERMS_SECTIONS);
  const filteredTos = filterSections(TOS_SECTIONS);
  const filteredSettlement = filterSections(SETTLEMENT_SECTIONS);
  const filteredRisk = filterSections(RISK_SECTIONS);

  const filteredFaq = FAQ_ITEMS.filter((item) => {
    if (!filterText) return true;
    return (
      item.question.toLowerCase().includes(filterText) ||
      item.answer.toLowerCase().includes(filterText)
    );
  });

  const renderSectionCards = (
    sections: typeof TERMS_SECTIONS,
    accentClass: string,
    hoverBorderClass: string
  ) => {
    if (sections.length === 0) {
      return (
        <div className="text-center py-12 bg-white dark:bg-[#111315] rounded-2xl border border-border dark:border-white/10 p-6 space-y-2">
          <Search className="w-8 h-8 text-muted-foreground/40 mx-auto" />
          <p className="text-sm font-bold text-foreground">Tidak Ada Hasil Ditemukan</p>
          <p className="text-xs text-muted-foreground">
            Tidak ada klausul yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {sections.map((sec) => {
          const IconComp = sec.icon;
          return (
            <Card
              key={sec.id}
              className={cn(
                "border border-border/70 dark:border-white/10 shadow-xs bg-white dark:bg-[#111315] rounded-2xl overflow-hidden transition-all",
                hoverBorderClass
              )}
            >
              <CardContent className="p-4 sm:p-6 space-y-3">
                <div className="flex items-center gap-3">
                  <div className={cn("w-8 h-8 rounded-xl flex items-center justify-center shrink-0", accentClass)}>
                    <IconComp className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-foreground">
                    {sec.title}
                  </h3>
                </div>
                <div className="pl-0 sm:pl-11 space-y-2 text-xs sm:text-[13px] text-muted-foreground leading-relaxed">
                  {sec.content.map((p, pIdx) => (
                    <p key={pIdx}>{p}</p>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0A0A] flex flex-col font-body text-[#212121] dark:text-slate-100">
      {/* HEADER DESKTOP KHUSUS LEGAL & POLICY */}
      {!isMobile && <LegalHeader title="Syarat & Ketentuan" badge="Legal & Policy" />}

      {/* MOBILE APP BAR */}
      {isMobile && (
        <header className="sticky top-0 z-30 bg-white dark:bg-[#111315] border-b border-border/60 dark:border-white/10 px-4 h-14 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <Link href="/" className="p-1 -ml-1 rounded-full hover:bg-muted text-foreground transition-colors">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </Link>
            <h1 className="text-sm font-bold leading-tight">Pusat Kebijakan & Ketentuan</h1>
          </div>
          <Badge className="bg-[#00AA5B]/10 text-[#00AA5B] border-none text-[10px] font-bold">
            Legal
          </Badge>
        </header>
      )}

      {/* MAIN CONTAINER */}
      <main className="flex-1 w-full pt-0 pb-20 md:pb-16">
        {/* HERO BANNER SECTION */}
        <section className="bg-gradient-to-b from-white via-white to-[#F8FAFC] dark:from-[#111315] dark:via-[#111315] dark:to-[#0A0A0A] border-b border-border/60 dark:border-white/10 py-10 md:py-14 px-4 sm:px-6 lg:px-8">
          <div className="max-w-screen-lg mx-auto text-center space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#00AA5B]/10 border border-[#00AA5B]/20 text-[#00AA5B] text-xs font-bold">
              <Scale className="w-3.5 h-3.5" />
              <span>Pusat Kebijakan & Legalitas MarketPointID</span>
            </div>

            <h1 className="font-headline text-2xl sm:text-4xl font-black tracking-tight text-foreground max-w-2xl mx-auto leading-tight">
              Syarat, Ketentuan & Kebijakan
            </h1>

            <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Dokumen resmi yang terpisah dan transparan mengenai Terms & Conditions, Terms of Service Merchant, Settlement Policy, serta Risk Management Policy MarketPointID.
            </p>

            {/* Quick Search Bar */}
            <div className="max-w-md mx-auto pt-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="terms-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari pasal, settlement, risk, rekber, atau FAQ..."
                  className="h-10 pl-10 pr-9 text-xs sm:text-sm rounded-xl border-border/80 dark:border-white/15 bg-white dark:bg-[#16191D] shadow-xs focus-visible:ring-1 focus-visible:ring-[#00AA5B]"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    aria-label="Hapus kata kunci pencarian"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider pt-1">
              Terakhir Diperbarui: 23 Desember 2026 • Berlaku Efektif
            </p>
          </div>
        </section>

        {/* TAB CONTROLS & CONTENT CONTAINER */}
        <section className="max-w-screen-lg mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
          {/* TAB BUTTONS (5 DOKUMEN TERPISAH) */}
          <div className="flex items-center justify-center">
            <div className="inline-flex p-1 bg-muted/60 dark:bg-white/[0.04] rounded-2xl border border-border/60 dark:border-white/10 max-w-full overflow-x-auto no-scrollbar gap-1">
              <button
                type="button"
                onClick={() => handleTabChange("terms")}
                className={cn(
                  "flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer",
                  activeTab === "terms"
                    ? "bg-white dark:bg-[#1A1D21] shadow-xs text-[#00AA5B]"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Terms & Conditions</span>
              </button>

              <button
                type="button"
                onClick={() => handleTabChange("tos")}
                className={cn(
                  "flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer",
                  activeTab === "tos"
                    ? "bg-white dark:bg-[#1A1D21] shadow-xs text-blue-600 dark:text-blue-400"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Store className="w-3.5 h-3.5" />
                <span>Terms of Service</span>
              </button>

              <button
                type="button"
                onClick={() => handleTabChange("settlement")}
                className={cn(
                  "flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer",
                  activeTab === "settlement"
                    ? "bg-white dark:bg-[#1A1D21] shadow-xs text-amber-600 dark:text-amber-400"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Settlement Policy</span>
              </button>

              <button
                type="button"
                onClick={() => handleTabChange("risk")}
                className={cn(
                  "flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer",
                  activeTab === "risk"
                    ? "bg-white dark:bg-[#1A1D21] shadow-xs text-rose-600 dark:text-rose-400"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Risk Management Policy</span>
              </button>

              <button
                type="button"
                onClick={() => handleTabChange("faq")}
                className={cn(
                  "flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer",
                  activeTab === "faq"
                    ? "bg-white dark:bg-[#1A1D21] shadow-xs text-[#00AA5B]"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>FAQ</span>
                <Badge className="bg-[#00AA5B] text-white text-[9px] px-1.5 py-0 border-none font-bold ml-0.5">
                  {FAQ_ITEMS.length}
                </Badge>
              </button>
            </div>
          </div>

          {/* TAB 1: TERMS & CONDITIONS */}
          {activeTab === "terms" && (
            <div className="space-y-4">
              <div className="bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#00AA5B] shrink-0 mt-0.5" />
                  <div className="text-xs text-foreground/90 space-y-0.5">
                    <p className="font-bold text-foreground">Terms & Conditions (Pengguna & Pembeli)</p>
                    <p className="text-muted-foreground leading-relaxed">
                      Mengatur hak, kewajiban, perlindungan Sistem Rekber, standar bukti sengketa, serta batas tanggung jawab platform.
                    </p>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm" className="h-8 rounded-xl text-[11px] font-bold border-emerald-300 dark:border-emerald-500/30 text-[#00AA5B] hover:bg-[#00AA5B]/10 shrink-0 self-start sm:self-center">
                  <Link href="/rekber">
                    Pelajari Sistem Rekber <ArrowRight className="w-3 h-3 ml-1" />
                  </Link>
                </Button>
              </div>

              {renderSectionCards(filteredTerms, "bg-[#00AA5B]/10 text-[#00AA5B]", "hover:border-[#00AA5B]/40")}
            </div>
          )}

          {/* TAB 2: TERMS OF SERVICE (MERCHANT) */}
          {activeTab === "tos" && (
            <div className="space-y-4">
              <div className="bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Store className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-foreground/90 space-y-0.5">
                    <p className="font-bold text-foreground">Terms of Service (Mitra Merchant / Penjual)</p>
                    <p className="text-muted-foreground leading-relaxed">
                      Pedoman pendaftaran toko Non-KYC, standar produk & SLA layanan, komisi platform, serta aturan paket langganan toko.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleTabChange("settlement")}
                  className="h-8 rounded-xl text-[11px] font-bold border-blue-300 dark:border-blue-500/30 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 shrink-0 self-start sm:self-center"
                >
                  Lihat Settlement Policy <ArrowRight className="w-3 h-3 ml-1" />
                </Button>
              </div>

              {renderSectionCards(filteredTos, "bg-blue-500/10 text-blue-600 dark:text-blue-400", "hover:border-blue-400/40")}
            </div>
          )}

          {/* TAB 3: SETTLEMENT POLICY */}
          {activeTab === "settlement" && (
            <div className="space-y-5">
              <div className="bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-foreground/90 space-y-0.5">
                    <p className="font-bold text-foreground">Settlement Policy (Kebijakan Pencairan Dana)</p>
                    <p className="text-muted-foreground leading-relaxed">
                      Mengatur skema 5 Tier Settlement berbasis reputasi (Restricted hingga Priority), siklus kliring Xendit (minimal H+2), serta batas penarikan harian.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleTabChange("risk")}
                  className="h-8 rounded-xl text-[11px] font-bold border-amber-300 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 shrink-0 self-start sm:self-center"
                >
                  Lihat Risk Policy <ArrowRight className="w-3 h-3 ml-1" />
                </Button>
              </div>

              {/* TABEL 5 TIER SETTLEMENT */}
              {!filterText && (
                <Card className="border border-border/70 dark:border-white/10 shadow-xs bg-white dark:bg-[#111315] rounded-2xl overflow-hidden">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <Clock className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-foreground">
                            Skema Tier Settlement Berjenjang
                          </h3>
                          <p className="text-[11px] text-muted-foreground">
                            Berbasis reputasi riil & mengikuti siklus kliring Xendit (minimal H+2 hari kerja).
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[10px] font-bold border-[#00AA5B]/30 text-[#00AA5B] w-fit">
                        Non-KYC Risk Protection
                      </Badge>
                    </div>

                    <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
                      <table className="w-full text-left border-collapse min-w-[620px]">
                        <thead>
                          <tr className="border-b border-border/70 dark:border-white/10 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            <th className="py-2.5 pr-3">Tier</th>
                            <th className="py-2.5 px-3">Masa Tahan</th>
                            <th className="py-2.5 px-3">Syarat Reputasi</th>
                            <th className="py-2.5 px-3">Peran Subscription</th>
                            <th className="py-2.5 pl-3">Limit Tarik</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50 dark:divide-white/10 text-xs">
                          {SETTLEMENT_TIERS_TABLE.map((row) => (
                            <tr key={row.tier} className="align-top">
                              <td className="py-3 pr-3 whitespace-nowrap">
                                <span className={cn("inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border", row.badgeClass)}>
                                  {row.tier}
                                </span>
                                <p className="font-bold text-foreground mt-1 text-[11px]">{row.name}</p>
                              </td>
                              <td className={cn(
                                "py-3 px-3 font-extrabold whitespace-nowrap text-[11px]",
                                row.tier === "Restricted" ? "text-red-600 dark:text-red-400" : "text-[#00AA5B]"
                              )}>
                                {row.days}
                              </td>
                              <td className="py-3 px-3 text-[11px] text-muted-foreground leading-relaxed max-w-[200px]">
                                {row.criteria}
                              </td>
                              <td className="py-3 px-3 text-[11px] text-muted-foreground leading-relaxed max-w-[210px]">
                                {row.subscriptionNote}
                              </td>
                              <td className="py-3 pl-3 text-[11px] font-semibold text-foreground whitespace-nowrap">
                                {row.withdrawLimit}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}

              {renderSectionCards(filteredSettlement, "bg-amber-500/10 text-amber-600 dark:text-amber-400", "hover:border-amber-400/40")}
            </div>
          )}

          {/* TAB 4: RISK MANAGEMENT POLICY */}
          {activeTab === "risk" && (
            <div className="space-y-4">
              <div className="bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/20 rounded-2xl p-4 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs text-foreground/90 space-y-0.5">
                  <p className="font-bold text-foreground">Risk Management Policy (Kebijakan Manajemen Risiko & Anti-Fraud)</p>
                  <p className="text-muted-foreground leading-relaxed">
                    Protokol pengamanan ekosistem Non-KYC MarketPointID: status Restricted (H+15), Auto-Freeze sengketa, Anomaly Hold, Anti-Fake Order, Cooldown Rekening, Rolling Reserve, Clawback Saldo, dan Blacklist Rekening.
                  </p>
                </div>
              </div>

              {renderSectionCards(filteredRisk, "bg-rose-500/10 text-rose-600 dark:text-rose-400", "hover:border-rose-400/40")}
            </div>
          )}

          {/* TAB 5: FAQ */}
          {activeTab === "faq" && (
            <div className="space-y-4">
              <div className="bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 rounded-2xl p-4 flex items-start gap-3">
                <HelpCircle className="w-5 h-5 text-[#00AA5B] shrink-0 mt-0.5" />
                <div className="text-xs text-foreground/90 space-y-0.5">
                  <p className="font-bold text-foreground">Pertanyaan yang Sering Diajukan (FAQ)</p>
                  <p className="text-muted-foreground leading-relaxed">
                    Jawaban cepat seputar pembelian produk digital, Sistem Rekber, Tier Settlement, dan keamanan transaksi di MarketPointID.
                  </p>
                </div>
              </div>

              {filteredFaq.length === 0 ? (
                <div className="text-center py-12 bg-white dark:bg-[#111315] rounded-2xl border border-border dark:border-white/10 p-6 space-y-2">
                  <Search className="w-8 h-8 text-muted-foreground/40 mx-auto" />
                  <p className="text-sm font-bold text-foreground">Tidak Ada Hasil Ditemukan</p>
                  <p className="text-xs text-muted-foreground">Tidak ada FAQ yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.</p>
                </div>
              ) : (
                <Card className="border border-border/70 dark:border-white/10 shadow-xs bg-white dark:bg-[#111315] rounded-2xl overflow-hidden p-4 sm:p-6">
                  <Accordion type="single" collapsible defaultValue="faq-1" className="w-full">
                    {filteredFaq.map((item) => (
                      <AccordionItem key={item.id} value={item.id} className="border-border/60 dark:border-white/10 py-1">
                        <AccordionTrigger className="text-xs sm:text-sm font-bold text-foreground hover:text-[#00AA5B] hover:no-underline text-left">
                          {item.question}
                        </AccordionTrigger>
                        <AccordionContent className="text-xs sm:text-[13px] text-muted-foreground leading-relaxed pt-1 pb-3 pl-1">
                          {item.answer}
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </Card>
              )}
            </div>
          )}

          {/* NEED MORE HELP CARD */}
          <div className="pt-4">
            <div className="p-5 sm:p-6 rounded-2xl border border-border/70 dark:border-white/10 bg-gradient-to-r from-white to-[#F8FAFC] dark:from-[#111315] dark:to-[#16191D] flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 text-center sm:text-left">
                <div className="w-11 h-11 rounded-2xl bg-[#00AA5B]/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                  <Headphones className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-foreground">Memiliki Pertanyaan Lain?</h4>
                  <p className="text-xs text-muted-foreground">
                    Tim Customer Support MarketPointID Care siap membantu kendala Anda 24/7.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button asChild variant="outline" className="rounded-xl font-bold text-xs h-9 px-4 border-border dark:border-white/15">
                  <Link href="/rekber">Sistem Rekber</Link>
                </Button>
                <Button asChild className="rounded-xl font-bold bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white text-xs h-9 px-5 shadow-xs">
                  <Link href="/support">
                    Hubungi Bantuan <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER & BOTTOM NAV */}
      {!isMobile ? <MarketFooter /> : <MarketBottomNav />}
    </div>
  );
}
