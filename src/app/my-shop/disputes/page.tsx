"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { doc } from "firebase/firestore";
import { useMerchantShop } from "@/context/merchant-context";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  ShieldAlert,
  Search,
  MessageSquare,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Package,
  User,
  ExternalLink,
  RefreshCw,
  Send,
  Scale,
  ChevronRight,
  Loader2,
  FileText,
  AlertCircle,
  Eye,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

// ─── Types ────────────────────────────────────────────────────────────────────
type DisputeStatus =
  | "OPEN"
  | "SELLER_RESPONDED"
  | "ADMIN_REVIEW"
  | "RESOLVED"
  | "REJECTED"
  | "CANCELLED";

interface DisputeRecord {
  id: string;
  transactionId: string;
  invoiceNumber: string;
  buyerId: string;
  buyerName?: string | null;
  buyerEmail?: string | null;
  sellerId: string;
  productTitle?: string | null;
  productImage?: string | null;
  totalAmount: number;
  reason: string;
  description: string;
  evidenceUrls: string[];
  status: DisputeStatus;
  sellerResponse?: string | null;
  sellerRespondedAt?: string | null;
  adminNote?: string | null;
  resolution?: string | null;
  refundAmount?: number | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const REASON_LABELS: Record<string, string> = {
  not_received: "Produk tidak diterima",
  not_as_described: "Tidak sesuai deskripsi",
  invalid_license: "Lisensi / kunci tidak valid",
  corrupted_file: "File rusak / tidak lengkap",
  wrong_item: "Item salah / berbeda",
  refund_request: "Permintaan pengembalian dana",
  other: "Alasan lainnya",
};

const STATUS_CONFIG: Record<
  DisputeStatus,
  { label: string; color: string; bg: string; icon: React.ReactNode }
> = {
  OPEN: {
    label: "Perlu Direspon",
    color: "text-orange-700 dark:text-orange-400",
    bg: "bg-orange-50 dark:bg-orange-500/10 border-orange-200/80 dark:border-orange-500/20",
    icon: <AlertTriangle className="w-3 h-3" />,
  },
  SELLER_RESPONDED: {
    label: "Sudah Direspon",
    color: "text-blue-700 dark:text-blue-400",
    bg: "bg-blue-50 dark:bg-blue-500/10 border-blue-200/80 dark:border-blue-500/20",
    icon: <MessageSquare className="w-3 h-3" />,
  },
  ADMIN_REVIEW: {
    label: "Ditinjau Admin",
    color: "text-purple-700 dark:text-purple-400",
    bg: "bg-purple-50 dark:bg-purple-500/10 border-purple-200/80 dark:border-purple-500/20",
    icon: <Scale className="w-3 h-3" />,
  },
  RESOLVED: {
    label: "Selesai",
    color: "text-emerald-700 dark:text-emerald-400",
    bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/20",
    icon: <CheckCircle2 className="w-3 h-3" />,
  },
  REJECTED: {
    label: "Ditolak",
    color: "text-neutral-700 dark:text-neutral-400",
    bg: "bg-neutral-100 dark:bg-white/[0.06] border-neutral-200 dark:border-white/[0.08]",
    icon: <XCircle className="w-3 h-3" />,
  },
  CANCELLED: {
    label: "Dibatalkan",
    color: "text-neutral-500 dark:text-neutral-400",
    bg: "bg-neutral-100 dark:bg-white/[0.06] border-neutral-200 dark:border-white/[0.08]",
    icon: <XCircle className="w-3 h-3" />,
  },
};

const QUICK_RESPONSES = [
  "Terima kasih telah menghubungi kami. Kami sudah menerima laporan Anda dan sedang meninjau kasus ini.",
  "Kami mohon maaf atas ketidaknyamanan ini. Produk yang Anda terima seharusnya berfungsi dengan baik. Bisakah Anda mengirimkan screenshot error yang Anda alami?",
  "Lisensi yang kami berikan sudah valid. Mohon pastikan Anda mengikuti panduan aktivasi yang terlampir di email pengiriman.",
  "Kami bersedia memberikan solusi terbaik. Mohon berikan detail lebih lanjut agar kami dapat memproses penyelesaian kasus ini.",
  "Kami setuju untuk memberikan penggantian/refund sesuai ketentuan platform. Proses ini akan ditinjau oleh tim admin.",
];

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function MerchantDisputePage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { shop, loading: shopLoading } = useMerchantShop();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);

  const [disputes, setDisputes] = useState<DisputeRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [activeTab, setActiveTab] = useState<"all" | "open" | "responded" | "resolved">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest">("newest");

  // Response Dialog
  const [selectedDispute, setSelectedDispute] = useState<DisputeRecord | null>(null);
  const [isResponseOpen, setIsResponseOpen] = useState(false);
  const [responseText, setResponseText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Detail Dialog
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailDispute, setDetailDispute] = useState<DisputeRecord | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchDisputes = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setIsLoading(true);
      else setRefreshing(true);
      try {
        const res = await fetch(`/api/disputes?sellerId=${user.uid}`);
        const data = await res.json();
        if (data.success) setDisputes(data.disputes || []);
      } catch (err) {
        console.error("Gagal memuat disputes:", err);
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (user) fetchDisputes();
  }, [user, fetchDisputes]);

  // ─── Stats ─────────────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const open = disputes.filter((d) => d.status === "OPEN").length;
    const responded = disputes.filter(
      (d) => d.status === "SELLER_RESPONDED"
    ).length;
    const adminReview = disputes.filter(
      (d) => d.status === "ADMIN_REVIEW"
    ).length;
    const resolved = disputes.filter(
      (d) => d.status === "RESOLVED" || d.status === "REJECTED"
    ).length;
    return { open, responded, adminReview, resolved };
  }, [disputes]);

  // ─── Filtered list ──────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let list = [...disputes];
    if (activeTab === "open")
      list = list.filter((d) => d.status === "OPEN");
    else if (activeTab === "responded")
      list = list.filter(
        (d) => d.status === "SELLER_RESPONDED" || d.status === "ADMIN_REVIEW"
      );
    else if (activeTab === "resolved")
      list = list.filter(
        (d) => d.status === "RESOLVED" || d.status === "REJECTED" || d.status === "CANCELLED"
      );

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (d) =>
          d.id.toLowerCase().includes(q) ||
          d.invoiceNumber?.toLowerCase().includes(q) ||
          d.buyerName?.toLowerCase().includes(q) ||
          d.buyerEmail?.toLowerCase().includes(q) ||
          d.productTitle?.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) =>
      sortBy === "newest"
        ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    return list;
  }, [disputes, activeTab, searchQuery, sortBy]);

  // ─── Handle respond ─────────────────────────────────────────────────────────
  const handleOpenResponse = (dispute: DisputeRecord) => {
    setSelectedDispute(dispute);
    setResponseText(dispute.sellerResponse || "");
    setIsResponseOpen(true);
  };

  const handleSubmitResponse = async () => {
    if (!selectedDispute || !responseText.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/disputes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedDispute.id,
          action: "seller_respond",
          response: responseText.trim(),
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal mengirim respons");
      setDisputes((prev) =>
        prev.map((d) => (d.id === selectedDispute.id ? data.dispute : d))
      );
      setIsResponseOpen(false);
      toast({
        title: "Respons Berhasil Dikirim",
        description: "Pembeli akan mendapat notifikasi balasan Anda.",
      });
    } catch (err: any) {
      toast({ title: "Gagal", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Loading ────────────────────────────────────────────────────────────────
  const isLoadingInitial = !mounted || authLoading || (isLoading && disputes.length === 0);

  if (isLoadingInitial) {
    return (
      <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
        <div className="max-w-7xl mx-auto space-y-5">
          <Skeleton className="hidden sm:block h-8 w-56 rounded-xl" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-14 w-full rounded-2xl" />
          <div className="space-y-3.5">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-36 rounded-2xl" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 pb-16">

        {/* ── Header ── */}
        <div className="flex items-center justify-between gap-3">
          <div className="hidden sm:block space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
                Komplain & Dispute
              </h1>
              {stats.open > 0 && (
                <Badge className="bg-orange-500 text-white border-none font-bold text-[11px] px-2.5 py-0.5 rounded-full tabular-nums">
                  {stats.open} Perlu Respon
                </Badge>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Kelola keluhan pembeli dan selesaikan sengketa transaksi secara adil.
            </p>
          </div>

          {/* Mobile compact status badge */}
          <div className="flex sm:hidden items-center gap-2">
            {stats.open > 0 ? (
              <Badge className="bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/25 font-bold text-[11px] px-2.5 py-1 rounded-xl tabular-nums">
                <AlertTriangle className="w-3 h-3 mr-1" />
                {stats.open} Perlu Respon
              </Badge>
            ) : (
              <Badge className="bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/20 font-bold text-[11px] px-2.5 py-1 rounded-xl tabular-nums">
                <CheckCircle2 className="w-3 h-3 mr-1" />
                {disputes.length} Total Kasus
              </Badge>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchDisputes(true)}
            disabled={refreshing}
            className="h-9 px-3 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] hover:bg-neutral-50 dark:hover:bg-white/[0.05] gap-1.5 cursor-pointer"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-[#00AA5B]")} />
            Segarkan
          </Button>
        </div>

        {/* ── Stat Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {[
            {
              label: "Perlu Direspon",
              value: stats.open,
              color: "text-orange-600 dark:text-orange-400",
              bg: "bg-orange-50 dark:bg-orange-500/10",
              border: "border-orange-200/70 dark:border-orange-500/20",
              icon: <AlertTriangle className="w-4 h-4" />,
            },
            {
              label: "Sudah Direspon",
              value: stats.responded,
              color: "text-blue-600 dark:text-blue-400",
              bg: "bg-blue-50 dark:bg-blue-500/10",
              border: "border-blue-200/70 dark:border-blue-500/20",
              icon: <MessageSquare className="w-4 h-4" />,
            },
            {
              label: "Ditinjau Admin",
              value: stats.adminReview,
              color: "text-purple-600 dark:text-purple-400",
              bg: "bg-purple-50 dark:bg-purple-500/10",
              border: "border-purple-200/70 dark:border-purple-500/20",
              icon: <Scale className="w-4 h-4" />,
            },
            {
              label: "Selesai",
              value: stats.resolved,
              color: "text-[#00AA5B]",
              bg: "bg-emerald-50 dark:bg-emerald-500/10",
              border: "border-emerald-200/70 dark:border-emerald-500/20",
              icon: <CheckCircle2 className="w-4 h-4" />,
            },
          ].map((stat, i) => (
            <Card
              key={i}
              className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden"
            >
              <CardContent className="p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-[11px] font-bold text-muted-foreground tracking-wide uppercase truncate">
                    {stat.label}
                  </p>
                  <div className={cn("p-1.5 rounded-xl border shrink-0", stat.bg, stat.border)}>
                    <span className={stat.color}>{stat.icon}</span>
                  </div>
                </div>
                <p
                  className={cn(
                    "text-2xl sm:text-3xl font-headline font-black tracking-tight tabular-nums",
                    stat.value > 0 ? stat.color : "text-foreground"
                  )}
                >
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* ── Unified Disputes Card: Filter Bar + List / Empty State ── */}
        <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: "all", label: `Semua (${disputes.length})` },
                  { id: "open", label: `Perlu Respon (${stats.open})` },
                  { id: "responded", label: `Direspon (${stats.responded + stats.adminReview})` },
                  { id: "resolved", label: `Selesai (${stats.resolved})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "h-8 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer tabular-nums",
                    activeTab === tab.id
                      ? "bg-[#00AA5B] text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-neutral-50 dark:hover:bg-white/[0.05]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 lg:flex-none lg:w-56">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  placeholder="Cari ID, invoice, pembeli..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 rounded-xl border-border/70 dark:border-white/[0.08] text-xs bg-neutral-50 dark:bg-[#0F0F0F]"
                />
              </div>
              <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
                <SelectTrigger className="h-9 w-28 sm:w-32 rounded-xl border-border/70 dark:border-white/[0.08] text-xs font-semibold bg-neutral-50 dark:bg-[#0F0F0F]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                  <SelectItem value="newest" className="text-xs font-semibold">
                    Terbaru
                  </SelectItem>
                  <SelectItem value="oldest" className="text-xs font-semibold">
                    Terlama
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-10 sm:p-12 text-center">
              <div className="w-14 h-14 bg-emerald-50 dark:bg-emerald-500/10 text-[#00AA5B] rounded-2xl flex items-center justify-center mx-auto border border-emerald-200/70 dark:border-emerald-500/20 mb-3.5">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-foreground">
                {disputes.length === 0
                  ? "Tidak Ada Komplain Aktif"
                  : "Tidak Ada Hasil"}
              </h3>
              <p className="text-xs text-muted-foreground mt-1.5 max-w-sm mx-auto leading-relaxed">
                {disputes.length === 0
                  ? "Bagus! Semua pesanan toko Anda berjalan lancar tanpa sengketa dari pembeli."
                  : "Tidak ada dispute yang cocok dengan filter yang Anda pilih."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60 dark:divide-white/[0.06]">
              {filtered.map((dispute) => {
                const cfg = STATUS_CONFIG[dispute.status] || STATUS_CONFIG["OPEN"];
                const isNeedsAction = dispute.status === "OPEN";

                return (
                  <div
                    key={dispute.id}
                    className={cn(
                      "transition-colors",
                      isNeedsAction && "bg-orange-50/20 dark:bg-orange-500/[0.03]"
                    )}
                  >
                    {/* Header Row */}
                    <div className="px-4 py-3 border-b border-border/50 dark:border-white/[0.05] flex flex-wrap items-center justify-between gap-3 bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-foreground font-mono">
                            {dispute.id}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            #{dispute.invoiceNumber}
                          </span>
                        </div>
                        <Badge
                          className={cn(
                            "text-[10px] font-bold px-2 py-0.5 rounded-lg border flex items-center gap-1",
                            cfg.bg,
                            cfg.color
                          )}
                        >
                          {cfg.icon}
                          {cfg.label}
                        </Badge>
                        {isNeedsAction && (
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-2 w-2 rounded-full bg-orange-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-muted-foreground font-medium">
                          Nilai Dispute
                        </p>
                        <p className="text-xs sm:text-sm font-headline font-bold text-foreground tabular-nums">
                          {formatRupiah(dispute.totalAmount)}
                        </p>
                      </div>
                    </div>

                    {/* Body */}
                    <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-start gap-4">
                      {/* Left: info */}
                      <div className="flex-1 space-y-3 min-w-0">
                        {/* Buyer Info */}
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-9 w-9 rounded-xl border border-border/70 dark:border-white/[0.08] shrink-0">
                            <AvatarFallback className="text-xs font-bold rounded-xl bg-neutral-100 dark:bg-white/[0.06] text-foreground">
                              {dispute.buyerName?.[0]?.toUpperCase() || "P"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-foreground truncate">
                              {dispute.buyerName || "Pembeli"}
                            </p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {dispute.buyerEmail || "—"} · {formatDate(dispute.createdAt)}
                            </p>
                          </div>
                        </div>

                        {/* Product */}
                        {dispute.productTitle && (
                          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-neutral-50 dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06] w-fit max-w-full">
                            <Package className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                            <span className="text-xs font-semibold text-foreground/90 truncate">
                              {dispute.productTitle}
                            </span>
                          </div>
                        )}

                        {/* Reason & Description */}
                        <div className="p-3 sm:p-3.5 rounded-xl bg-orange-50/70 dark:bg-orange-500/10 border border-orange-200/70 dark:border-orange-500/20">
                          <p className="text-[10px] font-bold text-orange-700 dark:text-orange-400 uppercase tracking-wider mb-1">
                            {REASON_LABELS[dispute.reason] || dispute.reason}
                          </p>
                          <p className="text-xs text-foreground/85 leading-relaxed line-clamp-3">
                            {dispute.description}
                          </p>
                        </div>

                        {/* Seller response preview */}
                        {dispute.sellerResponse && (
                          <div className="p-3 sm:p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/20">
                            <p className="text-[10px] font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider mb-1">
                              Respons Anda
                            </p>
                            <p className="text-xs text-foreground/85 leading-relaxed line-clamp-2">
                              {dispute.sellerResponse}
                            </p>
                          </div>
                        )}

                        {/* Resolution */}
                        {dispute.resolution && (
                          <div className="flex items-center gap-2 text-xs text-muted-foreground pt-0.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                            <span>
                              Resolusi:{" "}
                              <strong className="text-foreground">
                                {dispute.resolution === "refund_buyer"
                                  ? "Refund ke Pembeli"
                                  : dispute.resolution === "release_seller"
                                  ? "Dana ke Penjual"
                                  : "Refund Parsial"}
                              </strong>
                              {dispute.refundAmount
                                ? ` · ${formatRupiah(dispute.refundAmount)}`
                                : ""}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Right: actions */}
                      <div className="flex flex-row md:flex-col gap-2 md:w-36 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-border/60 dark:border-white/[0.06]">
                        <Button
                          variant="outline"
                          className="flex-1 h-9 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] bg-transparent hover:bg-neutral-50 dark:hover:bg-white/[0.05] gap-1.5 cursor-pointer"
                          onClick={() => {
                            setDetailDispute(dispute);
                            setIsDetailOpen(true);
                          }}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </Button>
                        {(dispute.status === "OPEN" ||
                          dispute.status === "SELLER_RESPONDED") && (
                          <Button
                            className="flex-1 h-9 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white text-xs font-bold shadow-xs gap-1.5 cursor-pointer"
                            onClick={() => handleOpenResponse(dispute)}
                          >
                            <Send className="w-3.5 h-3.5" />
                            {dispute.status === "OPEN" ? "Respon" : "Edit Respon"}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* ─── Response Dialog ─────────────────────────────────────────────────── */}
      <Dialog open={isResponseOpen} onOpenChange={setIsResponseOpen}>
        <DialogContent className="w-[calc(100%-24px)] sm:max-w-lg max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
          <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] shrink-0 text-left">
            <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#00AA5B]" />
              Kirim Respons Dispute
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground font-mono">
              #{selectedDispute?.id} · {selectedDispute?.buyerName || "Pembeli"}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Summary */}
            {selectedDispute && (
              <div className="p-3.5 rounded-xl bg-orange-50/70 dark:bg-orange-500/10 border border-orange-200/70 dark:border-orange-500/20">
                <p className="text-[10px] font-bold text-orange-700 dark:text-orange-400 uppercase tracking-wider mb-1">
                  Komplain Pembeli
                </p>
                <p className="text-xs text-foreground/85 leading-relaxed">
                  {selectedDispute.description}
                </p>
              </div>
            )}

            {/* Quick templates */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                Template Cepat
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_RESPONSES.map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setResponseText(t)}
                    className="text-[11px] font-semibold px-2.5 py-1.5 rounded-xl bg-neutral-100 dark:bg-[#0F0F0F] hover:bg-[#00AA5B]/10 text-foreground/80 hover:text-[#00AA5B] border border-border/60 dark:border-white/[0.08] hover:border-[#00AA5B]/30 transition-colors cursor-pointer"
                  >
                    Template {i + 1}
                  </button>
                ))}
              </div>
            </div>

            {/* Textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  Respons Anda <span className="text-red-500">*</span>
                </label>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  {responseText.length}/1000 karakter
                </span>
              </div>
              <Textarea
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                maxLength={1000}
                placeholder="Tuliskan respons, klarifikasi, atau solusi untuk pembeli..."
                rows={5}
                className="text-xs rounded-xl resize-none border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] focus-visible:ring-[#00AA5B]"
              />
            </div>
          </div>

          <DialogFooter className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 flex flex-row items-center justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setIsResponseOpen(false)}
              disabled={submitting}
              className="text-xs font-semibold rounded-xl h-9 border-border/70 dark:border-white/[0.08] cursor-pointer"
            >
              Batal
            </Button>
            <Button
              onClick={handleSubmitResponse}
              disabled={submitting || !responseText.trim()}
              className="bg-[#00AA5B] hover:bg-[#00924e] text-white text-xs font-bold rounded-xl h-9 gap-1.5 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Mengirim...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  Kirim Respons
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Detail Dialog ────────────────────────────────────────────────────── */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="w-[calc(100%-24px)] sm:max-w-lg max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
          <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] shrink-0 text-left">
            <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#00AA5B]" />
              Detail Dispute
            </DialogTitle>
            {detailDispute && (
              <DialogDescription className="text-xs text-muted-foreground font-mono">
                {detailDispute.id}
              </DialogDescription>
            )}
          </DialogHeader>

          {detailDispute && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-neutral-50 dark:bg-[#0F0F0F] rounded-xl p-3 border border-border/60 dark:border-white/[0.06]">
                  <p className="text-[11px] text-muted-foreground font-medium mb-1">Invoice</p>
                  <p className="font-bold text-foreground font-mono truncate">
                    #{detailDispute.invoiceNumber}
                  </p>
                </div>
                <div className="bg-neutral-50 dark:bg-[#0F0F0F] rounded-xl p-3 border border-border/60 dark:border-white/[0.06]">
                  <p className="text-[11px] text-muted-foreground font-medium mb-1">Nilai</p>
                  <p className="font-bold text-foreground tabular-nums">
                    {formatRupiah(detailDispute.totalAmount)}
                  </p>
                </div>
                <div className="bg-neutral-50 dark:bg-[#0F0F0F] rounded-xl p-3 border border-border/60 dark:border-white/[0.06]">
                  <p className="text-[11px] text-muted-foreground font-medium mb-1">Pembeli</p>
                  <p className="font-bold text-foreground truncate">{detailDispute.buyerName || "—"}</p>
                </div>
                <div className="bg-neutral-50 dark:bg-[#0F0F0F] rounded-xl p-3 border border-border/60 dark:border-white/[0.06]">
                  <p className="text-[11px] text-muted-foreground font-medium mb-1">Tanggal</p>
                  <p className="font-bold text-foreground">
                    {formatDate(detailDispute.createdAt)}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-orange-50/70 dark:bg-orange-500/10 border border-orange-200/70 dark:border-orange-500/20">
                <p className="text-[10px] font-bold text-orange-700 dark:text-orange-400 uppercase tracking-wider mb-1">
                  Alasan: {REASON_LABELS[detailDispute.reason] || detailDispute.reason}
                </p>
                <p className="text-xs text-foreground/85 leading-relaxed">
                  {detailDispute.description}
                </p>
              </div>

              {detailDispute.evidenceUrls?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Bukti Foto / Screenshot</p>
                  <div className="flex flex-wrap gap-2">
                    {detailDispute.evidenceUrls.map((url, i) => (
                      <a
                        key={i}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/20 text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Bukti {i + 1}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {detailDispute.sellerResponse && (
                <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/20">
                  <p className="text-[10px] font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider mb-1">
                    Respons Anda ({formatDate(detailDispute.sellerRespondedAt)})
                  </p>
                  <p className="text-xs text-foreground/85 leading-relaxed">
                    {detailDispute.sellerResponse}
                  </p>
                </div>
              )}

              {detailDispute.adminNote && (
                <div className="p-3.5 rounded-xl bg-purple-50/70 dark:bg-purple-500/10 border border-purple-200/70 dark:border-purple-500/20">
                  <p className="text-[10px] font-bold text-purple-700 dark:text-purple-400 uppercase tracking-wider mb-1">
                    Catatan Admin
                  </p>
                  <p className="text-xs text-foreground/85 leading-relaxed">
                    {detailDispute.adminNote}
                  </p>
                </div>
              )}

              {detailDispute.resolution && (
                <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20">
                  <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold text-[#00AA5B] uppercase tracking-wider">
                      Resolusi Akhir
                    </p>
                    <p className="text-xs text-foreground font-semibold">
                      {detailDispute.resolution === "refund_buyer"
                        ? "Refund ke Pembeli"
                        : detailDispute.resolution === "release_seller"
                        ? "Dana Dilepas ke Penjual"
                        : "Refund Parsial"}
                      {detailDispute.refundAmount
                        ? ` · ${formatRupiah(detailDispute.refundAmount)}`
                        : ""}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 flex flex-row items-center justify-end gap-2">
            {detailDispute && detailDispute.status === "OPEN" && (
              <Button
                className="bg-[#00AA5B] hover:bg-[#00924e] text-white text-xs font-bold rounded-xl h-9 gap-1.5 cursor-pointer"
                onClick={() => {
                  setIsDetailOpen(false);
                  handleOpenResponse(detailDispute);
                }}
              >
                <Send className="w-3.5 h-3.5" />
                Kirim Respons
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setIsDetailOpen(false)}
              className="text-xs font-semibold rounded-xl h-9 border-border/70 dark:border-white/[0.08] cursor-pointer"
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
