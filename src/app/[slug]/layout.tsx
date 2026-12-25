import type { Metadata } from "next";
import React from "react";
import { notFound } from "next/navigation";
import { getShopByIdOrSlug } from "@/lib/database/shop-db";
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_OG_IMAGES,
  DEFAULT_OG_IMAGE_URL,
  buildWhatsAppSafeOgImageUrl,
} from "@/lib/seo";

const RESERVED_SLUGS = new Set([
  "api",
  "admin",
  "login",
  "register",
  "checkout",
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
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "manifest.webmanifest",
]);

interface ShopSeoMeta {
  name?: string;
  slug?: string;
  description?: string;
  logoUrl?: string;
}

function stripHtml(html: string = "", maxLen = 158): string {
  const clean = html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

function toAbsoluteUrl(url?: string): string {
  if (!url) return DEFAULT_OG_IMAGE_URL;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return `${SITE_URL}${trimmed}`;
  return DEFAULT_OG_IMAGE_URL;
}

async function findShopBySlugServer(slug: string): Promise<ShopSeoMeta | null> {
  const cleanSlug = decodeURIComponent(slug || "").trim();
  if (!cleanSlug || RESERVED_SLUGS.has(cleanSlug.toLowerCase())) {
    return null;
  }

  try {
    const shop = await getShopByIdOrSlug(cleanSlug);
    if (!shop) return null;
    return {
      slug: shop.slug || cleanSlug,
      name: shop.name || undefined,
      description: shop.description || undefined,
      logoUrl: shop.logoUrl || undefined,
    };
  } catch {
    return { slug: cleanSlug };
  }
}

function formatSlugLabel(slug: string): string {
  return decodeURIComponent(slug || "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const shop = await findShopBySlugServer(slug);

  if (!shop) {
    return {
      title: {
        absolute: `404 - Halaman Tidak Ditemukan | ${SITE_NAME}`,
      },
      robots: { index: false, follow: false },
    };
  }

  const shopLabel = shop.name || formatSlugLabel(slug) || "Toko";
  const canonicalUrl = `${SITE_URL}/${slug}`;
  const ogImageUrl = buildWhatsAppSafeOgImageUrl(shop.logoUrl);
  const seoDescription = shop.description
    ? stripHtml(shop.description, 158)
    : `Belanja produk digital original, lisensi resmi, dan layanan instan dari ${shopLabel} di ${SITE_NAME} dengan proteksi transaksi escrow.`;

  const ogImages = shop.logoUrl
    ? [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          width: 640,
          height: 640,
          alt: `Logo ${shopLabel}`,
        },
      ]
    : DEFAULT_OG_IMAGES;

  return {
    title: {
      absolute: `${shopLabel} - Toko Produk Digital | ${SITE_NAME}`,
    },
    description: seoDescription,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${shopLabel} | ${SITE_NAME}`,
      description: seoDescription,
      url: canonicalUrl,
      siteName: SITE_NAME,
      locale: "id_ID",
      type: "website",
      images: ogImages,
    },
    twitter: {
      card: "summary",
      title: `${shopLabel} | ${SITE_NAME}`,
      description: seoDescription,
      images: [ogImageUrl],
    },
  };
}

export default async function ShopLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const shop = await findShopBySlugServer(slug);

  if (!shop) {
    notFound();
  }

  const shopLabel = shop.name || formatSlugLabel(slug) || "Toko";
  const canonicalUrl = `${SITE_URL}/${slug}`;
  const logoUrl = toAbsoluteUrl(shop.logoUrl);
  const description = shop.description
    ? stripHtml(shop.description, 180)
    : `Etalase resmi ${shopLabel} di ${SITE_NAME}.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Store",
        name: shopLabel,
        url: canonicalUrl,
        image: logoUrl,
        logo: logoUrl,
        description,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: SITE_NAME,
            item: SITE_URL,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: shopLabel,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {children}
    </>
  );
}
