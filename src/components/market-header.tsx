"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useState, useEffect, useRef, memo } from "react";
import {
  Search,
  ShoppingBag,
  ShoppingCart,
  ChevronDown,
  Bell,
  MessageCircleMore,
  User as UserIcon,
  LogOut,
  Store,
  XCircle,
  Star,
  ArrowLeft,
  Heart,
  ChevronRight,
  Sun,
  Moon,
  HelpCircle,
  Clock,
  TrendingUp,
  ArrowUpRight,
  X,
  Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useUser, useAuth, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { useUserBalance } from "@/hooks/use-user-balance";
import { doc, collection, getDocs, updateDoc } from "firebase/firestore";
import {
  THEME_EVENT_NAME,
  applyThemeToDocument,
  getStoredTheme,
  resolveEffectiveTheme,
} from "@/lib/theme";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { NotificationBell } from "@/components/notification-bell";
import { HeaderCartMenu, HeaderChatMenu } from "@/components/header-action-menus";
import { LocaleCurrencyPicker } from "@/components/locale-currency-picker";
import { LiveOrderTicker } from "@/components/live-order-ticker";
import { useCart } from "@/lib/cart";

const SEARCH_PLACEHOLDER_SUFFIXES = [
  "di MarketPointID",
  "CapCut",
  "Pulsa",
  "Game",
  "Paket Data",
  "Canva Pro",
  "Netflix",
  "Token PLN",
  "Source Code",
];

const AnimatedSearchPlaceholder = memo(function AnimatedSearchPlaceholder({
  visible,
  showCursor = true,
  className,
}: {
  visible: boolean;
  showCursor?: boolean;
  className?: string;
}) {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(SEARCH_PLACEHOLDER_SUFFIXES[0].length);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!visible) return;

    const currentWord = SEARCH_PLACEHOLDER_SUFFIXES[phraseIndex];

    // Selesai mengetik satu kata -> jeda sebentar sebelum menghapus
    if (!isDeleting && charIndex === currentWord.length) {
      const pauseTimer = setTimeout(() => setIsDeleting(true), 2000);
      return () => clearTimeout(pauseTimer);
    }

    // Selesai menghapus -> lanjut ke kata berikutnya
    if (isDeleting && charIndex === 0) {
      const nextTimer = setTimeout(() => {
        setIsDeleting(false);
        setPhraseIndex((prev) => (prev + 1) % SEARCH_PLACEHOLDER_SUFFIXES.length);
      }, 280);
      return () => clearTimeout(nextTimer);
    }

    const tickSpeed = isDeleting ? 40 : 75;
    const timer = setTimeout(() => {
      setCharIndex((prev) => prev + (isDeleting ? -1 : 1));
    }, tickSpeed);

    return () => clearTimeout(timer);
  }, [visible, phraseIndex, charIndex, isDeleting]);

  if (!visible) return null;

  const displayedSuffix = SEARCH_PLACEHOLDER_SUFFIXES[phraseIndex].slice(0, charIndex);

  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none select-none flex items-center text-xs md:text-sm font-medium text-muted-foreground truncate",
        className
      )}
    >
      <span className="truncate">Cari {displayedSuffix}</span>
      {showCursor && (
        <span className="ml-[1px] inline-block h-3.5 md:h-4 w-[1.5px] shrink-0 bg-muted-foreground/60 animate-pulse" />
      )}
    </span>
  );
});

function getProductThumbnail(p: any): string {
  if (!p) return "";
  if (typeof p.thumbnail === "string" && p.thumbnail) return p.thumbnail;
  if (typeof p.image === "string" && p.image) return p.image;
  if (Array.isArray(p.images) && p.images.length > 0) {
    const first = p.images[0];
    if (typeof first === "string") return first;
    if (typeof first === "object" && first) {
      return first.imageUrl || first.image_url || first.url || "";
    }
  }
  return "";
}

export function MarketHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [hideSubHeader, setHideSubHeader] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const { user, loading } = useUser();

  useEffect(() => {
    let rafId = 0;
    const checkScroll = () => {
      rafId = 0;
      const triggerEl = document.querySelector<HTMLElement>('[data-sticky-tabs-trigger="true"]');
      if (triggerEl) {
        const shouldHide = triggerEl.getBoundingClientRect().top <= 104;
        setHideSubHeader((prev) => (prev === shouldHide ? prev : shouldHide));
      } else {
        setHideSubHeader((prev) => (prev ? false : prev));
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(checkScroll);
      }
    };

    checkScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  useEffect(() => {
    const syncTheme = () => {
      const stored = getStoredTheme();
      setTheme(resolveEffectiveTheme(stored));
    };
    syncTheme();
    window.addEventListener(THEME_EVENT_NAME, syncTheme);
    window.addEventListener("storage", syncTheme);
    return () => {
      window.removeEventListener(THEME_EVENT_NAME, syncTheme);
      window.removeEventListener("storage", syncTheme);
    };
  }, []);

  const handleSetTheme = (next: "light" | "dark") => {
    setTheme(next);
    applyThemeToDocument(next);
    if (user && db) {
      updateDoc(doc(db, "users", user.uid), {
        "preferences.theme": next,
        updatedAt: new Date().toISOString(),
      }).catch(() => { });
    }
  };
  const auth = useAuth();
  const db = useFirestore();
  const { balance: pgBalance } = useUserBalance();
  const { itemCount: cartCount } = useCart();

  const userDocRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "users", user.uid);
  }, [db, user]);
  const { data: userData } = useDoc(userDocRef);

  const walletRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "users", user.uid, "wallet", "info");
  }, [db, user]);
  const { data: walletData } = useDoc(walletRef);

  const displayBalance =
    typeof pgBalance === "number" ? pgBalance : Number(walletData?.balance || 0);
  const displayMCoins = Number(walletData?.mcoins ?? walletData?.coins ?? 0);

  const shopDocRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "shops", user.uid);
  }, [db, user]);
  const { data: shopData } = useDoc(shopDocRef);

  const hasShop = Boolean(
    (shopData && (shopData.name || shopData.shopName || shopData.slug || shopData.id || shopData.createdAt)) ||
    userData?.hasShop ||
    userData?.staffShopId ||
    userData?.shopId
  );

  const rawPhoto = userData?.photoURL || user?.photoURL;
  const photoURL = rawPhoto === "/assets/avatar/duck.png" ? "/assets/avatar/duck.png" : (rawPhoto || undefined);
  const fullDisplayName = userData?.displayName || userData?.name || user?.displayName || user?.email?.split("@")[0] || "User MarketPointID";

  const [searchQuery, setSearchQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [isMobileOverlayOpen, setIsMobileOverlayOpen] = useState(false);
  const [hoverMenuState, setHoverMenuState] = useState({ cart: false, notif: false, chat: false });
  const isAnyHoverMenuOpen = hoverMenuState.cart || hoverMenuState.notif || hoverMenuState.chat;

  useEffect(() => {
    if (isMobileOverlayOpen) {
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
  }, [isMobileOverlayOpen]);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [realShops, setRealShops] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const RECENT_SEARCH_KEY = "mp_recent_searches_v1";
  const TRENDING_KEYWORDS = [
    "Bot Telegram",
    "Source Code",
    "ChatGPT",
    "CapCut Pro",
    "Netflix",
    "Top Up Game",
    "VPS",
    "Canva Pro",
  ];

  useEffect(() => {
    if (!isMobileOverlayOpen && !isFocused) return;
    try {
      const raw = window.localStorage.getItem(RECENT_SEARCH_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentSearches(parsed.slice(0, 8));
      }
    } catch {}
  }, [isMobileOverlayOpen, isFocused]);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((k) => k.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      try {
        window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((k) => k !== term);
      try {
        window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const clearAllRecentSearches = () => {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem(RECENT_SEARCH_KEY);
    } catch {}
  };

  const executeMobileSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    saveRecentSearch(clean);
    setSearchQuery(clean);
    setIsMobileOverlayOpen(false);
    router.push(`/search?q=${encodeURIComponent(clean)}`);
  };

  const renderHighlightedText = (text: string, queryText: string) => {
    const q = queryText.trim();
    if (!q || !text) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return parts.map((part, i) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <span key={i} className="font-extrabold text-[#00AA5B]">
          {part}
        </span>
      ) : (
        <span key={i}>{part}</span>
      )
    );
  };

  // Fetch products & shops when search bar is focused or mobile overlay opened
  useEffect(() => {
    if ((isFocused || isMobileOverlayOpen) && allProducts.length === 0) {
      fetch("/api/products")
        .then((res) => res.json())
        .then((data) => {
          if (data.products && Array.isArray(data.products)) {
            setAllProducts(data.products);
          }
        })
        .catch(() => { });
    }
  }, [isFocused, isMobileOverlayOpen, allProducts.length]);

  useEffect(() => {
    if ((isFocused || isMobileOverlayOpen) && realShops.length === 0) {
      fetch("/api/shops")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.success && Array.isArray(data.shops)) {
            setRealShops(data.shops);
          }
        })
        .catch(() => {});
    }
  }, [isFocused, isMobileOverlayOpen, realShops.length]);

  // Compute live search suggestions: grouped Keywords + matching Shops + diversified Products (max 1 per shop)
  useEffect(() => {
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase().trim();
      const matchedProductsAll = allProducts.filter(
        (p: any) =>
          p.title?.toLowerCase().includes(q) ||
          p.categoryName?.toLowerCase().includes(q) ||
          p.shopName?.toLowerCase().includes(q) ||
          (Array.isArray(p.attributes?.variants) &&
            p.attributes.variants.some((v: any) => String(v?.name || "").toLowerCase().includes(q)))
      );

      // 1. Group similar product titles into deduplicated Keyword Suggestions (for comparing multiple sellers)
      const kwGroups = new Map<
        string,
        { keyword: string; productCount: number; shopIds: Set<string>; minPrice: number }
      >();
      for (const p of matchedProductsAll) {
        const title = String(p.title || "").trim();
        if (!title) continue;
        const norm = title.toLowerCase();
        const existing = kwGroups.get(norm);
        const priceVal = Number(p.price || 0);
        const sid = String(p.shopId || p.shopSlug || p.shopName || p.id);
        if (existing) {
          existing.productCount += 1;
          existing.shopIds.add(sid);
          if (priceVal > 0 && (existing.minPrice === 0 || priceVal < existing.minPrice)) {
            existing.minPrice = priceVal;
          }
        } else {
          kwGroups.set(norm, {
            keyword: title,
            productCount: 1,
            shopIds: new Set([sid]),
            minPrice: priceVal,
          });
        }
      }

      const keywordSuggestions = Array.from(kwGroups.values())
        .sort((a, b) => b.shopIds.size - a.shopIds.size || b.productCount - a.productCount)
        .slice(0, 4)
        .map((g) => ({
          id: `kw-${g.keyword.toLowerCase()}`,
          keyword: g.keyword,
          productCount: g.productCount,
          shopCount: g.shopIds.size,
          minPrice: g.minPrice,
          suggestionType: "keyword",
        }));

      // 2. Matching shops (by name/slug OR selling matching products), flagging shops with Sponsored products
      const sellingShopIds = new Set(
        matchedProductsAll.map((p: any) => String(p.shopId || "")).filter(Boolean)
      );
      const sponsoredShopIds = new Set(
        allProducts.filter((p: any) => p.isSponsored && p.shopId).map((p: any) => String(p.shopId))
      );
      const matchedShops = realShops
        .filter(
          (s: any) =>
            s.name?.toLowerCase().includes(q) ||
            s.slug?.toLowerCase().includes(q) ||
            sellingShopIds.has(String(s.id || ""))
        )
        .map((s: any) => ({
          ...s,
          isSponsoredShop: sponsoredShopIds.has(String(s.id || "")),
          suggestionType: "shop",
        }))
        .sort((a: any, b: any) => Number(b.isSponsoredShop) - Number(a.isSponsoredShop));

      // 3. Diversified top products: Sponsored -> Official/Verified -> Sales, max 1 per shop first
      const rankedProds = [...matchedProductsAll].sort((a: any, b: any) => {
        const spDiff = Number(Boolean(b.isSponsored)) - Number(Boolean(a.isSponsored));
        if (spDiff !== 0) return spDiff;
        const offDiff = Number(Boolean(b.shopIsOfficial)) - Number(Boolean(a.shopIsOfficial));
        if (offDiff !== 0) return offDiff;
        return Number(b.salesCount || 0) - Number(a.salesCount || 0);
      });

      const seenShops = new Set<string>();
      const diversifiedProds: any[] = [];
      const overflowProds: any[] = [];
      for (const p of rankedProds) {
        const sid = String(p.shopId || p.shopSlug || p.id);
        if (!seenShops.has(sid)) {
          seenShops.add(sid);
          diversifiedProds.push({ ...p, suggestionType: "product" });
        } else {
          overflowProds.push({ ...p, suggestionType: "product" });
        }
      }
      const topProducts = [...diversifiedProds, ...overflowProds].slice(0, 4);

      setSuggestions([...keywordSuggestions, ...matchedShops.slice(0, 2), ...topProducts]);
    } else {
      setSuggestions([]);
    }
  }, [searchQuery, allProducts, realShops]);

  // Outside click listener to dismiss live suggestions overlay
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);



  const handleLogout = async () => {
    try {
      await auth.signOut();
    } catch (error) {
      console.error("Error signing out", error);
    }
  };

  const executeDesktopSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    saveRecentSearch(clean);
    setSearchQuery(clean);
    setIsFocused(false);
    router.push(`/search?q=${encodeURIComponent(clean)}`);
  };

  return (
    <>
      <header className={cn(
        "fixed top-0 left-0 right-0 z-40 transition-all duration-300 flex flex-col justify-center",
        "bg-background border-b border-slate-200/70"
      )}>
        <div className="max-w-screen-2xl mx-auto px-4 md:px-6 h-16 flex items-center gap-4 md:gap-8 w-full">
          <Link href="/" className="flex items-center gap-2 group shrink-0">
            <img
              src="/assets/img/logo.png"
              alt="MarketPointID Logo"
              className="h-8 md:h-10 w-auto object-contain transition-transform group-hover:scale-105"
            />
            <span className="hidden sm:inline-flex items-baseline font-headline font-bold text-lg md:text-xl tracking-tight text-foreground select-none leading-none">
              MarketPoint<span className="text-[#00AA5B]">ID</span>
            </span>
          </Link>



          {/* Search Bar with Live Autocomplete Suggestions */}
          <div ref={searchContainerRef} className="flex-1 relative group">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeDesktopSearch(searchQuery);
              }}
              className="relative flex items-center"
            >
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors pointer-events-none">
                <Search className="w-4 h-4" />
              </div>
              <Input
                name="q"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  setIsFocused(true);
                  if (typeof window !== "undefined" && window.innerWidth < 768) {
                    setIsMobileOverlayOpen(true);
                  }
                }}
                onClick={() => {
                  if (typeof window !== "undefined" && window.innerWidth < 768) {
                    setIsMobileOverlayOpen(true);
                  }
                }}
                aria-label="Cari di MarketPointID"
                className="h-10 pl-10 pr-9 rounded-md border-border focus-visible:ring-1 focus-visible:ring-[#00AA5B] focus-visible:ring-offset-0 focus-visible:border-[#00AA5B] focus:border-[#00AA5B] transition-all text-xs md:text-sm font-medium"
              />
              <AnimatedSearchPlaceholder
                visible={!searchQuery}
                showCursor={!isFocused}
                className="absolute left-10 right-9 top-1/2 -translate-y-1/2"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground/60 hover:text-foreground transition-colors"
                >
                  <XCircle className="w-4 h-4 fill-muted-foreground/30 text-white" />
                </button>
              )}
            </form>

            {/* Autocomplete Suggestions Dropdown Overlay (Desktop Only — Feature Parity with Mobile) */}
            {isFocused && (
              <div className="hidden md:block absolute top-full left-0 right-0 mt-1.5 bg-white dark:bg-[#141414] border border-border/80 dark:border-neutral-800 rounded-2xl shadow-xl overflow-hidden z-50 animate-in fade-in duration-150">
                <div className="max-h-[480px] overflow-y-auto no-scrollbar">
                  {searchQuery.trim().length === 0 ? (
                    <div className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                      {/* 1. Recent Searches */}
                      {recentSearches.length > 0 && (
                        <div className="p-3.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-extrabold text-slate-800 dark:text-neutral-100 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              Terakhir Dicari
                            </span>
                            <button
                              type="button"
                              onClick={clearAllRecentSearches}
                              className="text-[11px] font-semibold text-slate-400 hover:text-red-500 flex items-center gap-1 transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              Hapus
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {recentSearches.map((term) => (
                              <div
                                key={`desk-recent-${term}`}
                                className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full bg-slate-100 dark:bg-neutral-900 border border-slate-200/70 dark:border-neutral-800 text-xs font-medium text-slate-700 dark:text-neutral-200"
                              >
                                <button
                                  type="button"
                                  onClick={() => executeDesktopSearch(term)}
                                  className="hover:text-[#00AA5B] transition-colors"
                                >
                                  {term}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeRecentSearch(term)}
                                  aria-label={`Hapus ${term}`}
                                  className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 2. Trending / Popular Keywords */}
                      <div className="p-3.5 space-y-2">
                        <span className="text-[11px] font-extrabold text-slate-800 dark:text-neutral-100 flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5 text-[#00AA5B]" />
                          Pencarian Populer
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {TRENDING_KEYWORDS.map((kw) => (
                            <button
                              key={`desk-trend-${kw}`}
                              type="button"
                              onClick={() => executeDesktopSearch(kw)}
                              className="px-3 py-1 rounded-full border border-slate-200/90 dark:border-neutral-800 bg-white dark:bg-[#1a1a1a] hover:border-[#00AA5B]/60 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 text-xs font-semibold text-slate-700 dark:text-neutral-200 transition-colors"
                            >
                              {kw}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 3. Recommended / Sponsored Products Preview */}
                      {allProducts.length > 0 && (
                        <div className="p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-extrabold text-slate-800 dark:text-neutral-100 flex items-center gap-1.5">
                              <ShoppingBag className="w-3.5 h-3.5 text-[#00AA5B]" />
                              Rekomendasi Produk
                            </span>
                            <Link
                              href="/search"
                              onClick={() => setIsFocused(false)}
                              className="text-[11px] font-bold text-[#00AA5B] hover:underline"
                            >
                              Lihat Semua
                            </Link>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {[...allProducts]
                              .sort((a: any, b: any) => Number(Boolean(b.isSponsored)) - Number(Boolean(a.isSponsored)))
                              .slice(0, 4)
                              .map((item: any) => {
                                const thumb = getProductThumbnail(item);
                                const priceVal = Number(item.price || 0);
                                return (
                                  <Link
                                    key={`rec-d-${item.id}`}
                                    href={`/${item.shopSlug || "marketpoint"}/${item.slug || item.id}`}
                                    onClick={() => setIsFocused(false)}
                                    className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#1a1a1a] hover:border-[#00AA5B]/50 hover:bg-emerald-50/20 dark:hover:bg-neutral-900 transition-colors group/rec"
                                  >
                                    <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-neutral-800 overflow-hidden shrink-0">
                                      {thumb ? (
                                        /* eslint-disable-next-line @next/next/no-img-element */
                                        <img src={thumb} alt={item.title} className="w-full h-full object-cover" />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                                          <ShoppingBag className="w-4 h-4" />
                                        </div>
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <p className="text-[11.5px] font-semibold text-slate-800 dark:text-neutral-100 group-hover/rec:text-[#00AA5B] line-clamp-1 leading-tight transition-colors">
                                        {item.title}
                                      </p>
                                      <p className="text-[11px] font-extrabold text-[#00AA5B] tabular-nums leading-tight">
                                        Rp{priceVal.toLocaleString("id-ID")}
                                      </p>
                                      {item.isSponsored ? (
                                        <span className="inline-block text-[9.5px] font-semibold text-amber-600 dark:text-amber-400 leading-none">
                                          Bersponsor
                                        </span>
                                      ) : (
                                        <p className="text-[10px] text-slate-400 truncate leading-none">
                                          {item.shopName || "MarketPointID"}
                                        </p>
                                      )}
                                    </div>
                                  </Link>
                                );
                              })}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                      {/* Direct Search Trigger Row */}
                      <button
                        type="button"
                        onClick={() => executeDesktopSearch(searchQuery)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-neutral-900 transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] flex items-center justify-center shrink-0">
                            <Search className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-xs text-slate-600 dark:text-neutral-300 truncate">
                            Cari <span className="font-bold text-slate-900 dark:text-white">&quot;{searchQuery.trim()}&quot;</span> di semua produk
                          </span>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>

                      {suggestions.length > 0 ? (
                        <>
                          {/* Saran Kata Kunci (Grouped for multi-seller comparison) */}
                          {suggestions.some((i: any) => i.suggestionType === "keyword") && (
                            <div className="p-2 space-y-0.5">
                              <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <TrendingUp className="w-3 h-3 text-[#00AA5B]" />
                                <span>Saran Pencarian</span>
                              </div>
                              {suggestions
                                .filter((i: any) => i.suggestionType === "keyword")
                                .map((kwItem: any) => (
                                  <button
                                    key={`desk-${kwItem.id}`}
                                    type="button"
                                    onClick={() => executeDesktopSearch(kwItem.keyword)}
                                    className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-neutral-900 flex items-center justify-between gap-2 text-left transition-colors"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                      <span className="text-xs font-medium text-slate-800 dark:text-neutral-100 truncate">
                                        {renderHighlightedText(kwItem.keyword, searchQuery)}
                                      </span>
                                    </div>
                                    <span className="text-[10.5px] font-semibold text-slate-400 shrink-0 whitespace-nowrap">
                                      {kwItem.shopCount > 1
                                        ? `${kwItem.shopCount} toko · mulai Rp${kwItem.minPrice.toLocaleString("id-ID")}`
                                        : kwItem.minPrice > 0
                                        ? `Rp${kwItem.minPrice.toLocaleString("id-ID")}`
                                        : ""}
                                    </span>
                                  </button>
                                ))}
                            </div>
                          )}

                          {/* Toko Terkait */}
                          {suggestions.some((i: any) => i.suggestionType === "shop") && (
                            <div className="p-2 space-y-0.5">
                              <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Store className="w-3 h-3 text-[#00AA5B]" />
                                <span>Toko Terkait</span>
                              </div>
                              {suggestions
                                .filter((i: any) => i.suggestionType === "shop")
                                .map((item: any, idx: number) => {
                                  const isMarketPoint = item.slug === "marketpoint" || item.id === "marketpoint" || item.id === "7eiFB7ievpRHlVbdq049z3AhtT73";
                                  const hasVerified = Boolean(item.isVerified || item.isOfficial || isMarketPoint);
                                  const hasOfficial = Boolean(item.isOfficial || isMarketPoint);
                                  const rAvg = Number(item.ratingAvg) || (isMarketPoint || hasOfficial ? 5.0 : 0);
                                  const rCount = Number(item.totalReviews) || (isMarketPoint || hasOfficial ? 2 : 0);

                                  return (
                                    <Link
                                      key={`shop-${item.id}-${idx}`}
                                      href={`/${item.slug}`}
                                      onClick={() => {
                                        saveRecentSearch(searchQuery);
                                        setIsFocused(false);
                                      }}
                                      className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-neutral-900 transition-colors group/shop cursor-pointer"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <Avatar className="h-9 w-9 rounded-full border border-slate-200/80 dark:border-neutral-800 shrink-0">
                                          {(item.logoUrl || item.logo) && <AvatarImage src={item.logoUrl || item.logo} alt={item.name} />}
                                          <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold">
                                            {item.name ? item.name.substring(0, 1) : "T"}
                                          </AvatarFallback>
                                        </Avatar>
                                        <div className="flex flex-col min-w-0">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-xs font-bold text-foreground group-hover/shop:text-[#00AA5B] truncate">
                                              {renderHighlightedText(item.name || "", searchQuery)}
                                            </span>
                                            {hasVerified && (
                                              /* eslint-disable-next-line @next/next/no-img-element */
                                              <img src="/assets/badge/verified.png?v=3" alt="Verified Store" className="w-3.5 h-3.5 object-contain shrink-0" title="Verified Store" />
                                            )}
                                            {hasOfficial && (
                                              /* eslint-disable-next-line @next/next/no-img-element */
                                              <img src="/assets/badge/officials.png" alt="Official Store" className="w-3.5 h-3.5 object-contain shrink-0" title="Official Store" />
                                            )}
                                            {item.isSponsoredShop && (
                                              <span className="px-1.5 py-[2px] rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-bold leading-none shrink-0">
                                                Bersponsor
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground mt-0.5">
                                            <span className="truncate max-w-[140px]">
                                              {(() => {
                                                const raw = item.city || item.location;
                                                if (typeof raw === "string" && raw.trim() && raw.trim() !== "[object Object]") return raw.trim();
                                                if (raw && typeof raw === "object") return raw.city || raw.province || "Indonesia";
                                                return "Indonesia";
                                              })()}
                                            </span>
                                            <span className="opacity-40">•</span>
                                            <div className="flex items-center gap-0.5 text-[#FFC400]">
                                              <Star className={cn("w-3 h-3", rAvg > 0 ? "fill-[#FFC400]" : "text-slate-300 fill-slate-200")} />
                                              <span className="text-foreground font-bold text-[11px]">
                                                {rAvg > 0 ? rAvg.toFixed(1) : "Baru"}
                                              </span>
                                              {rCount > 0 && (
                                                <span className="text-muted-foreground text-[10px] font-normal">
                                                  ({rCount})
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[10.5px] font-bold text-[#00AA5B] shrink-0">
                                        Kunjungi
                                      </span>
                                    </Link>
                                  );
                                })}
                            </div>
                          )}

                          {/* Produk Terkait */}
                          {suggestions.some((i: any) => i.suggestionType === "product") && (
                            <div className="p-2 space-y-0.5">
                              <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <ShoppingBag className="w-3 h-3 text-[#00AA5B]" />
                                <span>Produk Terkait</span>
                              </div>
                              {suggestions
                                .filter((i: any) => i.suggestionType === "product")
                                .map((item: any, idx: number) => {
                                  const thumb = getProductThumbnail(item);
                                  const priceVal = Number(item.price || 0);
                                  const soldVal = Number(item.salesCount ?? item.soldCount ?? 0);
                                  return (
                                    <Link
                                      key={`prod-${item.id}-${idx}`}
                                      href={`/${item.shopSlug || "marketpoint"}/${item.slug || item.id}`}
                                      onClick={() => {
                                        saveRecentSearch(searchQuery);
                                        setIsFocused(false);
                                      }}
                                      className="flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-neutral-900 transition-colors group/prod cursor-pointer"
                                    >
                                      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200/70 dark:border-neutral-800 flex items-center justify-center shrink-0 overflow-hidden">
                                        {thumb ? (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src={thumb}
                                            alt={item.title}
                                            className="w-full h-full object-cover"
                                            onError={(e) => {
                                              (e.currentTarget as HTMLImageElement).style.display = "none";
                                            }}
                                          />
                                        ) : (
                                          <Search className="w-3.5 h-3.5 text-muted-foreground" />
                                        )}
                                      </div>
                                      <div className="min-w-0 flex-1 space-y-0.5">
                                        <p className="text-xs font-semibold text-foreground group-hover/prod:text-[#00AA5B] line-clamp-1 leading-snug transition-colors">
                                          {renderHighlightedText(item.title || "", searchQuery)}
                                        </p>
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="text-xs font-extrabold text-[#00AA5B] tabular-nums leading-none">
                                            Rp{priceVal.toLocaleString("id-ID")}
                                          </span>
                                          {item.isSponsored && (
                                            <span className="px-1.5 py-[2px] rounded bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[9px] font-bold leading-none">
                                              Bersponsor
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400 leading-none">
                                          <span className="truncate max-w-[160px]">{item.shopName || "Toko Seller"}</span>
                                          {soldVal > 0 && (
                                            <>
                                              <span className="opacity-40">•</span>
                                              <span>{soldVal} terjual</span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                      <ChevronRight className="w-4 h-4 text-slate-300 dark:text-neutral-600 shrink-0" />
                                    </Link>
                                  );
                                })}
                            </div>
                          )}

                          {/* Bottom See All Results CTA */}
                          <div className="p-2.5 bg-slate-50/70 dark:bg-neutral-900/50">
                            <button
                              type="button"
                              onClick={() => executeDesktopSearch(searchQuery)}
                              className="w-full py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/70 text-xs font-bold text-[#00AA5B] flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <span>Lihat semua hasil untuk &quot;{searchQuery.trim()}&quot;</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="p-5 text-center text-xs text-muted-foreground">
                          Tidak ada saran langsung untuk &quot;<span className="font-bold text-foreground">{searchQuery}</span>&quot;. Tekan <span className="font-bold text-[#00AA5B]">Enter</span> untuk tetap mencari.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Full-Screen Mobile Search Overlay (Matching Image 1) */}
          {isMobileOverlayOpen && (
            <div data-mobile-search-overlay="true" className="fixed inset-0 z-[100] bg-white flex flex-col animate-in fade-in duration-150 md:hidden">
              {/* Mobile Header Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  executeMobileSearch(searchQuery);
                }}
                className="px-3 py-2.5 border-b border-slate-200/80 dark:border-neutral-800 flex items-center gap-2 bg-white dark:bg-[#0A0A0A] shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setIsMobileOverlayOpen(false)}
                  aria-label="Tutup pencarian"
                  className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-neutral-200 transition-colors shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                {/* Sleek Mobile Search Input Pill */}
                <div className="flex-1 flex items-center gap-2 h-10 border border-slate-200 dark:border-neutral-700 focus-within:border-[#00AA5B] focus-within:bg-white dark:focus-within:bg-[#141414] rounded-full pl-3.5 pr-1.5 bg-slate-100/80 dark:bg-neutral-900 transition-all">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="relative flex-1 flex items-center min-w-0 h-full">
                    <input
                      autoFocus
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      aria-label="Cari di MarketPointID"
                      className="w-full h-full bg-transparent text-[13px] font-medium text-slate-900 dark:text-white focus:outline-none"
                    />
                    <AnimatedSearchPlaceholder
                      visible={!searchQuery}
                      showCursor={false}
                      className="absolute inset-0 text-slate-400"
                    />
                  </div>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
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

              {/* Mobile Overlay Body */}
              <div className="flex-1 overflow-y-auto bg-white dark:bg-[#0A0A0A] pb-8">
                {searchQuery.trim().length === 0 ? (
                  <div className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                    {/* 1. Recent Searches */}
                    {recentSearches.length > 0 && (
                      <div className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-800 dark:text-neutral-100 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            Terakhir Dicari
                          </span>
                          <button
                            type="button"
                            onClick={clearAllRecentSearches}
                            className="text-[11px] font-semibold text-slate-400 hover:text-red-500 flex items-center gap-1 transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            Hapus
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {recentSearches.map((term) => (
                            <div
                              key={term}
                              className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1.5 rounded-full bg-slate-100 dark:bg-neutral-900 border border-slate-200/70 dark:border-neutral-800 text-xs font-medium text-slate-700 dark:text-neutral-200"
                            >
                              <button
                                type="button"
                                onClick={() => executeMobileSearch(term)}
                                className="hover:text-[#00AA5B] transition-colors"
                              >
                                {term}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeRecentSearch(term)}
                                aria-label={`Hapus ${term}`}
                                className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 2. Trending / Popular Keywords */}
                    <div className="p-4 space-y-2.5">
                      <span className="text-xs font-extrabold text-slate-800 dark:text-neutral-100 flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-[#00AA5B]" />
                        Pencarian Populer
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {TRENDING_KEYWORDS.map((kw) => (
                          <button
                            key={kw}
                            type="button"
                            onClick={() => executeMobileSearch(kw)}
                            className="px-3 py-1.5 rounded-full border border-slate-200/90 dark:border-neutral-800 bg-white dark:bg-[#141414] hover:border-[#00AA5B]/50 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 text-xs font-semibold text-slate-700 dark:text-neutral-200 transition-colors active:scale-95"
                          >
                            {kw}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 3. Recommended / Sponsored Products Preview */}
                    {allProducts.length > 0 && (
                      <div className="p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-800 dark:text-neutral-100 flex items-center gap-1.5">
                            <ShoppingBag className="w-3.5 h-3.5 text-[#00AA5B]" />
                            Rekomendasi Produk
                          </span>
                          <Link
                            href="/search"
                            onClick={() => setIsMobileOverlayOpen(false)}
                            className="text-[11px] font-bold text-[#00AA5B]"
                          >
                            Lihat Semua
                          </Link>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          {[...allProducts]
                            .sort((a: any, b: any) => Number(Boolean(b.isSponsored)) - Number(Boolean(a.isSponsored)))
                            .slice(0, 4)
                            .map((item: any) => {
                              const thumb = getProductThumbnail(item);
                              const priceVal = Number(item.price || 0);
                              return (
                                <Link
                                  key={`rec-m-${item.id}`}
                                  href={`/${item.shopSlug || "marketpoint"}/${item.slug || item.id}`}
                                  onClick={() => setIsMobileOverlayOpen(false)}
                                  className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414] active:scale-[0.98] transition-transform"
                                >
                                  <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-neutral-800 overflow-hidden shrink-0">
                                    {thumb ? (
                                      /* eslint-disable-next-line @next/next/no-img-element */
                                      <img src={thumb} alt={item.title} className="w-full h-full object-cover" />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                                        <ShoppingBag className="w-4 h-4" />
                                      </div>
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <p className="text-[11px] font-semibold text-slate-800 dark:text-neutral-100 line-clamp-1 leading-tight">
                                      {item.title}
                                    </p>
                                    <p className="text-[11px] font-extrabold text-[#00AA5B] tabular-nums leading-tight">
                                      Rp{priceVal.toLocaleString("id-ID")}
                                    </p>
                                    {item.isSponsored ? (
                                      <span className="inline-block text-[9px] font-semibold text-slate-400 leading-none">
                                        Bersponsor
                                      </span>
                                    ) : (
                                      <p className="text-[9.5px] text-slate-400 truncate leading-none">
                                        {item.shopName || "MarketPointID"}
                                      </p>
                                    )}
                                  </div>
                                </Link>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                    {/* Direct Search Trigger Row */}
                    <button
                      type="button"
                      onClick={() => executeMobileSearch(searchQuery)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-neutral-900 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] flex items-center justify-center shrink-0">
                          <Search className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-xs text-slate-600 dark:text-neutral-300 truncate">
                          Cari <span className="font-bold text-slate-900 dark:text-white">&quot;{searchQuery.trim()}&quot;</span> di semua produk
                        </span>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    {suggestions.length > 0 ? (
                      <>
                        {/* Mobile Saran Kata Kunci (Grouped for multi-seller comparison) */}
                        {suggestions.some((i: any) => i.suggestionType === "keyword") && (
                          <div className="py-2 px-3 space-y-0.5">
                            <div className="px-1.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                              <TrendingUp className="w-3 h-3 text-[#00AA5B]" />
                              <span>Saran Pencarian</span>
                            </div>
                            {suggestions
                              .filter((i: any) => i.suggestionType === "keyword")
                              .map((kwItem: any) => (
                                <button
                                  key={kwItem.id}
                                  type="button"
                                  onClick={() => executeMobileSearch(kwItem.keyword)}
                                  className="w-full px-2 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-neutral-900 flex items-center justify-between gap-2 text-left transition-colors"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span className="text-xs font-medium text-slate-800 dark:text-neutral-100 truncate">
                                      {renderHighlightedText(kwItem.keyword, searchQuery)}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-semibold text-slate-400 shrink-0 whitespace-nowrap">
                                    {kwItem.shopCount > 1
                                      ? `${kwItem.shopCount} toko · mulai Rp${kwItem.minPrice.toLocaleString("id-ID")}`
                                      : kwItem.minPrice > 0
                                      ? `Rp${kwItem.minPrice.toLocaleString("id-ID")}`
                                      : ""}
                                  </span>
                                </button>
                              ))}
                          </div>
                        )}

                        {/* Mobile Toko Terkait */}
                        {suggestions.some((i: any) => i.suggestionType === "shop") && (
                          <div className="py-2.5 px-3 space-y-1">
                            <div className="px-1.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                              <Store className="w-3 h-3 text-[#00AA5B]" />
                              <span>Toko Terkait</span>
                            </div>
                            {suggestions
                              .filter((i: any) => i.suggestionType === "shop")
                              .map((item: any, idx: number) => {
                                const isMarketPoint = item.slug === "marketpoint" || item.id === "marketpoint" || item.id === "7eiFB7ievpRHlVbdq049z3AhtT73";
                                const hasVerified = Boolean(item.isVerified || item.isOfficial || isMarketPoint);
                                const hasOfficial = Boolean(item.isOfficial || isMarketPoint);
                                const rAvg = Number(item.ratingAvg) || (isMarketPoint || hasOfficial ? 5.0 : 0);
                                const rCount = Number(item.totalReviews) || (isMarketPoint || hasOfficial ? 2 : 0);

                                return (
                                  <Link
                                    key={`mobile-shop-${item.id}-${idx}`}
                                    href={`/${item.slug}`}
                                    onClick={() => {
                                      saveRecentSearch(searchQuery);
                                      setIsMobileOverlayOpen(false);
                                    }}
                                    className="flex items-center justify-between gap-3 px-2 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-neutral-900 transition-colors group"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <Avatar className="h-10 w-10 rounded-full border border-slate-200/80 dark:border-neutral-800 shrink-0">
                                        {(item.logoUrl || item.logo) && <AvatarImage src={item.logoUrl || item.logo} alt={item.name} />}
                                        <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-xs font-bold">
                                          {item.name ? item.name.substring(0, 1) : "T"}
                                        </AvatarFallback>
                                      </Avatar>
                                      <div className="flex flex-col min-w-0">
                                        <div className="flex items-center gap-1 flex-wrap">
                                          <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#00AA5B] truncate">
                                            {renderHighlightedText(item.name || "", searchQuery)}
                                          </span>
                                          {hasVerified && (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img src="/assets/badge/verified.png?v=3" alt="Verified Store" className="w-3.5 h-3.5 object-contain shrink-0" />
                                          )}
                                          {hasOfficial && (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img src="/assets/badge/officials.png" alt="Official Store" className="w-3.5 h-3.5 object-contain shrink-0" />
                                          )}
                                          {item.isSponsoredShop && (
                                            <span className="px-1.5 py-[2px] rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-bold leading-none shrink-0">
                                              Bersponsor
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mt-0.5">
                                          <span className="truncate max-w-[120px]">
                                            {(() => {
                                              const raw = item.city || item.location;
                                              if (typeof raw === "string" && raw.trim() && raw.trim() !== "[object Object]") return raw.trim();
                                              if (raw && typeof raw === "object") return raw.city || raw.province || "Indonesia";
                                              return "Indonesia";
                                            })()}
                                          </span>
                                          <span className="opacity-40">•</span>
                                          <div className="flex items-center gap-0.5 text-[#FFC400]">
                                            <Star className={cn("w-3 h-3", rAvg > 0 ? "fill-[#FFC400]" : "text-slate-300 fill-slate-200")} />
                                            <span className="text-slate-700 dark:text-neutral-200 font-bold text-[11px]">
                                              {rAvg > 0 ? rAvg.toFixed(1) : "Baru"}
                                            </span>
                                            {rCount > 0 && (
                                              <span className="text-slate-400 text-[10px] font-normal">({rCount})</span>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[10.5px] font-bold text-[#00AA5B] shrink-0">
                                      Kunjungi
                                    </span>
                                  </Link>
                                );
                              })}
                          </div>
                        )}

                        {/* Mobile Produk Terkait (Rich Rows: Thumbnail, Highlighted Title, Price, Shop, Sold) */}
                        {suggestions.some((i: any) => i.suggestionType === "product") && (
                          <div className="py-2.5 px-3 space-y-1">
                            <div className="px-1.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                              <ShoppingBag className="w-3 h-3 text-[#00AA5B]" />
                              <span>Produk Terkait</span>
                            </div>
                            {suggestions
                              .filter((i: any) => i.suggestionType === "product")
                              .map((item: any, idx: number) => {
                                const thumb = getProductThumbnail(item);
                                const priceVal = Number(item.price || 0);
                                const soldVal = Number(item.salesCount ?? item.soldCount ?? 0);
                                return (
                                  <Link
                                    key={`mobile-prod-${item.id}-${idx}`}
                                    href={`/${item.shopSlug || "marketpoint"}/${item.slug || item.id}`}
                                    onClick={() => {
                                      saveRecentSearch(searchQuery);
                                      setIsMobileOverlayOpen(false);
                                    }}
                                    className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-neutral-900 transition-colors group"
                                  >
                                    <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200/70 dark:border-neutral-800 flex items-center justify-center shrink-0 overflow-hidden">
                                      {thumb ? (
                                        /* eslint-disable-next-line @next/next/no-img-element */
                                        <img
                                          src={thumb}
                                          alt={item.title}
                                          className="w-full h-full object-cover"
                                          onError={(e) => {
                                            (e.currentTarget as HTMLImageElement).style.display = "none";
                                          }}
                                        />
                                      ) : (
                                        <Search className="w-4 h-4 text-slate-400" />
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <p className="text-xs font-semibold text-slate-800 dark:text-neutral-100 line-clamp-1 leading-snug group-hover:text-[#00AA5B] transition-colors">
                                        {renderHighlightedText(item.title || "", searchQuery)}
                                      </p>
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-xs font-extrabold text-[#00AA5B] tabular-nums leading-none">
                                          Rp{priceVal.toLocaleString("id-ID")}
                                        </span>
                                        {item.isSponsored && (
                                          <span className="px-1.5 py-[2px] rounded bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[9px] font-bold leading-none">
                                            Bersponsor
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400 leading-none">
                                        <span className="truncate max-w-[130px]">{item.shopName || "Toko Seller"}</span>
                                        {soldVal > 0 && (
                                          <>
                                            <span className="opacity-40">•</span>
                                            <span>{soldVal} terjual</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                    <ChevronRight className="w-4 h-4 text-slate-300 dark:text-neutral-600 shrink-0" />
                                  </Link>
                                );
                              })}
                          </div>
                        )}

                        {/* Bottom See All Results CTA */}
                        <div className="p-3">
                          <button
                            type="button"
                            onClick={() => executeMobileSearch(searchQuery)}
                            className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-neutral-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs font-bold text-slate-700 dark:text-neutral-200 hover:text-[#00AA5B] transition-colors"
                          >
                            Lihat semua hasil untuk &quot;{searchQuery.trim()}&quot;
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="p-8 text-center space-y-2">
                        <div className="w-11 h-11 mx-auto rounded-2xl bg-slate-100 dark:bg-neutral-900 flex items-center justify-center text-slate-400">
                          <Search className="w-5 h-5" />
                        </div>
                        <p className="text-xs font-semibold text-slate-700 dark:text-neutral-200">
                          Belum ada rekomendasi instan untuk &quot;{searchQuery.trim()}&quot;
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Tekan tombol <span className="font-bold text-[#00AA5B]">Cari</span> untuk mencari di seluruh katalog.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Action Area */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {user && (
              <div className="hidden md:flex items-center gap-1">
                <HeaderCartMenu
                  openOnHover
                  onOpenChangeExternal={(v) => setHoverMenuState((prev) => ({ ...prev, cart: v }))}
                />
                <NotificationBell
                  openOnHover
                  onOpenChangeExternal={(v) => setHoverMenuState((prev) => ({ ...prev, notif: v }))}
                />
                <HeaderChatMenu
                  openOnHover
                  onOpenChangeExternal={(v) => setHoverMenuState((prev) => ({ ...prev, chat: v }))}
                />
                <span className="h-5 w-px bg-slate-200 dark:bg-zinc-800 ml-1.5 mr-0.5" aria-hidden="true" />
              </div>
            )}

            {/* Toko Button (Desktop Only - Only if user has a shop) */}
            {user && hasShop && (
              <Button
                asChild
                variant="ghost"
                className="hidden md:flex items-center gap-2 h-10 px-2.5 rounded-xl text-[13.5px] font-semibold text-slate-800 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <Link href="/my-shop">
                  <Avatar className="h-7 w-7 rounded-lg border border-slate-200/80 shrink-0">
                    {(shopData?.logoUrl || shopData?.logo || shopData?.photoURL || shopData?.image) && (
                      <AvatarImage
                        src={shopData?.logoUrl || shopData?.logo || shopData?.photoURL || shopData?.image}
                        alt={shopData?.name || shopData?.shopName || "Toko Saya"}
                        className="object-cover"
                      />
                    )}
                    <AvatarFallback className="rounded-lg bg-[#00AA5B]/10 text-[#00AA5B]">
                      <Store className="w-3.5 h-3.5" />
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate max-w-[110px] lg:max-w-[140px]">
                    {shopData?.name || shopData?.shopName || "Toko Saya"}
                  </span>
                </Link>
              </Button>
            )}

            <div className="flex items-center gap-2">
              {loading ? (
                <div className="h-9 w-9 rounded-full bg-muted animate-pulse" />
              ) : user ? (
                <>
                  {/* Mobile Logged-in Actions: Keranjang & Chat */}
                  <div className="flex md:hidden items-center gap-0.5">
                    <Button
                      asChild
                      size="icon"
                      variant="ghost"
                      className="relative rounded-xl h-9 w-9 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors [&_svg]:size-5"
                    >
                      <Link href="/cart" aria-label="Keranjang">
                        <ShoppingCart className="w-5 h-5" />
                        {cartCount > 0 && (
                          <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF385C] text-white text-[9.5px] font-extrabold leading-none flex items-center justify-center ring-2 ring-white dark:ring-[#0A0A0A] tabular-nums">
                            {cartCount > 99 ? "99+" : cartCount}
                          </span>
                        )}
                      </Link>
                    </Button>
                    <NotificationBell className="h-9 w-9" />
                    <Button
                      asChild
                      size="icon"
                      variant="ghost"
                      className="rounded-xl h-9 w-9 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors [&_svg]:size-5"
                    >
                      <Link href="/chat" aria-label="Chat">
                        <MessageCircleMore className="w-5 h-5" />
                      </Link>
                    </Button>
                  </div>

                  {/* Desktop Logged-in Profile Dropdown */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="hidden md:flex items-center gap-2 outline-none group cursor-pointer rounded-xl px-2.5 py-1.5 hover:bg-slate-100 transition-colors">
                        <Avatar className="h-8 w-8 rounded-lg border border-slate-200/80 shrink-0">
                          <AvatarImage
                            src={photoURL}
                            alt={fullDisplayName}
                            referrerPolicy="no-referrer"
                          />
                          <AvatarFallback className="rounded-lg bg-[#00AA5B] text-white text-[10px] font-bold">
                            {fullDisplayName.substring(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-[13.5px] font-semibold text-slate-800 truncate max-w-[140px]">
                          {fullDisplayName}
                        </span>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="w-64 mt-2 rounded-xl border border-slate-200 bg-white p-0 shadow-[0_10px_30px_rgba(15,23,42,0.12)] overflow-hidden"
                    >
                      {/* Profile Header */}
                      <Link
                        href="/profile"
                        className="flex items-center gap-2.5 px-3.5 py-3 hover:bg-slate-50 transition-colors group"
                      >
                        <Avatar className="h-9 w-9 rounded-lg border border-slate-200 shrink-0">
                          <AvatarImage
                            src={photoURL}
                            alt={fullDisplayName}
                            referrerPolicy="no-referrer"
                          />
                          <AvatarFallback className="rounded-lg bg-[#00AA5B] text-white text-xs font-bold">
                            {fullDisplayName.substring(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col min-w-0 flex-1">
                          <p className="text-[13px] font-bold text-slate-900 truncate leading-tight group-hover:text-[#00AA5B] transition-colors">
                            {fullDisplayName}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500 truncate mt-0.5 leading-tight">
                            {user.email}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#00AA5B] shrink-0 transition-colors" />
                      </Link>

                      {/* Saldo & MCoin Real-Time Strip */}
                      <div className="px-3 pb-3">
                        <Link
                          href="/wallet"
                          className="grid grid-cols-2 divide-x divide-slate-200 rounded-lg bg-slate-50 border border-slate-200/90 hover:border-[#00AA5B]/40 hover:bg-[#00AA5B]/[0.03] transition-colors py-1.5"
                        >
                          <div className="px-2.5 flex items-center gap-2 min-w-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src="/assets/icon/wallets.png"
                              alt="Saldo"
                              className="w-4 h-4 object-contain shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-[10px] font-medium text-slate-500 leading-none">Saldo</p>
                              <p className="text-[11.5px] font-bold text-slate-900 truncate mt-0.5 leading-tight">
                                Rp {displayBalance.toLocaleString("id-ID")}
                              </p>
                            </div>
                          </div>
                          <div className="px-2.5 flex items-center gap-2 min-w-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src="/assets/icon/mcoins.png"
                              alt="MCoin"
                              className="w-4 h-4 object-contain shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-[10px] font-medium text-slate-500 leading-none">MCoin</p>
                              <p className="text-[11.5px] font-bold text-slate-900 truncate mt-0.5 leading-tight">
                                {displayMCoins.toLocaleString("id-ID")}
                              </p>
                            </div>
                          </div>
                        </Link>
                      </div>

                      <div className="border-t border-slate-200" />

                      {/* Menu Items */}
                      <div className="p-1.5">
                        <DropdownMenuItem asChild className="rounded-lg px-2.5 py-2 cursor-pointer focus:bg-slate-100">
                          <Link href="/profile" className="flex items-center justify-between w-full">
                            <div className="flex items-center gap-2.5">
                              <UserIcon className="w-4 h-4 text-slate-500 shrink-0" />
                              <span className="text-[13px] font-medium text-slate-700">Profil Saya</span>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          </Link>
                        </DropdownMenuItem>

                        <DropdownMenuItem asChild className="rounded-lg px-2.5 py-2 cursor-pointer focus:bg-slate-100">
                          <Link href="/wishlist" className="flex items-center justify-between w-full">
                            <div className="flex items-center gap-2.5">
                              <Heart className="w-4 h-4 text-rose-500 shrink-0" />
                              <span className="text-[13px] font-medium text-slate-700">Wishlist</span>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          </Link>
                        </DropdownMenuItem>

                        {hasShop ? (
                          <DropdownMenuItem asChild className="rounded-lg px-2.5 py-2 cursor-pointer focus:bg-slate-100">
                            <Link href="/my-shop" className="flex items-center justify-between w-full">
                              <div className="flex items-center gap-2.5">
                                <Store className="w-4 h-4 text-[#00AA5B] shrink-0" />
                                <span className="text-[13px] font-medium text-slate-700">Toko Saya</span>
                              </div>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                            </Link>
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem asChild className="rounded-lg px-2.5 py-2 cursor-pointer focus:bg-slate-100">
                            <Link href="/my-shop/setup" className="flex items-center justify-between w-full">
                              <div className="flex items-center gap-2.5">
                                <Store className="w-4 h-4 text-[#00AA5B] shrink-0" />
                                <span className="text-[13px] font-medium text-slate-700">Buka Toko</span>
                              </div>
                              <span className="text-[10px] font-bold text-[#00AA5B] bg-[#00AA5B]/10 px-1.5 py-0.5 rounded">
                                Gratis
                              </span>
                            </Link>
                          </DropdownMenuItem>
                        )}
                      </div>

                      <div className="border-t border-slate-200" />

                      <div className="p-1.5">
                        <DropdownMenuItem
                          onClick={handleLogout}
                          className="rounded-lg px-2.5 py-2 cursor-pointer focus:bg-rose-50 text-rose-600 focus:text-rose-600"
                        >
                          <div className="flex items-center gap-2.5">
                            <LogOut className="w-4 h-4 text-rose-500 shrink-0" />
                            <span className="text-[13px] font-semibold">Keluar</span>
                          </div>
                        </DropdownMenuItem>
                      </div>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              ) : (
                <>
                  <Button
                    asChild
                    size="icon"
                    variant="ghost"
                    className="relative hidden md:inline-flex rounded-xl h-10 w-10 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors [&_svg]:size-5"
                  >
                    <Link href="/cart" aria-label="Keranjang">
                      <ShoppingCart className="w-5 h-5" />
                      {cartCount > 0 && (
                        <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FF385C] text-white text-[10px] font-extrabold leading-none flex items-center justify-center ring-2 ring-white dark:ring-[#0A0A0A] tabular-nums">
                          {cartCount > 99 ? "99+" : cartCount}
                        </span>
                      )}
                    </Link>
                  </Button>
                  <span className="hidden md:block h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true" />
                  <Button
                    asChild
                    size="sm"
                    className="h-9 px-4 md:px-5 rounded-lg text-xs md:text-[13px] font-bold text-[#00AA5B] bg-white border border-[#00AA5B] hover:bg-[#00AA5B]/5 transition-colors shadow-none"
                  >
                    <Link href="/login">Masuk</Link>
                  </Button>
                  <Button
                    asChild
                    size="sm"
                    className="hidden md:inline-flex h-9 px-5 rounded-lg text-[13px] font-bold text-white bg-[#00AA5B] hover:bg-[#00944F] transition-colors shadow-none"
                  >
                    <Link href="/register">Daftar</Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Sub-Header Bar */}
        <div
          className={cn(
            "hidden md:flex items-center w-full bg-background overflow-hidden transition-all duration-200 ease-out",
            hideSubHeader ? "max-h-0 opacity-0 pointer-events-none" : "max-h-10 h-10 opacity-100"
          )}
        >
          <div className="max-w-screen-2xl mx-auto px-6 w-full flex items-center justify-between gap-4">
            <nav className="flex items-center gap-6" aria-label="Navigasi cepat">
              {[
                { label: "Beranda", href: "/" },
                { label: "Deals", href: "/deals" },
                { label: "Official", href: "/official" },
                { label: "Transaksi", href: "/transactions" },
              ].map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname?.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "text-[13px] transition-colors",
                      isActive
                        ? "font-semibold text-[#00AA5B]"
                        : "font-medium text-slate-600 hover:text-[#00AA5B] dark:text-zinc-400 dark:hover:text-[#00AA5B]"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Center: Live Order Ticker (Mock Preview) */}
            <LiveOrderTicker />

            {/* Right Controls: Theme Toggle + Language & Currency */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Theme Toggle (Icon Only) */}
              <div
                role="group"
                aria-label="Pilih tema"
                className="inline-flex items-center rounded-xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => handleSetTheme("light")}
                  title="Mode Terang"
                  aria-label="Mode Terang"
                  className={cn(
                    "inline-flex items-center justify-center w-7 h-7 rounded-[9px] transition-all cursor-pointer",
                    theme === "light"
                      ? "bg-[#00AA5B]/[0.08] text-[#00AA5B] border !border-[#00AA5B]"
                      : "text-slate-600 dark:text-zinc-400 border border-transparent hover:text-slate-900 dark:hover:text-zinc-200"
                  )}
                >
                  <Sun className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSetTheme("dark")}
                  title="Mode Gelap"
                  aria-label="Mode Gelap"
                  className={cn(
                    "inline-flex items-center justify-center w-7 h-7 rounded-[9px] transition-all cursor-pointer",
                    theme === "dark"
                      ? "bg-[#00AA5B]/[0.12] text-[#00AA5B] border !border-[#00AA5B]"
                      : "text-slate-600 dark:text-zinc-400 border border-transparent hover:text-slate-900 dark:hover:text-zinc-200"
                  )}
                >
                  <Moon className="w-3.5 h-3.5" />
                </button>
              </div>

              <LocaleCurrencyPicker />

              <span className="h-4 w-px bg-slate-200 dark:bg-zinc-800 mx-0.5" aria-hidden="true" />

              <Link
                href="/support"
                className={cn(
                  "inline-flex items-center gap-1.5 text-[13px] transition-colors whitespace-nowrap",
                  pathname === "/support" || pathname?.startsWith("/support/")
                    ? "font-semibold text-[#00AA5B]"
                    : "font-medium text-slate-600 hover:text-[#00AA5B] dark:text-zinc-400 dark:hover:text-[#00AA5B]"
                )}
              >
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Pusat Bantuan</span>
              </Link>
            </div>
          </div>
        </div>
      </header>
      <div className="hidden md:block h-10 shrink-0" aria-hidden="true" />
      {/* Smooth page + sub-header mask/backdrop when hovering Cart, Notification, or Chat */}
      <div
        aria-hidden="true"
        className={cn(
          "hidden md:block fixed inset-x-0 top-16 bottom-0 z-[45] bg-black/45 transition-opacity duration-200 pointer-events-none",
          isAnyHoverMenuOpen ? "opacity-100" : "opacity-0"
        )}
      />
    </>
  );
}
