"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Users,
  Store,
  ShoppingBag,
  ArrowUpRight,
  ArrowDownRight,
  ShieldAlert,
  BarChart3,
  Star,
  ChevronRight,
  Crown,
  Database,
  RefreshCw,
  Minus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useUser } from "@/firebase";

interface GrowthInfo {
  label: string;
  trend: "up" | "down" | "flat";
}

interface DashboardData {
  updatedAt: string;
  dbLatencyMs: number;
  kpis: {
    totalUsers: number;
    usersCurr30: number;
    usersGrowth: GrowthInfo;
    totalShops: number;
    activeShops: number;
    shopsCurr30: number;
    shopsGrowth: GrowthInfo;
    totalGmv: number;
    gmvCurr30: number;
    gmvGrowth: GrowthInfo;
    successOrders: number;
    pendingOrders: number;
    failedOrders: number;
    totalTransactions: number;
    ordersGrowth: GrowthInfo;
    activeDisputes: number;
    resolvedDisputes: number;
    totalDisputes: number;
    pendingWithdrawals: number;
  };
  categories: {
    name: string;
    count: number;
    volume: number;
    percent: number;
    color: string;
  }[];
  topProducts: {
    id: string;
    title: string;
    slug: string;
    category: string;
    price: number;
    salesCount: number;
    viewsCount: number;
    ratingAvg: number;
    ratingCount: number;
    image: string;
  }[];
  topShops: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string;
    isVerified: boolean;
    isOfficial: boolean;
    totalOrders: number;
    totalRevenue: number;
    rating: number;
    totalReviews: number;
  }[];
}

function formatCompactRupiah(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(1).replace(/\.0$/, "")}Jt`;
  }
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

export default function AdminDashboard() {
  const { user } = useUser();
  const [activeRightTab, setActiveRightTab] = useState<"products" | "shops">("products");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = useCallback(
    async (silent = false) => {
      if (!user) return;
      try {
        if (!silent) setRefreshing(true);
        const token = await user.getIdToken();
        const res = await fetch("/api/admin/analytics?period=6months", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const json = await res.json();
        if (json.success) {
          setData(json);
          setError(null);
        } else {
          setError(json.message || "Gagal memuat data dashboard.");
        }
      } catch (err: any) {
        setError(err?.message || "Koneksi ke server gagal.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (!user) return;
    fetchOverview(false);
    const interval = setInterval(() => fetchOverview(true), 30_000);
    return () => clearInterval(interval);
  }, [user, fetchOverview]);

  const kpis = data?.kpis;
  const categories = data?.categories || [];
  const topProducts = data?.topProducts || [];
  const topShops = data?.topShops || [];

  const stats = [
    {
      label: "Total Pengguna",
      value: kpis ? kpis.totalUsers.toLocaleString("id-ID") : "0",
      sub: kpis ? `+${kpis.usersCurr30} (30 hari)` : "",
      growth: kpis?.usersGrowth || { label: "0%", trend: "flat" as const },
      icon: Users,
      color: "text-[#00AA5B]",
      bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20",
    },
    {
      label: "Toko Aktif",
      value: kpis ? kpis.activeShops.toLocaleString("id-ID") : "0",
      sub: kpis ? `dari ${kpis.totalShops.toLocaleString("id-ID")} toko` : "",
      growth: kpis?.shopsGrowth || { label: "0%", trend: "flat" as const },
      icon: Store,
      color: "text-blue-600 dark:text-blue-400",
      bg: "bg-blue-50 dark:bg-blue-500/10 border-blue-200/70 dark:border-blue-500/20",
    },
    {
      label: "Volume Transaksi",
      value: kpis ? formatCompactRupiah(kpis.totalGmv) : "Rp 0",
      sub: kpis ? `${kpis.successOrders.toLocaleString("id-ID")} transaksi sukses` : "",
      growth: kpis?.gmvGrowth || { label: "0%", trend: "flat" as const },
      icon: ShoppingBag,
      color: "text-purple-600 dark:text-purple-400",
      bg: "bg-purple-50 dark:bg-purple-500/10 border-purple-200/70 dark:border-purple-500/20",
    },
    {
      label: "Dispute Aktif",
      value: kpis ? kpis.activeDisputes.toLocaleString("id-ID") : "0",
      sub: kpis ? `${kpis.resolvedDisputes.toLocaleString("id-ID")} selesai` : "",
      growth: {
        label: kpis && kpis.activeDisputes > 0 ? "Perlu Tinjau" : "Aman",
        trend: (kpis && kpis.activeDisputes > 0 ? "down" : "up") as "up" | "down",
      },
      icon: ShieldAlert,
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20",
    },
  ];

  const updatedLabel = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16">
        {/* Header + Live Status */}
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1 hidden sm:block">
            <h2 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
              Dashboard Platform Admin
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Ringkasan performa penjualan, kategori populer, dan pergerakan merchant MarketPoint secara real-time.
            </p>
          </div>
          <div className="flex items-center gap-2 ml-auto sm:ml-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-[11px] font-medium text-muted-foreground">
              <span className="w-2 h-2 rounded-full bg-[#00AA5B] animate-pulse" />
              <span>Live</span>
              {updatedLabel && <span className="tabular-nums opacity-80">· {updatedLabel}</span>}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchOverview(false)}
              disabled={refreshing}
              className="h-8 sm:h-9 px-3 rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-xs font-semibold gap-1.5 cursor-pointer"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-[#00AA5B]")} />
              <span className="hidden sm:inline">Perbarui</span>
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        {/* Top Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <Card
                  key={i}
                  className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414]"
                >
                  <CardContent className="p-3.5 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <Skeleton className="w-8 h-8 rounded-xl" />
                      <Skeleton className="w-14 h-5 rounded-full" />
                    </div>
                    <div className="space-y-1.5">
                      <Skeleton className="w-24 h-3 rounded" />
                      <Skeleton className="w-28 h-7 rounded" />
                    </div>
                  </CardContent>
                </Card>
              ))
            : stats.map((stat, idx) => (
                <Card
                  key={idx}
                  className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden"
                >
                  <CardContent className="p-3.5 sm:p-5 flex flex-col justify-between h-full">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className={cn("p-2 rounded-xl border shrink-0", stat.bg)}>
                        <stat.icon className={cn("w-4 h-4", stat.color)} />
                      </div>
                      <div
                        className={cn(
                          "flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums",
                          stat.growth.trend === "up"
                            ? "bg-emerald-500/15 text-[#00AA5B]"
                            : stat.growth.trend === "down"
                              ? "bg-rose-500/15 text-rose-500"
                              : "bg-neutral-500/15 text-muted-foreground"
                        )}
                      >
                        {stat.growth.trend === "up" ? (
                          <ArrowUpRight className="w-3 h-3" />
                        ) : stat.growth.trend === "down" ? (
                          <ArrowDownRight className="w-3 h-3" />
                        ) : (
                          <Minus className="w-3 h-3" />
                        )}
                        {stat.growth.label}
                      </div>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider truncate">
                        {stat.label}
                      </p>
                      <p className="text-xl sm:text-2xl font-headline font-black text-foreground tracking-tight mt-0.5 tabular-nums truncate">
                        {stat.value}
                      </p>
                      {stat.sub && (
                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate tabular-nums">
                          {stat.sub}
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
        </div>

        {/* Middle Section: Category Insights & Top Performers */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          {/* Category Insights (Left 5 Cols) */}
          <div className="lg:col-span-5">
            <Card className="h-full border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden flex flex-col justify-between">
              <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs sm:text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                  <BarChart3 className="w-4 h-4 text-[#00AA5B]" />
                  Kategori Terlaris
                </CardTitle>
                <span className="text-[10px] font-bold text-muted-foreground bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] px-2.5 py-0.5 rounded-full">
                  Real-time
                </span>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col justify-between">
                {loading ? (
                  <div className="space-y-4 py-2">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="space-y-1.5">
                        <div className="flex justify-between">
                          <Skeleton className="h-3.5 w-28" />
                          <Skeleton className="h-3.5 w-16" />
                        </div>
                        <Skeleton className="h-2 w-full rounded-full" />
                      </div>
                    ))}
                  </div>
                ) : categories.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
                    <BarChart3 className="w-8 h-8 text-muted-foreground/40 mb-2" />
                    <p className="text-xs font-semibold text-foreground">Belum ada transaksi sukses</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Distribusi kategori akan muncul otomatis saat transaksi berhasil masuk.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 my-auto">
                    {categories.map((cat, i) => (
                      <div key={i} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-semibold text-foreground truncate">{cat.name}</span>
                          <span className="font-bold text-muted-foreground tabular-nums shrink-0">
                            {cat.percent}%{" "}
                            <span className="text-[10px] opacity-75">
                              ({cat.count.toLocaleString("id-ID")} tx)
                            </span>
                          </span>
                        </div>
                        <div className="w-full bg-neutral-200/70 dark:bg-white/10 h-2 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${cat.percent}%`, backgroundColor: cat.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-3.5 border-t border-border/60 dark:border-white/[0.06] flex items-center justify-between text-xs font-semibold text-muted-foreground">
                  <span>Total Transaksi Sukses</span>
                  <span className="text-[#00AA5B] font-bold tabular-nums">
                    {(kpis?.successOrders || 0).toLocaleString("id-ID")} Transaksi
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Top Performers: Products / Merchants (Right 7 Cols) */}
          <div className="lg:col-span-7">
            <Card className="h-full border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden flex flex-col">
              <CardHeader className="p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] flex flex-row items-center justify-between gap-2 space-y-0">
                <div className="flex items-center gap-1 bg-neutral-200/60 dark:bg-[#141414] p-1 rounded-xl border border-border/60 dark:border-white/[0.06]">
                  <button
                    onClick={() => setActiveRightTab("products")}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                      activeRightTab === "products"
                        ? "bg-white dark:bg-[#0A0A0A] text-[#00AA5B] shadow-xs font-bold"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Produk Terlaris
                  </button>
                  <button
                    onClick={() => setActiveRightTab("shops")}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                      activeRightTab === "shops"
                        ? "bg-white dark:bg-[#0A0A0A] text-[#00AA5B] shadow-xs font-bold"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Crown className="w-3.5 h-3.5" />
                    Top Merchant
                  </button>
                </div>

                <Link
                  href={activeRightTab === "products" ? "/admin/products" : "/admin/shops"}
                  className="text-xs font-bold text-[#00AA5B] hover:underline flex items-center gap-0.5 shrink-0"
                >
                  Kelola <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </CardHeader>

              <CardContent className="p-0 flex-1">
                {loading ? (
                  <div className="divide-y divide-border/50 dark:divide-white/[0.05]">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="flex items-center justify-between gap-3 p-4">
                        <div className="flex items-center gap-3">
                          <Skeleton className="w-6 h-6 rounded-full" />
                          <Skeleton className="w-10 h-10 rounded-xl" />
                          <div className="space-y-1.5">
                            <Skeleton className="h-3.5 w-36" />
                            <Skeleton className="h-3 w-24" />
                          </div>
                        </div>
                        <div className="space-y-1.5 text-right">
                          <Skeleton className="h-3.5 w-16 ml-auto" />
                          <Skeleton className="h-3 w-10 ml-auto" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : activeRightTab === "products" ? (
                  topProducts.length === 0 ? (
                    <div className="py-12 text-center px-4">
                      <ShoppingBag className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-foreground">Belum ada produk terdaftar</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-border/50 dark:divide-white/[0.05]">
                      {topProducts.map((prod, idx) => {
                        const rankBadgeColor =
                          idx === 0
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                            : idx === 1
                              ? "bg-neutral-200/80 dark:bg-white/[0.08] text-foreground border-border/70 dark:border-white/[0.1]"
                              : idx === 2
                                ? "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30"
                                : "bg-neutral-100 dark:bg-white/[0.05] text-muted-foreground border-border/60 dark:border-white/[0.06]";

                        return (
                          <div
                            key={prod.id}
                            className="flex items-center justify-between gap-3 p-3.5 sm:p-4 hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={cn(
                                  "w-6 h-6 rounded-full border text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums",
                                  rankBadgeColor
                                )}
                              >
                                #{idx + 1}
                              </div>

                              <div className="w-10 h-10 rounded-xl bg-neutral-100 dark:bg-[#0F0F0F] relative overflow-hidden border border-border/70 dark:border-white/[0.08] shrink-0 flex items-center justify-center">
                                {prod.image ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={prod.image}
                                    alt={prod.title}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <ShoppingBag className="w-4 h-4 text-muted-foreground" />
                                )}
                              </div>

                              <div className="min-w-0">
                                <p className="text-xs font-bold text-foreground truncate max-w-[160px] sm:max-w-[260px]">
                                  {prod.title}
                                </p>
                                <p className="text-[11px] text-muted-foreground tabular-nums">
                                  {prod.category} · Rp {prod.price.toLocaleString("id-ID")}
                                </p>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <p className="text-xs font-bold text-[#00AA5B] tabular-nums">
                                {prod.salesCount.toLocaleString("id-ID")} terjual
                              </p>
                              <div className="flex items-center justify-end gap-1 text-[10px] text-amber-500 font-bold tabular-nums">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                <span>
                                  {prod.ratingCount > 0 ? prod.ratingAvg.toFixed(1) : "—"}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : topShops.length === 0 ? (
                  <div className="py-12 text-center px-4">
                    <Store className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-foreground">Belum ada toko terdaftar</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/50 dark:divide-white/[0.05]">
                    {topShops.map((shop, idx) => {
                      const rankBadgeColor =
                        idx === 0
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                          : idx === 1
                            ? "bg-neutral-200/80 dark:bg-white/[0.08] text-foreground border-border/70 dark:border-white/[0.1]"
                            : idx === 2
                              ? "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30"
                              : "bg-neutral-100 dark:bg-white/[0.05] text-muted-foreground border-border/60 dark:border-white/[0.06]";

                      return (
                        <div
                          key={shop.id}
                          className="flex items-center justify-between gap-3 p-3.5 sm:p-4 hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={cn(
                                "w-6 h-6 rounded-full border text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums",
                                rankBadgeColor
                              )}
                            >
                              #{idx + 1}
                            </div>

                            <div className="w-10 h-10 rounded-xl overflow-hidden border border-border/70 dark:border-white/[0.08] shrink-0 relative bg-neutral-100 dark:bg-[#0F0F0F] flex items-center justify-center">
                              {shop.logoUrl ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={shop.logoUrl}
                                  alt={shop.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold flex items-center justify-center">
                                  {shop.name.substring(0, 1).toUpperCase()}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-foreground truncate">
                                  {shop.name}
                                </span>
                                {shop.isVerified && (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src="/assets/badge/verified.png?v=3"
                                    alt="Verified"
                                    className="w-3.5 h-3.5 object-contain shrink-0"
                                  />
                                )}
                                {shop.isOfficial && (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src="/assets/badge/officials.png"
                                    alt="Official Store"
                                    className="w-3.5 h-3.5 object-contain shrink-0"
                                  />
                                )}
                              </div>
                              <p className="text-[11px] text-muted-foreground">@{shop.slug}</p>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="text-xs font-bold text-[#00AA5B] tabular-nums">
                              {shop.totalOrders.toLocaleString("id-ID")} tx
                            </p>
                            <div className="flex items-center justify-end gap-1 text-[10px] text-amber-500 font-bold tabular-nums">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              <span>
                                {shop.totalReviews > 0 ? shop.rating.toFixed(1) : "—"}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Global Catalog & Dispute Insights */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border border-dashed border-border/80 dark:border-white/[0.12] bg-white dark:bg-[#141414] rounded-2xl p-5 flex flex-col items-center text-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-neutral-100 dark:bg-[#0F0F0F] flex items-center justify-center border border-border/70 dark:border-white/[0.08]">
              <Database className="w-4 h-4 text-[#00AA5B]" />
            </div>
            <h3 className="text-sm font-headline font-bold text-foreground">
              Monitoring Katalog Global
            </h3>
            <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
              Pantau semua aset digital yang diunggah oleh merchant dan{" "}
              <span className="text-foreground font-semibold tabular-nums">
                {(kpis?.pendingWithdrawals || 0).toLocaleString("id-ID")} antrean penarikan
              </span>{" "}
              yang menunggu proses admin.
            </p>
            <div className="flex items-center gap-2 mt-1">
              <Link href="/admin/products">
                <button className="text-xs font-bold text-[#00AA5B] px-4 py-2 rounded-xl border border-[#00AA5B]/30 bg-[#00AA5B]/5 hover:bg-[#00AA5B]/15 transition-colors cursor-pointer">
                  Review Produk
                </button>
              </Link>
              <Link href="/admin/withdrawals">
                <button className="text-xs font-bold text-foreground px-4 py-2 rounded-xl border border-border dark:border-white/10 bg-white dark:bg-[#0F0F0F] hover:bg-muted/60 transition-colors cursor-pointer">
                  Tarik Dana ({kpis?.pendingWithdrawals || 0})
                </button>
              </Link>
            </div>
          </Card>

          <Card className="border border-dashed border-border/80 dark:border-white/[0.12] bg-white dark:bg-[#141414] rounded-2xl p-5 flex flex-col items-center text-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 flex items-center justify-center border border-amber-500/20">
              <ShieldAlert className="w-4 h-4 text-amber-500" />
            </div>
            <h3 className="text-sm font-headline font-bold text-foreground">Resolusi Sengketa</h3>
            <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
              {kpis && kpis.activeDisputes > 0 ? (
                <>
                  Terdapat{" "}
                  <span className="text-amber-500 font-bold tabular-nums">
                    {kpis.activeDisputes.toLocaleString("id-ID")} kasus aktif
                  </span>{" "}
                  yang membutuhkan intervensi admin untuk mempercepat keputusan rekber.
                </>
              ) : (
                <>
                  Tidak ada sengketa aktif saat ini. Seluruh transaksi rekber berjalan aman dan lancar.
                </>
              )}
            </p>
            <Link href="/admin/disputes">
              <button className="mt-1 text-xs font-bold text-[#00AA5B] px-4 py-2 rounded-xl border border-[#00AA5B]/30 bg-[#00AA5B]/5 hover:bg-[#00AA5B]/15 transition-colors cursor-pointer">
                Buka Pusat Resolusi
              </button>
            </Link>
          </Card>
        </div>
      </div>
    </main>
  );
}
