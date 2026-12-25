"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ShoppingCart,
  Trash2,
  Minus,
  Plus,
  Store,
  ShieldCheck,
  Zap,
  Check,
  ShoppingBag,
  ArrowRight,
  Info,
} from "lucide-react";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { ProductGrid } from "@/components/product-grid";
import { LazyViewportSection } from "@/components/lazy-viewport-section";
import { rankProductsSmart } from "@/lib/product-ranking";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useCart, CartItem } from "@/lib/cart";
import { useCurrency } from "@/lib/locale-currency";
import { cn } from "@/lib/utils";

interface ShopGroup {
  shopKey: string;
  shopId: string;
  shopName: string;
  shopSlug: string;
  shopLogoUrl?: string;
  shopIsVerified?: boolean;
  shopIsOfficial?: boolean;
  items: CartItem[];
  allSelected: boolean;
}

function CartCheckbox({
  checked,
  onClick,
  ariaLabel,
}: {
  checked: boolean;
  onClick: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        "w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all cursor-pointer",
        checked
          ? "bg-[#00AA5B] border-[#00AA5B] text-white"
          : "bg-white dark:bg-[#141414] border-slate-300 dark:border-neutral-600 hover:border-[#00AA5B]"
      )}
    >
      {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
    </button>
  );
}

function CartPageSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-8 space-y-3">
        <Skeleton className="h-12 w-full rounded-2xl" />
        {[1, 2].map((i) => (
          <div
            key={i}
            className="p-4 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200 dark:border-neutral-800 space-y-4"
          >
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-neutral-800">
              <Skeleton className="w-5 h-5 rounded-md" />
              <Skeleton className="w-7 h-7 rounded-lg" />
              <Skeleton className="h-4 w-32 rounded" />
            </div>
            <div className="flex items-start gap-3">
              <Skeleton className="w-5 h-5 rounded-md mt-2" />
              <Skeleton className="w-20 h-20 rounded-xl shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4 rounded" />
                <Skeleton className="h-3 w-24 rounded" />
                <Skeleton className="h-5 w-28 rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="hidden lg:block lg:col-span-4">
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    </div>
  );
}

function CartRecommendedGrid({ cartProductIds }: { cartProductIds: string[] }) {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [seed] = useState(() => Math.floor(Math.random() * 100000));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/products?limit=24");
        const data = await res.json();
        if (!cancelled && data?.success && Array.isArray(data.products)) {
          setProducts(data.products);
        }
      } catch {
        // Ignore network errors silently
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const recommended = useMemo(() => {
    const exclude = new Set(cartProductIds.map(String));
    const pool = products.filter((p) => !exclude.has(String(p.id)));
    return rankProductsSmart(pool, {
      seed,
      sponsoredStep: 2,
    }).slice(0, 6);
  }, [products, cartProductIds, seed]);

  if (loading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-slate-200/70 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden"
          >
            <Skeleton className="aspect-square w-full rounded-none" />
            <div className="p-2.5 space-y-2">
              <Skeleton className="h-3 w-full rounded" />
              <Skeleton className="h-3 w-2/3 rounded" />
              <Skeleton className="h-4 w-1/2 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (recommended.length === 0) return null;

  const hasSponsored = recommended.some((p: any) => Boolean(p.isSponsored));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
          Mungkin Kamu Juga Suka
        </h2>
        <div className="flex items-center gap-2.5 shrink-0">
          {hasSponsored && (
            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold leading-none">
              Bersponsor
            </span>
          )}
          <Link
            href="/search"
            className="text-xs font-bold text-[#00AA5B] hover:underline"
          >
            Lihat Semua
          </Link>
        </div>
      </div>
      <ProductGrid products={recommended} nowTime={Date.now()} />
    </div>
  );
}

export default function CartPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { formatPrice } = useCurrency();
  const {
    items,
    ready,
    itemCount,
    selectedItems,
    selectedQuantity,
    selectedSubtotal,
    selectedOriginalTotal,
    selectedSavings,
    allSelected,
    updateQuantity,
    removeItem,
    removeSelected,
    toggleSelect,
    toggleSelectShop,
    toggleSelectAll,
  } = useCart();

  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);

  // Group items by shop
  const shopGroups = useMemo<ShopGroup[]>(() => {
    const map = new Map<string, ShopGroup>();
    for (const item of items) {
      const shopKey = String(item.shopSlug || item.shopId || "marketpoint").toLowerCase();
      const existing = map.get(shopKey);
      if (existing) {
        existing.items.push(item);
        existing.allSelected = existing.items.every((x) => x.selected);
      } else {
        map.set(shopKey, {
          shopKey,
          shopId: item.shopId,
          shopName: item.shopName || "Toko Seller",
          shopSlug: item.shopSlug || "marketpoint",
          shopLogoUrl: item.shopLogoUrl || "",
          shopIsVerified: Boolean(item.shopIsVerified),
          shopIsOfficial: Boolean(item.shopIsOfficial),
          items: [item],
          allSelected: item.selected,
        });
      }
    }
    return Array.from(map.values());
  }, [items]);

  const handleCheckoutItem = (item: CartItem) => {
    const variantParam = item.variantName
      ? `&variant=${encodeURIComponent(item.variantName)}`
      : "";
    router.push(
      `/checkout?productId=${encodeURIComponent(item.productId)}&quantity=${item.quantity}${variantParam}`
    );
  };

  const handlePrimaryCheckout = () => {
    if (selectedItems.length === 0) {
      toast({
        variant: "destructive",
        title: "Pilih Produk Terlebih Dahulu",
        description: "Centang minimal 1 produk di keranjang untuk melanjutkan ke checkout.",
      });
      return;
    }

    if (selectedItems.length === 1) {
      handleCheckoutItem(selectedItems[0]);
      return;
    }

    // Multiple items selected: checkout processes per digital product cleanly, so proceed with first selected item and notify
    const first = selectedItems[0];
    toast({
      title: "Melanjutkan ke Checkout",
      description: `Memproses "${first.title}" terlebih dahulu. Item lainnya tetap tersimpan di keranjang Anda.`,
    });
    handleCheckoutItem(first);
  };

  const handleRemoveItem = (item: CartItem) => {
    removeItem(item.key);
    toast({
      title: "Produk Dihapus",
      description: `"${item.title}" dihapus dari keranjang.`,
    });
  };

  const handleConfirmDeleteBulk = () => {
    const count = selectedItems.length;
    removeSelected();
    setConfirmDeleteSelected(false);
    toast({
      title: "Produk Dihapus",
      description: `${count} produk terpilih berhasil dihapus dari keranjang.`,
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0A0A] flex flex-col font-body text-slate-900 dark:text-neutral-100">
      {/* Desktop Header */}
      <div className="hidden md:block">
        <MarketHeader />
      </div>

      {/* Mobile Sticky Header */}
      <header className="md:hidden sticky top-0 z-40 h-12 bg-white dark:bg-[#0A0A0A] border-b border-slate-200 dark:border-neutral-800 px-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined" && window.history.length > 1) {
                router.back();
              } else {
                router.push("/");
              }
            }}
            aria-label="Kembali"
            className="w-8 h-8 -ml-1.5 rounded-full flex items-center justify-center text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              Keranjang
            </h1>
            {ready && itemCount > 0 && (
              <span className="text-[11px] font-semibold text-slate-500 dark:text-neutral-400 tabular-nums">
                ({itemCount})
              </span>
            )}
          </div>
        </div>

        {ready && selectedItems.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmDeleteSelected(true)}
            className="text-xs font-bold text-rose-500 hover:text-rose-600 px-2 py-1 rounded-lg cursor-pointer shrink-0"
          >
            Hapus
          </button>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-screen-xl mx-auto px-3 sm:px-6 pt-3 md:pt-20 pb-28 md:pb-14">
        {/* Desktop Breadcrumb & Title */}
        <div className="hidden md:block mb-5 space-y-2">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-neutral-400"
          >
            <Link href="/" className="hover:text-[#00AA5B] transition-colors font-medium">
              Beranda
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-neutral-600" />
            <span className="text-slate-900 dark:text-white font-semibold">Keranjang</span>
          </nav>

          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2.5">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Keranjang Belanja
              </h1>
              {ready && itemCount > 0 && (
                <span className="text-xs font-bold text-[#00AA5B] bg-[#00AA5B]/10 px-2.5 py-0.5 rounded-full tabular-nums">
                  {itemCount} Produk
                </span>
              )}
            </div>
          </div>
        </div>

        {!ready ? (
          <CartPageSkeleton />
        ) : items.length === 0 ? (
          /* Empty State */
          <div className="bg-white dark:bg-[#141414] rounded-2xl border border-slate-200/80 dark:border-neutral-800 py-16 px-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[#00AA5B]/10 text-[#00AA5B] flex items-center justify-center mx-auto">
              <ShoppingCart className="w-8 h-8" />
            </div>
            <div className="space-y-1.5 max-w-sm mx-auto">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Wah, keranjang belanjamu kosong
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-neutral-400 leading-relaxed">
                Yuk, isi dengan produk digital original, software, atau promo Flash Sale menarik di MarketPointID!
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-2 flex-wrap">
              <Button
                asChild
                className="h-10 px-5 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold text-xs sm:text-sm gap-1.5 cursor-pointer"
              >
                <Link href="/deals">
                  <ShoppingBag className="w-4 h-4" />
                  <span>Mulai Belanja</span>
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-10 px-5 rounded-xl border-slate-200 dark:border-neutral-700 text-xs sm:text-sm font-semibold hover:border-[#00AA5B] hover:text-[#00AA5B] cursor-pointer"
              >
                <Link href="/official">Jelajahi Official Store</Link>
              </Button>
            </div>
          </div>
        ) : (
          /* Cart Content Grid */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
            {/* Left Column: Select All + Shop Groups */}
            <div className="lg:col-span-8 space-y-3">
              {/* Select All Bar */}
              <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800">
                <div className="flex items-center gap-3">
                  <CartCheckbox
                    checked={allSelected}
                    onClick={() => toggleSelectAll(!allSelected)}
                    ariaLabel="Pilih semua produk"
                  />
                  <button
                    type="button"
                    onClick={() => toggleSelectAll(!allSelected)}
                    className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    Pilih Semua{" "}
                    <span className="font-medium text-slate-500 dark:text-neutral-400 tabular-nums">
                      ({items.length})
                    </span>
                  </button>
                </div>

                {selectedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSelected(true)}
                    className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-rose-500 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus ({selectedItems.length})</span>
                  </button>
                )}
              </div>

              {/* Grouped by Shop */}
              {shopGroups.map((group) => (
                <section
                  key={group.shopKey}
                  className="rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800 overflow-hidden"
                >
                  {/* Shop Header */}
                  <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-neutral-800 bg-slate-50/60 dark:bg-[#101010]">
                    <CartCheckbox
                      checked={group.allSelected}
                      onClick={() => toggleSelectShop(group.shopKey, !group.allSelected)}
                      ariaLabel={`Pilih semua produk dari ${group.shopName}`}
                    />
                    <Link
                      href={`/${group.shopSlug}`}
                      className="flex items-center gap-2 min-w-0 group/shop"
                    >
                      <Avatar className="h-6 w-6 rounded-md border border-slate-200/80 dark:border-neutral-700 shrink-0">
                        {group.shopLogoUrl && (
                          <AvatarImage src={group.shopLogoUrl} className="object-cover" />
                        )}
                        <AvatarFallback className="rounded-md bg-[#00AA5B]/10 text-[#00AA5B] text-[10px] font-bold">
                          <Store className="w-3 h-3" />
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white group-hover/shop:text-[#00AA5B] transition-colors truncate">
                        {group.shopName}
                      </span>
                      {group.shopIsVerified && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src="/assets/badge/verified.png?v=3"
                          alt="Verified"
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                      )}
                      {group.shopIsOfficial && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src="/assets/badge/officials.png"
                          alt="Official"
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                      )}
                    </Link>
                  </div>

                  {/* Shop Items */}
                  <div className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                    {group.items.map((item) => {
                      const hasDiscount = Boolean(
                        item.originalPrice && item.originalPrice > item.price
                      );
                      const discountPct =
                        hasDiscount && item.originalPrice
                          ? Math.round(
                            ((item.originalPrice - item.price) / item.originalPrice) * 100
                          )
                          : 0;
                      const maxQty =
                        item.stockType === "REUSABLE"
                          ? 999
                          : Math.max(1, Number(item.stockCount) || 1);
                      const productHref = `/${item.shopSlug || "marketpoint"}/${item.slug || item.productId}`;

                      return (
                        <div key={item.key} className="p-4 flex items-start gap-3">
                          <div className="pt-1.5">
                            <CartCheckbox
                              checked={item.selected}
                              onClick={() => toggleSelect(item.key)}
                              ariaLabel={`Pilih ${item.title}`}
                            />
                          </div>

                          {/* Product Image */}
                          <Link
                            href={productHref}
                            className="relative w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] rounded-xl overflow-hidden bg-slate-100 dark:bg-neutral-800 border border-slate-200/70 dark:border-neutral-700 shrink-0"
                          >
                            <Image
                              src={item.imageUrl || "/assets/img/icon.png"}
                              alt={item.title}
                              fill
                              className="object-cover hover:scale-105 transition-transform duration-300"
                            />
                          </Link>

                          {/* Info & Controls */}
                          <div className="flex-1 min-w-0 flex flex-col gap-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <Link
                                  href={productHref}
                                  className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:text-[#00AA5B] transition-colors line-clamp-2 leading-snug"
                                >
                                  {item.title}
                                </Link>

                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {item.variantName && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-neutral-800 text-[10.5px] font-semibold text-slate-600 dark:text-neutral-300">
                                      Varian: {item.variantName}
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-[#00AA5B]/10 text-[10px] font-semibold text-[#00AA5B]">
                                    <Zap className="w-2.5 h-2.5 fill-[#00AA5B]" />
                                    {item.stockType === "REUSABLE"
                                      ? "Instan"
                                      : `Sisa ${item.stockCount}`}
                                  </span>
                                </div>
                              </div>

                              {/* Price (Desktop right-aligned) */}
                              <div className="hidden sm:block text-right shrink-0 notranslate">
                                <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                                  {formatPrice(item.price)}
                                </p>
                                {hasDiscount && item.originalPrice && (
                                  <div className="flex items-center justify-end gap-1 mt-0.5">
                                    <span className="text-[10.5px] font-bold text-[#FF385C] bg-[#FF385C]/10 px-1 rounded">
                                      {discountPct}%
                                    </span>
                                    <span className="text-[11px] text-slate-400 line-through tabular-nums">
                                      {formatPrice(item.originalPrice)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Price (Mobile inline) */}
                            <div className="sm:hidden flex items-baseline gap-1.5 flex-wrap notranslate">
                              <span className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                                {formatPrice(item.price)}
                              </span>
                              {hasDiscount && item.originalPrice && (
                                <>
                                  <span className="text-[11px] text-slate-400 line-through tabular-nums">
                                    {formatPrice(item.originalPrice)}
                                  </span>
                                  <span className="text-[10.5px] font-extrabold text-[#FF385C]">
                                    {discountPct}%
                                  </span>
                                </>
                              )}
                            </div>

                            {/* Actions Row: Delete | Direct Buy | Qty Stepper */}
                            <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(item)}
                                  title="Hapus dari keranjang"
                                  aria-label={`Hapus ${item.title}`}
                                  className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer text-[11px] font-medium"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Hapus</span>
                                </button>

                                {selectedItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleCheckoutItem(item)}
                                    className="hidden sm:inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11px] font-bold text-[#00AA5B] hover:bg-[#00AA5B]/10 transition-colors cursor-pointer"
                                  >
                                    <span>Beli ini saja</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                )}
                              </div>

                              {/* Quantity Stepper */}
                              <div className="inline-flex items-center border border-slate-200 dark:border-neutral-700 rounded-xl p-0.5 bg-white dark:bg-[#0F0F0F]">
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.key, item.quantity - 1)}
                                  disabled={item.quantity <= 1}
                                  aria-label="Kurangi jumlah"
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800 disabled:opacity-30 cursor-pointer transition-colors"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-9 text-center text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.key, item.quantity + 1)}
                                  disabled={item.quantity >= maxQty}
                                  aria-label="Tambah jumlah"
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#00AA5B] hover:bg-[#00AA5B]/10 disabled:opacity-30 cursor-pointer transition-colors"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>

            {/* Right Column: Sticky Order Summary (Desktop) */}
            <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-24 space-y-3">
              <div className="rounded-2xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800 p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Ringkasan Belanja
                </h2>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between text-slate-600 dark:text-neutral-400">
                    <span>Total Harga ({selectedQuantity} barang)</span>
                    <span className="font-semibold text-slate-900 dark:text-white tabular-nums notranslate">
                      {formatPrice(selectedOriginalTotal)}
                    </span>
                  </div>

                  {selectedSavings > 0 && (
                    <div className="flex items-center justify-between text-slate-600 dark:text-neutral-400">
                      <span>Total Diskon</span>
                      <span className="font-bold text-[#FF385C] tabular-nums notranslate">
                        -{formatPrice(selectedSavings)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-dashed border-slate-200 dark:border-neutral-700 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    Total Tagihan
                  </span>
                  <span className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums notranslate">
                    {formatPrice(selectedSubtotal)}
                  </span>
                </div>

                {selectedItems.length > 1 && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Checkout produk digital diproses per item agar pengiriman lisensi &amp; garansi akurat.
                    </span>
                  </div>
                )}

                <Button
                  type="button"
                  onClick={handlePrimaryCheckout}
                  disabled={selectedItems.length === 0}
                  className="w-full h-11 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold text-sm shadow-none disabled:opacity-50 cursor-pointer"
                >
                  Checkout ({selectedItems.length})
                </Button>

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-neutral-400 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                  <span>Proteksi Escrow MarketPointID</span>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* Lazy-loaded Recommended & Sponsored Products Section */}
        <section className="pt-8 sm:pt-10 pb-6">
          <LazyViewportSection rootMargin="0px" skeletonCount={6}>
            <CartRecommendedGrid cartProductIds={items.map((i) => String(i.productId))} />
          </LazyViewportSection>
        </section>
      </main>

      {/* Mobile Fixed Bottom Checkout Bar */}
      {ready && items.length > 0 && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#0F0F0F] border-t border-slate-200 dark:border-neutral-800 px-3.5 py-2.5 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
          <div className="max-w-screen-xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CartCheckbox
                checked={allSelected}
                onClick={() => toggleSelectAll(!allSelected)}
                ariaLabel="Pilih semua"
              />
              <div className="min-w-0">
                <p className="text-[10.5px] font-medium text-slate-500 dark:text-neutral-400 leading-none">
                  Total
                </p>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums truncate mt-0.5 notranslate">
                  {formatPrice(selectedSubtotal)}
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={handlePrimaryCheckout}
              disabled={selectedItems.length === 0}
              className="h-10 px-5 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white font-bold text-xs sm:text-sm shrink-0 disabled:opacity-50 cursor-pointer"
            >
              Beli ({selectedItems.length})
            </Button>
          </div>
        </div>
      )}

      {/* Desktop Footer */}
      <div className="hidden md:block">
        <MarketFooter />
      </div>

      {/* Confirm Bulk Delete Dialog */}
      <Dialog open={confirmDeleteSelected} onOpenChange={setConfirmDeleteSelected}>
        <DialogContent className="w-[calc(100%-24px)] max-w-sm rounded-2xl p-5 bg-white dark:bg-[#141414] border border-slate-200 dark:border-neutral-800">
          <DialogHeader className="space-y-1.5 text-left">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
              Hapus {selectedItems.length} Produk?
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
              Produk yang Anda centang akan dihapus permanen dari keranjang belanja.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-row justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmDeleteSelected(false)}
              className="h-9 rounded-xl text-xs font-semibold border-slate-200 dark:border-neutral-700 cursor-pointer"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleConfirmDeleteBulk}
              className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
