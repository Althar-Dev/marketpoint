"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Gamepad2, Smartphone, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrency } from "@/lib/locale-currency";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  DEFAULT_BANNER_SLIDES,
  resolveBannerFontStack,
  type CustomBannerSlideConfig,
} from "@/lib/banner-config";

interface BannerProduct {
  id: string | number;
  title: string;
  slug?: string;
  shopSlug?: string;
  price?: number | string;
  discountPrice?: number | string;
  images?: { imageUrl: string }[];
  shopIsOfficial?: boolean;
  shopIsVerified?: boolean;
  flashSalePrice?: number;
  flashSaleVariant?: string | null;
  isSponsored?: boolean;
  sponsoredCampaignId?: string | null;
  sponsoredVariantName?: string | null;
}

interface DesktopHeroBannerProps {
  products?: BannerProduct[];
  flashSaleProducts?: BannerProduct[];
  enabledSlides?: Record<string, boolean>;
  customSlides?: CustomBannerSlideConfig[];
  isLoading?: boolean;
}

interface MiniCardItem {
  id: string;
  title: string;
  subtitle?: string;
  variantBadge?: string;
  isSponsored?: boolean;
  sponsoredCampaignId?: string | null;
  priceLabel: string;
  href: string;
  imageUrl?: string;
  isIconImage?: boolean;
  icon?: "game" | "pulsa" | "ewallet";
}

export function DesktopHeroBanner({
  products = [],
  flashSaleProducts = [],
  enabledSlides,
  customSlides,
  isLoading = false,
}: DesktopHeroBannerProps) {
  // Infinite loop track: [cloneLast, ...slides, cloneFirst], real slides live at indices 1..slides.length
  const [trackIndex, setTrackIndex] = useState(1);
  const [enableTransition, setEnableTransition] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const { formatPrice } = useCurrency();
  const isMobile = useIsMobile();

  const cheapestPrice = useMemo(() => {
    const prices = products
      .map((p) => Number(p.flashSalePrice || p.price || 0))
      .filter((n) => n > 0);
    return prices.length > 0 ? Math.min(...prices) : 1000;
  }, [products]);

  const mapToMiniCard = (p: BannerProduct): MiniCardItem => {
    const rawPrice = Number(p.flashSalePrice || p.price || 0);
    const targetVariant = p.flashSaleVariant || (p.isSponsored ? p.sponsoredVariantName : null) || null;
    const baseHref = `/${p.shopSlug || "marketpoint"}/${p.slug || p.id}`;
    const href = targetVariant
      ? `${baseHref}?variant=${encodeURIComponent(targetVariant)}`
      : baseHref;
    return {
      id: `${String(p.id)}${targetVariant ? `-${targetVariant}` : ""}`,
      title: p.title,
      variantBadge: targetVariant || undefined,
      isSponsored: Boolean(p.isSponsored),
      sponsoredCampaignId: p.sponsoredCampaignId || null,
      priceLabel: formatPrice(rawPrice),
      href,
      imageUrl: p.images?.[0]?.imageUrl || "/assets/img/icon.png",
    };
  };

  const trackBannerSponsoredClick = (card: MiniCardItem) => {
    if (!card.isSponsored || !card.sponsoredCampaignId) return;
    fetch("/api/sponsored/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "click", campaignId: card.sponsoredCampaignId }),
      keepalive: true,
    }).catch(() => { });
  };

  const slides = useMemo(() => {
    const sortedBySponsored = [...products].sort(
      (a, b) => Number(Boolean(b.isSponsored)) - Number(Boolean(a.isSponsored))
    );
    const popularCards: MiniCardItem[] = sortedBySponsored.slice(0, 3).map(mapToMiniCard);

    const flashCards: MiniCardItem[] = flashSaleProducts.slice(0, 3).map(mapToMiniCard);

    // Strictly Sponsored products for the dedicated Sponsored banner slide
    const sponsoredList = products.filter((p) => Boolean(p.isSponsored));
    const sponsoredCards: MiniCardItem[] = sponsoredList.slice(0, 3).map(mapToMiniCard);

    // Strictly Official Store only (distinct from Verified-only shops)
    const officialList = sortedBySponsored.filter((p) => Boolean(p.shopIsOfficial));
    const officialCards: MiniCardItem[] = officialList.slice(0, 3).map(mapToMiniCard);

    const topupCards: MiniCardItem[] = [
      {
        id: "topup-game",
        title: "Top Up Game",
        subtitle: "Populer",
        priceLabel: formatPrice(1500),
        href: "/topup?cat=game",
        imageUrl: "/assets/icons/game.png",
        isIconImage: true,
      },
      {
        id: "topup-pulsa",
        title: "Pulsa & Data",
        subtitle: "Semua Operator",
        priceLabel: formatPrice(5000),
        href: "/topup?cat=pulsa",
        imageUrl: "/assets/icons/pulsadata.png",
        isIconImage: true,
      },
      {
        id: "topup-ewallet",
        title: "Saldo E-Wallet",
        subtitle: "Instan",
        priceLabel: formatPrice(10000),
        href: "/topup?cat=ewallet",
        imageUrl: "/assets/icons/ewallet.png",
        isIconImage: true,
      },
    ];

    // Merge Admin customSlides overrides with DEFAULT_BANNER_SLIDES & append newly created custom slides
    const mergedConfigs: CustomBannerSlideConfig[] = (() => {
      if (!Array.isArray(customSlides) || customSlides.length === 0) {
        return DEFAULT_BANNER_SLIDES;
      }
      const overrideMap = new Map(customSlides.map((c) => [c.id, c]));
      const defaultsMerged = DEFAULT_BANNER_SLIDES.map((def) => {
        const ov = overrideMap.get(def.id);
        return ov ? { ...def, ...ov } : def;
      });
      const defaultIds = new Set(DEFAULT_BANNER_SLIDES.map((d) => d.id));
      const extras = customSlides.filter((c) => !defaultIds.has(c.id));
      return [...defaultsMerged, ...extras].sort(
        (a, b) => Number(a.sortOrder ?? 99) - Number(b.sortOrder ?? 99)
      );
    })();

    const resolveCards = (source?: string): MiniCardItem[] => {
      if (source === "none") return [];
      if (source === "flash_sale") return flashCards;
      if (source === "sponsored") return sponsoredCards;
      if (source === "official") return officialCards;
      if (source === "topup") return topupCards;
      return popularCards;
    };

    const allSlides = mergedConfigs.map((cfg) => {
      const resolvedTitle = String(cfg.title || "").replace(
        "{cheapestPrice}",
        formatPrice(cheapestPrice)
      );
      const from = cfg.bgFrom || "#046C3C";
      const via = cfg.bgVia || from;
      const to = cfg.bgTo || via;
      const cards = resolveCards(cfg.cardSource);
      return {
        id: cfg.id,
        enabled: cfg.enabled !== false,
        title: resolvedTitle,
        subtitle: cfg.subtitle || "",
        ctaLabel: cfg.ctaLabel || "Lihat Promo",
        ctaHref: cfg.ctaHref || "/deals",
        mascot: cfg.mascotUrl || "/assets/mascot/laptop-thumbs-up.png",
        showMascot: cfg.showMascot !== false && Boolean(cfg.mascotUrl || "/assets/mascot/laptop-thumbs-up.png"),
        bgGradient: `linear-gradient(90deg, ${from} 0%, ${via} 50%, ${to} 100%)`,
        bgImageUrl: cfg.bgImageUrl || "",
        titleColor: cfg.titleColor || "#FFFFFF",
        subtitleColor: cfg.subtitleColor || "rgba(255,255,255,0.88)",
        ctaBgColor: cfg.ctaBgColor || "#FFFFFF",
        ctaTextColor: cfg.ctaTextColor || "#047857",
        ctaRadius: cfg.ctaRadius || "rounded-xl",
        fontFamilyCss: resolveBannerFontStack(cfg.fontFamily),
        cardSource: cfg.cardSource || "popular",
        requiresFlashSale: Boolean(cfg.requiresFlashSale || cfg.id === "slide-flash"),
        requiresSponsored: Boolean(cfg.requiresSponsored || cfg.id === "slide-sponsored"),
        cards,
      };
    });

    return allSlides.filter((s) => {
      if (!s.enabled) return false;
      // Admin can disable any slide via settings/public.banners.desktop
      if (enabledSlides && enabledSlides[s.id] === false) return false;
      // Flash Sale slide ONLY appears on desktop and when there is at least 1 active Flash Sale product
      if (s.requiresFlashSale && (isMobile || flashSaleProducts.length === 0)) return false;
      // Sponsored slide ONLY appears when there is at least 1 active Sponsored product
      if (s.requiresSponsored && sponsoredCards.length === 0) return false;
      return true;
    });
  }, [products, flashSaleProducts, cheapestPrice, formatPrice, enabledSlides, customSlides, isMobile]);

  // Reset trackIndex cleanly whenever the active slide count changes
  useEffect(() => {
    setEnableTransition(false);
    setTrackIndex(slides.length > 1 ? 1 : 0);
  }, [slides.length]);

  const extendedSlides = useMemo(() => {
    if (slides.length === 0) return [];
    if (slides.length === 1) {
      return [{ ...slides[0], _key: slides[0].id }];
    }
    return [
      { ...slides[slides.length - 1], _key: `${slides[slides.length - 1].id}-clone-start` },
      ...slides.map((s) => ({ ...s, _key: s.id })),
      { ...slides[0], _key: `${slides[0].id}-clone-end` },
    ];
  }, [slides]);

  if (slides.length === 0) return null;

  const activeDotIndex =
    slides.length > 0
      ? (((trackIndex - 1) % slides.length) + slides.length) % slides.length
      : 0;

  useEffect(() => {
    if (isPaused || slides.length <= 1) return;
    const timer = setInterval(() => {
      setEnableTransition(true);
      setTrackIndex((prev) => (prev >= slides.length + 1 ? 2 : prev + 1));
    }, 6000);
    return () => clearInterval(timer);
  }, [isPaused, slides.length]);

  const handleTransitionEnd = () => {
    if (trackIndex === slides.length + 1) {
      setEnableTransition(false);
      setTrackIndex(1);
    } else if (trackIndex === 0) {
      setEnableTransition(false);
      setTrackIndex(slides.length);
    }
  };

  const handlePrev = () => {
    setEnableTransition(true);
    setTrackIndex((prev) => (prev <= 0 ? slides.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setEnableTransition(true);
    setTrackIndex((prev) => (prev >= slides.length + 1 ? 2 : prev + 1));
  };

  const handleDotClick = (idx: number) => {
    setEnableTransition(true);
    setTrackIndex(idx + 1);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    setIsPaused(false);
    if (startX === null || slides.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? startX;
    const delta = startX - endX;
    if (Math.abs(delta) > 40) {
      if (delta > 0) handleNext();
      else handlePrev();
    }
  };

  return (
    <div
      className="block relative w-full group/banner"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* True Infinite Horizontal Sliding Carousel Viewport (Mobile + Desktop) */}
      <div className="relative w-full h-[142px] md:h-[224px] xl:h-[236px] rounded-none md:rounded-2xl overflow-hidden shadow-none md:shadow-sm">
        <div
          onTransitionEnd={handleTransitionEnd}
          className={cn(
            "flex h-full will-change-transform",
            enableTransition && "transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          )}
          style={{ transform: `translateX(-${trackIndex * 100}%)` }}
        >
          {extendedSlides.map((slide, slideIdx) => (
            <div
              key={slide._key}
              className="relative w-full h-full shrink-0 overflow-hidden"
              style={{
                backgroundImage: slide.bgImageUrl
                  ? `linear-gradient(90deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.22) 100%), url(${slide.bgImageUrl})`
                  : slide.bgGradient,
                backgroundSize: "cover",
                backgroundPosition: "center",
                fontFamily: slide.fontFamilyCss,
              }}
            >
              {/* Subtle Ambient Glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-12 w-80 h-80 rounded-full bg-white/15 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 left-1/3 w-72 h-72 rounded-full bg-white/10 blur-3xl"
              />

              {/* Content Row */}
              <div className="relative z-10 h-full px-3 sm:px-5 md:px-6 lg:px-7 py-2 md:py-0 flex items-center justify-between gap-2.5 md:gap-4">
                {/* Left: Mascot + Headline + CTA (+ Mobile Compact Product Card) */}
                <div className="flex items-center gap-2 md:gap-4 min-w-0 flex-1">
                  {/* Mascot (scaled up inside tight box to cancel transparent PNG padding) */}
                  {slide.showMascot && slide.mascot && (
                    <div className="relative w-[78px] h-[98px] sm:w-[92px] sm:h-[112px] md:w-[144px] md:h-[178px] lg:w-[162px] lg:h-[194px] xl:w-[172px] xl:h-[204px] -ml-1 -mt-4 md:mt-0 md:ml-0 shrink-0 select-none overflow-visible flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={slide.mascot}
                        alt="MarketPoint Mascot"
                        className="w-full h-full object-contain scale-[1.32] md:scale-[1.18] transition-transform duration-300 group-hover/banner:scale-[1.24] drop-shadow-[0_10px_18px_rgba(0,0,0,0.28)]"
                      />
                    </div>
                  )}

                  {/* Copy + CTA */}
                  <div className="min-w-0 flex-1 space-y-1.5 md:space-y-2.5 md:-mt-7 lg:-mt-9">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5 md:space-y-1">
                        <h2
                          className="text-[12.5px] sm:text-[15px] md:text-lg lg:text-[22px] font-extrabold tracking-tight leading-tight line-clamp-1"
                          style={{ color: slide.titleColor }}
                        >
                          {slide.title}
                        </h2>
                        <p
                          className="text-[10px] sm:text-xs lg:text-[13px] font-medium leading-tight line-clamp-1"
                          style={{ color: slide.subtitleColor }}
                        >
                          {slide.subtitle}
                        </p>
                      </div>
                      {slide.ctaLabel && (
                        <Link
                          href={slide.ctaHref}
                          className="lg:hidden inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full bg-white/20 hover:bg-white/30 text-[10px] font-bold text-white shrink-0 whitespace-nowrap transition-colors"
                        >
                          <span>Lihat</span>
                          <ChevronRight className="w-3 h-3" />
                        </Link>
                      )}
                    </div>

                    {/* Desktop CTA */}
                    {slide.ctaLabel && (
                      <div className="hidden lg:block pt-0.5">
                        <Link
                          href={slide.ctaHref}
                          className={cn(
                            "inline-flex items-center justify-center h-9 px-4 hover:opacity-95 text-xs lg:text-[13px] font-bold shadow-sm transition-all active:scale-95 shrink-0",
                            slide.ctaRadius
                          )}
                          style={{
                            backgroundColor: slide.ctaBgColor,
                            color: slide.ctaTextColor,
                          }}
                        >
                          {slide.ctaLabel}
                        </Link>
                      </div>
                    )}

                    {/* Mobile / Tablet: Multi-Product Compact Strip (or Skeleton while loading) */}
                    {slide.cards.length > 0 ? (
                      <div className="flex lg:hidden items-center gap-2 overflow-x-auto no-scrollbar pt-1">
                        {slide.cards.slice(0, 3).map((card) => (
                          <Link
                            key={`mobile-${slide.id}-${card.id}`}
                            href={card.href}
                            onClick={() => trackBannerSponsoredClick(card)}
                            className={cn(
                              "h-[64px] rounded-xl bg-white dark:bg-[#141414] border-0 dark:border dark:border-white/10 shadow-sm flex items-stretch overflow-hidden shrink-0 active:scale-[0.98] transition-transform",
                              slide.cards.length === 1 ? "flex-1 min-w-0" : "w-[158px] sm:w-[178px]"
                            )}
                          >
                            <div
                              className={cn(
                                "relative w-[64px] h-full overflow-hidden shrink-0 flex items-center justify-center",
                                card.isIconImage
                                  ? "bg-slate-50 dark:bg-neutral-800/80 p-2.5"
                                  : "bg-slate-100 dark:bg-neutral-800"
                              )}
                            >
                              {card.imageUrl ? (
                                card.isIconImage ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={card.imageUrl}
                                    alt={card.title}
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <Image
                                    src={card.imageUrl}
                                    alt={card.title}
                                    fill
                                    className="object-cover"
                                  />
                                )
                              ) : (
                                <Gamepad2 className="w-4 h-4 text-[#00AA5B]" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1 flex flex-col justify-center px-2 py-1">
                              <p
                                className={cn(
                                  "text-[10.5px] font-bold text-slate-900 dark:text-white leading-tight",
                                  card.subtitle ? "line-clamp-1" : "line-clamp-2"
                                )}
                              >
                                {card.title}
                              </p>
                              {card.subtitle && (
                                <p className="text-[10px] font-medium text-slate-400 dark:text-neutral-400 leading-tight mt-0.5 truncate">
                                  {card.subtitle}
                                </p>
                              )}
                              <p className="text-[11px] font-extrabold text-[#00AA5B] leading-tight mt-0.5 truncate notranslate tabular-nums">
                                {card.priceLabel}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    ) : isLoading && slide.id !== "slide-topup" ? (
                      <div className="flex lg:hidden items-center gap-2 overflow-hidden pt-1">
                        {[1, 2].map((i) => (
                          <div
                            key={`mob-skel-${i}`}
                            className="h-[64px] w-[158px] sm:w-[178px] rounded-xl bg-white/95 dark:bg-[#141414] shadow-sm flex items-stretch overflow-hidden shrink-0"
                          >
                            <Skeleton className="w-[64px] h-full rounded-none shrink-0" />
                            <div className="flex-1 p-2 flex flex-col justify-center gap-1.5">
                              <Skeleton className="h-2.5 w-4/5 rounded" />
                              <Skeleton className="h-3 w-3/5 rounded" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Right: 3 Clickable Live Product Cards (Horizontal for Top Up, Vertical for Products, or Skeleton while loading) */}
                {slide.cards.length > 0 ? (
                  slide.cardSource === "topup" ? (
                    <div className="hidden lg:grid grid-cols-3 gap-2.5 shrink-0 w-[560px] xl:w-[600px]">
                      {slide.cards.map((card) => (
                        <Link
                          key={`${slide.id}-${card.id}`}
                          href={card.href}
                          className="group/card flex items-center gap-2.5 p-2.5 h-[88px] rounded-2xl bg-white dark:bg-[#141414] border border-white/60 dark:border-white/10 shadow-[0_6px_20px_rgba(0,0,0,0.16)] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(0,0,0,0.22)] transition-all duration-200 overflow-hidden"
                        >
                          <div className="relative w-14 h-14 rounded-xl overflow-hidden shrink-0 flex items-center justify-center bg-slate-50 dark:bg-neutral-800/80 p-2">
                            {card.imageUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={card.imageUrl}
                                alt={card.title}
                                className="w-full h-full object-contain transition-transform duration-300 group-hover/card:scale-110"
                              />
                            ) : card.icon === "game" ? (
                              <Gamepad2 className="w-6 h-6 text-[#00AA5B]" />
                            ) : card.icon === "pulsa" ? (
                              <Smartphone className="w-6 h-6 text-blue-500" />
                            ) : (
                              <Wallet className="w-6 h-6 text-amber-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-[11.5px] font-semibold text-slate-700 dark:text-neutral-200 group-hover/card:text-[#00AA5B] transition-colors leading-snug line-clamp-1">
                              {card.title}
                            </p>
                            {card.subtitle && (
                              <p className="text-[10.5px] font-medium text-slate-400 dark:text-neutral-400 leading-tight truncate">
                                {card.subtitle}
                              </p>
                            )}
                            <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-none pt-0.5 truncate notranslate">
                              mulai{" "}
                              <span className="font-extrabold text-slate-900 dark:text-white text-xs tabular-nums">
                                {card.priceLabel}
                              </span>
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="hidden lg:grid grid-cols-3 gap-2.5 shrink-0 w-[408px] xl:w-[444px]">
                      {slide.cards.map((card) => (
                        <Link
                          key={`${slide.id}-${card.id}`}
                          href={card.href}
                          onClick={() => trackBannerSponsoredClick(card)}
                          className="group/card flex flex-col rounded-2xl bg-white dark:bg-[#141414] border-0 dark:border dark:border-white/10 shadow-[0_6px_20px_rgba(0,0,0,0.16)] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(0,0,0,0.22)] transition-all duration-200 overflow-hidden"
                        >
                          <div className="relative w-full aspect-square overflow-hidden shrink-0 flex items-center justify-center bg-slate-100 dark:bg-neutral-800">
                            {card.imageUrl ? (
                              <Image
                                src={card.imageUrl}
                                alt={card.title}
                                fill
                                className="object-cover transition-transform duration-300 group-hover/card:scale-105"
                              />
                            ) : (
                              <Gamepad2 className="w-7 h-7 text-[#00AA5B]" />
                            )}
                            {card.isSponsored && (
                              <span className="absolute top-0 right-0 z-10 pointer-events-none rounded-bl-lg bg-amber-400 text-slate-950 px-2 py-1 text-[9.5px] font-extrabold tracking-tight leading-none shadow-sm">
                                Bersponsor
                              </span>
                            )}
                            {card.variantBadge && (
                              <div className="absolute inset-x-1.5 bottom-1.5 z-10 pointer-events-none flex">
                                <span className="inline-block max-w-full truncate rounded-md bg-black/70 backdrop-blur-[3px] px-1.5 py-[2.5px] text-[9px] font-semibold text-white leading-none shadow-xs border border-white/15">
                                  {card.variantBadge}
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 flex flex-col justify-center px-2.5 py-1.5 space-y-0.5">
                            <p className="text-[11px] font-semibold text-slate-800 dark:text-neutral-100 group-hover/card:text-[#00AA5B] transition-colors leading-tight truncate">
                              {card.title}
                            </p>
                            {card.subtitle && (
                              <p className="text-[9.5px] font-medium text-slate-400 dark:text-neutral-400 leading-tight truncate">
                                {card.subtitle}
                              </p>
                            )}
                            <p className="text-[10.5px] text-slate-500 dark:text-neutral-400 leading-tight truncate notranslate">
                              {!card.variantBadge && "mulai "}
                              <span
                                className={cn(
                                  "font-extrabold text-[11.5px] tabular-nums",
                                  card.variantBadge
                                    ? "text-[#FF385C] dark:text-[#FF6B86]"
                                    : "text-slate-900 dark:text-white"
                                )}
                              >
                                {card.priceLabel}
                              </span>
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )
                ) : isLoading && slide.id !== "slide-topup" ? (
                  <div className="hidden lg:grid grid-cols-3 gap-2.5 shrink-0 w-[408px] xl:w-[444px]">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={`desk-skel-${i}`}
                        className="flex flex-col rounded-2xl bg-white/95 dark:bg-[#141414] shadow-[0_6px_20px_rgba(0,0,0,0.16)] overflow-hidden"
                      >
                        <Skeleton className="w-full aspect-square rounded-none" />
                        <div className="px-2.5 py-2 space-y-1.5">
                          <Skeleton className="h-3 w-4/5 rounded" />
                          <Skeleton className="h-3 w-3/5 rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {/* Fixed Slide Indicator Dots (below mascot on mobile, bottom-center on desktop) */}
        {slides.length > 1 && (
          <div className="absolute bottom-2 md:bottom-2.5 left-[48px] md:left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/20 backdrop-blur-[2px]">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleDotClick(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300 cursor-pointer",
                  activeDotIndex === idx
                    ? "w-5 bg-white dark:bg-white"
                    : "w-1.5 bg-white/50 dark:bg-white/50 hover:bg-white/80 dark:hover:bg-white/80"
                )}
              />
            ))}
          </div>
        )}
      </div>

      {/* Subtle Prev / Next Buttons on Hover (Desktop Only) */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Banner sebelumnya"
            className="hidden md:flex absolute -left-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white dark:bg-[#1C1C1C] border border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-200 shadow-md items-center justify-center opacity-0 group-hover/banner:opacity-100 hover:scale-105 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Banner berikutnya"
            className="hidden md:flex absolute -right-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white dark:bg-[#1C1C1C] border border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-200 shadow-md items-center justify-center opacity-0 group-hover/banner:opacity-100 hover:scale-105 transition-all cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
}
