import type { Metadata } from "next";
import React from "react";
import { getProductById } from "@/lib/database/product";
import { getShopByIdOrSlug } from "@/lib/database/shop-db";
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_OG_IMAGE_URL,
  DEFAULT_OG_IMAGES,
  buildWhatsAppSafeOgImageUrl,
} from "@/lib/seo";

const RESERVED_PREFIXES = new Set([
  "admin",
  "api",
  "topup",
  "my-shop",
  "products",
  "search",
  "settings",
  "profile",
  "wallet",
  "terms",
  "privacy",
  "login",
  "register",
  "checkout",
  "assets",
  "favicon.ico",
]);

function formatSlugLabel(slug: string): string {
  return decodeURIComponent(slug || "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

async function resolveShopDisplayName(
  shopId?: string | null,
  slug?: string
): Promise<string> {
  try {
    const shop = await getShopByIdOrSlug(shopId || slug || "");
    if (shop?.name && shop.name.trim()) return shop.name.trim();
  } catch {
    // Fallback to formatted slug
  }
  return formatSlugLabel(slug || "");
}

function stripHtmlToPlainText(html: string = "", maxLen = 158): string {
  const clean = html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; productSlug: string }>;
}): Promise<Metadata> {
  const { slug, productSlug } = await params;
  const cleanShopSlug = (slug || "").toLowerCase();

  if (RESERVED_PREFIXES.has(cleanShopSlug)) {
    return {
      title: "Halaman Tidak Ditemukan",
      robots: { index: false, follow: false },
    };
  }

  let product: Awaited<ReturnType<typeof getProductById>> = null;
  try {
    product = await getProductById(productSlug);
  } catch {
    product = null;
  }

  const shopLabel = await resolveShopDisplayName(product?.shopId, slug);

  if (!product) {
    const fallbackTitle = formatSlugLabel(productSlug);
    return {
      title: {
        absolute: `${fallbackTitle} - ${shopLabel} | ${SITE_NAME}`,
      },
      alternates: {
        canonical: `${SITE_URL}/${slug}/${productSlug}`,
      },
      openGraph: {
        title: `${fallbackTitle} - ${shopLabel} | ${SITE_NAME}`,
        siteName: SITE_NAME,
        url: `${SITE_URL}/${slug}/${productSlug}`,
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

  const pageTitle = `Jual ${product.title} - ${shopLabel} | ${SITE_NAME}`;
  const rawDesc =
    product.shortDescription ||
    product.description ||
    `Beli ${product.title} harga ${formattedPrice} dari ${shopLabel} di ${SITE_NAME}. Transaksi instan & aman dengan proteksi escrow.`;
  const pageDescription = stripHtmlToPlainText(rawDesc, 158);
  const canonicalUrl = `${SITE_URL}/${slug}/${product.slug || productSlug}`;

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
      shopLabel,
      SITE_NAME,
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${product.title} (${formattedPrice}) - ${shopLabel}`,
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

export default async function ShopProductLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string; productSlug: string }>;
}) {
  const { slug, productSlug } = await params;
  let product: Awaited<ReturnType<typeof getProductById>> = null;
  try {
    if (!RESERVED_PREFIXES.has((slug || "").toLowerCase())) {
      product = await getProductById(productSlug);
    }
  } catch {
    product = null;
  }

  const shopLabel = await resolveShopDisplayName(product?.shopId, slug);
  let productJsonLd: Record<string, any> | null = null;

  if (product) {
    const activePrice =
      product.discountPrice && product.discountPrice > 0 && product.discountPrice < product.price
        ? product.discountPrice
        : product.price;
    const canonicalUrl = `${SITE_URL}/${slug}/${product.slug || productSlug}`;
    const primaryImage =
      product.images?.find((img) => img.isPrimary)?.imageUrl ||
      product.images?.[0]?.imageUrl ||
      DEFAULT_OG_IMAGE_URL;
    const absolutePrimaryImage = primaryImage.startsWith("http")
      ? primaryImage
      : `${SITE_URL}${primaryImage.startsWith("/") ? "" : "/"}${primaryImage}`;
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
          image: [absolutePrimaryImage],
          sku: product.id,
          category: product.categoryName || "Produk Digital",
          brand: {
            "@type": "Brand",
            name: shopLabel || SITE_NAME,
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
              name: shopLabel || SITE_NAME,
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
              name: shopLabel || "Toko",
              item: `${SITE_URL}/${slug}`,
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
    <>
      {productJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
        />
      )}
      {children}
    </>
  );
}
