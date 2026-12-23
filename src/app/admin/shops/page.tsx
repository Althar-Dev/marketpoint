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
  AlertTriangle,
  Clock,
  ShieldAlert,
  Award,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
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
  settlementPartnerApproved?: boolean;
  isRiskRestricted?: boolean;
  settlementDaysOverride?: number | null;
  riskNote?: string;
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

  // State Modal Kurasi Settlement & Risk Control
  const [curationShop, setCurationShop] = useState<AdminShopRow | null>(null);
  const [curationPartnerApproved, setCurationPartnerApproved] = useState(false);
  const [curationRestricted, setCurationRestricted] = useState(false);
  const [curationOverrideDays, setCurationOverrideDays] = useState("");
  const [curationRiskNote, setCurationRiskNote] = useState("");
  const [isSavingCuration, setIsSavingCuration] = useState(false);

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
        settlementPartnerApproved: Boolean(fs.settlementPartnerApproved || fs.isOfficialPartner),
        isRiskRestricted: Boolean(fs.isRiskRestricted),
        settlementDaysOverride: fs.settlementDaysOverride ? Number(fs.settlementDaysOverride) : null,
        riskNote: typeof fs.riskNote === "string" ? fs.riskNote : "",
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

  const openCurationModal = (shop: AdminShopRow) => {
    setCurationShop(shop);
    setCurationPartnerApproved(Boolean(shop.settlementPartnerApproved));
    setCurationRestricted(Boolean(shop.isRiskRestricted));
    setCurationOverrideDays(shop.settlementDaysOverride ? String(shop.settlementDaysOverride) : "");
    setCurationRiskNote(shop.riskNote || "");
  };

  const handleSaveCuration = async () => {
    if (!user || !curationShop) return;
    setIsSavingCuration(true);
    try {
      const token = await user.getIdToken();
      const parsedOverride = curationOverrideDays.trim() ? Number(curationOverrideDays.trim()) : null;
      if (parsedOverride !== null && (Number.isNaN(parsedOverride) || parsedOverride < 2 || parsedOverride > 60)) {
        toast({
          variant: "destructive",
          title: "Override Masa Tahan Tidak Valid",
          description: "Isi antara 2 sampai 60 hari, atau kosongkan untuk perhitungan otomatis.",
        });
        setIsSavingCuration(false);
        return;
      }

      const res = await fetch("/api/admin/shops", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shopId: curationShop.id,
          settlementPartnerApproved: curationRestricted ? false : curationPartnerApproved,
          isRiskRestricted: curationRestricted,
          settlementDaysOverride: parsedOverride,
          riskNote: curationRiskNote,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menyimpan pengaturan settlement & risiko.");
      }

      toast({
        title: "Kurasi Settlement Disimpan",
        description: `Pengaturan settlement & risiko untuk ${curationShop.name} berhasil diperbarui.`,
      });
      setCurationShop(null);
      await fetchShopAggregations(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal menyimpan kurasi",
        description: err.message,
      });
    } finally {
      setIsSavingCuration(false);
    }
  };

  const getShopSettlementPreview = (s: AdminShopRow) => {
    if ((s.planId || "").toLowerCase() === "admin") {
      return {
        label: "Admin Store",
        days: 0,
        badgeClass: "bg-amber-50 text-amber-700 border-amber-300",
      };
    }
    if (s.isRiskRestricted) {
      return {
        label: "Restricted",
        days: s.settlementDaysOverride || 15,
        badgeClass: "bg-red-50 text-red-700 border-red-200",
      };
    }
    const ageDays = s.createdAt
      ? Math.max(0, Math.floor((Date.now() - new Date(s.createdAt).getTime()) / (24 * 60 * 60 * 1000)))
      : 0;
    const isSub = s.isVerified || s.isOfficial || ["plus", "pro", "prime", "admin"].includes((s.planId || "").toLowerCase());
    const rating = s.totalReviews > 0 ? s.ratingAvg : 5.0;

    if (s.settlementPartnerApproved && (s.isOfficial || s.planId === "prime") && s.totalOrders >= 100 && ageDays >= 60 && rating >= 4.9) {
      return {
        label: "Priority",
        days: s.settlementDaysOverride || 2,
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      };
    }
    if (s.totalOrders >= (isSub ? 30 : 50) && ageDays >= 30 && rating >= 4.8) {
      return {
        label: "Express",
        days: s.settlementDaysOverride || 3,
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    }
    if (s.totalOrders >= 10 && ageDays >= 14 && rating >= 4.5) {
      return {
        label: "Standard",
        days: s.settlementDaysOverride || (isSub ? 4 : 5),
        badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      };
    }
    return {
      label: "Reguler",
      days: s.settlementDaysOverride || 7,
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    };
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
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16">
        {/* Header Section */}
        <div className="flex items-center justify-between gap-3">
          <div className="hidden sm:block space-y-1">
            <h2 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
              Manajemen Toko
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Data realtime seluruh merchant Firestore & metrik transaksi PostgreSQL VPS.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => fetchShopAggregations(true)}
            disabled={loading || refreshing}
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-[#141414] border-border/70 dark:border-white/[0.08] text-xs font-semibold gap-1.5 ml-auto sm:ml-0 cursor-pointer"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", (loading || refreshing) && "animate-spin text-[#00AA5B]")} />
            {refreshing ? "Menyegarkan..." : "Segarkan Data"}
          </Button>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {[
            { label: "Total Toko", value: stats.totalShops.toLocaleString("id-ID"), icon: Store, bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20", color: "text-[#00AA5B]" },
            { label: "Toko Aktif", value: stats.activeShops.toLocaleString("id-ID"), icon: Zap, bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20", color: "text-[#00AA5B]" },
            { label: "Toko Baru (30 Hari)", value: `+${stats.newLast30Days}`, icon: Plus, bg: "bg-blue-50 dark:bg-blue-500/10 border-blue-200/70 dark:border-blue-500/20", color: "text-blue-600 dark:text-blue-400" },
            { label: "Official & Verified", value: stats.officialVerified.toLocaleString("id-ID"), icon: ShieldCheck, bg: "bg-purple-50 dark:bg-purple-500/10 border-purple-200/70 dark:border-purple-500/20", color: "text-purple-600 dark:text-purple-400" },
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
                  <Skeleton className="h-7 w-14 rounded-md" />
                ) : (
                  <p className="text-xl sm:text-2xl font-headline font-black text-foreground tracking-tight tabular-nums">
                    {stat.value}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Unified Shops Card: Filter Toolbar + Table + Pagination */}
        <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06]">
            <div className="relative flex-1 md:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Cari nama toko, slug, kota, atau ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 pl-9 rounded-xl bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08] text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
                <SelectTrigger className="h-9 w-36 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs font-semibold">
                  <Globe className="w-3.5 h-3.5 mr-1.5 opacity-60 shrink-0" />
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                  <SelectItem value="all" className="text-xs">Semua Status</SelectItem>
                  <SelectItem value="ACTIVE" className="text-xs">Aktif</SelectItem>
                  <SelectItem value="SUSPENDED" className="text-xs">Ditangguhkan</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                onClick={handleExportCsv}
                disabled={filteredShops.length === 0}
                className="h-9 px-3.5 rounded-xl border-border/70 dark:border-white/[0.08] bg-transparent text-xs font-semibold gap-1.5 hover:bg-neutral-50 dark:hover:bg-white/[0.05] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor CSV
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table className="w-full whitespace-nowrap min-w-[820px]">
              <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-5 py-3">
                    Toko & Paket
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Status
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Settlement & Risiko
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Produk & Penjualan
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Lokasi & Terdaftar
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right px-5">
                    Aksi
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  [1, 2, 3, 4, 5].map((i) => (
                    <TableRow key={i} className="border-b border-border/50 dark:border-white/[0.05]">
                      <TableCell className="px-5 py-3.5"><Skeleton className="h-9 w-44 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-5 w-16 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-5 w-24 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-4 w-28 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-4 w-24 rounded-lg" /></TableCell>
                      <TableCell className="px-5"><Skeleton className="h-8 w-24 rounded-lg ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : paginatedShops.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-xs text-muted-foreground">
                      Tidak ada toko yang sesuai dengan filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedShops.map((s) => (
                    <TableRow key={s.id} className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors">
                      <TableCell className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 rounded-xl border border-border/70 dark:border-white/[0.08] shrink-0">
                            <AvatarImage src={s.logoUrl} />
                            <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold rounded-xl uppercase">
                              {s.name?.substring(0, 1) || "T"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-foreground truncate max-w-[180px]">
                                {s.name}
                              </span>
                              {(s.isOfficial || s.isVerified) && (
                                <ShieldCheck className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] text-muted-foreground truncate">
                                @{s.slug}
                              </span>
                              <span className="text-[10px] text-muted-foreground/40">·</span>
                              <span className="text-[10px] font-bold uppercase text-indigo-500">
                                {s.planName || s.planId}
                              </span>
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-bold px-2 py-0.5 rounded-lg border",
                            s.status === "ACTIVE"
                              ? "bg-emerald-500/10 text-[#00AA5B] border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                          )}
                        >
                          {s.status === "ACTIVE" ? "AKTIF" : "SUSPEN"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4">
                        {(() => {
                          const sp = getShopSettlementPreview(s);
                          return (
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant="outline"
                                  className={cn("text-[10px] font-bold px-2 py-0.5 rounded-lg border tabular-nums", sp.badgeClass)}
                                >
                                  {sp.days === 0 ? `${sp.label} · Bebas` : `${sp.label} · H+${sp.days}`}
                                </Badge>
                                {s.settlementPartnerApproved && !s.isRiskRestricted && (
                                  <span title="Priority Approved">
                                    <Award className="w-3.5 h-3.5 text-amber-500" />
                                  </span>
                                )}
                              </div>
                              {s.settlementDaysOverride ? (
                                <span className="text-[10px] font-semibold text-amber-500">
                                  Override manual: H+{s.settlementDaysOverride}
                                </span>
                              ) : s.isRiskRestricted ? (
                                <span className="text-[10px] font-semibold text-rose-500">
                                  Pengawasan risiko aktif
                                </span>
                              ) : null}
                            </div>
                          );
                        })()}
                      </TableCell>
                      <TableCell className="px-4">
                        <div className="flex flex-col tabular-nums">
                          <span className="text-xs font-bold text-foreground">
                            {s.productsCount} Produk · {s.totalSales} Terjual
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            Omzet: Rp {Number(s.totalRevenue || 0).toLocaleString("id-ID")}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-4">
                        <div className="flex flex-col">
                          <span className="text-xs text-foreground font-semibold">
                            {s.city || "-"}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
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
                      <TableCell className="text-right px-5">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openCurationModal(s)}
                            title="Kurasi Settlement & Risk Control"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-amber-500 hover:bg-amber-500/10 cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            asChild
                            variant="ghost"
                            size="icon"
                            title="Kunjungi Toko"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-[#00AA5B] hover:bg-[#00AA5B]/10"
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
                              "h-8 w-8 rounded-lg cursor-pointer",
                              s.status === "ACTIVE"
                                ? "text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                                : "text-[#00AA5B] hover:bg-[#00AA5B]/10"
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
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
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
          <div className="px-4 sm:px-5 py-3.5 border-t border-border/60 dark:border-white/[0.06] flex items-center justify-between bg-[#FAFAFA] dark:bg-[#0F0F0F]">
            <p className="text-[11px] text-muted-foreground font-semibold tabular-nums">
              Menampilkan {paginatedShops.length} dari {filteredShops.length} Toko
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((c) => Math.max(1, c - 1))}
                className="h-8 px-3 rounded-xl border-border/70 dark:border-white/[0.08] bg-transparent text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Sebelumnya
              </Button>
              <span className="text-xs text-muted-foreground font-semibold px-1.5 tabular-nums">
                {currentPage}/{totalPages}
              </span>
              <Button
                variant="outline"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((c) => Math.min(totalPages, c + 1))}
                className="h-8 px-3 rounded-xl border-border/70 dark:border-white/[0.08] bg-transparent text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-white/[0.05] disabled:opacity-50 cursor-pointer"
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </Card>

        {/* Bottom Live Insights */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border border-dashed border-border/80 dark:border-white/[0.12] bg-white dark:bg-[#141414] rounded-2xl p-4 flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#00AA5B]" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-foreground">Status Verifikasi Toko</h3>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                Saat ini terdapat <b className="text-foreground">{stats.officialVerified} toko</b> berstatus Official/Verified dari total <b className="text-foreground">{stats.totalShops} toko</b> terdaftar.
              </p>
            </div>
          </Card>
          <Card className="border border-dashed border-border/80 dark:border-white/[0.12] bg-white dark:bg-[#141414] rounded-2xl p-4 flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4 text-[#00AA5B]" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-foreground">Ringkasan Ekosistem Merchant</h3>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                Terdapat <b className="text-foreground">{stats.totalProducts} produk aktif</b> yang dikelola oleh <b className="text-foreground">{stats.activeShops} toko aktif</b>, dengan {stats.newLast30Days} pendaftaran toko baru dalam 30 hari terakhir.
              </p>
            </div>
          </Card>
        </div>

        {/* Settlement & Risk Curation Dialog */}
        <Dialog
          open={Boolean(curationShop)}
          onOpenChange={(open) => {
            if (!isSavingCuration && !open) {
              setCurationShop(null);
            }
          }}
        >
          <DialogContent className="w-[calc(100%-24px)] max-w-md max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
            <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] shrink-0 text-left">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-500 shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <DialogTitle className="text-sm font-headline font-bold text-foreground truncate">
                    Kurasi Settlement & Risk Control
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground truncate">
                    {curationShop?.name} (@{curationShop?.slug}) · Paket {curationShop?.planName || curationShop?.planId}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            {curationShop && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-2 bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06] rounded-xl p-3 text-center">
                  <div>
                    <p className="text-[10px] text-muted-foreground">Pesanan</p>
                    <p className="font-bold text-foreground mt-0.5 tabular-nums">{curationShop.totalOrders}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Rating</p>
                    <p className="font-bold text-foreground mt-0.5 tabular-nums">
                      ★ {(curationShop.totalReviews > 0 ? curationShop.ratingAvg : 5).toFixed(1)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Usia Toko</p>
                    <p className="font-bold text-foreground mt-0.5 tabular-nums">
                      {curationShop.createdAt
                        ? `${Math.max(0, Math.floor((Date.now() - new Date(curationShop.createdAt).getTime()) / (24 * 60 * 60 * 1000)))} hr`
                        : "0 hr"}
                    </p>
                  </div>
                </div>

                <div className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/10">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-amber-500" />
                      Setujui Official Partner (Priority H+2)
                    </Label>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Aktifkan jika toko Official Store memenuhi syarat reputasi (≥ 100 pembeli unik, usia ≥ 60 hr, rating ≥ 4.9, komplain &lt; 1%).
                    </p>
                  </div>
                  <Switch
                    checked={curationPartnerApproved && !curationRestricted}
                    disabled={curationRestricted}
                    onCheckedChange={(v) => setCurationPartnerApproved(v)}
                    className="data-[state=checked]:bg-[#00AA5B]"
                  />
                </div>

                <div className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-rose-500/25 bg-rose-500/10">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold text-rose-500 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Tandai Restricted (H+15)
                    </Label>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Membekukan akselerasi subscription, menurunkan limit tarik ke Rp 250.000/hari, dan menahan saldo selama 15 hari.
                    </p>
                  </div>
                  <Switch
                    checked={curationRestricted}
                    onCheckedChange={(v) => {
                      setCurationRestricted(v);
                      if (v) setCurationPartnerApproved(false);
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground">
                    Override Masa Tahan / Anomaly Hold (Hari, Opsional)
                  </Label>
                  <Input
                    type="number"
                    min={2}
                    max={60}
                    value={curationOverrideDays}
                    onChange={(e) => setCurationOverrideDays(e.target.value)}
                    placeholder="Kosongkan untuk otomatis (misal isi 14 atau 30)"
                    className="h-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground">
                    Catatan Kurasi / Risiko (Internal)
                  </Label>
                  <Input
                    value={curationRiskNote}
                    onChange={(e) => setCurationRiskNote(e.target.value)}
                    placeholder="Contoh: Lolos audit Priority / Ditahan karena lonjakan transaksi"
                    className="h-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                  />
                </div>
              </div>
            )}

            <DialogFooter className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 flex flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isSavingCuration}
                onClick={() => setCurationShop(null)}
                className="h-9 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] cursor-pointer"
              >
                Batal
              </Button>
              <Button
                type="button"
                disabled={isSavingCuration}
                onClick={handleSaveCuration}
                className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#009950] text-white font-bold text-xs gap-1.5 cursor-pointer"
              >
                {isSavingCuration ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Simpan Pengaturan"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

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
          <DialogContent className="w-[calc(100%-24px)] max-w-md max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
            <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] space-y-2.5 text-left shrink-0">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-500">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
                  Hapus Toko &quot;{deleteCandidate?.name}&quot;?
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  Tindakan ini <strong className="text-rose-500">permanen dan tidak dapat dibatalkan</strong>. Semua yang terkait dengan toko ini akan ikut terhapus:
                </DialogDescription>
              </div>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <ul className="text-xs text-foreground/85 space-y-1.5 bg-rose-500/10 border border-rose-500/25 rounded-xl p-3.5 list-disc list-inside">
                <li>Profil toko Firestore, subkoleksi (staf/admin, voucher, order, audit log), serta reset akun pemilik.</li>
                <li>Seluruh <b>{deleteCandidate?.productsCount || 0} produk</b>, lisensi key, ulasan, langganan, dan saldo toko di PostgreSQL.</li>
                <li>Seluruh gambar logo, banner, foto produk, dan file produk digital di Cloudflare R2.</li>
              </ul>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-foreground">
                  Ketik <span className="text-rose-500 underline font-bold">HAPUS</span> atau nama toko untuk konfirmasi:
                </Label>
                <Input
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={`Ketik "HAPUS" atau "${deleteCandidate?.name || ""}"`}
                  disabled={isDeleting}
                  className="h-9 rounded-xl text-xs font-semibold bg-neutral-50 dark:bg-[#0F0F0F] border-rose-500/30"
                />
              </div>
            </div>

            <DialogFooter className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 flex flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => {
                  setDeleteCandidate(null);
                  setDeleteConfirmText("");
                }}
                className="h-9 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] cursor-pointer"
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
      </div>
    </main>
  );
}
