"use client";

import { useState, useEffect, useMemo } from "react";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from "@/firebase";
import { doc, collection, query, where } from "firebase/firestore";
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
import { Icon } from "@iconify/react";
import { cn } from "@/lib/utils";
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

import { useMerchantShop } from "@/context/merchant-context";

interface OrderItem {
  id: string;
  invoiceNumber?: string;
  productTitle?: string;
  product?: string;
  productImage?: string;
  buyer?: string;
  buyerName?: string;
  amount?: number;
  totalAmount?: number;
  status: "PENDING" | "PROCESSING" | "COMPLETED" | "CANCELLED" | "PAID" | "SETTLED";
  date?: string;
  createdAt?: any;
  paymentMethod?: string;
  paymentMethodName?: string;
}

export default function MerchantOrdersPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { shopId } = useMerchantShop();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "pending" | "processing" | "completed" | "cancelled">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "highest" | "lowest">("newest");
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeShopTargetId = shopId || user?.uid;

  const shopRef = useMemoFirebase(() => {
    if (!activeShopTargetId || !db) return null;
    return doc(db, "shops", activeShopTargetId);
  }, [db, activeShopTargetId]);

  const { data: shop, loading: shopLoading } = useDoc(shopRef);

  // Query order nyata toko dari Firestore
  const ordersQuery = useMemoFirebase(() => {
    if (!activeShopTargetId || !db) return null;
    return query(collection(db, "shops", activeShopTargetId, "orders"));
  }, [db, activeShopTargetId]);

  const { data: rawOrders, loading: ordersLoading } = useCollection<any>(ordersQuery);
  const [pgOrders, setPgOrders] = useState<any[]>([]);

  useEffect(() => {
    if (!activeShopTargetId) return;
    fetch(`/api/transactions?shopId=${activeShopTargetId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.transactions)) {
          setPgOrders(data.transactions);
        }
      })
      .catch((err) => console.warn("[MERCHANT ORDERS PG FETCH ERROR]", err));
  }, [activeShopTargetId]);

  const orders: OrderItem[] = useMemo(() => {
    const combined: any[] = [...(rawOrders || [])];
    const seen = new Set(combined.map((o) => o.invoiceNumber || o.id));

    for (const po of pgOrders) {
      const key = po.invoiceNumber || po.id;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push({
          id: po.id,
          invoiceNumber: po.invoiceNumber,
          productTitle: po.productTitle,
          product: po.productTitle,
          productImage: po.productImage,
          buyer: po.buyerName || po.buyerEmail?.split("@")[0] || "Pelanggan",
          buyerName: po.buyerName || po.buyerEmail?.split("@")[0] || "Pelanggan",
          amount: Number(po.totalAmount),
          totalAmount: Number(po.totalAmount),
          status: po.status,
          createdAt: po.createdAt,
          date: po.createdAt ? new Date(po.createdAt).toLocaleDateString("id-ID") : undefined,
          paymentMethod: po.paymentMethod,
          paymentMethodName: po.paymentMethodName,
        });
      }
    }
    return combined;
  }, [rawOrders, pgOrders]);

  const pendingCount = orders.filter(o => o.status === "PENDING").length;
  const processingCount = orders.filter(o => o.status === "PROCESSING").length;
  const completedCount = orders.filter(o => o.status === "COMPLETED" || o.status === "PAID" || o.status === "SETTLED").length;
  const cancelledCount = orders.filter(o => o.status === "CANCELLED").length;

  const filteredOrders = orders.filter((order) => {
    if (activeTab === "pending" && order.status !== "PENDING") return false;
    if (activeTab === "processing" && order.status !== "PROCESSING") return false;
    if (activeTab === "completed" && order.status !== "COMPLETED" && order.status !== "PAID" && order.status !== "SETTLED") return false;
    if (activeTab === "cancelled" && order.status !== "CANCELLED") return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = (order.invoiceNumber || order.id)?.toLowerCase().includes(q);
      const matchProduct = (order.productTitle || order.product)?.toLowerCase().includes(q);
      const matchBuyer = (order.buyerName || order.buyer)?.toLowerCase().includes(q);
      if (!matchId && !matchProduct && !matchBuyer) return false;
    }
    return true;
  }).sort((a, b) => {
    const valA = Number(a.totalAmount || a.amount || 0);
    const valB = Number(b.totalAmount || b.amount || 0);
    if (sortBy === "highest") return valB - valA;
    if (sortBy === "lowest") return valA - valB;
    return 0;
  });

  if (!mounted || authLoading || shopLoading || ordersLoading) {
    return (
      <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
        <div className="max-w-7xl mx-auto space-y-5">
          <div className="hidden sm:flex justify-between items-center">
            <Skeleton className="h-8 w-44 rounded-xl" />
            <Skeleton className="h-9 w-32 rounded-xl" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 w-full rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-14 w-full rounded-2xl" />
          <Skeleton className="h-[360px] w-full rounded-2xl" />
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16">

        {/* Header Section */}
        <div className="hidden sm:flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
                Daftar Pesanan
              </h1>
              <Badge className="bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/20 font-bold text-[11px] px-2 py-0.5 tabular-nums">
                {orders.length} Pesanan
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Pantau dan kelola seluruh pesanan masuk dari pembeli toko Anda.
            </p>
          </div>
        </div>

        {/* Order Status Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {[
            {
              label: "Pesanan Baru",
              value: pendingCount,
              color: "text-amber-600 dark:text-amber-400",
              bg: "bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20",
              icon: "ph:clock-bold",
            },
            {
              label: "Perlu Diproses",
              value: processingCount,
              color: "text-blue-600 dark:text-blue-400",
              bg: "bg-blue-50 dark:bg-blue-500/10 border-blue-200/70 dark:border-blue-500/20",
              icon: "ph:gear-six-bold",
            },
            {
              label: "Pesanan Selesai",
              value: completedCount,
              color: "text-[#00AA5B]",
              bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20",
              icon: "ph:check-circle-bold",
            },
            {
              label: "Dibatalkan",
              value: cancelledCount,
              color: "text-rose-600 dark:text-rose-400",
              bg: "bg-rose-50 dark:bg-rose-500/10 border-rose-200/70 dark:border-rose-500/20",
              icon: "ph:x-circle-bold",
            },
          ].map((stat, idx) => (
            <Card key={idx} className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardContent className="p-3.5 sm:p-4 flex flex-col justify-between h-full">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-[11px] font-bold text-muted-foreground tracking-wide uppercase truncate">
                    {stat.label}
                  </p>
                  <div className={cn("p-1.5 rounded-xl border shrink-0", stat.bg)}>
                    <Icon icon={stat.icon} className={cn("w-4 h-4", stat.color)} />
                  </div>
                </div>
                <p className="text-2xl sm:text-3xl font-headline font-black text-foreground tracking-tight tabular-nums">
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Unified Orders Card: Filter Bar + Table / Empty State */}
        <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: "all", label: `Semua (${orders.length})` },
                  { id: "pending", label: `Menunggu (${pendingCount})` },
                  { id: "processing", label: `Diproses (${processingCount})` },
                  { id: "completed", label: `Selesai (${completedCount})` },
                  { id: "cancelled", label: `Dibatalkan (${cancelledCount})` },
                ] as const
              ).map((tab) => (
                <Button
                  key={tab.id}
                  variant={activeTab === tab.id ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "h-8 rounded-xl text-xs font-semibold cursor-pointer tabular-nums shrink-0",
                    activeTab === tab.id
                      ? "bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-neutral-50 dark:hover:bg-white/[0.05]"
                  )}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 lg:flex-none lg:w-60">
                <Icon icon="ph:magnifying-glass" className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  placeholder="Cari Invoice, Produk, Pembeli..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 rounded-xl border-border/70 dark:border-white/[0.08] text-xs bg-neutral-50 dark:bg-[#0F0F0F]"
                />
              </div>
              <Select value={sortBy} onValueChange={(val: any) => setSortBy(val)}>
                <SelectTrigger className="h-9 w-36 rounded-xl border-border/70 dark:border-white/[0.08] text-xs font-semibold bg-neutral-50 dark:bg-[#0F0F0F]">
                  <SelectValue placeholder="Urutkan" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                  <SelectItem value="newest" className="text-xs font-semibold">Terbaru</SelectItem>
                  <SelectItem value="highest" className="text-xs font-semibold">Nominal Tertinggi</SelectItem>
                  <SelectItem value="lowest" className="text-xs font-semibold">Nominal Terendah</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="p-10 sm:p-12 text-center">
              <div className="w-14 h-14 bg-neutral-50 dark:bg-white/[0.04] text-muted-foreground rounded-2xl flex items-center justify-center mx-auto border border-border/70 dark:border-white/[0.08] mb-3.5">
                <Icon icon="ph:shopping-bag" className="w-7 h-7 opacity-50" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-foreground">Belum Ada Pesanan Masuk</h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1.5 leading-relaxed">
                {orders.length === 0
                  ? "Ketika pembeli memesan produk toko Anda, daftar pesanan akan muncul di sini secara realtime."
                  : "Tidak ada pesanan yang sesuai dengan filter yang Anda pilih."}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="block md:hidden divide-y divide-border/60 dark:divide-white/[0.06]">
                {filteredOrders.map((order) => {
                  const totalVal = Number(order.totalAmount || order.amount || 0);
                  const prodName = order.productTitle || order.product || "Produk";
                  const buyerName = order.buyerName || order.buyer || "Pembeli";
                  const invNo = order.invoiceNumber || order.id;
                  const isDone = order.status === "COMPLETED" || order.status === "PAID" || order.status === "SETTLED";
                  return (
                    <div key={order.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-11 w-11 rounded-xl bg-neutral-100 dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.08] overflow-hidden shrink-0 flex items-center justify-center">
                            {order.productImage ? (
                              <img src={order.productImage} alt={prodName} className="h-full w-full object-cover" />
                            ) : (
                              <Icon icon="ph:package" className="w-5 h-5 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-foreground line-clamp-1">{prodName}</p>
                            <p className="text-[10px] text-muted-foreground font-mono truncate mt-0.5">{invNo}</p>
                          </div>
                        </div>

                        <Badge className={cn(
                          "text-[9px] font-bold px-2 py-0.5 rounded-lg border shrink-0",
                          isDone
                            ? "bg-emerald-500/10 text-[#00AA5B] border-emerald-500/20"
                            : order.status === "PROCESSING"
                              ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                              : order.status === "PENDING"
                                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                                : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                        )}>
                          {isDone ? "LUNAS" : order.status === "PROCESSING" ? "DIPROSES" : order.status === "PENDING" ? "MENUNGGU" : "BATAL"}
                        </Badge>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border/50 dark:border-white/[0.05]">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">{buyerName}</p>
                          <p className="text-[10px] text-muted-foreground truncate">
                            {order.paymentMethodName || order.paymentMethod || "Pembayaran Online"}
                            {order.date ? ` · ${order.date}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-headline font-bold text-foreground tabular-nums">
                            Rp {totalVal.toLocaleString("id-ID")}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedOrder(order)}
                            className="h-8 px-3 rounded-xl text-[11px] font-semibold border-border/70 dark:border-white/[0.08] bg-transparent cursor-pointer"
                          >
                            Detail
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <Table className="w-full whitespace-nowrap min-w-[720px]">
                  <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                    <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground py-3 px-5">Order ID & Produk</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Pembeli</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Total</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Status</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right px-5">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((order) => {
                      const totalVal = Number(order.totalAmount || order.amount || 0);
                      const prodName = order.productTitle || order.product || "Produk";
                      const buyerName = order.buyerName || order.buyer || "Pembeli";
                      const invNo = order.invoiceNumber || order.id;
                      const isDone = order.status === "COMPLETED" || order.status === "PAID" || order.status === "SETTLED";
                      return (
                        <TableRow key={order.id} className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors">
                          <TableCell className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 rounded-xl bg-neutral-100 dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.08] overflow-hidden shrink-0 flex items-center justify-center">
                                {order.productImage ? (
                                  <img src={order.productImage} alt={prodName} className="h-full w-full object-cover" />
                                ) : (
                                  <Icon icon="ph:package" className="w-5 h-5 text-muted-foreground" />
                                )}
                              </div>
                              <div className="flex flex-col gap-0.5">
                                <span className="text-xs font-bold text-foreground truncate max-w-[260px]">{prodName}</span>
                                <span className="text-[10px] text-muted-foreground font-mono">{invNo}</span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="px-4">
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-foreground">{buyerName}</span>
                              <span className="text-[11px] text-muted-foreground">
                                {order.paymentMethodName || order.paymentMethod || "Pembayaran Online"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="px-4">
                            <span className="text-xs font-bold text-foreground tabular-nums">
                              Rp {totalVal.toLocaleString("id-ID")}
                            </span>
                          </TableCell>
                          <TableCell className="px-4">
                            <Badge className={cn(
                              "text-[10px] font-bold px-2 py-0.5 rounded-lg border",
                              isDone
                                ? "bg-emerald-500/10 text-[#00AA5B] border-emerald-500/20"
                                : order.status === "PROCESSING"
                                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                                  : order.status === "PENDING"
                                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                                    : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                            )}>
                              {isDone ? "LUNAS / SELESAI" :
                                order.status === "PROCESSING" ? "DIPROSES" :
                                  order.status === "PENDING" ? "MENUNGGU" : "DIBATALKAN"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right px-5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedOrder(order)}
                              className="h-8 px-3 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] bg-transparent hover:bg-neutral-50 dark:hover:bg-white/[0.05] cursor-pointer"
                            >
                              Detail
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </Card>

      </div>

      {/* Order Detail Dialog */}
      <Dialog open={Boolean(selectedOrder)} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <DialogContent className="w-[calc(100%-24px)] sm:max-w-md max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
          <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] shrink-0 text-left">
            <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
              Rincian Pesanan
            </DialogTitle>
            {selectedOrder && (
              <DialogDescription className="text-xs text-muted-foreground font-mono">
                {selectedOrder.invoiceNumber || selectedOrder.id}
              </DialogDescription>
            )}
          </DialogHeader>

          {selectedOrder && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06]">
                <div className="h-12 w-12 rounded-xl bg-neutral-100 dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden shrink-0 flex items-center justify-center">
                  {selectedOrder.productImage ? (
                    <img
                      src={selectedOrder.productImage}
                      alt={selectedOrder.productTitle || selectedOrder.product || "Produk"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Icon icon="ph:package" className="w-5 h-5 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground line-clamp-2">
                    {selectedOrder.productTitle || selectedOrder.product || "Produk"}
                  </p>
                  <p className="text-sm font-headline font-black text-[#00AA5B] mt-0.5 tabular-nums">
                    Rp {Number(selectedOrder.totalAmount || selectedOrder.amount || 0).toLocaleString("id-ID")}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06]">
                  <p className="text-[11px] text-muted-foreground mb-1">Pembeli</p>
                  <p className="font-bold text-foreground truncate">
                    {selectedOrder.buyerName || selectedOrder.buyer || "Pembeli"}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06]">
                  <p className="text-[11px] text-muted-foreground mb-1">Metode Pembayaran</p>
                  <p className="font-bold text-foreground truncate">
                    {selectedOrder.paymentMethodName || selectedOrder.paymentMethod || "Pembayaran Online"}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06]">
                  <p className="text-[11px] text-muted-foreground mb-1">Tanggal</p>
                  <p className="font-bold text-foreground">
                    {selectedOrder.date || "-"}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06]">
                  <p className="text-[11px] text-muted-foreground mb-1">Status</p>
                  <p className="font-bold text-foreground">
                    {selectedOrder.status === "COMPLETED" || selectedOrder.status === "PAID" || selectedOrder.status === "SETTLED"
                      ? "Lunas / Selesai"
                      : selectedOrder.status === "PROCESSING"
                        ? "Diproses"
                        : selectedOrder.status === "PENDING"
                          ? "Menunggu"
                          : "Dibatalkan"}
                  </p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 flex flex-row justify-end">
            <Button
              variant="outline"
              onClick={() => setSelectedOrder(null)}
              className="rounded-xl text-xs font-semibold h-9 border-border/70 dark:border-white/[0.08] cursor-pointer"
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
