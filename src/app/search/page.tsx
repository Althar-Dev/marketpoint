"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ChevronLeft,
  ChevronDown,
  ArrowLeft,
  Search,
  ShoppingBag,
  Menu,
  XCircle,
  Store,
  Star,
  Package
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useFirestore } from "@/firebase";
import { collection, getDocs } from "firebase/firestore";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { ProductGrid } from "@/components/product-grid";
import { LazyViewportSection } from "@/components/lazy-viewport-section";
import { rankProductsSmart, recordProductInterest } from "@/lib/product-ranking";

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const db = useFirestore();

  const initialQuery = searchParams.get("q") || "";
  const initialTab = searchParams.get("st") === "toko" ? "toko" : "produk";

  const inputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<"produk" | "toko">(initialTab);
  const [sortBy, setSortBy] = useState("paling-sesuai");
  const [quickFilter, setQuickFilter] = useState<"all" | "instant" | "official" | "verified" | "flash_sale">("all");
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [firestoreShops, setFirestoreShops] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);
  const [rankingSeed] = useState<number>(() => Math.floor(Math.random() * 1_000_000_000));

  useEffect(() => {
    if (searchQuery.trim().length >= 2) {
      recordProductInterest({ keyword: searchQuery.trim() });
    }
  }, [searchQuery]);

  useEffect(() => {
    if (isOverlayOpen) {
      document.body.setAttribute("data-search-open", "true");
      window.dispatchEvent(new Event("search-overlay-change"));
    } else {
      document.body.removeAttribute("data-search-open");
      window.dispatchEvent(new Event("search-overlay-change"));
    }
    return () => {
      document.body.removeAttribute("data-search-open");
      window.dispatchEvent(new Event("search-overlay-change"));
    };
  }, [isOverlayOpen]);
  const [suggestions, setSuggestions] = useState<any[]>([]);

  // Sync searchQuery & activeTab when searchParams change
  useEffect(() => {
    setSearchQuery(searchParams.get("q") || "");
    if (searchParams.get("st") === "toko") {
      setActiveTab("toko");
    } else {
      setActiveTab("produk");
    }
  }, [searchParams]);

  // Fetch real products from PostgreSQL API & combine with Firestore shop data
  useEffect(() => {
    let isSubscribed = true;
    setLoading(true);

    const loadData = async () => {
      try {
        const reviewRatingsPromise = fetch("/api/reviews?shopSummary=true")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            const map = new Map<string, { ratingAvg: number; totalReviews: number }>();
            if (d?.summaries && Array.isArray(d.summaries)) {
              for (const s of d.summaries) {
                if (s.shopId) {
                  const stats = {
                    ratingAvg: Number(s.ratingAvg) || 0,
                    totalReviews: Number(s.totalReviews) || 0,
                  };
                  map.set(s.shopId, stats);
                  map.set(s.shopId.toLowerCase(), stats);
                  if (s.shopId === "7eiFB7ievpRHlVbdq049z3AhtT73" || s.shopId === "marketpoint") {
                    map.set("marketpoint", stats);
                    map.set("7eiFB7ievpRHlVbdq049z3AhtT73", stats);
                  }
                }
              }
            }
            return map;
          })
          .catch(() => new Map<string, { ratingAvg: number; totalReviews: number }>());

        const [res, shopsRes] = await Promise.all([
          fetch("/api/products"),
          fetch("/api/shops"),
        ]);
        const data = await res.json();
        const rawProducts = data.products && Array.isArray(data.products) ? data.products : [];
        const shopsJson = shopsRes.ok ? await shopsRes.json() : { shops: [] };
        const shopDocs = Array.isArray(shopsJson?.shops) ? shopsJson.shops : [];

        if (isSubscribed) {
          setAllProducts(rawProducts);
          setFirestoreShops(shopDocs);
        }
      } catch (err) {
        console.error("Error loading search products:", err);
      } finally {
        if (isSubscribed) {
          setLoading(false);
        }
      }
    };

    loadData();
    return () => {
      isSubscribed = false;
    };
  }, []);

  // Live autocomplete suggestions when overlay is open
  useEffect(() => {
    if (isOverlayOpen && searchQuery.trim().length > 0) {
      const query = searchQuery.toLowerCase().trim();

      const matchedShops = firestoreShops
        .filter((s: any) =>
          s.name?.toLowerCase().includes(query) ||
          s.slug?.toLowerCase().includes(query) ||
          s.city?.toLowerCase().includes(query)
        )
        .map((s: any) => ({ ...s, suggestionType: "shop" }));

      const matchedProducts = allProducts
        .filter((p: any) => p.title?.toLowerCase().includes(query))
        .map((p: any) => ({ ...p, suggestionType: "product" }));

      const combined = [
        ...matchedShops.slice(0, 3),
        ...matchedProducts.slice(0, 6)
      ];

      setSuggestions(combined);
    } else {
      setSuggestions([]);
    }
  }, [searchQuery, isOverlayOpen, allProducts, firestoreShops]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;
    setIsOverlayOpen(false);
    router.push(`/search?q=${encodeURIComponent(query)}&st=${activeTab}`);
  };

  const handleTabChange = (tab: "produk" | "toko") => {
    setActiveTab(tab);
    const query = searchQuery.trim();
    router.push(`/search?q=${encodeURIComponent(query)}&st=${tab}`);
  };

  const handleResetInput = () => {
    setSearchQuery("");
    setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  };

  // Filter products by current query (including variant names & shop name)
  const queryLower = (searchParams.get("q") || "").toLowerCase().trim();
  const baseProductResults = queryLower
    ? allProducts.filter((p: any) =>
      p.title?.toLowerCase().includes(queryLower) ||
      p.description?.toLowerCase().includes(queryLower) ||
      p.categoryName?.toLowerCase().includes(queryLower) ||
      p.shopName?.toLowerCase().includes(queryLower) ||
      (Array.isArray(p.attributes?.variants) &&
        p.attributes.variants.some((v: any) => String(v?.name || "").toLowerCase().includes(queryLower)))
    )
    : allProducts;

  const productResults = baseProductResults.filter((p: any) => {
    if (quickFilter === "instant") {
      const stockNum = p.stockCount !== undefined && p.stockCount !== null ? Number(p.stockCount) : 1;
      return (
        stockNum > 0 &&
        (p.stockType === "REUSABLE" ||
          p.stockType === "SINGLE_USE" ||
          (Array.isArray(p.files) && p.files.length > 0))
      );
    }
    if (quickFilter === "official") return Boolean(p.shopIsOfficial);
    if (quickFilter === "verified") return Boolean(p.shopIsVerified || p.shopIsOfficial);
    if (quickFilter === "flash_sale") {
      return Array.isArray(p.shopFlashSales) && p.shopFlashSales.some((fs: any) => fs?.status === "ACTIVE");
    }
    return true;
  });

  // Filter & smart-rank shops (including shops selling matching products + Sponsored shops first)
  const matchingShopCounts = new Map<string, number>();
  const sponsoredShopIds = new Set<string>();
  for (const p of allProducts) {
    if (p.isSponsored && p.shopId) sponsoredShopIds.add(String(p.shopId));
  }
  for (const p of baseProductResults) {
    if (p.shopId) {
      const sid = String(p.shopId);
      matchingShopCounts.set(sid, (matchingShopCounts.get(sid) || 0) + 1);
    }
  }

  const shopResults = (
    queryLower
      ? firestoreShops.filter(
        (s: any) =>
          s.name?.toLowerCase().includes(queryLower) ||
          s.slug?.toLowerCase().includes(queryLower) ||
          s.city?.toLowerCase().includes(queryLower) ||
          matchingShopCounts.has(String(s.id || ""))
      )
      : [...firestoreShops]
  )
    .map((s: any) => ({
      ...s,
      isSponsoredShop: sponsoredShopIds.has(String(s.id || "")),
      matchingProductCount: matchingShopCounts.get(String(s.id || "")) || 0,
    }))
    .sort((a: any, b: any) => {
      if (a.isSponsoredShop !== b.isSponsoredShop) return Number(b.isSponsoredShop) - Number(a.isSponsoredShop);
      if (Boolean(a.isOfficial) !== Boolean(b.isOfficial)) return Number(Boolean(b.isOfficial)) - Number(Boolean(a.isOfficial));
      if (Boolean(a.isVerified) !== Boolean(b.isVerified)) return Number(Boolean(b.isVerified)) - Number(Boolean(a.isVerified));
      if (Number(b.ratingAvg || 0) !== Number(a.ratingAvg || 0)) return Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0);
      return Number(b.matchingProductCount || 0) - Number(a.matchingProductCount || 0);
    });

  // Sorting logic
  let sortedProducts = [...productResults];
  if (sortBy === "terbaru") {
    sortedProducts.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  } else if (sortBy === "harga-rendah") {
    sortedProducts.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
  } else if (sortBy === "harga-tinggi") {
    sortedProducts.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
  } else if (sortBy === "ulasan") {
    sortedProducts.sort((a, b) => Number(b.salesCount || 0) - Number(a.salesCount || 0));
  } else {
    // Default ("paling-sesuai"): smart ranking + fair Sponsored interleaving
    sortedProducts = rankProductsSmart(sortedProducts, {
      seed: rankingSeed,
      sponsoredStep: 4,
    });
  }

  // Compute Related / "Mungkin Kamu Juga Suka" products (same category first + Sponsored + smart ranking)
  const shownProductIds = new Set(sortedProducts.map((p: any) => String(p.id)));
  const categoryFreq = new Map<number, number>();
  for (const p of sortedProducts) {
    if (p.categoryId) {
      const cid = Number(p.categoryId);
      categoryFreq.set(cid, (categoryFreq.get(cid) || 0) + 1);
    }
  }
  let dominantCategoryId: number | null = null;
  let maxCatCount = 0;
  categoryFreq.forEach((cnt, cid) => {
    if (cnt > maxCatCount) {
      maxCatCount = cnt;
      dominantCategoryId = cid;
    }
  });

  // Dedicated "Pilihan Bersponsor" section (active sponsored products not already in top 6 main results)
  const topShownIds = new Set(sortedProducts.slice(0, 6).map((p: any) => String(p.id)));
  const sponsoredSectionCandidates = allProducts.filter(
    (p: any) => Boolean(p.isSponsored) && !topShownIds.has(String(p.id))
  );
  const sponsoredSectionProducts =
    sponsoredSectionCandidates.length > 0
      ? rankProductsSmart(sponsoredSectionCandidates, {
        seed: rankingSeed + 41,
        preferCategoryId: dominantCategoryId,
        sponsoredStep: 1,
      }).slice(0, 6)
      : [];

  const sponsoredSectionIds = new Set(sponsoredSectionProducts.map((p: any) => String(p.id)));

  const relatedCandidates = allProducts.filter(
    (p: any) => !shownProductIds.has(String(p.id)) && !sponsoredSectionIds.has(String(p.id))
  );
  const relatedProducts = queryLower
    ? rankProductsSmart(relatedCandidates, {
      seed: rankingSeed + 23,
      preferCategoryId: dominantCategoryId,
      sponsoredStep: 4,
    }).slice(0, 12)
    : [];

  const relatedKeywords = (() => {
    const seen = new Set<string>();
    if (queryLower) seen.add(queryLower);
    const out: string[] = [];
    for (const p of relatedProducts) {
      const label = String(p.title || "").trim();
      if (!label) continue;
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(label);
      }
      if (out.length >= 6) break;
    }
    return out;
  })();

  return (
    <div className="min-h-screen bg-white dark:bg-[#0A0A0A] flex flex-col font-sans pt-0 md:pt-16 pb-20 md:pb-12">
      {/* DESKTOP HEADER (width >= 768px) */}
      <div className="hidden md:block">
        <MarketHeader />
      </div>

      {/* MOBILE HEADER (width < 768px) */}
      <header className="sticky top-0 z-40 h-[60px] bg-white/95 dark:bg-[#0A0A0A]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-neutral-800 px-3 flex items-center gap-2 md:hidden">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
          aria-label="Kembali"
          className="h-9 w-9 rounded-full shrink-0 hover:bg-slate-100 dark:hover:bg-neutral-800"
        >
          <ChevronLeft className="w-5 h-5 text-slate-700 dark:text-neutral-200" />
        </Button>

        {/* Search Input Box */}
        <form
          onSubmit={handleSearchSubmit}
          onClick={() => setIsOverlayOpen(true)}
          className="flex-1 flex items-center gap-2 h-10 border border-slate-200 dark:border-neutral-700 focus-within:border-[#00AA5B] rounded-full px-3.5 bg-slate-100/80 dark:bg-neutral-900 transition-all cursor-pointer"
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onFocus={() => setIsOverlayOpen(true)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari produk atau toko..."
            className="flex-1 h-full bg-transparent text-[13px] font-semibold text-slate-900 dark:text-white focus:outline-none placeholder:text-slate-400 cursor-text"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleResetInput();
              }}
              aria-label="Hapus pencarian"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-200 shrink-0"
            >
              <XCircle className="w-4 h-4 fill-slate-300 dark:fill-neutral-700 text-white dark:text-neutral-900" />
            </button>
          )}
        </form>
      </header>

      {/* MOBILE TABS (width < 768px) */}
      <div className="flex border-b border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] text-xs font-bold sticky top-[60px] z-30 md:hidden">
        <button
          type="button"
          onClick={() => handleTabChange("produk")}
          className={cn(
            "flex-1 py-3 flex items-center justify-center gap-1.5 border-b-2 transition-colors",
            activeTab === "produk"
              ? "border-[#00AA5B] text-[#00AA5B]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-neutral-200"
          )}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Produk</span>
          {!loading && (
            <span className="text-[10px] font-semibold opacity-75">({sortedProducts.length})</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => handleTabChange("toko")}
          className={cn(
            "flex-1 py-3 flex items-center justify-center gap-1.5 border-b-2 transition-colors",
            activeTab === "toko"
              ? "border-[#00AA5B] text-[#00AA5B]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-neutral-200"
          )}
        >
          <Store className="w-3.5 h-3.5" />
          <span>Toko</span>
          {!loading && (
            <span className="text-[10px] font-semibold opacity-75">({shopResults.length})</span>
          )}
        </button>
      </div>

      {/* DESKTOP TABS (width >= 768px) */}
      <div className="hidden md:block bg-white dark:bg-[#0A0A0A] border-b border-slate-200/80 dark:border-neutral-800 sticky top-16 z-30">
        <div className="max-w-screen-xl mx-auto px-6 flex items-center justify-between gap-6">
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() => handleTabChange("produk")}
              className={cn(
                "py-3.5 flex items-center gap-2 font-bold text-sm border-b-[3px] transition-colors -mb-[1px]",
                activeTab === "produk"
                  ? "border-[#00AA5B] text-[#00AA5B]"
                  : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              <Package className={cn("w-4 h-4", activeTab === "produk" ? "text-[#00AA5B]" : "text-slate-400")} />
              <span>Produk</span>
              {!loading && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-neutral-800 text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                  {sortedProducts.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("toko")}
              className={cn(
                "py-3.5 flex items-center gap-2 font-bold text-sm border-b-[3px] transition-colors -mb-[1px]",
                activeTab === "toko"
                  ? "border-[#00AA5B] text-[#00AA5B]"
                  : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              <Store className={cn("w-4 h-4", activeTab === "toko" ? "text-[#00AA5B]" : "text-slate-400")} />
              <span>Toko</span>
              {!loading && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-neutral-800 text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                  {shopResults.length}
                </span>
              )}
            </button>
          </div>

          {queryLower && !loading && (
            <p className="text-xs text-slate-500 dark:text-neutral-400 truncate">
              Hasil pencarian untuk{" "}
              <span className="font-bold text-slate-900 dark:text-white">&quot;{queryLower}&quot;</span>
            </p>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-screen-xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-5 space-y-3 sm:space-y-4">

        {activeTab === "produk" ? (
          <div className="space-y-3.5 sm:space-y-4">
            {/* Mobile query summary */}
            {queryLower && !loading && (
              <div className="flex items-center justify-between gap-2 md:hidden px-0.5">
                <p className="text-xs text-slate-500 dark:text-neutral-400 truncate">
                  Menampilkan <span className="font-bold text-slate-900 dark:text-white">{sortedProducts.length}</span> produk untuk{" "}
                  <span className="font-bold text-slate-900 dark:text-white">&quot;{queryLower}&quot;</span>
                </p>
                {quickFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setQuickFilter("all")}
                    className="text-[11px] font-bold text-[#00AA5B] shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
            {/* 1-Tap Quick Filter & Sort Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { key: "all", label: "Semua" },
                  { key: "instant", label: "⚡ Pengiriman Instan" },
                  { key: "official", label: "Official Store" },
                  { key: "verified", label: "Verified" },
                  { key: "flash_sale", label: "Flash Sale" },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setQuickFilter(f.key)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap transition-colors shrink-0",
                    quickFilter === f.key
                      ? "bg-[#00AA5B] text-white border-[#00AA5B]"
                      : "bg-white dark:bg-[#141414] text-slate-600 dark:text-neutral-300 border-slate-200 dark:border-neutral-800 hover:border-[#00AA5B]/40"
                  )}
                >
                  {f.label}
                </button>
              ))}
              <span className="h-4 w-px bg-slate-200 dark:bg-neutral-800 mx-0.5 shrink-0" />
              {(
                [
                  { key: "paling-sesuai", label: "Paling Sesuai" },
                  { key: "harga-rendah", label: "Termurah" },
                  { key: "ulasan", label: "Terlaris" },
                  { key: "terbaru", label: "Terbaru" },
                ] as const
              ).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSortBy(s.key)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap transition-colors shrink-0",
                    sortBy === s.key
                      ? "bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] border-[#00AA5B]/40"
                      : "bg-white dark:bg-[#141414] text-slate-600 dark:text-neutral-300 border-slate-200 dark:border-neutral-800 hover:border-slate-300"
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Compact "Toko Terkait" Strip when searching */}
            {!loading && queryLower && shopResults.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-neutral-100 flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-[#00AA5B]" />
                    Toko Terkait
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTabChange("toko")}
                    className="text-[11px] font-bold text-[#00AA5B] hover:underline"
                  >
                    Lihat Semua ({shopResults.length})
                  </button>
                </div>
                <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {shopResults.slice(0, 4).map((shop: any) => (
                    <Link
                      key={`strip-shop-${shop.id}`}
                      href={`/${shop.slug || shop.id}`}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414] hover:border-[#00AA5B]/40 transition-colors shrink-0 min-w-[210px] max-w-[260px]"
                    >
                      <Avatar className="h-9 w-9 rounded-full border border-slate-200/80 shrink-0">
                        {(shop.logoUrl || shop.logo) && (
                          <AvatarImage src={shop.logoUrl || shop.logo} alt={shop.name} className="object-cover" />
                        )}
                        <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold">
                          {shop.name ? shop.name.substring(0, 1) : "T"}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {shop.name}
                          </span>
                          {(shop.isVerified || shop.isOfficial) && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src="/assets/badge/verified.png?v=3" alt="Verified" className="w-3.5 h-3.5 object-contain shrink-0" />
                          )}
                          {shop.isOfficial && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src="/assets/badge/officials.png" alt="Official" className="w-3.5 h-3.5 object-contain shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mt-0.5">
                          <span className="inline-flex items-center gap-0.5 font-bold text-slate-700 dark:text-neutral-200">
                            <Star className={cn("w-2.5 h-2.5", Number(shop.ratingAvg || 0) > 0 ? "text-[#FFC400] fill-[#FFC400]" : "text-slate-300 fill-slate-200")} />
                            {Number(shop.ratingAvg || 0) > 0 ? Number(shop.ratingAvg).toFixed(1) : "Baru"}
                          </span>
                          {shop.isSponsoredShop && (
                            <span className="px-1 py-[1px] rounded bg-amber-100 text-amber-700 text-[8.5px] font-bold leading-none">
                              Bersponsor
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className={cn(
                      "rounded-xl border border-slate-200/70 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden",
                      i >= 6 && "hidden sm:block"
                    )}
                  >
                    <Skeleton className="aspect-square w-full rounded-none" />
                    <div className="p-2.5 space-y-2">
                      <Skeleton className="h-3 w-full rounded" />
                      <Skeleton className="h-3 w-2/3 rounded" />
                      <Skeleton className="h-4 w-1/2 rounded" />
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <Skeleton className="w-4 h-4 rounded-md shrink-0" />
                        <Skeleton className="h-3 w-20 rounded" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : sortedProducts.length > 0 ? (
              <ProductGrid products={sortedProducts} nowTime={Date.now()} />
            ) : (
              /* Tokopedia Empty State for Produk */
              <div className="py-10 sm:py-14 px-4 flex flex-col items-center justify-center text-center space-y-4 bg-white dark:bg-[#141414] rounded-2xl border border-border/60 my-4 shadow-xs">
                <div className="relative w-40 h-40 sm:w-48 sm:h-48 mx-auto drop-shadow-sm">
                  <Image
                    src="/assets/img/product.png"
                    alt="Oops, produknya nggak ketemu"
                    fill
                    className="object-contain"
                    sizes="(max-width: 640px) 160px, 192px"
                  />
                </div>
                <div className="space-y-1 max-w-xs">
                  <h3 className="text-sm sm:text-base font-black text-foreground">
                    Oops, produknya nggak ketemu
                  </h3>
                  <p className="text-xs font-medium text-muted-foreground">
                    Coba kata kunci lain atau lihat rekomendasi di bawah ini
                  </p>
                </div>
                <Button
                  onClick={() => setIsOverlayOpen(true)}
                  className="bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold rounded-xl text-xs h-9 sm:h-10 px-6 sm:px-8 shadow-sm transition-transform active:scale-95 w-full max-w-xs"
                >
                  Ganti Kata Kunci
                </Button>
              </div>
            )}

            {/* Dedicated "Pilihan Bersponsor" Section */}
            {!loading && sponsoredSectionProducts.length > 0 && (
              <div className="pt-2 space-y-3">
                <div
                  className="-mx-2.5 sm:-mx-4 h-[6px] bg-[#F2F4F7] dark:bg-white/[0.06]"
                  aria-hidden="true"
                />
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                    Produk Pilihan
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold leading-none shrink-0">
                    Bersponsor
                  </span>
                </div>
                <LazyViewportSection rootMargin="0px" skeletonCount={6}>
                  <ProductGrid products={sponsoredSectionProducts} nowTime={Date.now()} />
                </LazyViewportSection>
              </div>
            )}

            {/* Pencarian Terkait Chips + Produk Serupa / Rekomendasi (Zero Dead-End) */}
            {!loading && queryLower && relatedProducts.length > 0 && (
              <div className="pt-2 space-y-4">
                <div
                  className="-mx-2.5 sm:-mx-4 h-[6px] bg-[#F2F4F7] dark:bg-white/[0.06]"
                  aria-hidden="true"
                />
                {relatedKeywords.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-extrabold text-slate-800 dark:text-neutral-100">
                      Pencarian Terkait
                    </span>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {relatedKeywords.map((kw) => (
                        <button
                          key={kw}
                          type="button"
                          onClick={() => {
                            setSearchQuery(kw);
                            router.push(`/search?q=${encodeURIComponent(kw)}&st=produk`);
                          }}
                          className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-900 hover:border-[#00AA5B]/50 hover:text-[#00AA5B] text-[11px] font-semibold text-slate-700 dark:text-neutral-200 whitespace-nowrap transition-colors shrink-0"
                        >
                          {kw}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {sortedProducts.length > 0
                        ? "Produk Serupa & Mungkin Kamu Suka"
                        : "Rekomendasi Produk untukmu"}
                    </h2>
                  </div>
                  <LazyViewportSection rootMargin="0px" skeletonCount={6}>
                    <ProductGrid products={relatedProducts} nowTime={Date.now()} />
                  </LazyViewportSection>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Tab Toko Results View */
          <div className="space-y-3 sm:space-y-4 w-full min-w-0 overflow-hidden">
            {queryLower && (
              <div className="text-xs sm:text-sm text-foreground/90 py-0.5 font-medium truncate">
                Menampilkan {shopResults.length > 0 ? `1 - ${shopResults.length}` : "0"} toko untuk <strong className="font-bold text-foreground">"{queryLower}"</strong>
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 w-full">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className={cn(
                      "rounded-2xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414] p-3.5 sm:p-4 space-y-3.5",
                      i >= 3 && "hidden sm:block"
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <Skeleton className="h-10 w-10 sm:h-12 sm:w-12 rounded-full shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <Skeleton className="h-3.5 w-28 rounded" />
                          <Skeleton className="h-3 w-20 rounded" />
                        </div>
                      </div>
                      <Skeleton className="h-8 w-20 rounded-xl shrink-0" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[1, 2, 3].map((j) => (
                        <div key={j} className="space-y-1.5">
                          <Skeleton className="aspect-square w-full rounded-xl" />
                          <Skeleton className="h-2.5 w-4/5 rounded" />
                          <Skeleton className="h-3 w-3/5 rounded" />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : shopResults.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 w-full min-w-0">
                {shopResults.map((shop: any) => {
                  // Find up to 3 products belonging to this shop, prioritizing products that match the search query first!
                  const shopProducts = allProducts
                    .filter((p: any) => p.shopId === shop.id || p.shopSlug === shop.slug || p.shopName === shop.name)
                    .sort((a: any, b: any) => {
                      if (queryLower) {
                        const aMatch =
                          a.title?.toLowerCase().includes(queryLower) ||
                            a.categoryName?.toLowerCase().includes(queryLower) ||
                            (Array.isArray(a.attributes?.variants) &&
                              a.attributes.variants.some((v: any) =>
                                String(v?.name || "").toLowerCase().includes(queryLower)
                              ))
                            ? 1
                            : 0;
                        const bMatch =
                          b.title?.toLowerCase().includes(queryLower) ||
                            b.categoryName?.toLowerCase().includes(queryLower) ||
                            (Array.isArray(b.attributes?.variants) &&
                              b.attributes.variants.some((v: any) =>
                                String(v?.name || "").toLowerCase().includes(queryLower)
                              ))
                            ? 1
                            : 0;
                        if (aMatch !== bMatch) return bMatch - aMatch;
                      }
                      const spDiff = Number(Boolean(b.isSponsored)) - Number(Boolean(a.isSponsored));
                      if (spDiff !== 0) return spDiff;
                      return Number(b.salesCount || 0) - Number(a.salesCount || 0);
                    })
                    .slice(0, 3);

                  return (
                    <Card key={shop.id} className="border-border/80 bg-white rounded-2xl p-3 sm:p-4 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between space-y-3 sm:space-y-4 w-full max-w-full overflow-hidden">
                      {/* Shop Header inside card */}
                      <div className="flex items-center justify-between gap-1.5 sm:gap-3 w-full min-w-0">
                        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                          <Avatar className="h-9 w-9 sm:h-12 sm:w-12 rounded-full border border-border/80 shrink-0">
                            {shop.logo && <AvatarImage src={shop.logo} alt={shop.name} className="object-cover" />}
                            <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs sm:text-base font-black">
                              {shop.name ? shop.name.substring(0, 1) : "T"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-xs sm:text-base font-bold text-foreground truncate min-w-0">
                                {shop.name}
                              </span>
                              {(shop.isVerified || shop.isOfficial || shop.slug === "marketpoint") && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src="/assets/badge/verified.png?v=3" alt="Verified" className="w-3.5 h-3.5 sm:w-4 sm:h-4 object-contain shrink-0" />
                              )}
                              {(shop.isOfficial || shop.slug === "marketpoint") && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src="/assets/badge/officials.png" alt="Official" className="w-3.5 h-3.5 sm:w-4 sm:h-4 object-contain shrink-0" />
                              )}
                              {shop.isSponsoredShop && (
                                <span className="px-1.5 py-[2px] rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-bold leading-none shrink-0">
                                  Bersponsor
                                </span>
                              )}
                            </div>
                            <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5 text-[10px] sm:text-xs">
                              <span className="inline-flex items-center gap-0.5 text-[#FFC400]">
                                <Star
                                  className={cn(
                                    "w-3 h-3 shrink-0",
                                    Number(shop.ratingAvg || 0) > 0
                                      ? "text-[#FFC400] fill-[#FFC400]"
                                      : "text-slate-300 fill-slate-200"
                                  )}
                                />
                                <span className="font-bold text-foreground">
                                  {Number(shop.ratingAvg || 0) > 0
                                    ? Number(shop.ratingAvg).toFixed(1)
                                    : "Baru"}
                                </span>
                                {Number(shop.totalReviews || 0) > 0 && (
                                  <span className="font-medium text-muted-foreground/70">
                                    ({shop.totalReviews})
                                  </span>
                                )}
                              </span>
                              {queryLower && shop.matchingProductCount > 0 && (
                                <>
                                  <span className="text-muted-foreground/40">•</span>
                                  <span className="font-semibold text-[#00AA5B]">
                                    {shop.matchingProductCount} produk cocok
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <Button asChild variant="outline" className="border-[#00AA5B] text-[#00AA5B] hover:bg-[#00AA5B]/10 font-bold rounded-lg sm:rounded-xl h-7 sm:h-8 text-[10px] sm:text-xs px-2 sm:px-3.5 shrink-0 transition-colors">
                          <Link href={`/${shop.slug || shop.id}`}>Lihat Toko</Link>
                        </Button>
                      </div>

                      {/* Products preview (3 items) or Empty box */}
                      {shopProducts.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2 sm:gap-2.5 pt-0.5 sm:pt-1 w-full max-w-full overflow-hidden">
                          {shopProducts.map((p: any) => {
                            const pImg = p.images && p.images.length > 0 ? p.images[0].imageUrl : "https://cdn.marketpoint.id/marketpointid.png";
                            const pPrice = Number(p.price || 0);
                            const isQueryMatch = Boolean(
                              queryLower &&
                              (p.title?.toLowerCase().includes(queryLower) ||
                                p.categoryName?.toLowerCase().includes(queryLower) ||
                                (Array.isArray(p.attributes?.variants) &&
                                  p.attributes.variants.some((v: any) =>
                                    String(v?.name || "").toLowerCase().includes(queryLower)
                                  )))
                            );

                            return (
                              <Link
                                key={p.id}
                                href={`/${shop.slug || 'marketpoint'}/${p.slug || p.id}`}
                                className="flex flex-col space-y-1 group cursor-pointer min-w-0 w-full overflow-hidden"
                              >
                                <div
                                  className={cn(
                                    "relative aspect-square w-full rounded-xl bg-muted/20 overflow-hidden border",
                                    isQueryMatch
                                      ? "border-[#00AA5B] ring-1 ring-[#00AA5B]/40"
                                      : "border-border/50"
                                  )}
                                >
                                  <Image
                                    src={pImg}
                                    alt={p.title}
                                    fill
                                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                                  />
                                  {p.isSponsored ? (
                                    <span className="absolute top-0 right-0 rounded-bl-md bg-amber-400 text-slate-950 text-[8px] font-extrabold px-1.5 py-[2px] leading-none">
                                      Bersponsor
                                    </span>
                                  ) : isQueryMatch ? (
                                    <span className="absolute top-0 right-0 rounded-bl-md bg-[#00AA5B] text-white text-[8px] font-bold px-1.5 py-[2px] leading-none">
                                      Cocok
                                    </span>
                                  ) : null}
                                </div>
                                <span className="text-[10px] sm:text-[11px] font-medium text-foreground truncate block w-full leading-tight">
                                  {p.title}
                                </span>
                                <span className="font-bold text-[10px] sm:text-xs text-[#E99C00] truncate block w-full leading-tight">
                                  Rp {pPrice.toLocaleString('id-ID')}
                                </span>
                              </Link>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="bg-muted/30 rounded-xl sm:rounded-2xl h-20 sm:h-24 flex items-center justify-center text-[10px] sm:text-xs text-muted-foreground/60 font-medium border border-dashed border-border/60 w-full">
                          Tidak ada produk di toko ini
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            ) : (
              /* Tokopedia Empty State for Toko */
              <div className="py-12 sm:py-16 px-4 flex flex-col items-center justify-center text-center space-y-4 bg-white rounded-2xl border border-border/60 my-6 shadow-xs w-full">
                <div className="relative w-48 h-48 sm:w-56 sm:h-56 mx-auto drop-shadow-sm">
                  <Image
                    src="/assets/img/shop.png"
                    alt="Oops, tokonya nggak ketemu"
                    fill
                    className="object-contain"
                    sizes="(max-width: 640px) 192px, 224px"
                  />
                </div>
                <div className="space-y-1 max-w-xs">
                  <h3 className="text-sm sm:text-base font-black text-foreground">
                    Oops, tokonya nggak ketemu
                  </h3>
                  <p className="text-xs font-medium text-muted-foreground">
                    Coba kata kunci lain
                  </p>
                </div>
                <Button
                  onClick={() => setIsOverlayOpen(true)}
                  className="bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold rounded-xl text-xs h-9 sm:h-10 px-6 sm:px-8 shadow-sm transition-transform active:scale-95 w-full max-w-xs"
                >
                  Ganti Kata Kunci
                </Button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Interactive Search Overlay when input is focused/tapped */}
      {isOverlayOpen && (
        <div data-mobile-search-overlay="true" className="fixed inset-0 z-[100] bg-white dark:bg-[#0A0A0A] flex flex-col animate-in fade-in duration-150">
          <form onSubmit={handleSearchSubmit} className="px-3 py-2.5 border-b border-slate-200/80 dark:border-neutral-800 flex items-center gap-2 bg-white dark:bg-[#0A0A0A] shrink-0">
            <button
              type="button"
              onClick={() => setIsOverlayOpen(false)}
              aria-label="Tutup pencarian"
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-neutral-200 transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {/* Input Box in Overlay */}
            <div className="flex-1 flex items-center gap-2 h-10 border border-slate-200 dark:border-neutral-700 focus-within:border-[#00AA5B] focus-within:bg-white dark:focus-within:bg-[#141414] rounded-full pl-3.5 pr-1.5 bg-slate-100/80 dark:bg-neutral-900 transition-all">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari produk atau toko..."
                className="flex-1 h-full bg-transparent text-[13px] font-medium text-slate-900 dark:text-white focus:outline-none placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={handleResetInput}
                  aria-label="Hapus kata kunci"
                  className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-neutral-200 shrink-0"
                >
                  <XCircle className="w-4 h-4 fill-slate-300 dark:fill-neutral-700 text-white dark:text-neutral-900" />
                </button>
              )}
              <button
                type="submit"
                className="h-8 px-3.5 rounded-full bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold transition-colors shrink-0"
              >
                Cari
              </button>
            </div>
          </form>

          {/* Autocomplete Suggestions */}
          <div className="flex-1 overflow-y-auto bg-white dark:bg-[#0A0A0A] p-3">
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                onClick={() => handleSearchSubmit()}
                className="w-full mb-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-neutral-900 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 flex items-center justify-between gap-2 text-left transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Search className="w-4 h-4 text-[#00AA5B] shrink-0" />
                  <span className="text-xs text-slate-600 dark:text-neutral-300 truncate">
                    Cari <span className="font-bold text-slate-900 dark:text-white">&quot;{searchQuery.trim()}&quot;</span> di semua produk
                  </span>
                </div>
              </button>
            )}

            {suggestions.length > 0 ? (
              <div className="space-y-1">
                {suggestions.map((item, idx) => {
                  if (item.suggestionType === "shop") {
                    return (
                      <Link
                        key={`shop-${item.id}-${idx}`}
                        href={`/${item.slug}`}
                        onClick={() => setIsOverlayOpen(false)}
                        className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-neutral-900 transition-colors group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-10 w-10 rounded-full border border-slate-200/80 dark:border-neutral-800 shrink-0">
                            {(item.logoUrl || item.logo) && <AvatarImage src={item.logoUrl || item.logo} alt={item.name} />}
                            <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold">
                              {item.name?.substring(0, 1) || "T"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#00AA5B] truncate">
                                {item.name}
                              </span>
                              {(item.isVerified || item.isOfficial || item.slug === "marketpoint") && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src="/assets/badge/verified.png?v=3" alt="Verified" className="w-3.5 h-3.5 object-contain shrink-0" />
                              )}
                              {(item.isOfficial || item.slug === "marketpoint") && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src="/assets/badge/officials.png" alt="Official Store" className="w-3.5 h-3.5 object-contain shrink-0" />
                              )}
                            </div>
                            <span className="text-[11px] text-slate-400">
                              Toko • ★ {Number(item.ratingAvg || 0) > 0 ? Number(item.ratingAvg).toFixed(1) : "Baru"}
                            </span>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[10.5px] font-bold text-[#00AA5B] shrink-0">
                          Kunjungi
                        </span>
                      </Link>
                    );
                  }

                  const thumb = item.images?.[0]?.imageUrl || "";
                  return (
                    <Link
                      key={`prod-${item.id}-${idx}`}
                      href={`/${item.shopSlug || "marketpoint"}/${item.slug || item.id}`}
                      onClick={() => setIsOverlayOpen(false)}
                      className="flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-neutral-900 transition-colors group"
                    >
                      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-neutral-800 overflow-hidden shrink-0">
                        {thumb ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={thumb} alt={item.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <Search className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-xs font-semibold text-slate-800 dark:text-neutral-100 truncate group-hover:text-[#00AA5B]">
                          {item.title}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold text-[#00AA5B] tabular-nums">
                            Rp{Number(item.price || 0).toLocaleString("id-ID")}
                          </span>
                          {item.isSponsored && (
                            <span className="px-1.5 py-[1px] rounded bg-amber-100 text-amber-700 text-[9px] font-bold leading-none">
                              Bersponsor
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : searchQuery.trim().length > 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 leading-relaxed">
                Tidak ada rekomendasi instan untuk &quot;<span className="font-bold text-slate-900 dark:text-white">{searchQuery}</span>&quot;. Tekan <span className="font-bold text-[#00AA5B]">Cari</span> untuk melihat hasil lengkap.
              </div>
            ) : (
              <div className="p-1 space-y-3">
                <p className="text-xs font-extrabold text-slate-800 dark:text-neutral-100">
                  Pencarian Populer
                </p>
                <div className="flex flex-wrap gap-2">
                  {["Bot Telegram", "Source Code", "ChatGPT", "CapCut Pro", "Netflix", "Top Up Game", "VPS", "Canva Pro"].map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => {
                        setSearchQuery(kw);
                        setIsOverlayOpen(false);
                        router.push(`/search?q=${encodeURIComponent(kw)}&st=${activeTab}`);
                      }}
                      className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] hover:border-[#00AA5B]/50 text-xs font-semibold text-slate-700 dark:text-neutral-200"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <MarketFooter />
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white dark:bg-[#0A0A0A] pt-4 md:pt-20 px-3 sm:px-6 max-w-screen-xl mx-auto space-y-4">
          <Skeleton className="h-10 w-full rounded-full md:hidden" />
          <div className="flex gap-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-8 w-20 rounded-full shrink-0" />
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "rounded-xl border border-slate-200/70 dark:border-neutral-800 overflow-hidden",
                  i >= 6 && "hidden sm:block"
                )}
              >
                <Skeleton className="aspect-square w-full rounded-none" />
                <div className="p-2.5 space-y-2">
                  <Skeleton className="h-3 w-full rounded" />
                  <Skeleton className="h-3.5 w-1/2 rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
