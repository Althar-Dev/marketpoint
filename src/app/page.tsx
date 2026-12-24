"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi
} from "@/components/ui/carousel";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Autoplay from "embla-carousel-autoplay";
import { HomeTopUpWidget } from "@/components/home-topup-widget";
import { rankProductsSmart } from "@/lib/product-ranking";
import {
  Star,
  LayoutGrid,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Wallet,
  Smartphone,
  SmartphoneNfc,
  Headphones,
  Dog,
  Monitor,
  MoreVertical,
  MapPin,
  Store,
  TrendingUp,
  Gamepad2,
  Zap,
  Droplets,
  Tv,
  Film,
  Ticket,
  Flame,
  Clock
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { cn } from "@/lib/utils";
import { useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { collection, doc, getDocs } from "firebase/firestore";
import Image from "next/image";
import Link from "next/link";
import { getProductActiveFlashSale, formatCountdown } from "@/lib/flash-sale";
import { PromoPriceBadge } from "@/components/promo-price-badge";
import { ProductCard } from "@/components/product-card";
import { ProductGrid } from "@/components/product-grid";
import { MobileHomeQuickBar } from "@/components/mobile-home-quick-bar";
import { MobileFlashSaleSection, MobileFlashSaleSkeleton } from "@/components/mobile-flash-sale-section";
import { DesktopHeroBanner } from "@/components/desktop-hero-banner";

const BANNERS = [
  { id: "banner-main", imageUrl: "/assets/banner/banner.png", desktopImageUrl: "/assets/banner/desktop-banner.png", title: "Main Promo" },
  { id: "banner-1", imageUrl: "/assets/banner/banner1.png", desktopImageUrl: "/assets/banner/desktop-banner1.png", title: "Promo 1" },
  { id: "banner-2", imageUrl: "/assets/banner/banner2.png", desktopImageUrl: "/assets/banner/desktop-banner2.png", title: "Promo 2" },
  { id: "banner-3", imageUrl: "/assets/banner/banner3.png", desktopImageUrl: "/assets/banner/desktop-banner3.png", title: "Promo 3" }
];

const QUICK_CHIPS = [
  { label: "Semua", icon: "/assets/icons/more.png", href: "/topup" },
  { label: "Pulsa & Paket Data", icon: "/assets/icons/pulsadata.png", href: "/topup?cat=pulsa" },
  { label: "Game", icon: "/assets/icons/game.png", href: "/topup?cat=game" },
  { label: "Voucher", icon: "/assets/icons/voucher.png", href: "/topup?cat=voucher" },
  { label: "E-Wallet", icon: "/assets/icons/ewallet.png", href: "/topup?cat=ewallet" },
  { label: "Listrik", icon: "/assets/icons/listrik.png", href: "/topup?cat=pln" },
  { label: "Air PDAM", icon: "/assets/icons/pdam.png", href: "/topup?cat=pdam" },
  { label: "TV Kabel", icon: "/assets/icons/tv.png", href: "/topup?q=TV" },
  { label: "Streaming", icon: "/assets/icons/stream.png", href: "/topup?q=Streaming" },
];

const MOBILE_MENU_ITEMS = [
  { label: "Pulsa & Data", icon: "/assets/icons/mobile/pulsa.png", href: "/topup?cat=pulsa" },
  { label: "Game", icon: "/assets/icons/mobile/game.png", href: "/topup?cat=game" },
  { label: "Voucher", icon: "/assets/icons/mobile/voucher.png", href: "/topup?cat=voucher" },
  { label: "E-Wallet", icon: "/assets/icons/mobile/ewallet.png", href: "/topup?cat=ewallet" },
  { label: "Listrik", icon: "/assets/icons/mobile/listrik.png", href: "/topup?cat=pln" },
  { label: "Air PDAM", icon: "/assets/icons/mobile/pdam.png", href: "/topup?cat=pdam" },
  { label: "TV Kabel", icon: "/assets/icons/mobile/tv.png", href: "/topup?q=TV" },
  { label: "Streaming", icon: "/assets/icons/mobile/stream.png", href: "/topup?q=Streaming" },
];

const BASE_TABS = [
  { id: "foryou", label: "For You" },
  { id: "deals", label: "" },
  { id: "official", label: "Official" },
];

function FlashSaleCountdown({ endTimeMs }: { endTimeMs: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <span className="font-black text-amber-300 font-mono text-sm ml-1">
      {formatCountdown(Math.max(0, Math.floor((endTimeMs - now) / 1000)))}
    </span>
  );
}

export default function MarketPage() {
  const [activeTab, setActiveTab] = useState("foryou");
  const [mounted, setMounted] = useState(false);
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);

  const autoplayPlugin = useRef(
    Autoplay({
      delay: 4000,
      stopOnInteraction: false,
    })
  );
  const autoplayPlugins = useMemo(() => [autoplayPlugin.current], []);
  const carouselOpts = useMemo(
    () => ({
      loop: true,
      align: "center" as const,
    }),
    []
  );

  const db = useFirestore();
  const publicSettingsRef = useMemoFirebase(
    () => (db ? doc(db, "settings", "public") : null),
    [db]
  );
  const { data: publicSettings } = useDoc(publicSettingsRef);
  const desktopBannerConfig = publicSettings?.banners?.desktop as
    | Record<string, boolean>
    | undefined;
  const mobileBannerConfig = publicSettings?.banners?.mobile as
    | Record<string, boolean>
    | undefined;

  const activeMobileBanners = useMemo(
    () => BANNERS.filter((b) => mobileBannerConfig?.[b.id] !== false),
    [mobileBannerConfig]
  );
  const [products, setProducts] = useState<any[]>([]);
  const [dbCategories, setDbCategories] = useState<{ id: number; name: string; slug: string }[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [nowTime, setNowTime] = useState<number>(() => Date.now());
  const [rankingSeed] = useState<number>(() => Math.floor(Math.random() * 1_000_000_000));

  // Refresh flash-sale eligibility every 30s instead of every 1s to avoid full-page re-renders
  useEffect(() => {
    const timer = setInterval(() => setNowTime(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setMounted(true);
    fetchProducts();
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      const res = await fetch("/api/products?categories=true");
      const data = await res.json();
      if (res.ok && Array.isArray(data.categories)) {
        setDbCategories(data.categories);
      }
    } catch (err) {
      console.warn("Gagal mengambil kategori PostgreSQL:", err);
    }
  };

  const fetchProducts = async () => {
    setIsLoadingProducts(true);
    try {
      const res = await fetch("/api/products");
      const data = await res.json();
      if (res.ok && data.products) {
        let rawProducts = data.products;

        // Fetch real shop profiles from Firestore
        try {
          if (db) {
            const shopsSnap = await getDocs(collection(db, "shops"));
            const shopsMap: Record<string, any> = {};
            shopsSnap.forEach((docSnap) => {
              shopsMap[docSnap.id] = docSnap.data();
            });

            const extractString = (val: any): string => {
              if (!val) return "";
              if (typeof val === "string") return val;
              if (typeof val === "object") {
                if (typeof val.city === "string" && val.city) return val.city;
                if (typeof val.province === "string" && val.province) return val.province;
                if (typeof val.district === "string" && val.district) return val.district;
                if (typeof val.address === "string" && val.address) return val.address;
                if (typeof val.name === "string" && val.name) return val.name;
              }
              return "";
            };

            rawProducts = rawProducts.map((p: any) => {
              const shop = shopsMap[p.shopId];
              const realName = extractString(shop?.shopName) || extractString(shop?.name) || extractString(shop?.title) || extractString(shop?.slug);
              const fallbackName = typeof p.shopName === "string" && p.shopName && p.shopName !== "MarketPointID Seller"
                ? p.shopName
                : (p.shopId ? `Toko ${p.shopId.substring(0, 6)}` : "Toko Seller");

              const rawCity = extractString(shop?.city) || extractString(shop?.province) || extractString(shop?.location) || extractString(shop?.address) || extractString(p.shopCity);

              return {
                ...p,
                shopName: realName || fallbackName,
                shopSlug: shop?.slug || p.shopSlug || p.shopId,
                shopLogoUrl: shop?.logoUrl || shop?.logo || shop?.avatar || shop?.photoUrl || p.shopLogoUrl || "",
                shopIsVerified: Boolean(shop?.verified || shop?.isVerified || shop?.is_verified || shop?.subscription?.planId === "pro" || shop?.subscription?.planId === "prime" || shop?.subscription?.planId === "admin" || p.shopIsVerified),
                shopIsOfficial: Boolean(shop?.official || shop?.isOfficial || shop?.is_official || shop?.subscription?.planId === "prime" || shop?.subscription?.planId === "admin" || shop?.slug === "marketpoint" || p.shopSlug === "marketpoint" || p.shopIsOfficial),
                shopCity: rawCity,
                shopFlashSales: Array.isArray(shop?.flashSales) ? shop.flashSales : [],
                shopVouchers: Array.isArray(shop?.vouchers) ? shop.vouchers : [],
              };
            });
          }
        } catch (e) {
          console.warn("⚠️ Gagal mengambil profil toko dari Firestore:", e);
        }

        setProducts(rawProducts);
      }
    } catch (err) {
      console.error("Gagal mengambil produk beranda:", err);
    } finally {
      setIsLoadingProducts(false);
    }
  };

  const activeFlashSales = useMemo(() => {
    return products
      .map((p: any) => {
        const fs = getProductActiveFlashSale(p.id, p.shopFlashSales, nowTime);
        return fs ? { product: p, flashSale: fs } : null;
      })
      .filter((item): item is { product: any; flashSale: any } => item !== null);
  }, [products, nowTime]);

  const soonestFlashSaleEnd = useMemo(() => {
    if (activeFlashSales.length === 0) return null;
    return Math.min(...activeFlashSales.map((x: any) => x.flashSale.endTimeMs));
  }, [activeFlashSales]);

  const marketTabs = useMemo(() => {
    const dynamicTabs = dbCategories
      .filter((cat) => cat.slug?.toLowerCase() !== "lainnya" && cat.name?.toLowerCase() !== "lainnya")
      .map((cat) => ({
        id: `cat-${cat.id}`,
        categoryId: cat.id,
        categorySlug: cat.slug,
        label: cat.name,
      }));
    return [...BASE_TABS, ...dynamicTabs];
  }, [dbCategories]);

  const filteredProducts = useMemo(() => {
    let list: any[] = products;
    if (activeTab === "deals") {
      if (activeFlashSales.length > 0) {
        list = activeFlashSales.map((x: any) => x.product);
      } else {
        list = products.filter((p: any) => p.discountPrice && Number(p.discountPrice) > Number(p.price));
      }
    } else if (activeTab === "official") {
      list = products.filter((p: any) => Boolean(p.shopIsOfficial));
    } else if (activeTab.startsWith("cat-")) {
      const catId = Number(activeTab.replace("cat-", ""));
      const selectedCat = dbCategories.find((c) => c.id === catId);
      list = products.filter((p: any) => {
        if (p.categoryId && Number(p.categoryId) === catId) return true;
        if (selectedCat && p.categoryName && p.categoryName.toLowerCase() === selectedCat.name.toLowerCase()) return true;
        if (selectedCat && p.categorySlug && p.categorySlug.toLowerCase() === selectedCat.slug.toLowerCase()) return true;
        return false;
      });
    }

    // Smart Tokopedia-style ranking (quality + user interest + controlled jitter + shop diversity + fair Sponsored rotation)
    return rankProductsSmart(list, {
      seed: rankingSeed,
      nowMs: nowTime,
      sponsoredStep: 4,
    });
  }, [products, activeTab, activeFlashSales, dbCategories, rankingSeed, nowTime]);

  const bannerRankedProducts = useMemo(
    () =>
      rankProductsSmart(products, {
        seed: rankingSeed + 7,
        nowMs: nowTime,
        sponsoredStep: 3,
      }),
    [products, rankingSeed, nowTime]
  );

  // Track impressions once per sponsored campaign per page visit
  const trackedImpressionsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const newIds = filteredProducts
      .filter((p: any) => p.isSponsored && p.sponsoredCampaignId && !trackedImpressionsRef.current.has(String(p.sponsoredCampaignId)))
      .map((p: any) => String(p.sponsoredCampaignId));
    if (newIds.length === 0) return;
    newIds.forEach((id) => trackedImpressionsRef.current.add(id));
    fetch("/api/sponsored/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "impression", campaignIds: newIds }),
    }).catch(() => {});
  }, [filteredProducts]);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setCurrent(api.selectedScrollSnap());
    onSelect();
    api.on("select", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  if (!mounted) {
    return (
      <div className="min-h-screen bg-white dark:bg-[#0A0A0A] text-foreground flex flex-col">
        <div className="sr-only">
          <h1>MarketPointID - Marketplace Produk Digital Indonesia</h1>
          <p>
            MarketPointID adalah platform marketplace produk digital terpercaya di Indonesia yang
            menghubungkan pembeli dengan penjual terverifikasi dan Official Store. Temukan beragam
            software original, lisensi resmi lifetime, source code aplikasi siap pakai, server
            hosting VPS, template desain, akun premium, hingga voucher digital dengan harga
            kompetitif dan proses transaksi yang cepat serta aman.
          </p>

          <h2>Mengapa Belanja Produk Digital di MarketPointID?</h2>
          <p>
            Setiap transaksi di MarketPointID dilindungi sistem pembayaran escrow otomatis, sehingga
            dana pembeli tetap aman hingga produk digital diterima dan diverifikasi sesuai deskripsi.
            Kami mendukung berbagai metode pembayaran lokal Indonesia mulai dari QRIS, transfer bank
            virtual account BCA, Mandiri, BRI, BNI, hingga saldo e-wallet OVO dan GoPay.
          </p>
          <p>
            Seluruh pesanan produk digital dan top up diproses secara instan 24/7 oleh sistem
            otomatis kami. Jika Anda membutuhkan bantuan, tim layanan pelanggan resmi MarketPointID
            siap membantu melalui fitur live chat support langsung di dalam platform.
          </p>

          <h2>Kategori Produk Digital &amp; Layanan Unggulan</h2>
          <h3>Software Original, Lisensi Resmi &amp; Source Code Aplikasi</h3>
          <p>
            Dapatkan lisensi software produktivitas, sistem operasi, antivirus resmi, serta berbagai
            source code website, bot Telegram, bot WhatsApp, dan aplikasi mobile buatan developer
            lokal berpengalaman untuk mempercepat pengembangan bisnis digital Anda.
          </p>

          <h3>Top Up Game, Pulsa, Paket Data &amp; Saldo E-Wallet Instan</h3>
          <p>
            Nikmati layanan top up game populer, isi ulang pulsa semua operator, paket data
            internet, token listrik, dan saldo dompet digital dengan harga hemat langsung dari
            server otomatis tanpa biaya tersembunyi.
          </p>

          <h3>Promo Flash Sale, Voucher Toko &amp; Official Store</h3>
          <p>
            Manfaatkan promo Flash Sale harian dengan diskon menarik dan klaim berbagai voucher
            potongan harga langsung dari merchant resmi serta penjual terverifikasi di MarketPointID.
            Setiap toko dapat menayangkan promo khusus per varian produk agar pembeli selalu
            mendapatkan penawaran terbaik setiap hari.
          </p>

          <h2>Cara Mudah Berbelanja di MarketPointID</h2>
          <p>
            Proses pembelian produk digital di MarketPointID dirancang sangat sederhana dan cepat.
            Anda cukup mencari produk yang dibutuhkan, membandingkan ulasan pembeli terverifikasi,
            lalu memilih varian produk yang sesuai dengan kebutuhan bisnis atau pribadi Anda.
          </p>
          <p>
            Setelah masuk ke halaman checkout, Anda bisa menerapkan kode voucher toko atau memilih
            metode pembayaran otomatis yang paling nyaman. Begitu pembayaran terkonfirmasi oleh
            sistem, file produk digital, kode lisensi, atau saldo top up akan langsung terkirim
            secara otomatis ke halaman transaksi Anda tanpa perlu menunggu lama.
          </p>

          <h2>Keamanan Transaksi &amp; Garansi Sistem Escrow</h2>
          <p>
            Keamanan pembeli adalah prioritas utama di MarketPointID. Seluruh pembayaran yang masuk
            ditampung terlebih dahulu oleh sistem escrow resmi kami sampai produk digital diterima
            dengan baik dan berfungsi sesuai deskripsi pada halaman toko.
          </p>
          <p>
            Jika terjadi kendala teknis atau ketidaksesuaian produk, pembeli dapat langsung
            menghubungi penjual melalui fitur chat real-time atau mengajukan pusat resolusi dispute.
            Tim moderasi MarketPointID akan meninjau bukti transaksi secara adil untuk menjaga
            kenyamanan kedua belah pihak.
          </p>

          <h2>Mulai Berjualan Produk Digital di Seller Center</h2>
          <p>
            MarketPointID juga membuka peluang luas bagi developer, desainer, pembuat kursus, dan
            penyedia layanan digital di seluruh Indonesia untuk memasarkan karya mereka. Anda dapat
            membuka toko secara gratis, mengunggah produk digital dengan pengiriman file atau kunci
            lisensi otomatis, serta memantau performa penjualan secara real-time.
          </p>
          <p>
            Seller Center dilengkapi beragam alat pemasaran modern seperti manajemen Flash Sale per
            varian, pembuatan Voucher Toko, fitur Iklan Bersponsor paket durasi, statistik pendapatan,
            hingga integrasi notifikasi Bot Telegram agar setiap pesanan baru segera diketahui.
          </p>

          <h2>Pertanyaan yang Sering Diajukan (FAQ)</h2>
          <h3>Apakah semua produk di MarketPointID aman dan terverifikasi?</h3>
          <p>
            Kami menerapkan verifikasi identitas penjual, sistem ulasan khusus pembeli terverifikasi,
            serta lencana Official Store untuk merchant resmi. Pembeli dapat melihat riwayat rating,
            jumlah terjual, dan komentar asli sebelum memutuskan untuk bertransaksi.
          </p>

          <h3>Metode pembayaran apa saja yang didukung?</h3>
          <p>
            MarketPointID mendukung pembayaran otomatis melalui QRIS semua bank dan e-wallet, virtual
            account BCA, Mandiri, BRI, BNI, BSI, Permata, CIMB Niaga, SeaBank, OVO, GoPay, gerai
            Indomaret, serta Saldo MarketPointID untuk checkout satu klik yang lebih praktis.
          </p>

          <h3>Bagaimana cara menghubungi tim bantuan jika ada kendala?</h3>
          <p>
            Anda dapat mengakses halaman Pusat Bantuan atau membuka Live Chat MarketPointID Official
            kapan saja. Tim dukungan kami siap membantu pertanyaan seputar pembayaran, status
            pengiriman otomatis, pendaftaran toko, maupun penggunaan API reseller.
          </p>

          <nav aria-label="Navigasi utama">
            <a href="/deals">Flash Sale &amp; Promo Deals</a>
            <a href="/official">Official Store MarketPointID</a>
            <a href="/topup">Top Up Game &amp; Voucher Digital</a>
            <a href="/support">Pusat Bantuan MarketPointID</a>
            <a href="/about">Tentang MarketPointID</a>
            <a href="/blog">Blog &amp; Panduan Produk Digital</a>
          </nav>

          <div aria-label="Media sosial dan bagikan">
            <a href="https://instagram.com/starvale.id" target="_blank" rel="noopener noreferrer">
              Instagram Resmi MarketPointID
            </a>
            <a href="https://wa.me/6285658286012" target="_blank" rel="noopener noreferrer">
              WhatsApp Resmi MarketPointID
            </a>
            <a
              href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fmarketpoint.id%2F"
              target="_blank"
              rel="noopener noreferrer"
            >
              Bagikan MarketPointID di Facebook
            </a>
            <a
              href="https://twitter.com/intent/tweet?url=https%3A%2F%2Fmarketpoint.id%2F&text=MarketPointID%20-%20Marketplace%20Produk%20Digital%20Indonesia"
              target="_blank"
              rel="noopener noreferrer"
            >
              Bagikan MarketPointID di X
            </a>
          </div>
        </div>

        {/* Header Skeleton */}
        <div className="fixed top-0 inset-x-0 z-40 bg-white dark:bg-[#0A0A0A] border-b border-slate-200/70 dark:border-neutral-800">
          <div className="max-w-screen-2xl mx-auto h-16 px-4 md:px-6 flex items-center gap-3 md:gap-6">
            <Skeleton className="h-8 w-8 md:w-36 rounded-xl shrink-0" />
            <Skeleton className="h-9 flex-1 rounded-full" />
            <div className="flex items-center gap-2 shrink-0">
              <Skeleton className="h-8 w-8 rounded-xl" />
              <Skeleton className="h-8 w-8 rounded-xl" />
              <Skeleton className="h-8 w-8 rounded-xl" />
            </div>
          </div>
          {/* Desktop Sub-Header Skeleton */}
          <div className="hidden md:flex max-w-screen-2xl mx-auto h-10 px-6 items-center justify-between gap-4 border-t border-slate-100 dark:border-neutral-800/80">
            <div className="flex items-center gap-5">
              <Skeleton className="h-3.5 w-14 rounded" />
              <Skeleton className="h-3.5 w-12 rounded" />
              <Skeleton className="h-3.5 w-14 rounded" />
              <Skeleton className="h-3.5 w-16 rounded" />
            </div>
            <Skeleton className="hidden lg:block h-6 w-72 rounded-full" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-14 rounded-xl" />
              <Skeleton className="h-7 w-28 rounded-xl" />
              <Skeleton className="h-3.5 w-24 rounded" />
            </div>
          </div>
        </div>

        {/* Mobile Skeleton Layout (Matches Mobile Home 1:1) */}
        <main className="md:hidden flex-1 w-full pt-16 pb-20">
          {/* 1. Full-bleed Mobile Hero Banner (Matches Interactive Banner 142px) */}
          <Skeleton className="w-full h-[142px] rounded-none" />

          {/* 2. Mobile Quick Bar (Saldo, Wishlist, Toko) */}
          <div className="px-3.5 pt-3 pb-2">
            <div className="rounded-xl border border-slate-200/70 dark:border-neutral-800 bg-white dark:bg-[#141414] p-2.5 grid grid-cols-3 divide-x divide-slate-200/70 dark:divide-neutral-800">
              {[1, 2, 3].map((i) => (
                <div key={i} className="px-2 flex items-center gap-2">
                  <Skeleton className="w-6 h-6 rounded-lg shrink-0" />
                  <div className="space-y-1 flex-1 min-w-0">
                    <Skeleton className="h-2.5 w-10 rounded" />
                    <Skeleton className="h-3 w-12 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Mobile Menu Icons Row (5 items horizontal) */}
          <div className="py-3 px-3.5 flex items-center gap-2.5 overflow-hidden">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex flex-col items-center gap-1.5 w-[68px] shrink-0">
                <Skeleton className="w-11 h-11 rounded-xl" />
                <Skeleton className="h-2.5 w-12 rounded" />
              </div>
            ))}
          </div>

          {/* 3b. Mobile Flash Sale Promo Card Skeleton */}
          <MobileFlashSaleSkeleton />

          {/* 4. Tokopedia-style Section Divider */}
          <div className="w-full pt-2 pb-3">
            <div className="w-full h-[6px] bg-[#F2F4F7] dark:bg-white/[0.06]" />
          </div>

          {/* 5. Underline Tabs Bar */}
          <div className="px-4 pb-3 flex items-center gap-6 overflow-hidden">
            <Skeleton className="h-4 w-14 rounded shrink-0" />
            <Skeleton className="h-6 w-24 rounded-full shrink-0" />
            <Skeleton className="h-4 w-24 rounded shrink-0" />
            <Skeleton className="h-4 w-16 rounded shrink-0" />
          </div>

          {/* 6. Mobile 2-Column Product Grid */}
          <div className="px-4 grid grid-cols-2 gap-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200/70 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden"
              >
                <Skeleton className="aspect-square w-full rounded-none" />
                <div className="p-2.5 space-y-2">
                  <Skeleton className="h-3 w-full rounded" />
                  <Skeleton className="h-3 w-2/3 rounded" />
                  <Skeleton className="h-4 w-1/2 rounded" />
                  <div className="flex items-center justify-between pt-1">
                    <Skeleton className="h-3 w-16 rounded" />
                    <Skeleton className="h-3 w-4 rounded" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </main>

        {/* Desktop Skeleton Layout (Matches Desktop Home 1:1) */}
        <main className="hidden md:block flex-1 w-full pt-[104px] pb-16">
          {/* 1. Desktop Hero Banner */}
          <div className="py-4 px-12 lg:px-20 max-w-screen-2xl mx-auto w-full">
            <Skeleton className="h-[224px] xl:h-[236px] w-full rounded-2xl" />
          </div>

          {/* 2. Kategori Populer & Top Up Card */}
          <div className="py-4 px-12 lg:px-20 max-w-screen-2xl mx-auto w-full">
            <div className="rounded-2xl border border-slate-200/80 dark:border-[#262626] bg-white dark:bg-[#121212] p-6 space-y-6">
              <div className="grid grid-cols-12 gap-8 items-start">
                {/* Left: Kategori Populer (1 wide 136px banner) */}
                <div className="col-span-6 space-y-3">
                  <Skeleton className="h-6 w-40 rounded-md" />
                  <Skeleton className="h-[136px] w-full rounded-2xl" />
                </div>
                {/* Right: Top Up & Tagihan Widget */}
                <div className="col-span-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-6 w-44 rounded-md" />
                    <Skeleton className="h-3.5 w-20 rounded" />
                  </div>
                  <Skeleton className="h-[136px] w-full rounded-2xl" />
                </div>
              </div>
              {/* Bottom Quick Chips Row */}
              <div className="flex items-center gap-2.5 overflow-hidden">
                {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <Skeleton key={i} className="h-9 w-28 rounded-xl shrink-0" />
                ))}
              </div>
            </div>
          </div>

          {/* 3. Section Divider */}
          <div className="w-full pt-3 pb-5">
            <div className="w-full h-[6px] bg-[#F2F4F7] dark:bg-white/[0.06]" />
          </div>

          {/* 4. Underline Tabs + 6-Column Product Grid */}
          <div className="px-12 lg:px-20 max-w-screen-2xl mx-auto w-full space-y-4">
            <div className="flex items-center gap-8 py-2">
              <Skeleton className="h-5 w-16 rounded" />
              <Skeleton className="h-7 w-28 rounded-full" />
              <Skeleton className="h-5 w-28 rounded" />
              <Skeleton className="h-5 w-20 rounded" />
              <Skeleton className="h-5 w-20 rounded" />
            </div>

            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200/70 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden"
                >
                  <Skeleton className="aspect-square w-full rounded-none" />
                  <div className="p-3 space-y-2">
                    <Skeleton className="h-3.5 w-full rounded" />
                    <Skeleton className="h-4 w-1/2 rounded" />
                    <Skeleton className="h-3 w-3/4 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-foreground selection:bg-primary/10 selection:text-primary flex flex-col">
      <h1 className="sr-only">
        MarketPointID - Marketplace Produk Digital Indonesia
      </h1>
      <MarketHeader />

      <main className="flex-1 w-full pt-16 pb-20 lg:pb-0">
        {/* Interactive Hero Banner (Unified for Mobile & Desktop) */}
        <section className="py-0 md:py-4 md:px-12 lg:px-20 max-w-screen-2xl mx-auto w-full bg-white dark:bg-[#0A0A0A]">
          <DesktopHeroBanner
            products={bannerRankedProducts}
            flashSaleProducts={activeFlashSales.map((fs) => ({
              ...fs.product,
              flashSalePrice: fs.flashSale?.discountPrice,
              flashSaleVariant: fs.flashSale?.variantName || null,
            }))}
            enabledSlides={desktopBannerConfig}
          />
        </section>

        {/* Mobile Quick Bar: Saldo & MCoin, Wishlist, Toko / Buka Toko */}
        <MobileHomeQuickBar />

        {/* Mobile Menu Row (Directly to /topup hub) */}
        <section className="md:hidden relative py-3 w-full bg-white overflow-hidden">
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-3.5 pb-0.5 scroll-smooth">
            {MOBILE_MENU_ITEMS.map((item, idx) => (
              <Link
                key={idx}
                href={item.href || "/topup"}
                className="flex flex-col items-center gap-1.5 group/item transition-transform active:scale-95 py-1 shrink-0 w-[68px]"
              >
                <div className="w-11 h-11 relative flex items-center justify-center">
                  <Image
                    src={item.icon}
                    alt={item.label}
                    width={42}
                    height={42}
                    className="object-contain"
                  />
                </div>
                <span className="text-[10px] font-semibold text-[#2E3137] text-center leading-tight whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </Link>
            ))}
            <div className="w-4 shrink-0 h-1" />
          </div>
        </section>

        {/* Mobile Flash Sale Promo Card */}
        <MobileFlashSaleSection
          items={activeFlashSales}
          soonestEndMs={soonestFlashSaleEnd}
          isLoading={isLoadingProducts}
        />

        {/* Section: Popular Category & Top Up Widget */}
        <section className="hidden md:flex px-4 md:px-12 lg:px-20 py-4 max-w-screen-2xl mx-auto w-full">
          <Card className="border-0 dark:border dark:border-[#262626] shadow-[0_2px_16px_rgba(15,23,42,0.08)] dark:shadow-none rounded-2xl p-4 md:p-6 bg-white dark:bg-[#121212] overflow-hidden w-full">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mb-6">

              {/* Banner Kategori Populer */}
              <div className="flex lg:col-span-6 flex-col space-y-3">
                <h2 className="text-xl font-bold tracking-tight">Kategori Populer</h2>
                <div className="relative h-[126px] md:h-[136px] rounded-2xl overflow-hidden bg-[#00AA5B] group cursor-pointer border border-border shadow-inner">
                  <div className="absolute inset-0 p-4 md:p-5 flex flex-col justify-center space-y-2.5 z-10 text-white">
                    <div className="space-y-0.5">
                      <p className="text-base md:text-lg font-bold leading-tight">Yuk, belanja di MarketPoint</p>
                      <p className="text-[10px] md:text-xs opacity-90 font-medium max-w-[200px]">Infrastruktur lengkap untuk bisnis digital</p>
                    </div>
                    <Button variant="outline" className="w-fit bg-transparent border-white text-white hover:bg-white/10 font-bold rounded-xl h-8 px-4 text-xs transition-all">
                      Cek Sekarang
                    </Button>
                  </div>
                  <div className="absolute right-0 bottom-0 w-1/2 md:w-2/5 h-full group-hover:scale-105 transition-transform duration-500 pointer-events-none">
                    <div className="w-full h-full relative">
                      <Image
                        src="/assets/img/cate.png"
                        alt="Kategori Populer"
                        fill
                        className="object-contain object-right-bottom"
                        priority
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 flex flex-col space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold tracking-tight">Top Up & Tagihan</h2>
                  <Link href="/topup" className="text-xs font-bold text-[#00AA5B] hover:underline flex items-center gap-1">
                    Lihat Semua
                  </Link>
                </div>

                <HomeTopUpWidget />
              </div>
            </div>

            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1 px-0.5">
              {QUICK_CHIPS.map((chip, idx) => (
                <Link
                  key={idx}
                  href={chip.href || "/topup"}
                  className="flex items-center gap-2 px-2.5 h-9 rounded-xl border border-border bg-white hover:border-[#00AA5B]/30 hover:bg-[#00AA5B]/5 transition-all shrink-0 group shadow-2xs"
                >
                  <Image
                    src={chip.icon}
                    alt={chip.label}
                    width={24}
                    height={24}
                    className="w-6 h-6 object-contain transition-transform group-hover:scale-110"
                  />
                  <span className="text-xs font-semibold text-foreground/80 group-hover:text-primary whitespace-nowrap">{chip.label}</span>
                </Link>
              ))}
            </div>
          </Card>
        </section>

        {/* Tokopedia-style Section Divider */}
        <div className="w-full pt-3 pb-5" aria-hidden="true">
          <div className="w-full h-[6px] bg-[#F2F4F7] dark:bg-white/[0.06]" />
        </div>

        {/* Section: Trending Products */}
        <section
          data-sticky-tabs-trigger="true"
          className="px-4 md:px-12 lg:px-20 max-w-screen-2xl mx-auto w-full"
        >
          <div className="sticky top-[64px] z-30 -mx-4 px-4 md:mx-0 md:px-0 bg-white flex items-center">
            <div className="flex-1 overflow-x-auto no-scrollbar flex items-center gap-6 md:gap-8 scroll-smooth">
              {marketTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "py-4 text-sm font-bold transition-all whitespace-nowrap flex items-center gap-2 relative border-b-[3px]",
                      isActive
                        ? (tab.id === 'deals' ? "text-[#FF385C] border-[#FF385C]" : "text-[#00AA5B] border-[#00AA5B]")
                        : "text-muted-foreground border-transparent hover:text-foreground"
                    )}
                  >
                    {tab.id === 'official' && (
                      <img
                        src="/assets/badge/officials.png"
                        alt="Official"
                        className="w-6 h-6 object-contain shrink-0"
                      />
                    )}
                    {tab.id === 'deals' && (
                      <span className={cn(
                        "inline-flex items-center h-7 px-3 rounded-full shrink-0 transition-all duration-200",
                        isActive
                          ? "bg-gradient-to-r from-[#D91656] via-[#FF385C] to-[#FF7A18] text-white shadow-sm shadow-rose-500/30 ring-1 ring-white/20"
                          : "bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25"
                      )}>
                        <span className="inline-flex items-center text-[11px] font-black italic uppercase tracking-tight leading-none">
                          <span>F</span>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/assets/icon/bolt.gif"
                            alt="L"
                            className="w-3.5 h-3.5 ml-0.5 -mr-0.5 object-contain shrink-0"
                          />
                          <span>ASH</span>
                          <span className={cn("ml-1", isActive ? "text-amber-200" : "text-orange-500 dark:text-amber-400")}>
                            SALE
                          </span>
                        </span>
                      </span>
                    )}
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Flash Sale Banner in Deals Tab */}
          {activeTab === "deals" && (
            <div className="mt-4 relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#D91656] via-[#FF385C] to-[#FF7A18] p-4 sm:p-5 md:px-6 md:py-5 text-white shadow-lg shadow-rose-500/15 border border-white/15">
              {/* Subtle Texture & Ambient Glows */}
              <div
                className="absolute inset-0 opacity-[0.07] pointer-events-none"
                style={{
                  backgroundImage: "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
                  backgroundSize: "16px 16px",
                }}
              />
              <div className="absolute -right-12 -top-14 w-56 h-56 bg-amber-300/25 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -left-10 -bottom-12 w-44 h-44 bg-black/20 rounded-full blur-2xl pointer-events-none" />

              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center text-lg sm:text-xl font-black italic uppercase tracking-tight leading-none drop-shadow-sm">
                      <span>F</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/assets/icon/bolt.gif"
                        alt="L"
                        className="w-5 h-5 sm:w-6 sm:h-6 ml-0.5 -mr-1 object-contain shrink-0"
                      />
                      <span>ASH</span>
                      <span className="ml-1.5 text-amber-200">SALE</span>
                    </div>

                    <span className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-md border border-white/20 text-white text-[10px] font-bold tracking-wider uppercase px-2.5 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse" />
                      Hari Ini
                    </span>

                    <span className="hidden sm:inline-flex items-center text-xs font-medium text-white/85">
                      • Diskon Spesial Terbatas
                    </span>
                  </div>

                  <div className="space-y-0.5">
                    <h3 className="font-headline text-base sm:text-lg font-bold tracking-tight text-white">
                      Serbu Produk Digital Pilihan
                    </h3>
                    <p className="text-xs text-white/85 max-w-lg leading-relaxed">
                      Harga promo eksklusif dengan kuota terbatas dari merchant resmi MarketPointID.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {soonestFlashSaleEnd && (
                    <div className="inline-flex items-center gap-2 bg-black/25 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/15">
                      <Clock className="w-4 h-4 text-amber-300 shrink-0" />
                      <div className="text-xs font-semibold text-white/90 whitespace-nowrap">
                        Berakhir dalam{" "}
                        <span className="font-black text-white tabular-nums">
                          <FlashSaleCountdown endTimeMs={soonestFlashSaleEnd} />
                        </span>
                      </div>
                    </div>
                  )}

                  <Link
                    href="/deals"
                    className="inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white border border-white/20 backdrop-blur-md px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap"
                  >
                    Lihat Semua
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* Product Grid */}
          <div className="pt-4 pb-16">
            {isLoadingProducts ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <Card key={idx} className="border-0 shadow-none rounded-xl overflow-hidden bg-card flex flex-col">
                    <CardContent className="p-0 flex flex-col h-full">
                      <Skeleton className="aspect-square w-full rounded-xl" />
                      <div className="p-2 sm:p-2.5 space-y-1.5">
                        <Skeleton className="h-3 w-3/4 rounded-md" />
                        <Skeleton className="h-3.5 w-1/2 rounded-md" />
                        <Skeleton className="h-2.5 w-1/3 rounded-md" />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-3 bg-muted/10 rounded-2xl border border-dashed border-border p-8">
                <ShoppingBag className="w-10 h-10 text-muted-foreground/50" />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-foreground">Belum Ada Produk Ditampilkan</h3>
                  <p className="text-xs text-muted-foreground max-w-sm">
                    {activeTab === "deals"
                      ? "Saat ini belum ada sesi Flash Sale aktif. Nantikan penawaran spesial berikutnya!"
                      : activeTab === "official"
                        ? "Belum ada produk dari Official Store saat ini."
                        : activeTab.startsWith("cat-")
                          ? `Belum ada produk untuk kategori ${dbCategories.find((c) => `cat-${c.id}` === activeTab)?.name || "ini"}.`
                          : "Produk digital yang ditambahkan oleh penjual akan otomatis muncul di sini secara realtime."}
                  </p>
                </div>
                <Link href="/my-shop/products">
                  <Button size="sm" className="bg-[#00AA5B] hover:bg-[#009650] text-white font-bold rounded-xl text-xs">
                    Mulai Jual Produk
                  </Button>
                </Link>
              </div>
            ) : (
              <ProductGrid products={filteredProducts} nowTime={nowTime} />
            )}
          </div>
        </section>
      </main>

      <MarketFooter />
    </div>
  );
}
