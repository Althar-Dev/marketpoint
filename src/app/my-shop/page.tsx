"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from "@/firebase";
import { doc, collection, query, setDoc, serverTimestamp } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ShoppingBag,
  Plus,
  ExternalLink,
  History,
  ArrowRight,
  TrendingUp,
  ArrowUpRight,
  ShieldCheck,
  Zap,
  Star,
  Lock,
  Clock,
  CheckCircle2
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";

import { useMerchantShop } from "@/context/merchant-context";
import { computeShopSettlementProfile } from "@/lib/settlement";
import { getProductActiveFlashSale } from "@/lib/flash-sale";

export default function MerchantDashboard() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  const {
    shop,
    shopId,
    activePlanId,
    loading: merchantLoading,
    isOwner,
    isStaff,
    staffRole,
    staffRoleLabel,
    staffPermissions,
  } = useMerchantShop();

  const activeShopTargetId = shopId || user?.uid;

  const canAccessFinance = isOwner || staffRole === "CO_OWNER" || !!staffPermissions?.finance;

  const userRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "users", user.uid);
  }, [db, user]);

  const walletRef = useMemoFirebase(() => {
    if (!activeShopTargetId) return null;
    return doc(db, "users", activeShopTargetId, "wallet", "info");
  }, [db, activeShopTargetId]);

  const ordersQuery = useMemoFirebase(() => {
    if (!activeShopTargetId || !db) return null;
    return query(collection(db, "shops", activeShopTargetId, "orders"));
  }, [db, activeShopTargetId]);

  const { data: userData, loading: userLoading } = useDoc(userRef);
  const { data: wallet } = useDoc(walletRef);
  const { data: rawOrders } = useCollection<any>(ordersQuery);
  const [pgOrders, setPgOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  useEffect(() => {
    if (!activeShopTargetId) return;
    fetch(`/api/transactions?shopId=${activeShopTargetId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.transactions)) {
          setPgOrders(data.transactions);
        }
      })
      .catch((err) => console.warn("[DASHBOARD ORDERS PG FETCH ERROR]", err));

    fetch(`/api/products?shopId=${activeShopTargetId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.products)) {
          setProducts(data.products);
        }
      })
      .catch((err) => console.warn("[DASHBOARD PRODUCTS FETCH ERROR]", err));
  }, [activeShopTargetId]);

  const orders = useMemo(() => {
    const combined: any[] = [...(rawOrders || [])];
    const seen = new Set(combined.map((o) => o.invoiceNumber || o.id));

    for (const po of pgOrders) {
      const key = po.invoiceNumber || po.id;
      if (!seen.has(key)) {
        seen.add(key);
        const grossVal = Number(po.itemsSubtotal || po.totalAmount || 0);
        const discVal = Number(po.discount || 0);
        const feeVal = Number(po.platformFee || 0);
        const parsedNet = Number(po.netAmount);
        const safeNet = (!isNaN(parsedNet) && parsedNet > 0) ? parsedNet : Math.max(0, grossVal - discVal - feeVal);

        combined.push({
          id: po.id,
          invoiceNumber: po.invoiceNumber,
          productTitle: po.productTitle,
          totalAmount: Number(po.totalAmount),
          itemsSubtotal: Number(po.itemsSubtotal || po.totalAmount),
          discount: discVal,
          platformFee: feeVal,
          platformFeeRate: Number(po.platformFeeRate || 0),
          shopTier: po.shopTier || "free",
          netAmount: safeNet,
          amount: safeNet,
          status: po.status,
          createdAt: po.createdAt,
          updatedAt: po.updatedAt,
        });
      }
    }
    return combined;
  }, [rawOrders, pgOrders]);

  // Durasi settlement dinamis berdasarkan Level Settlement toko (H+7 s/d H+2)
  const settlementProfile = useMemo(() => {
    return computeShopSettlementProfile({
      shop,
      activePlanId,
      orders,
    });
  }, [shop, activePlanId, orders]);
  const SETTLEMENT_MS = settlementProfile.ms;

  // Hitung statistik toko secara real-time dari riwayat pesanan
  const statsData = useMemo(() => {
    const now = Date.now();
    const pendingOrders = orders.filter((o) => o.status === "PENDING" || o.status === "PROCESSING");
    const paidOrders = orders.filter((o) => o.status === "PAID" || o.status === "COMPLETED" || o.status === "SETTLED");

    // 1. Pesanan Baru (Menunggu diproses / verifikasi)
    const newOrdersCount = pendingOrders.length;

    // 2. Saldo Tertahan & Saldo Tersedia (Settlement 3 Hari):
    let heldBalance = 0;
    let availableBalance = 0;

    for (const o of orders) {
      const subtotal = Number(
        o.itemsSubtotal ||
        (Number(o.unitPrice || 0) * Number(o.quantity || 1)) ||
        o.totalAmount ||
        o.amount ||
        0
      );
      const discount = Number(o.voucherDiscount ?? o.discount ?? 0);
      const flashSaleDiscount = Number(o.flashSaleDiscount || 0);
      const platformFee = Number(o.platformFee || o.platform_fee || 0);
      const parsedNet = Number(o.netAmount);
      const expectedNet = Math.max(0, subtotal - discount - platformFee);
      const wasDoubleDiscounted = flashSaleDiscount > 0 && !isNaN(parsedNet) && Math.abs(parsedNet - Math.max(0, subtotal - discount - flashSaleDiscount - platformFee)) <= 1;
      const netAmount = (!isNaN(parsedNet) && parsedNet > 0 && !wasDoubleDiscounted)
        ? parsedNet
        : expectedNet;

      if (o.status === "PENDING" || o.status === "PROCESSING") {
        heldBalance += netAmount;
      } else if (o.status === "PAID" || o.status === "COMPLETED" || o.status === "SETTLED") {
        const orderDate = o.createdAt?.toDate
          ? o.createdAt.toDate().getTime()
          : (o.createdAt ? new Date(o.createdAt).getTime() : now);

        const isSettled = o.status === "SETTLED" || (now - orderDate >= SETTLEMENT_MS);

        if (isSettled) {
          availableBalance += netAmount;
        } else {
          // Tertahan selama 3 hari untuk proteksi garansi pesanan
          heldBalance += netAmount;
        }
      }
    }

    // 3. Pendapatan Bulan Ini & Hari Ini
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    const parseOrderDate = (o: any) => {
      if (o.updatedAt?.toDate) return o.updatedAt.toDate();
      if (o.createdAt?.toDate) return o.createdAt.toDate();
      if (o.updatedAt) {
        const d = new Date(o.updatedAt);
        if (!isNaN(d.getTime())) return d;
      }
      if (o.createdAt) {
        const d = new Date(o.createdAt);
        if (!isNaN(d.getTime())) return d;
      }
      if (o.timestamp) {
        const d = new Date(o.timestamp);
        if (!isNaN(d.getTime())) return d;
      }
      return null;
    };

    const getOrderNet = (o: any) => {
      const sub = Number(o.itemsSubtotal || (Number(o.unitPrice || 0) * Number(o.quantity || 1)) || o.totalAmount || 0);
      const disc = Number(o.voucherDiscount ?? o.discount ?? 0);
      const fsDisc = Number(o.flashSaleDiscount || 0);
      const fee = Number(o.platformFee || o.platform_fee || 0);
      const parsedNet = Number(o.netAmount);
      const expectedNet = Math.max(0, sub - disc - fee);
      const wasDoubleDiscounted = fsDisc > 0 && !isNaN(parsedNet) && Math.abs(parsedNet - Math.max(0, sub - disc - fsDisc - fee)) <= 1;
      return (!isNaN(parsedNet) && parsedNet > 0 && !wasDoubleDiscounted) ? parsedNet : expectedNet;
    };

    const todayPaidOrders = paidOrders.filter((o) => {
      const ts = parseOrderDate(o);
      return ts ? ts >= today : false;
    });

    const monthPaidOrders = paidOrders.filter((o) => {
      const ts = parseOrderDate(o);
      return ts ? ts >= firstDayOfMonth : false;
    });

    const todayRevenue = todayPaidOrders.reduce((acc, o) => acc + getOrderNet(o), 0);
    const monthRevenue = monthPaidOrders.reduce((acc, o) => acc + getOrderNet(o), 0);
    const displayRevenue = todayRevenue > 0 ? todayRevenue : monthRevenue;
    const revenueSub = todayRevenue > 0 ? "Hari ini" : "Bulan ini";

    // 4. Total Transaksi Selesai / Terkirim
    const completedCount = paidOrders.length;

    const totalNetRevenue = paidOrders.reduce((acc, o) => {
      return acc + getOrderNet(o);
    }, 0);

    return {
      newOrdersCount,
      heldBalance,
      availableBalance,
      todayRevenue,
      monthRevenue,
      displayRevenue,
      revenueSub,
      completedCount,
      totalRevenue: totalNetRevenue,
    };
  }, [orders]);

  // Top 5 Produk Terlaris
  const topProducts = useMemo(() => {
    const orderSalesCount: Record<string, { count: number; revenue: number }> = {};
    for (const o of orders) {
      if (o.status === "PAID" || o.status === "COMPLETED" || o.status === "SETTLED") {
        const title = o.productTitle || o.title || "Produk";
        if (!orderSalesCount[title]) {
          orderSalesCount[title] = { count: 0, revenue: 0 };
        }
        orderSalesCount[title].count += Number(o.quantity || 1);
        orderSalesCount[title].revenue += Number(o.totalAmount || o.amount || 0);
      }
    }

    if (products.length > 0) {
      return [...products]
        .map((p) => {
          const fromOrders = orderSalesCount[p.title];
          const realSales = Math.max(Number(p.salesCount || 0), fromOrders ? fromOrders.count : 0);
          return {
            ...p,
            salesCount: realSales,
          };
        })
        .sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0))
        .slice(0, 5);
    }

    // Jika list products kosong tapi ada penjualan di database orders
    const orderKeys = Object.keys(orderSalesCount);
    if (orderKeys.length > 0) {
      return orderKeys
        .map((title) => ({
          id: title,
          title,
          salesCount: orderSalesCount[title].count,
          price: Math.round(orderSalesCount[title].revenue / Math.max(1, orderSalesCount[title].count)),
          categoryName: "Digital",
          images: [{ imageUrl: "https://cdn.marketpoint.id/marketpointid.png" }],
        }))
        .sort((a, b) => b.salesCount - a.salesCount)
        .slice(0, 5);
    }

    return [];
  }, [products, orders]);

  // Top 5 Transaksi Terbaru Toko
  const recentTransactions = useMemo(() => {
    const sorted = [...orders].sort((a, b) => {
      const tA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      const tB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
      return tB - tA;
    });

    return sorted.slice(0, 5);
  }, [orders]);

  // Sinkronisasi saldo dompet toko dengan status settlement
  useEffect(() => {
    if (!db || !activeShopTargetId || orders.length === 0) return;
    if (statsData.heldBalance > 0 || statsData.availableBalance > 0) {
      setDoc(
        doc(db, "users", activeShopTargetId, "wallet", "info"),
        {
          pendingBalance: statsData.heldBalance,
          balance: statsData.availableBalance,
          totalRevenue: statsData.totalRevenue,
          currency: "IDR",
          userId: activeShopTargetId,
          lastReconciledAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => { });
    }
  }, [db, activeShopTargetId, statsData]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || authLoading || userLoading || merchantLoading) return;

    if (!user) {
      router.push("/login");
      return;
    }

    const hasShopFlag = userData?.hasShop === true;
    const hasShopDoc = !!shop;
    const isStaffMember = isStaff || !!userData?.staffShopId || userData?.isStaff === true;

    // Staff or owner should never be prompted to create a shop
    if (!hasShopFlag && !hasShopDoc && !isStaffMember) {
      router.replace("/my-shop/setup");
    }
  }, [userData, userLoading, shop, merchantLoading, isStaff, user, authLoading, router, mounted]);

  if (!mounted || authLoading || userLoading || merchantLoading || !user) {
    return (
      <main className="flex-1 p-3 md:p-6 lg:p-8">
        <div className="max-w-screen-xl mx-auto space-y-5">
          <div className="flex justify-end gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-32 rounded-lg" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8">
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
            <div className="lg:col-span-4">
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        </div>
      </main>
    );
  }

  if (!shop) return <div className="min-h-screen bg-[#F8FAFC]" />;

  return (
    <main className="flex-1 p-4 md:p-6 lg:p-8 bg-[#F9FAFB]">
      <div className="max-w-screen-xl mx-auto space-y-6">

        <div className="flex items-center justify-between gap-4">
          <div className="hidden md:block">
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight text-[#212121]">Ringkasan Toko</h2>
              {isStaff && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">
                  {staffRoleLabel || "Staf Toko"}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">Pantau performa dan kelola operasional toko Anda.</p>
          </div>
          <div className="flex gap-2 ml-auto">
            <Button asChild variant="outline" className="h-9 px-4 rounded-xl font-bold text-[11px] gap-2 border-border hover:bg-white transition-all">
              <Link href={`/${shop.slug}`} target="_blank">
                <ExternalLink className="w-3.5 h-3.5" /> Lihat Toko
              </Link>
            </Button>
            <Button className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 font-bold text-[11px] gap-2 shadow-md border border-[#00AA5B] text-white transition-all">
              <Plus className="w-3.5 h-3.5" /> Tambah Produk
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">

          <div className="lg:col-span-8">
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 h-full">
              {[
                {
                  label: "Pesanan Baru",
                  value: statsData.newOrdersCount.toString(),
                  color: "text-blue-950",
                  sub: "Menunggu diproses",
                  icon: ShoppingBag,
                  cardBg: "bg-gradient-to-br from-blue-50/80 via-white to-blue-50/30 border-blue-200/80 hover:border-blue-400 hover:shadow-blue-500/10",
                  iconBg: "bg-blue-600 text-white shadow-xs shadow-blue-500/30",
                  subBg: "bg-blue-100/80 text-blue-700 border-blue-200/60",
                  watermarkColor: "text-blue-600",
                  href: "/my-shop/orders?tab=pending"
                },
                {
                  label: "Saldo Tertahan",
                  value: `Rp ${statsData.heldBalance.toLocaleString('id-ID')}`,
                  color: "text-amber-700",
                  sub: "Settlement 3 hari",
                  icon: Clock,
                  cardBg: "bg-gradient-to-br from-amber-50/80 via-white to-amber-50/30 border-amber-200/80 hover:border-amber-400 hover:shadow-amber-500/10",
                  iconBg: "bg-amber-500 text-white shadow-xs shadow-amber-500/30",
                  subBg: "bg-amber-100/80 text-amber-800 border-amber-200/60",
                  watermarkColor: "text-amber-500",
                  href: "/my-shop/wallet"
                },
                {
                  label: "Pendapatan",
                  value: `Rp ${(statsData.displayRevenue ?? statsData.todayRevenue).toLocaleString('id-ID')}`,
                  color: "text-[#00AA5B]",
                  sub: statsData.revenueSub || "Hari ini",
                  icon: TrendingUp,
                  cardBg: "bg-gradient-to-br from-emerald-50/80 via-white to-emerald-50/30 border-emerald-200/80 hover:border-[#00AA5B] hover:shadow-emerald-500/10",
                  iconBg: "bg-[#00AA5B] text-white shadow-xs shadow-emerald-500/30",
                  subBg: "bg-emerald-100/80 text-[#00AA5B] border-emerald-200/60 font-bold",
                  watermarkColor: "text-[#00AA5B]",
                  href: "/my-shop/wallet"
                },
                {
                  label: "Pesanan Selesai",
                  value: statsData.completedCount.toString(),
                  color: "text-purple-950",
                  sub: "Trafik & transaksi",
                  icon: CheckCircle2,
                  cardBg: "bg-gradient-to-br from-purple-50/80 via-white to-purple-50/30 border-purple-200/80 hover:border-purple-400 hover:shadow-purple-500/10",
                  iconBg: "bg-purple-600 text-white shadow-xs shadow-purple-500/30",
                  subBg: "bg-purple-100/80 text-purple-700 border-purple-200/60",
                  watermarkColor: "text-purple-600",
                  href: "/my-shop/orders?tab=completed"
                },
              ].map((stat, idx) => (
                <Link
                  key={idx}
                  href={stat.href}
                  className={cn(
                    "relative overflow-hidden p-3.5 sm:p-4 rounded-2xl border-[1.5px] transition-all duration-300 cursor-pointer shadow-xs hover:shadow-md group flex flex-col justify-between",
                    stat.cardBg
                  )}
                >
                  {/* Decorative Background Watermark Icon */}
                  <div className={cn("absolute -right-2 -bottom-2 opacity-[0.07] group-hover:opacity-[0.14] group-hover:scale-110 transition-all duration-500 pointer-events-none", stat.watermarkColor)}>
                    <stat.icon className="w-16 h-16 sm:w-20 sm:h-20" />
                  </div>

                  <div className="flex items-center justify-between relative z-10">
                    <div className={cn("w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 duration-300", stat.iconBg)}>
                      <stat.icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                    <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full border leading-tight", stat.subBg)}>
                      {stat.sub}
                    </span>
                  </div>

                  <div className="mt-2.5 sm:mt-3 relative z-10">
                    <p className={cn("text-base sm:text-xl font-black tracking-tight", stat.color)}>
                      {stat.value}
                    </p>
                    <p className="text-[11px] sm:text-xs font-bold text-slate-700 mt-0.5">
                      {stat.label}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-6">
            <Card className="border-border border-[1.5px] shadow-sm rounded-2xl bg-[#00AA5B] text-white overflow-hidden relative group">
              <div className="absolute top-0 right-0 p-6 opacity-20 group-hover:scale-105 transition-transform duration-500">
                <img src="/assets/icon/wallets.png" className="w-16 h-16" alt="Wallet" />
              </div>
              <CardContent className="p-6 relative z-10 flex flex-col gap-6">
                <div>
                  <div className="flex items-center gap-2 opacity-90 mb-1.5">
                    <img src="/assets/icon/wallets.png" className="w-4 h-4" alt="Wallet" />
                    <span className="text-[11px] font-bold tracking-wider">Saldo Penghasilan</span>
                    {!canAccessFinance && (
                      <span className="flex items-center gap-1 text-[9px] bg-black/20 px-2 py-0.5 rounded-full font-medium ml-auto">
                        <Lock className="w-2.5 h-2.5" /> Dibatasi
                      </span>
                    )}
                  </div>
                  {canAccessFinance ? (
                    <div className="flex items-baseline gap-1">
                      <span className="text-xs font-medium">Rp</span>
                      <p className="text-2xl font-bold tracking-tight">
                        {statsData.availableBalance.toLocaleString('id-ID')}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-baseline gap-1">
                      <span className="text-sm font-medium">Rp</span>
                      <p className="text-2xl font-black tracking-widest opacity-60">
                        ••••••••
                      </p>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {canAccessFinance ? (
                    <>
                      <Button asChild variant="secondary" className="h-9 rounded-xl bg-white/20 hover:bg-white/30 border-none text-white font-bold text-[11px] transition-all">
                        <Link href="/my-shop/wallet">Tarik Saldo</Link>
                      </Button>
                      <Button asChild variant="secondary" className="h-9 rounded-xl bg-white/20 hover:bg-white/30 border-none text-white font-bold text-[11px] transition-all">
                        <Link href="/my-shop/wallet">Riwayat</Link>
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button disabled variant="secondary" className="h-9 rounded-xl bg-white/10 border-none text-white/50 font-medium text-[11px] cursor-not-allowed">
                        Tarik Saldo
                      </Button>
                      <Button disabled variant="secondary" className="h-9 rounded-xl bg-white/10 border-none text-white/50 font-medium text-[11px] cursor-not-allowed">
                        Riwayat
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border-border border-[1.5px] shadow-sm rounded-2xl bg-white p-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#8B5CF6]/10 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[#8B5CF6]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#2E3137]">Status Toko</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <div className="h-1.5 w-1.5 rounded-full bg-[#00AA5B] animate-pulse"></div>
                    <span className="text-[10px] text-muted-foreground font-bold">Aktif & Terverifikasi</span>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Produk Terlaris */}
          <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] flex flex-col overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-border/50 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F]">
              <div className="flex items-center justify-between gap-3 w-full">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-bold text-[#212121] dark:text-white tracking-tight">
                      Produk Terlaris
                    </CardTitle>
                    <p className="text-[11px] text-muted-foreground">
                      Top 5 produk dengan performa penjualan terbaik
                    </p>
                  </div>
                </div>
                <Link
                  href="/my-shop/products"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00AA5B] hover:text-[#009950] px-2.5 py-1 rounded-lg hover:bg-[#00AA5B]/10 transition-colors shrink-0"
                >
                  Kelola
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </CardHeader>

            {topProducts.length === 0 ? (
              <CardContent className="flex flex-col items-center justify-center py-14 px-5 text-center flex-1">
                <div className="w-12 h-12 bg-muted/30 rounded-2xl flex items-center justify-center mb-3.5 border border-border/60">
                  <ShoppingBag className="w-5 h-5 text-muted-foreground opacity-40" />
                </div>
                <h3 className="text-xs font-bold text-[#212121] dark:text-white">Belum Ada Data Produk</h3>
                <p className="text-[11px] text-muted-foreground max-w-[240px] mt-1 leading-relaxed">
                  Performa produk Anda akan tampil di sini setelah pesanan selesai.
                </p>
                <Button asChild variant="outline" className="mt-5 h-8 px-4 rounded-xl text-[11px] font-bold border-border">
                  <Link href="/my-shop/products">Tambah Produk Pertama</Link>
                </Button>
              </CardContent>
            ) : (
              <CardContent className="p-0 flex-1 flex flex-col divide-y divide-border/50 dark:divide-white/[0.06]">
                {(() => {
                  const maxSales = Math.max(1, ...topProducts.map((p) => Number(p.salesCount || 0)));
                  return topProducts.map((product, idx) => {
                    const img = product.images?.[0]?.imageUrl || "https://cdn.marketpoint.id/marketpointid.png";
                    const sales = Number(product.salesCount || 0);
                    const pct = sales > 0 ? Math.max(12, Math.round((sales / maxSales) * 100)) : 0;
                    const activeFs = getProductActiveFlashSale(product.id, shop?.flashSales);
                    const rankClass =
                      idx === 0
                        ? "bg-amber-500 text-white"
                        : idx === 1
                          ? "bg-slate-400 text-white"
                          : idx === 2
                            ? "bg-orange-500 text-white"
                            : "bg-zinc-700 text-zinc-200";

                    return (
                      <Link
                        key={product.id || idx}
                        href="/my-shop/products"
                        className="group flex items-center justify-between gap-3.5 px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="relative w-11 h-11 rounded-xl border border-border/60 dark:border-white/10 overflow-hidden bg-muted shrink-0">
                            <Image src={img} alt={product.title} fill className="object-cover group-hover:scale-105 transition-transform duration-300" />
                            <span
                              className={cn(
                                "absolute top-0 left-0 text-[9px] font-black leading-none px-1.5 py-0.5 rounded-br-lg shadow-xs",
                                rankClass
                              )}
                            >
                              #{idx + 1}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p className="text-xs sm:text-[13px] font-bold text-[#212121] dark:text-white truncate group-hover:text-[#00AA5B] transition-colors">
                              {product.title}
                            </p>
                            <div className="flex items-center gap-2">
                              <span className="text-[9.5px] uppercase tracking-wider font-semibold text-muted-foreground shrink-0">
                                {product.categoryName || "Digital"}
                              </span>
                              <div className="hidden sm:block h-1.5 flex-1 max-w-[96px] rounded-full bg-slate-100 dark:bg-white/[0.07] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#00AA5B] to-emerald-400 transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className={cn(
                                "text-[10.5px] font-bold tabular-nums shrink-0",
                                sales > 0 ? "text-[#00AA5B]" : "text-muted-foreground"
                              )}>
                                {sales} terjual
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 pl-2">
                          {activeFs ? (
                            <div className="flex flex-col items-end gap-0.5">
                              <p className="text-xs sm:text-[13px] font-extrabold text-[#FF385C] tabular-nums whitespace-nowrap">
                                Rp {Number(activeFs.discountPrice || 0).toLocaleString("id-ID")}
                              </p>
                              <div className="flex items-center gap-1">
                                <span className="text-[9.5px] text-muted-foreground line-through tabular-nums whitespace-nowrap">
                                  Rp {Number(activeFs.originalPrice || product.price || 0).toLocaleString("id-ID")}
                                </span>
                                <span className="inline-flex items-center px-1 py-0.5 rounded bg-rose-500/15 text-[#FF385C] text-[8.5px] font-black leading-none whitespace-nowrap">
                                  ⚡-{activeFs.discountPercentage}%
                                </span>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs sm:text-[13px] font-extrabold text-[#212121] dark:text-white tabular-nums whitespace-nowrap">
                              Rp {Number(product.price || 0).toLocaleString("id-ID")}
                            </p>
                          )}
                        </div>
                      </Link>
                    );
                  });
                })()}
              </CardContent>
            )}
          </Card>

          {/* Aktivitas Transaksi */}
          <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] flex flex-col overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-border/50 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F]">
              <div className="flex items-center justify-between gap-3 w-full">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-[#00AA5B]/10 border border-[#00AA5B]/20 flex items-center justify-center shrink-0">
                    <History className="w-4 h-4 text-[#00AA5B]" />
                  </div>
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-bold text-[#212121] dark:text-white tracking-tight">
                      Aktivitas Transaksi
                    </CardTitle>
                    <p className="text-[11px] text-muted-foreground">
                      Riwayat pembayaran masuk & keluar terbaru
                    </p>
                  </div>
                </div>
                <Link
                  href="/my-shop/wallet"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00AA5B] hover:text-[#009950] px-2.5 py-1 rounded-lg hover:bg-[#00AA5B]/10 transition-colors shrink-0"
                >
                  Lihat Semua
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </CardHeader>

            {recentTransactions.length === 0 ? (
              <CardContent className="flex flex-col items-center justify-center py-14 px-5 text-center flex-1">
                <div className="w-12 h-12 bg-muted/30 rounded-2xl flex items-center justify-center mb-3.5 border border-border/60">
                  <Zap className="w-5 h-5 text-muted-foreground opacity-40" />
                </div>
                <h3 className="text-xs font-bold text-[#212121] dark:text-white">Belum Ada Transaksi</h3>
                <p className="text-[11px] text-muted-foreground max-w-[240px] mt-1 leading-relaxed">
                  Semua catatan arus kas toko Anda akan tercatat otomatis di sini.
                </p>
              </CardContent>
            ) : (
              <CardContent className="p-0 flex-1 flex flex-col divide-y divide-border/50 dark:divide-white/[0.06]">
                {recentTransactions.map((tx, idx) => {
                  const subtotal = Number(
                    tx.itemsSubtotal ||
                    (Number(tx.unitPrice || 0) * Number(tx.quantity || 1)) ||
                    tx.totalAmount ||
                    tx.amount ||
                    0
                  );
                  const discount = Number(tx.voucherDiscount ?? tx.discount ?? 0);
                  const fee = Number(tx.platformFee || tx.platform_fee || 0);
                  const netAmount = Math.max(0, subtotal - discount - fee);
                  const isPaid = tx.status === "PAID" || tx.status === "COMPLETED" || tx.status === "SETTLED";
                  const dateStr = tx.createdAt?.toDate
                    ? tx.createdAt.toDate().toLocaleDateString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
                    : (tx.createdAt ? new Date(tx.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Baru saja");

                  return (
                    <Link
                      key={tx.id || idx}
                      href="/my-shop/wallet"
                      className="group flex items-center justify-between gap-3.5 px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className={cn(
                          "w-10 h-10 rounded-full flex items-center justify-center shrink-0 border",
                          isPaid
                            ? "bg-[#00AA5B]/10 text-[#00AA5B] border-[#00AA5B]/20"
                            : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                        )}>
                          {isPaid ? <ArrowUpRight className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs sm:text-[13px] font-bold text-[#212121] dark:text-white truncate group-hover:text-[#00AA5B] transition-colors">
                            {tx.productTitle || tx.invoiceNumber || "Transaksi Toko"}
                          </p>
                          <div className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                            <span className="truncate">{dateStr}</span>
                            <span className="opacity-40">•</span>
                            <span className="font-mono text-[10px] opacity-80 shrink-0">
                              #{tx.invoiceNumber?.slice(-6) || tx.id?.slice(-6) || "INV"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 pl-2 space-y-1">
                        <p className={cn(
                          "text-xs sm:text-[13px] font-extrabold tabular-nums whitespace-nowrap",
                          isPaid ? "text-[#00AA5B]" : "text-amber-500"
                        )}>
                          +Rp {netAmount.toLocaleString("id-ID")}
                        </p>
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <span className={cn(
                            "w-1.5 h-1.5 rounded-full",
                            isPaid ? "bg-[#00AA5B]" : "bg-amber-500 animate-pulse"
                          )} />
                          <span className={cn(
                            "text-[10px] font-semibold",
                            isPaid ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                          )}>
                            {isPaid ? "Lunas" : "Menunggu"}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </CardContent>
            )}
          </Card>
        </div>

      </div>
    </main>
  );
}
