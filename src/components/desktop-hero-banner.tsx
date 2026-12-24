"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Gamepad2, Smartphone, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCurrency } from "@/lib/locale-currency";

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
}

interface DesktopHeroBannerProps {
  products?: BannerProduct[];
  flashSaleProducts?: BannerProduct[];
}

interface MiniCardItem {
  id: string;
  title: string;
  priceLabel: string;
  href: string;
  imageUrl?: string;
  icon?: "game" | "pulsa" | "ewallet";
}

export function DesktopHeroBanner({
  products = [],
  flashSaleProducts = [],
}: DesktopHeroBannerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const { formatPrice } = useCurrency();

  const cheapestPrice = useMemo(() => {
    const prices = products
      .map((p) => Number(p.flashSalePrice || p.price || 0))
      .filter((n) => n > 0);
    return prices.length > 0 ? Math.min(...prices) : 1000;
  }, [products]);

  const mapToMiniCard = (p: BannerProduct): MiniCardItem => {
    const rawPrice = Number(p.flashSalePrice || p.price || 0);
    const href = `/${p.shopSlug || "marketpoint"}/${p.slug || p.id}`;
    return {
      id: String(p.id),
      title: p.title,
      priceLabel: formatPrice(rawPrice),
      href,
      imageUrl: p.images?.[0]?.imageUrl || "/assets/img/icon.png",
    };
  };

  const slides = useMemo(() => {
    const popularCards: MiniCardItem[] = products.slice(0, 3).map(mapToMiniCard);

    const flashCards: MiniCardItem[] = (
      flashSaleProducts.length > 0
        ? flashSaleProducts.slice(0, 3)
        : products.slice(0, 3)
    ).map(mapToMiniCard);

    const officialList = products.filter((p) => p.shopIsOfficial || p.shopIsVerified);
    const officialCards: MiniCardItem[] = (
      officialList.length > 0 ? officialList.slice(0, 3) : products.slice(0, 3)
    ).map(mapToMiniCard);

    const topupCards: MiniCardItem[] = [
      {
        id: "topup-game",
        title: "Top Up Game Populer",
        priceLabel: formatPrice(1500),
        href: "/topup?cat=game",
        icon: "game",
      },
      {
        id: "topup-pulsa",
        title: "Pulsa & Paket Data",
        priceLabel: formatPrice(5000),
        href: "/topup?cat=pulsa",
        icon: "pulsa",
      },
      {
        id: "topup-ewallet",
        title: "Saldo E-Wallet Instan",
        priceLabel: formatPrice(10000),
        href: "/topup?cat=ewallet",
        icon: "ewallet",
      },
    ];

    return [
      {
        id: "slide-emerald",
        title: `Produk digital terbaik, mulai ${formatPrice(cheapestPrice)}`,
        subtitle: "Bandingkan harga dari banyak penjual terverifikasi & kirim otomatis.",
        ctaLabel: "Lihat semua promo",
        ctaHref: "/deals",
        ctaTextClass: "text-[#047857]",
        mascot: "/assets/mascot/laptop-thumbs-up.png",
        bgClass: "bg-gradient-to-r from-[#046C3C] via-[#009E54] to-[#057A45]",
        glowClass: "bg-emerald-300/30",
        cards: popularCards,
      },
      {
        id: "slide-flash",
        title: "Flash Sale Kilat, Hemat Hingga 90%",
        subtitle: "Kuota promo terbatas tiap hari — langsung dikirim otomatis 24/7.",
        ctaLabel: "Buru Flash Sale",
        ctaHref: "/deals",
        ctaTextClass: "text-[#D91656]",
        mascot: "/assets/mascot/power-up-hype.png",
        bgClass: "bg-gradient-to-r from-[#C8144E] via-[#FF385C] to-[#FF7A18]",
        glowClass: "bg-amber-300/30",
        cards: flashCards,
      },
      {
        id: "slide-official",
        title: "Official Store & Garansi Escrow Aman",
        subtitle: "Transaksi produk digital original dilindungi sistem Escrow MarketPointID.",
        ctaLabel: "Jelajahi Official",
        ctaHref: "/official",
        ctaTextClass: "text-[#4F1DC7]",
        mascot: "/assets/mascot/cool-shades-folded-sparkle.png",
        bgClass: "bg-gradient-to-r from-[#3B0FA8] via-[#4F1DC7] to-[#5B21B6]",
        glowClass: "bg-fuchsia-300/25",
        cards: officialCards,
      },
      {
        id: "slide-topup",
        title: "Top Up Game, Pulsa & E-Wallet 1 Detik",
        subtitle: "Harga hemat langsung dari server otomatis tanpa biaya tersembunyi.",
        ctaLabel: "Top Up Sekarang",
        ctaHref: "/topup",
        ctaTextClass: "text-[#1D4ED8]",
        mascot: "/assets/mascot/jumping-joy.png",
        bgClass: "bg-gradient-to-r from-[#1E40AF] via-[#2563EB] to-[#0284C7]",
        glowClass: "bg-sky-300/30",
        cards: topupCards,
      },
    ];
  }, [products, flashSaleProducts, cheapestPrice, formatPrice]);

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [isPaused, slides.length]);

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <div
      className="hidden md:block relative w-full group/banner"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* True Horizontal Sliding Carousel Viewport */}
      <div className="relative w-full h-[182px] rounded-2xl overflow-hidden shadow-sm">
        <div
          className="flex h-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
          style={{ transform: `translateX(-${activeIndex * 100}%)` }}
        >
          {slides.map((slide, slideIdx) => (
            <div
              key={slide.id}
              className={cn(
                "relative w-full h-full shrink-0 overflow-hidden",
                slide.bgClass
              )}
            >
              {/* Subtle Ambient Glow */}
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -top-20 -right-12 w-80 h-80 rounded-full blur-3xl",
                  slide.glowClass
                )}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 left-1/3 w-72 h-72 rounded-full bg-white/10 blur-3xl"
              />

              {/* Content Row */}
              <div className="relative z-10 h-full px-6 lg:px-7 flex items-center justify-between gap-4">
                {/* Left: Mascot + Headline + CTA & Dots */}
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  {/* Mascot */}
                  <div className="relative w-[112px] lg:w-[126px] h-[146px] shrink-0 select-none transition-transform duration-300 group-hover/banner:scale-105">
                    <Image
                      src={slide.mascot}
                      alt="MarketPoint Mascot"
                      fill
                      className="object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.28)]"
                      priority={slideIdx === 0}
                    />
                  </div>

                  {/* Copy + CTA */}
                  <div className="min-w-0 space-y-2.5">
                    <div className="space-y-1">
                      <h2 className="text-lg lg:text-[22px] font-extrabold text-white tracking-tight leading-tight line-clamp-1">
                        {slide.title}
                      </h2>
                      <p className="text-xs lg:text-[13px] text-white/85 font-medium line-clamp-1">
                        {slide.subtitle}
                      </p>
                    </div>

                    <div className="pt-0.5">
                      <Link
                        href={slide.ctaHref}
                        className={cn(
                          "inline-flex items-center justify-center h-9 px-4 rounded-xl bg-white hover:bg-white/95 text-xs lg:text-[13px] font-bold shadow-sm transition-all active:scale-95 shrink-0",
                          slide.ctaTextClass
                        )}
                      >
                        {slide.ctaLabel}
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Right: 3 Clickable Live Product Cards */}
                {slide.cards.length > 0 && (
                  <div className="hidden lg:grid grid-cols-3 gap-2.5 shrink-0 w-[560px] xl:w-[600px]">
                    {slide.cards.map((card) => (
                      <Link
                        key={`${slide.id}-${card.id}`}
                        href={card.href}
                        className="group/card flex items-center gap-2.5 p-2.5 h-[88px] rounded-2xl bg-white dark:bg-[#141414] border border-white/60 dark:border-white/10 shadow-[0_6px_20px_rgba(0,0,0,0.16)] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(0,0,0,0.22)] transition-all duration-200 overflow-hidden"
                      >
                        <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-neutral-800 shrink-0 flex items-center justify-center">
                          {card.imageUrl ? (
                            <Image
                              src={card.imageUrl}
                              alt={card.title}
                              fill
                              className="object-cover transition-transform duration-300 group-hover/card:scale-105"
                            />
                          ) : card.icon === "game" ? (
                            <Gamepad2 className="w-6 h-6 text-[#00AA5B]" />
                          ) : card.icon === "pulsa" ? (
                            <Smartphone className="w-6 h-6 text-blue-500" />
                          ) : (
                            <Wallet className="w-6 h-6 text-amber-500" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-[11.5px] font-semibold text-slate-700 dark:text-neutral-200 group-hover/card:text-[#00AA5B] transition-colors line-clamp-2 leading-snug">
                            {card.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-none truncate notranslate">
                            mulai{" "}
                            <span className="font-extrabold text-slate-900 dark:text-white text-xs tabular-nums">
                              {card.priceLabel}
                            </span>
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Fixed Slide Indicator Dots (bottom center, not sliding) */}
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/20 backdrop-blur-[2px]">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300 cursor-pointer",
                activeIndex === idx ? "w-5 bg-white" : "w-1.5 bg-white/50 hover:bg-white/80"
              )}
            />
          ))}
        </div>
      </div>

      {/* Subtle Prev / Next Buttons on Hover */}
      <button
        type="button"
        onClick={handlePrev}
        aria-label="Banner sebelumnya"
        className="absolute -left-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white dark:bg-[#1C1C1C] border border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-200 shadow-md flex items-center justify-center opacity-0 group-hover/banner:opacity-100 hover:scale-105 transition-all cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={handleNext}
        aria-label="Banner berikutnya"
        className="absolute -right-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white dark:bg-[#1C1C1C] border border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-200 shadow-md flex items-center justify-center opacity-0 group-hover/banner:opacity-100 hover:scale-105 transition-all cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
