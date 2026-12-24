"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Store, ShoppingBag, ChevronRight, Star, Receipt } from "lucide-react";
import { useCurrency } from "@/lib/locale-currency";
import { cn } from "@/lib/utils";
import type { LinkPreviewResponse } from "@/app/api/link-preview/route";

const URL_REGEX = /(https?:\/\/[^\s<>"']+)/gi;

const RESERVED_SLUGS = new Set([
  "api",
  "admin",
  "login",
  "register",
  "checkout",
  "cart",
  "products",
  "topup",
  "transactions",
  "wallet",
  "chat",
  "deals",
  "official",
  "promo",
  "profile",
  "settings",
  "my-shop",
  "dashboard",
  "inbox",
  "wishlist",
  "favorites",
  "about",
  "support",
  "terms",
  "privacy",
  "rekber",
  "blog",
  "email",
  "seller-edu",
  "search",
  "docs",
  "updates",
  "assets",
]);

const clientPreviewCache = new Map<string, LinkPreviewResponse | null>();
const inFlightRequests = new Map<string, Promise<LinkPreviewResponse | null>>();

function extractInternalPreviewPath(rawUrl: string): string | null {
  try {
    const cleaned = rawUrl.replace(/[),.;!?]+$/, "");
    const parsed = new URL(cleaned);
    const host = parsed.hostname.toLowerCase();
    const currentHost =
      typeof window !== "undefined" ? window.location.hostname.toLowerCase() : "";

    const isMarketPointHost =
      host === currentHost ||
      host === "marketpoint.id" ||
      host === "www.marketpoint.id" ||
      host.endsWith(".marketpoint.id") ||
      host === "localhost" ||
      host === "127.0.0.1";

    if (!isMarketPointHost) return null;

    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length === 0 || segments.length > 2) return null;

    const first = segments[0].toLowerCase();
    if (segments.length === 2 && (first === "products" || first === "transactions")) {
      return parsed.pathname;
    }
    if (!RESERVED_SLUGS.has(first)) {
      return parsed.pathname;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchLinkPreview(path: string): Promise<LinkPreviewResponse | null> {
  if (clientPreviewCache.has(path)) {
    return clientPreviewCache.get(path) ?? null;
  }
  const existing = inFlightRequests.get(path);
  if (existing) return existing;

  const promise = fetch(`/api/link-preview?url=${encodeURIComponent(path)}`)
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => {
      const data: LinkPreviewResponse | null = json?.preview ?? null;
      clientPreviewCache.set(path, data);
      return data;
    })
    .catch(() => {
      clientPreviewCache.set(path, null);
      return null;
    })
    .finally(() => {
      inFlightRequests.delete(path);
    });

  inFlightRequests.set(path, promise);
  return promise;
}

function humanizeSlug(slug: string): string {
  return decodeURIComponent(slug || "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/**
 * Formats raw MarketPointID product/shop URLs into clean readable labels
 * for chat list previews and reply quotes (e.g. "📦 Source Code Telegram Bot").
 */
export function formatChatPreviewText(text: string | undefined | null): string {
  if (!text) return "";
  return text.replace(URL_REGEX, (raw) => {
    const cleaned = raw.replace(/[),.;!?]+$/, "");
    const trailing = raw.slice(cleaned.length);
    const path = extractInternalPreviewPath(cleaned);
    if (!path) return raw;

    const cached = clientPreviewCache.get(path);
    if (cached) {
      const prefix =
        cached.type === "product" ? "📦 " : cached.type === "transaction" ? "🧾 " : "🏪 ";
      return `${prefix}${cached.invoiceNumber ? `${cached.invoiceNumber} · ` : ""}${cached.title}${trailing}`;
    }

    const segments = path.split("/").filter(Boolean);
    if (segments.length === 2) {
      const first = segments[0].toLowerCase();
      if (first === "transactions") {
        return `🧾 Transaksi ${decodeURIComponent(segments[1])}${trailing}`;
      }
      const label =
        first === "products" ? "Produk MarketPointID" : humanizeSlug(segments[1]);
      return `📦 ${label}${trailing}`;
    }
    if (segments.length === 1) {
      return `🏪 ${humanizeSlug(segments[0])}${trailing}`;
    }
    return raw;
  });
}

/**
 * Renders a compact single-line preview with real product thumbnail / shop logo
 * instead of raw URLs or emojis — for chat lists, reply quotes, and reply bars.
 */
export function ChatPreviewSnippet({
  text,
  fallback = "",
  className,
}: {
  text?: string | null;
  fallback?: string;
  className?: string;
}) {
  const raw = text || "";

  const { previewPath, matchedUrl, kindGuess, fallbackLabel } = useMemo(() => {
    let path: string | null = null;
    let url: string | null = null;
    for (const match of raw.matchAll(URL_REGEX)) {
      const cleaned = match[0].replace(/[),.;!?]+$/, "");
      const candidate = extractInternalPreviewPath(cleaned);
      if (candidate) {
        path = candidate;
        url = cleaned;
        break;
      }
    }
    if (!path) {
      return {
        previewPath: null,
        matchedUrl: null,
        kindGuess: "product" as "product" | "shop" | "transaction",
        fallbackLabel: "",
      };
    }
    const segments = path.split("/").filter(Boolean);
    const first = (segments[0] || "").toLowerCase();
    const kind: "product" | "shop" | "transaction" =
      segments.length === 1
        ? "shop"
        : first === "transactions"
        ? "transaction"
        : "product";
    const label =
      kind === "transaction"
        ? `Transaksi ${decodeURIComponent(segments[1] || "")}`
        : kind === "product"
        ? first === "products"
          ? "Produk MarketPointID"
          : humanizeSlug(segments[1] || "")
        : humanizeSlug(segments[0] || "");
    return { previewPath: path, matchedUrl: url, kindGuess: kind, fallbackLabel: label };
  }, [raw]);

  const [preview, setPreview] = useState<LinkPreviewResponse | null>(() =>
    previewPath && clientPreviewCache.has(previewPath)
      ? clientPreviewCache.get(previewPath) ?? null
      : null
  );

  useEffect(() => {
    if (!previewPath) {
      setPreview(null);
      return;
    }
    if (clientPreviewCache.has(previewPath)) {
      setPreview(clientPreviewCache.get(previewPath) ?? null);
      return;
    }
    let cancelled = false;
    fetchLinkPreview(previewPath).then((data) => {
      if (!cancelled) setPreview(data);
    });
    return () => {
      cancelled = true;
    };
  }, [previewPath]);

  if (!raw) {
    return <span className={cn("truncate", className)}>{fallback}</span>;
  }

  if (!previewPath || !matchedUrl) {
    return <span className={cn("truncate", className)}>{raw}</span>;
  }

  const label =
    preview?.type === "transaction"
      ? `${preview.invoiceNumber || "Transaksi"} · ${preview.title}`
      : preview?.title || fallbackLabel;
  const remaining = raw.replace(matchedUrl, "").trim();
  const displayText = remaining ? `${label} · ${remaining}` : label;
  const kind = preview ? preview.type : kindGuess;

  return (
    <span className={cn("inline-flex items-center gap-1.5 min-w-0 max-w-full align-middle", className)}>
      {preview?.image ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={preview.image}
          alt={label}
          className={cn(
            "w-4 h-4 object-cover shrink-0 ring-1 ring-black/10 dark:ring-white/15",
            kind === "shop" ? "rounded-full" : "rounded-[4px]"
          )}
        />
      ) : kind === "shop" ? (
        <Store className="w-3.5 h-3.5 shrink-0 opacity-80" />
      ) : kind === "transaction" ? (
        <Receipt className="w-3.5 h-3.5 shrink-0 opacity-80" />
      ) : (
        <ShoppingBag className="w-3.5 h-3.5 shrink-0 opacity-80" />
      )}
      <span className="truncate">{displayText}</span>
    </span>
  );
}

interface ChatRichMessageProps {
  text: string;
  isOutgoing?: boolean;
}

export function ChatRichMessage({ text, isOutgoing = false }: ChatRichMessageProps) {
  const { formatPrice } = useCurrency();

  const { parts, previewPath, previewRawUrl } = useMemo(() => {
    const tokens: Array<{ type: "text" | "url"; value: string }> = [];
    let lastIndex = 0;
    let firstInternalPath: string | null = null;
    let firstMatchedUrl: string | null = null;

    for (const match of text.matchAll(URL_REGEX)) {
      const raw = match[0];
      const index = match.index ?? 0;
      if (index > lastIndex) {
        tokens.push({ type: "text", value: text.slice(lastIndex, index) });
      }
      const cleaned = raw.replace(/[),.;!?]+$/, "");
      const trailing = raw.slice(cleaned.length);
      tokens.push({ type: "url", value: cleaned });
      if (trailing) {
        tokens.push({ type: "text", value: trailing });
      }
      if (!firstInternalPath) {
        const candidate = extractInternalPreviewPath(cleaned);
        if (candidate) {
          firstInternalPath = candidate;
          firstMatchedUrl = cleaned;
        }
      }
      lastIndex = index + raw.length;
    }

    if (lastIndex < text.length) {
      tokens.push({ type: "text", value: text.slice(lastIndex) });
    }

    return {
      parts: tokens,
      previewPath: firstInternalPath,
      previewRawUrl: firstMatchedUrl,
    };
  }, [text]);

  const [preview, setPreview] = useState<LinkPreviewResponse | null>(() =>
    previewPath && clientPreviewCache.has(previewPath)
      ? clientPreviewCache.get(previewPath) ?? null
      : null
  );

  useEffect(() => {
    if (!previewPath) {
      setPreview(null);
      return;
    }
    if (clientPreviewCache.has(previewPath)) {
      setPreview(clientPreviewCache.get(previewPath) ?? null);
      return;
    }
    let cancelled = false;
    fetchLinkPreview(previewPath).then((data) => {
      if (!cancelled) setPreview(data);
    });
    return () => {
      cancelled = true;
    };
  }, [previewPath]);

  // When preview card is rendered, strip out the raw previewed URL and trim leading/trailing blank lines
  const visibleParts = useMemo(() => {
    if (!preview || !previewRawUrl) return parts;
    let removedOnce = false;
    const filtered = parts
      .filter((part) => {
        if (!removedOnce && part.type === "url" && part.value === previewRawUrl) {
          removedOnce = true;
          return false;
        }
        return true;
      })
      .map((part) => ({ ...part }));

    // Trim leading whitespace/newlines left behind by removing the URL
    while (filtered.length > 0 && filtered[0].type === "text") {
      filtered[0].value = filtered[0].value.replace(/^\s+/, "");
      if (filtered[0].value.length === 0) filtered.shift();
      else break;
    }

    // Trim trailing whitespace/newlines left behind by removing the URL
    while (filtered.length > 0 && filtered[filtered.length - 1].type === "text") {
      filtered[filtered.length - 1].value = filtered[filtered.length - 1].value.replace(/\s+$/, "");
      if (filtered[filtered.length - 1].value.length === 0) filtered.pop();
      else break;
    }

    return filtered;
  }, [parts, preview, previewRawUrl]);

  const discountPct =
    preview?.type === "product" &&
    typeof preview.price === "number" &&
    preview.originalPrice &&
    preview.originalPrice > preview.price
      ? Math.round(((preview.originalPrice - preview.price) / preview.originalPrice) * 100)
      : 0;

  const hasCaptionText = visibleParts.length > 0;

  return (
    <div className={cn(hasCaptionText && preview && "space-y-2")}>
      {/* Single-card when URL-only; full-bleed top card (flat bottom) when accompanied by caption text */}
      {preview && (
        <Link
          href={preview.url}
          className={cn(
            "group/card block max-w-none text-left transition-all",
            hasCaptionText
              ? cn(
                  "-mx-3.5 -mt-2 w-[calc(100%+1.75rem)] min-w-[264px] sm:min-w-[296px] rounded-t-2xl rounded-b-none overflow-hidden border-b",
                  isOutgoing
                    ? "bg-black/15 hover:bg-black/20 border-white/20 text-white"
                    : "bg-slate-50 dark:bg-[#141414] hover:bg-slate-100/80 dark:hover:bg-[#181818] border-slate-200/90 dark:border-neutral-800 text-slate-900 dark:text-white"
                )
              : cn(
                  "w-[236px] sm:w-[268px] max-w-full",
                  isOutgoing ? "text-white" : "text-slate-900 dark:text-white"
                )
          )}
        >
          {/* Card Main Content */}
          <div className={cn("flex items-center gap-3", hasCaptionText ? "px-3.5 py-2.5" : "py-0.5")}>
            {/* Thumbnail / Logo */}
            <div
              className={cn(
                "shrink-0 overflow-hidden flex items-center justify-center",
                preview.type === "shop"
                  ? cn(
                      "w-12 h-12 rounded-full ring-1 ring-black/10 dark:ring-white/15",
                      preview.image ? "bg-transparent" : "bg-[#00AA5B]/15"
                    )
                  : cn(
                      "w-16 h-16 rounded-xl ring-1 ring-black/10 dark:ring-white/15",
                      preview.image ? "bg-transparent" : "bg-slate-100 dark:bg-neutral-800"
                    )
              )}
            >
              {preview.image ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={preview.image}
                  alt={preview.title}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover/card:scale-105"
                />
              ) : preview.type === "shop" ? (
                <Store className={cn("w-5 h-5", isOutgoing ? "text-white" : "text-[#00AA5B]")} />
              ) : preview.type === "transaction" ? (
                <Receipt className={cn("w-5 h-5", isOutgoing ? "text-white" : "text-[#00AA5B]")} />
              ) : (
                <ShoppingBag className={cn("w-5 h-5", isOutgoing ? "text-white" : "text-[#00AA5B]")} />
              )}
            </div>

            {/* Metadata */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={cn(
                    "inline-flex items-center px-1.5 py-[2px] rounded-md text-[9.5px] font-bold uppercase tracking-wide leading-none",
                    isOutgoing
                      ? "bg-white/20 text-white"
                      : "bg-[#00AA5B]/10 text-[#00AA5B]"
                  )}
                >
                  {preview.type === "product"
                    ? "Produk"
                    : preview.type === "transaction"
                    ? "Transaksi"
                    : "Toko"}
                </span>
                {preview.type === "transaction" && preview.txStatus && (() => {
                  const st = preview.txStatus.toUpperCase();
                  const isPaid = ["PAID", "SETTLED", "COMPLETED", "SUCCESS", "DELIVERED"].includes(st);
                  const isPending = st === "PENDING";
                  const labelText = isPaid
                    ? "Selesai"
                    : isPending
                    ? "Menunggu"
                    : st === "EXPIRED"
                    ? "Kedaluwarsa"
                    : "Dibatalkan";
                  return (
                    <span
                      className={cn(
                        "inline-flex items-center px-1.5 py-[2px] rounded-md text-[9.5px] font-bold leading-none",
                        isOutgoing
                          ? "bg-black/20 text-white"
                          : isPaid
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : isPending
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                      )}
                    >
                      {labelText}
                    </span>
                  );
                })()}
                {preview.type === "shop" && preview.isOfficial && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src="/assets/badge/officials.png"
                    alt="Official"
                    className="w-3.5 h-3.5 object-contain shrink-0"
                  />
                )}
                {preview.type === "shop" && !preview.isOfficial && preview.isVerified && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src="/assets/badge/verified.png?v=3"
                    alt="Verified"
                    className="w-3.5 h-3.5 object-contain shrink-0"
                  />
                )}
              </div>

              <p className="text-[12.5px] font-bold leading-snug line-clamp-2 mt-1">
                {preview.title}
              </p>

              {preview.type === "product" && typeof preview.price === "number" ? (
                <div className="flex items-center gap-1.5 mt-1 flex-wrap notranslate">
                  <span
                    className={cn(
                      "text-[13px] font-extrabold tabular-nums leading-none",
                      isOutgoing ? "text-white" : "text-[#00AA5B]"
                    )}
                  >
                    {formatPrice(preview.price)}
                  </span>
                  {discountPct > 0 && preview.originalPrice && (
                    <>
                      <span
                        className={cn(
                          "text-[10px] line-through tabular-nums leading-none",
                          isOutgoing ? "text-white/65" : "text-slate-400 dark:text-neutral-500"
                        )}
                      >
                        {formatPrice(preview.originalPrice)}
                      </span>
                      <span
                        className={cn(
                          "text-[9.5px] font-bold px-1 py-0.5 rounded leading-none",
                          isOutgoing
                            ? "bg-white/20 text-white"
                            : "bg-rose-500/10 text-rose-500"
                        )}
                      >
                        -{discountPct}%
                      </span>
                    </>
                  )}
                </div>
              ) : preview.type === "shop" ? (
                <div
                  className={cn(
                    "flex items-center gap-1.5 mt-1.5 text-[11px] font-medium leading-none",
                    isOutgoing ? "text-white/90" : "text-slate-600 dark:text-neutral-300"
                  )}
                >
                  <span className="inline-flex items-center gap-1">
                    <Star
                      className={cn(
                        "w-3 h-3 shrink-0",
                        (preview.ratingAvg || 0) > 0
                          ? "text-[#FFC400] fill-[#FFC400]"
                          : isOutgoing
                          ? "text-white/50 fill-white/30"
                          : "text-slate-300 fill-slate-200 dark:text-neutral-600 dark:fill-neutral-700"
                      )}
                    />
                    <span className="tabular-nums font-semibold">
                      {(preview.ratingAvg || 0) > 0 ? Number(preview.ratingAvg).toFixed(1) : "0.0"}
                    </span>
                  </span>
                  <span className="opacity-45">•</span>
                  <span className="tabular-nums">
                    {(preview.totalSold || 0).toLocaleString("id-ID")} terjual
                  </span>
                </div>
              ) : preview.type === "transaction" && typeof preview.price === "number" ? (
                <div className="flex items-center gap-1.5 mt-1 flex-wrap notranslate">
                  <span
                    className={cn(
                      "text-[13px] font-extrabold tabular-nums leading-none",
                      isOutgoing ? "text-white" : "text-[#00AA5B]"
                    )}
                  >
                    {formatPrice(preview.price)}
                  </span>
                  {(preview.quantity || 1) > 1 && (
                    <span
                      className={cn(
                        "text-[10.5px] font-medium leading-none",
                        isOutgoing ? "text-white/75" : "text-slate-500 dark:text-neutral-400"
                      )}
                    >
                      × {preview.quantity}
                    </span>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Card Footer Divider */}
          <div
            className={cn(
              "border-t flex items-center justify-between gap-2 text-[11px]",
              hasCaptionText
                ? cn(
                    "px-3.5 py-1.5",
                    isOutgoing
                      ? "border-white/15 bg-black/10 text-white/95"
                      : "border-slate-200/80 dark:border-neutral-800 bg-white/70 dark:bg-[#1A1A1A] text-slate-600 dark:text-neutral-300"
                  )
                : cn(
                    "mt-2 pt-2",
                    isOutgoing
                      ? "border-white/20 text-white/95"
                      : "border-slate-200/80 dark:border-neutral-800 text-slate-600 dark:text-neutral-300"
                  )
            )}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0 font-medium">
              {preview.type === "product" ? (
                <>
                  {preview.shopLogo ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={preview.shopLogo}
                      alt={preview.shopName || "Toko"}
                      className="w-4 h-4 rounded-full object-cover shrink-0 ring-1 ring-black/10 dark:ring-white/15"
                    />
                  ) : (
                    <Store className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  )}
                  <span className="truncate">{preview.shopName || "MarketPointID"}</span>
                  {preview.isVerified && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src="/assets/badge/verified.png?v=3"
                      alt="Verified"
                      className="w-3.5 h-3.5 object-contain shrink-0"
                    />
                  )}
                  {preview.isOfficial && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src="/assets/badge/officials.png"
                      alt="Official"
                      className="w-3.5 h-3.5 object-contain shrink-0"
                    />
                  )}
                </>
              ) : preview.type === "transaction" ? (
                <>
                  <Receipt className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="truncate font-mono text-[10.5px]">
                    {preview.invoiceNumber || "Invoice"}
                  </span>
                </>
              ) : (
                <>
                  <Store className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span className="truncate">MarketPointID</span>
                </>
              )}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-semibold shrink-0",
                isOutgoing ? "text-white" : "text-[#00AA5B]"
              )}
            >
              <span>
                {preview.type === "product"
                  ? "Lihat Produk"
                  : preview.type === "transaction"
                  ? "Lihat Transaksi"
                  : "Kunjungi Toko"}
              </span>
              <ChevronRight className="w-3 h-3 transition-transform group-hover/card:translate-x-0.5" />
            </span>
          </div>
        </Link>
      )}

      {/* Remaining message text (hidden if message was only the previewed URL) */}
      {hasCaptionText && (
        <div className="break-words whitespace-pre-wrap">
          {visibleParts.map((part, idx) =>
            part.type === "url" ? (
              <a
                key={idx}
                href={part.value}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "underline underline-offset-2 break-all",
                  isOutgoing
                    ? "text-white hover:text-white/85"
                    : "text-[#00AA5B] hover:text-[#00944F]"
                )}
              >
                {part.value}
              </a>
            ) : (
              <React.Fragment key={idx}>{part.value}</React.Fragment>
            )
          )}
        </div>
      )}
    </div>
  );
}
