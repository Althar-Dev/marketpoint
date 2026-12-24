"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useFirestore } from "@/firebase";
import { collection, getDocs } from "firebase/firestore";
import {
  Flame,
  Clock,
  ShoppingBag,
  ShoppingCart,
  Search,
  Ticket,
  Copy,
  Check,
  ArrowLeft,
  ArrowRight,
  SlidersHorizontal,
  Store,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  getProductActiveFlashSale,
  getProductUpcomingFlashSale,
} from "@/lib/flash-sale";
import { ProductGrid } from "@/components/product-grid";
import { rankProductsSmart } from "@/lib/product-ranking";
import { canShopUseFlashSale, canShopUseVouchers } from "@/lib/subscription-plans";

type TabFilter = "ONGOING" | "UPCOMING";
type SortOption = "default" | "discount" | "cheapest";

function DealsCountdown({
  targetTimeMs,
  label,
}: {
  targetTimeMs: number;
  label: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const totalSeconds = Math.max(0, Math.floor((targetTimeMs - now) / 1000));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  return (
    <div className="inline-flex items-center gap-2.5 bg-black/20 border border-white/20 backdrop-blur-xs rounded-xl px-3.5 py-2 self-start sm:self-auto">
      <div className="flex items-center gap-1.5 text-xs font-medium text-white/90">
        <Clock className="w-3.5 h-3.5 text-amber-200 shrink-0" />
        <span>{label}</span>
      </div>
      <div className="flex items-center gap-1 font-mono text-xs sm:text-sm font-bold">
        <span className="px-2 py-0.5 rounded-md bg-white text-[#D91656] min-w-[28px] text-center shadow-2xs">
          {hours}
        </span>
        <span className="text-white/80">:</span>
        <span className="px-2 py-0.5 rounded-md bg-white text-[#D91656] min-w-[28px] text-center shadow-2xs">
          {minutes}
        </span>
        <span className="text-white/80">:</span>
        <span className="px-2 py-0.5 rounded-md bg-white text-[#D91656] min-w-[28px] text-center shadow-2xs">
          {seconds}
        </span>
      </div>
    </div>
  );
}

export default function DealsPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const db = useFirestore();
  const [products, setProducts] = useState<any[]>([]);
  const [dbCategories, setDbCategories] = useState<{ id: number; name: string; slug: string }[]>([]);
  const [shopsMap, setShopsMap] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("default");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [voucherModal, setVoucherModal] = useState<any | null>(null);

  // Header search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Refresh flash-sale eligibility every 30s
  const [nowTime, setNowTime] = useState<number>(() => Date.now());
  const [rankingSeed] = useState<number>(() => Math.floor(Math.random() * 1_000_000_000));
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

  // Fetch products, categories & shop profiles
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [res, catRes] = await Promise.all([
          fetch("/api/products"),
          fetch("/api/products?categories=true"),
        ]);
        const data = await res.json();
        let rawProducts = data.products || [];

        if (catRes.ok) {
          const catData = await catRes.json();
          if (Array.isArray(catData.categories)) {
            setDbCategories(
              catData.categories.filter(
                (c: any) =>
                  c.slug?.toLowerCase() !== "lainnya" &&
                  c.name?.toLowerCase() !== "lainnya"
              )
            );
          }
        }

        const sMap: Record<string, any> = {};
        if (db) {
          try {
            const shopsSnap = await getDocs(collection(db, "shops"));
            shopsSnap.forEach((docSnap) => {
              sMap[docSnap.id] = docSnap.data();
            });
            setShopsMap(sMap);
          } catch (e) {
            console.warn("Gagal mengambil profil toko:", e);
          }
        }

        rawProducts = rawProducts.map((p: any) => {
          const shop = sMap[p.shopId];
          const hasFlashSaleFeature = canShopUseFlashSale(
            shop?.subscription?.planId,
            shop?.subscription?.status,
            shop?.subscription?.expiresAt
          );
          const isVerified = Boolean(
            shop?.subscription?.planId &&
            shop?.subscription?.planId !== "free" &&
            shop?.subscription?.status !== "EXPIRED" &&
            (shop?.isVerified ??
              shop?.verified ??
              shop?.is_verified ??
              p.shopIsVerified ??
              false)
          );
          const isOfficial = Boolean(
            shop?.isOfficial ??
            shop?.official ??
            shop?.is_official ??
            (shop?.slug === "marketpoint" || p.shopSlug === "marketpoint") ??
            p.shopIsOfficial ??
            false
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
            shopFlashSales:
              hasFlashSaleFeature && Array.isArray(shop?.flashSales)
                ? shop.flashSales
                : [],
            shopVouchers:
              canShopUseVouchers(
                shop?.subscription?.planId,
                shop?.subscription?.status,
                shop?.subscription?.expiresAt
              ) && Array.isArray(shop?.vouchers)
                ? shop.vouchers
                : [],
            shopCity: shop?.city || shop?.province || p.shopCity || "",
          };
        });

        setProducts(rawProducts);
      } catch (err) {
        console.error("Gagal mengambil promo flash sale:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [db]);

  const ongoingItems = useMemo(() => {
    return products
      .map((p) => {
        const fs = getProductActiveFlashSale(
          String(p.id),
          p.shopFlashSales,
          nowTime
        );
        return fs ? { product: p, flashSale: fs } : null;
      })
      .filter((x): x is { product: any; flashSale: any } => x !== null);
  }, [products, nowTime]);

  const endingSoonItems = useMemo(() => {
    const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
    return ongoingItems
      .filter(({ product, flashSale }) => {
        const remainingMs = (flashSale?.endTimeMs || 0) - nowTime;
        const lowStock =
          product?.stockCount !== undefined &&
          product?.stockCount !== null &&
          Number(product.stockCount) <= 10;
        return (remainingMs > 0 && remainingMs <= SIX_HOURS_MS) || lowStock;
      })
      .sort((a, b) => (a.flashSale?.endTimeMs || 0) - (b.flashSale?.endTimeMs || 0));
  }, [ongoingItems, nowTime]);

  const dealTabs = useMemo(() => {
    const categoryTabs = dbCategories.map((cat) => ({
      id: `cat-${cat.id}`,
      label: cat.name,
      categoryId: cat.id,
      categorySlug: cat.slug,
    }));
    return [
      { id: "all", label: "All" },
      { id: "ending_soon", label: "Segera Habis" },
      ...categoryTabs,
    ];
  }, [dbCategories]);

  const displayedItems = useMemo(() => {
    let list = activeTab === "ending_soon" ? [...endingSoonItems] : [...ongoingItems];

    if (activeTab.startsWith("cat-")) {
      const catId = Number(activeTab.replace("cat-", ""));
      const selectedCat = dbCategories.find((c) => c.id === catId);
      list = list.filter(({ product }) => {
        if (product?.categoryId && Number(product.categoryId) === catId) return true;
        if (
          selectedCat &&
          product?.categoryName &&
          product.categoryName.toLowerCase() === selectedCat.name.toLowerCase()
        ) {
          return true;
        }
        if (
          selectedCat &&
          product?.categorySlug &&
          product.categorySlug.toLowerCase() === selectedCat.slug.toLowerCase()
        ) {
          return true;
        }
        return false;
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        ({ product }) =>
          String(product?.title || "").toLowerCase().includes(q) ||
          String(product?.shopName || "").toLowerCase().includes(q) ||
          String(product?.categoryName || "").toLowerCase().includes(q)
      );
    }

    if (sortBy === "discount") {
      list.sort(
        (a, b) =>
          (Number(b.flashSale?.discountPercentage) || 0) -
          (Number(a.flashSale?.discountPercentage) || 0)
      );
    } else if (sortBy === "cheapest") {
      list.sort(
        (a, b) =>
          (Number(a.flashSale?.discountPrice) || Number(a.product?.price) || 0) -
          (Number(b.flashSale?.discountPrice) || Number(b.product?.price) || 0)
      );
    } else {
      // Default ("Rekomendasi"): smart ranking + fair Sponsored interleaving
      const rankedProducts = rankProductsSmart(
        list.map((item) => ({ ...item.product, _dealWrapper: item })),
        { seed: rankingSeed, nowMs: nowTime, sponsoredStep: 4 }
      );
      list = rankedProducts.map((p: any) => p._dealWrapper);
    }
    return list;
  }, [ongoingItems, endingSoonItems, activeTab, dbCategories, searchQuery, sortBy, rankingSeed, nowTime]);

  const availableVouchers = useMemo(() => {
    const productById = new Map<string, any>();
    products.forEach((p) => {
      if (p?.id !== undefined && p?.id !== null) {
        productById.set(String(p.id), p);
      }
    });

    const list: any[] = [];
    Object.entries(shopsMap).forEach(([shopId, shopData]) => {
      const hasVoucherFeature = canShopUseVouchers(
        shopData?.subscription?.planId,
        shopData?.subscription?.status,
        shopData?.subscription?.expiresAt
      );
      if (!hasVoucherFeature) return;

      if (Array.isArray(shopData?.vouchers)) {
        shopData.vouchers.forEach((v: any) => {
          if (v.status === "ACTIVE") {
            const variantKeys: string[] = Array.isArray(v.applicableVariantKeys)
              ? v.applicableVariantKeys.map((k: any) => String(k)).filter(Boolean)
              : [];
            const variantsByProductId = new Map<string, string[]>();
            variantKeys.forEach((key) => {
              const sepIdx = key.indexOf("::");
              if (sepIdx > 0) {
                const pid = key.slice(0, sepIdx);
                const vName = key.slice(sepIdx + 2).trim();
                if (vName) {
                  const arr = variantsByProductId.get(pid) || [];
                  if (!arr.includes(vName)) arr.push(vName);
                  variantsByProductId.set(pid, arr);
                }
              }
            });

            const rawIds: string[] = Array.isArray(v.applicableProductIds)
              ? v.applicableProductIds.map((id: any) => String(id))
              : [];
            const idsSet = new Set<string>(rawIds);
            variantsByProductId.forEach((_, pid) => idsSet.add(pid));
            const ids = Array.from(idsSet);

            const names: string[] = Array.isArray(v.applicableProductNames)
              ? v.applicableProductNames.filter(Boolean)
              : [];
            const isSpecificProduct =
              v.scope === "SPECIFIC_PRODUCTS" || ids.length > 0 || names.length > 0 || variantKeys.length > 0;

            const matchedProducts = ids
              .map((id) => productById.get(id))
              .filter(Boolean)
              .map((p) => ({
                id: String(p.id),
                title: p.title || "Produk",
                slug: p.slug || String(p.id),
                shopSlug: p.shopSlug || shopData.slug || "",
                thumb: p.images?.[0]?.imageUrl || "",
                price: Number(p.price || 0),
                variants: variantsByProductId.get(String(p.id)) || [],
              }));

            list.push({
              ...v,
              shopId,
              shopSlug: shopData.slug || "",
              shopName: shopData.name || shopData.shopName || "Toko Seller",
              shopLogo: shopData.logoUrl || shopData.logo || "",
              isSpecificProduct,
              matchedProducts,
              fallbackProductNames: names,
              applicableVariantKeys: variantKeys,
              totalSpecificVariants: variantKeys.length,
            });
          }
        });
      }
    });
    return list.slice(0, 8);
  }, [shopsMap, products]);

  const soonestOngoingEnd = useMemo(() => {
    if (ongoingItems.length === 0) return null;
    return Math.min(...ongoingItems.map((x) => x.flashSale.endTimeMs));
  }, [ongoingItems]);

  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCopyVoucher = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
    copyTimeoutRef.current = setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 8000);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim() && displayedItems.length === 0) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-white flex flex-col font-body text-slate-900">
      {/* Desktop: MarketHeader */}
      <div className="hidden md:block">
        <MarketHeader />
      </div>

      {/* Mobile: Custom Header Khusus MarketPoint Deals */}
      <header className="md:hidden sticky top-0 z-40 h-14 bg-white/95 dark:bg-[#0A0A0A]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-zinc-800">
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
                  placeholder="Cari produk promo atau nama toko..."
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
              {/* Kiri: Brand MarketPoint Deals */}
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <Link href="/deals" className="flex items-center gap-1.5 min-w-0 group">
                  <span className="text-base sm:text-lg font-semibold tracking-tight text-[#00AA5B]">
                    MarketPoint
                  </span>
                  <span className="text-base sm:text-lg font-semibold tracking-tight text-slate-800 dark:text-white">
                    Deals
                  </span>
                </Link>
              </div>

              {/* Kanan: Search & Keranjang */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Cari promo"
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
                  <Link href="/cart">
                    <ShoppingCart className="w-5 h-5" />
                  </Link>
                </Button>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="flex-1 md:pt-16 pb-24 lg:pb-14">
        {/* 1. Flash Sale Rose-Orange Gradient Hero Banner Card */}
        <section className="max-w-screen-xl mx-auto px-4 md:px-8 pt-4 sm:pt-5">
          <div className="relative overflow-hidden rounded-t-2xl sm:rounded-t-3xl rounded-b-none bg-gradient-to-r from-[#D91656] via-[#FF385C] to-[#FF7A18] text-white shadow-[0_8px_24px_-8px_rgba(255,56,92,0.4)]">
            {/* Subtle dot pattern + soft light accents */}
            <div
              className="absolute inset-0 opacity-20 pointer-events-none"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
            />
            <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-amber-300/25 blur-3xl pointer-events-none" />
            <div className="absolute -left-10 -bottom-16 w-48 h-48 rounded-full bg-rose-300/20 blur-3xl pointer-events-none" />

            <div className="px-5 sm:px-7 py-5 sm:py-7 relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold italic tracking-wide bg-white/20 text-white backdrop-blur-xs border border-white/15 uppercase">
                    <span>F</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/assets/icon/bolt.gif"
                      alt="L"
                      className="w-3.5 h-3.5 -mx-0.5 object-contain shrink-0"
                    />
                    <span>ASH</span>
                    <span className="ml-0.5 not-italic text-amber-200">SALE</span>
                  </span>
                  {availableVouchers.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-black/20 text-white/95 border border-white/15">
                      <Ticket className="w-3 h-3 text-amber-200" />
                      {availableVouchers.length} Voucher Tersedia
                    </span>
                  )}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  Promo Spesial Hari Ini
                </h1>
                <p className="text-xs sm:text-sm text-white/90 max-w-lg">
                  Nikmati harga diskon terbatas dan voucher eksklusif dari toko pilihan MarketPointID.
                </p>
              </div>

              {soonestOngoingEnd ? (
                <DealsCountdown
                  targetTimeMs={soonestOngoingEnd}
                  label="Berakhir dalam"
                />
              ) : (
                <div className="inline-flex items-center divide-x divide-white/20 bg-black/20 border border-white/20 backdrop-blur-xs rounded-xl self-start sm:self-auto">
                  <div className="px-3.5 py-2 text-center">
                    <p className="text-sm font-bold leading-none text-white">
                      {ongoingItems.length}
                    </p>
                    <p className="text-[10px] text-white/85 mt-1">Promo Aktif</p>
                  </div>
                  <div className="px-3.5 py-2 text-center">
                    <p className="text-sm font-bold leading-none text-white">
                      {endingSoonItems.length}
                    </p>
                    <p className="text-[10px] text-white/85 mt-1">Segera Habis</p>
                  </div>
                  <div className="px-3.5 py-2 text-center">
                    <p className="text-sm font-bold leading-none text-white">
                      {availableVouchers.length}
                    </p>
                    <p className="text-[10px] text-emerald-50/90 mt-1">Voucher</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2. Shop Vouchers Strip (Horizontal Swipe on Mobile) */}
        {availableVouchers.length > 0 && (
          <section className="bg-white py-4 sm:py-5">
            <div className="max-w-screen-xl mx-auto px-4 md:px-8 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 rounded-lg bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                    <Ticket className="w-3.5 h-3.5" />
                  </div>
                  <h2 className="text-sm font-bold text-slate-900 truncate">
                    Klaim Voucher Toko
                  </h2>
                </div>
              </div>

              <div className="flex md:grid md:grid-cols-2 lg:grid-cols-3 gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2 -mx-4 px-4 md:mx-0 md:px-0">
                {availableVouchers.map((voucher, idx) => {
                  const isCopied = copiedCode === voucher.code;
                  const hasMinPurchase =
                    Boolean(voucher.minPurchase) && Number(voucher.minPurchase) > 0;
                  const isPercent = voucher.type === "percentage";
                  const numericVal = Number(voucher.value) || 0;
                  const stubMain = isPercent
                    ? `${numericVal}%`
                    : numericVal >= 1000 && numericVal % 1000 === 0
                      ? `${numericVal / 1000}rb`
                      : `${numericVal.toLocaleString("id-ID")}`;
                  const stubSub = isPercent ? "OFF" : "HEMAT";

                  const formattedExpiry = (() => {
                    if (!voucher.expiry) return "Tanpa batas waktu";
                    const parsed = new Date(voucher.expiry);
                    if (isNaN(parsed.getTime())) return `s/d ${voucher.expiry}`;
                    return `s/d ${parsed.toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}`;
                  })();

                  return (
                    <div
                      key={`${voucher.shopId}-${voucher.code}-${idx}`}
                      className="snap-start shrink-0 w-[292px] sm:w-[310px] md:w-auto group"
                    >
                      <div className="relative flex h-full rounded-2xl border border-slate-200/90 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.04)] group-hover:shadow-[0_8px_20px_rgba(0,170,91,0.12)] group-hover:border-[#00AA5B]/45 transition-all duration-200 overflow-hidden">
                        {/* Top & Bottom Semicircle Ticket Cutouts centered on the 92px seam */}
                        <span
                          aria-hidden="true"
                          className="w-4 h-4 rounded-full bg-white border border-slate-200/90 group-hover:border-[#00AA5B]/45 transition-colors absolute -top-2 left-[92px] -translate-x-1/2 z-20 pointer-events-none"
                        />
                        <span
                          aria-hidden="true"
                          className="w-4 h-4 rounded-full bg-white border border-slate-200/90 group-hover:border-[#00AA5B]/45 transition-colors absolute -bottom-2 left-[92px] -translate-x-1/2 z-20 pointer-events-none"
                        />

                        {/* Left Primary Green Stub */}
                        <div className="relative w-[92px] shrink-0 overflow-hidden bg-gradient-to-br from-[#00AA5B] via-[#00B862] to-[#047857] text-white flex flex-col items-center justify-center px-2 py-3.5 text-center select-none">
                          <Ticket className="w-16 h-16 text-white/10 absolute -bottom-3 -right-3 -rotate-12 pointer-events-none" />
                          <span className="relative z-10 text-[9px] font-semibold uppercase tracking-widest text-emerald-100/90">
                            Voucher
                          </span>
                          <span className="relative z-10 text-[22px] font-extrabold leading-tight tracking-tight mt-0.5">
                            {stubMain}
                          </span>
                          <span className="relative z-10 inline-block mt-1 px-2 py-0.5 rounded-full bg-white/20 text-[9px] font-bold tracking-wider text-white">
                            {stubSub}
                          </span>
                        </div>

                        {/* Right Coupon Details */}
                        <div className="flex-1 min-w-0 p-3 pl-3.5 flex flex-col justify-between gap-2.5 bg-gradient-to-br from-white to-slate-50/40 border-l-2 border-dashed border-slate-200/90">
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {voucher.shopLogo ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={voucher.shopLogo}
                                    alt={voucher.shopName}
                                    className="w-5 h-5 rounded-full object-cover ring-1 ring-slate-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-5 h-5 rounded-full bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                                    <Store className="w-3 h-3" />
                                  </div>
                                )}
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {voucher.shopName}
                                </span>
                              </div>

                              {voucher.shopSlug && (
                                <Link
                                  href={`/${voucher.shopSlug}`}
                                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-50 text-[#00AA5B] hover:bg-emerald-100 text-[10px] font-semibold transition-colors shrink-0"
                                >
                                  Toko
                                  <ArrowRight className="w-2.5 h-2.5" />
                                </Link>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0">
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3 text-[#00AA5B] shrink-0" />
                                  <span className="text-[#00AA5B] font-semibold truncate">
                                    Kode {voucher.code} disalin!
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="truncate">
                                    {voucher.isSpecificProduct &&
                                    (voucher.matchedProducts?.length > 0 ||
                                      voucher.fallbackProductNames?.length > 0)
                                      ? voucher.totalSpecificVariants > 0
                                        ? voucher.matchedProducts?.length === 1 &&
                                          voucher.matchedProducts[0].variants?.length === 1
                                          ? `Khusus varian ${voucher.matchedProducts[0].variants[0]} • ${formattedExpiry}`
                                          : `Khusus ${voucher.totalSpecificVariants} varian • ${formattedExpiry}`
                                        : `Khusus ${
                                            voucher.matchedProducts?.length ||
                                            voucher.fallbackProductNames?.length
                                          } produk • ${formattedExpiry}`
                                      : hasMinPurchase
                                      ? `Min. Rp ${Number(voucher.minPurchase).toLocaleString("id-ID")} • ${formattedExpiry}`
                                      : `Berlaku ${formattedExpiry}`}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Bottom Row: Before Copy -> Code + Salin | After Copy -> 3 Smart Cases */}
                          {isCopied &&
                          voucher.isSpecificProduct &&
                          voucher.matchedProducts?.length === 1 ? (
                            /* Case 2: 1 Specific Product -> Direct Product Link */
                            <Link
                              href={`/${
                                voucher.matchedProducts[0].shopSlug ||
                                voucher.shopSlug ||
                                "marketpoint"
                              }/${voucher.matchedProducts[0].slug}`}
                              className="w-full flex items-center justify-between gap-2 rounded-xl border border-[#00AA5B]/45 bg-emerald-50/70 hover:bg-emerald-50 pl-1.5 pr-1 py-1 transition-all animate-in fade-in-0 duration-200"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {voucher.matchedProducts[0].thumb ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={voucher.matchedProducts[0].thumb}
                                    alt={voucher.matchedProducts[0].title}
                                    className="w-6 h-6 rounded-md object-cover shrink-0 border border-slate-200/80 bg-white"
                                  />
                                ) : (
                                  <div className="w-6 h-6 rounded-md bg-white border border-emerald-200 flex items-center justify-center shrink-0">
                                    <ShoppingBag className="w-3.5 h-3.5 text-[#00AA5B]" />
                                  </div>
                                )}
                                <span className="text-[11px] font-semibold text-slate-800 truncate">
                                  {voucher.matchedProducts[0].title}
                                  {voucher.matchedProducts[0].variants?.length > 0 && (
                                    <span className="text-[#00AA5B] font-medium">
                                      {" "}• {voucher.matchedProducts[0].variants.length === 1
                                        ? voucher.matchedProducts[0].variants[0]
                                        : `${voucher.matchedProducts[0].variants.length} varian`}
                                    </span>
                                  )}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-0.5 h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-[#00AA5B] text-white shrink-0">
                                Pakai
                                <ArrowRight className="w-3 h-3" />
                              </span>
                            </Link>
                          ) : isCopied &&
                            voucher.isSpecificProduct &&
                            voucher.matchedProducts?.length > 1 ? (
                            /* Case 3: Multiple Specific Products -> Open Product List Modal */
                            <button
                              type="button"
                              onClick={() => setVoucherModal(voucher)}
                              className="w-full flex items-center justify-between gap-2 rounded-xl border border-[#00AA5B]/45 bg-emerald-50/70 hover:bg-emerald-50 pl-1.5 pr-1 py-1 transition-all animate-in fade-in-0 duration-200 text-left"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <div className="flex items-center -space-x-1.5 shrink-0">
                                  {voucher.matchedProducts.slice(0, 3).map((prod: any) =>
                                    prod.thumb ? (
                                      /* eslint-disable-next-line @next/next/no-img-element */
                                      <img
                                        key={prod.id}
                                        src={prod.thumb}
                                        alt={prod.title}
                                        className="w-5 h-5 rounded-md object-cover border border-white ring-1 ring-slate-200/80 bg-white"
                                      />
                                    ) : (
                                      <div
                                        key={prod.id}
                                        className="w-5 h-5 rounded-md bg-white border border-emerald-200 flex items-center justify-center"
                                      >
                                        <ShoppingBag className="w-3 h-3 text-[#00AA5B]" />
                                      </div>
                                    )
                                  )}
                                </div>
                                <span className="text-[11px] font-semibold text-slate-800 truncate">
                                  {voucher.matchedProducts.length} produk
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-0.5 h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-[#00AA5B] text-white shrink-0">
                                Lihat
                                <ArrowRight className="w-3 h-3" />
                              </span>
                            </button>
                          ) : isCopied && voucher.shopSlug ? (
                            /* Case 1: All Shop Products -> Direct Shop Link */
                            <Link
                              href={`/${voucher.shopSlug}`}
                              className="w-full flex items-center justify-between gap-2 rounded-xl border border-[#00AA5B]/45 bg-emerald-50/70 hover:bg-emerald-50 pl-2.5 pr-1 py-1 transition-all animate-in fade-in-0 duration-200"
                            >
                              <span className="text-[11px] font-semibold text-[#00AA5B] truncate">
                                Pakai di {voucher.shopName}
                              </span>
                              <span className="inline-flex items-center gap-0.5 h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-[#00AA5B] text-white shrink-0">
                                Toko
                                <ArrowRight className="w-3 h-3" />
                              </span>
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleCopyVoucher(voucher.code)}
                              className="w-full flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-white hover:border-[#00AA5B]/50 hover:bg-emerald-50/30 pl-2.5 pr-1 py-1 transition-all active:scale-[0.98] text-left"
                            >
                              <span className="font-mono text-[11px] font-bold text-slate-800 tracking-wider truncate">
                                {voucher.code}
                              </span>
                              <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-[#00AA5B] text-white group-hover:bg-[#00944F] transition-colors shrink-0">
                                <Copy className="w-3 h-3" />
                                Salin
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 3. Sticky Controls Bar: All, Segera Habis, Categories + Sort */}
        <section className="sticky top-14 sm:top-16 z-30 bg-white/95 backdrop-blur-md py-2.5">
          <div className="max-w-screen-xl mx-auto px-4 md:px-8">
            <div className="flex flex-col items-center gap-2.5">
              {/* Centered Card Tab Bar */}
              <div className="w-full overflow-x-auto no-scrollbar flex">
                <div className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-slate-50/90 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] mx-auto">
                  {dealTabs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                          "px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all shrink-0",
                          isActive
                            ? "bg-[#00AA5B] text-white shadow-xs"
                            : "text-slate-600 hover:text-slate-900 hover:bg-white/80"
                        )}
                      >
                        {tab.id === "ending_soon" && (
                          <Flame
                            className={cn(
                              "w-3.5 h-3.5 shrink-0",
                              isActive
                                ? "text-amber-200 fill-amber-200"
                                : "text-slate-400"
                            )}
                          />
                        )}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sort Pills */}
              {displayedItems.length > 1 && (
                <div className="flex items-center justify-center gap-1.5 overflow-x-auto no-scrollbar w-full">
                  <span className="text-xs text-slate-400 hidden md:inline-flex items-center gap-1 mr-1 shrink-0">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Urutkan:
                  </span>
                  {(
                    [
                      { key: "default", label: "Rekomendasi" },
                      { key: "discount", label: "Diskon Terbesar" },
                      { key: "cheapest", label: "Termurah" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSortBy(opt.key)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors shrink-0",
                        sortBy === opt.key
                          ? "bg-[#00AA5B]/10 text-[#00AA5B] border-[#00AA5B]/30 font-semibold"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Product Deals Grid */}
        <div className="max-w-screen-xl mx-auto px-4 md:px-8 mt-5">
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
          ) : displayedItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 sm:py-16 text-center bg-slate-50/70 rounded-2xl border border-slate-200/80 px-6">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#00AA5B] flex items-center justify-center">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-sm">
                <p className="text-sm font-semibold text-slate-900">
                  {searchQuery.trim()
                    ? `Tidak ada promo untuk "${searchQuery.trim()}"`
                    : activeTab === "ending_soon"
                      ? "Belum ada promo yang segera habis"
                      : activeTab.startsWith("cat-")
                        ? `Belum ada promo di kategori ${
                            dealTabs.find((t) => t.id === activeTab)?.label || "ini"
                          }`
                        : "Belum ada Flash Sale aktif saat ini"}
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {searchQuery.trim()
                    ? "Coba kata kunci lain atau cari di seluruh katalog produk."
                    : activeTab !== "all"
                      ? "Coba lihat semua promo aktif di tab All atau gunakan voucher toko di atas."
                      : "Merchant sedang menyiapkan sesi promo berikutnya. Gunakan voucher toko di atas atau jelajahi beranda."}
                </p>
              </div>
              <div className="flex items-center gap-2 mt-1 flex-wrap justify-center">
                {searchQuery.trim() && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`)
                    }
                    className="h-9 px-4 rounded-lg text-xs font-medium border-slate-200 text-slate-700"
                  >
                    Cari di Semua Produk
                  </Button>
                )}
                {activeTab !== "all" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTab("all")}
                    className="h-9 px-4 rounded-lg text-xs font-medium border-slate-200 text-slate-700"
                  >
                    Lihat Semua Promo
                  </Button>
                )}
                <Button
                  asChild
                  size="sm"
                  className="h-9 px-4 bg-[#00AA5B] hover:bg-[#00944F] text-white rounded-lg text-xs font-medium"
                >
                  <Link href="/">Jelajahi Beranda</Link>
                </Button>
              </div>
            </div>
          ) : (
            <ProductGrid
              products={displayedItems.map(({ product }) => product)}
              nowTime={nowTime}
            />
          )}
        </div>
      </main>

      <MarketFooter />

      {/* Multi-Product Voucher Modal */}
      <Dialog
        open={Boolean(voucherModal)}
        onOpenChange={(open) => {
          if (!open) setVoucherModal(null);
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl p-0 overflow-hidden bg-white border-0 shadow-2xl [&>button]:text-white [&>button]:opacity-90 [&>button:hover]:opacity-100 [&>button]:top-3.5 [&>button]:right-3.5">
          {voucherModal && (
            <>
              <div className="bg-gradient-to-r from-[#00AA5B] to-[#05884B] text-white px-5 py-4">
                <DialogHeader className="space-y-1 text-left">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold uppercase tracking-wider">
                      <Ticket className="w-3 h-3" />
                      {voucherModal.type === "percentage"
                        ? `Diskon ${voucherModal.value}%`
                        : `Potongan Rp ${Number(voucherModal.value).toLocaleString("id-ID")}`}
                    </span>
                    <span className="text-xs text-emerald-50 font-medium truncate">
                      {voucherModal.shopName}
                    </span>
                  </div>
                  <DialogTitle className="text-base font-bold text-white">
                    Produk Berlaku ({voucherModal.matchedProducts?.length || 0})
                  </DialogTitle>
                  <DialogDescription className="text-xs text-emerald-50/90">
                    Pilih produk di bawah lalu tempel kode voucher saat checkout.
                  </DialogDescription>
                </DialogHeader>

                {/* Copyable Code Pill inside Modal */}
                <div className="mt-3 flex items-center justify-between gap-2 bg-black/15 border border-white/20 rounded-xl px-3 py-2">
                  <span className="font-mono text-xs font-bold tracking-wider text-white">
                    {voucherModal.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyVoucher(voucherModal.code)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#00AA5B] hover:bg-emerald-50 text-[11px] font-semibold transition-colors shrink-0"
                  >
                    {copiedCode === voucherModal.code ? (
                      <>
                        <Check className="w-3 h-3" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Salin Kode
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Scrollable Product List */}
              <div className="p-4 max-h-[55vh] overflow-y-auto space-y-2">
                {voucherModal.matchedProducts?.map((prod: any) => (
                  <Link
                    key={prod.id}
                    href={`/${prod.shopSlug || voucherModal.shopSlug || "marketpoint"}/${prod.slug}`}
                    onClick={() => setVoucherModal(null)}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200/80 hover:border-[#00AA5B]/45 hover:bg-emerald-50/40 transition-all group"
                  >
                    {prod.thumb ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={prod.thumb}
                        alt={prod.title}
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200/80 shrink-0 bg-slate-50"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-[#00AA5B] line-clamp-1 transition-colors">
                        {prod.title}
                      </p>
                      {Array.isArray(prod.variants) && prod.variants.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {prod.variants.map((vName: string) => (
                            <span
                              key={vName}
                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-[#00AA5B] border border-emerald-200/80 text-[10px] font-semibold leading-none"
                            >
                              {vName}
                            </span>
                          ))}
                        </div>
                      )}
                      {prod.price > 0 && (
                        <p className="text-xs font-bold text-[#00AA5B] mt-0.5">
                          Rp {prod.price.toLocaleString("id-ID")}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-slate-100 group-hover:bg-[#00AA5B] text-slate-700 group-hover:text-white text-[11px] font-semibold transition-colors shrink-0">
                      Beli
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
