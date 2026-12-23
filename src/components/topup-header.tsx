"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Search, X } from "lucide-react";
import { Icon } from "@iconify/react";
import { useUser } from "@/firebase";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function TopUpHeader() {
  const pathname = usePathname() || "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();

  const segments = pathname.split("/").filter(Boolean);
  const isDetailPage = pathname.startsWith("/topup/") && segments.length >= 3;

  const [query, setQuery] = useState("");

  useEffect(() => {
    const q = searchParams?.get("q") || searchParams?.get("search") || "";
    setQuery(q);
  }, [searchParams]);

  const handleSearchChange = (value: string) => {
    setQuery(value);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("topup-search-change", { detail: value }));
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (isDetailPage) {
      router.push(trimmed ? `/topup?q=${encodeURIComponent(trimmed)}` : "/topup");
    } else if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("topup-search-change", { detail: trimmed }));
    }
  };

  const handleBack = () => {
    if (isDetailPage) {
      router.push("/topup");
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md border-b border-slate-200/70">
      <div className="max-w-screen-xl mx-auto px-3.5 sm:px-6 md:px-8 h-14 sm:h-16 flex items-center justify-between gap-2.5 sm:gap-5">
        {/* LEFT: Mobile = Back button | Desktop = Logo */}
        <div className="flex items-center shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleBack}
            aria-label="Kembali"
            className="md:hidden h-9 w-9 -ml-1.5 rounded-xl text-slate-700 hover:text-slate-900 hover:bg-slate-100 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>

          <Link href="/" className="hidden md:flex items-center gap-2 group shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/img/logo.png"
              alt="MarketPointID"
              className="h-8 w-auto object-contain transition-transform group-hover:scale-105"
            />
            <span className="font-headline font-bold text-lg tracking-tight text-slate-900 leading-none select-none">
              MarketPoint<span className="text-[#00AA5B]">ID</span>
            </span>
          </Link>
        </div>

        {/* CENTER: Search Bar (Mobile & Desktop) */}
        <form onSubmit={handleSearchSubmit} className="flex-1 max-w-xl">
          <div className="relative flex items-center w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Cari game, pulsa, PLN, e-wallet..."
              className="w-full h-9 sm:h-10 pl-9 sm:pl-10 pr-8 rounded-xl bg-slate-100/80 border border-transparent focus:bg-white focus:border-[#00AA5B] focus:outline-none text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 transition-all"
            />
            {query && (
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </form>

        {/* RIGHT: Mobile = Transaksi | Desktop = Profile */}
        <div className="flex items-center shrink-0">
          {/* Mobile Only: Transaksi */}
          <Link
            href="/transactions"
            aria-label="Riwayat Transaksi"
            className="md:hidden h-10 w-10 rounded-xl flex items-center justify-center text-slate-700 hover:text-[#00AA5B] hover:bg-slate-100 transition-colors shrink-0"
          >
            <Icon icon="solar:bill-list-linear" width={24} height={24} />
          </Link>

          {/* Desktop Only: Profile (logged in) or Masuk (logged out) */}
          {user ? (
            <Link
              href="/profile"
              aria-label="Profil"
              title={user.displayName || "Profil Saya"}
              className="hidden md:flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-slate-100 transition-colors"
            >
              <Avatar className="w-8 h-8 rounded-lg border border-slate-200/80 shrink-0">
                <AvatarImage src={user.photoURL || undefined} referrerPolicy="no-referrer" />
                <AvatarFallback className="rounded-lg bg-[#00AA5B] text-white text-[11px] font-bold">
                  {(user.displayName || user.email || "U").substring(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="text-[13.5px] font-semibold text-slate-800 truncate max-w-[120px]">
                {user.displayName || user.email?.split("@")[0] || "Profil"}
              </span>
            </Link>
          ) : (
            <Button
              asChild
              size="sm"
              className="hidden md:inline-flex h-9 px-5 rounded-lg text-[13px] font-bold text-[#00AA5B] bg-white border border-[#00AA5B] hover:bg-[#00AA5B]/5 transition-colors shadow-none"
            >
              <Link href="/login">Masuk</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
