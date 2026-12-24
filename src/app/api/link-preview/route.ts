import { NextRequest, NextResponse } from "next/server";
import { getProductById } from "@/lib/database/product";
import { query as pgQuery } from "@/lib/database/db";
import { firebaseConfig } from "@/firebase/config";

export interface LinkPreviewResponse {
  type: "product" | "shop" | "transaction";
  title: string;
  description?: string;
  image?: string;
  price?: number;
  originalPrice?: number;
  shopName?: string;
  shopLogo?: string;
  isOfficial?: boolean;
  isVerified?: boolean;
  ratingAvg?: number;
  totalReviews?: number;
  totalSold?: number;
  invoiceNumber?: string;
  txStatus?: string;
  quantity?: number;
  variant?: string;
  url: string;
}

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
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
]);

const previewCache = new Map<string, { data: LinkPreviewResponse | null; ts: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function stripHtml(html: string = "", maxLen = 120): string {
  const clean = html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

function getStringField(fields: Record<string, any> | undefined, key: string): string {
  const v = fields?.[key];
  if (!v) return "";
  if (typeof v.stringValue === "string") return v.stringValue;
  return "";
}

function getBoolField(fields: Record<string, any> | undefined, key: string): boolean {
  return Boolean(fields?.[key]?.booleanValue);
}

function parseShopFields(f: Record<string, any>, fallbackSlug: string, docName?: string) {
  const docId = docName ? docName.split("/").pop() || "" : "";
  const name = getStringField(f, "shopName") || getStringField(f, "name") || fallbackSlug;
  const desc = stripHtml(
    getStringField(f, "description") ||
      getStringField(f, "bio") ||
      `Toko produk digital terpercaya di MarketPointID`,
    110
  );
  const image =
    getStringField(f, "logoUrl") ||
    getStringField(f, "logo") ||
    getStringField(f, "photoURL") ||
    "";
  const planId = f.subscription?.mapValue?.fields?.planId?.stringValue || "";
  const slugVal = getStringField(f, "slug") || fallbackSlug;
  const isOfficial =
    getBoolField(f, "isOfficial") ||
    getBoolField(f, "official") ||
    planId === "prime" ||
    planId === "admin" ||
    slugVal.toLowerCase() === "marketpoint";
  const isVerified =
    isOfficial ||
    getBoolField(f, "isVerified") ||
    getBoolField(f, "verified") ||
    planId === "pro";

  return { docId, name, desc, image, isOfficial, isVerified, slug: slugVal };
}

async function fetchShopMeta(opts: { shopId?: string; slug?: string }) {
  const projectId = firebaseConfig.projectId || "marketpointid";
  const apiKey = firebaseConfig.apiKey;
  if (!apiKey) return null;

  const cleanId = (opts.shopId || "").trim();
  const cleanSlug = decodeURIComponent(opts.slug || "").trim();

  // 1. Try direct doc GET by shopId (fastest)
  if (cleanId) {
    try {
      const docUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${encodeURIComponent(cleanId)}?key=${apiKey}`;
      const res = await fetch(docUrl, { signal: AbortSignal.timeout(3500) });
      if (res.ok) {
        const docObj = await res.json();
        if (docObj?.fields) {
          return parseShopFields(docObj.fields, cleanSlug || cleanId, docObj.name);
        }
      }
    } catch {
      // fall through to slug query
    }
  }

  // 2. Fallback: query by slug
  if (cleanSlug && !RESERVED_SLUGS.has(cleanSlug.toLowerCase())) {
    try {
      const queryUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery?key=${apiKey}`;
      const res = await fetch(queryUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "shops" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "slug" },
                op: "EQUAL",
                value: { stringValue: cleanSlug },
              },
            },
            limit: 1,
          },
        }),
        signal: AbortSignal.timeout(3500),
      });

      if (res.ok) {
        const rows = await res.json();
        const docObj = Array.isArray(rows) ? rows.find((r) => r?.document?.fields)?.document : null;
        if (docObj?.fields) {
          return parseShopFields(docObj.fields, cleanSlug, docObj.name);
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
}

async function fetchShopStatsFromPg(identifiers: string[]) {
  const ids = Array.from(new Set(identifiers.filter(Boolean)));
  if (ids.length === 0) return { ratingAvg: 0, totalReviews: 0, totalSold: 0 };

  try {
    const [revRes, prodRes] = await Promise.all([
      pgQuery(
        `SELECT COALESCE(ROUND(AVG(rating), 1)::float, 0) AS "ratingAvg", COUNT(id)::int AS "totalReviews"
         FROM reviews
         WHERE shop_id = ANY($1)`,
        [ids]
      ).catch(() => ({ rows: [] as any[] })),
      pgQuery(
        `SELECT COALESCE(SUM(sales_count), 0)::int AS "totalSold"
         FROM digital_products
         WHERE shop_id = ANY($1)`,
        [ids]
      ).catch(() => ({ rows: [] as any[] })),
    ]);

    return {
      ratingAvg: Number(revRes.rows?.[0]?.ratingAvg) || 0,
      totalReviews: Number(revRes.rows?.[0]?.totalReviews) || 0,
      totalSold: Number(prodRes.rows?.[0]?.totalSold) || 0,
    };
  } catch {
    return { ratingAvg: 0, totalReviews: 0, totalSold: 0 };
  }
}

async function fetchShopPreview(slug: string): Promise<LinkPreviewResponse | null> {
  const cleanSlug = decodeURIComponent(slug || "").trim();
  if (!cleanSlug || RESERVED_SLUGS.has(cleanSlug.toLowerCase())) return null;

  const meta = await fetchShopMeta({ slug: cleanSlug });
  if (!meta) return null;

  const stats = await fetchShopStatsFromPg([meta.docId, meta.slug, cleanSlug]);

  return {
    type: "shop",
    title: meta.name,
    description: meta.desc,
    image: meta.image,
    isOfficial: meta.isOfficial,
    isVerified: meta.isVerified,
    ratingAvg: stats.ratingAvg,
    totalReviews: stats.totalReviews,
    totalSold: stats.totalSold,
    url: `/${meta.slug || cleanSlug}`,
  };
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get("url")?.trim();
  if (!rawUrl) {
    return NextResponse.json({ preview: null }, { status: 400 });
  }

  let pathname = "";
  try {
    if (rawUrl.startsWith("/")) {
      pathname = rawUrl.split("?")[0].split("#")[0];
    } else {
      const parsed = new URL(rawUrl);
      pathname = parsed.pathname;
    }
  } catch {
    return NextResponse.json({ preview: null });
  }

  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0 || segments.length > 2) {
    return NextResponse.json({ preview: null });
  }

  const isTxRoute = segments.length === 2 && segments[0].toLowerCase() === "transactions";
  const cacheTtl = isTxRoute ? 30 * 1000 : CACHE_TTL_MS;
  const cacheKey = pathname.toLowerCase();
  const cached = previewCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < cacheTtl) {
    return NextResponse.json(
      { preview: cached.data },
      { headers: { "Cache-Control": isTxRoute ? "public, max-age=30" : "public, max-age=300, s-maxage=300" } }
    );
  }

  let preview: LinkPreviewResponse | null = null;

  try {
    // Case 0: /transactions/{invoiceOrId}
    if (isTxRoute) {
      const identifier = decodeURIComponent(segments[1]).trim();
      const txRes = await pgQuery(
        `SELECT
           id,
           invoice_number AS "invoiceNumber",
           product_title AS "productTitle",
           product_image AS "productImage",
           variant,
           quantity,
           total_amount AS "totalAmount",
           status
         FROM transactions
         WHERE invoice_number = $1 OR id::text = $1
         LIMIT 1`,
        [identifier]
      ).catch(() => ({ rows: [] as any[] }));

      const row = txRes.rows?.[0];
      if (row) {
        const inv = String(row.invoiceNumber || row.id);
        preview = {
          type: "transaction",
          title: String(row.productTitle || "Transaksi MarketPointID"),
          image: row.productImage || "",
          price: Number(row.totalAmount) || 0,
          invoiceNumber: inv,
          txStatus: String(row.status || "PENDING").toUpperCase(),
          quantity: Number(row.quantity) || 1,
          variant: row.variant ? String(row.variant) : undefined,
          url: `/transactions/${encodeURIComponent(inv)}`,
        };
      }
    }
    // Case 1: /products/{id}
    else if (segments.length === 2 && segments[0].toLowerCase() === "products") {
      const product = await getProductById(decodeURIComponent(segments[1]));
      if (product) {
        const shopMeta = await fetchShopMeta({
          shopId: product.shopId,
          slug: product.shopSlug,
        });
        const firstImg =
          product.images?.[0]?.imageUrl ||
          (product as any).thumbnail ||
          "";
        const price = Number(product.price) || 0;
        const originalPrice = Number(product.originalPrice) || undefined;
        preview = {
          type: "product",
          title: product.title,
          description: stripHtml(product.description || "", 95),
          image: firstImg,
          price,
          originalPrice: originalPrice && originalPrice > price ? originalPrice : undefined,
          shopName: shopMeta?.name || product.shopName || product.shopSlug || "MarketPointID",
          shopLogo: shopMeta?.image || "",
          isOfficial: Boolean(shopMeta?.isOfficial),
          isVerified: Boolean(shopMeta?.isVerified),
          url: product.shopSlug && product.slug
            ? `/${product.shopSlug}/${product.slug}`
            : `/products/${product.id}`,
        };
      }
    }
    // Case 2: /{shopSlug}/{productSlug}
    else if (segments.length === 2 && !RESERVED_SLUGS.has(segments[0].toLowerCase())) {
      const product = await getProductById(decodeURIComponent(segments[1]));
      if (product) {
        const shopMeta = await fetchShopMeta({
          shopId: product.shopId,
          slug: product.shopSlug || segments[0],
        });
        const firstImg =
          product.images?.[0]?.imageUrl ||
          (product as any).thumbnail ||
          "";
        const price = Number(product.price) || 0;
        const originalPrice = Number(product.originalPrice) || undefined;
        preview = {
          type: "product",
          title: product.title,
          description: stripHtml(product.description || "", 95),
          image: firstImg,
          price,
          originalPrice: originalPrice && originalPrice > price ? originalPrice : undefined,
          shopName: shopMeta?.name || product.shopName || segments[0],
          shopLogo: shopMeta?.image || "",
          isOfficial: Boolean(shopMeta?.isOfficial),
          isVerified: Boolean(shopMeta?.isVerified),
          url: `/${segments[0]}/${segments[1]}`,
        };
      }
    }
    // Case 3: /{shopSlug}
    else if (segments.length === 1 && !RESERVED_SLUGS.has(segments[0].toLowerCase())) {
      preview = await fetchShopPreview(segments[0]);
    }
  } catch {
    preview = null;
  }

  previewCache.set(cacheKey, { data: preview, ts: Date.now() });

  return NextResponse.json(
    { preview },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } }
  );
}
