"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronRight, Clock } from "lucide-react";
import { CouponPriceIcon } from "@/components/promo-price-badge";
import { Skeleton } from "@/components/ui/skeleton";

interface FlashSaleEntry {
  product: any;
  flashSale: {
    variantName?: string | null;
    discountPrice: number;
    originalPrice: number;
    discountPercentage: number;
    endTimeMs: number;
  };
}

function FlashSalePillTimer({ endTimeMs }: { endTimeMs: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const totalSeconds = Math.max(0, Math.floor((endTimeMs - now) / 1000));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  return (
    <div className="inline-flex items-center gap-1 bg-[#E11D48] text-white rounded-full px-2.5 py-1 font-mono text-[11px] font-bold tracking-tight shrink-0 shadow-xs">
      <Clock className="w-3 h-3 shrink-0" />
      <span>
        {hours} : {minutes} : {seconds}
      </span>
    </div>
  );
}

export function MobileFlashSaleSkeleton() {
  return (
    <section className="md:hidden px-3.5 pt-2 pb-1 bg-white dark:bg-[#0A0A0A]">
      <div className="rounded-2xl overflow-hidden bg-slate-100/90 dark:bg-[#171717] border border-slate-200/70 dark:border-neutral-800 p-3 space-y-2.5">
        {/* Header Row */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-24 rounded-md" />
            <Skeleton className="h-3.5 w-14 rounded-md" />
          </div>
          <Skeleton className="w-7 h-7 rounded-full shrink-0" />
        </div>

        {/* Inner Ticket Sub-Banner */}
        <div className="rounded-xl bg-white dark:bg-[#1F1F1F] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="space-y-1.5 flex-1">
            <Skeleton className="h-3 w-24 rounded" />
            <Skeleton className="h-2.5 w-28 rounded" />
          </div>
          <Skeleton className="h-6 w-24 rounded-full shrink-0" />
        </div>

        {/* 3-Column Product Cards */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-xl bg-white dark:bg-[#1F1F1F] overflow-hidden flex flex-col"
            >
              <Skeleton className="aspect-square w-full rounded-none" />
              <div className="p-1.5 space-y-1">
                <Skeleton className="h-3 w-4/5 rounded" />
                <Skeleton className="h-2.5 w-3/5 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function MobileFlashSaleSection({
  items,
  soonestEndMs,
  isLoading = false,
}: {
  items: FlashSaleEntry[];
  soonestEndMs: number | null;
  isLoading?: boolean;
}) {
  const displayItems = useMemo(() => items.slice(0, 6), [items]);

  const { maxDiscount, maxSaving } = useMemo(() => {
    let maxD = 0;
    let maxS = 0;
    for (const { flashSale } of items) {
      const pct = Number(flashSale?.discountPercentage || 0);
      const saving = Math.max(
        0,
        Number(flashSale?.originalPrice || 0) - Number(flashSale?.discountPrice || 0)
      );
      if (pct > maxD) maxD = pct;
      if (saving > maxS) maxS = saving;
    }
    return { maxDiscount: maxD, maxSaving: maxS };
  }, [items]);

  if (displayItems.length === 0) {
    return isLoading ? <MobileFlashSaleSkeleton /> : null;
  }

  const formattedSaving =
    maxSaving >= 1000 && maxSaving % 1000 === 0
      ? `${maxSaving / 1000}rb`
      : `Rp${maxSaving.toLocaleString("id-ID")}`;

  return (
    <section className="md:hidden px-3.5 pt-2 pb-1 bg-white">
      <div className="rounded-2xl overflow-hidden bg-gradient-to-b from-[#F43F5E] via-[#FB617F] to-[#FDA4AF] p-3 space-y-2.5 shadow-xs">
        {/* Header Row */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="inline-flex items-center gap-1.5 text-white leading-none">
            <span className="inline-flex items-center font-black italic text-[16px] tracking-wide uppercase drop-shadow-xs">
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
            <span className="text-[12.5px] font-semibold text-white/95 tracking-tight">
              Hari Ini
            </span>
          </h2>
          <Link
            href="/deals"
            aria-label="Lihat semua Flash Sale"
            className="w-7 h-7 rounded-full bg-white text-slate-800 flex items-center justify-center shadow-xs active:scale-95 transition-transform shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Inner Ticket Sub-Banner */}
        <Link
          href="/deals"
          className="relative flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-white via-[#FFF7F8] to-[#FFF1E6] px-3.5 py-2.5 overflow-hidden shadow-2xs"
        >
          {/* Left & Right Ticket Cutout Notches */}
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full bg-[#F74D6C] absolute -left-1.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full bg-[#F74D6C] absolute -right-1.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />

          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#E11D48] leading-tight truncate">
              Diskon s/d {maxDiscount}%
            </p>
            <p className="text-[11px] font-medium text-slate-600 mt-0.5 truncate">
              {maxSaving > 0
                ? `Hemat hingga ${formattedSaving}`
                : "Kuota promo terbatas"}
            </p>
          </div>

          {soonestEndMs && <FlashSalePillTimer endTimeMs={soonestEndMs} />}
        </Link>

        {/* 3-Column Product Grid (up to 6 items) */}
        <div className="grid grid-cols-3 gap-2">
          {displayItems.map(({ product, flashSale }) => {
            const thumb =
              product.images && product.images.length > 0
                ? product.images[0].imageUrl
                : "https://cdn.marketpoint.id/marketpointid.png";
            const baseHref = `/${product.shopSlug || "marketpoint"}/${product.slug || product.id}`;
            const href = flashSale.variantName
              ? `${baseHref}?variant=${encodeURIComponent(flashSale.variantName)}`
              : baseHref;

            return (
              <Link
                key={`${product.id}-${flashSale.variantName || "all"}`}
                href={href}
                className="relative rounded-xl bg-white flex flex-col shadow-2xs active:scale-[0.98] transition-transform"
              >
                {/* 3D Folded Corner Discount Ribbon */}
                <div className="absolute top-1.5 -left-[5px] z-20 pointer-events-none flex flex-col items-start">
                  <div
                    style={{ borderRadius: "10px 12px 12px 0px" }}
                    className="bg-[#FF405C] text-white text-[10px] font-black pl-2 pr-2.5 py-[5.5px] leading-none tracking-tight"
                  >
                    {flashSale.discountPercentage}%
                  </div>
                  {/* Folded dark-burgundy corner flap aligned flush with card left edge */}
                  <span
                    aria-hidden="true"
                    style={{ borderBottomLeftRadius: "9999px" }}
                    className="block w-[5px] h-[5px] bg-[#9B1133]"
                  />
                </div>

                <div className="relative aspect-square w-full bg-slate-100 overflow-hidden rounded-t-xl">
                  <Image
                    src={thumb}
                    alt={product.title || "Produk Flash Sale"}
                    fill
                    className="object-cover"
                    sizes="(max-width: 768px) 33vw, 120px"
                  />
                  {flashSale.variantName && (
                    <div className="absolute inset-x-1.5 bottom-1.5 z-10 pointer-events-none flex">
                      <span className="inline-block max-w-full truncate rounded-md bg-black/70 backdrop-blur-[3px] px-1.5 py-[3px] text-[9px] font-semibold text-white leading-none shadow-xs border border-white/15">
                        {flashSale.variantName}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-1.5 space-y-0.5 rounded-b-xl bg-white">
                  <div className="flex items-center gap-1 text-[#FF385C] min-w-0">
                    <CouponPriceIcon className="w-3 h-3" />
                    <span className="text-[11px] font-extrabold leading-tight truncate">
                      Rp{Number(flashSale.discountPrice || 0).toLocaleString("id-ID")}
                    </span>
                  </div>
                  {flashSale.originalPrice > flashSale.discountPrice && (
                    <p className="text-[9.5px] text-slate-400 line-through leading-tight truncate">
                      Rp{Number(flashSale.originalPrice).toLocaleString("id-ID")}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
