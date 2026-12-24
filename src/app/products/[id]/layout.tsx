import type { Metadata } from "next";
import React from "react";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { ShopHeader } from "@/components/shop-header";
import { getProductById } from "@/lib/database/product";
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_OG_IMAGE_URL,
  DEFAULT_OG_IMAGES,
  buildWhatsAppSafeOgImageUrl,
} from "@/lib/seo";

function stripHtmlToPlainText(html: string = "", maxLen = 158): string {
  const clean = html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

function toAbsoluteImageUrl(rawUrl?: string): string {
  const target = rawUrl?.trim() || DEFAULT_OG_IMAGE_URL;
  if (target.startsWith("http://") || target.startsWith("https://")) {
    return target;
  }
  return `${SITE_URL}${target.startsWith("/") ? "" : "/"}${target}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;

  let product: Awaited<ReturnType<typeof getProductById>> = null;
  try {
    product = await getProductById(id);
  } catch {
    product = null;
  }

  if (!product) {
    const fallbackTitle = decodeURIComponent(id || "Produk Digital")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      title: {
        absolute: `${fallbackTitle} | ${SITE_NAME}`,
      },
      alternates: {
        canonical: `${SITE_URL}/products/${id}`,
      },
      openGraph: {
        title: `${fallbackTitle} | ${SITE_NAME}`,
        siteName: SITE_NAME,
        url: `${SITE_URL}/products/${id}`,
        type: "website",
        locale: "id_ID",
        images: DEFAULT_OG_IMAGES,
      },
    };
  }

  const activePrice =
    product.discountPrice && product.discountPrice > 0 && product.discountPrice < product.price
      ? product.discountPrice
      : product.price;
  const formattedPrice = `Rp${Number(activePrice || 0).toLocaleString("id-ID")}`;

  const pageTitle = `Jual ${product.title} (${formattedPrice}) | ${SITE_NAME}`;
  const rawDesc =
    product.shortDescription ||
    product.description ||
    `Beli ${product.title} harga ${formattedPrice} di ${SITE_NAME}. Produk digital original dengan pengiriman instan & proteksi escrow.`;
  const pageDescription = stripHtmlToPlainText(rawDesc, 158);
  const canonicalUrl = `${SITE_URL}/products/${product.slug || product.id}`;

  const primaryImage =
    product.images?.find((img) => img.isPrimary)?.imageUrl ||
    product.images?.[0]?.imageUrl ||
    DEFAULT_OG_IMAGE_URL;
  const ogImageUrl = buildWhatsAppSafeOgImageUrl(primaryImage);

  return {
    title: {
      absolute: pageTitle,
    },
    description: pageDescription,
    keywords: [
      product.title,
      `jual ${product.title}`,
      `beli ${product.title}`,
      product.categoryName || "produk digital",
      SITE_NAME,
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${product.title} (${formattedPrice}) | ${SITE_NAME}`,
      description: pageDescription,
      url: canonicalUrl,
      siteName: SITE_NAME,
      locale: "id_ID",
      type: "website",
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          width: 640,
          height: 640,
          alt: product.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.title} (${formattedPrice}) | ${SITE_NAME}`,
      description: pageDescription,
      images: [ogImageUrl],
    },
  };
}

export default async function ProductDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let product: Awaited<ReturnType<typeof getProductById>> = null;
  try {
    product = await getProductById(id);
  } catch {
    product = null;
  }

  let productJsonLd: Record<string, any> | null = null;
  if (product) {
    const activePrice =
      product.discountPrice && product.discountPrice > 0 && product.discountPrice < product.price
        ? product.discountPrice
        : product.price;
    const canonicalUrl = `${SITE_URL}/products/${product.slug || product.id}`;
    const primaryImage = toAbsoluteImageUrl(
      product.images?.find((img) => img.isPrimary)?.imageUrl ||
        product.images?.[0]?.imageUrl
    );
    const isAvailable =
      product.stockType === "REUSABLE" || Number(product.stockCount || 0) > 0;

    productJsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Product",
          name: product.title,
          description: stripHtmlToPlainText(
            product.shortDescription || product.description || product.title,
            300
          ),
          image: [primaryImage],
          sku: product.id,
          category: product.categoryName || "Produk Digital",
          brand: {
            "@type": "Brand",
            name: SITE_NAME,
          },
          offers: {
            "@type": "Offer",
            url: canonicalUrl,
            priceCurrency: "IDR",
            price: Number(activePrice || 0),
            availability: isAvailable
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
            seller: {
              "@type": "Organization",
              name: SITE_NAME,
            },
          },
          ...(product.ratingCount > 0 && product.ratingAvg > 0
            ? {
                aggregateRating: {
                  "@type": "AggregateRating",
                  ratingValue: Number(product.ratingAvg).toFixed(1),
                  reviewCount: Number(product.ratingCount),
                },
              }
            : {}),
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Beranda",
              item: `${SITE_URL}/`,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: product.categoryName || "Produk Digital",
              item: `${SITE_URL}/`,
            },
            {
              "@type": "ListItem",
              position: 3,
              name: product.title,
              item: canonicalUrl,
            },
          ],
        },
      ],
    };
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-body text-[#212121]">
      {productJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
        />
      )}
      <div className="hidden lg:block">
        <MarketHeader />
      </div>
      <div className="lg:hidden">
        <ShopHeader />
      </div>
      <div className="flex-1">
        {children}
      </div>
      <div className="hidden lg:block">
        <MarketFooter />
      </div>
    </div>
  );
}
