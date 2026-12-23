"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, useDoc, useMemoFirebase, useCollection } from "@/firebase";
import { doc, collection, query, orderBy, limit } from "firebase/firestore";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useIsMobile } from "@/hooks/use-mobile";
import { useUserBalance } from "@/hooks/use-user-balance";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ManualTopUpDialog } from "@/components/manual-topup-dialog";
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  History,
  ChevronRight,
  ShieldCheck,
  ArrowRightLeft,
  Eye,
  EyeOff,
  CheckCircle2,
  RefreshCw,
  Search,
  X,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NormalizedWalletTx {
  id: string;
  invoiceNumber: string;
  description: string;
  amount: number;
  type: "TOPUP" | "PURCHASE" | "SALES" | "WITHDRAW";
  isInflow: boolean;
  status: "SUCCESS" | "PENDING" | "FAILED";
  rawStatus: string;
  createdAt: any;
}

export default function UserWalletPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const isMobile = useIsMobile();
  const [mounted, setMounted] = useState(false);

  // States
  const [showBalance, setShowBalance] = useState(true);
  const [activeFilter, setActiveFilter] = useState<"all" | "in" | "out">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);
  const [isMCoinsOpen, setIsMCoinsOpen] = useState(false);
  const [isSecurityInfoOpen, setIsSecurityInfoOpen] = useState(false);

  // PostgreSQL transactions state
  const [pgTransactions, setPgTransactions] = useState<any[]>([]);
  const [isPgLoading, setIsPgLoading] = useState(true);

  const walletRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "users", user.uid, "wallet", "info");
  }, [db, user]);

  const transactionQuery = useMemoFirebase(() => {
    if (!user) return null;
    return query(
      collection(db, "users", user.uid, "transactions"),
      orderBy("timestamp", "desc"),
      limit(20)
    );
  }, [db, user]);

  const { data: wallet, loading: walletLoading } = useDoc(walletRef);
  const { data: firestoreTxs, loading: firestoreLoading } = useCollection(transactionQuery);
  const { balance: pgBalance, refreshBalance } = useUserBalance();

  const fetchTransactions = useCallback(() => {
    if (!user?.uid) return;
    setIsPgLoading(true);
    refreshBalance();
    fetch(`/api/transactions?userId=${encodeURIComponent(user.uid)}&limit=100`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.transactions)) {
          setPgTransactions(data.transactions);
        }
      })
      .catch((err) => console.warn("[WALLET] Gagal mengambil riwayat transaksi:", err))
      .finally(() => setIsPgLoading(false));
  }, [user?.uid, refreshBalance]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  useEffect(() => {
    setMounted(true);
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  // Merge and normalize transactions from PostgreSQL and Firestore
  const allNormalizedTransactions = useMemo<NormalizedWalletTx[]>(() => {
    const list: NormalizedWalletTx[] = [];
    const seen = new Set<string>();

    // 1. PostgreSQL records
    for (const t of pgTransactions) {
      const inv = t.invoiceNumber || t.invoice_number || t.id;
      if (!inv || seen.has(inv)) continue;
      seen.add(inv);

      const title = t.productTitle || t.product_title || "";
      const rawCat = (t.paymentCategory || t.payment_category || "").toUpperCase();
      const rawMethod = (t.paymentMethod || t.payment_method || "").toUpperCase();
      const isTopUp =
        rawCat === "MANUAL_TRANSFER" ||
        rawMethod === "ADMIN_CREDIT" ||
        title.toLowerCase().includes("top up") ||
        title.toLowerCase().includes("deposit");

      const rawStatus = (t.status || "PENDING").toUpperCase();
      let status: "SUCCESS" | "PENDING" | "FAILED" = "PENDING";
      if (["PAID", "SETTLED", "SUCCESS"].includes(rawStatus)) {
        status = "SUCCESS";
      } else if (["FAILED", "EXPIRED", "CANCELLED", "REJECTED"].includes(rawStatus)) {
        status = "FAILED";
      }

      list.push({
        id: String(t.id || inv),
        invoiceNumber: inv,
        description: title || (isTopUp ? "Top Up Saldo" : "Pembelian Produk"),
        amount: Number(t.totalAmount || t.total_amount || 0),
        type: isTopUp ? "TOPUP" : "PURCHASE",
        isInflow: isTopUp,
        status,
        rawStatus,
        createdAt: t.createdAt || t.created_at || new Date().toISOString(),
      });
    }

    // 2. Firestore records (if any)
    if (firestoreTxs && Array.isArray(firestoreTxs)) {
      for (const ft of firestoreTxs) {
        const inv = ft.invoiceNumber || ft.id;
        if (!inv || seen.has(inv)) continue;
        seen.add(inv);

        const rawType = (ft.type || "PURCHASE").toUpperCase();
        const isInflow = rawType === "TOPUP" || rawType === "SALES" || rawType === "REFUND";
        const rawStatus = (ft.status || "SUCCESS").toUpperCase();

        let status: "SUCCESS" | "PENDING" | "FAILED" = "PENDING";
        if (["PAID", "SETTLED", "SUCCESS"].includes(rawStatus)) {
          status = "SUCCESS";
        } else if (["FAILED", "EXPIRED", "CANCELLED", "REJECTED"].includes(rawStatus)) {
          status = "FAILED";
        }

        list.push({
          id: String(ft.id || inv),
          invoiceNumber: inv,
          description: ft.description || (isInflow ? "Pemasukan Saldo" : "Pengeluaran Saldo"),
          amount: Number(ft.amount || 0),
          type: isInflow ? "TOPUP" : "PURCHASE",
          isInflow,
          status,
          rawStatus,
          createdAt: ft.timestamp || new Date().toISOString(),
        });
      }
    }

    // Sort by createdAt descending
    return list.sort((a, b) => {
      const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : new Date(a.createdAt).getTime();
      const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : new Date(b.createdAt).getTime();
      return (timeB || 0) - (timeA || 0);
    });
  }, [pgTransactions, firestoreTxs]);

  const transLoading = isPgLoading && (!firestoreTxs || firestoreLoading);

  const inCount = useMemo(
    () => allNormalizedTransactions.filter((t) => t.isInflow).length,
    [allNormalizedTransactions]
  );
  const outCount = useMemo(
    () => allNormalizedTransactions.filter((t) => !t.isInflow).length,
    [allNormalizedTransactions]
  );

  const { totalInflow, totalOutflow } = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of allNormalizedTransactions) {
      if (t.status !== "SUCCESS") continue;
      if (t.isInflow) inflow += t.amount || 0;
      else outflow += t.amount || 0;
    }
    return { totalInflow: inflow, totalOutflow: outflow };
  }, [allNormalizedTransactions]);

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    return allNormalizedTransactions.filter((t) => {
      if (activeFilter === "in" && !t.isInflow) return false;
      if (activeFilter === "out" && t.isInflow) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const inv = (t.invoiceNumber || t.id).toLowerCase();
        const desc = (t.description || "").toLowerCase();
        return inv.includes(q) || desc.includes(q);
      }
      return true;
    });
  }, [allNormalizedTransactions, activeFilter, searchQuery]);

  const formatTxDate = (dateVal: any, includeYear = false) => {
    if (!dateVal) return "-";
    let d: Date;
    if (dateVal?.seconds) {
      d = new Date(dateVal.seconds * 1000);
    } else if (dateVal instanceof Date) {
      d = dateVal;
    } else {
      d = new Date(dateVal);
    }
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      ...(includeYear ? { year: "numeric" } : {}),
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Loading skeleton (tanpa header/footer di mobile)
  if (!mounted || authLoading || (user && walletLoading)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0A0A] flex flex-col font-body">
        {!isMobile && <MarketHeader />}
        <main
          className={cn(
            "flex-1 mx-auto w-full px-4",
            isMobile ? "max-w-lg pt-4 pb-10" : "max-w-[1280px] pt-24 pb-16 sm:px-6 lg:px-8"
          )}
        >
          {isMobile ? (
            <div className="space-y-3.5 max-w-lg mx-auto">
              <Skeleton className="h-40 w-full rounded-2xl" />
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-16 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-60 w-full rounded-2xl" />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <Skeleton className="h-7 w-48 rounded-lg" />
                  <Skeleton className="h-4 w-80 rounded-lg" />
                </div>
                <Skeleton className="h-9 w-40 rounded-xl" />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-4 space-y-4">
                  <Skeleton className="h-52 w-full rounded-2xl" />
                  <Skeleton className="h-48 w-full rounded-2xl" />
                </div>
                <div className="lg:col-span-8">
                  <Skeleton className="h-[460px] w-full rounded-2xl" />
                </div>
              </div>
            </div>
          )}
        </main>
        {!isMobile && <MarketFooter />}
      </div>
    );
  }

  if (!user) return null;

  const balanceNumber = typeof pgBalance === "number" ? pgBalance : (wallet?.balance ?? 0);
  const mcoinsNumber = wallet?.mcoins ?? 0;

  // --- MOBILE VIEW (Clean Fintech App View - NO FOOTER) ---
  if (isMobile) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0A0A] flex flex-col font-body text-[#212121] dark:text-slate-100">
        {/* Sticky Mobile App Bar */}
        <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#111111]/95 backdrop-blur-md border-b border-slate-200/70 dark:border-white/[0.07] px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => router.back()}
              className="w-8 h-8 -ml-1 flex items-center justify-center text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] rounded-full transition-colors active:scale-95"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-[16px] font-bold font-headline text-slate-900 dark:text-white tracking-tight">
              Saldo & MCoins
            </h1>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => fetchTransactions()}
              className="w-8 h-8 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/[0.06] rounded-full text-slate-600 dark:text-slate-300 transition-colors active:scale-95"
              title="Segarkan Riwayat & Saldo"
            >
              <RefreshCw className={cn("w-4 h-4", isPgLoading && "animate-spin text-[#00AA5B]")} />
            </button>
            <button
              type="button"
              onClick={() => setIsSecurityInfoOpen(true)}
              className="w-8 h-8 flex items-center justify-center hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-full text-[#00AA5B] transition-colors active:scale-95"
              title="Info Proteksi Saldo"
            >
              <ShieldCheck className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Content Area - NO FOOTER */}
        <main className="flex-1 px-4 py-4 space-y-3.5 max-w-lg mx-auto w-full pb-12">
          {/* 1. HERO BALANCE CARD */}
          <div className="relative rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#00AA5B] via-[#00944F] to-[#047857] text-white shadow-lg shadow-[#00AA5B]/20 overflow-hidden">
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
            <div className="absolute right-3 bottom-2 opacity-15 pointer-events-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/icon/wallets.png" className="w-20 h-20 object-contain" alt="" />
            </div>

            <div className="relative z-10">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[10px] font-semibold text-white">
                  <ShieldCheck className="w-3 h-3 text-emerald-100" />
                  <span>MarketPointID Pay</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBalance(!showBalance)}
                  className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors active:scale-95"
                  title={showBalance ? "Sembunyikan Saldo" : "Tampilkan Saldo"}
                >
                  {showBalance ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className="mt-3.5">
                <p className="text-[11px] text-emerald-100/90 font-medium">Saldo Belanja Utama</p>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-sm font-bold text-emerald-100">Rp</span>
                  <p className="text-[28px] leading-tight font-extrabold tracking-tight text-white tabular-nums">
                    {showBalance ? balanceNumber.toLocaleString("id-ID") : "••••••••"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 mt-3.5 pt-3 border-t border-white/15 text-[10px] text-emerald-50/90 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                <span>Dana aman terlindungi sistem rekber otomatis</span>
              </div>
            </div>
          </div>

          {/* 2. QUICK ACTION DOCK (4 Buttons) */}
          <div className="grid grid-cols-4 gap-1.5 p-2 bg-white dark:bg-[#141414] rounded-2xl border border-slate-200/70 dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setIsTopUpOpen(true)}
              className="flex flex-col items-center gap-1.5 py-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-all active:scale-95"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] flex items-center justify-center">
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">Top Up</span>
            </button>

            <button
              type="button"
              onClick={() => setIsWithdrawOpen(true)}
              className="flex flex-col items-center gap-1.5 py-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-all active:scale-95"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">Tarik Dana</span>
            </button>

            <button
              type="button"
              onClick={() => router.push("/topup?cat=ewallet")}
              className="flex flex-col items-center gap-1.5 py-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-all active:scale-95"
            >
              <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <ArrowRightLeft className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">Transfer</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("riwayat-transaksi-mobile");
                el?.scrollIntoView({ behavior: "smooth" });
              }}
              className="flex flex-col items-center gap-1.5 py-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-all active:scale-95"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <History className="w-4 h-4 stroke-[2.5]" />
              </div>
              <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">Riwayat</span>
            </button>
          </div>

          {/* 3. MCOINS REWARDS COMPANION CARD */}
          <div className="rounded-2xl p-4 bg-gradient-to-br from-[#23262C] via-[#181A1F] to-[#111215] text-white border border-amber-400/20 relative overflow-hidden">
            <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-amber-400/10 rounded-full blur-2xl pointer-events-none" />
            <div className="flex items-center justify-between gap-3 relative z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/icon/mcoins.png" className="w-7 h-7 object-contain" alt="MCoins" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[10px] font-bold tracking-wider text-amber-400 uppercase">MCoins Rewards</p>
                    <span className="px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 text-[8px] font-extrabold leading-none">
                      CASHBACK
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <p className="text-xl font-extrabold text-amber-400 tabular-nums">
                      {mcoinsNumber.toLocaleString("id-ID")}
                    </p>
                    <span className="text-[11px] text-slate-300 font-medium">Poin Aktif</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsMCoinsOpen(true)}
                className="h-8 px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shrink-0 transition-transform active:scale-95"
              >
                Tukar
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mt-2.5 leading-relaxed relative z-10">
              1 MCoins bernilai Rp 1 untuk potongan harga langsung saat checkout.
            </p>
          </div>

          {/* 4. TRUST & SECURITY BANNER */}
          <button
            type="button"
            onClick={() => setIsSecurityInfoOpen(true)}
            className="w-full text-left p-3.5 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-3 active:scale-[0.99] transition-all"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white">Proteksi Saldo Rekber</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  Transaksi dilindungi escrow hingga produk diterima
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* 5. RIWAYAT TRANSAKSI */}
          <div id="riwayat-transaksi-mobile" className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div>
                <h2 className="text-sm font-bold font-headline text-slate-900 dark:text-white">
                  Riwayat Aktivitas
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {filteredTransactions.length} mutasi tercatat
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-white/[0.06] p-0.5 rounded-xl">
                {[
                  { id: "all", label: "Semua", activeClass: "text-slate-900 dark:text-white" },
                  { id: "in", label: "Masuk", activeClass: "text-[#00AA5B]" },
                  { id: "out", label: "Keluar", activeClass: "text-red-600 dark:text-red-400" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(tab.id as "all" | "in" | "out")}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all",
                      activeFilter === tab.id
                        ? cn("bg-white dark:bg-[#1E1E1E] shadow-xs", tab.activeClass)
                        : "text-slate-500 dark:text-slate-400"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile Search Bar */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="text"
                placeholder="Cari invoice atau aktivitas..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 pl-9 pr-8 text-xs bg-white dark:bg-[#141414] border-slate-200/80 dark:border-white/[0.08] rounded-xl placeholder:text-slate-400 focus-visible:ring-1 focus-visible:ring-[#00AA5B]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* List Transaksi */}
            <div className="bg-white dark:bg-[#141414] rounded-2xl border border-slate-200/70 dark:border-white/[0.07] overflow-hidden divide-y divide-slate-100 dark:divide-white/[0.06]">
              {transLoading ? (
                <div className="p-4 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-14 w-full rounded-xl" />
                  ))}
                </div>
              ) : filteredTransactions.length > 0 ? (
                filteredTransactions.map((t) => {
                  const isInflow = t.isInflow;
                  const dateStr = formatTxDate(t.createdAt);

                  return (
                    <div
                      key={t.id}
                      className="p-3.5 flex items-center justify-between gap-2.5 active:bg-slate-50 dark:active:bg-white/[0.03] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border",
                            isInflow
                              ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/60 dark:border-emerald-500/20 text-[#00AA5B]"
                              : "bg-red-50 dark:bg-red-500/10 border-red-200/60 dark:border-red-500/20 text-red-600 dark:text-red-400"
                          )}
                        >
                          {isInflow ? (
                            <ArrowDownLeft className="w-4 h-4 stroke-[2.2]" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4 stroke-[2.2]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate leading-snug">
                            {t.description}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">{dateStr}</span>
                            <span className="text-slate-300 dark:text-slate-600">•</span>
                            <span
                              className={cn(
                                "text-[9px] font-bold px-1.5 py-0.5 rounded leading-none",
                                t.status === "SUCCESS"
                                  ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                  : t.status === "PENDING"
                                    ? "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400"
                                    : "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400"
                              )}
                            >
                              {t.rawStatus || (t.status === "SUCCESS" ? "BERHASIL" : t.status === "PENDING" ? "MENUNGGU" : "GAGAL")}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={cn(
                            "text-[13px] font-extrabold tracking-tight tabular-nums",
                            isInflow ? "text-[#00AA5B]" : "text-slate-900 dark:text-white"
                          )}
                        >
                          {isInflow ? "+" : "-"} Rp {(t.amount || 0).toLocaleString("id-ID")}
                        </p>
                        <p className="text-[9.5px] text-slate-400 dark:text-slate-500 font-mono mt-0.5 max-w-[110px] truncate">
                          {t.invoiceNumber}
                        </p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-12 px-6 flex flex-col items-center justify-center text-center">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.05] flex items-center justify-center mb-3 text-slate-400">
                    <History className="w-5 h-5" />
                  </div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    {searchQuery ? "Riwayat Tidak Ditemukan" : "Belum Ada Aktivitas"}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-xs leading-relaxed">
                    {searchQuery
                      ? `Tidak ada transaksi yang cocok dengan "${searchQuery}".`
                      : "Semua mutasi pemasukan saldo, pembelian produk, dan transaksi Anda akan dicatat otomatis di sini."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </main>

        {/* DIALOGS */}
        {renderActionDialogs()}
      </div>
    );
  }

  // --- DESKTOP VIEW (Wide 2-Column Layout: Sticky Saldo + MCoins Left, Riwayat Right) ---
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0A0A] flex flex-col font-body text-[#212121] dark:text-slate-100">
      <MarketHeader />

      <main className="flex-1 w-full pt-20 lg:pt-24 pb-16 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-bold font-headline text-slate-900 dark:text-white tracking-tight">
              Saldo & Keuangan
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Kelola saldo utama MarketPoint Pay, mutasi transaksi, dan reward MCoins Anda.
            </p>
          </div>
          <Button
            type="button"
            onClick={() => setIsSecurityInfoOpen(true)}
            variant="outline"
            size="sm"
            className="self-start sm:self-auto rounded-xl border-emerald-500/30 bg-emerald-500/5 text-[#00AA5B] hover:bg-emerald-500/10 hover:text-[#00AA5B] text-xs font-semibold gap-1.5 h-9 px-3.5"
          >
            <ShieldCheck className="w-4 h-4" />
            Proteksi Rekber Aktif
          </Button>
        </div>

        {/* Main 2-Column Grid: Left Sticky (Saldo + MCoins) | Right (Riwayat Mutasi) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN — STICKY */}
          <aside className="lg:col-span-4 lg:sticky lg:top-[120px] space-y-4">
            {/* 1. Card Saldo Utama */}
            <Card className="border-none shadow-lg shadow-[#00AA5B]/15 bg-gradient-to-br from-[#00AA5B] via-[#00944F] to-[#047857] text-white overflow-hidden relative group rounded-2xl">
              <div className="absolute -right-8 -top-8 w-36 h-36 bg-white/10 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute right-4 bottom-12 opacity-15 pointer-events-none group-hover:scale-105 transition-transform duration-500">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/assets/icon/wallets.png" className="w-24 h-24 object-contain" alt="" />
              </div>

              <CardContent className="p-5 sm:p-6 relative z-10 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/assets/icon/wallets.png" className="w-5 h-5 object-contain" alt="" />
                      <span className="text-[11px] font-bold tracking-wider text-emerald-50 uppercase">
                        Saldo Belanja Utama
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowBalance(!showBalance)}
                      className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
                      title={showBalance ? "Sembunyikan Saldo" : "Tampilkan Saldo"}
                    >
                      {showBalance ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="flex items-baseline gap-1.5 mt-4">
                    <span className="text-base font-bold text-emerald-100">Rp</span>
                    <p className="text-3xl font-extrabold tracking-tight tabular-nums">
                      {showBalance ? balanceNumber.toLocaleString("id-ID") : "••••••••"}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 mt-2.5 text-[11px] text-emerald-100/90 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                    <span>Terlindungi sistem rekber otomatis</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 mt-5 pt-4 border-t border-white/15">
                  <Button
                    type="button"
                    onClick={() => setIsTopUpOpen(true)}
                    className="h-10 rounded-xl bg-white text-[#00AA5B] hover:bg-emerald-50 font-bold text-xs gap-1.5 shadow-sm transition-all active:scale-[0.98]"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Top Up Saldo</span>
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setIsWithdrawOpen(true)}
                    className="h-10 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-xs gap-1.5 backdrop-blur-sm transition-all active:scale-[0.98]"
                  >
                    <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
                    <span>Tarik Dana</span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* 2. Card MCoins Rewards */}
            <Card className="border border-amber-400/20 shadow-md bg-gradient-to-br from-[#23262C] via-[#181A1F] to-[#111215] text-white overflow-hidden relative group rounded-2xl">
              <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-amber-400/10 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-15 pointer-events-none group-hover:scale-105 transition-transform duration-500">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/assets/icon/mcoins.png" className="w-24 h-24 object-contain" alt="" />
              </div>

              <CardContent className="p-5 sm:p-6 relative z-10 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/assets/icon/mcoins.png" className="w-5 h-5 object-contain" alt="" />
                      <span className="text-[11px] font-bold tracking-wider text-[#FFC400] uppercase">
                        Pusat Reward MCoins
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/25 text-[9px] font-extrabold text-amber-300 tracking-wide">
                      CASHBACK
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2 mt-4">
                    <p className="text-3xl font-extrabold tracking-tight text-[#FFC400] tabular-nums">
                      {mcoinsNumber.toLocaleString("id-ID")}
                    </p>
                    <span className="text-xs font-semibold text-slate-400">Poin Cashback</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Setara <span className="text-slate-200 font-semibold">Rp {mcoinsNumber.toLocaleString("id-ID")}</span> potongan belanja
                  </p>
                </div>

                <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
                  <p className="text-[11.5px] text-slate-300 leading-relaxed">
                    Dapatkan MCoins setiap belanja produk khusus dan tukarkan langsung sebagai potongan harga saat checkout.
                  </p>
                  <Button
                    type="button"
                    onClick={() => setIsMCoinsOpen(true)}
                    className="w-full h-9 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs gap-1 transition-all active:scale-[0.98]"
                  >
                    <span>Tukar MCoins</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </aside>

          {/* RIGHT COLUMN — RIWAYAT MUTASI SALDO */}
          <section className="lg:col-span-8 min-w-0">
            <Card className="border border-slate-200/80 dark:border-white/[0.07] shadow-2xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              {/* Card Header */}
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-white/[0.06]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                    <History className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold font-headline text-slate-900 dark:text-white tracking-tight">
                        Riwayat Mutasi Saldo
                      </h2>
                      <Badge
                        variant="outline"
                        className="text-[10px] font-semibold border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 px-2 py-0.5"
                      >
                        {filteredTransactions.length} Data
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Log pencatatan mutasi saldo masuk dan transaksi pengeluaran akun Anda.
                    </p>
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchTransactions}
                  className="self-start sm:self-auto h-8 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/[0.09] hover:bg-slate-50 dark:hover:bg-white/[0.05] gap-1.5 rounded-lg"
                >
                  <RefreshCw className={cn("w-3.5 h-3.5", isPgLoading && "animate-spin text-[#00AA5B]")} />
                  <span>Refresh</span>
                </Button>
              </div>

              {/* Compact Cashflow Summary Strip */}
              <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-white/[0.06] border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/40 dark:bg-white/[0.015]">
                <div className="px-5 py-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Total Pemasukan</p>
                    <p className="text-sm font-extrabold text-[#00AA5B] tabular-nums truncate">
                      {showBalance ? `+ Rp ${totalInflow.toLocaleString("id-ID")}` : "••••••••"}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                    <TrendingDown className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Total Pengeluaran</p>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
                      {showBalance ? `- Rp ${totalOutflow.toLocaleString("id-ID")}` : "••••••••"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Filter Tabs & Search Toolbar */}
              <div className="px-5 py-3.5 bg-slate-50/60 dark:bg-white/[0.02] border-b border-slate-100 dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {[
                    { id: "all", label: `Semua (${allNormalizedTransactions.length})` },
                    { id: "in", label: `Pemasukan (${inCount})` },
                    { id: "out", label: `Pengeluaran (${outCount})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveFilter(tab.id as "all" | "in" | "out")}
                      className={cn(
                        "px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap",
                        activeFilter === tab.id
                          ? "bg-slate-900 dark:bg-[#00AA5B] text-white font-semibold"
                          : "bg-white dark:bg-[#1C1C1C] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.08]"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64 lg:w-72 shrink-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    type="text"
                    placeholder="Cari invoice / aktivitas..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-9 pl-9 pr-8 text-xs bg-white dark:bg-[#1C1C1C] border-slate-200/80 dark:border-white/[0.08] rounded-lg placeholder:text-slate-400 focus-visible:ring-1 focus-visible:ring-[#00AA5B]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5"
                      title="Hapus pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Transactions List */}
              <CardContent className="p-0">
                {transLoading ? (
                  <div className="p-5 space-y-4">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <Skeleton className="w-10 h-10 rounded-xl" />
                          <div className="space-y-1.5">
                            <Skeleton className="w-48 h-4" />
                            <Skeleton className="w-32 h-3" />
                          </div>
                        </div>
                        <div className="space-y-1.5 text-right">
                          <Skeleton className="w-24 h-4 ml-auto" />
                          <Skeleton className="w-20 h-3 ml-auto" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredTransactions.length > 0 ? (
                  <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {filteredTransactions.map((t) => {
                      const isInflow = t.isInflow;
                      const dateStr = formatTxDate(t.createdAt, true);

                      return (
                        <div
                          key={t.id}
                          className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.025] transition-colors group"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div
                              className={cn(
                                "h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105",
                                isInflow
                                  ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/60 dark:border-emerald-500/20 text-[#00AA5B]"
                                  : "bg-red-50 dark:bg-red-500/10 border-red-200/60 dark:border-red-500/20 text-red-600 dark:text-red-400"
                              )}
                            >
                              {isInflow ? (
                                <ArrowDownLeft className="w-4 h-4 stroke-[2.2]" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4 stroke-[2.2]" />
                              )}
                            </div>
                            <div className="space-y-1 min-w-0">
                              <p className="text-[13px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
                                {t.description}
                              </p>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">{dateStr}</span>
                                <span className="text-slate-300 dark:text-slate-600">•</span>
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[9.5px] font-bold px-1.5 py-0.5 rounded border-none leading-none",
                                    t.status === "SUCCESS"
                                      ? "bg-emerald-100/80 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-400"
                                      : t.status === "PENDING"
                                        ? "bg-amber-100/80 dark:bg-amber-500/15 text-amber-800 dark:text-amber-400"
                                        : "bg-red-100/80 dark:bg-red-500/15 text-red-800 dark:text-red-400"
                                  )}
                                >
                                  {t.rawStatus || (t.status === "SUCCESS" ? "BERHASIL" : t.status === "PENDING" ? "MENUNGGU" : "GAGAL")}
                                </Badge>
                              </div>
                            </div>
                          </div>

                          <div className="text-right space-y-0.5 shrink-0">
                            <p
                              className={cn(
                                "text-sm font-extrabold tracking-tight tabular-nums",
                                isInflow ? "text-[#00AA5B]" : "text-slate-900 dark:text-white"
                              )}
                            >
                              {isInflow ? "+" : "-"} Rp {(t.amount || 0).toLocaleString("id-ID")}
                            </p>
                            <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                              {t.invoiceNumber}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-24 flex flex-col items-center justify-center text-center px-6">
                    <div className="w-14 h-14 bg-slate-50 dark:bg-white/[0.04] rounded-2xl flex items-center justify-center mb-3.5 border border-slate-200/70 dark:border-white/[0.08]">
                      <History className="w-6 h-6 text-slate-400" />
                    </div>
                    <p className="text-sm font-bold text-slate-800 dark:text-white">
                      Tidak ada riwayat ditemukan
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm leading-relaxed">
                      {searchQuery
                        ? `Tidak ada riwayat mutasi yang cocok dengan pencarian "${searchQuery}".`
                        : activeFilter === "all"
                          ? "Belum ada catatan mutasi saldo pada akun Anda. Lakukan top up atau transaksi pertama Anda."
                          : `Tidak ada mutasi saldo pada kategori "${activeFilter === "in" ? "Pemasukan" : "Pengeluaran"}".`}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        </div>
      </main>

      <MarketFooter />

      {/* DIALOGS */}
      {renderActionDialogs()}
    </div>
  );

  // --- REUSABLE DIALOGS FOR BOTH MOBILE & DESKTOP ---
  function renderActionDialogs() {
    return (
      <>
        {/* 1. TOP UP MODAL (MANUAL) */}
        <ManualTopUpDialog
          open={isTopUpOpen}
          onOpenChange={setIsTopUpOpen}
          onSuccess={() => {
            refreshBalance();
            fetchTransactions();
          }}
        />

        {/* 2. TARIK DANA / WITHDRAWAL MODAL */}
        <Dialog open={isWithdrawOpen} onOpenChange={setIsWithdrawOpen}>
          <DialogContent className="sm:max-w-md rounded-2xl p-6">
            <DialogHeader>
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2">
                <ArrowUpRight className="w-5 h-5 stroke-[2.5]" />
              </div>
              <DialogTitle className="text-base font-bold">Pencairan Dana (Withdraw)</DialogTitle>
              <DialogDescription className="text-xs">
                Tarik saldo utama Anda ke rekening bank lokal atau dompet digital terdaftar.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] text-xs space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Saldo Dapat Ditarik:</span>
                  <span className="font-extrabold text-[#00AA5B] tabular-nums">
                    Rp {balanceNumber.toLocaleString("id-ID")}
                  </span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-muted-foreground">Minimal Penarikan:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Rp 10.000</span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-muted-foreground">Estimasi Waktu:</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Instan s/d 1-2 Jam Kerja
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/25 bg-amber-50/60 dark:bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                Pastikan nomor rekening atau nomor e-wallet tujuan sesuai dengan nama pemilik akun untuk mencegah kendala verifikasi anti-fraud.
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsWithdrawOpen(false)}
                  className="flex-1 h-10 rounded-xl text-xs font-bold"
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setIsWithdrawOpen(false);
                    router.push("/settings/profile");
                  }}
                  className="flex-1 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  Atur Rekening Bank
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* 3. MCOINS REWARDS MODAL */}
        <Dialog open={isMCoinsOpen} onOpenChange={setIsMCoinsOpen}>
          <DialogContent className="sm:max-w-md rounded-2xl p-6">
            <DialogHeader>
              <div className="w-10 h-10 rounded-xl bg-amber-400/15 text-amber-500 flex items-center justify-center mb-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/assets/icon/mcoins.png" className="w-7 h-7 object-contain" alt="" />
              </div>
              <DialogTitle className="text-base font-bold">Pusat MCoins Rewards</DialogTitle>
              <DialogDescription className="text-xs">
                Kumpulkan cashback MCoins dari setiap transaksi produk dan gunakan sebagai potongan harga langsung.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="p-4 rounded-xl bg-gradient-to-r from-amber-500/10 via-amber-400/5 to-transparent border border-amber-500/20 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-amber-800 dark:text-amber-400 font-bold uppercase tracking-wider">
                    Total Poin Anda
                  </p>
                  <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                    {mcoinsNumber.toLocaleString("id-ID")} MCoins
                  </p>
                </div>
                <div className="text-right text-[11px] text-muted-foreground">
                  <span>Bernilai sekitar</span>
                  <p className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    Rp {mcoinsNumber.toLocaleString("id-ID")}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs text-muted-foreground">
                <p className="font-bold text-foreground">Cara Menggunakan MCoins:</p>
                <ul className="list-disc pl-4 space-y-1 text-[11px]">
                  <li>Pilih opsi <strong>&quot;Pakai MCoins&quot;</strong> pada halaman Checkout sebelum membayar.</li>
                  <li>1 MCoins memotong Rp 1 dari total belanjaan Anda tanpa minimal transaksi.</li>
                  <li>MCoins didapat otomatis setelah transaksi berlabel cashback selesai diverifikasi.</li>
                </ul>
              </div>

              <Button
                type="button"
                onClick={() => {
                  setIsMCoinsOpen(false);
                  router.push("/deals");
                }}
                className="w-full h-10 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold text-xs"
              >
                Jelajahi Produk dengan Cashback MCoins
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* 4. PROTEKSI KEAMANAN MODAL */}
        <Dialog open={isSecurityInfoOpen} onOpenChange={setIsSecurityInfoOpen}>
          <DialogContent className="sm:max-w-md rounded-2xl p-6">
            <DialogHeader>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] flex items-center justify-center mb-2">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <DialogTitle className="text-base font-bold">Proteksi Saldo Rekber Otomatis</DialogTitle>
              <DialogDescription className="text-xs">
                Sistem keamanan transaksi dan proteksi saldo berstandar finansial digital di MarketPointID.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5 pt-2 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-100 dark:border-white/[0.08] space-y-1">
                <p className="font-bold text-foreground flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0" /> Rekening Bersama (Escrow System)
                </p>
                <p className="text-[11px] text-muted-foreground leading-relaxed pl-5">
                  Uang belanja Anda ditahan di sistem rekber MarketPointID dan baru akan diteruskan ke penjual setelah Anda mengonfirmasi produk telah diterima dengan baik.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-100 dark:border-white/[0.08] space-y-1">
                <p className="font-bold text-foreground flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0" /> Enkripsi PIN & Notifikasi Keamanan
                </p>
                <p className="text-[11px] text-muted-foreground leading-relaxed pl-5">
                  Setiap mutasi saldo dan penarikan dana diamankan menggunakan PIN transaksi 6 digit serta peringatan email otomatis real-time.
                </p>
              </div>

              <Button
                type="button"
                onClick={() => setIsSecurityInfoOpen(false)}
                className="w-full h-10 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold text-xs mt-2"
              >
                Saya Mengerti
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }
}
