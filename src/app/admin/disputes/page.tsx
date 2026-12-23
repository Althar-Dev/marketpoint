"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Scale,
  Loader2,
  RefreshCw,
  MessageSquare,
  Package,
  ExternalLink,
  FileText,
  Banknote,
  User,
  Store,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@/firebase";

// ─── Types ────────────────────────────────────────────────────────────────────
type DisputeStatus =
  | "OPEN"
  | "SELLER_RESPONDED"
  | "ADMIN_REVIEW"
  | "RESOLVED"
  | "REJECTED"
  | "CANCELLED";

type DisputeResolution = "refund_buyer" | "release_seller" | "partial_refund";

interface DisputeRecord {
  id: string;
  transactionId: string;
  invoiceNumber: string;
  buyerId: string;
  buyerName?: string | null;
  buyerEmail?: string | null;
  sellerId: string;
  sellerName?: string | null;
  productTitle?: string | null;
  totalAmount: number;
  reason: string;
  description: string;
  evidenceUrls: string[];
  status: DisputeStatus;
  sellerResponse?: string | null;
  sellerRespondedAt?: string | null;
  adminNote?: string | null;
  resolution?: DisputeResolution | null;
  refundAmount?: number | null;
  resolvedBy?: string | null;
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
  { label: string; color: string; bg: string }
> = {
  OPEN: { label: "Perlu Respon", color: "text-orange-700 dark:text-orange-400", bg: "bg-orange-500/15 border-orange-500/25" },
  SELLER_RESPONDED: { label: "Direspon Penjual", color: "text-blue-700 dark:text-blue-400", bg: "bg-blue-500/15 border-blue-500/25" },
  ADMIN_REVIEW: { label: "Ditinjau Admin", color: "text-purple-700 dark:text-purple-400", bg: "bg-purple-500/15 border-purple-500/25" },
  RESOLVED: { label: "Selesai", color: "text-[#00AA5B]", bg: "bg-emerald-500/15 border-emerald-500/25" },
  REJECTED: { label: "Ditolak", color: "text-muted-foreground", bg: "bg-neutral-200/70 dark:bg-white/[0.08] border-border/60 dark:border-white/[0.08]" },
  CANCELLED: { label: "Dibatalkan", color: "text-muted-foreground", bg: "bg-neutral-200/70 dark:bg-white/[0.08] border-border/60 dark:border-white/[0.08]" },
};

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleString("id-ID", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function formatRupiah(amount?: number | null) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function AdminDisputesPage() {
  const { user } = useUser();
  const { toast } = useToast();

  const [disputes, setDisputes] = useState<DisputeRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Resolve Dialog
  const [selectedDispute, setSelectedDispute] = useState<DisputeRecord | null>(null);
  const [isResolveOpen, setIsResolveOpen] = useState(false);
  const [resolution, setResolution] = useState<DisputeResolution>("release_seller");
  const [adminNote, setAdminNote] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [newStatus, setNewStatus] = useState<DisputeStatus>("RESOLVED");
  const [submitting, setSubmitting] = useState(false);

  // Detail Dialog
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailDispute, setDetailDispute] = useState<DisputeRecord | null>(null);

  // ─── Fetch ────────────────────────────────────────────────────────────────
  const fetchDisputes = useCallback(async (silent = false) => {
    if (!user) return;
    if (!silent) setIsLoading(true);
    else setRefreshing(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(
        `/api/disputes?admin=1&status=${statusFilter}&limit=100`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      const data = await res.json();
      if (data.success) setDisputes(data.disputes || []);
    } catch (err) {
      console.error("Gagal memuat disputes:", err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [user, statusFilter]);

  useEffect(() => {
    if (user) {
      fetchDisputes();
    }
  }, [user, fetchDisputes]);

  // ─── Stats ────────────────────────────────────────────────────────────────
  const stats = useMemo(() => ({
    total: disputes.length,
    open: disputes.filter((d) => d.status === "OPEN").length,
    sellerResponded: disputes.filter((d) => d.status === "SELLER_RESPONDED").length,
    adminReview: disputes.filter((d) => d.status === "ADMIN_REVIEW").length,
    resolved: disputes.filter((d) => d.status === "RESOLVED" || d.status === "REJECTED").length,
  }), [disputes]);

  // ─── Filtered ─────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let list = [...disputes];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (d) =>
          d.id.toLowerCase().includes(q) ||
          d.invoiceNumber?.toLowerCase().includes(q) ||
          d.buyerName?.toLowerCase().includes(q) ||
          d.sellerName?.toLowerCase().includes(q) ||
          d.productTitle?.toLowerCase().includes(q)
      );
    }
    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [disputes, searchQuery]);

  // ─── Handle Resolve ────────────────────────────────────────────────────────
  const handleOpenResolve = (dispute: DisputeRecord) => {
    setSelectedDispute(dispute);
    setResolution("release_seller");
    setAdminNote("");
    setRefundAmount(String(dispute.totalAmount || ""));
    setNewStatus("RESOLVED");
    setIsResolveOpen(true);
  };

  const handleSubmitResolve = async () => {
    if (!selectedDispute || !user) return;
    setSubmitting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/disputes", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: selectedDispute.id,
          action: "admin_resolve",
          resolution,
          adminNote: adminNote.trim() || undefined,
          refundAmount: resolution !== "release_seller" ? Number(refundAmount) : undefined,
          resolvedBy: "admin",
          status: newStatus,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal memproses resolusi");
      setDisputes((prev) =>
        prev.map((d) => (d.id === selectedDispute.id ? data.dispute : d))
      );
      setIsResolveOpen(false);
      toast({
        title: "Resolusi Berhasil",
        description: `Dispute ${selectedDispute.id} telah diselesaikan.`,
      });
    } catch (err: any) {
      toast({ title: "Gagal", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEscalate = async (dispute: DisputeRecord) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/disputes", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: dispute.id, action: "admin_review" }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      setDisputes((prev) =>
        prev.map((d) => (d.id === dispute.id ? data.dispute : d))
      );
      toast({ title: "Dispute Dieskalasi ke Admin Review" });
    } catch (err: any) {
      toast({ title: "Gagal", description: err.message, variant: "destructive" });
    }
  };

  // ─── Loading ──────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
        <div className="max-w-7xl mx-auto space-y-5">
          <Skeleton className="hidden sm:block h-8 w-56 rounded-xl" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-24 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16">

        {/* ── Header ── */}
        <div className="flex items-center justify-between gap-3">
          <div className="hidden sm:block space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
                Manajemen Dispute
              </h1>
              {stats.adminReview > 0 && (
                <Badge className="bg-purple-600 text-white border-none font-bold text-[10px] px-2 py-0.5 rounded-full tabular-nums">
                  {stats.adminReview} review
                </Badge>
              )}
              {stats.open > 0 && (
                <Badge className="bg-orange-500 text-white border-none font-bold text-[10px] px-2 py-0.5 rounded-full tabular-nums">
                  {stats.open} open
                </Badge>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Mediasi sengketa antara pembeli dan penjual, tentukan resolusi akhir.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchDisputes(true)}
            disabled={refreshing}
            className="h-9 px-3.5 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] gap-1.5 ml-auto sm:ml-0 cursor-pointer"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-[#00AA5B]")} />
            Segarkan
          </Button>
        </div>

        {/* ── Stat Cards ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
          {[
            { label: "Total", value: stats.total, color: "text-foreground" },
            { label: "Menunggu", value: stats.open, color: "text-orange-500" },
            { label: "Direspon", value: stats.sellerResponded, color: "text-blue-500" },
            { label: "Review Admin", value: stats.adminReview, color: "text-purple-500" },
            { label: "Selesai", value: stats.resolved, color: "text-[#00AA5B]" },
          ].map((stat, i) => (
            <Card key={i} className="border border-border/70 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#141414] shadow-xs">
              <CardContent className="p-3.5 sm:p-4">
                <p className="text-[11px] font-bold text-muted-foreground tracking-wider uppercase mb-2 truncate">
                  {stat.label}
                </p>
                <p className={cn("text-2xl font-headline font-black tracking-tight tabular-nums", stat.color)}>
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* ── Unified Disputes Card: Toolbar + Table ── */}
        <Card className="border border-border/70 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#141414] shadow-xs overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06]">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Cari ID, invoice, nama..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 pl-9 rounded-xl border-border/70 dark:border-white/[0.08] text-xs bg-neutral-50 dark:bg-[#0F0F0F]"
              />
            </div>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v)}>
              <SelectTrigger className="h-9 w-full sm:w-44 rounded-xl border-border/70 dark:border-white/[0.08] text-xs font-semibold bg-neutral-50 dark:bg-[#0F0F0F]">
                <SelectValue placeholder="Filter Status" />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                <SelectItem value="all" className="text-xs font-semibold">Semua Status</SelectItem>
                <SelectItem value="OPEN" className="text-xs font-semibold">Perlu Respon</SelectItem>
                <SelectItem value="SELLER_RESPONDED" className="text-xs font-semibold">Direspon Penjual</SelectItem>
                <SelectItem value="ADMIN_REVIEW" className="text-xs font-semibold">Ditinjau Admin</SelectItem>
                <SelectItem value="RESOLVED" className="text-xs font-semibold">Selesai</SelectItem>
                <SelectItem value="REJECTED" className="text-xs font-semibold">Ditolak</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filtered.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 bg-neutral-100 dark:bg-[#0F0F0F] rounded-2xl flex items-center justify-center mx-auto border border-border/70 dark:border-white/[0.08] mb-3">
                <ShieldAlert className="w-6 h-6 text-muted-foreground opacity-60" />
              </div>
              <p className="text-sm font-bold text-foreground">Tidak ada dispute</p>
              <p className="text-xs text-muted-foreground mt-1">
                {disputes.length === 0
                  ? "Belum ada dispute yang tercatat di sistem."
                  : "Tidak ada hasil sesuai filter."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="w-full whitespace-nowrap min-w-[740px]">
                <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                  <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider py-3 pl-5">
                      ID / Invoice
                    </TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider py-3">
                      Pembeli
                    </TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider py-3 hidden md:table-cell">
                      Penjual
                    </TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider py-3 hidden lg:table-cell">
                      Alasan
                    </TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider py-3">
                      Status
                    </TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider py-3 text-right hidden sm:table-cell">
                      Nilai
                    </TableHead>
                    <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider py-3 text-right pr-5">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((dispute) => {
                    const cfg = STATUS_CONFIG[dispute.status] || STATUS_CONFIG["OPEN"];
                    const canResolve =
                      dispute.status !== "RESOLVED" &&
                      dispute.status !== "REJECTED" &&
                      dispute.status !== "CANCELLED";

                    return (
                      <TableRow
                        key={dispute.id}
                        className="hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] border-b border-border/50 dark:border-white/[0.05] transition-colors"
                      >
                        <TableCell className="py-3.5 pl-5">
                          <p className="text-xs font-bold text-foreground font-mono">
                            {dispute.id}
                          </p>
                          <p className="text-[10px] text-muted-foreground font-mono">
                            #{dispute.invoiceNumber}
                          </p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {formatDate(dispute.createdAt)}
                          </p>
                        </TableCell>

                        <TableCell className="py-3.5">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-7 w-7 border border-border shrink-0">
                              <AvatarFallback className="text-[9px] font-black bg-muted text-foreground">
                                {dispute.buyerName?.[0]?.toUpperCase() || "P"}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-[11px] font-bold text-foreground">
                                {dispute.buyerName || "Pembeli"}
                              </p>
                              <p className="text-[9px] text-muted-foreground truncate max-w-[120px]">
                                {dispute.buyerEmail || "—"}
                              </p>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="py-3.5 hidden md:table-cell">
                          <div className="flex items-center gap-1.5">
                            <Store className="w-3 h-3 text-muted-foreground shrink-0" />
                            <p className="text-[11px] font-semibold text-foreground/80 truncate max-w-[100px]">
                              {dispute.sellerName || dispute.sellerId}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell className="py-3.5 hidden lg:table-cell">
                          <p className="text-[10px] font-semibold text-foreground/80 max-w-[160px]">
                            {REASON_LABELS[dispute.reason] || dispute.reason}
                          </p>
                          {dispute.productTitle && (
                            <p className="text-[10px] text-muted-foreground flex items-center gap-1 mt-0.5 truncate max-w-[160px]">
                              <Package className="w-2.5 h-2.5 shrink-0" />
                              {dispute.productTitle}
                            </p>
                          )}
                        </TableCell>

                        <TableCell className="py-3.5">
                          <Badge
                            className={cn(
                              "text-[9px] font-bold px-2 py-0.5 rounded-md border",
                              cfg.bg,
                              cfg.color
                            )}
                          >
                            {cfg.label}
                          </Badge>
                        </TableCell>

                        <TableCell className="py-3.5 text-right hidden sm:table-cell">
                          <p className="text-[11px] font-black text-foreground tabular-nums">
                            {formatRupiah(dispute.totalAmount)}
                          </p>
                        </TableCell>

                        <TableCell className="py-3.5 text-right pr-5">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 rounded-lg text-[10px] font-bold border-border dark:border-white/10"
                              onClick={() => {
                                setDetailDispute(dispute);
                                setIsDetailOpen(true);
                              }}
                            >
                              Detail
                            </Button>
                            {canResolve && (
                              <>
                                {dispute.status !== "ADMIN_REVIEW" && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2.5 rounded-lg text-[10px] font-bold border-purple-500/30 text-purple-600 dark:text-purple-400 hover:bg-purple-500/10"
                                    onClick={() => handleEscalate(dispute)}
                                  >
                                    Eskalasi
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  className="h-7 px-2.5 rounded-lg bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white text-[10px] font-bold shadow-sm"
                                  onClick={() => handleOpenResolve(dispute)}
                                >
                                  Selesaikan
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      </div>

      {/* ─── Resolve Dialog ───────────────────────────────────────────────────── */}
      <Dialog open={isResolveOpen} onOpenChange={setIsResolveOpen}>
        <DialogContent className="w-[calc(100%-24px)] sm:max-w-md rounded-2xl p-0 overflow-hidden bg-white dark:bg-[#141414] border-border dark:border-white/10 max-h-[90dvh] flex flex-col">
          <DialogHeader className="px-5 py-4 border-b border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] shrink-0 text-left">
            <DialogTitle className="text-sm sm:text-base font-bold font-headline text-foreground flex items-center gap-2">
              <Scale className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              Selesaikan Dispute
            </DialogTitle>
            <DialogDescription className="text-[11px] sm:text-xs text-muted-foreground">
              {selectedDispute?.id} · {selectedDispute?.buyerName} vs {selectedDispute?.sellerName || "Penjual"}
            </DialogDescription>
          </DialogHeader>

          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {/* Summary */}
            {selectedDispute && (
              <div className="p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.06] space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Alasan</span>
                  <span className="font-bold text-foreground text-right">
                    {REASON_LABELS[selectedDispute.reason] || selectedDispute.reason}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Nilai</span>
                  <span className="font-bold text-foreground tabular-nums">
                    {formatRupiah(selectedDispute.totalAmount)}
                  </span>
                </div>
              </div>
            )}

            {/* Pilih Status */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">Status Akhir</label>
              <Select value={newStatus} onValueChange={(v: any) => setNewStatus(v)}>
                <SelectTrigger className="h-9 rounded-xl border-border dark:border-white/10 bg-white dark:bg-[#0F0F0F] text-xs font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="RESOLVED" className="text-xs font-bold">Selesai (RESOLVED)</SelectItem>
                  <SelectItem value="REJECTED" className="text-xs font-bold">Ditolak (REJECTED)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Pilih Resolusi */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">
                Resolusi Dana <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    {
                      value: "refund_buyer",
                      label: "Refund ke Pembeli",
                      desc: "Dana dikembalikan ke pembeli",
                      icon: <Banknote className="w-4 h-4 text-rose-500" />,
                    },
                    {
                      value: "release_seller",
                      label: "Dana ke Penjual",
                      desc: "Dispute ditolak, dana ke penjual",
                      icon: <Store className="w-4 h-4 text-blue-500" />,
                    },
                    {
                      value: "partial_refund",
                      label: "Refund Parsial",
                      desc: "Sebagian dikembalikan ke pembeli",
                      icon: <Scale className="w-4 h-4 text-purple-500" />,
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setResolution(opt.value)}
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-xl border text-left transition-all",
                      resolution === opt.value
                        ? "border-[#00AA5B] bg-[#00AA5B]/10"
                        : "border-border dark:border-white/10 hover:border-foreground/30 bg-white dark:bg-[#0F0F0F]"
                    )}
                  >
                    <div className="shrink-0">{opt.icon}</div>
                    <div>
                      <p className="text-xs font-bold text-foreground">{opt.label}</p>
                      <p className="text-[10px] text-muted-foreground">{opt.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Nominal refund (partial) */}
            {resolution !== "release_seller" && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground">
                  Nominal Refund (Rp)
                </label>
                <Input
                  type="number"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder={`Maks: ${Number(selectedDispute?.totalAmount || 0).toLocaleString("id-ID")}`}
                  className="h-9 rounded-xl border-border dark:border-white/10 bg-white dark:bg-[#0F0F0F] text-xs font-bold tabular-nums"
                />
              </div>
            )}

            {/* Admin Note */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">
                Catatan Admin (opsional)
              </label>
              <Textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Tambahkan catatan atau alasan keputusan mediasi..."
                rows={3}
                className="text-xs rounded-xl resize-none border-border dark:border-white/10 bg-white dark:bg-[#0F0F0F] focus-visible:ring-[#00AA5B]"
              />
            </div>
          </div>

          <DialogFooter className="px-5 py-3.5 border-t border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] shrink-0 gap-2">
            <Button
              variant="outline"
              onClick={() => setIsResolveOpen(false)}
              disabled={submitting}
              className="text-xs font-bold rounded-xl h-9"
            >
              Batal
            </Button>
            <Button
              onClick={handleSubmitResolve}
              disabled={submitting || !resolution}
              className="bg-[#00AA5B] hover:bg-[#00924e] text-white text-xs font-bold rounded-xl h-9 gap-1.5"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Simpan Resolusi
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Detail Dialog ────────────────────────────────────────────────────── */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="w-[calc(100%-24px)] sm:max-w-lg rounded-2xl p-0 overflow-hidden bg-white dark:bg-[#141414] border-border dark:border-white/10 max-h-[90dvh] flex flex-col">
          <DialogHeader className="px-5 py-4 border-b border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] shrink-0 text-left">
            <DialogTitle className="text-sm sm:text-base font-bold font-headline text-foreground flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#00AA5B]" />
              Detail Dispute
            </DialogTitle>
            {detailDispute && (
              <DialogDescription className="text-[11px] sm:text-xs text-muted-foreground font-mono">
                {detailDispute.id}
              </DialogDescription>
            )}
          </DialogHeader>

          {detailDispute && (
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {[
                  { label: "Invoice", value: `#${detailDispute.invoiceNumber}` },
                  { label: "Nilai", value: formatRupiah(detailDispute.totalAmount) },
                  { label: "Pembeli", value: detailDispute.buyerName || "—" },
                  { label: "Penjual", value: detailDispute.sellerName || detailDispute.sellerId },
                  { label: "Dibuat", value: formatDate(detailDispute.createdAt) },
                  { label: "Diperbarui", value: formatDate(detailDispute.updatedAt) },
                ].map((item, i) => (
                  <div key={i} className="bg-[#FAFAFA] dark:bg-[#0F0F0F] rounded-xl p-3 border border-border/70 dark:border-white/[0.06]">
                    <p className="text-[10px] text-muted-foreground font-medium mb-1">{item.label}</p>
                    <p className="font-bold text-foreground break-all tabular-nums">{item.value}</p>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-1">
                  Alasan: {REASON_LABELS[detailDispute.reason] || detailDispute.reason}
                </p>
                <p className="text-xs text-foreground/90 leading-relaxed">
                  {detailDispute.description}
                </p>
              </div>

              {detailDispute.evidenceUrls?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-foreground">Bukti Lampiran</p>
                  <div className="flex flex-wrap gap-2">
                    {detailDispute.evidenceUrls.map((url, i) => (
                      <a
                        key={i}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Bukti {i + 1}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {detailDispute.sellerResponse && (
                <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
                  <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-1">
                    Respons Penjual ({formatDate(detailDispute.sellerRespondedAt)}):
                  </p>
                  <p className="text-xs text-foreground/90 leading-relaxed">
                    {detailDispute.sellerResponse}
                  </p>
                </div>
              )}

              {detailDispute.adminNote && (
                <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20">
                  <p className="text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider mb-1">
                    Catatan Admin:
                  </p>
                  <p className="text-xs text-foreground/90 leading-relaxed">
                    {detailDispute.adminNote}
                  </p>
                </div>
              )}

              {detailDispute.resolution && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-[#00AA5B]/10 border border-[#00AA5B]/20">
                  <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold text-[#00AA5B]">Resolusi Akhir</p>
                    <p className="text-xs text-foreground font-semibold tabular-nums">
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

          <DialogFooter className="px-5 py-3.5 border-t border-border/70 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] shrink-0 gap-2">
            {detailDispute &&
              detailDispute.status !== "RESOLVED" &&
              detailDispute.status !== "REJECTED" &&
              detailDispute.status !== "CANCELLED" && (
                <Button
                  className="bg-[#00AA5B] hover:bg-[#00924e] text-white text-xs font-bold rounded-xl h-9 gap-1.5"
                  onClick={() => {
                    setIsDetailOpen(false);
                    handleOpenResolve(detailDispute);
                  }}
                >
                  <Scale className="w-3.5 h-3.5" />
                  Selesaikan Dispute
                </Button>
              )}
            <Button
              variant="outline"
              onClick={() => setIsDetailOpen(false)}
              className="text-xs font-bold rounded-xl h-9"
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
