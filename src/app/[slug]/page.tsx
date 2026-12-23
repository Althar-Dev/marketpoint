"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useRouter, notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ShopHeader } from "@/components/shop-header";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { ProductGrid } from "@/components/product-grid";
import { ShopProfileSkeleton } from "@/components/shop-profile-skeleton";
import { useFirestore, useCollection, useDoc, useMemoFirebase, useUser } from "@/firebase";
import {
  collection,
  query,
  where,
  limit,
  orderBy,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  updateDoc,
  increment,
} from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MapPin,
  MessageCircle,
  Star,
  ShoppingBag,
  Clock,
  Heart,
  Users,
  Search,
  CheckCircle2,
  ShieldCheck,
  Zap,
  Award,
  Share2,
  Loader2,
  Package,
  Ticket,
  Copy,
  Check,
  ChevronRight,
  Calendar,
  Store,
  SlidersHorizontal,
  Info,
  Phone,
  Globe,
  Instagram,
  Facebook,
  X,
  Sparkles,
  ArrowUpDown,
  Lock,
  Mail,
  Send,
  Youtube,
  Twitter,
  Headphones,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { canShopUseFlashSale, canShopUseVouchers } from "@/lib/subscription-plans";
import { formatCountdown } from "@/lib/flash-sale";

const RESERVED_PREFIXES = new Set([
  "admin",
  "api",
  "topup",
  "my-shop",
  "products",
  "search",
  "settings",
  "profile",
  "wallet",
  "terms",
  "privacy",
  "login",
  "register",
  "checkout",
  "assets",
  "favicon.ico",
  "deals",
  "inbox",
  "official",
  "favorites",
  "wishlist",
]);

export default function ShopProfilePage() {
  const params = useParams();
  const router = useRouter();
  const slug = (params?.slug as string) || "";
  const db = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"products" | "vouchers" | "reviews" | "about">("products");
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [followersCount, setFollowersCount] = useState<number>(0);
  const [copiedVoucherId, setCopiedVoucherId] = useState<string | null>(null);
  const [copiedHandle, setCopiedHandle] = useState(false);

  // Refresh flash-sale eligibility every 30s (countdown ticks independently in ShopFlashSaleTimer)
  const [nowTime, setNowTime] = useState<number>(() => Date.now());
  useEffect(() => {
    setMounted(true);
    const interval = setInterval(() => setNowTime(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);

  // Sticky tab detection state & sentinel ref
  const [isTabsSticky, setIsTabsSticky] = useState(false);
  const tabSentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (tabSentinelRef.current) {
            const headerHeight = window.innerWidth >= 768 ? 64 : 56;
            const rect = tabSentinelRef.current.getBoundingClientRect();
            const shouldBeSticky = rect.top <= headerHeight + 1;
            setIsTabsSticky((prev) => (prev !== shouldBeSticky ? shouldBeSticky : prev));
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  // Fetch Shop Profile by Slug
  const shopQuery = useMemoFirebase(() => {
    if (!slug) return null;
    return query(collection(db, "shops"), where("slug", "==", slug), limit(1));
  }, [db, slug]);

  const { data: shops, loading: shopLoading } = useCollection(shopQuery);
  const shop = shops && shops.length > 0 ? shops[0] : null;

  // Sync real-time followers count & follow status from PostgreSQL (+ backfill existing Firestore follow)
  useEffect(() => {
    if (!shop?.id) return;
    let cancelled = false;

    const firestoreBaseCount =
      typeof shop.followersCount === "number"
        ? shop.followersCount
        : typeof shop.followers === "number"
          ? shop.followers
          : 0;

    async function loadFollowData() {
      try {
        const params = new URLSearchParams({ shopId: shop!.id });
        if (user?.uid) params.set("userId", user.uid);

        const res = await fetch(`/api/shops/follow?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();

        if (!cancelled && data.success) {
          let finalCount = Math.max(Number(data.followersCount || 0), firestoreBaseCount);
          let following = Boolean(data.isFollowing);

          // Backfill: if user already followed in Firestore before PostgreSQL tracking existed
          if (user?.uid && db && !following) {
            try {
              const followDocRef = doc(db, "users", user.uid, "followedShops", shop!.id);
              const snap = await getDoc(followDocRef);
              if (snap.exists()) {
                following = true;
                const syncRes = await fetch("/api/shops/follow", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    shopId: shop!.id,
                    userId: user.uid,
                    action: "follow",
                  }),
                });
                const syncData = await syncRes.json();
                if (syncData.success) {
                  finalCount = Math.max(Number(syncData.followersCount || 0), firestoreBaseCount);
                }
              }
            } catch {}
          }

          if (!cancelled) {
            setFollowersCount(finalCount);
            if (user?.uid) setIsFollowing(following);
          }
          return;
        }
      } catch (err) {
        console.warn("Error loading real-time followers:", err);
      }

      if (!cancelled) {
        setFollowersCount(firestoreBaseCount);
      }
    }

    loadFollowData();
    return () => {
      cancelled = true;
    };
  }, [shop?.id, shop?.followersCount, shop?.followers, user?.uid, db]);

  // Products from PostgreSQL
  const [shopProducts, setShopProducts] = useState<any[]>([]);
  const [loadingShopProducts, setLoadingShopProducts] = useState(false);

  useEffect(() => {
    const shopIdentifier = shop?.id || shop?.ownerId || slug;
    if (shopIdentifier) {
      setLoadingShopProducts(true);
      fetch(`/api/products?shopId=${encodeURIComponent(shopIdentifier)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success && Array.isArray(data.products)) {
            setShopProducts(data.products);
          }
        })
        .catch((err) => console.warn("Gagal memuat produk toko:", err))
        .finally(() => setLoadingShopProducts(false));
    }
  }, [shop?.id, shop?.ownerId, slug]);

  // Shop Reviews & Stats from PostgreSQL
  const [shopReviews, setShopReviews] = useState<any[]>([]);
  const [shopReviewStats, setShopReviewStats] = useState<{
    ratingAvg: number;
    totalReviews: number;
    starCounts: { 5: number; 4: number; 3: number; 2: number; 1: number };
  }>({
    ratingAvg: 5.0,
    totalReviews: 0,
    starCounts: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  });
  const [loadingShopReviews, setLoadingShopReviews] = useState(false);
  const [shopReviewSort, setShopReviewSort] = useState<"newest" | "highest" | "lowest">("newest");

  // Real-time shop transaction performance stats from PostgreSQL
  const [shopPerfStats, setShopPerfStats] = useState<{
    completedAll: number;
    finalizedAll: number;
    completed30d: number;
    successRate: number | null;
    avgDeliveryMinutes30d: number | null;
  }>({
    completedAll: 0,
    finalizedAll: 0,
    completed30d: 0,
    successRate: null,
    avgDeliveryMinutes30d: null,
  });

  useEffect(() => {
    const sid = shop?.id || shop?.ownerId;
    if (!sid && !slug) return;
    const params = new URLSearchParams();
    if (sid) params.set("shopId", sid);
    if (slug) params.set("slug", slug);

    fetch(`/api/shops/stats?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.stats) {
          setShopPerfStats(data.stats);
        }
      })
      .catch((err) => console.warn("Gagal memuat statistik performa toko:", err));
  }, [shop?.id, shop?.ownerId, slug]);

  useEffect(() => {
    const shopIdentifier = shop?.id || shop?.ownerId || slug;
    if (shopIdentifier) {
      setLoadingShopReviews(true);
      fetch(`/api/reviews?shopId=${encodeURIComponent(shopIdentifier)}&sortBy=${shopReviewSort}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            setShopReviews(data.reviews || []);
            if (data.stats) {
              setShopReviewStats(data.stats);
            }
          }
        })
        .catch((err) => console.warn("Gagal memuat ulasan toko:", err))
        .finally(() => setLoadingShopReviews(false));
    }
  }, [shop?.id, shop?.ownerId, slug, shopReviewSort]);

  // Feature Permissions based on Shop Subscription Plan
  const canUseFlashSaleFeature = useMemo(() => {
    return canShopUseFlashSale(
      shop?.subscription?.planId,
      shop?.subscription?.status,
      shop?.subscription?.expiresAt
    );
  }, [shop?.subscription]);

  const canUseVouchersFeature = useMemo(() => {
    return canShopUseVouchers(
      shop?.subscription?.planId,
      shop?.subscription?.status,
      shop?.subscription?.expiresAt
    );
  }, [shop?.subscription]);

  // Vouchers subcollection from Firestore
  const vouchersColRef = useMemoFirebase(() => {
    if (!shop?.id) return null;
    return query(collection(db, "shops", shop.id, "vouchers"), orderBy("createdAt", "desc"));
  }, [db, shop?.id]);
  const { data: rawVouchers, loading: vouchersLoading } = useCollection(vouchersColRef);

  const shopVouchers = useMemo(() => {
    if (!canUseVouchersFeature || !Array.isArray(rawVouchers)) return [];
    const now = new Date();
    return rawVouchers.map((v: any) => ({
      id: v.id,
      code: v.code || "",
      type: (v.type || "percentage") as "percentage" | "fixed",
      value: Number(v.value) || 0,
      maxDiscount: v.maxDiscount ? Number(v.maxDiscount) : null,
      minPurchase: v.minPurchase ? Number(v.minPurchase) : 0,
      quota: Number(v.quota) || 0,
      used: Number(v.used) || 0,
      status: v.status || "ACTIVE",
      expiry: v.expiry || null,
      isExpired: v.expiry ? new Date(v.expiry) < now : false,
      scope: v.scope || "ALL_PRODUCTS",
      applicableProductNames: Array.isArray(v.applicableProductNames) ? v.applicableProductNames : [],
    }));
  }, [canUseVouchersFeature, rawVouchers]);

  // Check active shop flash sale session
  const activeShopFlashSale = useMemo(() => {
    if (!canUseFlashSaleFeature || !shop?.flashSales || !Array.isArray(shop.flashSales)) return null;
    return shop.flashSales.find((s: any) => {
      if (s.status !== "ACTIVE" || !s.startTime || !s.endTime) return false;
      const sStart = new Date(s.startTime).getTime();
      const sEnd = new Date(s.endTime).getTime();
      return nowTime >= sStart && nowTime <= sEnd && Array.isArray(s.products) && s.products.length > 0;
    });
  }, [canUseFlashSaleFeature, shop?.flashSales, nowTime]);

  // Verification & Official status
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

  // Decorate products with live shop data & flash sale sessions
  const decoratedProducts = useMemo(() => {
    return shopProducts.map((p) => ({
      ...p,
      shopId: shop?.id,
      shopSlug: shop?.slug || slug,
      shopName: shop?.name || "Toko Penjual",
      shopLogoUrl: shop?.logoUrl || "",
      shopIsVerified: isVerified,
      shopIsOfficial: isOfficial,
      shopFlashSales: canUseFlashSaleFeature && Array.isArray(shop?.flashSales) ? shop.flashSales : [],
      shopVouchers: canUseVouchersFeature && Array.isArray(shop?.vouchers) ? shop.vouchers : [],
    }));
  }, [shopProducts, shop, slug, isVerified, isOfficial, canUseFlashSaleFeature, canUseVouchersFeature]);

  const totalProductsSold = useMemo(() => {
    return shopProducts.reduce((acc, p) => acc + (Number(p.salesCount) || 0), 0);
  }, [shopProducts]);

  const positiveReviewPct = useMemo(() => {
    if (!shopReviewStats.totalReviews) return null;
    const positive =
      (shopReviewStats.starCounts[5] || 0) + (shopReviewStats.starCounts[4] || 0);
    const pct = (positive / shopReviewStats.totalReviews) * 100;
    return pct % 1 === 0 ? `${pct.toFixed(0)}%` : `${pct.toFixed(1).replace(".", ",")}%`;
  }, [shopReviewStats]);

  // Real-time operational status computed from shop.operational.schedule
  const operationalStatus = useMemo(() => {
    const scheduleList = Array.isArray(shop?.operational?.schedule)
      ? shop.operational.schedule
      : [];
    if (scheduleList.length === 0) {
      return {
        isOpen: true,
        headline: "Buka 24 jam",
        subline: "setiap hari",
      };
    }

    const now = new Date(nowTime);
    const currentMin = now.getHours() * 60 + now.getMinutes();
    const todayDay = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][
      now.getDay()
    ];
    const todaySched = scheduleList.find((s: any) => s.day === todayDay);

    const parseMin = (t?: string) => {
      if (!t) return 0;
      const [h, m] = t.split(":").map(Number);
      return (h || 0) * 60 + (m || 0);
    };

    if (!todaySched || !todaySched.active) {
      return {
        isOpen: false,
        headline: "Sedang tutup",
        subline: "libur hari ini",
      };
    }

    const openMin = parseMin(todaySched.open);
    const closeMin = parseMin(todaySched.close);
    const is24h = openMin === 0 && closeMin >= 23 * 60 + 50;
    if (is24h) {
      return {
        isOpen: true,
        headline: "Buka 24 jam",
        subline: "hari ini",
      };
    }

    const isOpen = currentMin >= openMin && currentMin <= closeMin;
    return {
      isOpen,
      headline: isOpen ? "Buka sekarang" : "Sedang tutup",
      subline: `${todaySched.open} - ${todaySched.close}`,
    };
  }, [shop?.operational?.schedule, nowTime]);

  const formattedSuccessRate = useMemo(() => {
    if (shopPerfStats.successRate === null) return "—";
    const v = shopPerfStats.successRate;
    return v % 1 === 0 ? `${v.toFixed(0)}%` : `${v.toFixed(1).replace(".", ",")}%`;
  }, [shopPerfStats.successRate]);

  const formattedDeliverySpeed = useMemo(() => {
    const mins = shopPerfStats.avgDeliveryMinutes30d;
    if (mins === null) return "Belum ada";
    if (mins < 1) return "< 1 mnt";
    if (mins < 60) return `± ${Math.round(mins)} mnt`;
    const hours = Math.round(mins / 60);
    return `± ${hours} jam`;
  }, [shopPerfStats.avgDeliveryMinutes30d]);

  const formatFollowers = (count: number) => {
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}rb`;
    }
    return `${count}`;
  };

  // Actions
  const handleChat = () => {
    if (user && (user.uid === shop?.id || user.uid === (shop as any)?.userId || user.uid === (shop as any)?.ownerId)) {
      toast({
        title: "Pemberitahuan",
        description: "Ini adalah toko milik Anda sendiri.",
      });
      return;
    }
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent(`/chat/${shop?.slug || slug}`)}`);
      return;
    }
    router.push(`/chat/${shop?.slug || slug}`);
  };

  const handleToggleFollow = async () => {
    if (!user) {
      toast({
        title: "Perlu Masuk",
        description: "Silakan masuk terlebih dahulu untuk mengikuti toko ini.",
      });
      router.push(`/login?redirect=${encodeURIComponent(`/${shop?.slug || slug}`)}`);
      return;
    }

    if (user.uid === shop?.id || user.uid === (shop as any)?.userId || user.uid === (shop as any)?.ownerId) {
      toast({
        variant: "destructive",
        title: "Pemberitahuan",
        description: "Anda tidak dapat mengikuti toko milik Anda sendiri.",
      });
      return;
    }

    setFollowLoading(true);
    const followDocRef = doc(db, "users", user.uid, "followedShops", shop!.id);
    const shopDocRef = doc(db, "shops", shop!.id);

    try {
      if (isFollowing) {
        await deleteDoc(followDocRef);
        const res = await fetch("/api/shops/follow", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            shopId: shop!.id,
            userId: user.uid,
            action: "unfollow",
          }),
        });
        const data = await res.json();
        try {
          await updateDoc(shopDocRef, { followersCount: increment(-1) });
        } catch { }
        setIsFollowing(false);
        setFollowersCount((prev) =>
          data?.success ? Number(data.followersCount || 0) : Math.max(0, prev - 1)
        );
        toast({
          title: "Berhenti Mengikuti",
          description: `Anda telah berhenti mengikuti ${shop?.name || "toko ini"}.`,
        });
      } else {
        await setDoc(followDocRef, {
          shopId: shop!.id,
          shopName: shop!.name || shop!.slug,
          shopSlug: shop!.slug,
          logoUrl: shop!.logoUrl || null,
          city: shop!.location?.city || null,
          isOfficial,
          isVerified,
          followedAt: new Date().toISOString(),
        });
        const res = await fetch("/api/shops/follow", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            shopId: shop!.id,
            userId: user.uid,
            action: "follow",
          }),
        });
        const data = await res.json();
        try {
          await updateDoc(shopDocRef, { followersCount: increment(1) });
        } catch { }
        setIsFollowing(true);
        setFollowersCount((prev) =>
          data?.success ? Number(data.followersCount || 0) : prev + 1
        );
        toast({
          title: "Mengikuti Toko 💚",
          description: `Anda kini mengikuti ${shop?.name || "toko ini"}. Update promo dan rilis baru akan muncul di inbox Anda.`,
        });
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Memperbarui",
        description: err.message || "Terjadi kesalahan pada sistem.",
      });
    } finally {
      setFollowLoading(false);
    }
  };

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const shareData = {
      title: `${shop?.name || "Toko"} - MarketPointID`,
      text: `Kunjungi profil resmi ${shop?.name || "toko ini"} di MarketPointID!`,
      url: window.location.href,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err: any) {
        if (err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(window.location.href);
      toast({
        title: "Tautan Berhasil Disalin! 📋",
        description: "Link toko telah disalin ke clipboard.",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal Menyalin",
        description: "Tidak dapat menyalin tautan.",
      });
    }
  };

  const handleCopyHandle = () => {
    if (typeof window === "undefined" || !shop?.slug) return;
    navigator.clipboard.writeText(`@${shop.slug}`);
    setCopiedHandle(true);
    toast({
      title: "Handle Toko Disalin",
      description: `@${shop.slug} disalin ke clipboard.`,
    });
    setTimeout(() => setCopiedHandle(false), 2000);
  };

  const handleCopyVoucher = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedVoucherId(id);
    toast({
      title: "Kode Voucher Berhasil Disalin! 🎟️",
      description: `Gunakan kode "${code}" saat checkout untuk mendapatkan potongan harga.`,
    });
    setTimeout(() => setCopiedVoucherId(null), 2500);
  };

  if (slug && RESERVED_PREFIXES.has(slug.toLowerCase())) {
    notFound();
  }

  if (!mounted || shopLoading) {
    return (
      <div className="min-h-screen bg-white dark:bg-[#0A0A0A] flex flex-col font-body text-slate-900 dark:text-slate-100">
        <div className="hidden lg:block">
          <MarketHeader />
        </div>
        <div className="lg:hidden">
          <ShopHeader />
        </div>
        <div className="flex-1">
          <ShopProfileSkeleton />
        </div>
        <MarketFooter />
      </div>
    );
  }

  if (!shop) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-white flex flex-col font-body text-slate-900">
      {/* HEADER DESKTOP */}
      <div className="hidden lg:block">
        <MarketHeader />
      </div>

      {/* HEADER MOBILE (NATIVE APP STYLE WITH SHOP NAME) */}
      <div className="lg:hidden">
        <ShopHeader
          shopName={shop.name}
          shopSlug={shop.slug}
          isVerified={isVerified}
          isOfficial={isOfficial}
        />
      </div>

      <main className="flex-1 w-full pt-14 lg:pt-16 pb-20 lg:pb-16">
        {/* ========================================================================= */}
        {/* SHOP HEADER CONTAINER (CLEAN OPEN LAYOUT WITHOUT OUTER CARD)              */}
        {/* ========================================================================= */}
        <div className="max-w-screen-xl mx-auto px-4 md:px-6 pt-4 sm:pt-6 pb-2 sm:pb-4">
          <div className="bg-white">
            {/* Shop Profile Bar */}
            <div>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4">
                {/* Left Column: Avatar, Identity & Inline Rating/Sold Line */}
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  {/* Shop Avatar */}
                  <div className="relative shrink-0">
                    <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-white border border-slate-200/80 overflow-hidden relative">
                      {shop.logoUrl ? (
                        <Image
                          src={shop.logoUrl}
                          alt={shop.name}
                          fill
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#00AA5B] flex items-center justify-center">
                          <span className="text-2xl sm:text-3xl font-extrabold text-white uppercase">
                            {shop.name?.substring(0, 1) || "T"}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Name, Badges, Handle & Rating/Sold Line */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight truncate max-w-[210px] sm:max-w-sm md:max-w-lg">
                        {shop.name}
                      </h1>

                      {/* Verified Store Badge Modal */}
                      {isVerified && (
                        <Dialog>
                          <DialogTrigger asChild>
                            <button
                              type="button"
                              className="cursor-pointer inline-flex items-center transition-transform active:scale-95 shrink-0"
                              title="Toko Terverifikasi"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src="/assets/badge/verified.png?v=3"
                                alt="Verified Store"
                                className="h-4 sm:h-5 w-auto object-contain"
                              />
                            </button>
                          </DialogTrigger>
                          <DialogContent className="w-[calc(100%-2rem)] max-w-[440px] max-h-[85vh] flex flex-col gap-0 rounded-2xl border-slate-200/80 dark:border-white/[0.08] p-0 overflow-hidden">
                            {/* Fixed Dialog Header */}
                            <DialogHeader className="shrink-0 px-5 sm:px-6 pt-5 pb-4 border-b border-slate-100 dark:border-white/[0.06] text-left space-y-1.5 pr-12">
                              <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-bold font-headline text-slate-900 dark:text-white tracking-tight">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src="/assets/badge/verified.png?v=3"
                                  alt="Verified Store"
                                  className="w-5 h-5 object-contain shrink-0"
                                />
                                <span>Toko Terverifikasi</span>
                              </DialogTitle>
                              <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                Lencana ini diberikan melalui peninjauan internal tim MarketPointID, bukan status otomatis dan tidak diperjualbelikan.
                              </DialogDescription>
                            </DialogHeader>

                            {/* Scrollable Body */}
                            <div className="flex-1 min-h-0 px-5 sm:px-6 py-4 overflow-y-auto no-scrollbar space-y-5">
                              {/* Soft Tinted Shop Status Banner with Real Shop Logo */}
                              <div className="p-3.5 rounded-2xl bg-violet-50/90 dark:bg-violet-500/10 border border-violet-200/60 dark:border-violet-500/20 flex items-center gap-3">
                                <Avatar className="w-10 h-10 rounded-xl border border-violet-200/70 dark:border-violet-500/25 shrink-0 shadow-2xs">
                                  <AvatarImage src={shop.logoUrl} alt={shop.name} className="object-cover" />
                                  <AvatarFallback className="rounded-xl bg-white dark:bg-[#1A1A1A] text-violet-600 text-xs font-bold">
                                    {(shop.name || "T").substring(0, 2).toUpperCase()}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <p className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                                    {shop.name} telah terverifikasi
                                  </p>
                                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                    Disetujui langsung oleh tim kurasi MarketPointID
                                  </p>
                                </div>
                              </div>

                              {/* Section 1: Unified Divided Card */}
                              <div className="space-y-2.5">
                                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">
                                  Tahapan pemeriksaan MarketPointID
                                </h4>
                                <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#151515] divide-y divide-slate-100 dark:divide-white/[0.06] overflow-hidden">
                                  <div className="p-3.5 flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-full bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0 mt-0.5">
                                      <CheckCircle2 className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                                        Validasi profil & kontak penjual
                                      </p>
                                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                        Identitas pemilik, nomor aktif, dan rekening pencairan dikonfirmasi sebelum lencana aktif.
                                      </p>
                                    </div>
                                  </div>

                                  <div className="p-3.5 flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-full bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0 mt-0.5">
                                      <Award className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                                        Penilaian manual per toko
                                      </p>
                                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                        Setiap pengajuan diperiksa satu per satu berdasarkan rekam jejak dan kepatuhan toko.
                                      </p>
                                    </div>
                                  </div>

                                  <div className="p-3.5 flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-full bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0 mt-0.5">
                                      <ShieldCheck className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                                        Evaluasi berkala
                                      </p>
                                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                        Status terverifikasi dapat ditarik kembali apabila toko melanggar ketentuan layanan.
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Section 2: Buyer Checklist */}
                              <div className="space-y-2.5">
                                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">
                                  Perlindungan untuk pembeli
                                </h4>
                                <ul className="space-y-2">
                                  <li className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                    <Check className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                                    <span>Pembayaran tetap dilindungi sistem rekber MarketPointID hingga pesanan selesai Anda terima.</span>
                                  </li>
                                  <li className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                    <Check className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                                    <span>Tetap perhatikan deskripsi produk, rating ulasan, dan kecepatan kirim sebelum checkout.</span>
                                  </li>
                                  <li className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                    <Check className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                                    <span>Butuh bantuan atas pesanan? Ajukan kendala langsung melalui halaman detail transaksi.</span>
                                  </li>
                                </ul>
                              </div>

                              {/* Footer Links */}
                              <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center flex-wrap gap-x-5 gap-y-2">
                                <Link
                                  href="/rekber"
                                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline"
                                >
                                  <span>Pelajari sistem rekber</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                                <Link
                                  href="/official"
                                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline"
                                >
                                  <span>Jelajahi toko resmi</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                              </div>
                            </div>
                          </DialogContent>
                        </Dialog>
                      )}

                      {/* Official Store Badge Modal */}
                      {isOfficial && (
                        <Dialog>
                          <DialogTrigger asChild>
                            <button
                              type="button"
                              className="cursor-pointer inline-flex items-center transition-transform active:scale-95 shrink-0"
                              title="Official Store Resmi"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src="/assets/badge/officials.png"
                                alt="Official Store"
                                className="h-4 sm:h-5 w-auto object-contain"
                              />
                            </button>
                          </DialogTrigger>
                          <DialogContent className="w-[calc(100%-2rem)] max-w-[440px] max-h-[85vh] flex flex-col gap-0 rounded-2xl border-slate-200/80 dark:border-white/[0.08] p-0 overflow-hidden">
                            {/* Fixed Dialog Header */}
                            <DialogHeader className="shrink-0 px-5 sm:px-6 pt-5 pb-4 border-b border-slate-100 dark:border-white/[0.06] text-left space-y-1.5 pr-12">
                              <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-bold font-headline text-slate-900 dark:text-white tracking-tight">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src="/assets/badge/officials.png"
                                  alt="Official Store"
                                  className="w-5 h-5 object-contain shrink-0"
                                />
                                <span>Official Store</span>
                              </DialogTitle>
                              <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                Tingkatan mitra tertinggi di MarketPointID untuk toko atau brand resmi dengan jaminan keaslian produk dan layanan prioritas.
                              </DialogDescription>
                            </DialogHeader>

                            {/* Scrollable Body */}
                            <div className="flex-1 min-h-0 px-5 sm:px-6 py-4 overflow-y-auto no-scrollbar space-y-5">
                              {/* Soft Tinted Shop Status Banner with Real Shop Logo */}
                              <div className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-[#00AA5B]/10 border border-emerald-200/70 dark:border-[#00AA5B]/25 flex items-center gap-3">
                                <Avatar className="w-10 h-10 rounded-xl border border-emerald-200/80 dark:border-[#00AA5B]/30 shrink-0 shadow-2xs">
                                  <AvatarImage src={shop.logoUrl} alt={shop.name} className="object-cover" />
                                  <AvatarFallback className="rounded-xl bg-white dark:bg-[#1A1A1A] text-[#00AA5B] text-xs font-bold">
                                    {(shop.name || "T").substring(0, 2).toUpperCase()}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <p className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                                    {shop.name} — Mitra Resmi
                                  </p>
                                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                    Terdaftar sebagai Official Store MarketPointID
                                  </p>
                                </div>
                              </div>

                              {/* Section 1: Unified Divided Card */}
                              <div className="space-y-2.5">
                                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">
                                  Standar kualitas Official Store
                                </h4>
                                <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#151515] divide-y divide-slate-100 dark:divide-white/[0.06] overflow-hidden">
                                  <div className="p-3.5 flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-full bg-emerald-50 dark:bg-[#00AA5B]/15 text-[#00AA5B] flex items-center justify-center shrink-0 mt-0.5">
                                      <ShieldCheck className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                                        Keaslian produk & lisensi terjamin
                                      </p>
                                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                        Produk digital dan voucher bersumber resmi dengan dukungan garansi aktivasi penuh.
                                      </p>
                                    </div>
                                  </div>

                                  <div className="p-3.5 flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-full bg-emerald-50 dark:bg-[#00AA5B]/15 text-[#00AA5B] flex items-center justify-center shrink-0 mt-0.5">
                                      <Zap className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                                        Proses instan & respon prioritas
                                      </p>
                                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                        Memenuhi standar kecepatan pengiriman tinggi serta dukungan teknis langsung dari tim resmi.
                                      </p>
                                    </div>
                                  </div>

                                  <div className="p-3.5 flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-full bg-emerald-50 dark:bg-[#00AA5B]/15 text-[#00AA5B] flex items-center justify-center shrink-0 mt-0.5">
                                      <Award className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                                        Audit mitra & kepuasan pelanggan
                                      </p>
                                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                        Performa transaksi dan tingkat keberhasilan pengiriman dipantau ketat oleh MarketPointID.
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Section 2: Buyer Checklist */}
                              <div className="space-y-2.5">
                                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">
                                  Keuntungan bagi pembeli
                                </h4>
                                <ul className="space-y-2">
                                  <li className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                    <Check className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                                    <span>Transaksi 100% aman dengan rekber otomatis dan garansi penggantian bila produk bermasalah.</span>
                                  </li>
                                  <li className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                    <Check className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                                    <span>Akses promo eksklusif, voucher resmi, serta panduan pemakaian langsung dari penjual.</span>
                                  </li>
                                  <li className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                    <Check className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                                    <span>Prioritas penanganan bantuan melalui halaman pesanan jika terjadi kendala aktivasi.</span>
                                  </li>
                                </ul>
                              </div>

                              {/* Footer Links */}
                              <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center flex-wrap gap-x-5 gap-y-2">
                                <Link
                                  href="/support"
                                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#00AA5B] hover:underline"
                                >
                                  <span>Pusat bantuan</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                                <Link
                                  href="/official"
                                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#00AA5B] hover:underline"
                                >
                                  <span>Lihat Official Store lain</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                              </div>
                            </div>
                          </DialogContent>
                        </Dialog>
                      )}
                    </div>

                    {/* Slug handle with copy */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={handleCopyHandle}
                        className="text-[11px] sm:text-xs font-semibold text-[#00AA5B] hover:text-[#00AA5B]/80 flex items-center gap-1 cursor-pointer"
                        title="Salin handle toko"
                      >
                        <span>@{shop.slug}</span>
                        {copiedHandle ? (
                          <Check className="w-3 h-3 text-[#00AA5B]" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                      {shop.location?.city && (
                        <>
                          <span className="text-slate-300">•</span>
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              [shop.location.address, shop.location.district, shop.location.city, shop.location.province, "Indonesia"]
                                .filter(Boolean)
                                .join(", ") || `${shop.location.city}, Indonesia`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] sm:text-xs text-slate-500 hover:text-[#00AA5B] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                            title="Buka lokasi toko di Google Maps"
                          >
                            <MapPin className="w-3 h-3 text-slate-400 group-hover:text-[#00AA5B]" />
                            <span>{shop.location.city}</span>
                            <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                          </a>
                        </>
                      )}
                      {shop.tagline && (
                        <>
                          <span className="text-slate-300 hidden md:inline">•</span>
                          <span className="text-[11px] sm:text-xs text-slate-500 italic hidden md:inline font-medium">
                            "{shop.tagline}"
                          </span>
                        </>
                      )}
                    </div>

                    {/* Inline Rating · Sold · Info Line (right under handle) */}
                    <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-600 pt-0.5">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                        <Star
                          className={cn(
                            "w-3.5 h-3.5 shrink-0",
                            shopReviewStats.totalReviews > 0
                              ? "text-[#FFC400] fill-[#FFC400]"
                              : "text-slate-300 fill-slate-200"
                          )}
                        />
                        <span>
                          {shopReviewStats.totalReviews > 0
                            ? shopReviewStats.ratingAvg.toFixed(1).replace(".", ",")
                            : "0,0"}
                        </span>
                      </span>
                      <span className="text-slate-500">
                        ({shopReviewStats.totalReviews} ulasan)
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600 font-medium">
                        {totalProductsSold} terjual
                      </span>
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            title="Informasi jumlah terjual"
                            aria-label="Informasi jumlah terjual"
                            className="inline-flex items-center justify-center rounded-full text-slate-400 hover:text-[#00AA5B] focus:outline-none focus:ring-2 focus:ring-[#00AA5B]/30 transition-colors cursor-pointer"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="start"
                          sideOffset={8}
                          className="w-[290px] sm:w-[330px] rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xl space-y-2"
                        >
                          <p className="text-sm font-bold text-slate-900">
                            {totalProductsSold.toLocaleString("id-ID")} terjual
                          </p>
                          <p className="text-xs text-slate-700 leading-relaxed">
                            Total item produk digital yang berhasil terkirim dan diselesaikan sejak toko ini aktif di MarketPointID. Dihitung berdasarkan jumlah unit (contoh: 1 transaksi berisi 5 item dihitung 5).
                          </p>
                          <p className="text-[11px] text-slate-500 leading-relaxed pt-0.5">
                            Pesanan yang masih dalam proses pengiriman atau masa proteksi escrow belum termasuk dalam hitungan ini.
                          </p>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>
                </div>

                {/* Right Column: CTA Buttons */}
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    onClick={handleChat}
                    className="flex-1 sm:flex-initial h-9 px-4 sm:px-5 rounded-lg border border-[#00AA5B] bg-white hover:bg-[#00AA5B]/5 font-bold text-[#00AA5B] text-xs shadow-none transition-all active:scale-95 cursor-pointer"
                  >
                    <span>Chat Penjual</span>
                  </Button>

                  <Button
                    variant="outline"
                    onClick={handleToggleFollow}
                    disabled={followLoading}
                    className={cn(
                      "flex-1 sm:flex-initial h-9 px-4 sm:px-5 rounded-lg border border-[#00AA5B] font-bold text-[#00AA5B] text-xs shadow-none transition-all active:scale-95 cursor-pointer",
                      isFollowing
                        ? "bg-[#00AA5B]/10 hover:bg-[#00AA5B]/15"
                        : "bg-white hover:bg-[#00AA5B]/5"
                    )}
                  >
                    <span>{isFollowing ? "Mengikuti" : "Follow"}</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleShare}
                    className="h-9 w-9 rounded-lg border border-slate-200 hover:border-[#00AA5B] hover:text-[#00AA5B] hover:bg-[#00AA5B]/5 text-slate-600 transition-all active:scale-95 cursor-pointer shadow-none"
                    title="Bagikan tautan toko"
                  >
                    <Share2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* Bottom 2-Card Row: Left = Produk/Pengikut/Sukses | Right = 2x2 Performance Card */}
              <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-3">
                {/* Left Card: Produk, Pengikut, Sukses */}
                <div className="lg:col-span-5 rounded-xl bg-[#F6F8FA] px-3 py-3 sm:px-4 sm:py-3.5 grid grid-cols-3 divide-x divide-slate-200/70 items-center text-center">
                  <div className="px-2 space-y-0.5">
                    <p className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                      {shopProducts.length}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">Produk</p>
                  </div>

                  <div className="px-2 space-y-0.5">
                    <p className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                      {formatFollowers(followersCount)}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">Pengikut</p>
                  </div>

                  <div className="px-2 space-y-0.5">
                    <p
                      className={cn(
                        "text-sm sm:text-base font-bold leading-tight",
                        shopPerfStats.successRate !== null
                          ? "text-[#00AA5B]"
                          : "text-slate-400"
                      )}
                    >
                      {formattedSuccessRate}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">Sukses</p>
                  </div>
                </div>

                {/* Right Card: Real-Time Shop Performance Summary (2x2 grid) */}
                <div className="lg:col-span-7 rounded-xl bg-[#F6F8FA] px-4 py-3.5 sm:px-5 sm:py-3.5 grid grid-cols-2 gap-x-4 gap-y-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Zap className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 leading-tight truncate">
                        {formattedDeliverySpeed}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
                        kirim (30 hari)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 min-w-0">
                    <Package className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 leading-tight truncate">
                        {shopPerfStats.completed30d} pesanan
                      </p>
                      <p className="text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
                        selesai (30 hari)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 min-w-0">
                    <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <p
                        className={cn(
                          "text-xs font-bold leading-tight truncate",
                          operationalStatus.isOpen ? "text-[#00AA5B]" : "text-slate-600"
                        )}
                      >
                        {operationalStatus.headline}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
                        {operationalStatus.subline}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 leading-tight truncate">
                        {positiveReviewPct ?? "Belum ada"}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
                        ulasan positif (★4–5)
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* STICKY NAVIGATION TABS (CLEAN UNDERLINE STYLE)                            */}
        {/* ========================================================================= */}
        <div ref={tabSentinelRef} className="h-0 w-full pointer-events-none" />
        <div
          className={cn(
            "sticky top-14 lg:top-16 z-30 mb-5 bg-white/95 backdrop-blur-md transition-shadow duration-200 border-b border-slate-100",
            isTabsSticky ? "shadow-[0_2px_10px_rgba(15,23,42,0.05)]" : "shadow-none"
          )}
        >
          <div className="max-w-screen-xl mx-auto px-4 md:px-6 flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab("products")}
              className={cn(
                "flex items-center gap-1.5 py-3 sm:py-3.5 text-xs sm:text-sm whitespace-nowrap transition-all border-b-[2.5px] font-medium cursor-pointer shrink-0",
                activeTab === "products"
                  ? "border-[#00AA5B] text-[#00AA5B] font-bold"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              )}
            >
              <span>Semua Produk</span>
              {!loadingShopProducts && (
                <span className={cn("text-[11px] font-semibold", activeTab === "products" ? "text-[#00AA5B]" : "text-slate-400")}>
                  ({decoratedProducts.length})
                </span>
              )}
            </button>

            {canUseVouchersFeature && (
              <button
                type="button"
                onClick={() => setActiveTab("vouchers")}
                className={cn(
                  "flex items-center gap-1.5 py-3 sm:py-3.5 text-xs sm:text-sm whitespace-nowrap transition-all border-b-[2.5px] font-medium cursor-pointer shrink-0",
                  activeTab === "vouchers"
                    ? "border-[#00AA5B] text-[#00AA5B] font-bold"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                )}
              >
                <span>Voucher Toko</span>
                {shopVouchers.length > 0 && (
                  <span className={cn("text-[11px] font-semibold", activeTab === "vouchers" ? "text-[#00AA5B]" : "text-slate-400")}>
                    ({shopVouchers.length})
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab("reviews")}
              className={cn(
                "flex items-center gap-1.5 py-3 sm:py-3.5 text-xs sm:text-sm whitespace-nowrap transition-all border-b-[2.5px] font-medium cursor-pointer shrink-0",
                activeTab === "reviews"
                  ? "border-[#00AA5B] text-[#00AA5B] font-bold"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              )}
            >
              <span>Ulasan</span>
              {shopReviewStats.totalReviews > 0 && (
                <span className={cn("text-[11px] font-semibold", activeTab === "reviews" ? "text-[#00AA5B]" : "text-slate-400")}>
                  ({shopReviewStats.totalReviews})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("about")}
              className={cn(
                "flex items-center gap-1.5 py-3 sm:py-3.5 text-xs sm:text-sm whitespace-nowrap transition-all border-b-[2.5px] font-medium cursor-pointer shrink-0",
                activeTab === "about"
                  ? "border-[#00AA5B] text-[#00AA5B] font-bold"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              )}
            >
              <span>Tentang Toko</span>
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TAB CONTENTS                                                              */}
        {/* ========================================================================= */}
        <div className="max-w-screen-xl mx-auto px-4 md:px-6">
          {/* TAB 1: PRODUK TOKO */}
          {activeTab === "products" && (
            <div className="space-y-5">
              {/* Flash Sale Banner if Active */}
              {activeShopFlashSale && (
                <div className="relative overflow-hidden px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl bg-gradient-to-r from-[#D91656] via-[#FF385C] to-[#FF7A18] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_8px_24px_-8px_rgba(255,56,92,0.45)]">
                  {/* Decorative subtle glow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-10 -right-10 w-44 h-44 rounded-full bg-amber-300/25 blur-2xl"
                  />

                  <div className="relative z-10 flex items-center gap-3 min-w-0">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center font-black italic text-[15px] sm:text-base tracking-wide leading-none uppercase drop-shadow-xs">
                          <span>F</span>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/assets/icon/bolt.gif"
                            alt="L"
                            className="w-4 h-4 -mx-0.5 object-contain shrink-0"
                          />
                          <span>ASH</span>
                          <span className="ml-1 font-extrabold not-italic text-amber-200">SALE</span>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-xs border border-white/15 text-[10.5px] font-bold">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/assets/icon/fire.gif"
                            alt=""
                            className="w-3 h-3 object-contain shrink-0"
                          />
                          {activeShopFlashSale.products?.length || 0} Produk
                        </span>
                      </div>
                      <p className="text-[11.5px] sm:text-xs text-white/90 font-medium truncate">
                        Harga spesial kilat sebelum kuota atau waktu promo berakhir.
                      </p>
                    </div>
                  </div>

                  <div className="relative z-10 inline-flex items-center gap-1.5 self-start sm:self-center bg-black/25 backdrop-blur-sm border border-white/15 px-3 py-1.5 rounded-full shrink-0">
                    <Clock className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                    <span className="text-[11px] text-white/85 font-medium">
                      Berakhir dalam
                    </span>
                    <span className="font-mono text-white font-bold text-xs tabular-nums tracking-tight">
                      {formatCountdown(Math.max(0, Math.floor((new Date(activeShopFlashSale.endTime).getTime() - nowTime) / 1000)))}
                    </span>
                  </div>
                </div>
              )}

              {/* Product Grid Render */}
              {loadingShopProducts ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4 animate-in fade-in duration-300">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div
                      key={i}
                      className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden flex flex-col"
                    >
                      <Skeleton className="aspect-square w-full rounded-none bg-slate-100" />
                      <div className="p-3 sm:p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                        <div className="space-y-1.5">
                          <Skeleton className="h-3.5 w-full rounded-md bg-slate-100" />
                          <Skeleton className="h-3.5 w-3/4 rounded-md bg-slate-100" />
                        </div>
                        <div className="space-y-2 pt-2">
                          <Skeleton className="h-4 w-1/2 rounded-md bg-slate-100" />
                          <div className="flex items-center justify-between pt-1">
                            <Skeleton className="h-3 w-12 rounded-md bg-slate-100" />
                            <Skeleton className="h-3 w-14 rounded-md bg-slate-100" />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : decoratedProducts.length === 0 ? (
                <div className="text-center py-16 px-4 bg-white rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
                  <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <Package className="w-7 h-7" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">Belum Ada Produk</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Toko ini belum menambahkan produk aktif ke dalam etalase toko.
                  </p>
                </div>
              ) : (
                <ProductGrid
                  products={decoratedProducts}
                  nowTime={nowTime}
                  showUpcomingBadge={true}
                />
              )}
            </div>
          )}

          {/* TAB 2: VOUCHER TOKO */}
          {activeTab === "vouchers" && canUseVouchersFeature && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {vouchersLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
                  ))}
                </div>
              ) : shopVouchers.length === 0 ? (
                <div className="text-center py-20 px-4 bg-white rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
                  <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <Ticket className="w-7 h-7" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">Belum Ada Voucher Aktif</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Toko ini belum merilis voucher diskon saat ini. Silakan cek kembali secara berkala.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {shopVouchers.map((v) => {
                    const isExpired = v.isExpired;
                    const isInactive = v.status === "INACTIVE";
                    const isUnavailable = isExpired || isInactive || (v.quota > 0 && v.used >= v.quota);
                    const remaining = Math.max(0, v.quota - v.used);
                    const isCopied = copiedVoucherId === v.id;

                    return (
                      <div
                        key={v.id}
                        className={cn(
                          "group relative flex items-stretch bg-white rounded-2xl border transition-all overflow-hidden",
                          isUnavailable
                            ? "border-slate-200/80 opacity-60 grayscale"
                            : "border-slate-200/80 hover:border-[#00AA5B]/45 hover:shadow-[0_6px_20px_-8px_rgba(0,170,91,0.22)]"
                        )}
                      >
                        {/* Exact Semicircle Ticket Notches aligned with left-[104px] divider */}
                        <span
                          aria-hidden="true"
                          className="absolute -top-2 left-[104px] -translate-x-1/2 w-4 h-4 rounded-full bg-background border border-slate-200/80 z-20 pointer-events-none"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-2 left-[104px] -translate-x-1/2 w-4 h-4 rounded-full bg-background border border-slate-200/80 z-20 pointer-events-none"
                        />

                        {/* LEFT TICKET STUB (104px exact) */}
                        <div
                          className={cn(
                            "relative w-[104px] shrink-0 px-2.5 py-3.5 flex flex-col items-center justify-center text-center select-none text-white overflow-hidden",
                            isUnavailable
                              ? "bg-slate-400"
                              : "bg-gradient-to-br from-[#00B862] via-[#00AA5B] to-[#008A49]"
                          )}
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-6 -left-6 w-16 h-16 rounded-full bg-white/15 blur-lg"
                          />
                          <span className="relative z-10 text-[9px] font-bold uppercase tracking-widest text-white/90">
                            {v.type === "percentage" ? "Diskon" : "Potongan"}
                          </span>
                          <div className="relative z-10 text-[24px] font-black tracking-tight leading-none my-1">
                            {v.type === "percentage" ? `${v.value}%` : `Rp${Math.round(v.value / 1000)}rb`}
                          </div>
                          {v.maxDiscount && v.type === "percentage" ? (
                            <span className="relative z-10 text-[9.5px] font-medium text-white/90 leading-tight">
                              maks. Rp{Math.round(v.maxDiscount / 1000)}rb
                            </span>
                          ) : (
                            <span className="relative z-10 text-[9.5px] font-medium text-white/85 leading-tight">
                              Voucher Toko
                            </span>
                          )}
                        </div>

                        {/* DASHED PERFORATION LINE */}
                        <div className="w-0 self-stretch border-r border-dashed border-slate-200/90 shrink-0" />

                        {/* RIGHT CONTENT */}
                        <div className="flex-1 px-3.5 py-3 flex flex-col justify-between gap-2.5 min-w-0 bg-white">
                          <div className="space-y-1.5">
                            {/* Top Row: Code + Status */}
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-[#00AA5B] font-mono text-[11px] font-extrabold tracking-wider border border-emerald-200/70 truncate">
                                <Ticket className="w-3 h-3 shrink-0" />
                                <span className="truncate">{v.code}</span>
                              </span>

                              {isUnavailable ? (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                                  {isExpired ? "Habis" : isInactive ? "Nonaktif" : "Habis"}
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold text-[#00AA5B] shrink-0">
                                  {v.quota > 0 ? `Sisa ${remaining}` : "Tersedia"}
                                </span>
                              )}
                            </div>

                            {/* Condition & Scope */}
                            <div className="space-y-0.5">
                              <p className="text-[12.5px] font-bold text-slate-900 leading-snug truncate">
                                {(v.minPurchase || 0) > 0
                                  ? `Min. belanja Rp${(v.minPurchase || 0).toLocaleString("id-ID")}`
                                  : "Tanpa minimum belanja"}
                              </p>
                              <div className="flex items-center gap-2 text-[10.5px] text-slate-500">
                                <span className="truncate">
                                  {v.scope === "SPECIFIC_PRODUCTS" ? "Produk pilihan" : "Semua produk"}
                                </span>
                                {v.expiry && (
                                  <>
                                    <span className="text-slate-300">•</span>
                                    <span className="inline-flex items-center gap-0.5 shrink-0">
                                      <Clock className="w-3 h-3 shrink-0" />
                                      <span>{v.expiry}</span>
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Bottom CTA Row */}
                          <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                            <Button
                              size="sm"
                              disabled={isUnavailable}
                              onClick={() => handleCopyVoucher(v.code, v.id)}
                              className={cn(
                                "h-7.5 px-3 rounded-lg text-[11.5px] font-bold transition-all cursor-pointer shadow-none",
                                isUnavailable
                                  ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                                  : isCopied
                                    ? "bg-emerald-600 text-white"
                                    : "bg-[#00AA5B] hover:bg-[#00944F] text-white"
                              )}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3 mr-1" />
                                  <span>Disalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 mr-1" />
                                  <span>Salin Kode</span>
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ULASAN TOKO */}
          {activeTab === "reviews" && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {/* Rating Summary Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 sm:p-8">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-center">
                  {/* Left: Overall Score */}
                  <div className="md:col-span-4 flex flex-col items-center text-center space-y-2 border-b md:border-b-0 md:border-r border-slate-100 pb-6 md:pb-0">
                    <div className="flex items-baseline gap-1">
                      <h2 className="text-4xl sm:text-5xl font-black text-slate-900">
                        {shopReviewStats.totalReviews > 0 ? shopReviewStats.ratingAvg.toFixed(1) : "0.0"}
                      </h2>
                      <span className="text-lg font-bold text-slate-400">/ 5.0</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={cn(
                            "w-4 sm:w-5 h-4 sm:h-5",
                            shopReviewStats.totalReviews > 0
                              ? s <= Math.round(shopReviewStats.ratingAvg)
                                ? "text-[#FFC400] fill-[#FFC400]"
                                : "text-slate-200 fill-slate-100"
                              : "text-slate-200 fill-slate-100"
                          )}
                        />
                      ))}
                    </div>
                    <p className="text-xs font-semibold text-slate-500 mt-1">
                      {shopReviewStats.totalReviews > 0
                        ? `Berdasarkan ${shopReviewStats.totalReviews} ulasan terverifikasi`
                        : "Belum ada ulasan dari pembeli"}
                    </p>
                  </div>

                  {/* Right: Star Distribution Bars */}
                  <div className="md:col-span-8 space-y-2">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = shopReviewStats.starCounts[star as 1 | 2 | 3 | 4 | 5] || 0;
                      const pct =
                        shopReviewStats.totalReviews > 0
                          ? Math.round((count / shopReviewStats.totalReviews) * 100)
                          : 0;
                      return (
                        <div key={star} className="flex items-center gap-3">
                          <div className="flex items-center gap-1 w-10 shrink-0 text-xs font-bold text-slate-700">
                            <Star className="w-3.5 h-3.5 text-[#FFC400] fill-[#FFC400]" />
                            <span>{star}</span>
                          </div>
                          <Progress value={pct} className="h-2 rounded-full bg-slate-100 flex-1" />
                          <span className="text-[11px] font-medium text-slate-400 w-12 text-right">
                            {count} ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Review List & Sort Header */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Daftar Ulasan ({shopReviewStats.totalReviews})
                  </h3>
                  <Select value={shopReviewSort} onValueChange={(val: any) => setShopReviewSort(val)}>
                    <SelectTrigger className="w-40 h-9 rounded-xl border-slate-200 bg-white text-xs font-semibold">
                      <SelectValue placeholder="Urutkan" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-slate-200">
                      <SelectItem value="newest" className="text-xs">Ulasan Terbaru</SelectItem>
                      <SelectItem value="highest" className="text-xs">Rating Tertinggi</SelectItem>
                      <SelectItem value="lowest" className="text-xs">Rating Terendah</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {loadingShopReviews ? (
                  <div className="space-y-3 animate-in fade-in duration-300">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Skeleton className="w-9 h-9 rounded-full bg-slate-100" />
                            <div className="space-y-1.5">
                              <Skeleton className="h-3.5 w-24 rounded-md bg-slate-100" />
                              <Skeleton className="h-3 w-16 rounded-md bg-slate-100" />
                            </div>
                          </div>
                          <Skeleton className="h-3.5 w-16 rounded-md bg-slate-100" />
                        </div>
                        <Skeleton className="h-4 w-full rounded-md bg-slate-100" />
                        <Skeleton className="h-4 w-2/3 rounded-md bg-slate-100" />
                      </div>
                    ))}
                  </div>
                ) : shopReviews.length === 0 ? (
                  <div className="text-center py-14 px-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-2">
                    <div className="w-12 h-12 rounded-full bg-emerald-50 text-[#00AA5B] flex items-center justify-center mx-auto">
                      <Star className="w-6 h-6 fill-emerald-100" />
                    </div>
                    <p className="text-sm font-bold text-slate-800">Toko Ini Belum Memiliki Ulasan</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Ulasan dari pembeli yang telah menyelesaikan pesanan di toko ini akan otomatis ditampilkan di sini.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {shopReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-3 hover:border-slate-300 transition-all"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9 rounded-full border border-slate-200">
                              {rev.userAvatar && !rev.userAvatar.includes("duck") && !rev.isAnonymous ? (
                                <AvatarImage src={rev.userAvatar} alt={rev.userName} />
                              ) : (
                                <AvatarFallback className="bg-emerald-50 text-[#00AA5B] text-xs font-bold">
                                  {rev.userName ? rev.userName.substring(0, 1).toUpperCase() : "U"}
                                </AvatarFallback>
                              )}
                            </Avatar>
                            <div>
                              <p className="text-xs font-bold text-slate-900">
                                {rev.userName || "Pembeli MarketPointID"}
                              </p>
                              <div className="flex items-center gap-1 mt-0.5">
                                {[...Array(5)].map((_, i) => (
                                  <Star
                                    key={i}
                                    className={cn(
                                      "w-3 h-3",
                                      i < Number(rev.rating)
                                        ? "text-[#FFC400] fill-[#FFC400]"
                                        : "text-slate-200 fill-slate-100"
                                    )}
                                  />
                                ))}
                                <span className="text-[10px] text-slate-400 font-medium ml-1.5">
                                  {new Date(rev.createdAt).toLocaleDateString("id-ID", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })}
                                </span>
                              </div>
                            </div>
                          </div>

                          <Badge variant="outline" className="text-[9px] font-bold bg-emerald-50 text-[#00AA5B] border-emerald-200 shrink-0">
                            Terverifikasi
                          </Badge>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-normal">
                          "{rev.comment || `Memberikan penilaian rating ${rev.rating} bintang.`}"
                        </p>

                        {rev.productName && (
                          <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2">
                            <ShoppingBag className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                            <span className="text-[11px] font-medium text-slate-600 truncate">
                              {rev.productName}
                            </span>
                          </div>
                        )}

                        {rev.sellerReply && (
                          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#00AA5B]">
                              Balasan Penjual:
                            </span>
                            <p className="text-xs text-slate-700 leading-relaxed">{rev.sellerReply}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: TENTANG TOKO */}
          {activeTab === "about" && (() => {
            const now = new Date();
            const currentHour = now.getHours();
            const currentMinute = now.getMinutes();
            const currentTimeMinutes = currentHour * 60 + currentMinute;

            const parseTimeToMinutes = (timeStr?: string) => {
              if (!timeStr) return 0;
              const [h, m] = timeStr.split(":").map(Number);
              return (h || 0) * 60 + (m || 0);
            };

            const todayDay = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][now.getDay()];
            const scheduleList = Array.isArray(shop.operational?.schedule) ? shop.operational.schedule : [];
            const todaySched = scheduleList.find((s: any) => s.day === todayDay);

            const isOpenNow = todaySched
              ? todaySched.active &&
              currentTimeMinutes >= parseTimeToMinutes(todaySched.open) &&
              currentTimeMinutes <= parseTimeToMinutes(todaySched.close)
              : true;

            const formatWaLink = (phone: string) => {
              let clean = (phone || "").replace(/[^0-9]/g, "");
              if (clean.startsWith("0")) clean = "62" + clean.substring(1);
              return clean;
            };

            const hasDirectContacts = Boolean(shop.whatsapp || shop.email || shop.website);
            const hasSocials = Boolean(
              shop.socials?.telegram ||
              shop.socials?.instagram ||
              shop.socials?.facebook ||
              shop.socials?.tiktok ||
              shop.socials?.youtube ||
              shop.socials?.twitter
            );

            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 animate-in fade-in duration-300">
                {/* Left Column (8 Cols): Profil, Jam Operasional, Kontak & Medsos */}
                <div className="lg:col-span-8 space-y-5">

                  {/* 1. Main Profile & Highlights Card */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 sm:p-6 space-y-4">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3.5 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                          <Store className="w-4.5 h-4.5" />
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-slate-900">
                            Tentang Toko
                          </h3>
                          <p className="text-[11px] text-slate-400">Informasi identitas dan keunggulan {shop.name}</p>
                        </div>
                      </div>

                      {shop.tagline && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-[#00AA5B] text-xs font-semibold border border-emerald-100 self-start sm:self-auto">
                          <Sparkles className="w-3 h-3 text-[#00AA5B]" />
                          <span>{shop.tagline}</span>
                        </div>
                      )}
                    </div>

                    {/* Description text */}
                    <div className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line font-normal">
                      {shop.description ||
                        `${shop.name} adalah penjual terdaftar di MarketPointID yang menyediakan produk digital, lisensi resmi, template perangkat lunak, dan layanan teknologi terpercaya.`}
                    </div>

                    {/* Quick Highlights Summary Strip */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      {/* Lokasi */}
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <MapPin className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold tracking-wider text-slate-400">Lokasi Asal</p>
                            <p className="text-xs font-semibold text-slate-800 truncate">
                              {shop.location?.city ? `${shop.location.city}${shop.location.province ? `, ${shop.location.province}` : ''}` : 'Indonesia'}
                            </p>
                            {shop.location?.address && (
                              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1" title={shop.location.address}>
                                {shop.location.address}
                              </p>
                            )}
                          </div>
                        </div>
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            [shop.location?.address, shop.location?.district, shop.location?.city, shop.location?.province, "Indonesia"]
                              .filter(Boolean)
                              .join(", ") || (shop.location?.city ? `${shop.location.city}, Indonesia` : "Indonesia")
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#00AA5B] bg-emerald-50 hover:bg-emerald-100 transition-colors shrink-0 shadow-2xs border border-emerald-100"
                          title="Buka lokasi nyata di Google Maps"
                        >
                          <MapPin className="w-3 h-3 text-[#00AA5B]" />
                          <span>Buka Maps</span>
                          <ExternalLink className="w-3 h-3 text-[#00AA5B]" />
                        </a>
                      </div>

                      {/* Jam Buka Hari Ini */}
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-2.5">
                        <Clock className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold tracking-wider text-slate-400">Jam Layanan Chat / Customer Support</p>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={cn(
                                "inline-block w-2 h-2 rounded-full shrink-0",
                                isOpenNow ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                              )}
                            />
                            <p className="text-xs font-semibold text-slate-800 truncate">
                              {isOpenNow ? "Buka Sekarang" : (todaySched?.active ? `${todaySched.open} - ${todaySched.close}` : "Tutup")}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Pesanan Otomatis */}
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-2.5">
                        <Zap className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold tracking-wider text-slate-400">Jam Pengiriman</p>
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            Instan 24 Jam Nonstop
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Warranty & Store Policy Box (if configured) */}
                    {shop.warrantyPolicy && (
                      <div className="mt-3 p-4 rounded-xl bg-emerald-50/50 border border-emerald-100 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#00AA5B]">
                          <ShieldCheck className="w-4 h-4" />
                          <span>Kebijakan & Jaminan Garansi Toko</span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line pl-5.5">
                          {shop.warrantyPolicy}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* 2. Operational Schedule & Support Card */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2 pb-3.5 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                          <Clock className="w-4.5 h-4.5" />
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-slate-900">
                            Jam Operasional Toko & Layanan Chat
                          </h3>
                          <p className="text-[11px] text-slate-400">Jadwal operasional aktif toko setiap minggu</p>
                        </div>
                      </div>

                      <Badge
                        className={cn(
                          "text-[10px] font-bold border px-2.5 py-0.5",
                          isOpenNow
                            ? "bg-emerald-50 text-[#00AA5B] border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        )}
                      >
                        {isOpenNow ? "● Buka Sekarang" : "● Sedang Tutup"}
                      </Badge>
                    </div>

                    {/* Support Note Callout */}
                    {shop.operational?.supportNote ? (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-3">
                        <Headphones className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-slate-900">Catatan Dukungan & Jam Respon Chat</p>
                          <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                            {shop.operational.supportNote}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-2.5">
                        <Headphones className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          Pemesanan otomatis instan berjalan 24 jam nonstop. Layanan support, tanya jawab teknis dan pesan chat aktif pada jam kerja reguler.
                        </p>
                      </div>
                    )}

                    {/* Sleek Schedule Table */}
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 overflow-hidden bg-slate-50/30">
                      {scheduleList.length > 0 ? (
                        scheduleList.map((sch: any, idx: number) => {
                          const isToday = sch.day === todayDay;
                          return (
                            <div
                              key={idx}
                              className={cn(
                                "flex items-center justify-between px-3.5 py-2.5 text-xs transition-colors",
                                isToday ? "bg-emerald-50/70 font-bold" : "hover:bg-slate-50"
                              )}
                            >
                              <div className="flex items-center gap-2">
                                <span className={cn(isToday ? "text-[#00AA5B] font-bold" : "text-slate-700")}>
                                  {sch.day}
                                </span>
                                {isToday && (
                                  <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-[#00AA5B] text-white">
                                    Hari Ini
                                  </span>
                                )}
                              </div>
                              <span
                                className={cn(
                                  "text-[11px]",
                                  sch.active
                                    ? isToday
                                      ? "text-[#00AA5B] font-bold"
                                      : "text-slate-800 font-medium"
                                    : "text-slate-400"
                                )}
                              >
                                {sch.active ? `${sch.open || "08:00"} - ${sch.close || "20:00"} WIB` : "Tutup / Libur"}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-3 text-center text-xs text-slate-500">
                          Toko ini melayani pesanan setiap hari secara online 24 jam.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 3. Contact & Socials Card (if configured) */}
                  {(hasDirectContacts || hasSocials) && (
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 sm:p-6 space-y-4">
                      <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                            <Globe className="w-4.5 h-4.5" />
                          </div>
                          <div>
                            <h3 className="text-sm sm:text-base font-bold text-slate-900">
                              Kontak & Media Sosial Resmi
                            </h3>
                            <p className="text-[11px] text-slate-400">Saluran komunikasi langsung dan akun resmi toko</p>
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">Klik untuk membuka</span>
                      </div>

                      {/* Direct Contacts Row */}
                      {hasDirectContacts && (
                        <div className="space-y-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 ml-1">
                            Saluran Komunikasi Langsung
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* WhatsApp */}
                            {shop.whatsapp && (
                              <a
                                href={`https://wa.me/${formatWaLink(shop.whatsapp)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between p-3 rounded-xl bg-slate-50/80 hover:bg-emerald-50/60 border border-slate-200/80 hover:border-emerald-300 transition-all group cursor-pointer"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-[#25D366]/10 text-[#25D366] flex items-center justify-center shrink-0">
                                    <Phone className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-bold text-slate-900 group-hover:text-[#00AA5B]">WhatsApp CS</p>
                                    <p className="text-[11px] text-slate-500 truncate">{shop.whatsapp}</p>
                                  </div>
                                </div>
                                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00AA5B] shrink-0" />
                              </a>
                            )}

                            {/* Email */}
                            {shop.email && (
                              <a
                                href={`mailto:${shop.email}`}
                                className="flex items-center justify-between p-3 rounded-xl bg-slate-50/80 hover:bg-red-50/60 border border-slate-200/80 hover:border-red-300 transition-all group cursor-pointer"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-red-50 text-[#EA4335] flex items-center justify-center shrink-0">
                                    <Mail className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-bold text-slate-900 group-hover:text-[#EA4335]">Email Dukungan</p>
                                    <p className="text-[11px] text-slate-500 truncate">{shop.email}</p>
                                  </div>
                                </div>
                                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#EA4335] shrink-0" />
                              </a>
                            )}

                            {/* Website */}
                            {shop.website && (
                              <a
                                href={shop.website.startsWith("http") ? shop.website : `https://${shop.website}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between p-3 rounded-xl bg-slate-50/80 hover:bg-emerald-50/60 border border-slate-200/80 hover:border-emerald-300 transition-all group cursor-pointer"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                                    <Globe className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-bold text-slate-900 group-hover:text-[#00AA5B]">Website Resmi</p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {shop.website.replace(/^https?:\/\//, "")}
                                    </p>
                                  </div>
                                </div>
                                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00AA5B] shrink-0" />
                              </a>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Socials Media Chips */}
                      {hasSocials && (
                        <div className="space-y-2 pt-2 border-t border-slate-100">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 ml-1">
                            Media Sosial Toko
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Instagram */}
                            {shop.socials?.instagram && (
                              <a
                                href={`https://instagram.com/${shop.socials.instagram.replace("@", "")}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-pink-50/60 border border-slate-200/80 hover:border-pink-300 text-xs text-slate-700 transition-all cursor-pointer"
                              >
                                <Instagram className="w-3.5 h-3.5 text-[#E4405F]" />
                                <span className="font-semibold">@{shop.socials.instagram.replace("@", "")}</span>
                              </a>
                            )}

                            {/* Telegram */}
                            {shop.socials?.telegram && (
                              <a
                                href={
                                  shop.socials.telegram.startsWith("http")
                                    ? shop.socials.telegram
                                    : `https://t.me/${shop.socials.telegram.replace("@", "")}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-sky-50/60 border border-slate-200/80 hover:border-sky-300 text-xs text-slate-700 transition-all cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5 text-[#229ED9]" />
                                <span className="font-semibold">
                                  {shop.socials.telegram.startsWith("@")
                                    ? shop.socials.telegram
                                    : `@${shop.socials.telegram.replace(/^https?:\/\/t\.me\//, "")}`}
                                </span>
                              </a>
                            )}

                            {/* TikTok */}
                            {shop.socials?.tiktok && (
                              <a
                                href={`https://tiktok.com/@${shop.socials.tiktok.replace("@", "")}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 hover:border-slate-300 text-xs text-slate-700 transition-all cursor-pointer"
                              >
                                <span className="font-black text-[10px] text-slate-900">TT</span>
                                <span className="font-semibold">@{shop.socials.tiktok.replace("@", "")}</span>
                              </a>
                            )}

                            {/* YouTube */}
                            {shop.socials?.youtube && (
                              <a
                                href={
                                  shop.socials.youtube.startsWith("http")
                                    ? shop.socials.youtube
                                    : `https://youtube.com/${shop.socials.youtube.startsWith("@") ? shop.socials.youtube : "@" + shop.socials.youtube}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-red-50/60 border border-slate-200/80 hover:border-red-300 text-xs text-slate-700 transition-all cursor-pointer"
                              >
                                <Youtube className="w-3.5 h-3.5 text-[#FF0000]" />
                                <span className="font-semibold">YouTube</span>
                              </a>
                            )}

                            {/* X / Twitter */}
                            {shop.socials?.twitter && (
                              <a
                                href={`https://x.com/${shop.socials.twitter.replace("@", "")}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 hover:border-slate-300 text-xs text-slate-700 transition-all cursor-pointer"
                              >
                                <Twitter className="w-3.5 h-3.5 text-slate-900" />
                                <span className="font-semibold">@{shop.socials.twitter.replace("@", "")}</span>
                              </a>
                            )}

                            {/* Facebook */}
                            {shop.socials?.facebook && (
                              <a
                                href={
                                  shop.socials.facebook.startsWith("http")
                                    ? shop.socials.facebook
                                    : `https://facebook.com/${shop.socials.facebook}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200/80 hover:border-blue-300 text-xs text-slate-700 transition-all cursor-pointer"
                              >
                                <Facebook className="w-3.5 h-3.5 text-[#1877F2]" />
                                <span className="font-semibold">Facebook</span>
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                </div>

                {/* Right Column (4 Cols): Jaminan Belanja Aman (Sticky) */}
                <div className="lg:col-span-4 space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4 lg:sticky lg:top-32">
                    <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
                      <ShieldCheck className="w-4.5 h-4.5 text-[#00AA5B]" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Jaminan Belanja Aman
                      </h4>
                    </div>

                    <div className="space-y-4 text-xs">
                      {/* Escrow */}
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-900">Rekening Bersama (Escrow)</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                            Dana pembayaran Anda aman disimpan platform hingga produk Anda terima dan aktif dengan normal.
                          </p>
                        </div>
                      </div>

                      {/* Instant Delivery */}
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <Zap className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-900">Pengiriman Otomatis Instan</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                            Akses unduhan dan lisensi langsung terbit seketika di email dan dashboard akun Anda.
                          </p>
                        </div>
                      </div>

                      {/* CS Support */}
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                          <Award className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-900">Pusat Mediasi & Bantuan</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                            Customer Support siap memfasilitasi klaim garansi bila terjadi kendala aktivasi produk.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100">
                      <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-100 flex items-center gap-2 text-xs text-[#00AA5B] font-bold">
                        <ShoppingBag className="w-4 h-4 shrink-0" />
                        <span>Transaksi Terlindungi 100%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </main>

      <MarketFooter />
    </div>
  );
}
