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
    <main className="p-3 md:p-6 lg:p-8 space-y-5 md:space-y-6 bg-[#F9FAFB] min-h-screen">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="hidden md:block">
          <h2 className="text-base md:text-lg font-medium tracking-tight text-[#212121]">
            Katalog Produk Global
          </h2>
          <p className="text-[10px] md:text-[11px] text-muted-foreground font-medium">
            Data realtime seluruh aset digital di PostgreSQL VPS & pemilik toko.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => fetchProducts(true)}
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
          { label: "Total Produk", value: stats.total.toLocaleString("id-ID"), icon: Database, bg: "bg-green-50", color: "text-[#00AA5B]" },
          { label: "Produk Aktif", value: stats.active.toLocaleString("id-ID"), icon: Zap, bg: "bg-green-50", color: "text-[#00AA5B]" },
          { label: "Stok Habis", value: stats.outOfStock.toLocaleString("id-ID"), icon: AlertTriangle, bg: "bg-amber-50", color: "text-amber-600" },
          { label: "Non-Aktif / Suspen", value: stats.nonActive.toLocaleString("id-ID"), icon: ShieldAlert, bg: "bg-rose-50", color: "text-rose-600" },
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
                  <Skeleton className="h-6 w-16 mt-1 rounded" />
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
            placeholder="Cari nama produk, SKU, toko, atau kategori..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 pl-9 rounded-lg bg-slate-50/50 border-border/50 text-[10px] md:text-[11px] focus:ring-[#00AA5B]/10"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0">
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-8 w-32 md:w-36 rounded-lg border-border/50 bg-white text-[10px] font-medium">
              <Layers className="w-3 h-3 mr-1.5 opacity-50 shrink-0" />
              <SelectValue placeholder="Kategori" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border">
              <SelectItem value="all" className="text-[10px]">Semua Kategori</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat} value={cat} className="text-[10px]">
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={stockFilter} onValueChange={(v: any) => setStockFilter(v)}>
            <SelectTrigger className="h-8 w-28 md:w-32 rounded-lg border-border/50 bg-white text-[10px] font-medium">
              <Package className="w-3 h-3 mr-1.5 opacity-50 shrink-0" />
              <SelectValue placeholder="Ketersediaan" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border">
              <SelectItem value="all" className="text-[10px]">Semua Status</SelectItem>
              <SelectItem value="ready" className="text-[10px]">Aktif & Tersedia</SelectItem>
              <SelectItem value="empty" className="text-[10px]">Stok Habis</SelectItem>
              <SelectItem value="nonactive" className="text-[10px]">Non-Aktif / Suspen</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Products Table */}
      <Card className="border-border/50 shadow-sm rounded-xl md:rounded-2xl bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50/50 border-b border-border/50">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[9px] font-medium text-muted-foreground uppercase tracking-widest px-6 h-10">
                  Info Produk & Pemilik
                </TableHead>
                <TableHead className="text-[9px] font-medium text-muted-foreground uppercase tracking-widest h-10">
                  Harga
                </TableHead>
                <TableHead className="text-[9px] font-medium text-muted-foreground uppercase tracking-widest h-10">
                  Status
                </TableHead>
                <TableHead className="text-[9px] font-medium text-muted-foreground uppercase tracking-widest h-10">
                  Stok & Terjual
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
                    <TableCell className="px-6 py-4"><Skeleton className="h-8 w-48 rounded-lg" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-20 rounded-lg" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-16 rounded-lg" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-20 rounded-lg" /></TableCell>
                    <TableCell className="px-6"><Skeleton className="h-7 w-14 rounded-lg ml-auto" /></TableCell>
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
                  <TableRow key={p.id} className="border-b border-border/30 hover:bg-slate-50/30 transition-colors group">
                    <TableCell className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-slate-100 border border-border/40 flex items-center justify-center shrink-0 overflow-hidden">
                          {p.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.imageUrl} alt={p.title} className="h-full w-full object-cover" />
                          ) : (
                            <Package className="w-4 h-4 text-muted-foreground opacity-40" />
                          )}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] font-medium text-[#2E3137] truncate max-w-[240px]">
                            {p.title}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Link
                              href={`/${p.shopSlug}`}
                              target="_blank"
                              className="text-[9px] text-[#00AA5B] font-medium hover:underline truncate max-w-[140px]"
                            >
                              {p.shopName}
                            </Link>
                            <span className="text-[8px] text-muted-foreground/30">|</span>
                            <span className="text-[9px] text-muted-foreground font-medium uppercase tracking-tighter">
                              {p.categoryName}
                            </span>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-[10px] font-medium text-[#2E3137]">
                          Rp {(p.discountPrice ?? p.price).toLocaleString("id-ID")}
                        </span>
                        {p.discountPrice && p.discountPrice < p.price && (
                          <span className="text-[9px] text-muted-foreground line-through">
                            Rp {p.price.toLocaleString("id-ID")}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[8px] font-medium px-2 py-0 rounded-md border-none",
                          p.status === "ACTIVE" && p.stockCount > 0
                            ? "bg-green-50 text-green-700"
                            : p.status === "OUT_OF_STOCK" || p.stockCount <= 0
                            ? "bg-orange-50 text-orange-700"
                            : "bg-red-50 text-red-700"
                        )}
                      >
                        {p.status === "ACTIVE" && p.stockCount > 0
                          ? "AKTIF"
                          : p.status === "OUT_OF_STOCK" || p.stockCount <= 0
                          ? "STOK HABIS"
                          : p.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span
                          className={cn(
                            "text-[10px] font-medium",
                            p.stockCount <= 0 ? "text-red-500" : "text-[#2E3137]"
                          )}
                        >
                          Stok: {p.stockCount}
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          Terjual: {p.salesCount}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right px-6">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          asChild
                          variant="ghost"
                          size="icon"
                          title="Lihat Halaman Produk"
                          className="h-7 w-7 rounded-lg text-muted-foreground hover:text-[#00AA5B] hover:bg-green-50"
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
                            "h-7 w-7 rounded-lg cursor-pointer",
                            p.status === "ACTIVE"
                              ? "text-muted-foreground hover:text-rose-600 hover:bg-rose-50"
                              : "text-emerald-600 hover:bg-emerald-50"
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

        <div className="p-4 border-t border-border/30 flex items-center justify-between bg-slate-50/20">
          <p className="text-[9px] text-muted-foreground font-medium uppercase tracking-widest px-2">
            Menampilkan {paginatedProducts.length} dari {filteredProducts.length} Produk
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
            <ShieldAlert className="w-4 h-4 text-[#00AA5B] opacity-70" />
          </div>
          <div>
            <h3 className="text-[11px] font-medium text-[#2E3137]">Status Ketersediaan Katalog</h3>
            <p className="text-[9px] text-muted-foreground mt-0.5 leading-relaxed font-medium">
              Terdapat <b>{stats.outOfStock} produk</b> dengan stok habis dan <b>{stats.nonActive} produk</b> non-aktif/ditangguhkan dari total {stats.total} produk terdaftar.
            </p>
          </div>
        </Card>
        <Card className="border-border/50 border-dashed bg-slate-50/30 rounded-xl md:rounded-2xl p-4 flex items-start gap-3">
          <div className="h-8 w-8 rounded-lg bg-green-50 flex items-center justify-center border border-green-100/50 shrink-0">
            <ShoppingBag className="w-4 h-4 text-[#00AA5B] opacity-70" />
          </div>
          <div>
            <h3 className="text-[11px] font-medium text-[#2E3137]">Kategori Terpopuler</h3>
            <p className="text-[9px] text-muted-foreground mt-0.5 leading-relaxed font-medium">
              Kategori <b>{stats.topCategory.name}</b> memimpin dengan {stats.topCategory.count} produk dan total <b>{stats.topCategory.sales} transaksi</b> selesai.
            </p>
          </div>
        </Card>
      </div>

      {/* Delete Product Confirmation Dialog */}
      <Dialog open={Boolean(deleteCandidate)} onOpenChange={(open) => !isDeleting && !open && setDeleteCandidate(null)}>
        <DialogContent className="max-w-md p-6 rounded-2xl">
          <DialogHeader className="space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900">
                Hapus Produk Permanen?
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-1 leading-relaxed">
                Produk <strong className="text-slate-800">{deleteCandidate?.title}</strong> milik toko{" "}
                <strong className="text-slate-800">{deleteCandidate?.shopName}</strong> beserta seluruh gambar, file digital, ulasan, dan kunci lisensi di Cloudflare R2 &amp; PostgreSQL akan dihapus permanen.
              </DialogDescription>
            </div>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse sm:flex-row gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeleteCandidate(null)}
              className="h-9 rounded-xl text-xs font-bold"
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
    </main>
  );
}
