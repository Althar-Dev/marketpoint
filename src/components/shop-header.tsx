"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { 
  ArrowLeft,
  ChevronLeft, 
  Search, 
  ShoppingBag, 
  Share2,
  XCircle,
  Store,
  SlidersHorizontal,
  ArrowUpDown,
  Menu,
  Star
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { useFirestore } from "@/firebase";
import { collection, getDocs } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";

export interface ShopHeaderProps {
  shopName?: string;
  shopSlug?: string;
  isVerified?: boolean;
  isOfficial?: boolean;
}

export function ShopHeader({ shopName, shopSlug, isVerified, isOfficial }: ShopHeaderProps = {}) {
  const router = useRouter();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [showSearchOverlay, setShowSearchOverlay] = useState(false);

  useEffect(() => {
    if (showSearchOverlay) {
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
  }, [showSearchOverlay]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [activeTab, setActiveTab] = useState<"produk" | "toko">("produk");
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [productResults, setProductResults] = useState<any[]>([]);
  const [shopResults, setShopResults] = useState<any[]>([]);

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const shareData = {
      title: document.title || "MarketPointID",
      text: "Lihat halaman produk ini di MarketPointID!",
      url: window.location.href,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err: any) {
        if (err.name !== "AbortError") {
          console.warn("Share API error, fallback to clipboard:", err);
        } else {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(window.location.href);
      toast({
        title: "Tautan Berhasil Disalin! 📋",
        description: "Link halaman produk telah disalin ke clipboard.",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal Menyalin",
        description: "Tidak dapat menyalin tautan.",
      });
    }
  };

  const db = useFirestore();
  const [realShops, setRealShops] = useState<any[]>([]);

  // Fetch products from PostgreSQL & real shops directly from Firestore "shops" collection
  useEffect(() => {
    if (showSearchOverlay && allProducts.length === 0) {
      fetch(`/api/products`)
        .then((res) => res.json())
        .then((data) => {
          if (data.products && Array.isArray(data.products)) {
            setAllProducts(data.products);
          }
        })
        .catch(() => {});
    }
  }, [showSearchOverlay, allProducts.length]);

  useEffect(() => {
    if (!showSearchOverlay || !db) return;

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

    getDocs(collection(db, "shops"))
      .then(async (snapshot) => {
        const ratingsMap = await reviewRatingsPromise;
        const docs = snapshot.docs.map((doc) => {
          const data = doc.data() || {};
          let shopCity = "";
          const rawCity = data.city || data.location || data.district || data.province || data.address;
          if (typeof rawCity === "string" && rawCity.trim().length > 0) {
            shopCity = rawCity.trim();
          } else if (rawCity && typeof rawCity === "object") {
            shopCity = rawCity.city || rawCity.cityName || rawCity.district || rawCity.province || rawCity.address || "";
          }
          if (!shopCity || typeof shopCity !== "string") {
            shopCity = "Jakarta Pusat";
          }

          const isOfficial = Boolean(
            data.official ||
            data.isOfficial ||
            data.is_official ||
            data.isOfficialStore ||
            data.subscription?.planId === "prime" ||
            data.subscription?.planId === "admin" ||
            data.slug === "marketpoint" ||
            doc.id === "marketpoint" ||
            doc.id === "7eiFB7ievpRHlVbdq049z3AhtT73"
          );

          const isVerified = Boolean(
            data.verified ||
            data.isVerified ||
            data.is_verified ||
            isOfficial ||
            ["pro", "prime", "admin"].includes(data.subscription?.planId) ||
            data.slug === "marketpoint" ||
            doc.id === "marketpoint" ||
            doc.id === "7eiFB7ievpRHlVbdq049z3AhtT73"
          );

          const shopStats =
            ratingsMap.get(doc.id) ||
            ratingsMap.get(doc.id.toLowerCase()) ||
            ratingsMap.get(data.slug) ||
            ratingsMap.get(data.slug?.toLowerCase()) ||
            ratingsMap.get(data.ownerId) ||
            ((doc.id === "marketpoint" || data.slug === "marketpoint" || isOfficial) ? ratingsMap.get("7eiFB7ievpRHlVbdq049z3AhtT73") : null) || {
              ratingAvg: Number(data.ratingAvg || data.rating || 0),
              totalReviews: Number(data.totalReviews || data.reviewCount || 0),
            };

          const finalRating = Number(shopStats.ratingAvg) || (isOfficial || data.slug === "marketpoint" ? 5.0 : 0);
          const finalReviews = Number(shopStats.totalReviews) || (isOfficial || data.slug === "marketpoint" ? 2 : 0);

          return {
            ...data,
            id: doc.id,
            name: data.shopName || data.name || "Toko",
            slug: data.slug || doc.id,
            city: shopCity,
            logo: data.logoUrl || data.photoURL || data.logo,
            isVerified,
            isOfficial,
            ratingAvg: finalRating,
            totalReviews: finalReviews,
          };
        });
        setRealShops(docs);
      })
      .catch((err) => console.error("Error fetching Firestore shops:", err));
  }, [showSearchOverlay, db]);

  // Live Auto-Complete Suggestions as user types (Real Shops & Products combined)
  useEffect(() => {
    if (searchQuery.trim().length > 0 && !isSubmitted) {
      const query = searchQuery.toLowerCase().trim();

      const matchedShops = realShops
        .filter((s: any) =>
          s.name.toLowerCase().includes(query) ||
          s.slug.toLowerCase().includes(query) ||
          (s.city && s.city.toLowerCase().includes(query))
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
  }, [searchQuery, isSubmitted, allProducts, realShops]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    setShowSearchOverlay(false);
    setIsSubmitted(false);
    router.push(`/search?q=${encodeURIComponent(query)}`);
  };

  const handleResetInput = () => {
    setSearchQuery("");
    setIsSubmitted(false);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-40 bg-white border-b border-border h-14 md:h-16 flex items-center shadow-xs">
        <div className="max-w-screen-xl mx-auto px-3 sm:px-4 flex items-center justify-between gap-3 w-full">
          {/* Back Button */}
          <div className="flex items-center gap-1 md:gap-3 shrink-0">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => router.back()}
              className="h-9 w-9 rounded-full hover:bg-muted"
            >
              <ChevronLeft className="w-5 h-5 text-foreground" />
            </Button>
          </div>

          {/* Shop Name & Info in Mobile Header */}
          {shopName ? (
            <div className="flex-1 min-w-0 px-1 flex flex-col justify-center">
              <div className="flex items-center gap-1 min-w-0">
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 truncate">{shopName}</h2>
                {isOfficial && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src="/assets/badge/officials.png"
                    alt="Official Store"
                    className="h-3.5 sm:h-4 w-auto object-contain shrink-0"
                  />
                )}
                {!isOfficial && isVerified && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src="/assets/badge/verified.png?v=3"
                    alt="Verified Store"
                    className="h-3.5 sm:h-4 w-auto object-contain shrink-0"
                  />
                )}
              </div>
              {shopSlug && (
                <span className="text-[10px] text-slate-400 font-medium truncate">
                  @{shopSlug}
                </span>
              )}
            </div>
          ) : (
            <div className="flex-1" />
          )}

          {/* Actions: Search Icon (Left of Cart) | Cart | Share */}
          <div className="flex items-center gap-1 md:gap-2 shrink-0">
            <Button 
              size="icon" 
              variant="ghost" 
              onClick={() => {
                setShowSearchOverlay(true);
                setIsSubmitted(false);
              }}
              title="Cari produk"
              className="rounded-xl h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-muted/50"
            >
              <Search className="w-4.5 h-4.5" />
            </Button>

            {/* Keranjang belanja - di-hidden sementara */}
            <Button 
              size="icon" 
              variant="ghost" 
              onClick={() => router.push("/checkout")}
              title="Keranjang" 
              className="hidden rounded-xl h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-pointer"
            >
              <ShoppingBag className="w-4.5 h-4.5" />
            </Button>

            <Button 
              size="icon" 
              variant="ghost" 
              onClick={handleShare}
              title="Bagikan" 
              className="rounded-xl h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-pointer"
            >
              <Share2 className="w-4.5 h-4.5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Full-Screen Tokopedia-Style Search Overlay & Results View */}
      {showSearchOverlay && (
        <div data-mobile-search-overlay="true" className="fixed inset-0 z-[100] bg-white flex flex-col animate-in fade-in duration-150">
          {/* Header Row */}
          <form onSubmit={handleSearchSubmit} className="p-3 sm:p-4 border-b border-border flex items-center gap-2.5 bg-white">
            <button
              type="button"
              onClick={() => {
                setShowSearchOverlay(false);
                setIsSubmitted(false);
                setSearchQuery("");
              }}
              className="p-1.5 rounded-full hover:bg-muted text-foreground transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {/* Tokopedia-Style Input Box matching Image 1 */}
            <div className="flex-1 flex items-center gap-2 border border-gray-600 focus-within:border-black rounded-full px-3.5 py-1.5 bg-white transition-all">
              <Search className="w-4 h-4 text-muted-foreground/80 shrink-0" />
              <input
                ref={inputRef}
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari..."
                className="flex-1 bg-transparent text-xs font-medium text-foreground focus:outline-none placeholder:text-muted-foreground/60"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={handleResetInput}
                  className="text-muted-foreground/60 hover:text-foreground shrink-0"
                >
                  <XCircle className="w-4 h-4 fill-muted-foreground/30 text-white" />
                </button>
              )}
              <button
                type="submit"
                className="text-xs font-bold text-foreground pl-1 hover:text-[#00AA5B] transition-colors shrink-0"
              >
                Cari
              </button>
            </div>

            {isSubmitted && (
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" className="p-1.5 text-muted-foreground hover:text-foreground">
                  <ShoppingBag className="w-4.5 h-4.5" />
                </button>
                <button type="button" className="p-1.5 text-muted-foreground hover:text-foreground">
                  <Menu className="w-4.5 h-4.5" />
                </button>
              </div>
            )}
          </form>

          {/* If Submitted: Tabs for Produk & Toko */}
          {isSubmitted && (
            <div className="flex border-b border-border bg-white text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab("produk")}
                className={cn(
                  "flex-1 py-3 text-center border-b-2 transition-colors",
                  activeTab === "produk"
                    ? "border-[#00AA5B] text-[#00AA5B]"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                Produk
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("toko")}
                className={cn(
                  "flex-1 py-3 text-center border-b-2 transition-colors",
                  activeTab === "toko"
                    ? "border-[#00AA5B] text-[#00AA5B]"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                Toko
              </button>
            </div>
          )}

          {/* Content Body */}
          <div className="flex-1 overflow-y-auto bg-muted/10">
            {!isSubmitted ? (
              /* Live Autocomplete Suggestions List */
              <div className="p-2 sm:p-4 space-y-1 bg-white">
                {suggestions.length > 0 ? (
                  <div className="space-y-0.5">
                    {suggestions.map((item, idx) => {
                      if (item.suggestionType === "shop") {
                        return (
                          <Link
                            key={`shop-${item.id}-${idx}`}
                            href={`/${item.slug}`}
                            onClick={() => setShowSearchOverlay(false)}
                            className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-muted/40 transition-colors group cursor-pointer"
                          >
                            <Avatar className="h-9 w-9 rounded-full border border-border/70 shrink-0">
                              {item.logo && <AvatarImage src={item.logo} alt={item.name} />}
                              <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-black">
                                {item.name.substring(0, 1)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs sm:text-sm font-bold text-foreground group-hover:text-[#00AA5B] truncate">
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
                              <div className="flex items-center gap-1 text-[10px] sm:text-xs font-medium text-muted-foreground">
                                <span>Toko</span>
                                <span className="opacity-40">•</span>
                                <div className="flex items-center gap-0.5 text-[#FFC400]">
                                  <Star
                                    className={cn(
                                      "w-3 h-3",
                                      Number(item.ratingAvg || 0) > 0
                                        ? "fill-[#FFC400]"
                                        : "text-slate-300 fill-slate-200"
                                    )}
                                  />
                                  <span className="text-foreground font-bold text-[10px] sm:text-xs">
                                    {Number(item.ratingAvg || 0) > 0
                                      ? Number(item.ratingAvg).toFixed(1)
                                      : "Baru"}
                                  </span>
                                  {Number(item.totalReviews || 0) > 0 && (
                                    <span className="text-muted-foreground text-[10px] font-normal">
                                      ({item.totalReviews})
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </Link>
                        );
                      }

                      return (
                        <Link
                          key={`prod-${item.id}-${idx}`}
                          href={`/${item.shopSlug || 'marketpoint'}/${item.slug || item.id}`}
                          onClick={() => setShowSearchOverlay(false)}
                          className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-muted/40 transition-colors group cursor-pointer"
                        >
                          <Search className="w-4 h-4 text-muted-foreground shrink-0 group-hover:text-[#00AA5B]" />
                          <span className="text-xs sm:text-sm font-semibold text-foreground truncate group-hover:text-[#00AA5B]">
                            {item.title}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                ) : searchQuery.trim().length > 0 ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    Tidak ada hasil rekomendasi untuk &quot;<span className="font-bold text-foreground">{searchQuery}</span>&quot;. Tekan <span className="font-bold text-[#00AA5B]">Cari</span> untuk melihat hasil lengkap.
                  </div>
                ) : (
                  <div className="p-4 text-xs font-semibold text-muted-foreground">
                    Ketik nama produk untuk mulai mencari...
                  </div>
                )}
              </div>
            ) : activeTab === "produk" ? (
              /* Tab Produk Results View */
              <div className="p-3 sm:p-4 space-y-4">
                {productResults.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {productResults.map((product: any) => {
                      const imageUrl = product.images && product.images.length > 0 ? product.images[0].imageUrl : "https://cdn.marketpoint.id/marketpoint.png";
                      const price = Number(product.price || 0);
                      const discountPrice = product.discountPrice ? Number(product.discountPrice) : null;
                      const discountPercent = discountPrice && discountPrice > price
                        ? `${Math.round(((discountPrice - price) / discountPrice) * 100)}%`
                        : null;
                      const rating = Number(product.ratingAvg || 0) > 0 ? Number(product.ratingAvg).toFixed(1) : "0.0";
                      const soldText = product.salesCount ? `${product.salesCount} terjual` : "0 terjual";

                      const shopName = typeof product.shopName === "string"
                        ? product.shopName
                        : (product.shopName && typeof product.shopName === "object" ? (product.shopName.name || product.shopName.shopName || "Toko Seller") : "Toko Seller");
                      const shopLogoUrl = typeof product.shopLogoUrl === "string" ? product.shopLogoUrl : "";
                      const isVerified = Boolean(product.shopIsVerified);
                      const isOfficial = Boolean(product.shopIsOfficial);
                      const shopCity = typeof product.shopCity === "string"
                        ? product.shopCity
                        : (product.shopCity && typeof product.shopCity === "object" ? (product.shopCity.city || product.shopCity.province || "") : "");

                      return (
                        <Link
                          key={product.id}
                          href={`/${product.shopSlug || 'marketpoint'}/${product.slug || product.id}`}
                          onClick={() => setShowSearchOverlay(false)}
                        >
                          <Card className="group border-border/70 shadow-2xs rounded-xl overflow-hidden bg-card hover:shadow-md transition-all duration-300 flex flex-col cursor-pointer border-[1px] h-full">
                            <CardContent className="p-0 flex flex-col h-full">
                              <div className="relative aspect-square w-full bg-muted/20 overflow-hidden">
                                <Image
                                  src={imageUrl}
                                  alt={product.title}
                                  fill
                                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                                />
                                {discountPercent && (
                                  <div className="absolute top-1.5 left-1.5 bg-[#FF5E5E] text-white text-[8px] sm:text-[9px] font-bold px-1.5 py-0.5 rounded-xs shadow-xs">
                                    {discountPercent}
                                  </div>
                                )}
                              </div>

                              <div className="p-2 sm:p-2.5 md:p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                                <div className="space-y-1">
                                  <h4 className="text-[11px] sm:text-xs font-medium text-foreground line-clamp-2 leading-snug group-hover:text-[#00AA5B] transition-colors">
                                    {product.title}
                                  </h4>
                                  <div className="flex flex-col gap-0.5">
                                    <div className="flex items-center gap-1">
                                      <span className="text-[#000000] text-xs sm:text-sm font-bold">
                                        Rp {price.toLocaleString('id-ID')}
                                      </span>
                                    </div>
                                    {discountPrice && discountPrice > price && (
                                      <p className="text-[9px] sm:text-[10px] text-muted-foreground line-through opacity-60">
                                        Rp {discountPrice.toLocaleString('id-ID')}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <div className="flex items-center gap-1">
                                    <Star className={cn("w-2.5 h-2.5 sm:w-3 sm:h-3", Number(rating) > 0 ? "text-[#FFC400] fill-[#FFC400]" : "text-slate-300 fill-slate-200")} />
                                    <span className="text-[10px] sm:text-[11px] font-medium text-muted-foreground">
                                      {rating} <span className="opacity-40">|</span> {soldText}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <div className="flex items-center gap-1 min-w-0">
                                      {shopLogoUrl ? (
                                        /* eslint-disable-next-line @next/next/no-img-element */
                                        <img
                                          src={shopLogoUrl}
                                          alt={String(shopName)}
                                          className="w-[18px] h-[18px] rounded-md object-cover shrink-0 border border-border/80"
                                        />
                                      ) : (
                                        <div className="w-[18px] h-[18px] bg-[#00AA5B] rounded-xs flex items-center justify-center shrink-0">
                                          <Store className="w-2.5 h-2.5 text-white" />
                                        </div>
                                      )}
                                      <span className="text-[10px] sm:text-[11px] font-medium text-muted-foreground truncate max-w-[70px] sm:max-w-[90px]">
                                        {String(shopName)}
                                      </span>
                                      <div className="flex items-center gap-0.5 shrink-0">
                                        {isVerified && (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src="/assets/badge/verified.png?v=3"
                                            alt="Verified"
                                            className="w-[17px] h-[17px] object-contain shrink-0"
                                          />
                                        )}
                                        {isOfficial && (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src="/assets/badge/officials.png"
                                            alt="Official"
                                            className="w-[17px] h-[17px] object-contain shrink-0"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  /* Tokopedia Empty State for Produk (Reference Image 2) */
                  <div className="py-16 px-4 flex flex-col items-center justify-center text-center space-y-4 bg-white rounded-2xl border border-border/60 my-4 shadow-xs">
                    <div className="relative w-44 h-44 sm:w-56 sm:h-56 mx-auto drop-shadow-sm">
                      <Image
                        src="/assets/img/product.png"
                        alt="Oops, produknya nggak ketemu"
                        fill
                        className="object-contain"
                        sizes="(max-width: 640px) 176px, 224px"
                      />
                    </div>
                    <div className="space-y-1 max-w-xs">
                      <h3 className="text-base font-black text-foreground">
                        Oops, produknya nggak ketemu
                      </h3>
                      <p className="text-xs font-medium text-muted-foreground">
                        Coba kata kunci lain
                      </p>
                    </div>
                    <Button
                      onClick={handleResetInput}
                      className="bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold rounded-xl text-xs h-10 px-8 shadow-sm transition-transform active:scale-95"
                    >
                      Ganti Kata Kunci
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              /* Tab Toko Results View */
              <div className="p-3 sm:p-4 space-y-3">
                {shopResults.length > 0 ? (
                  shopResults.map((shop: any) => (
                    <Card key={shop.id} className="border-border/70 bg-white rounded-2xl overflow-hidden shadow-2xs p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-10 w-10 rounded-xl border border-border/80 shrink-0">
                            <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-sm font-black">
                              {shop.name.substring(0, 1)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-foreground truncate">{shop.name}</span>
                              {shop.isVerified && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src="/assets/badge/verified.png?v=3" alt="Verified" className="w-3.5 h-3.5 object-contain shrink-0" />
                              )}
                              {shop.isOfficial && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src="/assets/badge/officials.png" alt="Official Store" className="w-3.5 h-3.5 object-contain shrink-0" />
                              )}
                            </div>
                            <div className="flex items-center gap-1 mt-0.5">
                              <Star className={cn("w-3 h-3 shrink-0", Number(shop.ratingAvg || shop.rating || 0) > 0 ? "text-[#FFC400] fill-[#FFC400]" : "text-slate-300 fill-slate-200")} />
                              <span className="text-[10px] font-bold text-foreground">
                                {Number(shop.ratingAvg || shop.rating || 0) > 0 ? Number(shop.ratingAvg || shop.rating).toFixed(1) : "0.0"}
                              </span>
                              <span className="text-[9px] font-medium text-muted-foreground/70">
                                ({shop.totalReviews || shop.reviewsCount || 0} ulasan)
                              </span>
                            </div>
                          </div>
                        </div>
                        <Button asChild size="sm" className="bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold text-xs h-8 px-4 rounded-xl shrink-0">
                          <Link href={`/${shop.slug}`} onClick={() => setShowSearchOverlay(false)}>Lihat Toko</Link>
                        </Button>
                      </div>
                    </Card>
                  ))
                ) : (
                  /* Tokopedia Empty State for Toko (Reference Image 2) */
                  <div className="py-16 px-4 flex flex-col items-center justify-center text-center space-y-4 bg-white rounded-2xl border border-border/60 my-4 shadow-xs">
                    <div className="relative w-44 h-44 sm:w-56 sm:h-56 mx-auto drop-shadow-sm">
                      <Image
                        src="/assets/img/shop.png"
                        alt="Oops, tokonya nggak ketemu"
                        fill
                        className="object-contain"
                        sizes="(max-width: 640px) 176px, 224px"
                      />
                    </div>
                    <div className="space-y-1 max-w-xs">
                      <h3 className="text-base font-black text-foreground">
                        Oops, tokonya nggak ketemu
                      </h3>
                      <p className="text-xs font-medium text-muted-foreground">
                        Coba kata kunci lain
                      </p>
                    </div>
                    <Button
                      onClick={handleResetInput}
                      className="bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold rounded-xl text-xs h-10 px-8 shadow-sm transition-transform active:scale-95"
                    >
                      Ganti Kata Kunci
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
