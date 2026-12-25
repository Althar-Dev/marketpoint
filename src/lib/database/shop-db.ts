import { query, initDatabaseSchema } from "./db";
import { firebaseConfig } from "@/firebase/config";

export interface ShopRecord {
  id: string;
  ownerId: string;
  name: string;
  shopName: string;
  slug: string;
  description: string;
  logoUrl: string;
  logo: string;
  bannerUrl: string;
  category: string;
  location: string;
  status: string;
  verified: boolean;
  isVerified: boolean;
  official: boolean;
  isOfficial: boolean;
  flashSales: any[];
  vouchers: any[];
  subscription: any | null;
  socialLinks: any | null;
  extraData: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

let isShopsTableInitialized = false;
let initPromise: Promise<void> | null = null;
let autoSyncAttempted = false;

/**
 * Decode a Firestore REST API Value object into plain JS value.
 */
function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== "object") return null;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("nullValue" in val) return null;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ("mapValue" in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return null;
}

function decodeFirestoreDoc(docObj: any): Record<string, any> | null {
  if (!docObj || !docObj.name) return null;
  const id = String(docObj.name).split("/").pop() || "";
  if (!id) return null;
  const fields = docObj.fields || {};
  const data: Record<string, any> = { id };
  for (const [k, v] of Object.entries(fields)) {
    data[k] = decodeFirestoreValue(v);
  }
  return data;
}

export async function initShopsTable(): Promise<void> {
  if (isShopsTableInitialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      await initDatabaseSchema();
      await query(`
        CREATE TABLE IF NOT EXISTS shops (
          id VARCHAR(128) PRIMARY KEY,
          owner_id VARCHAR(128),
          name VARCHAR(255) NOT NULL DEFAULT 'Toko Seller',
          slug VARCHAR(150),
          description TEXT DEFAULT '',
          logo_url TEXT DEFAULT '',
          banner_url TEXT DEFAULT '',
          category VARCHAR(100) DEFAULT '',
          location VARCHAR(150) DEFAULT '',
          status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
          is_verified BOOLEAN NOT NULL DEFAULT FALSE,
          is_official BOOLEAN NOT NULL DEFAULT FALSE,
          flash_sales JSONB NOT NULL DEFAULT '[]'::jsonb,
          vouchers JSONB NOT NULL DEFAULT '[]'::jsonb,
          subscription JSONB,
          social_links JSONB,
          extra_data JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_shops_slug ON shops(LOWER(slug));
        CREATE INDEX IF NOT EXISTS idx_shops_owner ON shops(owner_id);
        CREATE INDEX IF NOT EXISTS idx_shops_status ON shops(status);
      `);
      isShopsTableInitialized = true;
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

function extractLocationString(val: any): string {
  if (!val) return "";
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed === "[object Object]" ? "" : trimmed;
  }
  if (typeof val === "object") {
    const candidate =
      val.city || val.cityName || val.district || val.province || val.address || "";
    return typeof candidate === "string" ? candidate.trim() : "";
  }
  return "";
}

function mapShopRow(row: any): ShopRecord {
  const extra =
    row.extra_data && typeof row.extra_data === "object" ? row.extra_data : {};
  const name = String(row.name || extra.shopName || "Toko Seller");
  const logoUrl = String(row.logo_url || extra.avatar || "");
  const cleanLocation =
    extractLocationString(row.location) ||
    extractLocationString(extra.city) ||
    extractLocationString(extra.location) ||
    extractLocationString(extra.province) ||
    "Indonesia";

  // Prefer authoritative PostgreSQL shop_subscriptions row when joined
  const subFromTable = row.sub_plan_id
    ? {
        planId: String(row.sub_plan_id),
        planName: String(row.sub_plan_name || row.sub_plan_id),
        billingCycle: String(row.sub_billing_cycle || "monthly"),
        maxProducts: Number(row.sub_max_products ?? 5),
        status: String(row.sub_status || "ACTIVE"),
        expiresAt: row.sub_expires_at
          ? new Date(row.sub_expires_at).toISOString()
          : null,
      }
    : null;

  const effectiveSub = subFromTable || row.subscription || null;
  const subPlanId = String(effectiveSub?.planId || "").toLowerCase();
  const subStatus = String(effectiveSub?.status || "").toUpperCase();
  const subExpiresMs = effectiveSub?.expiresAt
    ? new Date(effectiveSub.expiresAt).getTime()
    : null;
  const isSubActive =
    Boolean(subPlanId) &&
    subPlanId !== "free" &&
    subStatus !== "EXPIRED" &&
    subStatus !== "CANCELLED" &&
    (subExpiresMs === null || subExpiresMs > Date.now());

  const isOfficial = Boolean(
    row.is_official ||
      (isSubActive && (subPlanId === "prime" || subPlanId === "admin"))
  );
  const isVerified = Boolean(
    row.is_verified ||
      isOfficial ||
      (isSubActive && (subPlanId === "pro" || subPlanId === "prime" || subPlanId === "admin"))
  );

  return {
    ...extra,
    id: String(row.id),
    ownerId: String(row.owner_id || row.id),
    name,
    shopName: name,
    slug: String(row.slug || ""),
    description: String(row.description || ""),
    logoUrl,
    logo: logoUrl,
    bannerUrl: String(row.banner_url || ""),
    category: String(row.category || ""),
    location: cleanLocation,
    city: cleanLocation,
    status: String(row.status || "ACTIVE"),
    verified: isVerified,
    isVerified,
    official: isOfficial,
    isOfficial,
    flashSales: Array.isArray(row.flash_sales) ? row.flash_sales : [],
    vouchers: Array.isArray(row.vouchers) ? row.vouchers : [],
    subscription: effectiveSub,
    socialLinks: row.social_links || null,
    extraData: extra,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

const SHOP_SELECT_WITH_SUB = `
  SELECT
    s.*,
    sub.plan_id AS sub_plan_id,
    sub.plan_name AS sub_plan_name,
    sub.billing_cycle AS sub_billing_cycle,
    sub.max_products AS sub_max_products,
    sub.status AS sub_status,
    sub.expires_at AS sub_expires_at
  FROM shops s
  LEFT JOIN shop_subscriptions sub ON sub.shop_id = s.id
`;

/**
 * Upsert a shop object (either from Firestore migration or from Seller/Admin API) into PostgreSQL.
 */
export async function upsertShop(input: Record<string, any> & { id: string }): Promise<ShopRecord> {
  await initShopsTable();

  const id = String(input.id).trim();
  const name = String(input.name || input.shopName || "Toko Seller").trim();
  const slug = String(input.slug || "").trim().toLowerCase();
  const ownerId = String(input.ownerId || input.owner_id || input.uid || id).trim();
  const description = String(input.description || input.bio || "");
  const logoUrl = String(input.logoUrl || input.logo || input.avatar || "");
  const bannerUrl = String(input.bannerUrl || input.banner || "");
  const category = String(input.category || "");
  const location =
    extractLocationString(input.location) ||
    extractLocationString(input.city) ||
    extractLocationString(input.province) ||
    "";
  const status = String(input.status || "ACTIVE").toUpperCase();
  const isVerified = Boolean(
    input.isVerified ?? input.verified ?? input.is_verified ?? false
  );
  const isOfficial = Boolean(
    input.isOfficial ?? input.official ?? input.is_official ?? false
  );
  const flashSales = Array.isArray(input.flashSales) ? input.flashSales : [];
  const vouchers = Array.isArray(input.vouchers) ? input.vouchers : [];
  const subscription = input.subscription || null;
  const socialLinks = input.socialLinks || input.socials || null;

  // Store any additional fields in extra_data so nothing from Firestore is ever lost
  const knownKeys = new Set([
    "id", "ownerId", "owner_id", "name", "shopName", "slug", "description", "bio",
    "logoUrl", "logo", "bannerUrl", "banner", "category", "location", "status",
    "verified", "isVerified", "is_verified", "official", "isOfficial", "is_official",
    "flashSales", "vouchers", "subscription", "socialLinks", "extraData",
    "createdAt", "updatedAt",
  ]);
  const extraData: Record<string, any> = {
    ...(input.extraData && typeof input.extraData === "object" ? input.extraData : {}),
  };
  for (const [k, v] of Object.entries(input)) {
    if (!knownKeys.has(k) && v !== undefined) {
      extraData[k] = v;
    }
  }

  const res = await query(
    `
    INSERT INTO shops (
      id, owner_id, name, slug, description, logo_url, banner_url,
      category, location, status, is_verified, is_official,
      flash_sales, vouchers, subscription, social_links, extra_data, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, $10, $11, $12,
      $13::jsonb, $14::jsonb, $15::jsonb, $16::jsonb, $17::jsonb, CURRENT_TIMESTAMP
    )
    ON CONFLICT (id) DO UPDATE SET
      owner_id = COALESCE(NULLIF(EXCLUDED.owner_id, ''), shops.owner_id),
      name = COALESCE(NULLIF(EXCLUDED.name, ''), shops.name),
      slug = COALESCE(NULLIF(EXCLUDED.slug, ''), shops.slug),
      description = EXCLUDED.description,
      logo_url = COALESCE(NULLIF(EXCLUDED.logo_url, ''), shops.logo_url),
      banner_url = COALESCE(NULLIF(EXCLUDED.banner_url, ''), shops.banner_url),
      category = COALESCE(NULLIF(EXCLUDED.category, ''), shops.category),
      location = COALESCE(NULLIF(EXCLUDED.location, ''), shops.location),
      status = EXCLUDED.status,
      is_verified = EXCLUDED.is_verified,
      is_official = EXCLUDED.is_official,
      flash_sales = EXCLUDED.flash_sales,
      vouchers = EXCLUDED.vouchers,
      subscription = COALESCE(EXCLUDED.subscription, shops.subscription),
      social_links = COALESCE(EXCLUDED.social_links, shops.social_links),
      extra_data = shops.extra_data || EXCLUDED.extra_data,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *;
    `,
    [
      id,
      ownerId,
      name,
      slug,
      description,
      logoUrl,
      bannerUrl,
      category,
      location,
      status,
      isVerified,
      isOfficial,
      JSON.stringify(flashSales),
      JSON.stringify(vouchers),
      subscription ? JSON.stringify(subscription) : null,
      socialLinks ? JSON.stringify(socialLinks) : null,
      JSON.stringify(extraData),
    ]
  );

  return mapShopRow(res.rows[0]);
}

/**
 * Partially update an existing shop in PostgreSQL (creates it from Firestore first if missing).
 */
export async function patchShop(
  id: string,
  patch: Record<string, any>
): Promise<ShopRecord | null> {
  await initShopsTable();
  let existing = await getShopByIdOrSlug(id);
  if (!existing) {
    // Create fresh shop record if not found anywhere
    return upsertShop({ id, ...patch });
  }

  const merged: Record<string, any> = {
    ...existing,
    ...patch,
    id: existing.id,
  };
  return upsertShop(merged as Record<string, any> & { id: string });
}

/**
 * Sync all shops from Firestore -> PostgreSQL (one-time auto-bootstrap or manual admin sync).
 */
export async function syncAllShopsFromFirestore(): Promise<{ synced: number; errors: number }> {
  await initShopsTable();
  const projectId = firebaseConfig.projectId || "marketpointid";
  const apiKey = firebaseConfig.apiKey || "";
  let synced = 0;
  let errors = 0;
  let nextPageToken: string | null = null;

  try {
    do {
      const params = new URLSearchParams({ pageSize: "200" });
      if (apiKey) params.set("key", apiKey);
      if (nextPageToken) params.set("pageToken", nextPageToken);

      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops?${params.toString()}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) break;

      const data = await res.json();
      const docs = Array.isArray(data?.documents) ? data.documents : [];
      for (const docObj of docs) {
        try {
          const decoded = decodeFirestoreDoc(docObj);
          if (decoded && decoded.id) {
            await upsertShop(decoded as Record<string, any> & { id: string });
            synced++;
          }
        } catch (err) {
          errors++;
          console.warn("[SHOP SYNC] Failed to upsert shop:", err);
        }
      }
      nextPageToken = data?.nextPageToken || null;
    } while (nextPageToken);
  } catch (err) {
    console.warn("[SHOP SYNC] Firestore fetch error:", err);
  }

  return { synced, errors };
}

/**
 * Ensure PostgreSQL shops table is populated (auto-syncs once from Firestore if empty).
 */
async function ensureShopsPopulated(): Promise<void> {
  await initShopsTable();
  if (autoSyncAttempted) return;
  const countRes = await query(`SELECT COUNT(*)::int AS cnt FROM shops`);
  if (Number(countRes.rows?.[0]?.cnt || 0) === 0) {
    autoSyncAttempted = true;
    await syncAllShopsFromFirestore().catch(() => {});
  } else {
    autoSyncAttempted = true;
  }
}

export async function getAllShops(): Promise<ShopRecord[]> {
  await ensureShopsPopulated();
  const res = await query(`${SHOP_SELECT_WITH_SUB} ORDER BY s.created_at DESC`);
  return (res.rows || []).map(mapShopRow);
}

export async function getShopsMapByIds(shopIds?: string[]): Promise<Map<string, ShopRecord>> {
  await ensureShopsPopulated();
  const map = new Map<string, ShopRecord>();
  let res;
  if (shopIds && shopIds.length > 0) {
    const cleanIds = Array.from(new Set(shopIds.map((s) => String(s || "").trim()).filter(Boolean)));
    if (cleanIds.length === 0) return map;
    res = await query(`${SHOP_SELECT_WITH_SUB} WHERE s.id = ANY($1::varchar[])`, [cleanIds]);
  } else {
    res = await query(`${SHOP_SELECT_WITH_SUB}`);
  }
  for (const row of res.rows || []) {
    const shop = mapShopRow(row);
    map.set(shop.id, shop);
    if (shop.slug) map.set(shop.slug.toLowerCase(), shop);
  }
  return map;
}

export async function getShopByIdOrSlug(idOrSlug: string): Promise<ShopRecord | null> {
  await ensureShopsPopulated();
  const key = decodeURIComponent(String(idOrSlug || "")).trim();
  if (!key) return null;

  const res = await query(
    `${SHOP_SELECT_WITH_SUB} WHERE s.id = $1 OR LOWER(s.slug) = LOWER($1) LIMIT 1`,
    [key]
  );
  if (res.rows?.length > 0) {
    return mapShopRow(res.rows[0]);
  }

  // Self-healing fallback: check Firestore once if a newly created shop hasn't been synced yet
  const projectId = firebaseConfig.projectId || "marketpointid";
  const apiKey = firebaseConfig.apiKey || "";
  try {
    // 1. Try direct doc ID
    const directRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${encodeURIComponent(key)}`,
      { cache: "no-store" }
    );
    if (directRes.ok) {
      const decoded = decodeFirestoreDoc(await directRes.json());
      if (decoded?.id) {
        return await upsertShop(decoded as Record<string, any> & { id: string });
      }
    }

    // 2. Try slug query
    const queryRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery${apiKey ? `?key=${apiKey}` : ""}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "shops" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "slug" },
                op: "EQUAL",
                value: { stringValue: key.toLowerCase() },
              },
            },
            limit: 1,
          },
        }),
        cache: "no-store",
      }
    );
    if (queryRes.ok) {
      const rows = await queryRes.json();
      const decoded = decodeFirestoreDoc(rows?.[0]?.document);
      if (decoded?.id) {
        return await upsertShop(decoded as Record<string, any> & { id: string });
      }
    }
  } catch {
    // Ignore fallback error
  }

  return null;
}

export async function deleteShopById(id: string): Promise<boolean> {
  await initShopsTable();
  const res = await query(`DELETE FROM shops WHERE id = $1`, [id]);
  return (res.rowCount || 0) > 0;
}
