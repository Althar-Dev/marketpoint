"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";
import { useUser, useFirestore } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PromoPriceBadge, CouponPriceIcon } from "@/components/promo-price-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrency } from "@/lib/locale-currency";
import { getProductActiveFlashSale, getProductUpcomingFlashSale } from "@/lib/flash-sale";
import { Star, Store, Clock, MoreVertical, MoreHorizontal, Heart, Loader2, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ProductCardProps {
  /** Raw product object from the API / Firestore-enriched data */
  product: {
    id: string | number;
    title: string;
    slug?: string;
    price?: number | string;
    /** Harga coret (normal price saat diskon) */
    discountPrice?: number | string;
    images?: { imageUrl: string }[];
    ratingAvg?: number | string;
    salesCount?: number | string;
    shopId?: string;
    shopSlug?: string;
    shopName?: string | { name?: string; shopName?: string };
    shopLogoUrl?: string;
    shopIsVerified?: boolean;
    shopIsOfficial?: boolean;
    shopFlashSales?: any[];
    shopVouchers?: any[];
    stockType?: string;
    stockCount?: number;
    files?: any[];
    isSponsored?: boolean;
    sponsoredCampaignId?: string | null;
    sponsoredEndsAt?: string | null;
    sponsoredVariantName?: string | null;
  };
  /** Current unix timestamp in ms — needed for flash sale countdown logic */
  nowTime: number;
  /** Whether to show upcoming flash sale badge if product is scheduled */
  showUpcomingBadge?: boolean;
}

export function ProductCard({ product, nowTime, showUpcomingBadge }: ProductCardProps) {
  const router = useRouter();
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const [isWishlisted, setIsWishlisted] = useState(false);
  const [checkedWishlist, setCheckedWishlist] = useState(false);
  const [savingWishlist, setSavingWishlist] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const { currency, formatPrice } = useCurrency();

  const flashSaleInfo = getProductActiveFlashSale(
    String(product.id),
    product.shopFlashSales ?? [],
    nowTime
  );
  const isFlashSale = !!flashSaleInfo;

  const upcomingFsInfo =
    !isFlashSale && showUpcomingBadge
      ? getProductUpcomingFlashSale(
        String(product.id),
        product.shopFlashSales ?? [],
        nowTime
      )
      : null;

  const imageUrl =
    product.images && product.images.length > 0
      ? product.images[0].imageUrl
      : "https://cdn.marketpoint.id/marketpointid.png";

  const price = isFlashSale
    ? flashSaleInfo.discountPrice
    : upcomingFsInfo
      ? upcomingFsInfo.discountPrice
      : Number(product.price || 0);

  const originalPrice = isFlashSale
    ? flashSaleInfo.originalPrice
    : upcomingFsInfo
      ? upcomingFsInfo.originalPrice
      : product.discountPrice
        ? Number(product.discountPrice)
        : null;

  const discountPercent = isFlashSale
    ? `${flashSaleInfo.discountPercentage}%`
    : upcomingFsInfo
      ? `${upcomingFsInfo.discountPercentage}%`
      : originalPrice && originalPrice > price
        ? `${Math.round(((originalPrice - price) / originalPrice) * 100)}%`
        : null;

  const rating =
    Number(product.ratingAvg || 0) > 0
      ? Number(product.ratingAvg).toFixed(1)
      : "0.0";

  const soldText = product.salesCount
    ? `${product.salesCount} terjual`
    : "0 terjual";

  const bestVoucherText = (() => {
    const vouchers = Array.isArray(product.shopVouchers) ? product.shopVouchers : [];
    if (vouchers.length === 0) return null;

    const pid = String(product.id);
    const eligible = vouchers.filter((v: any) => {
      if (!v || v.status !== "ACTIVE") return false;
      if (v.expiry) {
        const expStr = String(v.expiry);
        const expMs = expStr.includes("T")
          ? new Date(expStr).getTime()
          : new Date(`${expStr}T23:59:59`).getTime();
        if (!isNaN(expMs) && expMs < nowTime) return false;
      }
      const ids = Array.isArray(v.applicableProductIds)
        ? v.applicableProductIds.map((id: any) => String(id))
        : [];
      const isSpecific = v.scope === "SPECIFIC_PRODUCTS" || ids.length > 0;
      if (isSpecific && !ids.includes(pid)) return false;
      return Number(v.value) > 0;
    });

    if (eligible.length === 0) return null;

    // Pick voucher with highest estimated discount on current price
    let best = eligible[0];
    let bestSaving = 0;
    for (const v of eligible) {
      const val = Number(v.value) || 0;
      const est =
        v.type === "percentage"
          ? Math.min((price * val) / 100, v.maxDiscount ? Number(v.maxDiscount) : Infinity)
          : val;
      if (est > bestSaving) {
        bestSaving = est;
        best = v;
      }
    }

    const val = Number(best.value) || 0;
    if (best.type === "percentage") {
      return best.maxDiscount
        ? `Hemat s.d ${val}% Pakai Voucher`
        : `Hemat s.d ${val}% Pakai Voucher`;
    }
    const formattedFixed =
      val >= 1000 && val % 1000 === 0
        ? `Rp${val / 1000}rb`
        : `Rp${val.toLocaleString("id-ID")}`;
    return `Hemat s.d ${formattedFixed} Pakai Voucher`;
  })();

  const shopName =
    typeof product.shopName === "string"
      ? product.shopName
      : product.shopName && typeof product.shopName === "object"
        ? product.shopName.name || product.shopName.shopName || "Toko Seller"
        : "Toko Seller";

  const shopLogoUrl =
    typeof product.shopLogoUrl === "string" ? product.shopLogoUrl : "";

  const isVerified = Boolean(product.shopIsVerified);
  const isOfficial = Boolean(product.shopIsOfficial);
  const isSponsored = Boolean(product.isSponsored);
  const sponsoredCampaignId = product.sponsoredCampaignId ? String(product.sponsoredCampaignId) : null;
  const sponsoredVariantName = isSponsored && product.sponsoredVariantName ? String(product.sponsoredVariantName) : null;

  const handleSponsoredClick = () => {
    if (!isSponsored || !sponsoredCampaignId) return;
    fetch("/api/sponsored/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "click", campaignId: sponsoredCampaignId }),
      keepalive: true,
    }).catch(() => {});
  };

  const flashSaleVariantName = isFlashSale ? flashSaleInfo?.variantName || null : null;
  const displayVariantPill = flashSaleVariantName || sponsoredVariantName;
  const baseHref = `/${product.shopSlug || "marketpoint"}/${product.slug || product.id}`;
  const href = displayVariantPill
    ? `${baseHref}?variant=${encodeURIComponent(displayVariantPill)}`
    : baseHref;

  const handleMenuOpenChange = async (open: boolean) => {
    if (!open || checkedWishlist || !user || !db) return;
    try {
      const snap = await getDoc(
        doc(db, "users", user.uid, "wishlist", String(product.id))
      );
      setIsWishlisted(snap.exists());
      setCheckedWishlist(true);
    } catch {
      // Ignore silent lookup error
    }
  };

  const handleToggleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      toast({
        title: "Masuk Diperlukan",
        description: "Silakan masuk terlebih dahulu untuk menyimpan produk ke wishlist.",
      });
      router.push("/login");
      return;
    }

    if (!db || savingWishlist) return;
    setSavingWishlist(true);
    const wishlistRef = doc(db, "users", user.uid, "wishlist", String(product.id));

    try {
      if (isWishlisted) {
        await deleteDoc(wishlistRef);
        setIsWishlisted(false);
        toast({
          title: "Dihapus dari Wishlist",
          description: `"${product.title}" dihapus dari wishlist Anda.`,
        });
      } else {
        await setDoc(wishlistRef, {
          productId: String(product.id),
          title: product.title,
          slug: product.slug || String(product.id),
          price,
          discountPrice: originalPrice || null,
          imageUrl,
          shopId: product.shopId || "",
          shopSlug: product.shopSlug || "marketpoint",
          shopName,
          shopLogoUrl,
          isVerified,
          isOfficial,
          ratingAvg: Number(product.ratingAvg || 0),
          salesCount: product.salesCount || 0,
          addedAt: Date.now(),
        });
        setIsWishlisted(true);
        setCheckedWishlist(true);
        toast({
          title: "Disimpan ke Wishlist",
          description: `"${product.title}" berhasil disimpan ke wishlist Anda.`,
        });
      }
    } catch (err: any) {
      console.error("Gagal memperbarui wishlist:", err);
      toast({
        variant: "destructive",
        title: "Gagal Memproses Wishlist",
        description: err?.message || "Terjadi kendala saat menyimpan wishlist.",
      });
    } finally {
      setSavingWishlist(false);
    }
  };

  return (
    <Card className="group relative border-0 shadow-none rounded-xl bg-card dark:bg-transparent transition-all duration-300 flex flex-col sm:h-full">
      {/* 3D Folded Corner Discount / Flash Sale Ribbon */}
      {isFlashSale ? (
        <div className="absolute top-1.5 -left-[5px] z-20 pointer-events-none flex flex-col items-start">
          <div
            style={{ borderRadius: "10px 12px 12px 0px" }}
            className="bg-[#FF405C] text-white text-[10px] font-black pl-2 pr-2.5 py-[5.5px] leading-none tracking-tight"
          >
            {flashSaleInfo.discountPercentage}%
          </div>
          <span
            aria-hidden="true"
            style={{ borderBottomLeftRadius: "9999px" }}
            className="block w-[5px] h-[5px] bg-[#9B1133]"
          />
        </div>
      ) : upcomingFsInfo ? (
        <div className="absolute top-1.5 -left-[5px] z-20 pointer-events-none flex flex-col items-start">
          <div
            style={{ borderRadius: "10px 12px 12px 0px" }}
            className="bg-[#00AA5B] text-white text-[10px] font-black pl-2 pr-2.5 py-[5.5px] leading-none tracking-tight flex items-center gap-1"
          >
            <Clock className="w-2.5 h-2.5 shrink-0" />
            <span>{upcomingFsInfo.discountPercentage}%</span>
          </div>
          <span
            aria-hidden="true"
            style={{ borderBottomLeftRadius: "9999px" }}
            className="block w-[5px] h-[5px] bg-[#047857]"
          />
        </div>
      ) : discountPercent ? (
        <div className="absolute top-1.5 -left-[5px] z-20 pointer-events-none flex flex-col items-start">
          <div
            style={{ borderRadius: "10px 12px 12px 0px" }}
            className="bg-[#FF405C] text-white text-[10px] font-black pl-2 pr-2.5 py-[5.5px] leading-none tracking-tight"
          >
            {discountPercent}
          </div>
          <span
            aria-hidden="true"
            style={{ borderBottomLeftRadius: "9999px" }}
            className="block w-[5px] h-[5px] bg-[#9B1133]"
          />
        </div>
      ) : null}

      <CardContent className="p-0 flex flex-col sm:flex-1">
        {/* ── Thumbnail ─────────────────────────────────────────── */}
        <Link
          href={href}
          onClick={handleSponsoredClick}
          className="relative aspect-square w-full bg-muted/20 overflow-hidden rounded-t-xl block"
        >
          {!imgLoaded && (
            <Skeleton className="absolute inset-0 w-full h-full rounded-none z-[1]" />
          )}
          <Image
            src={imageUrl}
            alt={product.title}
            fill
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgLoaded(true)}
            className={cn(
              "object-cover transition-all duration-500 group-hover:scale-105",
              imgLoaded ? "opacity-100" : "opacity-0"
            )}
          />

          {/* Official Store badge overlay */}
          {isOfficial && (
            <div className="absolute top-1.5 right-1.5 z-10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/badge/officials.png"
                alt="Official Store"
                className="w-4 h-4 object-contain drop-shadow"
              />
            </div>
          )}

          {/* Specific variant pill overlay (Flash Sale or Sponsored variant) */}
          {displayVariantPill && (
            <div className="absolute inset-x-1.5 bottom-1.5 z-10 pointer-events-none flex">
              <span className="inline-block max-w-full truncate rounded-md bg-black/70 backdrop-blur-[3px] px-1.5 py-[3px] text-[9.5px] font-semibold text-white leading-none shadow-xs border border-white/15">
                {displayVariantPill}
              </span>
            </div>
          )}
        </Link>

        {/* ── Info ──────────────────────────────────────────────── */}
        <div className="p-2 sm:p-2.5 md:p-3 gap-1 flex flex-col sm:flex-1">
          <Link href={href} onClick={handleSponsoredClick} className="space-y-1 block">
            {/* Title */}
            <h3 className="text-xs sm:text-[13px] font-medium text-foreground line-clamp-2 sm:line-clamp-1 break-words [overflow-wrap:anywhere] leading-snug group-hover:text-[#00AA5B] transition-colors">
              {product.title}
            </h3>

            {/* Price */}
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-1 flex-wrap">
                {isFlashSale ? (
                  <>
                    {/* Mobile: Inline coral ticket icon + compact price + strikethrough + % */}
                    <span className="sm:hidden inline-flex items-baseline gap-0.5 text-[#FF385C] notranslate">
                      <CouponPriceIcon className="w-3 h-3 shrink-0 self-center mr-0.5" />
                      {currency.code === "IDR" ? (
                        <>
                          <span className="text-[10px] font-extrabold leading-none">Rp</span>
                          <span className="text-[12.5px] font-extrabold leading-tight tabular-nums">
                            {price.toLocaleString("id-ID")}
                          </span>
                        </>
                      ) : (
                        <span className="text-[12.5px] font-extrabold leading-tight tabular-nums">
                          {formatPrice(price)}
                        </span>
                      )}
                    </span>
                    {originalPrice && originalPrice > price && (
                      <>
                        <span className="sm:hidden text-[9.5px] font-medium text-muted-foreground line-through tabular-nums leading-none notranslate">
                          {formatPrice(originalPrice)}
                        </span>
                        <span className="sm:hidden text-[9.5px] font-extrabold text-[#FF385C] tabular-nums leading-none">
                          {Math.round(((originalPrice - price) / originalPrice) * 100)}%
                        </span>
                      </>
                    )}
                    {/* Desktop: PromoPriceBadge */}
                    <div className="hidden sm:inline-flex">
                      <PromoPriceBadge price={price} size="sm" className="sm:text-[13px]" />
                    </div>
                  </>
                ) : (
                  <span className="text-[12px] sm:text-[13.5px] font-bold text-[#000000] leading-tight tabular-nums notranslate">
                    {formatPrice(price)}
                  </span>
                )}
              </div>
              {!isFlashSale && originalPrice && originalPrice > price && (
                <p className="text-[9px] sm:text-[10px] text-muted-foreground line-through opacity-60 leading-none tabular-nums notranslate">
                  {formatPrice(originalPrice)}
                </p>
              )}
              {/* Pengiriman Instan / Stok Habis badge */}
              {(() => {
                const stockNum =
                  product.stockCount !== undefined && product.stockCount !== null
                    ? Number(product.stockCount)
                    : 1;
                const isOutOfStock = stockNum <= 0;
                const isInstant =
                  !isOutOfStock &&
                  (product.stockType === "REUSABLE" ||
                    product.stockType === "SINGLE_USE" ||
                    (Array.isArray(product.files) && product.files.length > 0));
                if (isOutOfStock) {
                  return (
                    <div className="flex items-center">
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-[2px] rounded-[5px] bg-slate-100 border border-slate-200 text-[9.5px] font-semibold text-slate-500 leading-none">
                        <span>Stok Habis</span>
                      </span>
                    </div>
                  );
                }
                if (isInstant) {
                  return (
                    <div className="flex items-center">
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-[2px] rounded-[5px] bg-emerald-50 border border-[#00AA5B]/25 text-[9.5px] font-semibold text-[#00AA5B] leading-none">
                        <Zap className="w-2.5 h-2.5 fill-[#00AA5B] text-[#00AA5B] shrink-0" />
                        <span>Pengiriman Instan</span>
                      </span>
                    </div>
                  );
                }
                return null;
              })()}

              {bestVoucherText && (
                <div className="flex items-center">
                  <span className="inline-flex items-center max-w-full px-1.5 py-[2px] rounded-[5px] border border-[#FDBA74] bg-[#FFF7ED] text-[9.5px] font-semibold text-[#F97316] leading-none truncate sm:border-0 sm:bg-transparent sm:p-0 sm:rounded-none sm:text-[10.5px]">
                    {bestVoucherText}
                  </span>
                </div>
              )}
            </div>
          </Link>

          {/* ── Rating & Shop + Action Menu ─────────────────────── */}
          <div className="flex flex-col gap-1">
            {/* Rating row */}
            <Link href={href} className="flex items-center gap-1 leading-none">
              <Star
                className={cn(
                  "w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0",
                  Number(rating) > 0
                    ? "text-[#FFC400] fill-[#FFC400]"
                    : "text-slate-300 fill-slate-200"
                )}
              />
              <span className="text-[11px] sm:text-xs font-medium text-muted-foreground leading-none">
                {rating} <span className="opacity-40">|</span> {soldText}
              </span>
            </Link>

            {/* Shop row + 3-dots Action Menu */}
            <div className="flex items-center justify-between gap-1">
              <Link href={href} className="flex items-center gap-1 min-w-0 flex-1">
                {shopLogoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={shopLogoUrl}
                    alt={shopName}
                    className="w-[18px] h-[18px] rounded-md object-cover shrink-0 border border-border/80"
                  />
                ) : (
                  <div className="w-[18px] h-[18px] bg-[#00AA5B] rounded-xs flex items-center justify-center shrink-0">
                    <Store className="w-2.5 h-2.5 text-white" />
                  </div>
                )}
                <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
                  {shopName}
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  {isVerified && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src="/assets/badge/verified.png?v=3"
                      alt="Verified"
                      className="w-[17px] h-[17px] object-contain shrink-0"
                    />
                  )}
                  {isOfficial && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src="/assets/badge/officials.png"
                      alt="Official"
                      className="w-[17px] h-[17px] object-contain shrink-0"
                    />
                  )}
                </div>
              </Link>

              {/* Mobile 3-dots inline with shop row */}
              <div className="sm:hidden shrink-0">
                <DropdownMenu onOpenChange={handleMenuOpenChange}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => e.stopPropagation()}
                      aria-label="Opsi produk"
                      className="h-6 w-6 -mr-3 rounded-md flex items-center justify-end text-slate-400 hover:text-slate-700 dark:hover:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors shrink-0"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    sideOffset={4}
                    className="w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
                  >
                    <DropdownMenuItem
                      onClick={handleToggleWishlist}
                      disabled={savingWishlist}
                      className="rounded-lg px-2.5 py-2 text-xs font-medium cursor-pointer flex items-center gap-2 focus:bg-emerald-50 focus:text-[#00AA5B]"
                    >
                      {savingWishlist ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00AA5B]" />
                      ) : (
                        <Heart
                          className={cn(
                            "w-3.5 h-3.5",
                            isWishlisted
                              ? "text-red-500 fill-red-500"
                              : "text-slate-500"
                          )}
                        />
                      )}
                      <span>
                        {isWishlisted ? "Hapus dari Wishlist" : "Simpan Wishlist"}
                      </span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            {/* Mobile subtle "Bersponsor" label */}
            {isSponsored && (
              <span className="sm:hidden text-[9.5px] font-medium text-slate-400 dark:text-neutral-500 leading-none pt-0.5">
                Bersponsor
              </span>
            )}
          </div>

          {/* Desktop bottom bar: subtle "Bersponsor" on left + 3-dots pinned to bottom-right */}
          <div className="hidden sm:flex items-center justify-between mt-auto pt-1">
            {isSponsored ? (
              <span className="text-[10px] font-medium text-slate-400 dark:text-neutral-500 leading-none">
                Bersponsor
              </span>
            ) : (
              <span />
            )}
            <DropdownMenu onOpenChange={handleMenuOpenChange}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  onClick={(e) => e.stopPropagation()}
                  aria-label="Opsi produk"
                  className="h-6 w-6 -mr-2 md:-mr-2.5 rounded-md flex items-center justify-end text-slate-400 hover:text-slate-700 dark:hover:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors shrink-0"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={4}
                className="w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
              >
                <DropdownMenuItem
                  onClick={handleToggleWishlist}
                  disabled={savingWishlist}
                  className="rounded-lg px-2.5 py-2 text-xs font-medium cursor-pointer flex items-center gap-2 focus:bg-emerald-50 focus:text-[#00AA5B]"
                >
                  {savingWishlist ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00AA5B]" />
                  ) : (
                    <Heart
                      className={cn(
                        "w-3.5 h-3.5",
                        isWishlisted
                          ? "text-red-500 fill-red-500"
                          : "text-slate-500"
                      )}
                    />
                  )}
                  <span>
                    {isWishlisted ? "Hapus dari Wishlist" : "Simpan Wishlist"}
                  </span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
