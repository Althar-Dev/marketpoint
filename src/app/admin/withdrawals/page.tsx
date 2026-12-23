"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useUser } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Search,
  RefreshCw,
  Clock,
  CheckCircle2,
  XCircle,
  Copy,
  Wallet,
  ArrowUpRight,
  Loader2,
  Building2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface WithdrawalRow {
  id: string;
  shopId: string;
  shopName: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  status: "PENDING" | "COMPLETED" | "REJECTED";
  adminNote?: string | null;
  processedBy?: string | null;
  createdAt: string;
  processedAt?: string | null;
}

export default function AdminWithdrawalsPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [stats, setStats] = useState({
    pendingCount: 0,
    pendingTotal: 0,
    completedCount: 0,
    completedTotal: 0,
    rejectedCount: 0,
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "PENDING" | "COMPLETED" | "REJECTED">("all");

  // Modal konfirmasi proses
  const [selectedWd, setSelectedWd] = useState<WithdrawalRow | null>(null);
  const [actionType, setActionType] = useState<"COMPLETED" | "REJECTED">("COMPLETED");
  const [adminNote, setAdminNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchWithdrawals = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setLoading(true);
      else setRefreshing(true);

      try {
        const token = await user.getIdToken();
        const res = await fetch("/api/admin/withdrawals", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setWithdrawals(Array.isArray(data.withdrawals) ? data.withdrawals : []);
          if (data.stats) setStats(data.stats);
        }
      } catch (err: any) {
        if (!silent) {
          toast({
            variant: "destructive",
            title: "Gagal memuat penarikan",
            description: err.message || "Terjadi kesalahan saat mengambil data penarikan.",
          });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, toast]
  );

  useEffect(() => {
    if (user) fetchWithdrawals(false);
  }, [user, fetchWithdrawals]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return withdrawals.filter((w) => {
      if (statusFilter !== "all" && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        w.id.toLowerCase().includes(q) ||
        (w.shopName || "").toLowerCase().includes(q) ||
        (w.shopId || "").toLowerCase().includes(q) ||
        (w.bankName || "").toLowerCase().includes(q) ||
        (w.accountNumber || "").toLowerCase().includes(q) ||
        (w.accountHolder || "").toLowerCase().includes(q)
      );
    });
  }, [withdrawals, searchTerm, statusFilter]);

  const handleOpenAction = (wd: WithdrawalRow, type: "COMPLETED" | "REJECTED") => {
    setSelectedWd(wd);
    setActionType(type);
    setAdminNote("");
  };

  const handleProcessWithdrawal = async () => {
    if (!user || !selectedWd) return;
    setIsSubmitting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/withdrawals", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          withdrawalId: selectedWd.id,
          status: actionType,
          adminNote,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memproses penarikan.");
      }

      toast({
        title: actionType === "COMPLETED" ? "Penarikan Selesai" : "Penarikan Ditolak",
        description: data.message,
      });
      setSelectedWd(null);
      setAdminNote("");
      await fetchWithdrawals(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Memproses",
        description: err.message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!mounted) return null;

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="hidden sm:block space-y-1">
            <h2 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
              Penarikan Dana Merchant
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Verifikasi dan proses transfer manual pengajuan tarik saldo dari toko merchant.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => fetchWithdrawals(true)}
            disabled={loading || refreshing}
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-[#141414] border-border/70 dark:border-white/[0.08] text-xs font-semibold gap-1.5 ml-auto sm:ml-0 cursor-pointer"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", (loading || refreshing) && "animate-spin text-[#00AA5B]")} />
            {refreshing ? "Menyegarkan..." : "Segarkan Data"}
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {[
            {
              label: "Antrean Menunggu",
              value: `${stats.pendingCount} Pengajuan`,
              icon: Clock,
              bg: "bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20",
              color: "text-amber-600 dark:text-amber-400",
            },
            {
              label: "Total Nominal Antrean",
              value: `Rp ${stats.pendingTotal.toLocaleString("id-ID")}`,
              icon: Wallet,
              bg: "bg-orange-50 dark:bg-orange-500/10 border-orange-200/70 dark:border-orange-500/20",
              color: "text-orange-600 dark:text-orange-400",
            },
            {
              label: "Total Ditransfer",
              value: `Rp ${stats.completedTotal.toLocaleString("id-ID")}`,
              icon: CheckCircle2,
              bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20",
              color: "text-[#00AA5B]",
            },
            {
              label: "Ditolak / Refund",
              value: `${stats.rejectedCount} Pengajuan`,
              icon: XCircle,
              bg: "bg-rose-50 dark:bg-rose-500/10 border-rose-200/70 dark:border-rose-500/20",
              color: "text-rose-600 dark:text-rose-400",
            },
          ].map((stat, idx) => (
            <Card key={idx} className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardContent className="p-3.5 sm:p-5 flex flex-col justify-between h-full">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider truncate">
                    {stat.label}
                  </p>
                  <div className={cn("p-1.5 rounded-xl border shrink-0", stat.bg)}>
                    <stat.icon className={cn("w-4 h-4", stat.color)} />
                  </div>
                </div>
                {loading ? (
                  <Skeleton className="h-7 w-24 rounded-md" />
                ) : (
                  <p className="text-lg sm:text-2xl font-headline font-black text-foreground tracking-tight tabular-nums truncate">
                    {stat.value}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Unified Withdrawals Card: Filter Toolbar + Table */}
        <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06]">
            <div className="relative flex-1 md:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Cari ID, nama toko, bank, no. rekening..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 pl-9 rounded-xl bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08] text-xs"
              />
            </div>
            <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
              <SelectTrigger className="h-9 w-full md:w-44 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs font-semibold">
                <SelectValue placeholder="Filter Status" />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                <SelectItem value="all" className="text-xs">Semua Status</SelectItem>
                <SelectItem value="PENDING" className="text-xs">Menunggu Transfer</SelectItem>
                <SelectItem value="COMPLETED" className="text-xs">Selesai</SelectItem>
                <SelectItem value="REJECTED" className="text-xs">Ditolak</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto">
            <Table className="w-full whitespace-nowrap min-w-[780px]">
              <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-5 py-3">
                    ID & Waktu
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Toko Merchant
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Rekening Tujuan
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right px-4">
                    Nominal
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Status
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right px-5">
                    Aksi
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  [1, 2, 3, 4].map((i) => (
                    <TableRow key={i} className="border-b border-border/50 dark:border-white/[0.05]">
                      <TableCell className="px-5 py-3.5"><Skeleton className="h-8 w-28 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-8 w-32 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-8 w-40 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-6 w-20 rounded-lg ml-auto" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-5 w-20 rounded-lg" /></TableCell>
                      <TableCell className="px-5"><Skeleton className="h-8 w-24 rounded-lg ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-xs text-muted-foreground">
                      Belum ada pengajuan penarikan dana yang cocok.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((w) => (
                    <TableRow key={w.id} className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors">
                      <TableCell className="px-5 py-3.5 whitespace-nowrap">
                        <p className="text-xs font-mono font-bold text-foreground">{w.id}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {w.createdAt
                            ? new Date(w.createdAt).toLocaleString("id-ID", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "-"}
                        </p>
                      </TableCell>
                      <TableCell className="px-4">
                        <p className="text-xs font-bold text-foreground truncate max-w-[160px]">
                          {w.shopName || w.shopId}
                        </p>
                        <p className="text-[10px] text-muted-foreground font-mono truncate max-w-[160px]">
                          {w.shopId}
                        </p>
                      </TableCell>
                      <TableCell className="px-4">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px] font-bold px-1.5 py-0 bg-neutral-100 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]">
                              <Building2 className="w-2.5 h-2.5 mr-1" />
                              {w.bankName}
                            </Badge>
                            <span className="text-xs font-mono font-bold text-foreground">
                              {w.accountNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(w.accountNumber);
                                toast({
                                  title: "No. Rekening Disalin",
                                  description: `${w.bankName} • ${w.accountNumber} (${w.accountHolder})`,
                                });
                              }}
                              className="p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-white/[0.06] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                              title="Salin Nomor Rekening"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            a.n <strong className="text-foreground/85">{w.accountHolder}</strong>
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right px-4 whitespace-nowrap">
                        <span className="text-xs font-headline font-bold text-foreground tabular-nums">
                          Rp {Number(w.amount || 0).toLocaleString("id-ID")}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          {w.status === "PENDING" ? (
                            <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 text-[10px] font-bold w-fit rounded-lg">
                              Menunggu Transfer
                            </Badge>
                          ) : w.status === "COMPLETED" ? (
                            <Badge className="bg-emerald-500/15 text-[#00AA5B] border border-emerald-500/25 text-[10px] font-bold w-fit rounded-lg">
                              Selesai
                            </Badge>
                          ) : (
                            <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25 text-[10px] font-bold w-fit rounded-lg">
                              Ditolak (Refund)
                            </Badge>
                          )}
                          {w.adminNote && (
                            <span className="text-[10px] text-muted-foreground truncate max-w-[160px]" title={w.adminNote}>
                              {w.adminNote}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right px-5 whitespace-nowrap">
                        {w.status === "PENDING" ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              onClick={() => handleOpenAction(w, "COMPLETED")}
                              className="h-8 px-3 rounded-xl bg-[#00AA5B] hover:bg-[#009950] text-white text-xs font-bold gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Selesai
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenAction(w, "REJECTED")}
                              className="h-8 px-3 rounded-xl border-rose-500/30 text-rose-500 bg-transparent hover:bg-rose-500/10 text-xs font-bold gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Tolak
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {w.processedAt
                              ? new Date(w.processedAt).toLocaleDateString("id-ID", {
                                  day: "2-digit",
                                  month: "short",
                                })
                              : "Selesai"}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>

        {/* Modal Konfirmasi Proses Penarikan */}
        <Dialog open={Boolean(selectedWd)} onOpenChange={(open) => !isSubmitting && !open && setSelectedWd(null)}>
          <DialogContent className="w-[calc(100%-24px)] max-w-md max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
            <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] space-y-1.5 text-left shrink-0">
              <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground flex items-center gap-2">
                {actionType === "COMPLETED" ? (
                  <CheckCircle2 className="w-4 h-4 text-[#00AA5B]" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-500" />
                )}
                {actionType === "COMPLETED"
                  ? "Konfirmasi Transfer Selesai"
                  : "Tolak Penarikan & Kembalikan Saldo"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
                {actionType === "COMPLETED"
                  ? "Pastikan dana sudah Anda transfer ke rekening tujuan di bawah ini sebelum menandai selesai."
                  : "Penolakan akan otomatis mengembalikan saldo ke Saldo Aktif toko penjual."}
              </DialogDescription>
            </DialogHeader>

            {selectedWd && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
                <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06] p-3.5 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Toko</span>
                    <span className="font-bold text-foreground">{selectedWd.shopName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Rekening Tujuan</span>
                    <span className="font-bold text-foreground font-mono">
                      {selectedWd.bankName} · {selectedWd.accountNumber}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Atas Nama</span>
                    <span className="font-semibold text-foreground/90">{selectedWd.accountHolder}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-border/60 dark:border-white/[0.06]">
                    <span className="font-bold text-foreground">Nominal Transfer</span>
                    <span className="font-headline font-black text-[#00AA5B] text-sm tabular-nums">
                      Rp {Number(selectedWd.amount || 0).toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground">
                    {actionType === "COMPLETED"
                      ? "Catatan / Nomor Referensi Transfer (Opsional)"
                      : "Alasan Penolakan"}
                  </Label>
                  <Input
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder={
                      actionType === "COMPLETED"
                        ? "Contoh: Ditransfer via BCA ref #123456"
                        : "Contoh: Nomor rekening tidak valid / nama tidak sesuai"
                    }
                    className="h-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                  />
                </div>
              </div>
            )}

            <DialogFooter className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 flex flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => setSelectedWd(null)}
                className="h-9 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] cursor-pointer"
              >
                Batal
              </Button>
              <Button
                type="button"
                disabled={isSubmitting}
                onClick={handleProcessWithdrawal}
                className={cn(
                  "h-9 px-4 rounded-xl text-white font-bold text-xs gap-1.5 cursor-pointer",
                  actionType === "COMPLETED"
                    ? "bg-[#00AA5B] hover:bg-[#009950]"
                    : "bg-rose-600 hover:bg-rose-700"
                )}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Memproses...
                  </>
                ) : actionType === "COMPLETED" ? (
                  "Ya, Tandai Sudah Ditransfer"
                ) : (
                  "Tolak & Refund Saldo"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
}
