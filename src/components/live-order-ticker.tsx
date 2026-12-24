"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface LiveOrderItem {
  id: string;
  buyerMasked: string;
  productTitle: string;
  createdAt: string;
  href?: string;
}

function formatRelativeTime(iso: string): string {
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "Baru saja";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Baru saja";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} hari lalu`;
  const diffMonth = Math.floor(diffDay / 30);
  return `${diffMonth} bulan lalu`;
}

export function LiveOrderTicker({ className }: { className?: string }) {
  const [orders, setOrders] = useState<LiveOrderItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  // Fetch real transactions from PostgreSQL & poll every 30 seconds while tab is visible
  useEffect(() => {
    let cancelled = false;

    const loadOrders = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/transactions/live", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data?.orders)) {
          setOrders(data.orders);
          setActiveIndex((prev) =>
            data.orders.length > 0 ? prev % data.orders.length : 0
          );
        }
      } catch {
        // ignore network errors silently
      }
    };

    loadOrders();
    const poll = setInterval(loadOrders, 30000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") loadOrders();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Rotate through live orders
  useEffect(() => {
    if (isPaused || orders.length <= 1) return;

    let swapTimeout: ReturnType<typeof setTimeout> | null = null;
    const interval = setInterval(() => {
      setIsVisible(false);
      swapTimeout = setTimeout(() => {
        setActiveIndex((prev) => (prev + 1) % orders.length);
        setIsVisible(true);
      }, 220);
    }, 4500);

    return () => {
      clearInterval(interval);
      if (swapTimeout) clearTimeout(swapTimeout);
    };
  }, [isPaused, orders.length]);

  if (orders.length === 0) {
    return (
      <div
        className={cn("hidden lg:flex items-center justify-center min-w-0 flex-1 px-4", className)}
        aria-hidden="true"
      />
    );
  }

  const item = orders[activeIndex % orders.length];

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
            {formatRelativeTime(item.createdAt)}
          </span>
        </span>
      </Link>
    </div>
  );
}
