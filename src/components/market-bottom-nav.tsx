"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { Icon } from "@iconify/react";
import { ChevronRight, Sun, Moon, HelpCircle, Globe, X, Settings2 } from "lucide-react";
import { doc, updateDoc } from "firebase/firestore";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LocaleCurrencyPicker } from "@/components/locale-currency-picker";
import { MobileOfficialChatSheet } from "@/components/mobile-official-chat-sheet";
import {
  THEME_EVENT_NAME,
  applyThemeToDocument,
  getStoredTheme,
  resolveEffectiveTheme,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

let hasBottomNavInitiallyRevealed = false;

export function MarketBottomNav() {
  const pathname = usePathname();
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [isFabMenuOpen, setIsFabMenuOpen] = useState(false);
  const [activeSheet, setActiveSheet] = useState<"preferences" | "support" | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [revealed, setRevealed] = useState(hasBottomNavInitiallyRevealed);
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();

  // Slide up cleanly ONCE after initial load/skeleton settles, never flicker on route transitions
  useEffect(() => {
    if (hasBottomNavInitiallyRevealed) {
      setRevealed(true);
      return;
    }
    if (authLoading) return;
    const timer = setTimeout(() => {
      hasBottomNavInitiallyRevealed = true;
      setRevealed(true);
    }, 260);
    return () => clearTimeout(timer);
  }, [authLoading]);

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

  useEffect(() => {
    setIsFabMenuOpen(false);
    setActiveSheet(null);
  }, [pathname]);

  // Lock background page scroll while FAB menu or any mobile bottom sheet is open
  const isOverlayLocked = isFabMenuOpen || Boolean(activeSheet);
  useEffect(() => {
    if (!isOverlayLocked) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isOverlayLocked]);

  const handleSetTheme = (next: "light" | "dark") => {
    setTheme(next);
    applyThemeToDocument(next);
    if (user && db) {
      updateDoc(doc(db, "users", user.uid), {
        "preferences.theme": next,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    }
  };

  const userDocRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "users", user.uid);
  }, [db, user]);
  const { data: userData } = useDoc(userDocRef);

  const rawPhoto = userData?.photoURL || user?.photoURL;
  const photoURL = rawPhoto === "/assets/avatar/duck.png" ? "/assets/avatar/duck.png" : (rawPhoto || undefined);
  const displayName = userData?.name || userData?.displayName || user?.displayName || user?.email || "User";
  const initials = displayName.trim().slice(0, 1).toUpperCase();

  // Monitor if a mobile search overlay is active anywhere on the page
  useEffect(() => {
    const checkSearch = () => {
      const active = Boolean(
        document.body.hasAttribute("data-search-open") ||
        document.body.classList.contains("search-open") ||
        document.querySelector('[data-mobile-search-overlay="true"]')
      );
      setIsSearchActive(active);
    };

    checkSearch();

    const observer = new MutationObserver(checkSearch);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-search-open", "class"],
    });

    window.addEventListener("search-overlay-change", checkSearch);
    return () => {
      observer.disconnect();
      window.removeEventListener("search-overlay-change", checkSearch);
    };
  }, []);

  // Logika untuk menyembunyikan bottom nav di rute tertentu (termasuk dashboard, toko, detail produk, admin, dsb.)
  const hideOnPaths = [
    '/login',
    '/register',
    '/my-shop',
    '/dashboard',
    '/products',
    '/topup',
    '/admin',
    '/checkout',
    '/cart',
    '/email',
    '/settings',
    '/wallet',
    '/transactions/',
    '/wishlist',
    '/favorites',
    '/inbox',
    '/chat',
  ];
  const isTransactionDetailPage = Boolean(pathname && pathname.startsWith('/transactions/') && pathname !== '/transactions');
  const segments = pathname ? pathname.split('/').filter(Boolean) : [];
  const isTokopediaProductPage = segments.length === 2 && !['admin', 'deals', 'official', 'transactions', 'profile', 'my-shop', 'login', 'register', 'checkout', 'api'].includes(segments[0]);

  const shouldHide = hideOnPaths.some(path => pathname?.startsWith(path)) || isTokopediaProductPage || isTransactionDetailPage || isSearchActive;
  const isBarVisible = revealed && !shouldHide;

  const navItems = [
    {
      label: "Beranda",
      icon: "solar:home-smile-angle-linear",
      activeIcon: "solar:home-smile-angle-bold",
      href: "/"
    },
    {
      label: "Deals",
      icon: "solar:sale-linear",
      activeIcon: "solar:sale-bold",
      href: "/deals"
    },
    {
      label: "Official",
      icon: "solar:verified-check-linear",
      activeIcon: "solar:verified-check-bold",
      href: "/official"
    },
    {
      label: "Transaksi",
      icon: "solar:bill-list-linear",
      activeIcon: "solar:bill-list-bold",
      href: "/transactions"
    },
    {
      label: "Akun",
      icon: "solar:user-circle-linear",
      activeIcon: "solar:user-circle-bold",
      href: "/profile"
    },
  ];

  return (
    <>
      {/* Backdrop for Speed Dial FAB menu */}
      <div
        aria-hidden="true"
        onClick={() => setIsFabMenuOpen(false)}
        className={cn(
          "lg:hidden fixed inset-0 z-[41] bg-black/25 touch-none transition-opacity duration-200",
          isFabMenuOpen && !activeSheet ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
      />

      {/* Speed Dial Action Buttons (Preferensi & Bantuan) */}
      <div
        aria-hidden={!isFabMenuOpen || Boolean(activeSheet)}
        className={cn(
          "lg:hidden fixed right-3 bottom-[122px] z-[42] flex flex-col items-end gap-2.5 transition-all duration-200 ease-out",
          isFabMenuOpen && !activeSheet
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 translate-y-3 pointer-events-none"
        )}
      >
        {/* 1. Bantuan (Live Chat MarketPointID Official) */}
        <button
          type="button"
          onClick={() => {
            setIsFabMenuOpen(false);
            setActiveSheet("support");
          }}
          className="group flex items-center gap-2 cursor-pointer"
        >
          <span className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-[#181818] text-slate-800 dark:text-neutral-100 border border-slate-200 dark:border-neutral-700 shadow-[0_4px_14px_rgba(15,23,42,0.12)]">
            Bantuan
          </span>
          <span className="w-10 h-10 rounded-full bg-[#00AA5B] text-white shadow-[0_4px_14px_rgba(0,170,91,0.35)] flex items-center justify-center active:scale-95 transition-transform">
            <Icon icon="solar:headphones-round-sound-bold-duotone" className="w-5 h-5" />
          </span>
        </button>

        {/* 2. Preferensi (Tema, Bahasa & Mata Uang) */}
        <button
          type="button"
          onClick={() => {
            setIsFabMenuOpen(false);
            setActiveSheet("preferences");
          }}
          className="group flex items-center gap-2 cursor-pointer"
        >
          <span className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-[#181818] text-slate-800 dark:text-neutral-100 border border-slate-200 dark:border-neutral-700 shadow-[0_4px_14px_rgba(15,23,42,0.12)]">
            Preferensi
          </span>
          <span className="w-10 h-10 rounded-full bg-white dark:bg-[#181818] text-[#00AA5B] border border-slate-200 dark:border-neutral-700 shadow-[0_4px_14px_rgba(15,23,42,0.14)] flex items-center justify-center active:scale-95 transition-transform">
            <Settings2 className="w-4 h-4" />
          </span>
        </button>
      </div>

      {/* Floating Quick-Menu Trigger Button (bottom-right above footer nav) */}
      <button
        type="button"
        onClick={() => setIsFabMenuOpen((prev) => !prev)}
        aria-expanded={isFabMenuOpen}
        aria-label={isFabMenuOpen ? "Tutup menu cepat" : "Buka menu cepat"}
        className={cn(
          "lg:hidden fixed right-3 bottom-[74px] z-[42] w-10 h-10 rounded-full flex items-center justify-center border border-slate-200 dark:border-neutral-700 bg-white/95 dark:bg-[#181818]/95 backdrop-blur-md text-slate-700 dark:text-neutral-200 shadow-[0_4px_14px_rgba(15,23,42,0.14)] hover:text-[#00AA5B] dark:hover:text-[#00AA5B] active:scale-95 transition-all duration-300 ease-out cursor-pointer",
          isFabMenuOpen && "bg-[#00AA5B] border-[#00AA5B] text-white hover:text-white dark:bg-[#00AA5B] dark:border-[#00AA5B] dark:text-white",
          (!isBarVisible || activeSheet) && "opacity-0 translate-y-6 scale-90 pointer-events-none"
        )}
      >
        {isFabMenuOpen ? (
          <X className="w-4 h-4" />
        ) : (
          <Icon icon="solar:menu-dots-bold" className="w-5 h-5" />
        )}
      </button>

      {/* Shared Bottom Sheet Backdrop */}
      <div
        aria-hidden="true"
        onClick={() => setActiveSheet(null)}
        className={cn(
          "lg:hidden fixed inset-0 z-[45] bg-black/50 backdrop-blur-[1px] touch-none transition-opacity duration-300",
          activeSheet ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
      />

      {/* Slide-Up Mobile Bottom Sheet: Preferensi */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Preferensi"
        aria-hidden={activeSheet !== "preferences"}
        className={cn(
          "lg:hidden fixed inset-x-0 bottom-0 z-[46] rounded-t-3xl bg-white dark:bg-[#141414] border-t border-slate-200/80 dark:border-neutral-800 shadow-[0_-12px_40px_rgba(15,23,42,0.18)] overscroll-contain transition-transform duration-300 ease-out will-change-transform",
          activeSheet === "preferences"
            ? "translate-y-0 pointer-events-auto"
            : "translate-y-full pointer-events-none"
        )}
      >
        {/* Top Grab Handle */}
        <div className="flex justify-center pt-2.5 pb-1">
          <button
            type="button"
            onClick={() => setActiveSheet(null)}
            aria-label="Tutup"
            className="w-10 h-1 rounded-full bg-slate-200 dark:bg-neutral-700 cursor-pointer"
          />
        </div>

        {/* Sheet Header */}
        <div className="px-5 pt-2 pb-3.5 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-neutral-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <Settings2 className="w-5 h-5 text-[#00AA5B] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                Preferensi
              </h3>
              <p className="text-[11.5px] text-slate-500 dark:text-neutral-400 leading-tight mt-0.5 truncate">
                Bahasa, mata uang, tema &amp; pusat bantuan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveSheet(null)}
            aria-label="Tutup menu"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-neutral-800 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sheet Body */}
        <div className="px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-3">
          {/* 1. Theme Toggle */}
          <div className="rounded-2xl bg-slate-50/90 dark:bg-[#1B1B1B] border border-slate-200/70 dark:border-neutral-800 px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#00AA5B]/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                {theme === "dark" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight">
                  Tampilan Tema
                </p>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-tight mt-0.5">
                  {theme === "dark" ? "Mode Gelap aktif" : "Mode Terang aktif"}
                </p>
              </div>
            </div>
            <div
              role="group"
              aria-label="Pilih tema"
              className="inline-flex items-center rounded-xl border border-slate-200/90 dark:border-neutral-700 bg-white dark:bg-[#141414] p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSetTheme("light")}
                title="Mode Terang"
                aria-label="Mode Terang"
                className={cn(
                  "inline-flex items-center justify-center w-8 h-8 rounded-[9px] transition-all cursor-pointer",
                  theme === "light"
                    ? "bg-[#00AA5B]/[0.1] text-[#00AA5B] border !border-[#00AA5B]"
                    : "text-slate-500 dark:text-neutral-400 border border-transparent hover:text-slate-900 dark:hover:text-neutral-200"
                )}
              >
                <Sun className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleSetTheme("dark")}
                title="Mode Gelap"
                aria-label="Mode Gelap"
                className={cn(
                  "inline-flex items-center justify-center w-8 h-8 rounded-[9px] transition-all cursor-pointer",
                  theme === "dark"
                    ? "bg-[#00AA5B]/[0.14] text-[#00AA5B] border !border-[#00AA5B]"
                    : "text-slate-500 dark:text-neutral-400 border border-transparent hover:text-slate-900 dark:hover:text-neutral-200"
                )}
              >
                <Moon className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 2. Bahasa & Mata Uang */}
          <div className="rounded-2xl bg-slate-50/90 dark:bg-[#1B1B1B] border border-slate-200/70 dark:border-neutral-800 px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#00AA5B]/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight">
                  Bahasa &amp; Mata Uang
                </p>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-tight mt-0.5 truncate">
                  Atur bahasa &amp; kurs harga
                </p>
              </div>
            </div>
            <LocaleCurrencyPicker className="h-9 px-2.5 rounded-xl text-xs shrink-0" />
          </div>

          {/* 3. Pusat Bantuan */}
          <Link
            href="/support"
            onClick={() => setActiveSheet(null)}
            className="rounded-2xl bg-slate-50/90 dark:bg-[#1B1B1B] hover:bg-slate-100 dark:hover:bg-neutral-800/80 border border-slate-200/70 dark:border-neutral-800 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#00AA5B]/10 text-[#00AA5B] flex items-center justify-center shrink-0">
                <HelpCircle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight">
                  Pusat Bantuan
                </p>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-tight mt-0.5 truncate">
                  Panduan belanja, garansi &amp; dukungan
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-neutral-500 shrink-0" />
          </Link>
        </div>
      </div>

      {/* Slide-Up Mobile Bottom Sheet: Live Chat MarketPointID Official */}
      <MobileOfficialChatSheet
        open={activeSheet === "support"}
        onClose={() => setActiveSheet(null)}
        buyerName={displayName}
        buyerAvatar={photoURL}
      />

      <nav
        aria-hidden={!isBarVisible}
        className={cn(
          "lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#141414] border-t border-border px-2 h-16 flex items-center justify-around pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.05)] transition-all duration-300 ease-out will-change-transform",
          isBarVisible
            ? "translate-y-0 opacity-100 pointer-events-auto"
            : "translate-y-full opacity-0 pointer-events-none"
        )}
      >
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 min-w-[64px] h-full transition-all active:scale-95",
                isActive ? "text-[#00AA5B]" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <div className="relative flex items-center justify-center">
                {item.href === "/profile" && user ? (
                  <Avatar
                    className={cn(
                      "w-6 h-6 transition-all duration-300 ease-out",
                      isActive
                        ? "ring-2 ring-[#00AA5B] scale-110"
                        : "ring-1 ring-border"
                    )}
                  >
                    {photoURL && (
                      <AvatarImage
                        src={photoURL}
                        alt={displayName}
                        className="object-cover"
                      />
                    )}
                    <AvatarFallback className="bg-[#00AA5B]/15 text-[#00AA5B] text-[10px] font-bold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                ) : (
                  <Icon
                    icon={isActive ? item.activeIcon : item.icon}
                    className={cn(
                      "w-6 h-6 transition-all duration-300 ease-out",
                      isActive ? "text-[#00AA5B] scale-110" : "text-muted-foreground"
                    )}
                  />
                )}
              </div>
              <span className={cn(
                "text-[10px] leading-none transition-colors duration-200",
                isActive ? "font-semibold text-[#00AA5B]" : "font-medium text-muted-foreground"
              )}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
