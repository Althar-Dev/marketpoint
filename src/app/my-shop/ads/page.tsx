"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Megaphone,
  Plus,
  Eye,
  MousePointerClick,
  TrendingUp,
  Clock,
  Pause,
  Play,
  RefreshCw,
  Wallet,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Package,
  CalendarClock,
  ArrowUpRight,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useUser } from "@/firebase";
import { useMerchantShop } from "@/context/merchant-context";
import { useUserBalance } from "@/hooks/use-user-balance";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface SponsoredPackage {
  id: string;
  name: string;
  description: string;
  durationDays: number;
  price: number;
  badgeText?: string | null;
}

interface SponsoredCampaign {
  id: string;
  productId: string;
  variantName?: string | null;
  productTitle?: string;
  productSlug?: string;
  productImage?: string | null;
  productPrice?: number;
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
}

function formatRemaining(endsAt: string): string {
  const diffMs = new Date(endsAt).getTime() - Date.now();
  if (diffMs <= 0) return "Berakhir";
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days} hari ${hours} jam lagi`;
  if (hours > 0) return `${hours} jam ${mins} mnt lagi`;
  return `${Math.max(1, mins)} menit lagi`;
}

export default function SellerSponsoredAdsPage() {
  const { user } = useUser();
  const { shopId } = useMerchantShop();
  const { balance, loading: balanceLoading, refreshBalance } = useUserBalance();
  const { toast } = useToast();

  const [packages, setPackages] = useState<SponsoredPackage[]>([]);
  const [campaigns, setCampaigns] = useState<SponsoredCampaign[]>([]);
  const [shopProducts, setShopProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "PAUSED" | "EXPIRED">("ALL");

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [selectedVariantName, setSelectedVariantName] = useState<string>("");
  const [selectedPackageId, setSelectedPackageId] = useState<string>("");
  const [productSearch, setProductSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchAll = async () => {
    if (!user || !shopId) return;
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const [adsRes, prodRes] = await Promise.all([
        fetch(`/api/sponsored?shopId=${encodeURIComponent(shopId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }),
        fetch(`/api/products?shopId=${encodeURIComponent(shopId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }),
      ]);

      const adsData = await adsRes.json();
      if (adsData?.success) {
        setPackages(Array.isArray(adsData.packages) ? adsData.packages : []);
        setCampaigns(Array.isArray(adsData.campaigns) ? adsData.campaigns : []);
        if (!selectedPackageId && Array.isArray(adsData.packages) && adsData.packages.length > 0) {
          const popular = adsData.packages.find((p: SponsoredPackage) => p.badgeText === "Terlaris");
          setSelectedPackageId((popular || adsData.packages[0]).id);
        }
      }

      const prodData = await prodRes.json();
      if (prodData?.success && Array.isArray(prodData.products)) {
        setShopProducts(prodData.products);
      }
    } catch (err) {
      console.error("Gagal memuat data iklan bersponsor:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, shopId]);

  const stats = useMemo(() => {
    const active = campaigns.filter((c) => c.effectiveStatus === "ACTIVE").length;
    const impressions = campaigns.reduce((s, c) => s + Number(c.impressions || 0), 0);
    const clicks = campaigns.reduce((s, c) => s + Number(c.clicks || 0), 0);
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : "0.0";
    return { active, impressions, clicks, ctr };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    if (statusFilter === "ALL") return campaigns;
    return campaigns.filter((c) => c.effectiveStatus === statusFilter);
  }, [campaigns, statusFilter]);

  const filteredShopProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return shopProducts;
    return shopProducts.filter((p) => String(p.title || "").toLowerCase().includes(q));
  }, [shopProducts, productSearch]);

  const selectedProduct = useMemo(
    () => shopProducts.find((p) => String(p.id) === selectedProductId) || null,
    [shopProducts, selectedProductId]
  );

  const selectedProductVariants = useMemo(() => {
    const vars = selectedProduct?.attributes?.variants;
    return Array.isArray(vars) ? vars.filter((v: any) => v && v.name) : [];
  }, [selectedProduct]);

  const selectedPackage = useMemo(
    () => packages.find((p) => p.id === selectedPackageId) || null,
    [packages, selectedPackageId]
  );

  const openPromoteModal = (prefillProductId?: string, prefillVariantName?: string | null) => {
    setSelectedProductId(prefillProductId || (shopProducts[0]?.id ? String(shopProducts[0].id) : ""));
    setSelectedVariantName(prefillVariantName || "");
    if (!selectedPackageId && packages.length > 0) {
      setSelectedPackageId(packages[0].id);
    }
    setProductSearch("");
    setIsModalOpen(true);
  };

  const handlePurchase = async () => {
    if (!user || !shopId || !selectedProductId || !selectedPackage) return;
    if (balance < selectedPackage.price) {
      toast({
        variant: "destructive",
        title: "Saldo Tidak Mencukupi",
        description: `Saldo Anda Rp ${balance.toLocaleString("id-ID")}, butuh Rp ${selectedPackage.price.toLocaleString("id-ID")}. Silakan top up saldo terlebih dahulu.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/sponsored", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "purchase",
          productId: selectedProductId,
          variantName: selectedVariantName || null,
          shopId,
          packageId: selectedPackage.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast({
          variant: "destructive",
          title: "Gagal Mengaktifkan Promosi",
          description: data.error || "Terjadi kesalahan saat memproses promosi.",
        });
        return;
      }

      toast({
        title: "Promosi Bersponsor Aktif!",
        description: data.message || "Produk Anda kini tampil di posisi prioritas Bersponsor.",
      });
      setIsModalOpen(false);
      await Promise.all([fetchAll(), refreshBalance()]);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.message || "Tidak dapat terhubung ke server.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (campaign: SponsoredCampaign) => {
    if (!user || campaign.effectiveStatus === "EXPIRED") return;
    const nextStatus = campaign.effectiveStatus === "ACTIVE" ? "PAUSED" : "ACTIVE";
    setTogglingId(campaign.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/sponsored", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          campaignId: campaign.id,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast({
          variant: "destructive",
          title: "Gagal Mengubah Status",
          description: data.error || "Terjadi kesalahan.",
        });
        return;
      }
      toast({
        title: nextStatus === "ACTIVE" ? "Iklan Dilanjutkan" : "Iklan Dijeda",
        description:
          nextStatus === "ACTIVE"
            ? "Produk Anda kembali tampil di slot Bersponsor."
            : "Penayangan iklan produk dijeda sementara.",
      });
      await fetchAll();
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Iklan Bersponsor
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Dorong produk Anda ke posisi teratas Beranda &amp; Pencarian dengan paket durasi tetap.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            href="/wallet"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] hover:border-[#00AA5B]/40 transition-colors"
          >
            <Wallet className="w-4 h-4 text-[#00AA5B]" />
            <div className="text-left leading-tight">
              <p className="text-[10px] text-muted-foreground font-medium">Saldo Anda</p>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                {balanceLoading ? "..." : `Rp ${balance.toLocaleString("id-ID")}`}
              </p>
            </div>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </Link>

          <Button
            onClick={() => openPromoteModal()}
            disabled={shopProducts.length === 0}
            className="bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold rounded-xl h-10 px-4 shadow-sm"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Promosikan Produk
          </Button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Kampanye Aktif</p>
              {loading ? (
                <Skeleton className="h-7 w-12 mt-1.5 rounded-md" />
              ) : (
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stats.active}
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
              <p className="text-xs text-muted-foreground font-medium">Total Tayangan</p>
              {loading ? (
                <Skeleton className="h-7 w-16 mt-1.5 rounded-md" />
              ) : (
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stats.impressions.toLocaleString("id-ID")}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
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
                  {stats.clicks.toLocaleString("id-ID")}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
              <MousePointerClick className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Rata-rata CTR</p>
              {loading ? (
                <Skeleton className="h-7 w-14 mt-1.5 rounded-md" />
              ) : (
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stats.ctr}%
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-neutral-900">
          {(
            [
              { key: "ALL", label: `Semua (${campaigns.length})` },
              { key: "ACTIVE", label: `Aktif (${campaigns.filter((c) => c.effectiveStatus === "ACTIVE").length})` },
              { key: "PAUSED", label: `Dijeda (${campaigns.filter((c) => c.effectiveStatus === "PAUSED").length})` },
              { key: "EXPIRED", label: `Berakhir (${campaigns.filter((c) => c.effectiveStatus === "EXPIRED").length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all",
                statusFilter === tab.key
                  ? "bg-white dark:bg-neutral-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-neutral-200"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            fetchAll();
            refreshBalance();
          }}
          className="rounded-xl text-xs h-8"
        >
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Segarkan
        </Button>
      </div>

      {/* Campaigns List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card
              key={i}
              className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none"
            >
              <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <Skeleton className="w-14 h-14 rounded-xl shrink-0" />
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
                <div className="flex items-center justify-between md:justify-end gap-4 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-neutral-800">
                  <div className="flex items-center gap-4">
                    <Skeleton className="h-7 w-10 rounded" />
                    <Skeleton className="h-7 w-10 rounded" />
                    <Skeleton className="h-7 w-10 rounded" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Skeleton className="h-8 w-16 rounded-lg" />
                    <Skeleton className="h-8 w-24 rounded-lg" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredCampaigns.length === 0 ? (
        <Card className="rounded-2xl border border-dashed border-slate-300 dark:border-neutral-800 shadow-none">
          <CardContent className="py-14 px-6 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] flex items-center justify-center">
              <Megaphone className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-sm">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Belum Ada Kampanye Bersponsor
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Aktifkan paket durasi Bersponsor agar produk Anda tampil di posisi teratas halaman Beranda dan hasil Pencarian pembeli.
              </p>
            </div>
            <Button
              onClick={() => openPromoteModal()}
              disabled={shopProducts.length === 0}
              className="mt-1 bg-[#00AA5B] hover:bg-[#00944F] text-white rounded-xl text-xs font-bold"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Mulai Promosikan Produk
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredCampaigns.map((c) => {
            const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(1) : "0.0";
            return (
              <Card
                key={c.id}
                className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 shadow-none overflow-hidden"
              >
                <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-neutral-800 overflow-hidden shrink-0 border border-slate-200/70 dark:border-neutral-700">
                      {c.productImage ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={c.productImage}
                          alt={c.productTitle || "Produk"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <Package className="w-5 h-5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-full">
                          {c.productTitle || `Produk #${c.productId}`}
                        </h3>
                        {c.effectiveStatus === "ACTIVE" ? (
                          <Badge className="bg-emerald-50 text-[#00AA5B] border border-[#00AA5B]/25 hover:bg-emerald-50 text-[10px] font-bold">
                            Aktif
                          </Badge>
                        ) : c.effectiveStatus === "PAUSED" ? (
                          <Badge className="bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-50 text-[10px] font-bold">
                            Dijeda
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px] font-semibold">
                            Berakhir
                          </Badge>
                        )}
                        {c.isManual && (
                          <Badge variant="outline" className="text-[10px] font-semibold">
                            Bonus Admin
                          </Badge>
                        )}
                        {c.variantName && (
                          <Badge className="bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-200 border border-slate-200 dark:border-neutral-700 hover:bg-slate-100 text-[10px] font-semibold">
                            Varian: {c.variantName}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span className="font-semibold text-slate-700 dark:text-neutral-300">
                          {c.packageName} ({c.durationDays} hari)
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {c.effectiveStatus === "EXPIRED"
                            ? `Berakhir ${new Date(c.endsAt).toLocaleDateString("id-ID")}`
                            : formatRemaining(c.endsAt)}
                        </span>
                        {c.pricePaid > 0 && (
                          <span>Biaya: Rp {c.pricePaid.toLocaleString("id-ID")}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Metrics + Actions */}
                  <div className="flex items-center justify-between md:justify-end gap-4 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-neutral-800">
                    <div className="flex items-center gap-3.5 sm:gap-4 text-center flex-wrap">
                      <div>
                        <p className="text-[10px] text-muted-foreground font-medium">Tayangan</p>
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {c.impressions.toLocaleString("id-ID")}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground font-medium">Klik</p>
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {c.clicks.toLocaleString("id-ID")}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground font-medium">CTR</p>
                        <p className="text-xs font-extrabold text-[#00AA5B] tabular-nums">{ctr}%</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground font-medium">Pesanan</p>
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {Number((c as any).ordersCount || 0).toLocaleString("id-ID")}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground font-medium">Omzet</p>
                        <p className="text-xs font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                          Rp{Number((c as any).revenueAmount || 0).toLocaleString("id-ID")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {c.effectiveStatus !== "EXPIRED" && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={togglingId === c.id}
                          onClick={() => handleToggleStatus(c)}
                          className="h-8 px-2.5 rounded-lg text-xs"
                        >
                          {togglingId === c.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : c.effectiveStatus === "ACTIVE" ? (
                            <>
                              <Pause className="w-3.5 h-3.5 mr-1" />
                              Jeda
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 mr-1" />
                              Lanjut
                            </>
                          )}
                        </Button>
                      )}

                      <Button
                        size="sm"
                        onClick={() => openPromoteModal(c.productId, c.variantName)}
                        className="h-8 px-3 rounded-lg text-xs bg-[#00AA5B] hover:bg-[#00944F] text-white font-semibold"
                      >
                        <CalendarClock className="w-3.5 h-3.5 mr-1" />
                        Perpanjang
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Promote / Extend Product Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-xl md:max-w-2xl max-h-[90dvh] flex flex-col gap-0 rounded-2xl p-0 overflow-hidden bg-white dark:bg-[#141414]">
          <DialogHeader className="shrink-0 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-slate-100 dark:border-neutral-800 text-left">
            <DialogTitle className="text-base font-extrabold flex items-center gap-2 pr-6">
              <Megaphone className="w-4 h-4 text-[#00AA5B] shrink-0" />
              Promosikan Produk Bersponsor
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pilih produk (atau varian tertentu) dan paket durasi. Jika sudah aktif bersponsor, durasi otomatis ditambahkan.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Step 1: Select Product */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-800 dark:text-neutral-200">
                1. Pilih Produk
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Cari produk toko Anda..."
                  className="pl-8 h-9 text-xs rounded-xl"
                />
              </div>

              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {filteredShopProducts.map((prod) => {
                  const pid = String(prod.id);
                  const isSelected = selectedProductId === pid;
                  const img = prod.images?.[0]?.imageUrl || "";
                  const varCount = Array.isArray(prod.attributes?.variants) ? prod.attributes.variants.length : 0;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        setSelectedProductId(pid);
                        setSelectedVariantName("");
                      }}
                      className={cn(
                        "w-full flex items-center gap-2.5 p-2 rounded-xl border text-left transition-all",
                        isSelected
                          ? "border-[#00AA5B] bg-emerald-50/60 dark:bg-emerald-950/30"
                          : "border-slate-200/80 dark:border-neutral-800 hover:bg-slate-50 dark:hover:bg-neutral-900"
                      )}
                    >
                      <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-neutral-800 overflow-hidden shrink-0">
                        {img ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={img} alt={prod.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <Package className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {prod.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Rp {Number(prod.price || 0).toLocaleString("id-ID")}
                          {varCount > 0 ? ` • ${varCount} varian` : ""}
                        </p>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Optional Variant Picker when product has variants */}
              {selectedProductVariants.length > 0 && (
                <div className="pt-1.5 space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-neutral-300">
                    Target Varian (Opsional)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedVariantName("")}
                      className={cn(
                        "px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all",
                        selectedVariantName === ""
                          ? "border-[#00AA5B] bg-[#00AA5B] text-white"
                          : "border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-slate-700 dark:text-neutral-300 hover:border-slate-300"
                      )}
                    >
                      Semua Varian
                    </button>
                    {selectedProductVariants.map((v: any) => {
                      const vName = String(v.name || "").trim();
                      const active = selectedVariantName === vName;
                      return (
                        <button
                          key={vName}
                          type="button"
                          onClick={() => setSelectedVariantName(vName)}
                          className={cn(
                            "px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all",
                            active
                              ? "border-[#00AA5B] bg-emerald-50 dark:bg-emerald-950/40 text-[#00AA5B]"
                              : "border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-slate-700 dark:text-neutral-300 hover:border-slate-300"
                          )}
                        >
                          {vName}
                          {v.price ? ` • Rp${Number(v.price).toLocaleString("id-ID")}` : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Select Duration Package */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-800 dark:text-neutral-200">
                2. Pilih Paket Durasi
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {packages.map((pkg) => {
                  const isSelected = selectedPackageId === pkg.id;
                  const perDay = Math.round(pkg.price / Math.max(1, pkg.durationDays));
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.id)}
                      className={cn(
                        "relative p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5",
                        isSelected
                          ? "border-[#00AA5B] bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-[#00AA5B]/30"
                          : "border-slate-200 dark:border-neutral-800 hover:border-slate-300"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {pkg.name}
                          </p>
                          <p className="text-[10.5px] text-muted-foreground">
                            {pkg.durationDays} hari tayang prioritas
                          </p>
                        </div>
                        {pkg.badgeText && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#00AA5B] text-white text-[9.5px] font-bold shrink-0">
                            {pkg.badgeText}
                          </span>
                        )}
                      </div>
                      <div className="pt-1 flex items-baseline justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#00AA5B] tabular-nums">
                          Rp {pkg.price.toLocaleString("id-ID")}
                        </span>
                        <span className="text-[10px] text-muted-foreground tabular-nums">
                          ~Rp {perDay.toLocaleString("id-ID")}/hari
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Balance Check Summary */}
            {selectedPackage && (
              <div
                className={cn(
                  "p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2",
                  balance >= selectedPackage.price
                    ? "bg-slate-50 dark:bg-neutral-900 border-slate-200/80 dark:border-neutral-800"
                    : "bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900/50"
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {balance >= selectedPackage.price ? (
                    <Wallet className="w-4 h-4 text-[#00AA5B] shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-neutral-200">
                      Saldo Anda: Rp {balance.toLocaleString("id-ID")}
                    </p>
                    {balance < selectedPackage.price && (
                      <p className="text-[11px] text-red-600 dark:text-red-400">
                        Kurang Rp {(selectedPackage.price - balance).toLocaleString("id-ID")}.{" "}
                        <Link href="/wallet" className="underline font-bold">
                          Top Up Saldo
                        </Link>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex sm:flex-col items-center sm:items-end justify-between shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 dark:border-neutral-800">
                  <p className="text-[10px] text-muted-foreground">Total Bayar</p>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                    Rp {selectedPackage.price.toLocaleString("id-ID")}
                  </p>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-neutral-800 flex-row justify-end gap-2 bg-white dark:bg-[#141414]">
            <Button variant="outline" onClick={() => setIsModalOpen(false)} className="rounded-xl text-xs">
              Batal
            </Button>
            <Button
              onClick={handlePurchase}
              disabled={
                submitting ||
                !selectedProductId ||
                !selectedPackage ||
                balance < (selectedPackage?.price || 0)
              }
              className="bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold rounded-xl text-xs"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Memproses...
                </>
              ) : (
                "Bayar & Aktifkan Sekarang"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
