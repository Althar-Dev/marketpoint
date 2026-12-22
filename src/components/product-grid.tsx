"use client";

import { ProductCard } from "@/components/product-card";
import { cn } from "@/lib/utils";

interface ProductGridProps {
  products: any[];
  nowTime: number;
  showUpcomingBadge?: boolean;
  className?: string;
}

/**
 * Responsive product feed:
 * - Mobile (< sm): True 2-column Masonry (left-to-right order, cards hug their own height)
 * - Tablet/Desktop (sm+): Clean responsive grid (3/4/6 columns)
 */
export function ProductGrid({
  products,
  nowTime,
  showUpcomingBadge,
  className,
}: ProductGridProps) {
  const leftCol = products.filter((_, idx) => idx % 2 === 0);
  const rightCol = products.filter((_, idx) => idx % 2 === 1);

  return (
    <>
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
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            nowTime={nowTime}
            showUpcomingBadge={showUpcomingBadge}
          />
        ))}
      </div>
    </>
  );
}
