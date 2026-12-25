"use client";

import { useState, useEffect, useRef } from "react";
import { ProductCard } from "@/components/product-card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface ProductGridProps {
  products: any[];
  nowTime: number;
  showUpcomingBadge?: boolean;
  className?: string;
  /** Initial number of cards rendered in viewport (default: 18) */
  initialCount?: number;
  /** Number of cards added per scroll batch (default: 18) */
  batchSize?: number;
  /** Optional server-side pagination support */
  hasMoreServer?: boolean;
  loadingMoreServer?: boolean;
  onLoadMoreServer?: () => void;
}

/**
 * Responsive product feed with viewport-aware Infinite Scroll:
 * - Renders only `initialCount` cards initially so first paint & mobile scroll stay buttery smooth.
 * - Automatically reveals the next `batchSize` cards via IntersectionObserver as the user scrolls.
 * - Mobile (< sm): True 2-column Masonry (left-to-right order, cards hug their own height)
 * - Tablet/Desktop (sm+): Clean responsive grid (3/4/6 columns)
 */
export function ProductGrid({
  products,
  nowTime,
  showUpcomingBadge,
  className,
  initialCount = 18,
  batchSize = 18,
  hasMoreServer = false,
  loadingMoreServer = false,
  onLoadMoreServer,
}: ProductGridProps) {
  const [visibleCount, setVisibleCount] = useState<number>(initialCount);
  const [isRevealingBatch, setIsRevealingBatch] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Reset visible count when the product list identity changes significantly (e.g. tab/filter switch)
  const firstId = products[0]?.id ?? "";
  useEffect(() => {
    setVisibleCount(initialCount);
  }, [firstId, products.length === 0, initialCount]);

  const hasMoreLocal = visibleCount < products.length;
  const hasMore = hasMoreLocal || hasMoreServer;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) return;

        if (hasMoreLocal) {
          setIsRevealingBatch(true);
          requestAnimationFrame(() => {
            setVisibleCount((prev) => Math.min(products.length, prev + batchSize));
            setIsRevealingBatch(false);
          });
        } else if (hasMoreServer && !loadingMoreServer && onLoadMoreServer) {
          onLoadMoreServer();
        }
      },
      { rootMargin: "320px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, hasMoreLocal, hasMoreServer, loadingMoreServer, onLoadMoreServer, products.length, batchSize]);

  const visibleProducts = products.slice(0, visibleCount);
  const leftCol = visibleProducts.filter((_, idx) => idx % 2 === 0);
  const rightCol = visibleProducts.filter((_, idx) => idx % 2 === 1);

  return (
    <div className="space-y-4">
      {/* Mobile: 2-Column Masonry (Tokopedia-style) */}
      <div className={cn("grid grid-cols-2 gap-2.5 items-start sm:hidden", className)}>
        <div className="flex flex-col gap-3 min-w-0">
          {leftCol.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              nowTime={nowTime}
              showUpcomingBadge={showUpcomingBadge}
            />
          ))}
        </div>
        <div className="flex flex-col gap-3 min-w-0">
          {rightCol.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              nowTime={nowTime}
              showUpcomingBadge={showUpcomingBadge}
            />
          ))}
        </div>
      </div>

      {/* Tablet & Desktop: Clean Responsive Grid (equal row height so bottom-right 3-dots align) */}
      <div
        className={cn(
          "hidden sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 md:gap-4",
          className
        )}
      >
        {visibleProducts.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            nowTime={nowTime}
            showUpcomingBadge={showUpcomingBadge}
          />
        ))}
      </div>

      {/* Infinite Scroll Sentinel + Batch Skeleton */}
      {hasMore && (
        <div ref={sentinelRef} className="pt-1 space-y-3">
          {(isRevealingBatch || loadingMoreServer) && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "rounded-xl border border-slate-200/70 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden",
                    idx >= 2 && "hidden sm:block"
                  )}
                >
                  <Skeleton className="aspect-square w-full rounded-none" />
                  <div className="p-2.5 space-y-2">
                    <Skeleton className="h-3 w-4/5 rounded" />
                    <Skeleton className="h-3.5 w-1/2 rounded" />
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                if (hasMoreLocal) {
                  setVisibleCount((prev) => Math.min(products.length, prev + batchSize));
                } else if (hasMoreServer && !loadingMoreServer && onLoadMoreServer) {
                  onLoadMoreServer();
                }
              }}
              className="px-4 py-2 rounded-full border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] hover:border-[#00AA5B]/50 hover:text-[#00AA5B] text-xs font-semibold text-slate-600 dark:text-neutral-300 transition-colors"
            >
              Muat Lebih Banyak
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
