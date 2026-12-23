"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  TrendingUp,
  Users,
  ShoppingBag,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  DollarSign,
  Activity,
  Globe,
  PieChart,
  RefreshCw,
  Download,
  Minus,
} from "lucide-react";
import {
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Area,
  AreaChart,
} from "recharts";
import {
  ChartContainer,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { cn } from "@/lib/utils";
import { useUser } from "@/firebase";

interface GrowthInfo {
  label: string;
  trend: "up" | "down" | "flat";
}

interface AnalyticsData {
  period: "30days" | "6months" | "year";
  updatedAt: string;
  dbLatencyMs: number;
  kpis: {
    totalUsers: number;
    totalShops: number;
    activeShops: number;
    totalGmv: number;
    gmvGrowth: GrowthInfo;
    successOrders: number;
    pendingOrders: number;
    failedOrders: number;
    totalTransactions: number;
    ordersGrowth: GrowthInfo;
    successRatePct: number;
    avgOrderValue: number;
    totalBuyers: number;
    repeatBuyers: number;
    retentionPct: number;
  };
  revenueSeries: {
    key: string;
    label: string;
    revenue: number;
    orders: number;
  }[];
  categories: {
    name: string;
    count: number;
    volume: number;
    percent: number;
    color: string;
  }[];
}

const chartConfig = {
  revenue: {
    label: "Volume GMV",
    color: "#00AA5B",
  },
} satisfies ChartConfig;

function formatCompactRupiah(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(1).replace(/\.0$/, "")}Jt`;
  }
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

export default function AdminAnalytics() {
  const { user } = useUser();
  const [period, setPeriod] = useState<"30days" | "6months" | "year">("6months");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = useCallback(
    async (selectedPeriod: string, silent = false) => {
      if (!user) return;
      try {
        if (!silent) setRefreshing(true);
        const token = await user.getIdToken();
        const res = await fetch(`/api/admin/analytics?period=${selectedPeriod}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const json = await res.json();
        if (json.success) {
          setData(json);
          setError(null);
        } else {
          setError(json.message || "Gagal memuat analitik platform.");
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
    fetchAnalytics(period, false);
    const interval = setInterval(() => fetchAnalytics(period, true), 30_000);
    return () => clearInterval(interval);
  }, [user, period, fetchAnalytics]);

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ["Periode", "Volume GMV (Rp)", "Jumlah Transaksi Sukses"],
      ...data.revenueSeries.map((pt) => [pt.label, String(pt.revenue), String(pt.orders)]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `marketpoint-analytics-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpis = data?.kpis;
  const revenueSeries = data?.revenueSeries || [];
  const categories = data?.categories || [];
  const topCategory = categories[0];

  const stats = [
    {
      label: "Volume GMV",
      value: kpis ? formatCompactRupiah(kpis.totalGmv) : "Rp 0",
      sub: kpis ? `Rata-rata Rp ${kpis.avgOrderValue.toLocaleString("id-ID")}/order` : "",
      growth: kpis?.gmvGrowth || { label: "0%", trend: "flat" as const },
      icon: DollarSign,
    },
    {
      label: "Transaksi Sukses",
      value: kpis ? kpis.successOrders.toLocaleString("id-ID") : "0",
      sub: kpis ? `dari ${kpis.totalTransactions.toLocaleString("id-ID")} total` : "",
      growth: kpis?.ordersGrowth || { label: "0%", trend: "flat" as const },
      icon: ShoppingBag,
    },
    {
      label: "Retensi Pembeli",
      value: kpis ? `${kpis.retentionPct}%` : "0%",
      sub: kpis
        ? `${kpis.repeatBuyers.toLocaleString("id-ID")} dari ${kpis.totalBuyers.toLocaleString("id-ID")} pembeli`
        : "",
      growth: {
        label: kpis && kpis.repeatBuyers > 0 ? "Repeat" : "0%",
        trend: (kpis && kpis.retentionPct >= 20 ? "up" : "flat") as "up" | "flat",
      },
      icon: Users,
    },
    {
      label: "Rasio Sukses",
      value: kpis ? `${kpis.successRatePct}%` : "0%",
      sub: data ? `Latensi DB ${data.dbLatencyMs} ms` : "",
      growth: {
        label: data && data.dbLatencyMs < 1500 ? "Stabil" : "Lambat",
        trend: (data && data.dbLatencyMs < 1500 ? "up" : "down") as "up" | "down",
      },
      icon: Activity,
    },
  ];

  const periodLabel =
    period === "30days"
      ? "Visualisasi volume transaksi harian (30 hari terakhir)."
      : period === "year"
        ? "Visualisasi volume transaksi bulanan (12 bulan terakhir)."
        : "Visualisasi volume transaksi bulanan (6 bulan terakhir).";

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16">
        {/* Header Section */}
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1 hidden sm:block">
            <h2 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
              Analitik Platform
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Laporan performa pertumbuhan ekonomi dan aktivitas global secara real-time.
            </p>
          </div>
          <div className="flex items-center gap-2 ml-auto sm:ml-0">
            <Select
              value={period}
              onValueChange={(v: "30days" | "6months" | "year") => setPeriod(v)}
            >
              <SelectTrigger className="h-9 w-36 rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-xs font-semibold">
                <Calendar className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                <SelectValue placeholder="Periode" />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                <SelectItem value="30days" className="text-xs">30 Hari</SelectItem>
                <SelectItem value="6months" className="text-xs">6 Bulan</SelectItem>
                <SelectItem value="year" className="text-xs">1 Tahun</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              onClick={() => fetchAnalytics(period, false)}
              disabled={refreshing}
              title="Muat ulang data"
              className="h-9 w-9 rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] cursor-pointer"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-[#00AA5B]")} />
            </Button>
            <Button
              variant="outline"
              onClick={handleExportCsv}
              disabled={!data}
              className="h-9 px-3.5 rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] text-xs font-semibold gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-muted-foreground" /> Ekspor CSV
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        {/* Top Stats Grid */}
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
                      <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20">
                        <stat.icon className="w-4 h-4 text-[#00AA5B]" />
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

        {/* Main Growth Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          {/* Revenue Area Chart */}
          <Card className="lg:col-span-2 border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
            <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F]">
              <CardTitle className="text-xs sm:text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                <TrendingUp className="w-4 h-4 text-[#00AA5B]" />
                Tren Pertumbuhan Platform (GMV)
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                {periodLabel}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-5">
              {loading ? (
                <Skeleton className="h-[220px] sm:h-[260px] w-full rounded-xl" />
              ) : (
                <ChartContainer config={chartConfig} className="h-[220px] sm:h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenueSeries} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#00AA5B" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#00AA5B" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="currentColor"
                        className="text-border/40"
                      />
                      <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "#888", fontWeight: 500 }}
                        dy={10}
                        minTickGap={16}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "#888", fontWeight: 500 }}
                        tickFormatter={(v) =>
                          v >= 1_000_000
                            ? `${(v / 1_000_000).toFixed(1)}Jt`
                            : v >= 1_000
                              ? `${Math.round(v / 1_000)}rb`
                              : String(v)
                        }
                      />
                      <Tooltip
                        content={
                          <ChartTooltipContent
                            formatter={(value) =>
                              `Rp ${Number(value || 0).toLocaleString("id-ID")}`
                            }
                          />
                        }
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#00AA5B"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#colorRev)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </ChartContainer>
              )}
              <div className="flex justify-center gap-5 mt-4">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-1 rounded-full bg-[#00AA5B]" />
                  <span className="text-xs font-medium text-muted-foreground">
                    Volume GMV Real-time (Rp)
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Category Distribution */}
          <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden flex flex-col">
            <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F]">
              <CardTitle className="text-xs sm:text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                <PieChart className="w-4 h-4 text-[#00AA5B]" />
                Kontribusi Kategori
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Distribusi transaksi sukses berdasarkan kategori produk.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-5">
              {loading ? (
                <div className="space-y-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="space-y-1.5">
                      <div className="flex justify-between">
                        <Skeleton className="h-3.5 w-28" />
                        <Skeleton className="h-3.5 w-10" />
                      </div>
                      <Skeleton className="h-2 w-full rounded-full" />
                    </div>
                  ))}
                </div>
              ) : categories.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                  <PieChart className="w-8 h-8 text-muted-foreground/40 mb-2" />
                  <p className="text-xs font-semibold text-foreground">Belum ada data kategori</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Data otomatis terisi dari transaksi sukses.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {categories.map((cat, i) => (
                    <div key={i} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-foreground truncate">{cat.name}</span>
                        <span className="font-bold text-[#00AA5B] tabular-nums shrink-0">
                          {cat.percent}%{" "}
                          <span className="text-[10px] text-muted-foreground font-medium">
                            ({cat.count})
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full bg-neutral-200/70 dark:bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700 ease-out"
                          style={{ width: `${cat.percent}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20">
                <div className="flex items-start gap-2.5">
                  <Globe className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-foreground">Wawasan Sektoral</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                      {topCategory ? (
                        <>
                          Kategori{" "}
                          <span className="text-[#00AA5B] font-semibold">{topCategory.name}</span>{" "}
                          memimpin kontribusi sebesar{" "}
                          <span className="font-semibold text-foreground tabular-nums">
                            {topCategory.percent}%
                          </span>{" "}
                          ({topCategory.count.toLocaleString("id-ID")} transaksi).
                        </>
                      ) : (
                        <>Wawasan otomatis akan muncul begitu transaksi sukses mulai tercatat.</>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bottom Insights Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border border-dashed border-border/80 dark:border-white/[0.12] bg-white dark:bg-[#141414] rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4 text-[#00AA5B]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-foreground truncate">
                  Log Transaksi Global
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5 truncate tabular-nums">
                  {kpis
                    ? `${kpis.pendingOrders} pending · ${kpis.failedOrders} gagal/batal · DB ${data?.dbLatencyMs ?? 0}ms`
                    : "Memuat status transaksi..."}
                </p>
              </div>
            </div>
            <Link href="/admin/transactions">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-xl text-xs font-bold text-[#00AA5B] hover:bg-[#00AA5B]/10 shrink-0 cursor-pointer"
              >
                Lihat Log
              </Button>
            </Link>
          </Card>

          <Card className="border border-dashed border-border/80 dark:border-white/[0.12] bg-white dark:bg-[#141414] rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-[#00AA5B]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-foreground truncate">
                  Ekosistem Merchant & Pengguna
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5 truncate tabular-nums">
                  {kpis
                    ? `${kpis.activeShops.toLocaleString("id-ID")} toko aktif · ${kpis.totalUsers.toLocaleString("id-ID")} pengguna terdaftar`
                    : "Memuat data ekosistem..."}
                </p>
              </div>
            </div>
            <Link href="/admin/shops">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-xl text-xs font-bold text-[#00AA5B] hover:bg-[#00AA5B]/10 shrink-0 cursor-pointer"
              >
                Kelola Toko
              </Button>
            </Link>
          </Card>
        </div>
      </div>
    </main>
  );
}
