"use client";

import { useState, useEffect, useMemo } from "react";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from "@/firebase";
import { doc, collection, query, orderBy, limit } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Download,
  Filter,
  Search,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  ShieldAlert,
  ShieldCheck,
  Eye,
  Copy,
  FileText,
  ExternalLink
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useMerchantShop } from "@/context/merchant-context";
import { useShopBalance } from "@/hooks/use-shop-balance";
import { computeShopSettlementProfile } from "@/lib/settlement";

export default function MerchantWalletPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const [mounted, setMounted] = useState(false);

  const {
    shopId,
    shop,
    activePlanId,
    loading: merchantLoading,
    isOwner,
    isStaff,
    staffRole,
    staffRoleLabel,
    staffPermissions,
  } = useMerchantShop();

  const {
    balance: shopBalanceData,
    withdrawals: shopWithdrawals,
    loading: shopBalanceLoading,
    isAuthorized: isFinanceAuthorized,
    refreshBalance: refreshShopBalance,
  } = useShopBalance(shopId);

  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawBank, setWithdrawBank] = useState("BCA");
  const [withdrawAccountNumber, setWithdrawAccountNumber] = useState("");
  const [withdrawAccountHolder, setWithdrawAccountHolder] = useState("");
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);

  // Pre-fill rekening terakhir yang tersimpan di shop_balances.bank_info
  useEffect(() => {
    const info = shopBalanceData?.bankInfo;
    if (info) {
      if (info.bankName && !withdrawAccountNumber) setWithdrawBank(info.bankName);
      if (info.accountNumber && !withdrawAccountNumber) setWithdrawAccountNumber(info.accountNumber);
      if (info.accountHolder && !withdrawAccountHolder) setWithdrawAccountHolder(info.accountHolder);
    } else if (user?.displayName && !withdrawAccountHolder) {
      setWithdrawAccountHolder(user.displayName);
    }
  }, [shopBalanceData?.bankInfo, user?.displayName]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeTargetId = shopId || user?.uid;

  const ordersQuery = useMemoFirebase(() => {
    if (!activeTargetId || !db) return null;
    return query(collection(db, "shops", activeTargetId, "orders"));
  }, [db, activeTargetId]);

  const { data: rawOrders } = useCollection(ordersQuery);
  const transactions: any[] = [];
  const [pgOrders, setPgOrders] = useState<any[]>([]);
  const [shopReviews, setShopReviews] = useState<any[]>([]);
  const [transLoading, setTransLoading] = useState<boolean>(true);

  // Ambil transaksi & ulasan toko dari PostgreSQL
  useEffect(() => {
    if (!activeTargetId) return;
    setTransLoading(true);
    fetch(`/api/transactions?shopId=${activeTargetId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.transactions)) {
          setPgOrders(data.transactions);
        }
      })
      .catch((err) => console.warn("[WALLET PG ORDERS ERROR]", err))
      .finally(() => setTransLoading(false));

    fetch(`/api/reviews?shopId=${activeTargetId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.reviews)) {
          setShopReviews(data.reviews);
        }
      })
      .catch(() => {});
  }, [activeTargetId]);

  // Level Settlement Berjenjang (H+7 s/d minimal H+2 sesuai reputasi & siklus Xendit)
  const settlementProfile = useMemo(() => {
    return computeShopSettlementProfile({
      shop,
      activePlanId,
      orders: [...(rawOrders || []), ...pgOrders],
      reviews: shopReviews,
    });
  }, [shop, activePlanId, rawOrders, pgOrders, shopReviews]);

  const SETTLEMENT_DAYS = settlementProfile.days;
  const SETTLEMENT_MS = settlementProfile.ms;

  const totalWithdrawn = useMemo(() => {
    if (typeof shopBalanceData?.totalWithdrawn === "number") {
      return shopBalanceData.totalWithdrawn;
    }
    return 0;
  }, [shopBalanceData]);

  // Hitung Saldo Tertahan (Settlement 3 Hari) & Saldo Tersedia (Siap Ditarik)
  const { availableBalance, pendingBalance } = useMemo(() => {
    const all = [...(rawOrders || []), ...pgOrders];
    const seen = new Set();
    const now = Date.now();

    let readyAvailable = 0;
    let holdingPending = 0;

    for (const o of all) {
      const key = o.invoiceNumber || o.id;
      if (!seen.has(key)) {
        seen.add(key);

        // Nilai bersih penjualan riil: itemsSubtotal sudah memakai harga Flash Sale (unitPrice),
        // sehingga hanya dikurangi diskon voucher dan fee platform sesuai tier.
        const subtotal = Number(
          o.itemsSubtotal ||
          (Number(o.unitPrice || 0) * Number(o.quantity || 1)) ||
          o.totalAmount ||
          o.amount ||
          0
        );
        const voucherDiscount = Number(o.voucherDiscount ?? o.discount ?? 0);
        const flashSaleDiscount = Number(o.flashSaleDiscount || 0);
        const platformFee = Number(o.platformFee || o.platform_fee || 0);
        const parsedNet = Number(o.netAmount);
        const expectedNet = Math.max(0, subtotal - voucherDiscount - platformFee);
        // Deteksi data lama yang sempat terkena bug pengurangan ganda flashSaleDiscount
        const wasDoubleDiscounted = flashSaleDiscount > 0 && !isNaN(parsedNet) && Math.abs(parsedNet - Math.max(0, subtotal - voucherDiscount - flashSaleDiscount - platformFee)) <= 1;
        const netSalesAmount = (!isNaN(parsedNet) && parsedNet > 0 && !wasDoubleDiscounted)
          ? parsedNet
          : expectedNet;

        if (o.status === "PENDING" || o.status === "PROCESSING") {
          holdingPending += netSalesAmount;
        } else if (o.status === "PAID" || o.status === "COMPLETED" || o.status === "SETTLED") {
          const orderDate = o.createdAt?.toDate
            ? o.createdAt.toDate().getTime()
            : (o.createdAt ? new Date(o.createdAt).getTime() : now);

          const isSettled = o.status === "SETTLED" || (now - orderDate >= SETTLEMENT_MS);

          if (isSettled) {
            readyAvailable += netSalesAmount;
          } else {
            // Masih dalam masa penahanan 3 hari untuk proteksi garansi & resolusi komplain
            holdingPending += netSalesAmount;
          }
        }
      }
    }

    const computedAvailable = Math.max(0, readyAvailable - totalWithdrawn);
    const computedPending = holdingPending;

    return {
      availableBalance: Math.max(Number(shopBalanceData?.activeBalance || 0), computedAvailable),
      pendingBalance:
        all.length > 0 || settlementProfile.tier === "ADMIN"
          ? computedPending
          : Number(shopBalanceData?.pendingBalance || 0),
    };
  }, [rawOrders, pgOrders, totalWithdrawn, shopBalanceData, SETTLEMENT_MS, settlementProfile.tier]);

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const formatPaymentMethodLabel = (method?: string, methodName?: string) => {
    if (methodName && methodName.trim()) return methodName.trim();
    const m = (method || "").trim().toLowerCase();
    if (!m) return "QRIS / Instant Pay";
    if (m === "wallet_balance" || m === "wallet" || m === "saldo") return "Saldo MarketPoint Pay";
    if (m === "qris" || m === "qris2") return "QRIS";
    if (m.includes("bca")) return "BCA Virtual Account";
    if (m.includes("bri")) return "BRI Virtual Account";
    if (m.includes("bni")) return "BNI Virtual Account";
    if (m.includes("mandiri")) return "Mandiri Virtual Account";
    if (m.includes("dana")) return "DANA";
    if (m.includes("ovo")) return "OVO";
    if (m.includes("gopay")) return "GoPay";
    if (m.includes("shopeepay")) return "ShopeePay";
    return method!;
  };

  const allTransactions = useMemo(() => {
    const allOrders = [...(rawOrders || []), ...pgOrders];
    const orderByInvoice = new Map<string, any>();
    for (const o of allOrders) {
      if (o.invoiceNumber) orderByInvoice.set(o.invoiceNumber, o);
    }

    const list: any[] = [...(transactions || [])].map((t: any) => {
      const matchedOrder = t.invoiceNumber ? orderByInvoice.get(t.invoiceNumber) : null;
      const parsedNet = Number(t.netAmount !== undefined ? t.netAmount : t.amount);
      const gross = Number(t.originalPrice || t.grossAmount || t.amount || 0);
      let disc = Number(t.discount || t.discountAmount || 0);
      const fee = Number(t.platformFee || 0);

      // Koreksi otomatis jika transaksi lama sempat terpotong flashSaleDiscount 2x
      const fsDisc = Number(matchedOrder?.flashSaleDiscount || 0);
      const voucherDisc = Number(matchedOrder?.voucherDiscount ?? matchedOrder?.discount ?? 0);
      const wasDoubleDiscounted = fsDisc > 0 && Math.abs(disc - (voucherDisc + fsDisc)) <= 1;
      if (wasDoubleDiscounted) {
        disc = voucherDisc;
      }

      const safeAmount = (!wasDoubleDiscounted && !isNaN(parsedNet) && parsedNet > 0)
        ? parsedNet
        : Math.max(0, gross - disc - fee);

      const qty = Number(t.quantity || matchedOrder?.quantity || 1);
      const unitPrice = Number(matchedOrder?.unitPrice || (qty > 0 ? Math.round(gross / qty) : gross));

      return {
        ...t,
        productTitle: matchedOrder?.productTitle || t.productTitle || t.description || "Transaksi Dompet",
        productImage: matchedOrder?.productImage || t.productImage || null,
        variant: matchedOrder?.variant || t.variant || null,
        quantity: qty,
        unitPrice,
        buyerName: matchedOrder?.buyerName || t.buyerName || "-",
        buyerEmail: matchedOrder?.buyerEmail || t.buyerEmail || "",
        paymentMethod: formatPaymentMethodLabel(
          t.paymentMethod || matchedOrder?.paymentMethod,
          matchedOrder?.paymentMethodName || t.paymentMethodName
        ),
        isFlashSale: Boolean(matchedOrder?.isFlashSale || fsDisc > 0),
        flashSaleDiscount: fsDisc,
        voucherCode: matchedOrder?.voucherCode || t.voucherCode || null,
        grossAmount: gross,
        discountAmount: disc,
        platformFee: fee,
        platformFeeRate: Number(t.platformFeeRate || matchedOrder?.platformFeeRate || 0),
        shopTier: t.shopTier || matchedOrder?.shopTier || "free",
        amount: safeAmount,
        status: t.status || "SUCCESS",
      };
    });

    const seen = new Set(list.map((t: any) => t.invoiceNumber || t.id));

    for (const po of allOrders) {
      const key = po.invoiceNumber || po.id;
      if (!seen.has(key)) {
        seen.add(key);

        const subtotal = Number(
          po.itemsSubtotal ||
          (Number(po.unitPrice || 0) * Number(po.quantity || 1)) ||
          po.totalAmount ||
          po.amount ||
          0
        );
        const discount = Number(po.voucherDiscount ?? po.discount ?? 0);
        const flashSaleDiscount = Number(po.flashSaleDiscount || 0);
        const platformFee = Number(po.platformFee || po.platform_fee || 0);
        const platformFeeRate = Number(po.platformFeeRate || po.platform_fee_rate || 0);
        const shopTier = po.shopTier || po.shop_tier || "free";
        const parsedNet = Number(po.netAmount);
        const expectedNet = Math.max(0, subtotal - discount - platformFee);
        const wasDoubleDiscounted = flashSaleDiscount > 0 && !isNaN(parsedNet) && Math.abs(parsedNet - Math.max(0, subtotal - discount - flashSaleDiscount - platformFee)) <= 1;
        const netAmount = (!isNaN(parsedNet) && parsedNet > 0 && !wasDoubleDiscounted)
          ? parsedNet
          : expectedNet;

        const orderDate = po.createdAt?.toDate
          ? po.createdAt.toDate().getTime()
          : (po.createdAt ? new Date(po.createdAt).getTime() : Date.now());

        const isSettled = po.status === "SETTLED" || (Date.now() - orderDate >= SETTLEMENT_MS);
        const releaseDate = new Date(orderDate + SETTLEMENT_MS);
        const qty = Number(po.quantity || 1);
        const unitPrice = Number(po.unitPrice || (qty > 0 ? Math.round(subtotal / qty) : subtotal));

        list.push({
          id: po.id || key,
          invoiceNumber: po.invoiceNumber || key,
          type: "SALES",
          productTitle: po.productTitle || po.title || "Produk Digital",
          productImage: po.productImage || null,
          variant: po.variant || null,
          unitPrice,
          buyerName: po.buyerName || po.customerName || po.buyerEmail || "Pelanggan",
          buyerEmail: po.buyerEmail || po.customerEmail || po.email || "",
          paymentMethod: formatPaymentMethodLabel(po.paymentMethod, po.paymentMethodName),
          quantity: qty,
          isFlashSale: Boolean(po.isFlashSale || flashSaleDiscount > 0),
          flashSaleDiscount,
          voucherCode: po.voucherCode || null,
          grossAmount: subtotal,
          discountAmount: discount,
          platformFee: platformFee,
          platformFeeRate: platformFeeRate,
          shopTier: shopTier,
          amount: netAmount,
          description: `Penjualan #${po.invoiceNumber || key} - ${po.productTitle || "Produk Digital"}`,
          status: isSettled ? "SUCCESS" : "HOLD_3D",
          settlementDate: releaseDate.toISOString(),
          orderDate: new Date(orderDate).toISOString(),
          timestamp: po.createdAt?.seconds
            ? { seconds: po.createdAt.seconds }
            : po.createdAt?.toDate
            ? { seconds: Math.floor(po.createdAt.toDate().getTime() / 1000) }
            : (po.createdAt ? { seconds: Math.floor(new Date(po.createdAt).getTime() / 1000) } : undefined),
        });
      }
    }

    // Gabungkan riwayat penarikan dana (shop_withdrawals)
    for (const wd of shopWithdrawals || []) {
      const wdTime = wd.createdAt ? Math.floor(new Date(wd.createdAt).getTime() / 1000) : Math.floor(Date.now() / 1000);
      list.push({
        id: wd.id,
        invoiceNumber: wd.id,
        type: "WITHDRAWAL",
        productTitle: `Penarikan ke ${wd.bankName} (${wd.accountNumber})`,
        buyerName: `a.n ${wd.accountHolder}`,
        paymentMethod: wd.bankName,
        quantity: 1,
        grossAmount: Number(wd.amount || 0),
        discountAmount: 0,
        platformFee: 0,
        platformFeeRate: 0,
        shopTier: activePlanId || "free",
        amount: Number(wd.amount || 0),
        adminNote: wd.adminNote || null,
        description: `Penarikan Dana #${wd.id} ke ${wd.bankName} ${wd.accountNumber} a.n ${wd.accountHolder}`,
        status: wd.status === "COMPLETED" ? "SUCCESS" : wd.status === "REJECTED" ? "FAILED" : "PENDING",
        timestamp: { seconds: wdTime },
      });
    }

    return list.sort((a, b) => {
      const tA = a.timestamp?.seconds || 0;
      const tB = b.timestamp?.seconds || 0;
      return tB - tA;
    });
  }, [transactions, rawOrders, pgOrders, shopWithdrawals, activePlanId, SETTLEMENT_MS]);

  const filteredTransactions = useMemo(() => {
    return allTransactions.filter((t: any) => {
      const q = searchQuery.toLowerCase().trim();
      if (q) {
        const matchInv = t.invoiceNumber?.toLowerCase().includes(q);
        const matchId = t.id?.toLowerCase().includes(q);
        const matchDesc = t.description?.toLowerCase().includes(q);
        const matchProd = t.productTitle?.toLowerCase().includes(q);
        const matchBuyer = t.buyerName?.toLowerCase().includes(q);
        if (!matchInv && !matchId && !matchDesc && !matchProd && !matchBuyer) {
          return false;
        }
      }
      if (typeFilter !== "all" && t.type !== typeFilter) {
        return false;
      }
      if (statusFilter !== "all") {
        if (statusFilter === "SUCCESS" && t.status !== "SUCCESS") return false;
        if (statusFilter === "HOLD_3D" && t.status !== "HOLD_3D" && t.status !== "PENDING_SETTLEMENT") return false;
      }
      return true;
    });
  }, [allTransactions, searchQuery, typeFilter, statusFilter]);

  const canAccessFinance = isOwner || staffRole === "CO_OWNER" || !!staffPermissions?.finance;

  if (!mounted || authLoading || shopBalanceLoading || merchantLoading) {
    return (
      <div className="p-4 md:p-6 lg:p-8 space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-9 w-40" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-[400px] w-full rounded-2xl" />
      </div>
    );
  }

  // Permission guard: Only Owner, Co-Owner, or Staff with Finance permission
  if (isStaff && !staffPermissions?.finance) {
    return (
      <main className="flex-1 p-4 md:p-6 lg:p-8 bg-[#F9FAFB] flex items-center justify-center min-h-[60vh]">
        <Card className="max-w-md w-full p-8 text-center bg-white rounded-2xl border border-border shadow-xs space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">Akses Keuangan Dibatasi</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Anda terdaftar sebagai staf toko dengan peran <b>{staffRoleLabel || staffRole}</b>. Akun Anda tidak memiliki izin untuk melihat saldo atau menarik dana toko.
            </p>
          </div>
          <p className="text-[11px] text-slate-400">
            Hubungi pemilik toko jika Anda memerlukan akses ke modul keuangan ini.
          </p>
          <Button asChild className="w-full bg-[#00AA5B] hover:bg-[#00924c] text-white rounded-xl text-xs font-bold h-9 shadow-sm">
            <Link href="/my-shop">Kembali ke Dashboard Toko</Link>
          </Button>
        </Card>
      </main>
    );
  }

  const handleExportCsv = () => {
    if (!filteredTransactions.length) {
      toast({ title: "Belum Ada Data", description: "Tidak ada riwayat transaksi untuk diunduh." });
      return;
    }
    const headers = ["Tanggal", "ID / Invoice", "Tipe", "Keterangan", "Metode", "Status", "Kotor", "Diskon", "Fee", "Bersih"];
    const rows = filteredTransactions.map((t: any) => [
      t.timestamp?.seconds ? new Date(t.timestamp.seconds * 1000).toLocaleString("id-ID") : "-",
      t.invoiceNumber || t.id,
      t.type,
      `"${String(t.productTitle || t.description || "").replace(/"/g, '""')}"`,
      `"${String(t.paymentMethod || "-").replace(/"/g, '""')}"`,
      t.status,
      Number(t.grossAmount || 0),
      Number(t.discountAmount || 0),
      Number(t.platformFee || 0),
      t.type === "SALES" ? Number(t.amount || 0) : -Number(t.amount || 0),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `laporan-dompet-toko-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-screen-xl mx-auto space-y-5 sm:space-y-6">

        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="hidden sm:block space-y-0.5">
            <h2 className="font-headline text-lg sm:text-xl font-extrabold tracking-tight text-[#212121] dark:text-white">
              Saldo & Keuangan Toko
            </h2>
            <p className="text-[11px] sm:text-xs text-muted-foreground">
              Kelola pendapatan penjualan, status settlement, dan penarikan dana toko Anda.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={handleExportCsv}
              className="h-9 sm:h-9 px-3.5 sm:px-4 rounded-xl font-bold text-[11px] gap-1.5 border-border dark:border-white/10 bg-white dark:bg-[#0A0A0A] hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Unduh CSV</span>
            </Button>

            <Dialog open={isWithdrawOpen} onOpenChange={setIsWithdrawOpen}>
              <DialogTrigger asChild>
                <Button className="h-9 sm:h-9 px-4 sm:px-5 rounded-xl bg-[#00AA5B] hover:bg-[#009950] font-bold text-white text-[11px] gap-1.5 shadow-sm shadow-[#00AA5B]/20 cursor-pointer">
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  <span>Tarik Dana</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="rounded-2xl w-[calc(100%-24px)] max-w-md max-h-[90dvh] overflow-y-auto p-4 sm:p-6 bg-white dark:bg-[#0A0A0A] border-border dark:border-white/10">
                <DialogHeader className="text-left">
                  <DialogTitle className="font-bold text-base sm:text-lg text-[#212121] dark:text-white">
                    Tarik Saldo Penghasilan
                  </DialogTitle>
                  <DialogDescription className="text-[11px] sm:text-xs leading-relaxed">
                    Pengajuan penarikan akan diverifikasi dan ditransfer manual oleh tim Finance MarketPointID.
                  </DialogDescription>
                </DialogHeader>
                <div className="py-3 space-y-3.5">
                  <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-white/[0.03] border border-border/70 dark:border-white/10 flex items-center justify-between">
                    <span className="text-[10.5px] font-bold text-muted-foreground">Saldo Tersedia</span>
                    <span className="text-sm font-black text-[#00AA5B] tabular-nums">
                      Rp {availableBalance.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-muted-foreground ml-1">NOMINAL PENARIKAN</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">Rp</span>
                      <Input
                        placeholder="Contoh: 50000"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        className="h-10 pl-9 rounded-xl border-border dark:border-white/10 font-black text-sm tabular-nums"
                      />
                    </div>
                    {availableBalance > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {[
                          { label: "25%", val: Math.floor(availableBalance * 0.25) },
                          { label: "50%", val: Math.floor(availableBalance * 0.5) },
                          { label: "Semua", val: availableBalance },
                        ]
                          .filter((q) => q.val > 0)
                          .map((q) => (
                            <button
                              key={q.label}
                              type="button"
                              onClick={() => setWithdrawAmount(String(q.val))}
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-[#1C1C1C] hover:bg-[#00AA5B]/15 hover:text-[#00AA5B] text-muted-foreground transition-colors cursor-pointer"
                            >
                              {q.label}
                            </button>
                          ))}
                      </div>
                    )}
                    {settlementProfile.dailyWithdrawLimit !== null && (
                      <p className="text-[10px] text-muted-foreground ml-1">
                        Limit harian ({settlementProfile.shortLabel}): Maks. Rp {settlementProfile.dailyWithdrawLimit.toLocaleString("id-ID")}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-muted-foreground ml-1">BANK / E-WALLET</label>
                      <Select value={withdrawBank} onValueChange={setWithdrawBank}>
                        <SelectTrigger className="h-10 rounded-xl border-border text-xs font-bold">
                          <SelectValue placeholder="Pilih Bank / E-Wallet" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {["BCA", "BRI", "BNI", "Mandiri", "BSI", "SeaBank", "Bank Jago", "DANA", "OVO", "GoPay", "ShopeePay"].map((b) => (
                            <SelectItem key={b} value={b} className="text-xs font-semibold">
                              {b}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-muted-foreground ml-1">NOMOR REKENING / HP</label>
                      <Input
                        placeholder="08xx / No. Rekening"
                        value={withdrawAccountNumber}
                        onChange={(e) => setWithdrawAccountNumber(e.target.value)}
                        className="h-10 rounded-xl border-border text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-muted-foreground ml-1">NAMA PEMILIK REKENING (ATAS NAMA)</label>
                    <Input
                      placeholder="Nama lengkap sesuai rekening"
                      value={withdrawAccountHolder}
                      onChange={(e) => setWithdrawAccountHolder(e.target.value)}
                      className="h-10 rounded-xl border-border text-xs font-semibold"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    onClick={async () => {
                      const num = Number(withdrawAmount.replace(/[^0-9]/g, ""));
                      if (!num || num <= 0) {
                        toast({ variant: "destructive", title: "Nominal Tidak Valid", description: "Masukkan nominal penarikan yang valid." });
                        return;
                      }
                      if (!withdrawAccountNumber.trim() || !withdrawAccountHolder.trim()) {
                        toast({ variant: "destructive", title: "Data Rekening Belum Lengkap", description: "Isi nomor rekening/e-wallet dan nama pemilik rekening terlebih dahulu." });
                        return;
                      }
                      if (num > availableBalance) {
                        toast({ variant: "destructive", title: "Saldo Tidak Cukup", description: "Nominal penarikan melebihi saldo tersedia." });
                        return;
                      }
                      if (
                        settlementProfile.dailyWithdrawLimit !== null &&
                        num > settlementProfile.dailyWithdrawLimit
                      ) {
                        toast({
                          variant: "destructive",
                          title: "Melebihi Batas Penarikan Harian",
                          description: `Batas penarikan harian untuk ${settlementProfile.label} adalah Rp ${settlementProfile.dailyWithdrawLimit.toLocaleString("id-ID")}.`,
                        });
                        return;
                      }

                      setIsWithdrawing(true);
                      try {
                        const token = user ? await user.getIdToken() : "";
                        const res = await fetch("/api/shops/balance", {
                          method: "POST",
                          headers: {
                            "Content-Type": "application/json",
                            ...(token ? { Authorization: `Bearer ${token}` } : {}),
                          },
                          body: JSON.stringify({
                            shopId,
                            shopName: shop?.name || shop?.shopName || shopId,
                            amount: num,
                            action: "withdraw",
                            bankName: withdrawBank,
                            accountNumber: withdrawAccountNumber.trim(),
                            accountHolder: withdrawAccountHolder.trim(),
                          }),
                        });
                        const data = await res.json();
                        if (!data.success) {
                          throw new Error(data.error || "Gagal memproses penarikan saldo.");
                        }
                        toast({
                          title: "Penarikan Berhasil Diajukan",
                          description: `Pengajuan Rp ${num.toLocaleString("id-ID")} ke ${withdrawBank} (${withdrawAccountNumber.trim()}) sedang menunggu transfer dari admin.`,
                        });
                        setIsWithdrawOpen(false);
                        setWithdrawAmount("");
                        refreshShopBalance();
                      } catch (err: any) {
                        toast({ variant: "destructive", title: "Gagal Menarik Dana", description: err?.message || "Terjadi kendala teknis." });
                      } finally {
                        setIsWithdrawing(false);
                      }
                    }}
                    disabled={isWithdrawing}
                    className="w-full h-10 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 font-black text-white text-xs"
                  >
                    {isWithdrawing ? "Memproses..." : "Ajukan Penarikan Dana"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Balance Cards Grid (Mobile: 1 full di atas + 2 di bawah, Desktop: 3 kolom) */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
          <Card className="col-span-2 md:col-span-1 border-0 shadow-md shadow-[#00AA5B]/15 rounded-2xl bg-gradient-to-br from-[#00AA5B] via-[#009950] to-[#047857] text-white overflow-hidden relative group">
            <div
              className="absolute inset-0 opacity-15 pointer-events-none"
              style={{
                backgroundImage: "radial-gradient(rgba(255,255,255,0.7) 1px, transparent 1px)",
                backgroundSize: "16px 16px",
              }}
            />
            <div className="absolute -right-4 -top-4 opacity-15 group-hover:scale-110 transition-transform duration-500 pointer-events-none">
              <Wallet className="w-24 h-24" />
            </div>
            <CardContent className="relative z-10 p-4 sm:p-5 flex flex-col justify-between h-full min-h-[116px] sm:min-h-[124px]">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold opacity-90 tracking-widest uppercase">Saldo Tersedia</p>
                  <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-sm">
                    Siap Tarik
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-xs font-semibold opacity-90">Rp</span>
                  <p className="text-2xl sm:text-[26px] font-black tracking-tight tabular-nums leading-none">
                    {availableBalance.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
              <p className="text-[10px] font-medium opacity-85 mt-3">
                Dapat ditarik ke rekening bank atau e-wallet kapan saja.
              </p>
            </CardContent>
          </Card>

          <Card className="border border-border/80 dark:border-white/10 shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden relative">
            <CardContent className="p-3.5 sm:p-5 flex flex-col justify-between h-full min-h-[108px] sm:min-h-[124px]">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[9.5px] sm:text-[10px] font-bold text-muted-foreground tracking-wider sm:tracking-widest uppercase truncate">
                    Saldo Tertahan
                  </p>
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                    <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  </div>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-[11px] sm:text-xs font-semibold text-muted-foreground">Rp</span>
                  <p className="text-base sm:text-2xl font-black tracking-tight text-[#212121] dark:text-white tabular-nums leading-none truncate">
                    {pendingBalance.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
              <p className="text-[9.5px] sm:text-[10px] font-medium text-muted-foreground mt-2.5 sm:mt-3 leading-snug line-clamp-2">
                {settlementProfile.tier === "ADMIN"
                  ? "Bebas masa tahan — langsung cair."
                  : `Tahan H+${SETTLEMENT_DAYS} (${settlementProfile.shortLabel}).`}
              </p>
            </CardContent>
          </Card>

          <Card className="border border-border/80 dark:border-white/10 shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden relative">
            <CardContent className="p-3.5 sm:p-5 flex flex-col justify-between h-full min-h-[108px] sm:min-h-[124px]">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[9.5px] sm:text-[10px] font-bold text-muted-foreground tracking-wider sm:tracking-widest uppercase truncate">
                    Total Penarikan
                  </p>
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#00AA5B]/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                    <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  </div>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-[11px] sm:text-xs font-semibold text-muted-foreground">Rp</span>
                  <p className="text-base sm:text-2xl font-black tracking-tight text-[#212121] dark:text-white tabular-nums leading-none truncate">
                    {totalWithdrawn.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
              <p className="text-[9.5px] sm:text-[10px] font-medium text-muted-foreground mt-2.5 sm:mt-3 leading-snug line-clamp-2">
                Akumulasi dana yang dicairkan.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Settlement Level & Risk Protection Banner */}
        <Card className="border border-border/80 dark:border-white/10 shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          <CardContent className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border",
                  settlementProfile.tier === "ADMIN"
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                    : settlementProfile.tier === "RESTRICTED"
                    ? "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25"
                    : settlementProfile.tier === "PRIORITY"
                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
                    : settlementProfile.tier === "EXPRESS"
                    ? "bg-emerald-500/10 text-[#00AA5B] border-emerald-500/20"
                    : settlementProfile.tier === "STANDARD"
                    ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                    : "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20"
                )}>
                  {settlementProfile.tier === "RESTRICTED" ? (
                    <ShieldAlert className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs sm:text-sm font-black text-foreground">
                      {settlementProfile.tier === "ADMIN"
                        ? "Admin Store • Bebas Settlement"
                        : `Settlement ${settlementProfile.shortLabel}`}
                    </h3>
                    <Badge className={cn(
                      "text-[10px] font-extrabold px-2 py-0.5 border",
                      settlementProfile.tier === "ADMIN"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30"
                        : settlementProfile.tier === "RESTRICTED"
                        ? "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25"
                        : "bg-[#00AA5B]/10 text-[#00AA5B] border-[#00AA5B]/20"
                    )}>
                      {settlementProfile.tier === "ADMIN" ? "Instan (Bebas Level)" : `H+${settlementProfile.days}`}
                    </Badge>
                    {settlementProfile.tier !== "ADMIN" && settlementProfile.hasSubscriptionBoost && (
                      <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 text-[10px] font-bold px-2 py-0.5">
                        Akselerasi Subscription Aktif
                      </Badge>
                    )}
                    {settlementProfile.isRestricted && (
                      <Badge className="bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25 text-[10px] font-bold px-2 py-0.5">
                        Pengawasan Risiko
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {settlementProfile.tier === "ADMIN"
                      ? "Toko resmi Administrator Platform — dikecualikan dari tier settlement & batas penarikan harian."
                      : settlementProfile.dailyWithdrawLimit !== null
                      ? `Limit penarikan harian: Rp ${settlementProfile.dailyWithdrawLimit.toLocaleString("id-ID")}/hari • Mengikuti siklus kliring Xendit.`
                      : "Limit penarikan prioritas tanpa batas harian • Mengikuti siklus kliring Xendit."}
                  </p>
                </div>
              </div>

              <Button asChild variant="outline" size="sm" className="h-8 rounded-xl text-[11px] font-bold border-border shrink-0 self-start sm:self-center">
                <Link href="/terms?tab=settlement">
                  Settlement Policy <ExternalLink className="w-3 h-3 ml-1.5" />
                </Link>
              </Button>
            </div>

            {/* Metrik & Progress ke Level Berikutnya (disembunyikan untuk Admin Store) */}
            {settlementProfile.tier !== "ADMIN" && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-border/50">
                  <div className="rounded-xl bg-[#F8FAFC] dark:bg-white/[0.03] border border-border/50 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground font-medium">Pembeli Unik</p>
                    <p className="text-xs font-black text-foreground mt-0.5 tabular-nums">
                      {settlementProfile.metrics.uniqueCompletedOrders}
                      {settlementProfile.nextLevel ? ` / ${settlementProfile.nextLevel.requiredUniqueOrders}` : ""}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] dark:bg-white/[0.03] border border-border/50 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground font-medium">Usia Toko</p>
                    <p className="text-xs font-black text-foreground mt-0.5 tabular-nums">
                      {settlementProfile.metrics.shopAgeDays} hari
                      {settlementProfile.nextLevel ? ` / ${settlementProfile.nextLevel.requiredAgeDays} hr` : ""}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] dark:bg-white/[0.03] border border-border/50 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground font-medium">Rating Toko</p>
                    <p className="text-xs font-black text-foreground mt-0.5 tabular-nums">
                      ★ {settlementProfile.metrics.averageRating.toFixed(1)}
                      {settlementProfile.nextLevel ? ` (min ${settlementProfile.nextLevel.requiredRating})` : ""}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] dark:bg-white/[0.03] border border-border/50 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground font-medium">Rasio Komplain</p>
                    <p className={cn(
                      "text-xs font-black mt-0.5 tabular-nums",
                      settlementProfile.metrics.disputeRatePercent >= 5 ? "text-red-600" : "text-[#00AA5B]"
                    )}>
                      {settlementProfile.metrics.disputeRatePercent}%
                      {settlementProfile.nextLevel ? ` (< ${settlementProfile.nextLevel.maxDisputeRate}%)` : ""}
                    </p>
                  </div>
                </div>

                {settlementProfile.nextLevel && (
                  <p className="text-[10.5px] text-muted-foreground">
                    Target berikutnya: <strong className="text-foreground">{settlementProfile.nextLevel.targetLabel} (H+{settlementProfile.nextLevel.targetDays})</strong>
                    {settlementProfile.nextLevel.requiresOfficialPartner
                      ? " — khusus Official Store dengan kurasi manual tim MarketPointID."
                      : " — otomatis naik setelah seluruh syarat reputasi terpenuhi."}
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Transaction History Section */}
        <Card className="border border-border/80 dark:border-white/10 shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#1A1A1A]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-extrabold flex items-center gap-2 text-[#212121] dark:text-white">
                  Riwayat Transaksi & Arus Kas
                  <Badge variant="secondary" className="bg-[#00AA5B]/10 text-[#00AA5B] border-none text-[9.5px] font-bold">
                    {filteredTransactions.length}
                  </Badge>
                </CardTitle>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Cari invoice, produk, atau bank..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-9 pl-9 rounded-xl border-border dark:border-white/10 text-xs w-full sm:w-[220px] bg-white dark:bg-[#141414]"
                  />
                </div>
                <div className="grid grid-cols-2 sm:flex items-center gap-2">
                  <Select value={typeFilter} onValueChange={setTypeFilter}>
                    <SelectTrigger className="h-9 rounded-xl border-border dark:border-white/10 text-[11px] font-bold w-full sm:w-[125px] bg-white dark:bg-[#141414]">
                      <Filter className="w-3 h-3 mr-1 shrink-0" />
                      <SelectValue placeholder="Tipe" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border">
                      <SelectItem value="all" className="text-xs font-semibold">Semua Tipe</SelectItem>
                      <SelectItem value="SALES" className="text-xs font-semibold">Penjualan</SelectItem>
                      <SelectItem value="WITHDRAWAL" className="text-xs font-semibold">Penarikan</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-9 rounded-xl border-border dark:border-white/10 text-[11px] font-bold w-full sm:w-[140px] bg-white dark:bg-[#141414]">
                      <Clock className="w-3 h-3 mr-1 shrink-0" />
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border">
                      <SelectItem value="all" className="text-xs font-semibold">Semua Status</SelectItem>
                      <SelectItem value="SUCCESS" className="text-xs font-semibold">Tersedia (Cair)</SelectItem>
                      <SelectItem value="HOLD_3D" className="text-xs font-semibold">Tertahan (H+{SETTLEMENT_DAYS})</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </CardHeader>

          {/* Mobile Card List (No horizontal scroll needed on phone) */}
          <div className="md:hidden divide-y divide-border/50 dark:divide-white/10">
            {transLoading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20 w-full rounded-xl" />
                ))}
              </div>
            ) : filteredTransactions && filteredTransactions.length > 0 ? (
              filteredTransactions.map((t: any) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTx(t);
                    setDetailOpen(true);
                  }}
                  className="w-full text-left p-3.5 hover:bg-slate-50/70 dark:hover:bg-[#1A1A1A] transition-colors flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className={cn(
                      "h-9 w-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5",
                      t.type === "SALES" ? "bg-[#00AA5B]/10 text-[#00AA5B]" : "bg-orange-500/10 text-orange-500"
                    )}>
                      {t.type === "SALES" ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-bold text-[#212121] dark:text-white line-clamp-1">
                        {t.productTitle || t.description}
                      </p>
                      <p className="text-[10.5px] text-muted-foreground truncate">
                        {t.type === "SALES" ? `${t.buyerName} • ${t.paymentMethod || "QRIS"}` : `${t.buyerName} • ${t.paymentMethod}`}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[9.5px] text-muted-foreground">
                          {t.timestamp?.seconds
                            ? new Date(t.timestamp.seconds * 1000).toLocaleDateString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
                            : "Baru saja"}
                        </span>
                        <span className="text-muted-foreground/40">•</span>
                        <span className={cn(
                          "text-[9.5px] font-bold",
                          t.status === "SUCCESS"
                            ? "text-[#00AA5B]"
                            : t.status === "HOLD_3D" || t.status === "PENDING_SETTLEMENT"
                            ? "text-amber-600 dark:text-amber-400"
                            : t.status === "PENDING"
                            ? "text-orange-500"
                            : "text-rose-500"
                        )}>
                          {t.status === "SUCCESS"
                            ? t.type === "WITHDRAWAL" ? "Selesai" : "Cair"
                            : t.status === "HOLD_3D" || t.status === "PENDING_SETTLEMENT"
                            ? `Tertahan H+${SETTLEMENT_DAYS}`
                            : t.status === "PENDING"
                            ? "Menunggu Transfer"
                            : "Ditolak"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end shrink-0 gap-1">
                    <span className={cn(
                      "text-xs font-black tabular-nums whitespace-nowrap",
                      t.type === "SALES" ? "text-[#00AA5B]" : "text-[#212121] dark:text-white"
                    )}>
                      {t.type === "SALES" ? "+" : "-"}Rp {Number(t.amount || 0).toLocaleString("id-ID")}
                    </span>
                    <span className="text-[9.5px] font-semibold text-muted-foreground inline-flex items-center gap-0.5">
                      Rincian <Eye className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </button>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <div className="w-12 h-12 bg-muted/30 rounded-2xl flex items-center justify-center mb-3 border border-border/50">
                  <Wallet className="w-6 h-6 text-muted-foreground opacity-40" />
                </div>
                <h3 className="text-xs font-bold text-[#212121] dark:text-white">Tidak ada transaksi yang cocok</h3>
                <p className="text-[11px] text-muted-foreground max-w-[240px] mt-1">
                  Coba ubah kata kunci pencarian atau filter tipe dan status transaksi Anda.
                </p>
              </div>
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <Table className="w-full whitespace-nowrap min-w-[760px]">
              <TableHeader className="bg-[#F8FAFC]">
                <TableRow className="border-b border-border hover:bg-transparent">
                  <TableHead className="text-[10px] font-black text-muted-foreground uppercase h-10 px-4 whitespace-nowrap">Waktu & Invoice</TableHead>
                  <TableHead className="text-[10px] font-black text-muted-foreground uppercase h-10 px-4 whitespace-nowrap">Rincian Transaksi</TableHead>
                  <TableHead className="text-[10px] font-black text-muted-foreground uppercase h-10 px-4 text-center whitespace-nowrap">Metode</TableHead>
                  <TableHead className="text-[10px] font-black text-muted-foreground uppercase h-10 px-4 whitespace-nowrap">Status Settlement</TableHead>
                  <TableHead className="text-[10px] font-black text-muted-foreground uppercase h-10 text-right px-4 whitespace-nowrap">Saldo Bersih (Net)</TableHead>
                  <TableHead className="text-[10px] font-black text-muted-foreground uppercase h-10 text-right px-4 whitespace-nowrap">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transLoading ? (
                  [1, 2, 3].map((i) => (
                    <TableRow key={i} className="border-b border-border/50">
                      <TableCell className="px-4 py-3.5 whitespace-nowrap"><Skeleton className="h-4 w-24" /></TableCell>
                      <TableCell className="px-4 py-3.5 whitespace-nowrap"><Skeleton className="h-4 w-44" /></TableCell>
                      <TableCell className="px-4 py-3.5 whitespace-nowrap"><Skeleton className="h-4 w-16 mx-auto" /></TableCell>
                      <TableCell className="px-4 py-3.5 whitespace-nowrap"><Skeleton className="h-4 w-28" /></TableCell>
                      <TableCell className="px-4 py-3.5 whitespace-nowrap"><Skeleton className="h-4 w-20 ml-auto" /></TableCell>
                      <TableCell className="px-4 py-3.5 whitespace-nowrap"><Skeleton className="h-4 w-14 ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : filteredTransactions && filteredTransactions.length > 0 ? (
                  filteredTransactions.map((t: any) => (
                    <TableRow key={t.id} className="border-b border-border/50 hover:bg-[#F8FAFC]/50 transition-colors">
                      {/* 1. Waktu & Invoice */}
                      <TableCell className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[11px] font-bold text-[#2E3137]">
                            {t.timestamp?.seconds
                              ? new Date(t.timestamp.seconds * 1000).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
                              : "Baru saja"}
                          </span>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[9.5px] text-muted-foreground font-mono font-semibold">
                              #{t.invoiceNumber || t.id.substring(0, 8)}
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigator.clipboard.writeText(t.invoiceNumber || t.id);
                                toast({ title: "Disalin", description: "Nomor invoice berhasil disalin ke clipboard." });
                              }}
                              className="text-muted-foreground/60 hover:text-foreground transition-colors"
                              title="Salin Invoice"
                            >
                              <Copy className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                      </TableCell>

                      {/* 2. Rincian Transaksi */}
                      <TableCell className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "h-8 w-8 rounded-lg flex items-center justify-center shrink-0",
                            t.type === 'SALES' ? "bg-[#00AA5B]/10 text-[#00AA5B]" : "bg-orange-500/10 text-orange-600"
                          )}>
                            {t.type === 'SALES' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                          </div>
                          <div className="flex flex-col gap-0.5 max-w-[260px]">
                            <span className="text-xs font-bold text-[#2E3137] truncate">
                              {t.productTitle || t.description}
                            </span>
                            <span className="text-[10px] text-muted-foreground truncate">
                              {t.type === 'SALES' ? (
                                <>Pembeli: <strong className="font-semibold text-foreground/80">{t.buyerName}</strong> {t.quantity ? `(x${t.quantity})` : ""}</>
                              ) : (
                                "Penarikan Dana ke Rekening"
                              )}
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      {/* 3. Metode Pembayaran */}
                      <TableCell className="py-3.5 px-4 text-center whitespace-nowrap">
                        <Badge variant="outline" className="text-[9.5px] font-semibold px-2 py-0.5 bg-slate-50 border-slate-200 text-slate-700">
                          {t.paymentMethod || "QRIS"}
                        </Badge>
                      </TableCell>

                      {/* 4. Status Settlement */}
                      <TableCell className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          {t.status === 'SUCCESS' ? (
                            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#00AA5B]/10 text-[#00AA5B] whitespace-nowrap w-fit">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              <span className="text-[9px] font-black uppercase">Tersedia (Cair)</span>
                            </div>
                          ) : t.status === 'HOLD_3D' || t.status === 'PENDING_SETTLEMENT' ? (
                            <div className="flex flex-col">
                              <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 whitespace-nowrap w-fit">
                                <Clock className="w-2.5 h-2.5" />
                                <span className="text-[9px] font-black uppercase">Tertahan (H+{SETTLEMENT_DAYS})</span>
                              </div>
                              {t.settlementDate && (
                                <span className="text-[8.5px] text-muted-foreground mt-0.5 font-medium whitespace-nowrap">
                                  Cair: {new Date(t.settlementDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                                </span>
                              )}
                            </div>
                          ) : t.status === 'PENDING' ? (
                            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-600 whitespace-nowrap w-fit">
                              <Clock className="w-2.5 h-2.5" />
                              <span className="text-[9px] font-black uppercase">Proses</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 whitespace-nowrap w-fit">
                              <AlertCircle className="w-2.5 h-2.5" />
                              <span className="text-[9px] font-black uppercase">Gagal</span>
                            </div>
                          )}
                        </div>
                      </TableCell>

                      {/* 5. Saldo Bersih Masuk Toko */}
                      <TableCell className="text-right py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-end gap-0.5">
                          {(Number(t.discountAmount || 0) > 0 || Number(t.platformFee || 0) > 0) && (
                            <div className="flex items-center gap-1.5 text-[9px] text-muted-foreground font-medium">
                              <span className="line-through">Rp {Number(t.grossAmount).toLocaleString('id-ID')}</span>
                              {Number(t.discountAmount || 0) > 0 && (
                                <span className="text-red-500 font-bold">-Rp {Number(t.discountAmount).toLocaleString('id-ID')}</span>
                              )}
                              {Number(t.platformFee || 0) > 0 && (
                                <span className="text-amber-600 font-semibold" title={`Komisi Platform: ${t.platformFeeRate || 0}%`}>
                                  -Fee: Rp {Number(t.platformFee).toLocaleString('id-ID')}
                                </span>
                              )}
                            </div>
                          )}
                          <span className={cn(
                            "text-xs font-black tracking-tight",
                            t.type === 'SALES' ? "text-[#00AA5B]" : "text-[#2E3137]"
                          )}>
                            {t.type === 'SALES' ? '+' : '-'} Rp {Number(t.amount || 0).toLocaleString('id-ID')}
                          </span>
                        </div>
                      </TableCell>

                      {/* 6. Aksi */}
                      <TableCell className="text-right py-3.5 px-4 whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedTx(t);
                            setDetailOpen(true);
                          }}
                          className="h-7 px-2.5 rounded-lg text-[10px] font-bold border-border hover:bg-[#00AA5B] hover:text-white hover:border-[#00AA5B] transition-all gap-1"
                          title="Lihat Rincian Transaksi"
                        >
                          <Eye className="w-3 h-3" />
                          Rincian
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="h-64 text-center">
                      <div className="flex flex-col items-center justify-center py-12">
                        <div className="w-16 h-16 bg-muted/20 rounded-2xl flex items-center justify-center mb-4 border border-border/50">
                          <Wallet className="w-8 h-8 text-muted-foreground opacity-20" />
                        </div>
                        <h3 className="text-xs font-bold text-[#212121]">Tidak ada transaksi yang cocok</h3>
                        <p className="text-[10px] text-muted-foreground max-w-[240px] mt-1.5 font-medium">
                          Coba ubah kata kunci pencarian atau filter tipe dan status transaksi Anda.
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Card>

        {/* Modal Dialog Rincian Lengkap Transaksi */}
        <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
          <DialogContent className="max-w-lg w-[calc(100%-24px)] max-h-[90dvh] rounded-2xl p-0 overflow-hidden flex flex-col bg-white dark:bg-[#0A0A0A] border-border dark:border-white/10 shadow-2xl">
            {/* Pinned Header */}
            <DialogHeader className="px-4 pt-4 pb-3 sm:px-5 sm:pt-5 sm:pb-4 border-b border-border/60 dark:border-white/10 shrink-0 text-left">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3 pr-7">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className={cn(
                    "w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border",
                    selectedTx?.type === "SALES"
                      ? "bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] border-emerald-200/70 dark:border-emerald-500/20"
                      : "bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-200/70 dark:border-orange-500/20"
                  )}>
                    {selectedTx?.type === "SALES" ? <ArrowDownLeft className="w-4 h-4 sm:w-5 sm:h-5" /> : <ArrowUpRight className="w-4 h-4 sm:w-5 sm:h-5" />}
                  </div>
                  <div className="min-w-0">
                    <DialogTitle className="text-sm sm:text-[15px] font-bold text-[#212121] dark:text-white leading-tight">
                      {selectedTx?.type === "SALES" ? "Rincian Penjualan Toko" : "Rincian Penarikan Dana"}
                    </DialogTitle>
                    <DialogDescription asChild>
                      <div className="flex items-center gap-1 mt-0.5 sm:mt-1 min-w-0">
                        <span className="text-[10.5px] sm:text-[11px] text-muted-foreground font-mono truncate">
                          #{selectedTx?.invoiceNumber || selectedTx?.id}
                        </span>
                        {(selectedTx?.invoiceNumber || selectedTx?.id) && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(String(selectedTx.invoiceNumber || selectedTx.id));
                              toast({
                                title: "ID Transaksi Disalin",
                                description: `#${selectedTx.invoiceNumber || selectedTx.id}`,
                              });
                            }}
                            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors shrink-0"
                            title="Salin ID Transaksi"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </DialogDescription>
                  </div>
                </div>

                <Badge className={cn(
                  "border text-[10px] font-bold px-2.5 py-0.5 sm:py-1 rounded-full shrink-0 w-fit",
                  selectedTx?.status === "SUCCESS"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                    : selectedTx?.status === "FAILED"
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                    : selectedTx?.status === "HOLD_3D" || selectedTx?.status === "PENDING_SETTLEMENT"
                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25"
                    : "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20"
                )}>
                  {selectedTx?.status === "SUCCESS"
                    ? selectedTx?.type === "WITHDRAWAL" ? "Selesai" : "Tersedia (Cair)"
                    : selectedTx?.status === "FAILED"
                    ? "Ditolak"
                    : selectedTx?.status === "HOLD_3D" || selectedTx?.status === "PENDING_SETTLEMENT"
                    ? `Tertahan (H+${SETTLEMENT_DAYS})`
                    : "Diproses"}
                </Badge>
              </div>
            </DialogHeader>

            {/* Scrollable Body */}
            {selectedTx && (
              <div className="overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4 space-y-3.5 sm:space-y-4 text-[11px] sm:text-xs flex-1">
                {/* 1. Ringkasan Saldo Bersih */}
                <div className={cn(
                  "rounded-2xl p-3.5 sm:p-4 border flex flex-wrap items-center justify-between gap-2.5 sm:gap-3",
                  selectedTx.type === "SALES"
                    ? "bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 dark:from-emerald-500/10 dark:via-[#16191D] dark:to-emerald-500/5 border-emerald-200/70 dark:border-emerald-500/20"
                    : "bg-slate-50/90 dark:bg-white/[0.03] border-border/60 dark:border-white/10"
                )}>
                  <div className="space-y-1 min-w-0">
                    <p className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {selectedTx.type === "SALES" ? "Saldo Bersih Masuk Toko" : "Total Penarikan Dana"}
                    </p>
                    <p className={cn(
                      "text-xl sm:text-2xl font-black tracking-tight tabular-nums leading-none",
                      selectedTx.type === "SALES" ? "text-[#00AA5B]" : "text-[#212121] dark:text-white"
                    )}>
                      {selectedTx.type === "SALES" ? "+" : "-"}Rp {Number(selectedTx.amount || 0).toLocaleString("id-ID")}
                    </p>
                  </div>
                  <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[9.5px] sm:text-[10px] font-bold bg-white/80 dark:bg-white/10 border border-border/60 dark:border-white/10 text-[#2E3137] dark:text-slate-200">
                      Tier {(selectedTx.shopTier || "free").toUpperCase()}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-medium">
                      {selectedTx.type === "WITHDRAWAL"
                        ? selectedTx.paymentMethod || "Transfer Bank"
                        : `${selectedTx.quantity || 1} Item • ${selectedTx.paymentMethod || "QRIS"}`}
                    </span>
                  </div>
                </div>

                {/* 2. Informasi Item Produk / Rekening Penarikan */}
                <div className="rounded-xl border border-border/60 dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.02] p-3.5 space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {selectedTx.type === "WITHDRAWAL" ? "Detail Rekening Tujuan" : "Produk & Pesanan"}
                  </p>
                  <div className="flex items-start gap-3 min-w-0">
                    {selectedTx.productImage ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={selectedTx.productImage}
                        alt={selectedTx.productTitle || "Produk"}
                        className="w-11 h-11 rounded-xl object-cover border border-border/60 dark:border-white/10 shrink-0 bg-white"
                      />
                    ) : (
                      <div className={cn(
                        "w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border",
                        selectedTx.type === "WITHDRAWAL"
                          ? "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20"
                          : "bg-emerald-500/10 text-[#00AA5B] border-emerald-500/20"
                      )}>
                        {selectedTx.type === "WITHDRAWAL" ? <CreditCard className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-bold text-[#212121] dark:text-white text-xs leading-snug break-words [overflow-wrap:anywhere]">
                        {selectedTx.productTitle}
                      </p>
                      {selectedTx.type === "SALES" ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {selectedTx.variant && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                              Varian: {selectedTx.variant}
                            </span>
                          )}
                          {selectedTx.isFlashSale && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                              ⚡ Flash Sale
                            </span>
                          )}
                          <span className="text-[11px] text-muted-foreground font-medium">
                            {selectedTx.quantity || 1}x @ Rp {Number(selectedTx.unitPrice || selectedTx.grossAmount || 0).toLocaleString("id-ID")}
                          </span>
                        </div>
                      ) : (
                        <p className="text-[11px] text-muted-foreground font-medium">
                          {selectedTx.buyerName}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Grid Detail Pelanggan & Transaksi */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-border/50 dark:border-white/10">
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted-foreground font-medium">
                        {selectedTx.type === "WITHDRAWAL" ? "Penerima" : "Pembeli"}
                      </p>
                      <p className="font-semibold text-[#2E3137] dark:text-slate-100 truncate mt-0.5">
                        {selectedTx.buyerName || "-"}
                      </p>
                      {selectedTx.buyerEmail && (
                        <p className="text-[10px] text-muted-foreground truncate">{selectedTx.buyerEmail}</p>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted-foreground font-medium">
                        {selectedTx.type === "WITHDRAWAL" ? "Bank / E-Wallet" : "Metode Pembayaran"}
                      </p>
                      <p className="font-semibold text-[#2E3137] dark:text-slate-100 truncate mt-0.5">
                        {selectedTx.paymentMethod || "QRIS"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted-foreground font-medium">
                        {selectedTx.type === "WITHDRAWAL" ? "Waktu Pengajuan" : "Waktu Transaksi"}
                      </p>
                      <p className="font-semibold text-[#2E3137] dark:text-slate-100 mt-0.5">
                        {selectedTx.timestamp?.seconds
                          ? new Date(selectedTx.timestamp.seconds * 1000).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })
                          : "Baru saja"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted-foreground font-medium">
                        {selectedTx.type === "WITHDRAWAL" ? "Status Transfer" : "Estimasi Cair"}
                      </p>
                      <p className="font-semibold text-[#2E3137] dark:text-slate-100 mt-0.5">
                        {selectedTx.type === "WITHDRAWAL"
                          ? selectedTx.status === "SUCCESS"
                            ? "Sudah Ditransfer"
                            : selectedTx.status === "FAILED"
                            ? "Ditolak (Saldo Dikembalikan)"
                            : "Menunggu Transfer Admin"
                          : selectedTx.status === "SUCCESS"
                          ? "Sudah Cair"
                          : selectedTx.settlementDate
                          ? new Date(selectedTx.settlementDate).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })
                          : `H+${SETTLEMENT_DAYS} Hari`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3. Rincian Arus Kas Toko */}
                <div className="rounded-xl border border-border/60 dark:border-white/10 p-3.5 space-y-2.5 bg-white dark:bg-white/[0.02]">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                    {selectedTx.type === "WITHDRAWAL" ? "Rincian Penarikan Dana" : "Rincian Arus Kas Toko"}
                  </p>

                  {selectedTx.type === "WITHDRAWAL" ? (
                    <div className="space-y-2">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-muted-foreground text-[11px]">Nominal Penarikan</span>
                        <span className="font-semibold text-[#212121] dark:text-white tabular-nums">
                          Rp {Number(selectedTx.amount || 0).toLocaleString("id-ID")}
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-2 text-emerald-600 dark:text-emerald-400">
                        <span className="text-[11px]">Biaya Transfer Admin</span>
                        <span className="font-semibold">Rp 0 (Gratis)</span>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Info Harga Normal vs Flash Sale (transparan, tidak memotong ganda) */}
                      {selectedTx.isFlashSale && Number(selectedTx.flashSaleDiscount || 0) > 0 && (
                        <div className="rounded-lg bg-rose-500/[0.06] dark:bg-rose-500/10 border border-rose-500/15 px-3 py-2 space-y-1">
                          <div className="flex justify-between items-center text-[11px] text-muted-foreground">
                            <span>Harga Normal Sebelum Flash Sale</span>
                            <span className="line-through tabular-nums">
                              Rp {(Number(selectedTx.grossAmount || 0) + Number(selectedTx.flashSaleDiscount || 0)).toLocaleString("id-ID")}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-[11px] text-rose-600 dark:text-rose-400">
                            <span className="font-medium">Potongan Flash Sale (sudah termasuk di subtotal)</span>
                            <span className="font-bold tabular-nums">
                              -Rp {Number(selectedTx.flashSaleDiscount).toLocaleString("id-ID")}
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex justify-between items-center gap-2">
                          <span className="text-muted-foreground text-[11px]">
                            Subtotal Penjualan ({selectedTx.quantity || 1}x)
                          </span>
                          <span className="font-semibold text-[#212121] dark:text-white tabular-nums">
                            Rp {Number(selectedTx.grossAmount || selectedTx.amount || 0).toLocaleString("id-ID")}
                          </span>
                        </div>

                        {Number(selectedTx.discountAmount || 0) > 0 && (
                          <div className="flex justify-between items-center gap-2 text-red-600 dark:text-red-400">
                            <span className="text-[11px] flex items-center gap-1.5">
                              Potongan Voucher Toko
                              {selectedTx.voucherCode && (
                                <span className="px-1.5 py-0.5 rounded bg-red-500/10 font-mono text-[9.5px] font-bold">
                                  {selectedTx.voucherCode}
                                </span>
                              )}
                            </span>
                            <span className="font-semibold tabular-nums">
                              -Rp {Number(selectedTx.discountAmount).toLocaleString("id-ID")}
                            </span>
                          </div>
                        )}

                        {Number(selectedTx.platformFee || 0) > 0 ? (
                          <div className="flex justify-between items-center gap-2 text-amber-700 dark:text-amber-400">
                            <span className="text-[11px]">
                              Biaya Layanan Platform ({selectedTx.platformFeeRate ?? 0}% • {(selectedTx.shopTier || "free").toUpperCase()})
                            </span>
                            <span className="font-semibold tabular-nums">
                              -Rp {Number(selectedTx.platformFee).toLocaleString("id-ID")}
                            </span>
                          </div>
                        ) : (
                          <div className="flex justify-between items-center gap-2 text-emerald-600 dark:text-emerald-400">
                            <span className="text-[11px]">
                              Biaya Layanan Platform ({(selectedTx.shopTier || "free").toUpperCase()} • 0%)
                            </span>
                            <span className="font-semibold">Rp 0 (Bebas Komisi)</span>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="flex justify-between items-center pt-2.5 border-t border-dashed border-border dark:border-white/15 font-black text-sm">
                    <span className="text-[#212121] dark:text-white">
                      {selectedTx.type === "WITHDRAWAL" ? "Total Dana Ditarik" : "Saldo Bersih Toko (Net)"}
                    </span>
                    <span className={cn(
                      "tabular-nums",
                      selectedTx.type === "SALES" ? "text-[#00AA5B]" : "text-[#212121] dark:text-white"
                    )}>
                      {selectedTx.type === "SALES" ? "+" : "-"}Rp {Number(selectedTx.amount || 0).toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>

                {/* 4. Status Settlement / Status Penarikan */}
                {selectedTx.type === "WITHDRAWAL" ? (
                  <div className={cn(
                    "rounded-xl p-3.5 border",
                    selectedTx.status === "SUCCESS"
                      ? "bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-900 dark:text-emerald-200"
                      : selectedTx.status === "FAILED"
                      ? "bg-rose-50/70 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25 text-rose-900 dark:text-rose-200"
                      : "bg-amber-50/70 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/25 text-amber-900 dark:text-amber-200"
                  )}>
                    <div className="flex items-start gap-2.5">
                      {selectedTx.status === "SUCCESS" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : selectedTx.status === "FAILED" ? (
                        <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1 text-[11px] min-w-0">
                        <p className="font-bold">
                          {selectedTx.status === "SUCCESS"
                            ? "Dana Berhasil Ditransfer"
                            : selectedTx.status === "FAILED"
                            ? "Penarikan Ditolak & Saldo Dikembalikan"
                            : "Menunggu Proses Transfer Admin"}
                        </p>
                        <p className="text-[10.5px] leading-relaxed opacity-90">
                          {selectedTx.adminNote
                            ? `Catatan Admin: ${selectedTx.adminNote}`
                            : selectedTx.status === "SUCCESS"
                            ? "Dana penarikan telah selesai ditransfer ke rekening tujuan Anda."
                            : selectedTx.status === "FAILED"
                            ? "Pengajuan penarikan ditolak dan saldo telah otomatis dikembalikan ke Saldo Tersedia toko."
                            : "Tim Finance MarketPointID sedang memverifikasi dan memproses transfer manual ke rekening tujuan Anda."}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={cn(
                    "rounded-xl p-3.5 border",
                    selectedTx.status === "HOLD_3D" || selectedTx.status === "PENDING_SETTLEMENT"
                      ? "bg-amber-50/70 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/25 text-amber-900 dark:text-amber-200"
                      : "bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-900 dark:text-emerald-200"
                  )}>
                    <div className="flex items-start gap-2.5">
                      {selectedTx.status === "HOLD_3D" || selectedTx.status === "PENDING_SETTLEMENT" ? (
                        <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1 text-[11px] min-w-0">
                        <p className="font-bold">
                          {selectedTx.status === "HOLD_3D" || selectedTx.status === "PENDING_SETTLEMENT"
                            ? `Saldo Dalam Masa Settlement (H+${SETTLEMENT_DAYS} • ${settlementProfile.label})`
                            : "Dana Sudah Tersedia di Saldo Aktif"}
                        </p>
                        <p className="text-[10.5px] leading-relaxed opacity-90">
                          {selectedTx.status === "HOLD_3D" || selectedTx.status === "PENDING_SETTLEMENT"
                            ? `Dana hasil penjualan diamankan sementara selama ${SETTLEMENT_DAYS} hari sesuai level reputasi toko & siklus kliring Xendit. Otomatis cair ke saldo aktif pada ${selectedTx.settlementDate ? new Date(selectedTx.settlementDate).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : `H+${SETTLEMENT_DAYS}`}.`
                            : "Dana hasil transaksi ini telah selesai melewati masa settlement dan dapat Anda tarik kapan saja ke rekening atau e-wallet."}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Pinned Footer */}
            <DialogFooter className="flex flex-row justify-end items-center gap-2 px-5 py-3.5 border-t border-border/60 dark:border-white/10 bg-[#F8FAFC]/80 dark:bg-white/[0.02] shrink-0">
              <Button
                onClick={() => setDetailOpen(false)}
                className="h-9 px-5 rounded-xl bg-[#00AA5B] hover:bg-[#009950] text-white font-bold text-xs"
              >
                Tutup
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      </div>
    </main>
  );
}
