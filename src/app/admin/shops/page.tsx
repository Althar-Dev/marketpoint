"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useFirestore, useUser } from "@/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Search,
  Plus,
  Store,
  ShieldCheck,
  Zap,
  Globe,
  ExternalLink,
  RefreshCw,
  Download,
  Ban,
  CheckCircle2,
  Loader2,
  Package,
  Trash2,
  AlertTriangle
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import Link from "next/link";

interface AdminShopRow {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string;
  status: string;
  city: string;
  province?: string;
  isVerified: boolean;
  isOfficial: boolean;
  createdAt: string | null;
  productsCount: number;
  totalSales: number;
  totalOrders: number;
  totalRevenue: number;
  ratingAvg: number;
  totalReviews: number;
  planId: string;
  planName: string;
}

const ITEMS_PER_PAGE = 15;

export default function AdminShopsPage() {
  const db = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<AdminShopRow | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const [apiShops, setApiShops] = useState<AdminShopRow[]>([]);
  const [fsShops, setFsShops] = useState<Record<string, any>>({});

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "ACTIVE" | "SUSPENDED">("all");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchShopAggregations = useCallback(async (isSilent = false) => {
    if (!user) return;
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/shops", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.shops)) {
        setApiShops(data.shops);
      }
    } catch (err: any) {
      if (!isSilent) {
        toast({
          variant: "destructive",
          title: "Gagal memuat metrik toko",
          description: err.message || "Terjadi kesalahan saat mengambil data PostgreSQL.",
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, toast]);

  // Realtime Firestore listener without orderBy filter so all shops appear immediately
  useEffect(() => {
    if (!db) return;
    const unsub = onSnapshot(
      collection(db, "shops"),
      (snap) => {
        const nextMap: Record<string, any> = {};
        snap.forEach((docSnap) => {
          nextMap[docSnap.id] = { id: docSnap.id, ...docSnap.data() };
        });
        setFsShops(nextMap);
        if (user) {
          fetchShopAggregations(true);
        } else {
          setLoading(false);
        }
      },
      (err) => {
        console.warn("Firestore shops listener warning:", err);
      }
    );
    return () => unsub();
  }, [db, user, fetchShopAggregations]);

  useEffect(() => {
    if (user) {
      fetchShopAggregations(false);
    }
  }, [user, fetchShopAggregations]);

  // Merge realtime Firestore snapshots with PostgreSQL metrics
  const shops = useMemo(() => {
    const map = new Map<string, AdminShopRow>();

    for (const row of apiShops) {
      map.set(row.id, row);
    }

    for (const [docId, fs] of Object.entries(fsShops)) {
      const existing = map.get(docId);
      let createdIso: string | null = existing?.createdAt || null;
      if (fs.createdAt?.seconds) {
        createdIso = new Date(fs.createdAt.seconds * 1000).toISOString();
      } else if (typeof fs.createdAt === "string") {
        createdIso = fs.createdAt;
      }

      const isOfficial = Boolean(
        fs.isOfficial || fs.official || fs.isOfficialStore || existing?.isOfficial
      );
      const isVerified = Boolean(
        fs.isVerified || fs.verified || isOfficial || existing?.isVerified
      );

      map.set(docId, {
        id: docId,
        name: fs.name || fs.shopName || existing?.name || docId,
        slug: fs.slug || existing?.slug || docId,
        logoUrl: fs.logoUrl || fs.logo || fs.photoURL || existing?.logoUrl || "",
        status: fs.status || existing?.status || "ACTIVE",
        city: fs.location?.city || fs.city || existing?.city || "-",
        province: fs.location?.province || existing?.province || "",
        isVerified,
        isOfficial,
        createdAt: createdIso,
        productsCount: existing?.productsCount ?? 0,
        totalSales: existing?.totalSales ?? 0,
        totalOrders: existing?.totalOrders ?? 0,
        totalRevenue: existing?.totalRevenue ?? 0,
        ratingAvg: existing?.ratingAvg ?? 0,
        totalReviews: existing?.totalReviews ?? 0,
        planId: existing?.planId || fs.subscription?.planId || "free",
        planName: existing?.planName || fs.subscription?.planName || "Free",
      });
    }

    return Array.from(map.values()).sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB - tA;
    });
  }, [apiShops, fsShops]);

  const stats = useMemo(() => {
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return {
      totalShops: shops.length,
      activeShops: shops.filter((s) => s.status === "ACTIVE").length,
      newLast30Days: shops.filter(
        (s) => s.createdAt && new Date(s.createdAt).getTime() >= thirtyDaysAgo
      ).length,
      officialVerified: shops.filter((s) => s.isVerified || s.isOfficial).length,
      totalProducts: shops.reduce((acc, s) => acc + (s.productsCount || 0), 0),
    };
  }, [shops]);

  const filteredShops = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return shops.filter((s) => {
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q);

      if (!matchesSearch) return false;
      if (statusFilter === "ACTIVE" && s.status !== "ACTIVE") return false;
      if (statusFilter === "SUSPENDED" && s.status === "ACTIVE") return false;
      return true;
    });
  }, [shops, searchTerm, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredShops.length / ITEMS_PER_PAGE));
  const paginatedShops = filteredShops.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  const handleToggleShopStatus = async (shop: AdminShopRow) => {
    if (!user) return;
    const nextStatus = shop.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    setUpdatingId(shop.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/shops", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shopId: shop.id, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memperbarui status toko.");
      }
      toast({
        title: "Status Toko Diperbarui",
        description: `Toko ${shop.name} sekarang berstatus ${nextStatus}.`,
      });
      await fetchShopAggregations(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal memperbarui toko",
        description: err.message,
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteShop = async () => {
    if (!user || !deleteCandidate) return;
    const cleanInput = deleteConfirmText.trim().toLowerCase();
    const expectedName = (deleteCandidate.name || "").trim().toLowerCase();

    if (cleanInput !== "hapus" && cleanInput !== "hapus toko" && (!expectedName || cleanInput !== expectedName)) {
      toast({
        variant: "destructive",
        title: "Konfirmasi tidak cocok",
        description: `Ketik "HAPUS" atau "${deleteCandidate.name}" untuk melanjutkan.`,
      });
      return;
    }

    setIsDeleting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/admin/shops?shopId=${encodeURIComponent(deleteCandidate.id)}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menghapus toko.");
      }

      toast({
        title: "Toko Berhasil Dihapus",
        description: data.message || `Toko "${deleteCandidate.name}" beserta seluruh datanya berhasil dihapus.`,
      });
      setDeleteCandidate(null);
      setDeleteConfirmText("");
      await fetchShopAggregations(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal menghapus toko",
        description: err.message,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ["ID", "Nama Toko", "Slug", "Status", "Paket", "Produk", "Terjual", "Kota", "Terdaftar"];
    const rows = filteredShops.map((s) => [
      s.id,
      `"${(s.name || "").replace(/"/g, '""')}"`,
      s.slug,
      s.status,
      s.planName,
      s.productsCount,
      s.totalSales,
      `"${(s.city || "-").replace(/"/g, '""')}"`,
      s.createdAt ? new Date(s.createdAt).toLocaleDateString("id-ID") : "-",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `daftar-toko-marketpoint-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!mounted) return null;

  return (
    <main className="p-3 md:p-6 lg:p-8 space-y-5 md:space-y-6 bg-[#F9FAFB] min-h-screen">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="hidden md:block">
          <h2 className="text-base md:text-lg font-medium tracking-tight text-[#212121]">
            Manajemen Toko
          </h2>
          <p className="text-[10px] md:text-[11px] text-muted-foreground font-medium">
            Data realtime seluruh merchant Firestore & metrik transaksi PostgreSQL VPS.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => fetchShopAggregations(true)}
            disabled={loading || refreshing}
            className="h-8 px-4 rounded-lg bg-white border-border/50 text-[10px] font-medium gap-2 cursor-pointer"
          >
            <RefreshCw className={cn("w-3 h-3", (loading || refreshing) && "animate-spin")} />
            {refreshing ? "Menyegarkan..." : "Segarkan Data"}
          </Button>
        </div>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {[
          { label: "Total Toko", value: stats.totalShops.toLocaleString("id-ID"), icon: Store, bg: "bg-green-50", color: "text-[#00AA5B]" },
          { label: "Toko Aktif", value: stats.activeShops.toLocaleString("id-ID"), icon: Zap, bg: "bg-green-50", color: "text-[#00AA5B]" },
          { label: "Toko Baru (30 Hari)", value: `+${stats.newLast30Days}`, icon: Plus, bg: "bg-blue-50", color: "text-blue-600" },
          { label: "Official & Verified", value: stats.officialVerified.toLocaleString("id-ID"), icon: ShieldCheck, bg: "bg-emerald-50", color: "text-emerald-600" },
        ].map((stat, idx) => (
          <Card key={idx} className="border-border/50 shadow-sm rounded-xl md:rounded-2xl bg-white overflow-hidden">
            <CardContent className="p-3.5 md:p-5 flex flex-col justify-between h-full">
              <div className="flex items-center justify-between mb-2">
                <div className={cn("p-1.5 rounded-lg", stat.bg)}>
                  <stat.icon className={cn("w-3.5 h-3.5", stat.color)} />
                </div>
              </div>
              <div>
                <p className="text-[8px] md:text-[9px] font-medium text-muted-foreground uppercase tracking-widest">
                  {stat.label}
                </p>
                {loading ? (
                  <Skeleton className="h-6 w-14 mt-1 rounded" />
                ) : (
                  <p className="text-sm md:text-lg font-medium text-[#212121] tracking-tight mt-0.5">
                    {stat.value}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-3 rounded-xl border border-border/50 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
          <Input
            placeholder="Cari nama toko, slug, kota, atau ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 pl-9 rounded-lg bg-slate-50/50 border-border/50 text-[10px] md:text-[11px] focus:ring-[#00AA5B]/10"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0">
          <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
            <SelectTrigger className="h-8 w-32 md:w-36 rounded-lg border-border/50 bg-white text-[10px] font-medium">
              <Globe className="w-3 h-3 mr-1.5 opacity-50 shrink-0" />
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border">
              <SelectItem value="all" className="text-[10px]">Semua Status</SelectItem>
              <SelectItem value="ACTIVE" className="text-[10px]">Aktif</SelectItem>
              <SelectItem value="SUSPENDED" className="text-[10px]">Ditangguhkan</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            onClick={handleExportCsv}
            disabled={filteredShops.length === 0}
            className="h-8 px-3 rounded-lg border-border/50 text-[10px] font-medium gap-1.5 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Download className="w-3 h-3" />
            Ekspor CSV
          </Button>
        </div>
      </div>

      {/* Shops Table */}
      <Card className="border-border/50 shadow-sm rounded-xl md:rounded-2xl bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50/50 border-b border-border/50">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[9px] font-medium text-muted-foreground uppercase tracking-widest px-6 h-10">
                  Toko & Paket
                </TableHead>
                <TableHead className="text-[9px] font-medium text-muted-foreground uppercase tracking-widest h-10">
                  Status
                </TableHead>
                <TableHead className="text-[9px] font-medium text-muted-foreground uppercase tracking-widest h-10">
                  Produk & Penjualan
                </TableHead>
                <TableHead className="text-[9px] font-medium text-muted-foreground uppercase tracking-widest h-10">
                  Lokasi & Terdaftar
                </TableHead>
                <TableHead className="text-[9px] font-medium text-muted-foreground uppercase tracking-widest text-right px-6 h-10">
                  Aksi
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                [1, 2, 3, 4, 5].map((i) => (
                  <TableRow key={i} className="border-b border-border/30">
                    <TableCell className="px-6 py-4"><Skeleton className="h-8 w-44 rounded-lg" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-20 rounded-lg" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24 rounded-lg" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-28 rounded-lg" /></TableCell>
                    <TableCell className="px-6"><Skeleton className="h-7 w-14 rounded-lg ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : paginatedShops.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
                    Tidak ada toko yang sesuai dengan filter.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedShops.map((s) => (
                  <TableRow key={s.id} className="border-b border-border/30 hover:bg-slate-50/30 transition-colors group">
                    <TableCell className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8 rounded-lg border border-border/40 shadow-sm shrink-0">
                          <AvatarImage src={s.logoUrl} />
                          <AvatarFallback className="bg-green-50 text-[#00AA5B] text-[9px] font-medium uppercase">
                            {s.name?.substring(0, 1) || "T"}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-medium text-[#2E3137] truncate max-w-[180px]">
                              {s.name}
                            </span>
                            {(s.isOfficial || s.isVerified) && (
                              <ShieldCheck className="w-3 h-3 text-[#00AA5B] shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] text-muted-foreground truncate font-medium">
                              @{s.slug}
                            </span>
                            <span className="text-[8px] text-muted-foreground/30">•</span>
                            <span className="text-[9px] font-semibold uppercase text-indigo-600">
                              {s.planName || s.planId}
                            </span>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[8px] font-medium px-2 py-0 rounded-md border-none",
                          s.status === "ACTIVE"
                            ? "bg-green-50 text-green-700"
                            : "bg-orange-50 text-orange-700"
                        )}
                      >
                        {s.status === "ACTIVE" ? "AKTIF" : "SUSPEN"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-[10px] font-medium text-[#2E3137]">
                          {s.productsCount} Produk • {s.totalSales} Terjual
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          Omzet: Rp {Number(s.totalRevenue || 0).toLocaleString("id-ID")}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-[10px] text-[#2E3137] font-medium">
                          {s.city || "-"}
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          {s.createdAt
                            ? new Date(s.createdAt).toLocaleDateString("id-ID", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "-"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right px-6">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          asChild
                          variant="ghost"
                          size="icon"
                          title="Kunjungi Toko"
                          className="h-7 w-7 rounded-lg text-muted-foreground hover:text-[#00AA5B] hover:bg-green-50"
                        >
                          <Link href={`/${s.slug}`} target="_blank">
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={updatingId === s.id}
                          onClick={() => handleToggleShopStatus(s)}
                          title={s.status === "ACTIVE" ? "Tangguhkan Toko" : "Aktifkan Toko"}
                          className={cn(
                            "h-7 w-7 rounded-lg cursor-pointer",
                            s.status === "ACTIVE"
                              ? "text-muted-foreground hover:text-rose-600 hover:bg-rose-50"
                              : "text-emerald-600 hover:bg-emerald-50"
                          )}
                        >
                          {updatingId === s.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : s.status === "ACTIVE" ? (
                            <Ban className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={updatingId === s.id || isDeleting}
                          onClick={() => {
                            setDeleteConfirmText("");
                            setDeleteCandidate(s);
                          }}
                          title="Hapus Toko & Semua Aset Terkait"
                          className="h-7 w-7 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Info */}
        <div className="p-4 border-t border-border/30 flex items-center justify-between bg-slate-50/20">
          <p className="text-[9px] text-muted-foreground font-medium uppercase tracking-widest px-2">
            Menampilkan {paginatedShops.length} dari {filteredShops.length} Toko
          </p>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((c) => Math.max(1, c - 1))}
              className="h-7 px-3 rounded-lg border-border/50 bg-white text-[9px] font-medium disabled:opacity-50"
            >
              Sebelumnya
            </Button>
            <span className="text-[10px] text-muted-foreground px-1.5">
              {currentPage}/{totalPages}
            </span>
            <Button
              variant="outline"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((c) => Math.min(totalPages, c + 1))}
              className="h-7 px-3 rounded-lg border-border/50 bg-white text-[9px] font-medium hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              Berikutnya
            </Button>
          </div>
        </div>
      </Card>

      {/* Bottom Live Insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-border/50 border-dashed bg-slate-50/30 rounded-xl md:rounded-2xl p-4 flex items-start gap-3">
          <div className="h-8 w-8 rounded-lg bg-green-50 flex items-center justify-center border border-green-100/50 shrink-0">
            <ShieldCheck className="w-4 h-4 text-[#00AA5B] opacity-70" />
          </div>
          <div>
            <h3 className="text-[11px] font-medium text-[#2E3137]">Status Verifikasi Toko</h3>
            <p className="text-[9px] text-muted-foreground mt-0.5 leading-relaxed font-medium">
              Saat ini terdapat <b>{stats.officialVerified} toko</b> berstatus Official/Verified dari total <b>{stats.totalShops} toko</b> terdaftar.
            </p>
          </div>
        </Card>
        <Card className="border-border/50 border-dashed bg-slate-50/30 rounded-xl md:rounded-2xl p-4 flex items-start gap-3">
          <div className="h-8 w-8 rounded-lg bg-green-50 flex items-center justify-center border border-green-100/50 shrink-0">
            <Package className="w-4 h-4 text-[#00AA5B] opacity-70" />
          </div>
          <div>
            <h3 className="text-[11px] font-medium text-[#2E3137]">Ringkasan Ekosistem Merchant</h3>
            <p className="text-[9px] text-muted-foreground mt-0.5 leading-relaxed font-medium">
              Terdapat <b>{stats.totalProducts} produk aktif</b> yang dikelola oleh <b>{stats.activeShops} toko aktif</b>, dengan {stats.newLast30Days} pendaftaran toko baru dalam 30 hari terakhir.
            </p>
          </div>
        </Card>
      </div>

      {/* Delete Shop Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteCandidate)}
        onOpenChange={(open) => {
          if (!isDeleting && !open) {
            setDeleteCandidate(null);
            setDeleteConfirmText("");
          }
        }}
      >
        <DialogContent className="max-w-md p-6 rounded-2xl">
          <DialogHeader className="space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900">
                Hapus Toko &quot;{deleteCandidate?.name}&quot;?
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-1 leading-relaxed">
                Tindakan ini <strong className="text-rose-600">permanen dan tidak dapat dibatalkan</strong>. Semua yang terkait dengan toko ini akan ikut terhapus:
              </DialogDescription>
            </div>
          </DialogHeader>

          <ul className="text-[11px] text-slate-600 space-y-1.5 bg-rose-50/60 border border-rose-200 rounded-xl p-3 list-disc list-inside">
            <li>Profil toko Firestore, subkoleksi (staf/admin, voucher, order, audit log), serta reset akun pemilik.</li>
            <li>Seluruh <b>{deleteCandidate?.productsCount || 0} produk</b>, lisensi key, ulasan, langganan, dan saldo toko di PostgreSQL.</li>
            <li>Seluruh gambar logo, banner, foto produk, dan file produk digital di Cloudflare R2.</li>
          </ul>

          <div className="space-y-1.5 pt-1">
            <Label className="text-xs font-bold text-slate-700">
              Ketik <span className="text-rose-600 underline font-black">HAPUS</span> atau nama toko untuk konfirmasi:
            </Label>
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={`Ketik "HAPUS" atau "${deleteCandidate?.name || ""}"`}
              disabled={isDeleting}
              className="h-9 rounded-xl text-xs font-bold border-rose-200 focus:border-rose-500"
            />
          </div>

          <DialogFooter className="flex-col-reverse sm:flex-row gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => {
                setDeleteCandidate(null);
                setDeleteConfirmText("");
              }}
              className="h-9 rounded-xl text-xs font-bold"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                isDeleting ||
                (deleteConfirmText.trim().toLowerCase() !== "hapus" &&
                  deleteConfirmText.trim().toLowerCase() !== "hapus toko" &&
                  deleteConfirmText.trim().toLowerCase() !== (deleteCandidate?.name || "").trim().toLowerCase())
              }
              onClick={handleDeleteShop}
              className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Menghapus Toko...
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Toko Permanen
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
