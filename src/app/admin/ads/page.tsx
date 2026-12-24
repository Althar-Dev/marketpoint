"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Megaphone,
  Plus,
  Eye,
  MousePointerClick,
  Wallet,
  Sparkles,
  Pause,
  Play,
  Trash2,
  Pencil,
  RefreshCw,
  Loader2,
  Package,
  Clock,
  Search,
  Gift,
  CheckCircle2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useUser } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface SponsoredPackage {
  id: string;
  name: string;
  description: string;
  durationDays: number;
  price: number;
  badgeText?: string | null;
  sortOrder: number;
  isActive: boolean;
}

interface SponsoredCampaign {
  id: string;
  productId: string;
  variantName?: string | null;
  productTitle?: string;
  productImage?: string | null;
  shopId: string;
  packageName: string;
  durationDays: number;
  pricePaid: number;
  startsAt: string;
  endsAt: string;
  status: "ACTIVE" | "PAUSED" | "EXPIRED";
  effectiveStatus: "ACTIVE" | "PAUSED" | "EXPIRED";
  impressions: number;
  clicks: number;
  isManual: boolean;
  notes?: string | null;
}

function formatRemaining(endsAt: string): string {
  const diffMs = new Date(endsAt).getTime() - Date.now();
  if (diffMs <= 0) return "Berakhir";
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  if (days > 0) return `${days} hari ${hours} jam lagi`;
  return `${Math.max(1, hours)} jam lagi`;
}

export default function AdminSponsoredAdsPage() {
  const { user } = useUser();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [packages, setPackages] = useState<SponsoredPackage[]>([]);
  const [campaigns, setCampaigns] = useState<SponsoredCampaign[]>([]);
  const [stats, setStats] = useState({
    activeCount: 0,
    totalCampaigns: 0,
    totalRevenue: 0,
    totalImpressions: 0,
    totalClicks: 0,
  });

  const [campaignSearch, setCampaignSearch] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Package Modal
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<Partial<SponsoredPackage>>({
    name: "",
    description: "",
    durationDays: 7,
    price: 30000,
    badgeText: "",
    sortOrder: 0,
    isActive: true,
  });
  const [savingPkg, setSavingPkg] = useState(false);

  // Manual Sponsor Modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [manualSearch, setManualSearch] = useState("");
  const [manualProductId, setManualProductId] = useState("");
  const [manualVariantName, setManualVariantName] = useState("");
  const [manualDays, setManualDays] = useState(7);
  const [manualNotes, setManualNotes] = useState("");
  const [savingManual, setSavingManual] = useState(false);

  const fetchAdminData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/sponsored?mode=admin", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = await res.json();
      if (data?.success) {
        setPackages(Array.isArray(data.packages) ? data.packages : []);
        setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
        if (data.stats) setStats(data.stats);
      }
    } catch (err) {
      console.error("Gagal memuat data admin ads:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchProductsForManual = async () => {
    try {
      const res = await fetch("/api/products", { cache: "no-store" });
      const data = await res.json();
      if (data?.success && Array.isArray(data.products)) {
        setAllProducts(data.products);
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const filteredCampaigns = useMemo(() => {
    const q = campaignSearch.trim().toLowerCase();
    if (!q) return campaigns;
    return campaigns.filter(
      (c) =>
        String(c.productTitle || "").toLowerCase().includes(q) ||
        String(c.productId || "").toLowerCase().includes(q) ||
        String(c.shopId || "").toLowerCase().includes(q) ||
        String(c.packageName || "").toLowerCase().includes(q)
    );
  }, [campaigns, campaignSearch]);

  const filteredManualProducts = useMemo(() => {
    const q = manualSearch.trim().toLowerCase();
    const list = q
      ? allProducts.filter((p) => String(p.title || "").toLowerCase().includes(q))
      : allProducts;
    return list.slice(0, 30);
  }, [allProducts, manualSearch]);

  const selectedManualProduct = useMemo(
    () => allProducts.find((p) => String(p.id) === manualProductId) || null,
    [allProducts, manualProductId]
  );

  const selectedManualVariants = useMemo(() => {
    const vars = selectedManualProduct?.attributes?.variants;
    return Array.isArray(vars) ? vars.filter((v: any) => v && v.name) : [];
  }, [selectedManualProduct]);

  const openNewPackageModal = () => {
    setEditingPkg({
      name: "",
      description: "",
      durationDays: 7,
      price: 30000,
      badgeText: "",
      sortOrder: packages.length + 1,
      isActive: true,
    });
    setPkgModalOpen(true);
  };

  const openEditPackageModal = (pkg: SponsoredPackage) => {
    setEditingPkg({ ...pkg, badgeText: pkg.badgeText || "" });
    setPkgModalOpen(true);
  };

  const handleSavePackage = async () => {
    if (!user || !editingPkg.name?.trim()) return;
    setSavingPkg(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/sponsored", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "upsert_package",
          ...editingPkg,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast({ variant: "destructive", title: "Gagal", description: data.error || "Gagal menyimpan paket." });
        return;
      }
      toast({ title: "Paket Disimpan", description: `Paket "${editingPkg.name}" berhasil diperbarui.` });
      setPkgModalOpen(false);
      await fetchAdminData();
    } finally {
      setSavingPkg(false);
    }
  };

  const handleDeletePackage = async (pkg: SponsoredPackage) => {
    if (!user) return;
    setActionLoadingId(pkg.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/sponsored?type=package&id=${encodeURIComponent(pkg.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: "Paket Dihapus", description: `Paket "${pkg.name}" telah dihapus.` });
        await fetchAdminData();
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleToggleCampaign = async (c: SponsoredCampaign) => {
    if (!user || c.effectiveStatus === "EXPIRED") return;
    const nextStatus = c.effectiveStatus === "ACTIVE" ? "PAUSED" : "ACTIVE";
    setActionLoadingId(c.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/sponsored", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ campaignId: c.id, status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: nextStatus === "ACTIVE" ? "Kampanye Diaktifkan" : "Kampanye Dijeda" });
        await fetchAdminData();
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeleteCampaign = async (c: SponsoredCampaign) => {
    if (!user) return;
    setActionLoadingId(c.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/sponsored?type=campaign&id=${encodeURIComponent(c.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: "Kampanye Dihapus" });
        await fetchAdminData();
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleOpenManualModal = () => {
    setManualSearch("");
    setManualProductId("");
    setManualVariantName("");
    setManualDays(7);
    setManualNotes("");
    setManualModalOpen(true);
    if (allProducts.length === 0) fetchProductsForManual();
  };

  const handleCreateManualSponsor = async () => {
    if (!user || !manualProductId) return;
    setSavingManual(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/sponsored", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "manual_sponsor",
          productId: manualProductId,
          variantName: manualVariantName || null,
          durationDays: manualDays,
          notes: manualNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast({ variant: "destructive", title: "Gagal", description: data.error || "Gagal mengaktifkan sponsor manual." });
        return;
      }
      toast({ title: "Sponsor Manual Aktif", description: data.message });
      setManualModalOpen(false);
      await fetchAdminData();
    } finally {
      setSavingManual(false);
    }
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Manajemen Iklan Bersponsor
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Kelola paket durasi, pantau kampanye seller, dan aktifkan slot sponsor manual.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={fetchAdminData} className="rounded-xl h-9 text-xs">
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Refresh
          </Button>
          <Button
            onClick={handleOpenManualModal}
            className="bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold rounded-xl h-9 text-xs"
          >
            <Gift className="w-3.5 h-3.5 mr-1.5" />
            Sponsor Manual
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Iklan Aktif</p>
              {loading ? (
                <Skeleton className="h-7 w-12 mt-1.5 rounded-md" />
              ) : (
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stats.activeCount}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#00AA5B] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Pendapatan Iklan</p>
              {loading ? (
                <Skeleton className="h-7 w-28 mt-1.5 rounded-md" />
              ) : (
                <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  Rp {stats.totalRevenue.toLocaleString("id-ID")}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Total Tayangan</p>
              {loading ? (
                <Skeleton className="h-7 w-16 mt-1.5 rounded-md" />
              ) : (
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stats.totalImpressions.toLocaleString("id-ID")}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
              <Eye className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Total Klik</p>
              {loading ? (
                <Skeleton className="h-7 w-14 mt-1.5 rounded-md" />
              ) : (
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stats.totalClicks.toLocaleString("id-ID")}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 flex items-center justify-center">
              <MousePointerClick className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="campaigns" className="space-y-4">
        <TabsList className="rounded-xl">
          <TabsTrigger value="campaigns" className="rounded-lg text-xs font-semibold">
            Semua Kampanye ({campaigns.length})
          </TabsTrigger>
          <TabsTrigger value="packages" className="rounded-lg text-xs font-semibold">
            Paket Durasi &amp; Harga ({packages.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Campaigns */}
        <TabsContent value="campaigns" className="space-y-3">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={campaignSearch}
              onChange={(e) => setCampaignSearch(e.target.value)}
              placeholder="Cari produk, shopId, atau paket..."
              className="pl-9 h-9 text-xs rounded-xl"
            />
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none">
                  <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <Skeleton className="w-12 h-12 rounded-xl shrink-0" />
                      <div className="flex-1 min-w-0 space-y-2 py-0.5">
                        <div className="flex items-center gap-2">
                          <Skeleton className="h-4 w-44 rounded" />
                          <Skeleton className="h-4 w-12 rounded-full" />
                        </div>
                        <div className="flex items-center gap-3">
                          <Skeleton className="h-3 w-28 rounded" />
                          <Skeleton className="h-3 w-24 rounded" />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between md:justify-end gap-4">
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-7 w-10 rounded" />
                        <Skeleton className="h-7 w-10 rounded" />
                        <Skeleton className="h-7 w-10 rounded" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Skeleton className="h-8 w-8 rounded-lg" />
                        <Skeleton className="h-8 w-8 rounded-lg" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : filteredCampaigns.length === 0 ? (
            <Card className="rounded-2xl border border-dashed shadow-none">
              <CardContent className="py-12 text-center text-xs text-muted-foreground">
                Belum ada kampanye bersponsor.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {filteredCampaigns.map((c) => {
                const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(1) : "0.0";
                return (
                  <Card key={c.id} className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none">
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-neutral-800 overflow-hidden shrink-0">
                          {c.productImage ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={c.productImage} alt={c.productTitle || ""} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <Package className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {c.productTitle || `Produk #${c.productId}`}
                            </span>
                            {c.effectiveStatus === "ACTIVE" ? (
                              <Badge className="bg-emerald-50 text-[#00AA5B] border border-[#00AA5B]/25 text-[10px]">Aktif</Badge>
                            ) : c.effectiveStatus === "PAUSED" ? (
                              <Badge className="bg-amber-50 text-amber-700 border border-amber-200 text-[10px]">Dijeda</Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[10px]">Berakhir</Badge>
                            )}
                            {c.isManual && (
                              <Badge variant="outline" className="text-[10px]">Manual Admin</Badge>
                            )}
                            {c.variantName && (
                              <Badge className="bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-200 border border-slate-200 dark:border-neutral-700 text-[10px]">
                                Varian: {c.variantName}
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                            <span>{c.packageName} ({c.durationDays} hari)</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatRemaining(c.endsAt)}
                            </span>
                            <span>Bayar: Rp {c.pricePaid.toLocaleString("id-ID")}</span>
                            <span className="font-mono text-[10px]">Shop: {c.shopId}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between md:justify-end gap-4">
                        <div className="flex items-center gap-3 text-center">
                          <div>
                            <p className="text-[10px] text-muted-foreground">Tayang</p>
                            <p className="text-xs font-bold tabular-nums">{c.impressions}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground">Klik</p>
                            <p className="text-xs font-bold tabular-nums">{c.clicks}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground">CTR</p>
                            <p className="text-xs font-bold text-[#00AA5B] tabular-nums">{ctr}%</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {c.effectiveStatus !== "EXPIRED" && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={actionLoadingId === c.id}
                              onClick={() => handleToggleCampaign(c)}
                              className="h-8 px-2.5 rounded-lg text-xs"
                            >
                              {c.effectiveStatus === "ACTIVE" ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={actionLoadingId === c.id}
                            onClick={() => handleDeleteCampaign(c)}
                            className="h-8 px-2.5 rounded-lg text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: Duration Packages */}
        <TabsContent value="packages" className="space-y-3">
          <div className="flex justify-end">
            <Button
              onClick={openNewPackageModal}
              className="bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold rounded-xl h-9 text-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Tambah Paket Durasi
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {packages.map((pkg) => (
              <Card
                key={pkg.id}
                className={cn(
                  "rounded-2xl border shadow-none",
                  pkg.isActive
                    ? "border-slate-200/80 dark:border-neutral-800"
                    : "border-dashed border-slate-300 opacity-70"
                )}
              >
                <CardContent className="p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{pkg.name}</h3>
                      {pkg.badgeText && (
                        <Badge className="bg-[#00AA5B] text-white text-[10px]">{pkg.badgeText}</Badge>
                      )}
                      {!pkg.isActive && (
                        <Badge variant="secondary" className="text-[10px]">Nonaktif</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{pkg.description || "—"}</p>
                    <div className="pt-1 flex items-center gap-3 text-xs">
                      <span className="font-extrabold text-[#00AA5B] tabular-nums">
                        Rp {pkg.price.toLocaleString("id-ID")}
                      </span>
                      <span className="text-muted-foreground">• {pkg.durationDays} hari</span>
                      <span className="text-muted-foreground">
                        • ~Rp {Math.round(pkg.price / Math.max(1, pkg.durationDays)).toLocaleString("id-ID")}/hari
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditPackageModal(pkg)}
                      className="h-8 w-8 p-0 rounded-lg"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={actionLoadingId === pkg.id}
                      onClick={() => handleDeletePackage(pkg)}
                      className="h-8 w-8 p-0 rounded-lg text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit/Create Package Modal */}
      <Dialog open={pkgModalOpen} onOpenChange={setPkgModalOpen}>
        <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-md max-h-[90dvh] flex flex-col gap-0 p-0 overflow-hidden rounded-2xl bg-white dark:bg-[#141414]">
          <DialogHeader className="shrink-0 px-5 pt-5 pb-3 border-b border-slate-100 dark:border-neutral-800 text-left">
            <DialogTitle className="text-base font-extrabold">
              {editingPkg.id ? "Edit Paket Durasi" : "Tambah Paket Durasi"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Atur nama, durasi hari, dan harga paket yang tampil di dashboard seller.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Nama Paket</Label>
              <Input
                value={editingPkg.name || ""}
                onChange={(e) => setEditingPkg((p) => ({ ...p, name: e.target.value }))}
                placeholder="Contoh: Populer 7 Hari"
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Durasi (Hari)</Label>
                <Input
                  type="number"
                  min={1}
                  value={editingPkg.durationDays || 1}
                  onChange={(e) => setEditingPkg((p) => ({ ...p, durationDays: Number(e.target.value) }))}
                  className="h-9 text-xs rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Harga (Rp)</Label>
                <Input
                  type="number"
                  min={0}
                  step={1000}
                  value={editingPkg.price ?? 0}
                  onChange={(e) => setEditingPkg((p) => ({ ...p, price: Number(e.target.value) }))}
                  className="h-9 text-xs rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Label Badge (Opsional)</Label>
                <Input
                  value={editingPkg.badgeText || ""}
                  onChange={(e) => setEditingPkg((p) => ({ ...p, badgeText: e.target.value }))}
                  placeholder="Terlaris / Hemat"
                  className="h-9 text-xs rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Urutan Tampil</Label>
                <Input
                  type="number"
                  value={editingPkg.sortOrder ?? 0}
                  onChange={(e) => setEditingPkg((p) => ({ ...p, sortOrder: Number(e.target.value) }))}
                  className="h-9 text-xs rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Deskripsi Singkat</Label>
              <Input
                value={editingPkg.description || ""}
                onChange={(e) => setEditingPkg((p) => ({ ...p, description: e.target.value }))}
                placeholder="Cocok untuk produk baru..."
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <Label className="text-xs">Aktifkan Paket untuk Seller</Label>
              <Switch
                checked={editingPkg.isActive !== false}
                onCheckedChange={(checked) => setEditingPkg((p) => ({ ...p, isActive: checked }))}
              />
            </div>
          </div>

          <DialogFooter className="shrink-0 px-5 py-3 border-t border-slate-100 dark:border-neutral-800 flex-row justify-end gap-2">
            <Button variant="outline" onClick={() => setPkgModalOpen(false)} className="rounded-xl text-xs">
              Batal
            </Button>
            <Button
              onClick={handleSavePackage}
              disabled={savingPkg || !editingPkg.name?.trim()}
              className="bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold rounded-xl text-xs"
            >
              {savingPkg ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : null}
              Simpan Paket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Free Sponsor Modal */}
      <Dialog open={manualModalOpen} onOpenChange={setManualModalOpen}>
        <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-lg max-h-[90dvh] flex flex-col gap-0 p-0 overflow-hidden rounded-2xl bg-white dark:bg-[#141414]">
          <DialogHeader className="shrink-0 px-5 pt-5 pb-3 border-b border-slate-100 dark:border-neutral-800 text-left">
            <DialogTitle className="text-base font-extrabold flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#00AA5B]" />
              Aktifkan Sponsor Manual
            </DialogTitle>
            <DialogDescription className="text-xs">
              Berikan slot Bersponsor gratis kepada produk atau varian tertentu.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Pilih Produk</Label>
              <Input
                value={manualSearch}
                onChange={(e) => setManualSearch(e.target.value)}
                placeholder="Cari judul produk..."
                className="h-9 text-xs rounded-xl"
              />
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {filteredManualProducts.map((p) => {
                  const pid = String(p.id);
                  const selected = manualProductId === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        setManualProductId(pid);
                        setManualVariantName("");
                      }}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 p-2 rounded-xl border text-left text-xs",
                        selected
                          ? "border-[#00AA5B] bg-emerald-50/70 dark:bg-emerald-950/30"
                          : "border-slate-200/80 dark:border-neutral-800 hover:bg-slate-50"
                      )}
                    >
                      <span className="truncate font-medium">{p.title}</span>
                      {selected && <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedManualVariants.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs">Target Varian (Opsional)</Label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setManualVariantName("")}
                    className={cn(
                      "px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all",
                      manualVariantName === ""
                        ? "border-[#00AA5B] bg-[#00AA5B] text-white"
                        : "border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                    )}
                  >
                    Semua Varian
                  </button>
                  {selectedManualVariants.map((v: any) => {
                    const vName = String(v.name || "").trim();
                    const active = manualVariantName === vName;
                    return (
                      <button
                        key={vName}
                        type="button"
                        onClick={() => setManualVariantName(vName)}
                        className={cn(
                          "px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all",
                          active
                            ? "border-[#00AA5B] bg-emerald-50 dark:bg-emerald-950/40 text-[#00AA5B]"
                            : "border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                        )}
                      >
                        {vName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Durasi (Hari)</Label>
              <Input
                type="number"
                min={1}
                value={manualDays}
                onChange={(e) => setManualDays(Number(e.target.value))}
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Catatan (Opsional)</Label>
              <Input
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="Bonus promo akhir bulan"
                className="h-9 text-xs rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="shrink-0 px-5 py-3 border-t border-slate-100 dark:border-neutral-800 flex-row justify-end gap-2">
            <Button variant="outline" onClick={() => setManualModalOpen(false)} className="rounded-xl text-xs">
              Batal
            </Button>
            <Button
              onClick={handleCreateManualSponsor}
              disabled={savingManual || !manualProductId}
              className="bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold rounded-xl text-xs"
            >
              {savingManual ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : null}
              Aktifkan Sponsor
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
