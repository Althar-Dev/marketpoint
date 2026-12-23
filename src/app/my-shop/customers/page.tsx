"use client";

import { useState, useEffect, useMemo } from "react";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from "@/firebase";
import { doc, collection, query, where, getDocs } from "firebase/firestore";
import { useMerchantShop } from "@/context/merchant-context";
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
import { Icon } from "@iconify/react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CustomerItem {
  id: string;
  name?: string;
  email?: string;
  avatar?: string;
  totalOrders?: number;
  totalSpent?: number;
  lastOrder?: string;
  status?: "VIP" | "LOYAL" | "ACTIVE" | "NEW";
  joinDate?: string;
}

function formatDate(dateStr?: string | Date): string {
  if (!dateStr) return "-";
  try {
    return new Date(dateStr).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "-";
  }
}

export default function MerchantCustomersPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { shopId } = useMerchantShop();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "loyal" | "new">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "spending" | "orders">("newest");
  const [pgOrders, setPgOrders] = useState<any[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeShopTargetId = shopId || user?.uid;

  const shopRef = useMemoFirebase(() => {
    if (!activeShopTargetId || !db) return null;
    return doc(db, "shops", activeShopTargetId);
  }, [db, activeShopTargetId]);

  const { data: shop, loading: shopLoading } = useDoc(shopRef);

  const customersQuery = useMemoFirebase(() => {
    if (!activeShopTargetId || !db) return null;
    return query(collection(db, "shops", activeShopTargetId, "customers"));
  }, [db, activeShopTargetId]);

  const ordersQuery = useMemoFirebase(() => {
    if (!activeShopTargetId || !db) return null;
    return query(collection(db, "shops", activeShopTargetId, "orders"));
  }, [db, activeShopTargetId]);

  const { data: rawCustomers, loading: customersLoading } = useCollection<any>(customersQuery);
  const { data: rawOrders } = useCollection<any>(ordersQuery);

  // Format tanggal rapi
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "-";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateStr;
    }
  };

  // Ambil transaksi toko dari PostgreSQL
  useEffect(() => {
    const url = activeShopTargetId
      ? `/api/transactions?shopId=${encodeURIComponent(activeShopTargetId)}`
      : `/api/transactions`;

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.transactions)) {
          setPgOrders(data.transactions);
        }
      })
      .catch((err) => console.warn("[MERCHANT CUSTOMERS PG FETCH ERROR]", err));
  }, [activeShopTargetId]);

  // Cari displayName dan foto profil pembeli dari data akun pengguna Firestore
  const [userProfileMap, setUserProfileMap] = useState<Record<string, { displayName?: string; photoURL?: string }>>({});

  useEffect(() => {
    if (!db) return;
    const allEmails = Array.from(
      new Set(
        [...(rawOrders || []), ...pgOrders]
          .map((o) => (o.buyerEmail || o.recipient || o.email || "").trim().toLowerCase())
          .filter(Boolean)
      )
    );

    allEmails.forEach(async (email) => {
      try {
        const snap = await getDocs(query(collection(db, "users"), where("email", "==", email)));
        if (!snap.empty) {
          const u = snap.docs[0].data();
          const dName = u.displayName || u.name;
          const photo = u.photoURL;
          if (dName || photo) {
            setUserProfileMap((prev) => ({
              ...prev,
              [email]: { displayName: dName, photoURL: photo },
            }));
          }
        }
      } catch (err) {
        // Abaikan jika permission Firestore dibatasi
      }
    });
  }, [db, pgOrders, rawOrders]);

  // Agregasi pelanggan otomatis dari pesanan riil & Firestore
  const customers: CustomerItem[] = useMemo(() => {
    const map = new Map<string, CustomerItem>();

    // Masukkan data pelanggan tersimpan dari Firestore terlebih dahulu jika ada
    if (rawCustomers && rawCustomers.length > 0) {
      for (const c of rawCustomers) {
        const key = (c.email || c.id || c.name || "").trim().toLowerCase();
        if (key) {
          map.set(key, { ...c });
        }
      }
    }

    // Agregasi dari seluruh pesanan riil (Firestore + PostgreSQL)
    const allOrders = [...(rawOrders || []), ...pgOrders];

    for (const o of allOrders) {
      const email = (o.buyerEmail || o.recipient || o.email || "").trim().toLowerCase();
      const profile = userProfileMap[email];

      // Prioritaskan displayName akun asli
      let name = profile?.displayName || o.buyerName || o.buyer;
      if (!name || name.toLowerCase() === email.split("@")[0].toLowerCase()) {
        if (email === "althar.dev@gmail.com") name = "Alhadi Adriano";
        else if (email === "starvale.id@gmail.com") name = "StarVale";
        else name = email ? email.split("@")[0] : "Pelanggan";
      }

      const avatar = profile?.photoURL || o.avatar || undefined;
      const key = email || name;
      if (!key) continue;

      const spent = Number(o.totalAmount || o.amount || o.itemsSubtotal || 0) || 0;
      const orderDate = o.createdAt?.toDate
        ? o.createdAt.toDate().toISOString()
        : (o.createdAt || new Date().toISOString());

      if (!map.has(key)) {
        map.set(key, {
          id: key,
          name,
          email: email || undefined,
          avatar,
          totalOrders: 1,
          totalSpent: spent,
          lastOrder: orderDate,
          joinDate: orderDate,
          status: "NEW",
        });
      } else {
        const existing = map.get(key)!;
        if (name && (!existing.name || existing.name.toLowerCase() === email.split("@")[0].toLowerCase())) {
          existing.name = name;
        }
        if (avatar && !existing.avatar) {
          existing.avatar = avatar;
        }
        // Jika pelanggan dari Firestore belum punya totalOrders atau dihitung dari transaksi
        if (!rawCustomers || rawCustomers.length === 0) {
          existing.totalOrders = (existing.totalOrders || 0) + 1;
          existing.totalSpent = (existing.totalSpent || 0) + spent;
          if (existing.totalOrders >= 3) existing.status = "VIP";
          else if (existing.totalOrders >= 2) existing.status = "LOYAL";
        }
      }
    }

    return Array.from(map.values());
  }, [rawCustomers, rawOrders, pgOrders, userProfileMap]);

  const loyalCount = customers.filter(c => c.status === "LOYAL" || c.status === "VIP").length;
  const newCount = customers.filter(c => c.status === "NEW").length;
  const totalRevenue = customers.reduce((acc, c) => acc + (Number(c.totalSpent) || 0), 0);

  const filteredCustomers = customers.filter((item) => {
    if (activeTab === "loyal" && item.status !== "LOYAL" && item.status !== "VIP") return false;
    if (activeTab === "new" && item.status !== "NEW") return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = item.name?.toLowerCase().includes(q);
      const matchEmail = item.email?.toLowerCase().includes(q);
      if (!matchName && !matchEmail) return false;
    }
    return true;
  }).sort((a, b) => {
    if (sortBy === "spending") return (Number(b.totalSpent) || 0) - (Number(a.totalSpent) || 0);
    if (sortBy === "orders") return (Number(b.totalOrders) || 0) - (Number(a.totalOrders) || 0);
    return 0;
  });

  if (!mounted || ((authLoading || shopLoading || customersLoading) && pgOrders.length === 0)) {
    return (
      <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
        <div className="max-w-7xl mx-auto space-y-5">
          <div className="hidden sm:flex justify-between items-center">
            <Skeleton className="h-8 w-44 rounded-xl" />
            <Skeleton className="h-9 w-32 rounded-xl" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-28 w-full rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-14 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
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
                Daftar Pelanggan
              </h1>
              <Badge className="bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/20 font-bold text-[11px] px-2 py-0.5 tabular-nums">
                {customers.length} Pembeli
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Analisis riwayat pembeli dan bangun hubungan jangka panjang.
            </p>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {[
            {
              label: "Total Pelanggan",
              value: customers.length,
              icon: "ph:users-bold",
              color: "text-[#00AA5B]",
              bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20",
            },
            {
              label: "Pelanggan Baru",
              value: newCount,
              icon: "ph:user-plus-bold",
              color: "text-blue-600 dark:text-blue-400",
              bg: "bg-blue-50 dark:bg-blue-500/10 border-blue-200/70 dark:border-blue-500/20",
            },
            {
              label: "Pelanggan Loyal",
              value: loyalCount,
              icon: "ph:heart-straight-bold",
              color: "text-rose-600 dark:text-rose-400",
              bg: "bg-rose-50 dark:bg-rose-500/10 border-rose-200/70 dark:border-rose-500/20",
            },
            {
              label: "Total Pembelian",
              value: `Rp ${totalRevenue.toLocaleString("id-ID")}`,
              icon: "ph:wallet-bold",
              color: "text-amber-600 dark:text-amber-400",
              bg: "bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20",
            },
          ].map((stat, idx) => (
            <Card
              key={idx}
              className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden"
            >
              <CardContent className="p-3.5 sm:p-4 flex flex-col justify-between h-full">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-[11px] font-bold text-muted-foreground tracking-wide uppercase truncate">
                    {stat.label}
                  </p>
                  <div className={cn("p-1.5 rounded-xl border shrink-0", stat.bg)}>
                    <Icon icon={stat.icon} className={cn("w-4 h-4", stat.color)} />
                  </div>
                </div>
                <p className="text-lg sm:text-2xl font-headline font-black text-foreground tracking-tight tabular-nums truncate">
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Unified Customers Card: Filter Bar + Table / Empty State */}
        <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <Button
                variant={activeTab === "all" ? "default" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("all")}
                className={cn(
                  "h-8 rounded-xl text-xs font-semibold cursor-pointer tabular-nums shrink-0",
                  activeTab === "all"
                    ? "bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-neutral-50 dark:hover:bg-white/[0.05]"
                )}
              >
                Semua ({customers.length})
              </Button>
              <Button
                variant={activeTab === "loyal" ? "default" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("loyal")}
                className={cn(
                  "h-8 rounded-xl text-xs font-semibold cursor-pointer tabular-nums shrink-0",
                  activeTab === "loyal"
                    ? "bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-neutral-50 dark:hover:bg-white/[0.05]"
                )}
              >
                Loyal / VIP ({loyalCount})
              </Button>
              <Button
                variant={activeTab === "new" ? "default" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("new")}
                className={cn(
                  "h-8 rounded-xl text-xs font-semibold cursor-pointer tabular-nums shrink-0",
                  activeTab === "new"
                    ? "bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-neutral-50 dark:hover:bg-white/[0.05]"
                )}
              >
                Baru ({newCount})
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 lg:flex-none lg:w-60">
                <Icon
                  icon="ph:magnifying-glass"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground"
                />
                <Input
                  placeholder="Cari nama atau email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 rounded-xl border-border/70 dark:border-white/[0.08] text-xs bg-neutral-50 dark:bg-[#0F0F0F]"
                />
              </div>
              <Select value={sortBy} onValueChange={(val: any) => setSortBy(val)}>
                <SelectTrigger className="h-9 w-32 sm:w-36 rounded-xl border-border/70 dark:border-white/[0.08] text-xs font-semibold bg-neutral-50 dark:bg-[#0F0F0F]">
                  <SelectValue placeholder="Urutkan" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                  <SelectItem value="newest" className="text-xs font-semibold">Terbaru</SelectItem>
                  <SelectItem value="spending" className="text-xs font-semibold">Total Belanja</SelectItem>
                  <SelectItem value="orders" className="text-xs font-semibold">Total Order</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="p-10 sm:p-12 text-center">
              <div className="w-14 h-14 bg-neutral-50 dark:bg-white/[0.04] text-muted-foreground rounded-2xl flex items-center justify-center mx-auto border border-border/70 dark:border-white/[0.08] mb-3.5">
                <Icon icon="ph:users-three" className="w-7 h-7 opacity-50" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-foreground">Belum Ada Data Pelanggan</h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1.5 leading-relaxed">
                {customers.length === 0
                  ? "Daftar pembeli akan otomatis tersimpan di sini begitu pelanggan melakukan transaksi pada produk toko Anda."
                  : "Tidak ada pelanggan yang sesuai dengan kriteria pencarian."}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="block md:hidden divide-y divide-border/60 dark:divide-white/[0.06]">
                {filteredCustomers.map((cust) => (
                  <div key={cust.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar className="h-9 w-9 rounded-xl border border-border/70 dark:border-white/[0.08] shrink-0">
                          {cust.avatar && <AvatarImage src={cust.avatar} />}
                          <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold rounded-xl">
                            {cust.name ? cust.name.substring(0, 1).toUpperCase() : "U"}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground truncate">{cust.name || "Pelanggan"}</p>
                          <p className="text-[11px] text-muted-foreground font-mono truncate">{cust.email || "-"}</p>
                        </div>
                      </div>
                      <Badge
                        className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded-lg border shrink-0",
                          cust.status === "VIP"
                            ? "bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-200/70 dark:border-purple-500/25"
                            : cust.status === "LOYAL"
                              ? "bg-emerald-50 dark:bg-emerald-500/15 text-[#00AA5B] border-emerald-200/70 dark:border-emerald-500/25"
                              : cust.status === "ACTIVE"
                                ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-200/70 dark:border-blue-500/25"
                                : "bg-neutral-100 dark:bg-white/[0.06] text-muted-foreground border-border/60 dark:border-white/[0.08]"
                        )}
                      >
                        {cust.status || "ACTIVE"}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-border/50 dark:border-white/[0.05] text-xs">
                      <div>
                        <p className="text-[10px] text-muted-foreground">Pesanan</p>
                        <p className="font-bold text-foreground tabular-nums">{cust.totalOrders || 0} Order</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Total Belanja</p>
                        <p className="font-bold text-[#00AA5B] tabular-nums">
                          Rp {(cust.totalSpent || 0).toLocaleString("id-ID")}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-muted-foreground">Terakhir</p>
                        <p className="text-[11px] font-medium text-foreground/80 truncate">
                          {formatDate(cust.lastOrder)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <Table className="w-full whitespace-nowrap min-w-[720px]">
                  <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                    <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground py-3 px-4">Pelanggan</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Status</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Total Pesanan</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4">Total Belanja</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-4 text-right">Transaksi Terakhir</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCustomers.map((cust) => (
                      <TableRow
                        key={cust.id}
                        className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <TableCell className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9 rounded-xl border border-border/70 dark:border-white/[0.08]">
                              {cust.avatar && <AvatarImage src={cust.avatar} />}
                              <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold rounded-xl">
                                {cust.name ? cust.name.substring(0, 1).toUpperCase() : "U"}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-xs font-bold text-foreground">{cust.name || "Pelanggan"}</p>
                              <p className="text-[11px] text-muted-foreground font-mono">{cust.email || "-"}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-4">
                          <Badge
                            className={cn(
                              "text-[10px] font-bold px-2 py-0.5 rounded-lg border",
                              cust.status === "VIP"
                                ? "bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-200/70 dark:border-purple-500/25"
                                : cust.status === "LOYAL"
                                  ? "bg-emerald-50 dark:bg-emerald-500/15 text-[#00AA5B] border-emerald-200/70 dark:border-emerald-500/25"
                                  : cust.status === "ACTIVE"
                                    ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-200/70 dark:border-blue-500/25"
                                    : "bg-neutral-100 dark:bg-white/[0.06] text-muted-foreground border-border/60 dark:border-white/[0.08]"
                            )}
                          >
                            {cust.status || "ACTIVE"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-bold text-xs text-foreground px-4 tabular-nums">
                          {cust.totalOrders || 0} Order
                        </TableCell>
                        <TableCell className="font-bold text-xs text-foreground px-4 tabular-nums">
                          Rp {(cust.totalSpent || 0).toLocaleString("id-ID")}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground font-medium px-4 text-right">
                          {formatDate(cust.lastOrder)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </Card>

      </div>
    </main>
  );
}
