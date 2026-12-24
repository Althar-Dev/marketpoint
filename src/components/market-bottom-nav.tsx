"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { Icon } from "@iconify/react";
import { doc } from "firebase/firestore";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export function MarketBottomNav() {
  const pathname = usePathname();
  const [isSearchActive, setIsSearchActive] = useState(false);
  const { user } = useUser();
  const db = useFirestore();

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

  if (shouldHide) return null;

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
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-border px-2 h-16 flex items-center justify-around pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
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
  );
}
