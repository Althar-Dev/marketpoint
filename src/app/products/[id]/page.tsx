"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useRouter, notFound } from "next/navigation";
import { useFirestore, useDoc, useMemoFirebase, useUser } from "@/firebase";
import { doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Star,
  ShoppingBag,
  Share2,
  Heart,
  MessageCircle,
  Store,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Package,
  Info,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Key,
  Repeat,
  ExternalLink,
  Loader2,
  Check,
  Layers,
  ArrowLeft,
  Plus,
  Minus,
  ThumbsUp,
  CornerDownRight,
  X,
  Flame,
  Clock,
  Zap,
  ShoppingCart,
  Ticket,
  Copy
} from "lucide-react";
import { ProductChatModal } from "@/components/product-chat-modal";
import { ProductGrid } from "@/components/product-grid";
import { LazyViewportSection } from "@/components/lazy-viewport-section";
import { RestockAlertButton } from "@/components/restock-alert-button";
import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import {
  getProductActiveFlashSale,
  getProductFlashSaleVariantMap,
  isVoucherApplicableToProductVariant,
  formatCountdown,
} from "@/lib/flash-sale";
import { rankProductsSmart, recordProductInterest } from "@/lib/product-ranking";
import { addCartItem } from "@/lib/cart";
import { useCurrency } from "@/lib/locale-currency";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetClose,
} from "@/components/ui/sheet";

function formatDate(dateStr: string | Date | undefined): string {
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

export default function ProductDetailPage() {
  const params = useParams();
  const id = ((params?.productSlug as string) || (params?.id as string)) || "";
  const router = useRouter();
  const db = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const { currency, formatPrice } = useCurrency();

  // Current user's Firestore profile
  const userDocRef = useMemoFirebase(() => (!user ? null : doc(db, "users", user.uid)), [db, user]);
  const { data: userData } = useDoc(userDocRef);

  const [mounted, setMounted] = useState(false);
  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);
  const [copied, setCopied] = useState(false);
  const [copiedVoucherCode, setCopiedVoucherCode] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<any>(null);
  const [shopProductsCount, setShopProductsCount] = useState<number | null>(null);
  const [shopTotalSold, setShopTotalSold] = useState<number>(0);
  const [shopRatingAvg, setShopRatingAvg] = useState<number>(0);
  const [reviewSort, setReviewSort] = useState("newest");
  const [currentPage, setCurrentPage] = useState(1);
  const [showReplyMap, setShowReplyMap] = useState<Record<string, boolean>>({});
  const [showMobileSheet, setShowMobileSheet] = useState(false);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [isDescOverflowing, setIsDescOverflowing] = useState(false);
  const descContentRef = useRef<HTMLDivElement>(null);
  const [otherShopProducts, setOtherShopProducts] = useState<any[]>([]);
  const [recommendedProducts, setRecommendedProducts] = useState<any[]>([]);
  const [loadingRecommended, setLoadingRecommended] = useState(false);
  const recommendedFetchedRef = useRef(false);
  const [rankingSeed] = useState<number>(() => Math.floor(Math.random() * 1_000_000_000));

  useEffect(() => {
    setIsDescExpanded(false);
    const checkOverflow = () => {
      if (!descContentRef.current) return;
      setIsDescOverflowing(descContentRef.current.scrollHeight > 200);
    };
    const timer = setTimeout(checkOverflow, 50);
    window.addEventListener("resize", checkOverflow);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", checkOverflow);
    };
  }, [product?.id, product?.description, product?.shortDescription]);

  // Real PostgreSQL Reviews & Rating stats
  const [realReviews, setRealReviews] = useState<any[]>([]);
  const [reviewStats, setReviewStats] = useState<{
    ratingAvg: number;
    totalReviews: number;
    starCounts: { 5: number; 4: number; 3: number; 2: number; 1: number };
  }>({
    ratingAvg: 5.0,
    totalReviews: 0,
    starCounts: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  });
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [starFilter, setStarFilter] = useState<number | "all">("all");

  const fetchRealReviews = async () => {
    if (!product?.id) return;
    try {
      setLoadingReviews(true);
      const sortBy = reviewSort === "lowest" ? "lowest" : reviewSort === "highest" ? "highest" : "newest";
      let url = `/api/reviews?productId=${encodeURIComponent(product.id)}&sortBy=${sortBy}`;
      if (typeof starFilter === "number") {
        url += `&star=${starFilter}`;
      }
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setRealReviews(data.reviews || []);
        if (data.stats) {
          setReviewStats(data.stats);
        }
      }
    } catch (err) {
      console.warn("Gagal memuat ulasan produk:", err);
    } finally {
      setLoadingReviews(false);
    }
  };

  useEffect(() => {
    if (product?.id) {
      fetchRealReviews();
    }
  }, [product?.id, reviewSort, starFilter]);


  // Real-time tick for Flash Sale countdown
  const [nowTime, setNowTime] = useState<number>(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const imageSliderRef = useRef<HTMLDivElement>(null);
  const desktopSidebarRef = useRef<HTMLDivElement>(null);
  const [isSidebarSticky, setIsSidebarSticky] = useState(false);

  useEffect(() => {
    const checkSticky = () => {
      if (!desktopSidebarRef.current) return;
      const top = desktopSidebarRef.current.getBoundingClientRect().top;
      setIsSidebarSticky(top <= 98);
    };
    checkSticky();
    window.addEventListener("scroll", checkSticky, { passive: true });
    window.addEventListener("resize", checkSticky, { passive: true });
    return () => {
      window.removeEventListener("scroll", checkSticky);
      window.removeEventListener("resize", checkSticky);
    };
  }, []);

  const handleImageScroll = () => {
    if (imageSliderRef.current) {
      const width = imageSliderRef.current.clientWidth;
      if (width > 0) {
        const index = Math.round(imageSliderRef.current.scrollLeft / width);
        if (index >= 0 && index < (product?.images?.length || 1)) {
          setActiveImage(index);
        }
      }
    }
  };

  const scrollToImage = (idx: number) => {
    setActiveImage(idx);
    if (imageSliderRef.current) {
      const width = imageSliderRef.current.clientWidth;
      imageSliderRef.current.scrollTo({
        left: idx * width,
        behavior: "smooth"
      });
    }
  };

  const toggleReply = (revId: string) => {
    setShowReplyMap((prev) => ({ ...prev, [revId]: !prev[revId] }));
  };

  useEffect(() => {
    if (product?.categoryId || product?.categoryName) {
      recordProductInterest({
        categoryId: product.categoryId,
        categoryName: product.categoryName,
      });
    }
  }, [product?.categoryId, product?.categoryName]);

  useEffect(() => {
    if (product?.shopId) {
      let productsSoldSum = 0;
      fetch(`/api/products?shopId=${encodeURIComponent(product.shopId)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success && Array.isArray(data.products)) {
            setShopProductsCount(data.products.length);
            productsSoldSum = data.products.reduce(
              (acc: number, p: any) =>
                acc + Number(p.soldCount ?? p.sold_count ?? p.sold ?? 0),
              0
            );
            setShopTotalSold((prev) => Math.max(prev, productsSoldSum));
            const filtered = rankProductsSmart(
              data.products.filter((p: any) => p.id !== product.id && p.id !== id),
              {
                seed: rankingSeed,
                sponsoredStep: 4,
                diversifyShops: false,
              }
            );
            setOtherShopProducts(filtered.slice(0, 12));
          }
        })
        .catch(() => { });

      // Fetch real-time shop rating from PostgreSQL reviews
      fetch(`/api/reviews?shopId=${encodeURIComponent(product.shopId)}&limit=1`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.success && data?.stats && Number(data.stats.ratingAvg) > 0) {
            setShopRatingAvg(Number(data.stats.ratingAvg));
          }
        })
        .catch(() => { });

      // Fetch real-time completed sales count for shop
      const statsParams = new URLSearchParams({ shopId: product.shopId });
      if (product.shopSlug) statsParams.set("slug", product.shopSlug);
      fetch(`/api/shops/stats?${statsParams.toString()}`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.success && data?.stats) {
            const completed = Number(data.stats.completedAll || 0);
            setShopTotalSold((prev) => Math.max(prev, completed, productsSoldSum));
          }
        })
        .catch(() => { });
    }
  }, [product?.shopId, product?.shopSlug, product?.id, id]);

  useEffect(() => {
    setMounted(true);
    if (id) {
      fetchProduct();
    }
  }, [id]);

  // Real-time stock & sales sync every 20s + on tab focus (preserves selected variant)
  useEffect(() => {
    if (!id) return;
    let active = true;
    const refreshLiveStock = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`/api/products?id=${id}`, { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!data?.product || !active) return;
        const fresh = data.product;
        setProduct((prev: any) =>
          prev
            ? {
                ...prev,
                stockCount: fresh.stockCount,
                salesCount: fresh.salesCount,
                soldCount: fresh.soldCount,
                sold: fresh.sold,
                attributes: fresh.attributes ?? prev.attributes,
              }
            : fresh
        );
        if (Array.isArray(fresh.attributes?.variants)) {
          setSelectedVariant((prevVar: any) => {
            if (!prevVar) return prevVar;
            const match = fresh.attributes.variants.find(
              (v: any) =>
                String(v?.name || "").trim().toLowerCase() ===
                String(prevVar?.name || "").trim().toLowerCase()
            );
            return match || prevVar;
          });
        }
      } catch {
        // Silent background refresh
      }
    };

    const interval = setInterval(refreshLiveStock, 20000);
    window.addEventListener("focus", refreshLiveStock);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("focus", refreshLiveStock);
    };
  }, [id]);

  const fetchProduct = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/products?id=${id}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.product) {
        setProduct(data.product);
        if (data.product.attributes?.variants && data.product.attributes.variants.length > 0) {
          const urlVariant =
            typeof window !== "undefined"
              ? new URLSearchParams(window.location.search).get("variant")
              : null;
          const matchedVariant = urlVariant
            ? data.product.attributes.variants.find(
                (v: any) =>
                  String(v?.name || "").trim().toLowerCase() ===
                  urlVariant.trim().toLowerCase()
              )
            : null;
          setSelectedVariant(matchedVariant || data.product.attributes.variants[0]);
        }
      } else {
        toast({
          variant: "destructive",
          title: "Produk tidak ditemukan",
          description: "Maaf, produk ini mungkin telah dihapus atau tidak tersedia."
        });
      }
    } catch (err) {
      console.error("Gagal mengambil detail produk:", err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch shop info based on ownerId (stored as shopId in product)
  const shopRef = useMemoFirebase(() => {
    if (!product?.shopId) return null;
    return doc(db, "shops", product.shopId);
  }, [db, product?.shopId]);

  const { data: shop } = useDoc(shopRef);

  const activeFlashSale = useMemo(() => {
    if (!product?.id || !shop?.flashSales) return null;
    const base = getProductActiveFlashSale(
      product.id,
      shop.flashSales,
      nowTime,
      selectedVariant?.name || null
    );
    if (!base) return null;

    const startMs = new Date(base.session.startTime).getTime();
    const endMs = base.endTimeMs;
    const pgSessionSold = Array.isArray(product.soldTransactions)
      ? product.soldTransactions.reduce((acc: number, t: any) => {
        const ts = new Date(t.createdAt).getTime();
        if (!isNaN(ts) && ts >= startMs && ts <= endMs) {
          if (
            base.variantName &&
            t.variant &&
            String(t.variant).trim().toLowerCase() !== String(base.variantName).trim().toLowerCase()
          ) {
            return acc;
          }
          return acc + Math.max(1, Number(t.quantity || 1));
        }
        return acc;
      }, 0)
      : 0;

    const realSold = Math.min(base.quota || 0, Math.max(base.sold || 0, pgSessionSold));
    const realRemaining = Math.max(0, (base.quota || 0) - realSold);

    return {
      ...base,
      sold: realSold,
      remainingQuota: realRemaining,
    };
  }, [product?.id, product?.soldTransactions, shop?.flashSales, nowTime, selectedVariant?.name]);

  const flashSaleVariantMap = useMemo(
    () => getProductFlashSaleVariantMap(product?.id || "", shop?.flashSales, nowTime),
    [product?.id, shop?.flashSales, nowTime]
  );

  const isVerified = Boolean(
    shop?.verified ||
    shop?.isVerified ||
    shop?.is_verified ||
    shop?.subscription?.planId === "pro" ||
    shop?.subscription?.planId === "prime" ||
    shop?.subscription?.planId === "admin"
  );
  const isOfficial = Boolean(
    shop?.official ||
    shop?.isOfficial ||
    shop?.is_official ||
    shop?.subscription?.planId === "prime" ||
    shop?.subscription?.planId === "admin" ||
    shop?.slug === "marketpoint" ||
    shop?.id === "marketpoint"
  );

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const shareData = {
      title: product?.title || "Produk di MarketPointID",
      text: `Lihat ${product?.title || "produk"} di MarketPointID!`,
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
      setCopied(true);
      toast({
        title: "Link Produk Disalin",
        description: "Alamat URL produk telah disalin ke clipboard.",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal Menyalin",
        description: "Tidak dapat menyalin tautan.",
      });
    }
  };

  const [isChatModalOpen, setIsChatModalOpen] = useState(false);

  const handleContactSeller = () => {
    const shopSlug = shop?.slug || product?.shopId || "shop";
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      router.push(`/chat/${shopSlug}?productId=${product.id}`);
    } else {
      setIsChatModalOpen(true);
    }
  };

  const [isWishlisted, setIsWishlisted] = useState(false);

  // Periksa status wishlist dari database Firestore
  useEffect(() => {
    if (!user || !product?.id || !db) return;
    const wishRef = doc(db, "users", user.uid, "wishlist", String(product.id));
    getDoc(wishRef)
      .then((snap) => {
        setIsWishlisted(snap.exists());
      })
      .catch((err) => console.error("Error checking wishlist status:", err));
  }, [user, product?.id, db]);

  const handleAddToCart = () => {
    if (!product) return;

    const pOwn = Boolean(
      user?.uid &&
        (user.uid === product.sellerId ||
          user.uid === product.shopId ||
          user.uid === shop?.ownerId ||
          user.uid === shop?.id)
    );
    if (pOwn) {
      toast({
        variant: "destructive",
        title: "Tidak Dapat Ditambahkan",
        description: "Anda tidak dapat memasukkan produk milik toko sendiri ke keranjang.",
      });
      return;
    }

    const vStock =
      selectedVariant &&
      (selectedVariant.stockCount !== undefined || selectedVariant.stock !== undefined)
        ? Number(selectedVariant.stockCount ?? selectedVariant.stock ?? 0)
        : null;
    const effStock = vStock !== null ? vStock : Number(product.stockCount || 0);
    const effStockType: "REUSABLE" | "SINGLE_USE" =
      product.stockType === "REUSABLE" ? "REUSABLE" : "SINGLE_USE";

    if (effStockType !== "REUSABLE" && effStock <= 0) {
      toast({
        variant: "destructive",
        title: "Stok Habis",
        description: "Varian produk ini sedang habis stok.",
      });
      return;
    }

    const vBasePrice = selectedVariant
      ? Number(selectedVariant.price || product.price || 0)
      : Number(product.price || 0);
    const effOrigPrice = activeFlashSale
      ? selectedVariant
        ? vBasePrice
        : activeFlashSale.originalPrice
      : product.discountPrice
      ? Number(product.discountPrice)
      : null;
    const effCurrentPrice = activeFlashSale
      ? selectedVariant
        ? Math.max(100, Math.round(vBasePrice * (1 - activeFlashSale.discountPercentage / 100)))
        : activeFlashSale.discountPrice
      : vBasePrice;

    const thumbUrl =
      product.images?.[0]?.imageUrl || "/assets/img/icon.png";

    addCartItem(
      {
        productId: String(product.id),
        title: product.title || "Produk Digital",
        slug: product.slug || String(product.id),
        imageUrl: thumbUrl,
        price: effCurrentPrice,
        originalPrice: effOrigPrice && effOrigPrice > effCurrentPrice ? effOrigPrice : null,
        quantity,
        variantName: selectedVariant?.name || "",
        stockType: effStockType,
        stockCount: effStockType === "REUSABLE" ? 9999 : effStock,
        shopId: String(product.shopId || shop?.id || ""),
        shopName:
          typeof product.shopName === "string"
            ? product.shopName
            : shop?.name || shop?.shopName || "MarketPointID",
        shopSlug: shop?.slug || product.shopSlug || "marketpoint",
        shopLogoUrl: typeof shop?.logoUrl === "string" ? shop.logoUrl : "",
        shopIsVerified: Boolean(isVerified),
        shopIsOfficial: Boolean(isOfficial),
      },
      { userId: user?.uid, db }
    );

    toast({
      title: "Ditambahkan ke Keranjang",
      description: `${quantity}x "${product.title || "Produk"}"${selectedVariant?.name ? ` (${selectedVariant.name})` : ""} berhasil masuk ke keranjang.`,
      action: (
        <ToastAction altText="Lihat Keranjang" onClick={() => router.push("/cart")}>
          Lihat
        </ToastAction>
      ),
    });
  };

  const handleToggleWishlist = async () => {
    if (!product) return;
    if (!user) {
      toast({
        title: "Perlu Masuk",
        description: "Silakan masuk terlebih dahulu untuk menyimpan produk ke wishlist.",
      });
      router.push(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }

    const wishDocRef = doc(db, "users", user.uid, "wishlist", String(product.id));
    try {
      if (isWishlisted) {
        await deleteDoc(wishDocRef);
        setIsWishlisted(false);
        toast({
          title: "Dihapus dari Wishlist",
          description: `"${product.title}" dihapus dari wishlist.`,
        });
      } else {
        await setDoc(wishDocRef, {
          id: String(product.id),
          productId: String(product.id),
          title: product.title,
          slug: product.slug || String(product.id),
          price: Number(product.price || 0),
          discountPrice: product.discountPrice ? Number(product.discountPrice) : null,
          images: product.images || (images && images.length > 0 ? [{ imageUrl: images[0].imageUrl }] : []),
          ratingAvg: Number(product.ratingAvg || 0),
          salesCount: product.salesCount ? `${product.salesCount} terjual` : "0 terjual",
          shopName: typeof product.shopName === "string" ? product.shopName : (shop?.name || "MarketPointID"),
          shopSlug: shop?.slug || "marketpoint",
          shopLogoUrl: typeof shop?.logoUrl === "string" ? shop.logoUrl : "",
          shopIsOfficial: Boolean(isOfficial),
          shopIsVerified: Boolean(isVerified),
          addedAt: new Date().toISOString(),
        });
        setIsWishlisted(true);
        toast({
          title: "Ditambahkan ke Wishlist",
          description: `"${product.title}" berhasil disimpan ke wishlist Anda.`,
        });
      }
    } catch (err: any) {
      console.error("Error toggling wishlist:", err);
      toast({
        variant: "destructive",
        title: "Gagal Memperbarui",
        description: err.message || "Terjadi kesalahan saat memproses wishlist.",
      });
    }
  };

  const handleBuyNow = () => {
    toast({
      title: "Memproses Pesanan",
      description: "Mengarahkan Anda ke halaman checkout pembayaran..."
    });
    const variantParam = selectedVariant?.name ? `&variant=${encodeURIComponent(selectedVariant.name)}` : '';
    router.push(`/checkout?productId=${id}&quantity=${quantity}${variantParam}`);
  };

  // Compute active eligible vouchers for this product + selected variant from shop.vouchers
  const eligibleVouchers = useMemo(() => {
    const rawVouchers = Array.isArray(shop?.vouchers) ? shop.vouchers : [];
    if (!product?.id || rawVouchers.length === 0) return [];
    return rawVouchers.filter((v: any) => {
      if (!v || v.status !== "ACTIVE") return false;
      if (v.expiry) {
        const expStr = String(v.expiry);
        const expMs = expStr.includes("T")
          ? new Date(expStr).getTime()
          : new Date(`${expStr}T23:59:59`).getTime();
        if (!isNaN(expMs) && expMs < nowTime) return false;
      }
      if (!isVoucherApplicableToProductVariant(v, product.id, selectedVariant?.name || null)) {
        return false;
      }
      return Number(v.value) > 0 && Boolean(v.code);
    });
  }, [shop?.vouchers, product?.id, selectedVariant?.name, nowTime]);

  const handleCopyVoucher = (code: string) => {
    try {
      navigator.clipboard.writeText(code);
      setCopiedVoucherCode(code);
      toast({
        title: "Kode Voucher Disalin",
        description: `Gunakan kode "${code}" saat checkout untuk mendapatkan potongan harga.`,
      });
      setTimeout(() => {
        setCopiedVoucherCode((prev) => (prev === code ? null : prev));
      }, 2500);
    } catch { }
  };

  // Sinkronkan title tab browser secara real-time saat produk & nama toko sudah termuat
  useEffect(() => {
    if (product?.title) {
      const shopTitle = shop?.name || shop?.shopName || product?.shopName;
      document.title = shopTitle
        ? `Jual ${product.title} - ${shopTitle} | MarketPointID`
        : `Jual ${product.title} | MarketPointID`;
    }
  }, [product?.title, shop?.name, shop?.shopName, product?.shopName]);

  if (!mounted || loading) {
    return (
      <main className="max-w-screen-xl mx-auto px-3.5 sm:px-6 pt-14 lg:pt-20 pb-28 lg:pb-16">
        {/* Breadcrumb Skeleton */}
        <div className="hidden sm:flex items-center gap-2 py-3">
          <Skeleton className="h-3 w-16 rounded-md" />
          <Skeleton className="h-3 w-3 rounded-full" />
          <Skeleton className="h-3 w-20 rounded-md" />
          <Skeleton className="h-3 w-3 rounded-full" />
          <Skeleton className="h-3 w-32 rounded-md" />
        </div>

        {/* 3-Column Layout Skeleton Matching Actual Page */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
          {/* Column 1: Image & Shop Info */}
          <div className="lg:col-span-4 space-y-3">
            <Skeleton className="aspect-square -mx-3.5 sm:mx-0 sm:w-full rounded-none sm:rounded-2xl" />
            <div className="flex gap-2 justify-center lg:justify-start">
              {[1, 2].map((i) => (
                <Skeleton key={i} className="w-12 h-12 rounded-lg" />
              ))}
            </div>
            {/* Shop Info Card Skeleton */}
            <div className="border border-border/70 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="w-9 h-9 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-24 rounded-md" />
                    <Skeleton className="h-3 w-16 rounded-md" />
                  </div>
                </div>
                <Skeleton className="h-7 w-12 rounded-lg" />
              </div>
            </div>
          </div>

          {/* Column 2: Product Info & Details */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-6 w-full rounded-md" />
              <Skeleton className="h-6 w-3/4 rounded-md" />
            </div>
            <div className="flex gap-3 items-center">
              <Skeleton className="h-4 w-16 rounded-md" />
              <Skeleton className="h-4 w-16 rounded-md" />
            </div>
            <Skeleton className="h-9 w-32 rounded-md" />

            {/* Varian Selector Skeleton */}
            <div className="pt-3 border-t border-border/60 space-y-2.5">
              <Skeleton className="h-4 w-24 rounded-md" />
              <div className="flex gap-2">
                <Skeleton className="h-8 w-20 rounded-xl" />
                <Skeleton className="h-8 w-20 rounded-xl" />
              </div>
            </div>

            {/* Deskripsi Skeleton */}
            <div className="pt-4 border-t border-border/60 space-y-3">
              <Skeleton className="h-5 w-32 rounded-md" />
              <Skeleton className="h-3.5 w-full rounded-md" />
              <Skeleton className="h-3.5 w-5/6 rounded-md" />
              <Skeleton className="h-3.5 w-4/6 rounded-md" />
            </div>

            {/* Ulasan Pembeli Skeleton */}
            <div className="pt-5 border-t border-border/60 space-y-4">
              <Skeleton className="h-5 w-40 rounded-md" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          </div>

          {/* Column 3: Desktop Purchase Card Skeleton */}
          <div className="hidden lg:block lg:col-span-3">
            <div className="border border-border/80 rounded-2xl p-4 space-y-4 shadow-2xs">
              <Skeleton className="h-4 w-36 rounded-md" />
              <div className="space-y-2 pt-2 border-t border-border/60">
                <Skeleton className="h-3 w-20 rounded-md" />
                <Skeleton className="h-8 w-28 rounded-xl" />
              </div>
              <div className="pt-3 border-t border-border/60 flex justify-between items-center">
                <Skeleton className="h-4 w-16 rounded-md" />
                <Skeleton className="h-6 w-24 rounded-md" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
              <div className="flex justify-around pt-2 border-t border-border/60">
                <Skeleton className="h-6 w-12 rounded-md" />
                <Skeleton className="h-6 w-12 rounded-md" />
                <Skeleton className="h-6 w-12 rounded-md" />
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Bottom Bar Skeleton */}
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-border/60 px-4 py-2.5 flex items-center gap-2">
          <Skeleton className="h-10 w-10 rounded-xl" />
          <Skeleton className="h-10 w-10 rounded-xl" />
          <Skeleton className="h-10 flex-1 rounded-xl" />
          <Skeleton className="h-10 flex-1 rounded-xl" />
        </div>
      </main>
    );
  }

  if (!product) {
    notFound();
  }

  const images = product.images?.length > 0 ? product.images : [{ imageUrl: "https://picsum.photos/seed/placeholder/800/800" }];

  const basePrice = selectedVariant
    ? Number(selectedVariant.price || product.price || 0)
    : Number(product.price || 0);

  const originalPrice = activeFlashSale
    ? (activeFlashSale.variantName ? activeFlashSale.originalPrice : selectedVariant ? basePrice : activeFlashSale.originalPrice)
    : (product.discountPrice ? Number(product.discountPrice) : basePrice);

  const currentPrice = activeFlashSale
    ? (activeFlashSale.variantName
      ? activeFlashSale.discountPrice
      : selectedVariant
      ? Math.max(100, Math.round(basePrice * (1 - (activeFlashSale.discountPercentage / 100))))
      : activeFlashSale.discountPrice)
    : basePrice;

  const hasDiscount = Boolean(activeFlashSale) || originalPrice > currentPrice;
  const discountPercent = activeFlashSale
    ? activeFlashSale.discountPercentage
    : (hasDiscount && originalPrice > 0 ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100) : 0);
  const variantStockCount =
    selectedVariant && (selectedVariant.stockCount !== undefined || selectedVariant.stock !== undefined)
      ? Number(selectedVariant.stockCount ?? selectedVariant.stock ?? 0)
      : null;
  const stockCount = variantStockCount !== null ? variantStockCount : Number(product.stockCount || 0);
  const isOutOfStock = product.stockType !== "REUSABLE" && stockCount <= 0;
  const isOwnProduct = Boolean(
    user?.uid && (
      user.uid === product.sellerId ||
      user.uid === product.shopId ||
      user.uid === shop?.ownerId ||
      user.uid === shop?.id
    )
  );

  return (
    <main className="max-w-screen-xl mx-auto px-3.5 sm:px-6 pt-14 lg:pt-20 pb-28 lg:pb-16">
      {/* Breadcrumb Navigation (Desktop & Tablet) */}
      <nav
        aria-label="Breadcrumb"
        className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 py-3 overflow-x-auto no-scrollbar"
      >
        <Link href="/" className="hover:text-[#00AA5B] transition-colors font-medium shrink-0">
          Beranda
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        <span className="hover:text-[#00AA5B] transition-colors font-medium shrink-0">
          {product.categoryName || "Produk Digital"}
        </span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        <span className="text-slate-800 font-semibold truncate max-w-md">
          {product.title}
        </span>
      </nav>

      {/* 3-Column Tokopedia-Grade Layout: Gallery (4) | Product Detail (5) | Purchase Summary (3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">

        {/* Column 1: Image Gallery & Shop Info (Desktop) */}
        <div className="lg:col-span-4 space-y-3 lg:sticky lg:top-24">
          <div>
            <div className={cn(
              "relative aspect-square -mx-3.5 sm:mx-0 sm:w-full rounded-none sm:rounded-2xl overflow-hidden bg-slate-50 sm:border border-slate-300/90 dark:border-neutral-700 group",
              activeFlashSale ? "border-b-0" : "border-b"
            )}>
              {/* Slideable Image Container for Mobile & Desktop */}
              <div
                ref={imageSliderRef}
                onScroll={handleImageScroll}
                className="flex w-full h-full overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth"
              >
                {images.map((img: any, idx: number) => (
                  <div key={idx} className="relative aspect-square w-full h-full flex-shrink-0 snap-center">
                    <Image
                      src={img.imageUrl || "https://picsum.photos/seed/placeholder/800/800"}
                      alt={`${product.title} ${idx + 1}`}
                      fill
                      className="object-cover"
                      priority={idx === 0}
                    />
                  </div>
                ))}
              </div>

              {/* Discount / Flash Sale Ribbon Badge */}
              {hasDiscount && (
                <div
                  style={{ borderRadius: "0px 10px 10px 0px" }}
                  className={cn(
                    "absolute top-3 left-0 text-white text-[11px] font-extrabold pl-2.5 pr-3 py-1.5 z-10 flex items-center gap-1.5 leading-none tracking-tight",
                    activeFlashSale
                      ? "bg-gradient-to-r from-[#D91656] via-[#FF385C] to-[#FF6B35] shadow-[0_4px_14px_rgba(255,56,92,0.45)]"
                      : "bg-[#FF405C] shadow-[0_4px_12px_rgba(255,64,92,0.38)]"
                  )}
                >
                  {activeFlashSale && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src="/assets/icon/bolt.gif"
                      alt="Flash Sale"
                      className="w-3.5 h-3.5 object-contain shrink-0"
                    />
                  )}
                  <span>Hemat {discountPercent}%</span>
                </div>
              )}

              {/* Image Counter Badge (1 / 3) */}
              {images.length > 1 && (
                <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-xs text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-full z-10 pointer-events-none tabular-nums">
                  {activeImage + 1} / {images.length}
                </div>
              )}

              {/* Previous & Next Chevron Buttons (Desktop Only) */}
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => scrollToImage(Math.max(0, activeImage - 1))}
                    disabled={activeImage === 0}
                    aria-label="Previous Image"
                    className={cn(
                      "absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-800 hidden lg:flex items-center justify-center shadow-md backdrop-blur-xs transition-opacity z-10 cursor-pointer",
                      activeImage === 0 ? "opacity-0 pointer-events-none" : "opacity-0 group-hover:opacity-100"
                    )}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToImage(Math.min(images.length - 1, activeImage + 1))}
                    disabled={activeImage === images.length - 1}
                    aria-label="Next Image"
                    className={cn(
                      "absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-800 hidden lg:flex items-center justify-center shadow-md backdrop-blur-xs transition-opacity z-10 cursor-pointer",
                      activeImage === images.length - 1 ? "opacity-0 pointer-events-none" : "opacity-0 group-hover:opacity-100"
                    )}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {/* Mobile Flash Sale Banner (Full-bleed, no rounded corners, directly below image) */}
            {activeFlashSale && (
              <div className="lg:hidden relative overflow-hidden -mx-3.5 sm:mx-0 sm:w-full rounded-none bg-gradient-to-r from-[#D91656] via-[#FF385C] to-[#FF7A18] px-3.5 py-2.5 text-white">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-amber-300/25 blur-2xl"
                />
                <div className="relative z-10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center font-black italic text-[14px] tracking-wide leading-none uppercase drop-shadow-xs">
                      <span>F</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/assets/icon/bolt.gif"
                        alt="L"
                        className="w-3.5 h-3.5 -mx-0.5 object-contain shrink-0"
                      />
                      <span>ASH</span>
                      <span className="ml-1 font-extrabold not-italic text-amber-200">SALE</span>
                    </span>

                    <div className="inline-flex items-center gap-1.5 bg-black/25 backdrop-blur-sm border border-white/15 px-2.5 py-0.5 rounded-full">
                      <Clock className="w-3 h-3 text-amber-200 shrink-0" />
                      <span className="text-[10px] text-white/85 font-medium">
                        Berakhir dalam
                      </span>
                      <span className="font-mono text-white font-bold text-[11px] tabular-nums tracking-tight">
                        {formatCountdown(Math.max(0, Math.floor((activeFlashSale.endTimeMs - nowTime) / 1000)))}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="w-full bg-black/20 rounded-full h-1.5 overflow-hidden p-[1px]">
                      <div
                        className="bg-gradient-to-r from-amber-200 via-white to-white h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${activeFlashSale.sold > 0
                            ? Math.max(8, Math.min(100, Math.round((activeFlashSale.sold / (activeFlashSale.quota || 1)) * 100)))
                            : 4
                            }%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="inline-flex items-center gap-1 text-white/95">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/assets/icon/fire.gif"
                          alt=""
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                        {activeFlashSale.remainingQuota <= 5
                          ? `Segera habis! Sisa ${activeFlashSale.remainingQuota}`
                          : `Tersedia ${activeFlashSale.remainingQuota} kuota`}
                      </span>
                      <span className="text-white/90 tabular-nums">
                        Terjual {activeFlashSale.sold}/{activeFlashSale.quota}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Thumbnails below slider */}
          {images.length > 1 && (
            <div className="flex gap-2 w-full overflow-x-auto pb-1 no-scrollbar">
              {images.map((img: any, idx: number) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => scrollToImage(idx)}
                  className={cn(
                    "relative aspect-square w-14 sm:w-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer",
                    activeImage === idx
                      ? "border-[#00AA5B] shadow-xs"
                      : "border-transparent opacity-70 hover:opacity-100 hover:border-slate-300"
                  )}
                >
                  <Image src={img.imageUrl} alt={`${product.title} ${idx + 1}`} fill className="object-cover" />
                </button>
              ))}
            </div>
          )}

          {/* Shop Info Card - Desktop Only */}
          <div className="hidden lg:flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-slate-300/90 dark:border-neutral-700">
            <Link
              href={`/${shop?.slug || product?.shopSlug || "marketpoint"}`}
              className="flex items-center gap-3 min-w-0 group flex-1"
            >
              <Avatar className="h-10 w-10 rounded-xl border border-slate-300/90 dark:border-neutral-700 shrink-0">
                <AvatarImage src={shop?.logoUrl} className="object-cover" />
                <AvatarFallback className="rounded-xl bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold">
                  {shop?.name?.substring(0, 1) || "T"}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-[13px] font-bold text-slate-900 group-hover:text-[#00AA5B] transition-colors truncate">
                    {shop?.name || "Toko Seller"}
                  </span>
                  {isVerified && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src="/assets/badge/verified.png?v=3" alt="Verified" className="w-3.5 h-3.5 object-contain shrink-0" />
                  )}
                  {isOfficial && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src="/assets/badge/officials.png" alt="Official" className="w-3.5 h-3.5 object-contain shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                  <span className="inline-flex items-center gap-0.5 font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    <Star className="w-3 h-3 fill-[#FFC400] text-[#FFC400]" />
                    {(() => {
                      const effectiveRating =
                        shopRatingAvg > 0
                          ? shopRatingAvg
                          : reviewStats.totalReviews > 0 && reviewStats.ratingAvg > 0
                            ? reviewStats.ratingAvg
                            : Number(shop?.ratingAvg || shop?.rating || 0);
                      return effectiveRating > 0 ? effectiveRating.toFixed(1) : "0.0";
                    })()}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">•</span>
                  <span className="truncate tabular-nums">
                    {shopProductsCount !== null ? `${shopProductsCount} Produk` : `${shop?.productsCount || shop?.totalProducts || 1} Produk`}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">•</span>
                  <span className="truncate tabular-nums">
                    {Math.max(shopTotalSold, Number(product?.soldCount ?? product?.sold_count ?? product?.sold ?? 0)).toLocaleString("id-ID")} Terjual
                  </span>
                </div>
              </div>
            </Link>

            {(shop?.slug || product?.shopSlug) && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 px-3 rounded-lg text-xs font-semibold border-[#00AA5B] text-[#00AA5B] hover:bg-[#00AA5B]/5 hover:text-[#00AA5B] shrink-0"
              >
                <Link href={`/${shop?.slug || product?.shopSlug}`}>Kunjungi</Link>
              </Button>
            )}
          </div>
        </div>

        {/* Column 2: Product Detail & Description */}
        <div className="lg:col-span-5 min-w-0 space-y-5">
          {/* Top Title, Rating & Price Block */}
          <div className="space-y-3 min-w-0">
            {/* Mobile Pricing (above product title) */}
            <div className="sm:hidden">
              {activeFlashSale ? (
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[#FF385C]">
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="w-4 h-4 shrink-0 self-center"
                      aria-hidden="true"
                    >
                      <path d="M21 5H3a1 1 0 0 0-1 1v4a2 2 0 0 1 0 4v4a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-4a2 2 0 0 1 0-4V6a1 1 0 0 0-1-1ZM9.5 9a1.25 1.25 0 1 1 0 2.5A1.25 1.25 0 0 1 9.5 9Zm5 6a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Zm.53-5.97-5 6a.75.75 0 1 1-1.15-.96l5-6a.75.75 0 1 1 1.15.96Z" />
                    </svg>
                    {currency.code === "IDR" ? (
                      <>
                        <span className="text-[13px] font-extrabold leading-none">Rp</span>
                        <span className="text-[20px] font-extrabold tracking-tight leading-none tabular-nums">
                          {currentPrice.toLocaleString("id-ID")}
                        </span>
                      </>
                    ) : (
                      <span className="text-[20px] font-extrabold tracking-tight leading-none tabular-nums notranslate">
                        {formatPrice(currentPrice)}
                      </span>
                    )}
                  </span>
                  {hasDiscount && (
                    <>
                      <span className="text-[12px] font-medium text-slate-500 dark:text-neutral-400 line-through tabular-nums notranslate">
                        {formatPrice(originalPrice)}
                      </span>
                      <span className="text-[12px] font-extrabold text-[#FF385C] tabular-nums">
                        {discountPercent}%
                      </span>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-[20px] font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums notranslate">
                    {formatPrice(currentPrice)}
                  </span>
                  {hasDiscount && (
                    <>
                      <span className="text-xs text-slate-400 line-through tabular-nums notranslate">
                        {formatPrice(originalPrice)}
                      </span>
                      <span className="text-xs font-extrabold text-[#FF385C] tabular-nums">
                        {discountPercent}%
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            <h1 className="text-lg sm:text-xl lg:text-[22px] font-bold tracking-tight text-slate-900 leading-snug break-words [overflow-wrap:anywhere]">
              {product.title}
            </h1>

            {/* Rating & Sold Row */}
            <div className="flex items-center gap-2.5 text-xs sm:text-[13px] text-slate-600 flex-wrap">
              <span className="font-medium">
                Terjual <strong className="text-slate-900 font-semibold">{product.salesCount || 0}</strong>
              </span>
              <span className="text-slate-300">•</span>
              <div className="inline-flex items-center gap-1">
                <Star
                  className={cn(
                    "w-4 h-4",
                    reviewStats.totalReviews > 0 || Number(product.ratingAvg || 0) > 0
                      ? "text-[#FFC400] fill-[#FFC400]"
                      : "text-slate-300 fill-slate-200"
                  )}
                />
                <strong className="text-slate-900 font-semibold">
                  {reviewStats.totalReviews > 0
                    ? reviewStats.ratingAvg.toFixed(1)
                    : Number(product.ratingAvg || 0) > 0
                      ? Number(product.ratingAvg).toFixed(1)
                      : "0.0"}
                </strong>
                <span className="text-slate-500">({reviewStats.totalReviews} ulasan)</span>
              </div>
              <span className="lg:hidden text-slate-300">•</span>
              <span className="lg:hidden font-medium">
                Stok{" "}
                <strong
                  className={cn(
                    "font-semibold tabular-nums",
                    isOutOfStock ? "text-rose-500" : "text-slate-900"
                  )}
                >
                  {product.stockType === "REUSABLE" ? "Tersedia" : isOutOfStock ? "Habis" : stockCount}
                </strong>
              </span>
            </div>

            {/* Desktop Pricing (Classic 2-row style) */}
            <div className="hidden sm:block pt-1 space-y-1">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums notranslate">
                  {formatPrice(currentPrice)}
                </span>
              </div>
              {hasDiscount && (
                <div className="flex items-center gap-2">
                  <span className="bg-[#FFEAEF] dark:bg-[#FF385C]/15 text-[#FF385C] font-bold text-xs px-1.5 py-0.5 rounded">
                    {discountPercent}%
                  </span>
                  <span className="text-sm text-slate-400 line-through tabular-nums notranslate">
                    {formatPrice(originalPrice)}
                  </span>
                </div>
              )}
            </div>

            {/* Available Vouchers Strip (Sleek Split-Ticket Design) */}
            {eligibleVouchers.length > 0 && (
              <div className="pt-2 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Ticket className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  <span>Voucher Toko Tersedia</span>
                </div>
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
                  {eligibleVouchers.map((v: any, idx: number) => {
                    const isCopied = copiedVoucherCode === v.code;
                    const discountText =
                      v.type === "percentage"
                        ? `Diskon ${v.value}%`
                        : `Potongan Rp${Number(v.value || 0).toLocaleString("id-ID")}`;
                    const subText =
                      v.type === "percentage" && v.maxDiscount
                        ? `s.d Rp${Number(v.maxDiscount).toLocaleString("id-ID")}`
                        : v.minPurchase && Number(v.minPurchase) > 0
                          ? `Min. Rp${Number(v.minPurchase).toLocaleString("id-ID")}`
                          : "Tanpa min. belanja";

                    return (
                      <div
                        key={v.id || v.code || idx}
                        className="relative flex items-stretch rounded-xl border border-orange-200/90 bg-white overflow-hidden shrink-0 min-w-[235px] max-w-[280px] shadow-[0_1px_3px_rgba(249,115,22,0.06)]"
                      >
                        {/* Left Accent Bar */}
                        <div className="w-1.5 bg-gradient-to-b from-orange-500 to-amber-400 shrink-0" />

                        {/* Middle Info */}
                        <div className="flex-1 min-w-0 px-3 py-2 flex flex-col justify-center">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[13px] font-extrabold text-orange-600 leading-tight shrink-0">
                              {discountText}
                            </span>
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200/70 leading-none truncate">
                              {v.code}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1 leading-tight truncate">
                            {subText}
                          </p>
                        </div>

                        {/* Dashed Tear Divider + Copy Action */}
                        <div className="flex items-center border-l border-dashed border-orange-200/90 px-2.5 bg-orange-50/40 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyVoucher(v.code)}
                            className={cn(
                              "h-7 px-2.5 rounded-lg text-[11px] font-bold transition-all inline-flex items-center gap-1 cursor-pointer",
                              isCopied
                                ? "bg-[#00AA5B] text-white"
                                : "bg-orange-500 hover:bg-orange-600 text-white"
                            )}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3 h-3 shrink-0" />
                                <span>Disalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 shrink-0" />
                                <span>Salin</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Trust Micro-Bar */}
            <div className="flex items-center gap-4 pt-2 text-[11.5px] text-slate-600 flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <ShieldCheck className="w-4 h-4 text-[#00AA5B] shrink-0" />
                Proteksi Escrow Aman
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0" />
                Produk Digital Original
              </span>
            </div>
          </div>

          {/* Fitur Varian Produk Selector */}
          {product.attributes?.variants && product.attributes.variants.length > 0 && (
            <>
              <div className="sm:hidden -mx-3.5 h-2 bg-[#F2F4F7] dark:bg-[#171717]" aria-hidden="true" />
              <div className="space-y-3 sm:pt-4 sm:border-t sm:border-dashed sm:border-slate-300 dark:sm:border-neutral-700">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] sm:text-base font-bold text-slate-900">
                    Pilih Varian
                  </h3>
                  <div className="flex items-center gap-2 text-xs sm:text-[13px]">
                    {selectedVariant?.name && (
                      <span className="font-semibold text-[#00AA5B]">
                        {selectedVariant.name}
                      </span>
                    )}
                    <span className="lg:hidden text-slate-300">•</span>
                    <span className="lg:hidden font-medium text-slate-500">
                      Stok:{" "}
                      <strong
                        className={cn(
                          "font-semibold tabular-nums",
                          isOutOfStock ? "text-rose-500" : "text-slate-900"
                        )}
                      >
                        {product.stockType === "REUSABLE" ? "Tersedia" : isOutOfStock ? "Habis" : stockCount}
                      </strong>
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.attributes.variants.map((v: any, idx: number) => {
                    const isSelected = selectedVariant?.name === v.name || (!selectedVariant && idx === 0);
                    const vStock =
                      v.stockCount !== undefined || v.stock !== undefined
                        ? Number(v.stockCount ?? v.stock ?? 0)
                        : null;
                    const isVariantSoldOut = product.stockType !== "REUSABLE" && vStock !== null && vStock <= 0;
                    const isVariantFlashSale =
                      !isVariantSoldOut &&
                      (flashSaleVariantMap.allVariants ||
                        flashSaleVariantMap.variantNames.has(String(v.name || "").trim().toLowerCase()));
                    return (
                      <button
                        key={v.id || idx}
                        type="button"
                        onClick={() => {
                          setSelectedVariant(v);
                          if (product.stockType !== "REUSABLE" && vStock !== null && vStock > 0 && quantity > vStock) {
                            setQuantity(vStock);
                          } else if (product.stockType !== "REUSABLE" && vStock !== null && vStock <= 0) {
                            setQuantity(1);
                          }
                        }}
                        className={cn(
                          "relative overflow-hidden px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer",
                          isVariantFlashSale && "pr-6",
                          isSelected
                            ? "border-[#00AA5B] bg-[#00AA5B]/[0.08] text-[#00AA5B]"
                            : isVariantSoldOut
                              ? "border-slate-300/90 dark:border-neutral-700 bg-slate-50 text-slate-400 hover:border-slate-300"
                              : "border-slate-200 bg-white hover:border-slate-300 text-slate-700 hover:bg-slate-50"
                        )}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span>{v.name}</span>
                        {isVariantSoldOut && (
                          <span className="text-[10px] font-bold text-rose-500">(Habis)</span>
                        )}
                        {isVariantFlashSale && (
                          <span
                            aria-label="Varian Flash Sale"
                            className="pointer-events-none absolute bottom-0 right-0 w-5 h-5"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className="w-full h-full block"
                              aria-hidden="true"
                            >
                              <path d="M24 0 L24 24 L0 24 Z" fill="#FF4D6A" />
                              <text
                                x="16.5"
                                y="19.5"
                                textAnchor="middle"
                                fill="#FFFFFF"
                                fontSize="9.5"
                                fontWeight="800"
                                fontFamily="system-ui, sans-serif"
                              >
                                %
                              </text>
                            </svg>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Shop Info Card - Mobile Only (Clean placement above description) */}
          <div className="sm:hidden -mx-3.5 h-2 bg-[#F2F4F7] dark:bg-[#171717]" aria-hidden="true" />
          <div className="lg:hidden flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-300/90 dark:border-neutral-700">
            <Link
              href={`/${shop?.slug || product?.shopSlug || "marketpoint"}`}
              className="flex items-center gap-3 min-w-0 flex-1"
            >
              <Avatar className="h-10 w-10 rounded-xl border border-slate-300/90 dark:border-neutral-700 shrink-0">
                <AvatarImage src={shop?.logoUrl} className="object-cover" />
                <AvatarFallback className="rounded-xl bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold">
                  {shop?.name?.substring(0, 1) || "T"}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-[13px] font-bold text-slate-900 truncate">
                    {shop?.name || "Toko Seller"}
                  </span>
                  {isVerified && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src="/assets/badge/verified.png?v=3" alt="Verified" className="w-3.5 h-3.5 object-contain shrink-0" />
                  )}
                  {isOfficial && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src="/assets/badge/officials.png" alt="Official" className="w-3.5 h-3.5 object-contain shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                  <span className="inline-flex items-center gap-0.5 font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    <Star className="w-3 h-3 fill-[#FFC400] text-[#FFC400]" />
                    {(() => {
                      const effectiveRating =
                        shopRatingAvg > 0
                          ? shopRatingAvg
                          : reviewStats.totalReviews > 0 && reviewStats.ratingAvg > 0
                            ? reviewStats.ratingAvg
                            : Number(shop?.ratingAvg || shop?.rating || 0);
                      return effectiveRating > 0 ? effectiveRating.toFixed(1) : "0.0";
                    })()}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">•</span>
                  <span className="tabular-nums">
                    {shopProductsCount !== null ? `${shopProductsCount} Produk` : `${shop?.productsCount || shop?.totalProducts || 1} Produk`}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">•</span>
                  <span className="tabular-nums">
                    {Math.max(shopTotalSold, Number(product?.soldCount ?? product?.sold_count ?? product?.sold ?? 0)).toLocaleString("id-ID")} Terjual
                  </span>
                </div>
              </div>
            </Link>

            {(shop?.slug || product?.shopSlug) && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 px-3 rounded-lg text-xs font-semibold border-[#00AA5B] text-[#00AA5B] bg-white hover:bg-[#00AA5B]/5 shrink-0"
              >
                <Link href={`/${shop?.slug || product?.shopSlug}`}>Kunjungi</Link>
              </Button>
            )}
          </div>

          {/* Deskripsi & Ulasan Sections */}
          <div className="sm:hidden -mx-3.5 h-2 bg-[#F2F4F7] dark:bg-[#171717]" aria-hidden="true" />
          <div className="space-y-6 sm:pt-4 sm:border-t sm:border-dashed sm:border-slate-300 dark:sm:border-neutral-700">
            {/* Deskripsi Produk */}
            <div className="space-y-2.5">
              <h3 className="text-[15px] sm:text-base font-bold text-slate-900">
                Deskripsi Produk
              </h3>
              <div className="prose max-w-none text-slate-700 text-sm sm:text-[15px] font-normal leading-relaxed">
                <div className="relative">
                  <div
                    ref={descContentRef}
                    className={cn(
                      "transition-[max-height] duration-300 ease-out overflow-hidden",
                      !isDescExpanded && isDescOverflowing ? "max-h-[196px]" : "max-h-none"
                    )}
                  >
                    {product.description ? (
                      <div
                        className="whitespace-pre-line break-words leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: product.description }}
                      />
                    ) : product.shortDescription ? (
                      <p className="whitespace-pre-line break-words leading-relaxed">{product.shortDescription}</p>
                    ) : (
                      <p className="text-slate-400 italic text-sm">Tidak ada deskripsi rinci untuk produk ini.</p>
                    )}
                  </div>

                  {/* Subtle bottom fade when collapsed */}
                  {!isDescExpanded && isDescOverflowing && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-white via-white/85 to-transparent dark:from-[#0A0A0A] dark:via-[#0A0A0A]/85"
                    />
                  )}
                </div>

                {isDescOverflowing && (
                  <button
                    type="button"
                    onClick={() => setIsDescExpanded((prev) => !prev)}
                    className="mt-2 inline-flex items-center gap-1 text-xs sm:text-[13px] font-bold text-[#00AA5B] hover:text-[#00944F] transition-colors cursor-pointer"
                  >
                    <span>{isDescExpanded ? "Lihat Lebih Sedikit" : "Lihat Selengkapnya"}</span>
                    {isDescExpanded ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>
                )}

                {product.demoUrl && (
                  <div className="pt-3 mt-3 border-t border-dashed border-slate-300 dark:border-neutral-700">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Link Demo / Preview
                    </p>
                    <a
                      href={product.demoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-[#00AA5B] font-semibold text-xs border border-emerald-200/70 hover:bg-emerald-100/70 transition-colors max-w-full"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{product.demoUrl}</span>
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Ulasan Pembeli Section */}
            <div className="sm:hidden -mx-3.5 h-2 bg-[#F2F4F7] dark:bg-[#171717]" aria-hidden="true" />
            <div className="sm:pt-5 sm:border-t sm:border-dashed sm:border-slate-300 dark:sm:border-neutral-700 space-y-4">
              <h3 className="text-[15px] sm:text-base font-bold text-slate-900">
                Ulasan Pembeli ({reviewStats.totalReviews})
              </h3>

              {/* Rating Summary Breakdown Card */}
              <Card className="border-slate-300/90 dark:border-neutral-700 border shadow-xs rounded-2xl bg-white p-4 sm:p-5 overflow-hidden space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                  {/* Left Column: Big Rating & Satisfaction */}
                  <div className="space-y-1 shrink-0">
                    <div className="flex items-baseline gap-1.5">
                      <Star className={cn("w-6 h-6 self-center shrink-0", reviewStats.totalReviews > 0 ? "text-[#FFC400] fill-[#FFC400]" : "text-slate-300 fill-slate-200")} />
                      <span className="text-3xl font-black text-[#212121] tracking-tight">
                        {reviewStats.totalReviews > 0
                          ? reviewStats.ratingAvg.toFixed(1)
                          : (Number(product?.ratingAvg || 0) > 0 ? Number(product.ratingAvg).toFixed(1) : "0.0")}
                      </span>
                      <span className="text-xs font-bold text-muted-foreground">/ 5.0</span>
                    </div>
                    <p className="text-xs font-bold text-[#212121]">
                      {reviewStats.totalReviews > 0
                        ? `${Math.round(((reviewStats.starCounts[5] + reviewStats.starCounts[4]) / reviewStats.totalReviews) * 100)}% pembeli merasa puas`
                        : "Belum Ada Rating"}
                    </p>
                    <p className="text-[11px] text-muted-foreground font-medium">
                      {reviewStats.totalReviews > 0
                        ? `${reviewStats.totalReviews} ulasan terverifikasi`
                        : "Belum ada ulasan untuk produk ini"}
                    </p>
                  </div>

                  {/* Right Column: Rating Bars Grid */}
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 max-w-md">
                    {/* Star 5 */}
                    <div className="flex items-center gap-2 text-xs">
                      <div className="flex items-center gap-1 w-6 shrink-0 text-muted-foreground font-bold text-[11px]">
                        <Star className="w-3 h-3 text-[#FFC400] fill-[#FFC400]" />
                        <span>5</span>
                      </div>
                      <div className="flex-1 h-2 bg-muted/60 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00AA5B] rounded-full transition-all duration-500"
                          style={{
                            width: `${reviewStats.totalReviews > 0 ? (reviewStats.starCounts[5] / reviewStats.totalReviews) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-semibold w-12 text-right">
                        ({reviewStats.starCounts[5]})
                      </span>
                    </div>

                    {/* Star 4 */}
                    <div className="flex items-center gap-2 text-xs">
                      <div className="flex items-center gap-1 w-6 shrink-0 text-muted-foreground font-bold text-[11px]">
                        <Star className="w-3 h-3 text-[#FFC400] fill-[#FFC400]" />
                        <span>4</span>
                      </div>
                      <div className="flex-1 h-2 bg-muted/60 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00AA5B] rounded-full transition-all duration-500"
                          style={{
                            width: `${reviewStats.totalReviews > 0 ? (reviewStats.starCounts[4] / reviewStats.totalReviews) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-semibold w-12 text-right">
                        ({reviewStats.starCounts[4]})
                      </span>
                    </div>

                    {/* Star 3 */}
                    <div className="flex items-center gap-2 text-xs">
                      <div className="flex items-center gap-1 w-6 shrink-0 text-muted-foreground font-bold text-[11px]">
                        <Star className="w-3 h-3 text-[#FFC400] fill-[#FFC400]" />
                        <span>3</span>
                      </div>
                      <div className="flex-1 h-2 bg-muted/60 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00AA5B] rounded-full transition-all duration-500"
                          style={{
                            width: `${reviewStats.totalReviews > 0 ? (reviewStats.starCounts[3] / reviewStats.totalReviews) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-semibold w-12 text-right">
                        ({reviewStats.starCounts[3]})
                      </span>
                    </div>

                    {/* Star 2 */}
                    <div className="flex items-center gap-2 text-xs">
                      <div className="flex items-center gap-1 w-6 shrink-0 text-muted-foreground font-bold text-[11px]">
                        <Star className="w-3 h-3 text-[#FFC400] fill-[#FFC400]" />
                        <span>2</span>
                      </div>
                      <div className="flex-1 h-2 bg-muted/60 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00AA5B] rounded-full transition-all duration-500"
                          style={{
                            width: `${reviewStats.totalReviews > 0 ? (reviewStats.starCounts[2] / reviewStats.totalReviews) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-semibold w-12 text-right">
                        ({reviewStats.starCounts[2]})
                      </span>
                    </div>

                    {/* Star 1 */}
                    <div className="flex items-center gap-2 text-xs">
                      <div className="flex items-center gap-1 w-6 shrink-0 text-muted-foreground font-bold text-[11px]">
                        <Star className="w-3 h-3 text-[#FFC400] fill-[#FFC400]" />
                        <span>1</span>
                      </div>
                      <div className="flex-1 h-2 bg-muted/60 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00AA5B] rounded-full transition-all duration-500"
                          style={{
                            width: `${reviewStats.totalReviews > 0 ? (reviewStats.starCounts[1] / reviewStats.totalReviews) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground font-semibold w-12 text-right">
                        ({reviewStats.starCounts[1]})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Footer Badge */}
                <div className="pt-3 border-t border-dashed border-slate-300 dark:border-neutral-700 flex items-center justify-center gap-2 text-[10px] text-muted-foreground font-medium">
                  <span className="h-px bg-border/60 flex-1" />
                  <span className="flex items-center gap-1 font-semibold text-muted-foreground">
                    <CheckCircle2 className="w-3 h-3 text-[#00AA5B]" /> Rating & Ulasan Terverifikasi Pembeli
                  </span>
                  <span className="h-px bg-border/60 flex-1" />
                </div>
              </Card>

              {/* Buyer Reviews List Header */}
              <div className="space-y-4 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-1 border-b border-border/40">
                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-[#212121] uppercase tracking-wider">ULASAN PEMBELI</h4>
                    {/* Star Filter Badges */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      <Button
                        type="button"
                        variant={starFilter === "all" ? "default" : "outline"}
                        size="sm"
                        onClick={() => setStarFilter("all")}
                        className={cn(
                          "h-7 text-[10px] font-bold rounded-lg px-2.5",
                          starFilter === "all" ? "bg-[#00AA5B] hover:bg-[#00924e] text-white" : "border-border text-slate-700"
                        )}
                      >
                        Semua ({reviewStats.totalReviews})
                      </Button>
                      {[5, 4, 3, 2, 1].map((s) => (
                        <Button
                          key={s}
                          type="button"
                          variant={starFilter === s ? "default" : "outline"}
                          size="sm"
                          onClick={() => setStarFilter(s)}
                          className={cn(
                            "h-7 text-[10px] font-bold rounded-lg px-2.5 gap-1.5 transition-colors",
                            starFilter === s ? "bg-[#00AA5B] hover:bg-[#00924e] text-white" : "border-border text-slate-700 bg-white hover:bg-slate-50"
                          )}
                        >
                          <Star className={cn("w-3 h-3 shrink-0", starFilter === s ? "text-white fill-white" : "text-[#FFC400] fill-[#FFC400]")} />
                          <span>{s} ({reviewStats.starCounts[s as 1 | 2 | 3 | 4 | 5]})</span>
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                    <span className="text-xs font-bold text-[#212121]">Urutkan</span>
                    <Select value={reviewSort} onValueChange={(val) => setReviewSort(val)}>
                      <SelectTrigger className="h-8.5 w-36 sm:w-40 rounded-xl border-border/80 text-xs font-medium bg-white">
                        <SelectValue placeholder="Urutkan ulasan" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl border-border text-xs font-medium bg-white">
                        <SelectItem value="newest">Terbaru</SelectItem>
                        <SelectItem value="highest">Rating Tertinggi</SelectItem>
                        <SelectItem value="lowest">Rating Terendah</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-3.5">
                  {loadingReviews ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className="p-4 rounded-2xl bg-white dark:bg-[#141414] border border-slate-300/90 dark:border-neutral-700 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                              <div className="space-y-1.5">
                                <Skeleton className="h-3.5 w-28 rounded-md" />
                                <Skeleton className="h-3 w-20 rounded-md" />
                              </div>
                            </div>
                            <Skeleton className="h-3.5 w-20 rounded-md" />
                          </div>
                          <div className="space-y-1.5">
                            <Skeleton className="h-3.5 w-full rounded-md" />
                            <Skeleton className="h-3.5 w-4/5 rounded-md" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : realReviews.length === 0 ? (
                    <div className="text-center py-10 px-4 rounded-2xl bg-white border border-border/70 space-y-2 shadow-2xs">
                      <div className="w-12 h-12 rounded-full bg-emerald-50 text-[#00AA5B] flex items-center justify-center mx-auto">
                        <Star className="w-6 h-6 fill-emerald-100" />
                      </div>
                      <p className="text-sm font-bold text-slate-800">Belum Ada Ulasan</p>
                      <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                        Produk ini belum memiliki ulasan pembeli. Ulasan akan otomatis muncul di sini setelah pembeli menyelesaikan pesanan dan memberi rating di halaman invoice.
                      </p>
                    </div>
                  ) : (
                    realReviews.map((review) => (
                      <div key={review.id} className="p-4 rounded-2xl bg-white border border-border/70 space-y-3 shadow-2xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <Avatar className="h-8 w-8 rounded-full border border-border/80 shrink-0 mt-0.5">
                              {review.userAvatar && !review.userAvatar.includes("duck") && !review.isAnonymous ? (
                                <img
                                  src={review.userAvatar}
                                  alt={review.userName}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold">
                                  {review.userName ? review.userName.charAt(0).toUpperCase() : "U"}
                                </AvatarFallback>
                              )}
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center flex-wrap gap-x-1.5 gap-y-1">
                                <span className="text-xs font-bold text-[#212121] dark:text-white leading-tight truncate max-w-full">
                                  {review.userName || "Pembeli MarketPointID"}
                                </span>
                                <Badge
                                  variant="outline"
                                  className="text-[9.5px] font-semibold bg-[#00AA5B]/10 text-[#00AA5B] border-[#00AA5B]/30 px-1.5 py-0.5 leading-none whitespace-nowrap shrink-0"
                                >
                                  Pembeli Terverifikasi
                                </Badge>
                              </div>
                              <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[10.5px] text-muted-foreground font-medium mt-0.5">
                                <span>{formatDate(review.createdAt)}</span>
                                {review.variantName && (
                                  <>
                                    <span aria-hidden="true">•</span>
                                    <span>
                                      Varian:{" "}
                                      <span className="text-[#212121] dark:text-neutral-200 font-semibold">
                                        {review.variantName}
                                      </span>
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={cn(
                                  "w-3.5 h-3.5",
                                  i < Number(review.rating)
                                    ? "text-[#FFC400] fill-[#FFC400]"
                                    : "text-slate-200 fill-slate-100"
                                )}
                              />
                            ))}
                          </div>
                        </div>

                        {review.comment ? (
                          <p className="text-xs text-[#2E3137] font-medium leading-relaxed">
                            {review.comment}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground italic">
                            Memberikan nilai {review.rating} bintang tanpa ulasan teks.
                          </p>
                        )}

                        {review.sellerReply && (
                          <div className="mt-2.5 p-3 rounded-xl bg-emerald-50/50 border border-emerald-100 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <CornerDownRight className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                                <span className="font-bold text-[#212121]">Balasan Penjual</span>
                              </div>
                              {review.sellerRepliedAt && (
                                <span className="text-[10px] text-muted-foreground font-medium">
                                  {formatDate(review.sellerRepliedAt)}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#2E3137] font-medium leading-relaxed pl-5">
                              {review.sellerReply}
                            </p>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Review Pagination Bar — dynamic, hides when only 1 page */}
                {(() => {
                  const REVIEWS_PER_PAGE = 10;
                  const totalPages = Math.max(1, Math.ceil(reviewStats.totalReviews / REVIEWS_PER_PAGE));
                  if (totalPages <= 1) return null;

                  // Build page number list with ellipsis
                  const getPages = () => {
                    const pages: (number | "...")[] = [];
                    if (totalPages <= 7) {
                      for (let i = 1; i <= totalPages; i++) pages.push(i);
                    } else {
                      pages.push(1);
                      if (currentPage > 4) pages.push("...");
                      const start = Math.max(2, currentPage - 1);
                      const end = Math.min(totalPages - 1, currentPage + 1);
                      for (let i = start; i <= end; i++) pages.push(i);
                      if (currentPage < totalPages - 3) pages.push("...");
                      pages.push(totalPages);
                    }
                    return pages;
                  };

                  return (
                    <div className="flex items-center justify-center pt-4 border-t border-dashed border-slate-300 dark:border-neutral-700 text-xs">
                      <div className="flex items-center justify-center gap-1 sm:gap-2 text-muted-foreground font-semibold flex-wrap">
                        <button
                          type="button"
                          disabled={currentPage === 1}
                          onClick={() => { setCurrentPage((p) => Math.max(1, p - 1)); }}
                          className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>

                        {getPages().map((page, idx) =>
                          page === "..." ? (
                            <span key={`ellipsis-${idx}`} className="px-1 text-muted-foreground/60 font-bold">...</span>
                          ) : (
                            <button
                              key={page}
                              type="button"
                              onClick={() => setCurrentPage(page as number)}
                              className={cn(
                                "w-7 h-7 flex items-center justify-center text-xs font-bold transition-all relative cursor-pointer",
                                currentPage === page
                                  ? "text-[#00AA5B]"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {page}
                              {currentPage === page && (
                                <span className="absolute bottom-0 left-1.5 right-1.5 h-0.5 bg-[#00AA5B] rounded-full" />
                              )}
                            </button>
                          )
                        )}

                        <button
                          type="button"
                          disabled={currentPage === totalPages}
                          onClick={() => { setCurrentPage((p) => Math.min(totalPages, p + 1)); }}
                          className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* Column 3: Sticky Atur Jumlah & Ringkasan Card (Desktop Only) */}
        <div ref={desktopSidebarRef} className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24 space-y-3">
          {/* Desktop Flash Sale Banner above Atur jumlah dan catatan */}
          {activeFlashSale && (
            <div
              className={cn(
                "relative overflow-hidden bg-gradient-to-r from-[#D91656] via-[#FF385C] to-[#FF7A18] p-3.5 text-white shadow-[0_6px_20px_-6px_rgba(255,56,92,0.45)] transition-[border-radius] duration-150",
                isSidebarSticky ? "rounded-t-none rounded-b-2xl" : "rounded-2xl"
              )}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-amber-300/25 blur-2xl"
              />
              <div className="relative z-10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center font-black italic text-sm tracking-wide leading-none uppercase drop-shadow-xs shrink-0">
                    <span>F</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/assets/icon/bolt.gif"
                      alt="L"
                      className="w-3.5 h-3.5 -mx-0.5 object-contain shrink-0"
                    />
                    <span>ASH</span>
                    <span className="ml-1 font-extrabold not-italic text-amber-200">SALE</span>
                  </span>

                  <div className="inline-flex items-center gap-1 bg-black/25 backdrop-blur-sm border border-white/15 px-2 py-0.5 rounded-full shrink-0">
                    <Clock className="w-3 h-3 text-amber-200 shrink-0" />
                    <span className="font-mono text-white font-bold text-[11px] tabular-nums tracking-tight">
                      {formatCountdown(Math.max(0, Math.floor((activeFlashSale.endTimeMs - nowTime) / 1000)))}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="w-full bg-black/20 rounded-full h-2 overflow-hidden p-[1px]">
                    <div
                      className="bg-gradient-to-r from-amber-200 via-white to-white h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${activeFlashSale.sold > 0
                          ? Math.max(8, Math.min(100, Math.round((activeFlashSale.sold / (activeFlashSale.quota || 1)) * 100)))
                          : 4
                          }%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1 text-white/95">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/assets/icon/fire.gif"
                        alt=""
                        className="w-3.5 h-3.5 object-contain shrink-0"
                      />
                      {activeFlashSale.remainingQuota <= 5
                        ? `Sisa ${activeFlashSale.remainingQuota}`
                        : `Tersedia ${activeFlashSale.remainingQuota} kuota`}
                    </span>
                    <span className="text-white/90 tabular-nums">
                      Terjual {activeFlashSale.sold}/{activeFlashSale.quota}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="border border-slate-300 dark:border-neutral-700 bg-white dark:bg-[#141414] rounded-2xl p-4 space-y-4">
            <h3 className="text-[13.5px] font-bold text-slate-900">
              Atur jumlah dan catatan
            </h3>

            {selectedVariant?.name && (
              <div className="flex items-center justify-between text-xs bg-slate-50 dark:bg-neutral-900 rounded-lg px-2.5 py-2 border border-slate-200 dark:border-neutral-700">
                <span className="text-slate-500">Varian</span>
                <span className="font-semibold text-slate-800 truncate max-w-[140px]">
                  {selectedVariant.name}
                </span>
              </div>
            )}

            {/* Atur Jumlah Selector */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center border border-slate-300 dark:border-neutral-700 rounded-lg p-0.5 bg-white dark:bg-[#141414]">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  disabled={quantity <= 1 || isOutOfStock}
                  className="h-7 w-7 rounded-md hover:bg-slate-100 text-slate-700 disabled:opacity-30 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </Button>
                <span className="w-9 text-center text-xs font-bold text-slate-900 tabular-nums">
                  {quantity}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setQuantity(quantity + 1)}
                  disabled={isOutOfStock || (product.stockType !== "REUSABLE" && quantity >= stockCount)}
                  className="h-7 w-7 rounded-md hover:bg-slate-100 text-[#00AA5B] disabled:opacity-30 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
              <span className="text-xs text-slate-500">
                Stok:{" "}
                <strong className="text-slate-900 font-semibold">
                  {product.stockType === "REUSABLE" ? "Tersedia" : stockCount}
                </strong>
              </span>
            </div>

            {/* Price & Subtotal Section */}
            <div className="pt-3 border-t border-dashed border-slate-300 dark:border-neutral-700">
              <div className="flex items-end justify-between">
                <span className="text-xs font-medium text-slate-500 pb-0.5">Subtotal</span>
                <div className="text-right">
                  {hasDiscount && (
                    <p className="text-[11px] text-slate-400 line-through tabular-nums notranslate">
                      {formatPrice(originalPrice * quantity)}
                    </p>
                  )}
                  <span className="text-lg font-extrabold tracking-tight text-slate-900 tabular-nums notranslate">
                    {formatPrice(currentPrice * quantity)}
                  </span>
                </div>
              </div>
            </div>

            {/* Purchase Action Buttons */}
            <div className="space-y-2">
              {isOwnProduct ? (
                <div className="flex items-center justify-center p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-700 text-xs font-semibold">
                  <Store className="w-4 h-4 mr-1.5 shrink-0" />
                  Produk Milik Sendiri
                </div>
              ) : isOutOfStock ? (
                <>
                  <Button
                    disabled
                    className="w-full h-10 rounded-xl bg-slate-200 dark:bg-neutral-800 text-slate-500 font-bold text-[13px] shadow-none"
                  >
                    Stok Habis
                  </Button>
                  <RestockAlertButton
                    productId={String(product.id)}
                    productTitle={product.title}
                    variantName={activeVariant?.name || ""}
                    userId={user?.uid || null}
                    defaultPhone={(user as any)?.phoneNumber || null}
                  />
                </>
              ) : (
                <>
                  <Button
                    onClick={handleBuyNow}
                    disabled={isOutOfStock}
                    className="w-full h-10 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold text-[13px] transition-colors shadow-none cursor-pointer"
                  >
                    {isOutOfStock ? "Stok Habis" : "Beli Langsung"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleAddToCart}
                    disabled={isOutOfStock}
                    className="w-full h-10 rounded-xl border-[#00AA5B] text-[#00AA5B] hover:bg-[#00AA5B]/5 hover:text-[#00AA5B] font-bold text-[13px] gap-1.5 transition-colors cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    <span>+ Keranjang</span>
                  </Button>
                </>
              )}
            </div>

            {/* Chat | Wishlist | Share Bar */}
            <div className="pt-3 border-t border-dashed border-slate-300 dark:border-neutral-700 flex items-center justify-around text-xs font-semibold text-slate-700">
              <button
                type="button"
                onClick={handleContactSeller}
                className="flex items-center gap-1.5 hover:text-[#00AA5B] transition-colors cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat</span>
              </button>

              <span className="h-3.5 w-px bg-slate-300 dark:bg-neutral-700" aria-hidden="true" />

              <button
                type="button"
                onClick={handleToggleWishlist}
                className={cn(
                  "flex items-center gap-1.5 hover:text-[#00AA5B] transition-colors cursor-pointer",
                  isWishlisted && "text-rose-500 hover:text-rose-600"
                )}
              >
                <Heart className={cn("w-3.5 h-3.5", isWishlisted && "fill-rose-500 text-rose-500")} />
                <span>Wishlist</span>
              </button>

              <span className="h-3.5 w-px bg-slate-300 dark:bg-neutral-700" aria-hidden="true" />

              <button
                type="button"
                onClick={handleShare}
                className="flex items-center gap-1.5 hover:text-[#00AA5B] transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copied ? "Disalin!" : "Share"}</span>
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* Lainnya di Toko Ini Section */}
      {otherShopProducts.length > 0 && (
        <>
          <div className="sm:hidden mt-6 -mx-3.5 h-2 bg-[#F2F4F7] dark:bg-[#171717]" aria-hidden="true" />
          <section className="mt-6 sm:mt-10 sm:pt-8 sm:border-t sm:border-dashed sm:border-slate-300 dark:sm:border-neutral-700 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-[#00AA5B]" />
              <h2 className="text-base sm:text-lg font-black text-[#212121]">
                Lainnya di toko ini
              </h2>
            </div>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 rounded-xl border-border text-xs font-bold text-foreground hover:bg-muted/30"
            >
              <Link href={`/${shop?.slug || product?.shopSlug || product?.shopId || 'marketpoint'}`}>
                Lihat Semua <ChevronRight className="w-3.5 h-3.5 ml-1 text-muted-foreground" />
              </Link>
            </Button>
          </div>

          <ProductGrid
            products={otherShopProducts.map((item: any) => ({
              ...item,
              shopName: shop?.name || shop?.shopName || product?.shopName || "Toko Seller",
              shopSlug: shop?.slug || product?.shopSlug || product?.shopId || "marketpoint",
              shopLogoUrl: shop?.logoUrl || shop?.logo || shop?.avatar || product?.shopLogoUrl || "",
              shopIsVerified: isVerified,
              shopIsOfficial: isOfficial,
              shopFlashSales: Array.isArray(shop?.flashSales) ? shop.flashSales : [],
              shopVouchers: Array.isArray(shop?.vouchers) ? shop.vouchers : [],
            }))}
            nowTime={Date.now()}
          />
          </section>
        </>
      )}

      {/* Rekomendasi / Produk Serupa (Lazy-loaded ONLY when user scrolls near bottom!) */}
      {product && (
        <>
          <div className="sm:hidden mt-6 -mx-3.5 h-2 bg-[#F2F4F7] dark:bg-[#171717]" aria-hidden="true" />
          <section className="mt-6 sm:mt-10 sm:pt-8 sm:border-t sm:border-dashed sm:border-slate-300 dark:sm:border-neutral-700 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[#00AA5B]" />
                <h2 className="text-base sm:text-lg font-extrabold text-[#212121] dark:text-white tracking-tight">
                  Pilihan Lainnya untukmu
                </h2>
              </div>
              <Link
                href="/search"
                className="text-xs font-bold text-[#00AA5B] hover:underline flex items-center gap-0.5"
              >
                Lihat Semua
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <LazyViewportSection
              rootMargin="0px"
              skeletonCount={6}
              onVisible={() => {
                if (recommendedFetchedRef.current) return;
                recommendedFetchedRef.current = true;
                setLoadingRecommended(true);
                fetch("/api/products?limit=24&offset=0")
                  .then((res) => res.json())
                  .then((data) => {
                    if (data?.success && Array.isArray(data.products)) {
                      const candidates = data.products.filter(
                        (p: any) => String(p.id) !== String(product.id) && String(p.id) !== String(id)
                      );
                      const sameCatId = product.categoryId ? Number(product.categoryId) : null;
                      const ranked = rankProductsSmart(candidates, {
                        seed: rankingSeed + 13,
                        preferCategoryId: sameCatId,
                        sponsoredStep: 4,
                      });
                      const topRecs = ranked.slice(0, 12);
                      setRecommendedProducts(topRecs);

                      const sponsoredIds = topRecs
                        .filter((p: any) => p.isSponsored && p.sponsoredCampaignId)
                        .map((p: any) => String(p.sponsoredCampaignId));
                      if (sponsoredIds.length > 0) {
                        fetch("/api/sponsored/track", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ type: "impression", campaignIds: sponsoredIds }),
                        }).catch(() => {});
                      }
                    }
                  })
                  .catch(() => {})
                  .finally(() => setLoadingRecommended(false));
              }}
            >
              {loadingRecommended && recommendedProducts.length === 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200/70 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden">
                      <Skeleton className="aspect-square w-full rounded-none" />
                      <div className="p-2.5 space-y-2">
                        <Skeleton className="h-3 w-4/5 rounded" />
                        <Skeleton className="h-3.5 w-1/2 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : recommendedProducts.length > 0 ? (
                <ProductGrid
                  products={recommendedProducts}
                  nowTime={Date.now()}
                />
              ) : null}
            </LazyViewportSection>
          </section>
        </>
      )}

      {/* Floating Action Bar - Mobile Only */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-border/60 px-4 py-2.5 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="max-w-screen-xl mx-auto flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={handleContactSeller}
            title="Chat Penjual"
            className="h-10 w-10 rounded-xl border-border shrink-0"
          >
            <MessageCircle className="w-4 h-4 text-foreground" />
          </Button>

          <Button
            variant="outline"
            size="icon"
            onClick={handleToggleWishlist}
            aria-label={isWishlisted ? "Hapus dari Wishlist" : "Simpan ke Wishlist"}
            title="Wishlist"
            className={cn(
              "h-10 w-10 rounded-xl border-border shrink-0 transition-colors",
              isWishlisted && "border-rose-200 bg-rose-50 text-rose-500 hover:bg-rose-100 hover:text-rose-600"
            )}
          >
            <Heart
              className={cn(
                "w-4 h-4 transition-transform active:scale-125",
                isWishlisted ? "fill-rose-500 text-rose-500" : "text-foreground"
              )}
            />
          </Button>

          {isOwnProduct ? (
            <div className="flex-1 flex items-center justify-center p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-semibold">
              <Store className="w-4 h-4 mr-1.5 shrink-0" />
              Produk Milik Sendiri
            </div>
          ) : isOutOfStock ? (
            <RestockAlertButton
              productId={String(product.id)}
              productTitle={product.title}
              variantName={activeVariant?.name || ""}
              userId={user?.uid || null}
              defaultPhone={(user as any)?.phoneNumber || null}
              compact
              className="flex-1"
            />
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => setShowMobileSheet(true)}
                disabled={isOutOfStock}
                className="flex-1 h-10 rounded-xl border-[#00AA5B] text-[#00AA5B] hover:bg-[#00AA5B]/5 font-bold text-xs"
              >
                + Keranjang
              </Button>

              <Button
                onClick={() => setShowMobileSheet(true)}
                disabled={isOutOfStock}
                className="flex-1 h-10 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold text-xs shadow-sm"
              >
                {isOutOfStock ? "Stok Habis" : "Beli Langsung"}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Mobile Bottom Sheet: Atur jumlah & Ringkasan */}
      <Sheet open={showMobileSheet} onOpenChange={setShowMobileSheet}>
        <SheetContent side="bottom" hideClose className="rounded-t-3xl px-4 pt-3 pb-6 bg-white space-y-4 max-h-[85vh] overflow-y-auto">
          {/* Drag Handle Pill */}
          <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto" />

          <SheetHeader className="text-left border-b border-slate-100 pb-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative h-14 w-14 rounded-xl overflow-hidden border border-slate-300/90 dark:border-neutral-700 shrink-0 bg-slate-50">
                  <Image
                    src={images[0]?.imageUrl || "https://picsum.photos/seed/placeholder/200/200"}
                    alt={product.title}
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <SheetTitle className="text-base font-extrabold text-slate-900 tabular-nums notranslate">
                    {formatPrice(currentPrice)}
                  </SheetTitle>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {selectedVariant?.name ? `Varian: ${selectedVariant.name}` : product.title}
                  </p>
                  <p className="text-[11px] font-medium text-[#00AA5B] mt-0.5">
                    Stok: {product.stockType === "REUSABLE" ? "Tersedia" : `${stockCount} Unit`}
                  </p>
                </div>
              </div>
              <SheetClose className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer outline-none shrink-0">
                <X className="w-4 h-4" />
                <span className="sr-only">Close</span>
              </SheetClose>
            </div>
          </SheetHeader>

          {/* Varian Selector in Mobile Sheet */}
          {product.attributes?.variants && product.attributes.variants.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#212121] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#00AA5B]" /> Pilih Varian:
              </p>
              <div className="flex flex-wrap gap-2">
                {product.attributes.variants.map((v: any, idx: number) => {
                  const isSelected = selectedVariant?.name === v.name || (!selectedVariant && idx === 0);
                  return (
                    <button
                      key={v.id || idx}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={cn(
                        "px-3 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer",
                        isSelected
                          ? "border-[#00AA5B] bg-[#00AA5B]/10 text-[#00AA5B] shadow-2xs ring-1 ring-[#00AA5B]/30"
                          : "border-border/80 bg-white hover:border-border text-foreground hover:bg-muted/20"
                      )}
                    >
                      <span>{v.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Atur Jumlah Selector */}
          <div className="space-y-2 pt-2 border-t border-dashed border-slate-300 dark:border-neutral-700">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Atur Jumlah</p>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center border border-border rounded-xl p-1 bg-muted/20">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  disabled={quantity <= 1 || isOutOfStock}
                  className="h-7 w-7 rounded-lg hover:bg-white text-foreground disabled:opacity-30"
                >
                  <Minus className="w-3.5 h-3.5" />
                </Button>
                <span className="w-9 text-center text-xs font-bold text-foreground">{quantity}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setQuantity(quantity + 1)}
                  disabled={isOutOfStock || (product.stockType !== "REUSABLE" && quantity >= stockCount)}
                  className="h-7 w-7 rounded-lg hover:bg-white text-foreground disabled:opacity-30"
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
              <span className="text-[11px] font-medium text-muted-foreground">
                Stok: <span className="font-bold text-[#00AA5B]">{product.stockType === "REUSABLE" ? "Tersedia" : `${stockCount} Unit`}</span>
              </span>
            </div>
          </div>

          {/* Price & Subtotal Section */}
          <div className="pt-3 border-t border-dashed border-slate-300 dark:border-neutral-700 space-y-1">
            <div className="flex items-end justify-between">
              <span className="text-xs font-medium text-muted-foreground pb-0.5">Subtotal</span>
              <div className="text-right">
                {hasDiscount && (
                  <p className="text-[10px] text-muted-foreground line-through opacity-60 notranslate">
                    {formatPrice(originalPrice * quantity)}
                  </p>
                )}
                <div className="flex items-baseline justify-end gap-1 notranslate">
                  {currency.code === "IDR" ? (
                    <>
                      <span className="text-xs font-bold text-[#00AA5B]">Rp</span>
                      <span className="text-xl font-extrabold tracking-tight text-[#212121]">
                        {(currentPrice * quantity).toLocaleString("id-ID")}
                      </span>
                    </>
                  ) : (
                    <span className="text-xl font-extrabold tracking-tight text-[#212121]">
                      {formatPrice(currentPrice * quantity)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Purchase Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button
              variant="outline"
              disabled={isOutOfStock || isOwnProduct}
              onClick={() => {
                handleAddToCart();
                setShowMobileSheet(false);
              }}
              className="h-10 rounded-xl border-[#00AA5B] text-[#00AA5B] hover:bg-[#00AA5B]/5 font-bold text-xs"
            >
              + Keranjang
            </Button>

            <Button
              disabled={isOutOfStock || isOwnProduct}
              onClick={() => {
                setShowMobileSheet(false);
                handleBuyNow();
              }}
              className="h-10 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold text-xs shadow-sm"
            >
              {isOutOfStock ? "Stok Habis" : "Beli Langsung"}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {shop && product && (
        <ProductChatModal
          isOpen={isChatModalOpen}
          onClose={() => setIsChatModalOpen(false)}
          shop={{
            id: product.shopId,
            slug: shop.slug || product.shopId,
            name: shop.name || shop.shopName || "Toko Penjual",
            logoUrl: shop.logoUrl || shop.logo,
            isVerified: isVerified,
            isOfficial: isOfficial,
            ratingAvg: Number(shop.ratingAvg || shop.rating || 0),
          }}
          product={{
            id: product.id,
            title: product.title,
            price: currentPrice,
            originalPrice: originalPrice,
            imageUrl: images[0]?.imageUrl,
            slug: product.slug || product.id,
            categoryName: product.categoryName,
            stockType: product.stockType,
            stockCount: stockCount,
          }}
        />
      )}
    </main>
  );
}


