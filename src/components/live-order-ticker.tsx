"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface LiveOrderItem {
  id: string;
  buyerMasked: string;
  productTitle: string;
  timeAgo: string;
  href?: string;
}

const MOCK_LIVE_ORDERS: LiveOrderItem[] = [
  {
    id: "mock-1",
    buyerMasked: "Al***",
    productTitle: "Netflix Premium UHD 1 Bulan",
    timeAgo: "1 menit lalu",
    href: "/deals",
  },
  {
    id: "mock-2",
    buyerMasked: "Ri***",
    productTitle: "Canva Pro Education Lifetime",
    timeAgo: "3 menit lalu",
    href: "/deals",
  },
  {
    id: "mock-3",
    buyerMasked: "De***",
    productTitle: "Spotify Premium Individual 3 Bulan",
    timeAgo: "5 menit lalu",
    href: "/deals",
  },
  {
    id: "mock-4",
    buyerMasked: "Fa***",
    productTitle: "ChatGPT Plus Private Account",
    timeAgo: "8 menit lalu",
    href: "/deals",
  },
  {
    id: "mock-5",
    buyerMasked: "Na***",
    productTitle: "CapCut Pro 1 Bulan Garansi Penuh",
    timeAgo: "12 menit lalu",
    href: "/deals",
  },
];

export function LiveOrderTicker({ className }: { className?: string }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused || MOCK_LIVE_ORDERS.length <= 1) return;

    const interval = setInterval(() => {
      setIsVisible(false);
      const swapTimeout = setTimeout(() => {
        setActiveIndex((prev) => (prev + 1) % MOCK_LIVE_ORDERS.length);
        setIsVisible(true);
      }, 220);

      return () => clearTimeout(swapTimeout);
    }, 4500);

    return () => clearInterval(interval);
  }, [isPaused]);

  const item = MOCK_LIVE_ORDERS[activeIndex];

  return (
    <div
      className={cn("hidden lg:flex items-center justify-center min-w-0 flex-1 px-4", className)}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <Link
        href={item.href || "/deals"}
        className="group inline-flex items-center gap-2 max-w-[440px] h-7 px-3 rounded-full bg-slate-100/80 dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 hover:border-[#00AA5B]/40 dark:hover:border-[#00AA5B]/40 transition-colors overflow-hidden"
      >
        {/* Pulsing Live Dot */}
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00AA5B] opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00AA5B]" />
        </span>

        {/* Animated Order Text */}
        <span
          className={cn(
            "flex items-center gap-1 text-[11.5px] leading-none truncate transition-all duration-200",
            isVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-1"
          )}
        >
          <span className="font-bold text-slate-800 dark:text-zinc-100 shrink-0">
            {item.buyerMasked}
          </span>
          <span className="text-slate-500 dark:text-zinc-400 shrink-0">membeli</span>
          <span className="font-semibold text-slate-800 dark:text-zinc-100 group-hover:text-[#00AA5B] transition-colors truncate">
            {item.productTitle}
          </span>
          <span className="text-slate-300 dark:text-zinc-600 shrink-0">·</span>
          <span className="text-[10.5px] text-slate-400 dark:text-zinc-500 shrink-0 tabular-nums">
            {item.timeAgo}
          </span>
        </span>
      </Link>
    </div>
  );
}
