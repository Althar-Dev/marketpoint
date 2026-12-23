"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useUser } from "@/firebase";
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
import {
  Search,
  Database,
  ShieldAlert,
  Zap,
  Package,
  AlertTriangle,
  Eye,
  RefreshCw,
  Ban,
  CheckCircle2,
  Loader2,
  ShoppingBag,
  Layers,
  Trash2
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import Link from "next/link";

interface AdminProduct {
  id: string;
  title: string;
  slug: string;
  shopId: string;
  shopName: string;
  shopSlug: string;
  categoryId: number;
  categoryName: string;
  price: number;
  discountPrice: number | null;
  stockType: string;
  stockCount: number;
  status: string;
  salesCount: number;
  viewsCount: number;
  ratingAvg: number;
  ratingCount: number;
  imageUrl: string;
  createdAt: string | null;
  updatedAt: string | null;
}

interface AdminProductsStats {
  total: number;
  active: number;
  outOfStock: number;
  nonActive: number;
  topCategory: { name: string; count: number; sales: number };
}

const ITEMS_PER_PAGE = 15;

export default function AdminProductsPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<AdminProduct | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [stats, setStats] = useState<AdminProductsStats>({
    total: 0,
    active: 0,
    outOfStock: 0,
    nonActive: 0,
    topCategory: { name: "-", count: 0, sales: 0 },
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "ready" | "empty" | "nonactive">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchProducts = useCallback(async (isSilent = false) => {
    if (!user) return;
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/products", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setProducts(Array.isArray(data.products) ? data.products : []);
        if (data.stats) setStats(data.stats);
      } else {
        throw new Error(data.error || "Gagal memuat katalog produk.");
      }
    } catch (err: any) {
      if (!isSilent) {
        toast({
          variant: "destructive",
          title: "Gagal memuat produk",
          description: err.message || "Terjadi kesalahan saat mengambil data dari server.",
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, toast]);

  useEffect(() => {
    if (user) {
      fetchProducts(false);
      const timer = setInterval(() => fetchProducts(true), 20000);
      return () => clearInterval(timer);
    }
  }, [user, fetchProducts]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.categoryName) set.add(p.categoryName);
    }
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.shopName.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (categoryFilter !== "all" && p.categoryName !== categoryFilter) {
        return false;
      }

      if (stockFilter === "ready") {
        return p.status === "ACTIVE" && p.stockCount > 0;
      }
      if (stockFilter === "empty") {
        return p.status === "OUT_OF_STOCK" || p.stockCount <= 0;
      }
      if (stockFilter === "nonactive") {
        return p.status !== "ACTIVE";
      }

      return true;
    });
  }, [products, searchTerm, categoryFilter, stockFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, categoryFilter, stockFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  const handleToggleStatus = async (product: AdminProduct) => {
    if (!user) return;
    const nextStatus = product.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    setUpdatingId(product.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: product.id, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memperbarui status.");
      }
      toast({
        title: "Status Produk Diperbarui",
        description: `${product.title} sekarang berstatus ${nextStatus}.`,
      });
      await fetchProducts(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal memperbarui status",
        description: err.message,
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteProduct = async () => {
    if (!user || !deleteCandidate) return;
    setIsDeleting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/admin/products?id=${encodeURIComponent(deleteCandidate.id)}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menghapus produk.");
      }
      toast({
        title: "Produk Berhasil Dihapus",
        description: data.message || `Produk "${deleteCandidate.title}" berhasil dihapus.`,
      });
      setDeleteCandidate(null);
      await fetchProducts(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal menghapus produk",
        description: err.message,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  if (!mounted) return null;

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16">
        {/* Header Section */}
        <div className="flex items-center justify-between gap-3">
          <div className="hidden sm:block space-y-1">
            <h2 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
              Katalog Produk Global
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Data realtime seluruh aset digital di PostgreSQL VPS & pemilik toko.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => fetchProducts(true)}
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
            { label: "Total Produk", value: stats.total.toLocaleString("id-ID"), icon: Database, bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20", color: "text-[#00AA5B]" },
            { label: "Produk Aktif", value: stats.active.toLocaleString("id-ID"), icon: Zap, bg: "bg-blue-50 dark:bg-blue-500/10 border-blue-200/70 dark:border-blue-500/20", color: "text-blue-600 dark:text-blue-400" },
            { label: "Stok Habis", value: stats.outOfStock.toLocaleString("id-ID"), icon: AlertTriangle, bg: "bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20", color: "text-amber-600 dark:text-amber-400" },
            { label: "Non-Aktif / Suspen", value: stats.nonActive.toLocaleString("id-ID"), icon: ShieldAlert, bg: "bg-rose-50 dark:bg-rose-500/10 border-rose-200/70 dark:border-rose-500/20", color: "text-rose-600 dark:text-rose-400" },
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
                  <Skeleton className="h-7 w-16 rounded-md" />
                ) : (
                  <p className="text-xl sm:text-2xl font-headline font-black text-foreground tracking-tight tabular-nums">
                    {stat.value}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Unified Products Card: Filter Toolbar + Table + Pagination */}
        <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-border/60 dark:border-white/[0.06]">
            <div className="relative flex-1 md:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Cari nama produk, SKU, toko, atau kategori..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 pl-9 rounded-xl bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08] text-xs"
              />
            </div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="h-9 w-36 sm:w-40 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs font-semibold">
                  <Layers className="w-3.5 h-3.5 mr-1.5 opacity-60 shrink-0" />
                  <SelectValue placeholder="Kategori" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                  <SelectItem value="all" className="text-xs">Semua Kategori</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat} className="text-xs">
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={stockFilter} onValueChange={(v: any) => setStockFilter(v)}>
                <SelectTrigger className="h-9 w-36 rounded-xl border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#0F0F0F] text-xs font-semibold">
                  <Package className="w-3.5 h-3.5 mr-1.5 opacity-60 shrink-0" />
                  <SelectValue placeholder="Ketersediaan" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414]">
                  <SelectItem value="all" className="text-xs">Semua Status</SelectItem>
                  <SelectItem value="ready" className="text-xs">Aktif & Tersedia</SelectItem>
                  <SelectItem value="empty" className="text-xs">Stok Habis</SelectItem>
                  <SelectItem value="nonactive" className="text-xs">Non-Aktif / Suspen</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table className="w-full whitespace-nowrap min-w-[740px]">
              <TableHeader className="bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                <TableRow className="border-b border-border/60 dark:border-white/[0.06] hover:bg-transparent">
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-5 py-3">
                    Info Produk & Pemilik
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Harga
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Status
                  </TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider px-4">
                    Stok & Terjual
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
                      <TableCell className="px-5 py-3.5"><Skeleton className="h-9 w-48 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-4 w-20 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-5 w-16 rounded-lg" /></TableCell>
                      <TableCell className="px-4"><Skeleton className="h-4 w-20 rounded-lg" /></TableCell>
                      <TableCell className="px-5"><Skeleton className="h-8 w-20 rounded-lg ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : paginatedProducts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
                      Tidak ada produk yang sesuai dengan filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedProducts.map((p) => (
                    <TableRow key={p.id} className="border-b border-border/50 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.03] transition-colors">
                      <TableCell className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-xl bg-neutral-100 dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.08] flex items-center justify-center shrink-0 overflow-hidden">
                            {p.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.imageUrl} alt={p.title} className="h-full w-full object-cover" />
                            ) : (
                              <Package className="w-4 h-4 text-muted-foreground opacity-50" />
                            )}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-bold text-foreground truncate max-w-[240px]">
                              {p.title}
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <Link
                                href={`/${p.shopSlug}`}
                                target="_blank"
                                className="text-[11px] text-[#00AA5B] font-semibold hover:underline truncate max-w-[140px]"
                              >
                                {p.shopName}
                              </Link>
                              <span className="text-[10px] text-muted-foreground/40">·</span>
                              <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                                {p.categoryName}
                              </span>
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-foreground tabular-nums">
                            Rp {(p.discountPrice ?? p.price).toLocaleString("id-ID")}
                          </span>
                          {p.discountPrice && p.discountPrice < p.price && (
                            <span className="text-[10px] text-muted-foreground line-through tabular-nums">
                              Rp {p.price.toLocaleString("id-ID")}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-4">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-bold px-2 py-0.5 rounded-lg border",
                            p.status === "ACTIVE" && p.stockCount > 0
                              ? "bg-emerald-500/10 text-[#00AA5B] border-emerald-500/20"
                              : p.status === "OUT_OF_STOCK" || p.stockCount <= 0
                                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                                : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                          )}
                        >
                          {p.status === "ACTIVE" && p.stockCount > 0
                            ? "AKTIF"
                            : p.status === "OUT_OF_STOCK" || p.stockCount <= 0
                              ? "STOK HABIS"
                              : p.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4">
                        <div className="flex flex-col tabular-nums">
                          <span className={cn("text-xs font-bold", p.stockCount <= 0 ? "text-rose-500" : "text-foreground")}>
                            Stok: {p.stockCount}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            Terjual: {p.salesCount}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right px-5">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            asChild
                            variant="ghost"
                            size="icon"
                            title="Lihat Halaman Produk"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-[#00AA5B] hover:bg-[#00AA5B]/10"
                          >
                            <Link href={`/products/${p.slug || p.id}`} target="_blank">
                              <Eye className="w-3.5 h-3.5" />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={updatingId === p.id}
                            onClick={() => handleToggleStatus(p)}
                            title={p.status === "ACTIVE" ? "Tangguhkan Produk" : "Aktifkan Kembali"}
                            className={cn(
                              "h-8 w-8 rounded-lg cursor-pointer",
                              p.status === "ACTIVE"
                                ? "text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                                : "text-[#00AA5B] hover:bg-[#00AA5B]/10"
                            )}
                          >
                            {updatingId === p.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : p.status === "ACTIVE" ? (
                              <Ban className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={updatingId === p.id || isDeleting}
                            onClick={() => setDeleteCandidate(p)}
                            title="Hapus Produk Permanen"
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

          <div className="px-4 sm:px-5 py-3.5 border-t border-border/60 dark:border-white/[0.06] flex items-center justify-between bg-[#FAFAFA] dark:bg-[#0F0F0F]">
            <p className="text-[11px] text-muted-foreground font-semibold tabular-nums">
              Menampilkan {paginatedProducts.length} dari {filteredProducts.length} Produk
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
              <ShieldAlert className="w-4 h-4 text-[#00AA5B]" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-foreground">Status Ketersediaan Katalog</h3>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                Terdapat <b className="text-foreground">{stats.outOfStock} produk</b> dengan stok habis dan <b className="text-foreground">{stats.nonActive} produk</b> non-aktif/ditangguhkan dari total {stats.total} produk terdaftar.
              </p>
            </div>
          </Card>
          <Card className="border border-dashed border-border/80 dark:border-white/[0.12] bg-white dark:bg-[#141414] rounded-2xl p-4 flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-[#00AA5B]" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-foreground">Kategori Terpopuler</h3>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                Kategori <b className="text-foreground">{stats.topCategory.name}</b> memimpin dengan {stats.topCategory.count} produk dan total <b className="text-foreground">{stats.topCategory.sales} transaksi</b> selesai.
              </p>
            </div>
          </Card>
        </div>

        {/* Delete Product Confirmation Dialog */}
        <Dialog open={Boolean(deleteCandidate)} onOpenChange={(open) => !isDeleting && !open && setDeleteCandidate(null)}>
          <DialogContent className="w-[calc(100%-24px)] max-w-md p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
            <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] space-y-2.5 text-left">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
                  Hapus Produk Permanen?
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  Produk <strong className="text-foreground">{deleteCandidate?.title}</strong> milik toko{" "}
                  <strong className="text-foreground">{deleteCandidate?.shopName}</strong> beserta seluruh gambar, file digital, ulasan, dan kunci lisensi di Cloudflare R2 &amp; PostgreSQL akan dihapus permanen.
                </DialogDescription>
              </div>
            </DialogHeader>
            <DialogFooter className="p-3.5 sm:p-4 flex flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => setDeleteCandidate(null)}
                className="h-9 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] cursor-pointer"
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isDeleting}
                onClick={handleDeleteProduct}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-1.5 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Menghapus...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Permanen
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
