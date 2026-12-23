"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { MarketFooter } from "@/components/market-footer";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useFirestore } from "@/firebase";
import { collection, getDocs } from "firebase/firestore";
import {
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Search,
  BadgeCheck,
  Award,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { ProductGrid } from "@/components/product-grid";

type SortKey = "default" | "sales" | "rating" | "price_asc" | "price_desc";

export default function OfficialPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const db = useFirestore();
  const [products, setProducts] = useState<any[]>([]);
  const [officialShops, setOfficialShops] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [selectedShop, setSelectedShop] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("default");
  const [nowTime, setNowTime] = useState<number>(() => Date.now());

  // Refresh flash-sale eligibility every 30s instead of every 1s
  useEffect(() => {
    setMounted(true);
    const interval = setInterval(() => setNowTime(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [searchOpen]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/products");
        const data = await res.json();
        let rawProducts = data.products || [];

        const sMap: Record<string, any> = {};
        if (db) {
          try {
            const shopsSnap = await getDocs(collection(db, "shops"));
            shopsSnap.forEach((docSnap) => {
              sMap[docSnap.id] = { id: docSnap.id, ...docSnap.data() };
            });
          } catch (e) {
            console.warn("Gagal mengambil profil toko:", e);
          }
        }

        rawProducts = rawProducts.map((p: any) => {
          const shop = sMap[p.shopId];
          const isVerified = Boolean(
            shop?.verified ||
            shop?.isVerified ||
            shop?.is_verified ||
            shop?.subscription?.planId === "pro" ||
            shop?.subscription?.planId === "prime" ||
            shop?.subscription?.planId === "admin" ||
            p.shopIsVerified
          );
          const isOfficial = Boolean(
            shop?.official ||
            shop?.isOfficial ||
            shop?.is_official ||
            shop?.subscription?.planId === "prime" ||
            shop?.subscription?.planId === "admin" ||
            shop?.slug === "marketpoint" ||
            p.shopSlug === "marketpoint" ||
            p.shopIsOfficial
          );
          return {
            ...p,
            shopName: shop?.name || shop?.shopName || p.shopName || "Toko Seller",
            shopSlug: shop?.slug || p.shopSlug || p.shopId,
            shopLogoUrl:
              shop?.logoUrl ||
              shop?.logo ||
              shop?.avatar ||
              shop?.photoUrl ||
              p.shopLogoUrl ||
              "",
            shopIsVerified: isVerified,
            shopIsOfficial: isOfficial,
            shopFlashSales: Array.isArray(shop?.flashSales) ? shop.flashSales : [],
            shopVouchers: Array.isArray(shop?.vouchers) ? shop.vouchers : [],
            shopCity: shop?.city || shop?.province || p.shopCity || "",
          };
        });

        const officialProducts = rawProducts.filter(
          (p: any) => p.shopIsOfficial || p.shopIsVerified
        );

        setProducts(officialProducts);

        const shopsById: Record<string, any> = {};
        officialProducts.forEach((p: any) => {
          if (!shopsById[p.shopId]) {
            shopsById[p.shopId] = {
              id: p.shopId,
              name: p.shopName,
              slug: p.shopSlug,
              logoUrl: p.shopLogoUrl,
              isVerified: p.shopIsVerified,
              isOfficial: p.shopIsOfficial,
              city: p.shopCity,
              productCount: 0,
            };
          }
          shopsById[p.shopId].productCount++;
        });
        setOfficialShops(Object.values(shopsById));
      } catch (err) {
        console.error("Gagal mengambil produk official:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [db]);

  const activeShopObj = useMemo(
    () => officialShops.find((s) => s.id === selectedShop) || null,
    [officialShops, selectedShop]
  );

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (selectedShop !== "all") {
      list = list.filter((p) => p.shopId === selectedShop);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          String(p.title || "").toLowerCase().includes(q) ||
          String(p.shopName || "").toLowerCase().includes(q) ||
          String(p.categoryName || "").toLowerCase().includes(q)
      );
    }
    switch (sortKey) {
      case "rating":
        list.sort((a, b) => Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0));
        break;
      case "sales":
        list.sort((a, b) => Number(b.salesCount || 0) - Number(a.salesCount || 0));
        break;
      case "price_asc":
        list.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
        break;
      case "price_desc":
        list.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
        break;
    }
    return list;
  }, [products, selectedShop, searchQuery, sortKey]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim() && filteredProducts.length === 0) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-white flex flex-col font-body text-slate-900">
      {/* Custom Header Khusus MarketPoint Official */}
      <header className="sticky top-0 z-40 h-14 sm:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-screen-xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-3">
          {searchOpen ? (
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-2 w-full"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  ref={searchInputRef}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari produk atau toko official..."
                  className="pl-9 pr-8 h-9 sm:h-10 rounded-xl text-xs sm:text-sm bg-slate-50 border-slate-200 focus-visible:ring-[#00AA5B]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery("");
                }}
                className="h-9 px-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 shrink-0"
              >
                Batal
              </Button>
            </form>
          ) : (
            <>
              {/* Kiri: Tombol Back + MarketPoint Official */}
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => {
                    if (typeof window !== "undefined" && window.history.length > 1) {
                      router.back();
                    } else {
                      router.push("/");
                    }
                  }}
                  aria-label="Kembali"
                  className="h-9 w-9 -ml-2 rounded-xl text-slate-700 hover:text-[#00AA5B] hover:bg-[#00AA5B]/10 shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </Button>
                <Link href="/official" className="flex items-center gap-1.5 min-w-0">
                  <span className="text-base sm:text-lg font-semibold tracking-tight text-[#00AA5B]">
                    Official
                  </span>
                  <span className="text-base sm:text-lg font-semibold tracking-tight text-slate-800">
                    Store
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/assets/badge/officials.png"
                    alt="Official Store"
                    className="w-4 h-4 object-contain shrink-0"
                  />
                </Link>
              </div>

              {/* Kanan: Search & Keranjang */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Cari produk official"
                  className="h-9 w-9 rounded-xl text-slate-700 hover:text-[#00AA5B] hover:bg-[#00AA5B]/10"
                >
                  <Search className="w-5 h-5" />
                </Button>

                <Button
                  asChild
                  size="icon"
                  variant="ghost"
                  aria-label="Keranjang"
                  className="h-9 w-9 rounded-xl text-slate-700 hover:text-[#00AA5B] hover:bg-[#00AA5B]/10"
                >
                  <Link href="/checkout">
                    <ShoppingCart className="w-5 h-5" />
                  </Link>
                </Button>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="flex-1 pb-24 lg:pb-14">
        {/* 1. Primary Green Gradient Hero Banner Card */}
        <section className="max-w-screen-xl mx-auto px-4 md:px-8 pt-4 sm:pt-5">
          <div className="relative overflow-hidden rounded-t-2xl sm:rounded-t-3xl rounded-b-none bg-gradient-to-br from-[#00AA5B] via-[#00B862] to-[#047857] text-white shadow-sm">
            <div
              className="absolute inset-0 opacity-25 pointer-events-none"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
            />
            <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/15 blur-3xl pointer-events-none" />
            <div className="absolute -left-10 -bottom-16 w-48 h-48 rounded-full bg-emerald-300/20 blur-3xl pointer-events-none" />

            <div className="px-5 sm:px-7 py-5 sm:py-7 relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/20 text-white backdrop-blur-xs border border-white/15">
                    <ShieldCheck className="w-3 h-3 text-white" />
                    Official Store
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-black/15 text-emerald-50 border border-white/10">
                    <BadgeCheck className="w-3 h-3 text-white" />
                    100% Terverifikasi
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  Toko Resmi & Terpercaya
                </h1>
                <p className="text-xs sm:text-sm text-emerald-50/90 max-w-lg">
                  Belanja produk digital original dengan jaminan garansi resmi dan perlindungan transaksi MarketPointID.
                </p>
              </div>

              {/* Clean Stats Pill */}
              <div className="inline-flex items-center divide-x divide-white/20 bg-white/15 border border-white/20 backdrop-blur-xs rounded-xl self-start sm:self-auto">
                <div className="px-3.5 py-2 text-center">
                  <p className="text-sm font-bold leading-none text-white">
                    {loading ? "—" : officialShops.length}
                  </p>
                  <p className="text-[10px] text-emerald-50/90 mt-1">Toko Resmi</p>
                </div>
                <div className="px-3.5 py-2 text-center">
                  <p className="text-sm font-bold leading-none text-white">
                    {loading ? "—" : products.length}
                  </p>
                  <p className="text-[10px] text-emerald-50/90 mt-1">Produk</p>
                </div>
                <div className="px-3.5 py-2 text-center">
                  <p className="text-sm font-bold leading-none text-white">100%</p>
                  <p className="text-[10px] text-emerald-50/90 mt-1">Original</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Official Stores Selector Strip */}
        <section className="bg-white py-4">
          <div className="max-w-screen-xl mx-auto px-4 md:px-8 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                  <Store className="w-3.5 h-3.5" />
                </div>
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  Pilih Toko Official
                </h2>
              </div>
              {activeShopObj?.slug && (
                <Link
                  href={`/${activeShopObj.slug}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#00AA5B] hover:underline shrink-0"
                >
                  Kunjungi {activeShopObj.name}
                  <ArrowRight className="w-3 h-3" />
                </Link>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-4 px-4 md:mx-0 md:px-0">
              <button
                type="button"
                onClick={() => setSelectedShop("all")}
                className={cn(
                  "flex items-center gap-2 shrink-0 h-10 px-3.5 rounded-xl border text-xs font-semibold transition-all",
                  selectedShop === "all"
                    ? "border-[#00AA5B] bg-[#00AA5B] text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-[#00AA5B]/40 hover:bg-emerald-50/30"
                )}
              >
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span>Semua Toko</span>
              </button>

              {loading
                ? Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="shrink-0 h-10 w-32 rounded-xl" />
                ))
                : officialShops.map((shop) => {
                  const isSelected = selectedShop === shop.id;
                  return (
                    <button
                      key={shop.id}
                      type="button"
                      onClick={() =>
                        setSelectedShop(isSelected ? "all" : shop.id)
                      }
                      className={cn(
                        "flex items-center gap-2 shrink-0 h-10 pl-2 pr-3 rounded-xl border text-xs font-semibold transition-all max-w-[220px]",
                        isSelected
                          ? "border-[#00AA5B] bg-emerald-50/80 text-[#00AA5B]"
                          : "border-slate-200 bg-white text-slate-700 hover:border-[#00AA5B]/40 hover:bg-slate-50"
                      )}
                    >
                      {shop.logoUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={shop.logoUrl}
                          alt={shop.name}
                          className="w-6 h-6 rounded-lg object-cover border border-slate-200/80 shrink-0 bg-white"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-lg bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                          <Store className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <span className="truncate">{shop.name}</span>
                      <div className="flex items-center gap-0.5 shrink-0">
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
                            alt="Official"
                            className="w-3.5 h-3.5 object-contain shrink-0"
                          />
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-[10px] px-1.5 py-0.5 rounded-md font-medium shrink-0",
                          isSelected
                            ? "bg-[#00AA5B] text-white"
                            : "bg-slate-100 text-slate-500"
                        )}
                      >
                        {shop.productCount}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </section>

        {/* 3. Sticky Sort & Filter Bar */}
        <section className="sticky top-14 sm:top-16 z-30 bg-white/95 backdrop-blur-md">
          <div className="max-w-screen-xl mx-auto px-4 md:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-xs text-slate-400 hidden sm:inline-flex items-center gap-1 mr-1 shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Urutkan:
              </span>
              {(
                [
                  { key: "default", label: "Rekomendasi" },
                  { key: "sales", label: "Terlaris" },
                  { key: "rating", label: "Rating Tertinggi" },
                  { key: "price_asc", label: "Termurah" },
                  { key: "price_desc", label: "Termahal" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSortKey(opt.key)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors shrink-0",
                    sortKey === opt.key
                      ? "bg-[#00AA5B]/10 text-[#00AA5B] border-[#00AA5B]/30 font-semibold"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {!loading && (
              <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-500 shrink-0">
                <span>
                  <strong className="text-slate-900">{filteredProducts.length}</strong>{" "}
                  produk
                </span>
                {(selectedShop !== "all" || searchQuery.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedShop("all");
                      setSearchQuery("");
                    }}
                    className="text-[#00AA5B] font-semibold hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 4. Product Grid */}
        <div className="max-w-screen-xl mx-auto px-4 md:px-8 mt-5 space-y-10">
          <section>
            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <Card
                    key={idx}
                    className="rounded-xl overflow-hidden bg-white border-0 shadow-none"
                  >
                    <Skeleton className="aspect-square w-full rounded-xl" />
                    <div className="p-2.5 space-y-2">
                      <Skeleton className="h-3 w-4/5 rounded" />
                      <Skeleton className="h-3.5 w-1/2 rounded" />
                      <Skeleton className="h-2.5 w-2/3 rounded" />
                    </div>
                  </Card>
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-14 sm:py-16 text-center bg-slate-50/70 rounded-2xl border border-slate-200/80 px-6">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#00AA5B] flex items-center justify-center">
                  <ShoppingBag className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <p className="text-sm font-semibold text-slate-900">
                    {searchQuery.trim()
                      ? `Tidak ada produk untuk "${searchQuery.trim()}"`
                      : "Belum ada produk official"}
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {searchQuery.trim()
                      ? "Coba kata kunci lain atau tampilkan semua produk dari toko official."
                      : "Toko official sedang menyiapkan produk terbaik untuk Anda."}
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-1 flex-wrap justify-center">
                  {(searchQuery.trim() || selectedShop !== "all") && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedShop("all");
                      }}
                      className="h-9 px-4 rounded-lg text-xs font-medium border-slate-200 text-slate-700"
                    >
                      Tampilkan Semua
                    </Button>
                  )}
                  <Button
                    asChild
                    size="sm"
                    className="h-9 px-4 bg-[#00AA5B] hover:bg-[#00944F] text-white rounded-lg text-xs font-medium"
                  >
                    <Link href="/">Ke Beranda</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <ProductGrid products={filteredProducts} nowTime={nowTime} />
            )}
          </section>

          {/* 5. Why Official Store */}
          {!loading && (
            <section className="border-t border-slate-200/80 pt-8 pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Kenapa Belanja di Official Store?
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Jaminan kualitas dan keamanan transaksi di setiap pembelian.
                  </p>
                </div>
                <Link
                  href="/about"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#00AA5B] hover:underline self-start sm:self-auto"
                >
                  Pelajari selengkapnya
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    icon: ShieldCheck,
                    title: "Produk Terjamin",
                    desc: "Setiap produk telah dikurasi dan diverifikasi langsung oleh tim MarketPointID.",
                  },
                  {
                    icon: BadgeCheck,
                    title: "Toko Terverifikasi",
                    desc: "Identitas dan legalitas merchant resmi telah divalidasi secara ketat.",
                  },
                  {
                    icon: Award,
                    title: "Garansi Resmi",
                    desc: "Dukungan purna jual langsung dari penyedia produk digital resmi.",
                  },
                  {
                    icon: CheckCircle2,
                    title: "Transaksi Aman",
                    desc: "Dana dilindungi sistem escrow hingga produk diterima dengan baik.",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                      <item.icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <MarketFooter />
    </div>
  );
}
