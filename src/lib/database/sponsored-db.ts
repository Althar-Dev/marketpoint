import { query, initDatabaseSchema } from "./db";

export interface SponsoredPackage {
  id: string;
  name: string;
  description: string;
  durationDays: number;
  price: number;
  badgeText?: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SponsoredCampaign {
  id: string;
  productId: string;
  variantName?: string | null;
  productTitle?: string;
  productSlug?: string;
  productImage?: string | null;
  productPrice?: number;
  shopId: string;
  userId: string;
  packageId?: string | null;
  packageName: string;
  durationDays: number;
  pricePaid: number;
  startsAt: string;
  endsAt: string;
  status: "ACTIVE" | "PAUSED" | "EXPIRED";
  effectiveStatus: "ACTIVE" | "PAUSED" | "EXPIRED";
  impressions: number;
  clicks: number;
  ordersCount: number;
  revenueAmount: number;
  isManual: boolean;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

let isSponsoredInitialized = false;
let initPromise: Promise<void> | null = null;

export async function initSponsoredTables(): Promise<void> {
  if (isSponsoredInitialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      await initDatabaseSchema();
      await query(`
        CREATE TABLE IF NOT EXISTS sponsored_packages (
          id VARCHAR(64) PRIMARY KEY,
          name VARCHAR(120) NOT NULL,
          description TEXT DEFAULT '',
          duration_days INT NOT NULL CHECK (duration_days > 0),
          price NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
          badge_text VARCHAR(64),
          sort_order INT NOT NULL DEFAULT 0,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS sponsored_campaigns (
          id VARCHAR(64) PRIMARY KEY,
          product_id VARCHAR(64) NOT NULL,
          variant_name VARCHAR(150),
          shop_id VARCHAR(128) NOT NULL,
          user_id VARCHAR(128) NOT NULL,
          package_id VARCHAR(64),
          package_name VARCHAR(120) NOT NULL,
          duration_days INT NOT NULL DEFAULT 7,
          price_paid NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
          starts_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          ends_at TIMESTAMPTZ NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
          impressions INT NOT NULL DEFAULT 0,
          clicks INT NOT NULL DEFAULT 0,
          is_manual BOOLEAN NOT NULL DEFAULT FALSE,
          notes TEXT,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        ALTER TABLE sponsored_campaigns ADD COLUMN IF NOT EXISTS variant_name VARCHAR(150);
        ALTER TABLE sponsored_campaigns ADD COLUMN IF NOT EXISTS orders_count INT NOT NULL DEFAULT 0;
        ALTER TABLE sponsored_campaigns ADD COLUMN IF NOT EXISTS revenue_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00;

        CREATE INDEX IF NOT EXISTS idx_sponsored_campaigns_active
          ON sponsored_campaigns(status, starts_at, ends_at);
        CREATE INDEX IF NOT EXISTS idx_sponsored_campaigns_product
          ON sponsored_campaigns(product_id);
        CREATE INDEX IF NOT EXISTS idx_sponsored_campaigns_shop
          ON sponsored_campaigns(shop_id);
      `);

      // Seed default duration packages if table is empty
      const countRes = await query(`SELECT COUNT(*)::int AS cnt FROM sponsored_packages`);
      if (Number(countRes.rows?.[0]?.cnt || 0) === 0) {
        const defaults = [
          {
            id: "pkg_3d",
            name: "Starter 3 Hari",
            description: "Cocok untuk uji coba promosi produk baru di halaman beranda & pencarian.",
            durationDays: 3,
            price: 15000,
            badgeText: null,
            sortOrder: 1,
          },
          {
            id: "pkg_7d",
            name: "Populer 7 Hari",
            description: "Pilihan favorit seller untuk mendongkrak tayangan & klik selama 1 minggu penuh.",
            durationDays: 7,
            price: 30000,
            badgeText: "Terlaris",
            sortOrder: 2,
          },
          {
            id: "pkg_14d",
            name: "Boost 14 Hari",
            description: "Eksposur maksimal selama 2 minggu dengan harga harian lebih hemat.",
            durationDays: 14,
            price: 55000,
            badgeText: "Hemat",
            sortOrder: 3,
          },
          {
            id: "pkg_30d",
            name: "Pro 30 Hari",
            description: "Promosi prioritas satu bulan penuh untuk produk andalan toko Anda.",
            durationDays: 30,
            price: 100000,
            badgeText: "Paling Hemat",
            sortOrder: 4,
          },
        ];

        for (const p of defaults) {
          await query(
            `
            INSERT INTO sponsored_packages (id, name, description, duration_days, price, badge_text, sort_order, is_active)
            VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
            ON CONFLICT (id) DO NOTHING
            `,
            [p.id, p.name, p.description, p.durationDays, p.price, p.badgeText, p.sortOrder]
          );
        }
      }

      isSponsoredInitialized = true;
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

function mapPackageRow(row: any): SponsoredPackage {
  return {
    id: String(row.id),
    name: String(row.name || ""),
    description: String(row.description || ""),
    durationDays: Number(row.duration_days || 1),
    price: Number(row.price || 0),
    badgeText: row.badge_text || null,
    sortOrder: Number(row.sort_order || 0),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

function mapCampaignRow(row: any): SponsoredCampaign {
  const rawStatus = String(row.status || "ACTIVE").toUpperCase() as "ACTIVE" | "PAUSED" | "EXPIRED";
  const endsAtMs = row.ends_at ? new Date(row.ends_at).getTime() : 0;
  const effectiveStatus: "ACTIVE" | "PAUSED" | "EXPIRED" =
    rawStatus === "PAUSED"
      ? "PAUSED"
      : rawStatus === "EXPIRED" || (endsAtMs > 0 && endsAtMs <= Date.now())
      ? "EXPIRED"
      : "ACTIVE";

  return {
    id: String(row.id),
    productId: String(row.product_id),
    variantName: row.variant_name || null,
    productTitle: row.product_title || undefined,
    productSlug: row.product_slug || undefined,
    productImage: row.product_image || null,
    productPrice: row.product_price !== undefined && row.product_price !== null ? Number(row.product_price) : undefined,
    shopId: String(row.shop_id),
    userId: String(row.user_id),
    packageId: row.package_id || null,
    packageName: String(row.package_name || ""),
    durationDays: Number(row.duration_days || 0),
    pricePaid: Number(row.price_paid || 0),
    startsAt: row.starts_at ? new Date(row.starts_at).toISOString() : new Date().toISOString(),
    endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : new Date().toISOString(),
    status: rawStatus,
    effectiveStatus,
    impressions: Number(row.impressions || 0),
    clicks: Number(row.clicks || 0),
    ordersCount: Number(row.orders_count || 0),
    revenueAmount: Number(row.revenue_amount || 0),
    isManual: Boolean(row.is_manual),
    notes: row.notes || null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

export async function getSponsoredPackages(includeInactive = false): Promise<SponsoredPackage[]> {
  await initSponsoredTables();
  const sql = includeInactive
    ? `SELECT * FROM sponsored_packages ORDER BY sort_order ASC, duration_days ASC, created_at ASC`
    : `SELECT * FROM sponsored_packages WHERE is_active = TRUE ORDER BY sort_order ASC, duration_days ASC, created_at ASC`;
  const res = await query(sql);
  return (res.rows || []).map(mapPackageRow);
}

export async function getSponsoredPackageById(id: string): Promise<SponsoredPackage | null> {
  await initSponsoredTables();
  const res = await query(`SELECT * FROM sponsored_packages WHERE id = $1 LIMIT 1`, [id]);
  if (!res.rows?.length) return null;
  return mapPackageRow(res.rows[0]);
}

export async function upsertSponsoredPackage(input: {
  id?: string;
  name: string;
  description?: string;
  durationDays: number;
  price: number;
  badgeText?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<SponsoredPackage> {
  await initSponsoredTables();
  const id = input.id?.trim() || `pkg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const res = await query(
    `
    INSERT INTO sponsored_packages (id, name, description, duration_days, price, badge_text, sort_order, is_active, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      description = EXCLUDED.description,
      duration_days = EXCLUDED.duration_days,
      price = EXCLUDED.price,
      badge_text = EXCLUDED.badge_text,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *;
    `,
    [
      id,
      input.name.trim(),
      (input.description || "").trim(),
      Math.max(1, Math.round(Number(input.durationDays || 1))),
      Math.max(0, Number(input.price || 0)),
      input.badgeText?.trim() || null,
      Number(input.sortOrder || 0),
      input.isActive !== false,
    ]
  );
  return mapPackageRow(res.rows[0]);
}

export async function deleteSponsoredPackage(id: string): Promise<boolean> {
  await initSponsoredTables();
  const res = await query(`DELETE FROM sponsored_packages WHERE id = $1`, [id]);
  return (res.rowCount || 0) > 0;
}

/**
 * Returns a map of productId -> active sponsored campaign metadata for fast enrichment in /api/products.
 */
export async function getActiveSponsoredMap(): Promise<
  Map<string, { campaignId: string; endsAt: string; packageName: string; variantName: string | null }>
> {
  const map = new Map<string, { campaignId: string; endsAt: string; packageName: string; variantName: string | null }>();
  try {
    await initSponsoredTables();
    const res = await query(
      `
      SELECT id, product_id, variant_name, ends_at, package_name
      FROM sponsored_campaigns
      WHERE status = 'ACTIVE'
        AND starts_at <= CURRENT_TIMESTAMP
        AND ends_at > CURRENT_TIMESTAMP
      ORDER BY ends_at DESC
      `
    );
    for (const row of res.rows || []) {
      const pid = String(row.product_id);
      if (!map.has(pid)) {
        map.set(pid, {
          campaignId: String(row.id),
          endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : "",
          packageName: String(row.package_name || ""),
          variantName: row.variant_name || null,
        });
      }
    }
  } catch (err) {
    console.warn("[SPONSORED] getActiveSponsoredMap warn:", err);
  }
  return map;
}

export async function getSponsoredCampaigns(options?: {
  shopId?: string;
  limit?: number;
}): Promise<SponsoredCampaign[]> {
  await initSponsoredTables();
  const params: any[] = [];
  let whereSql = "";
  if (options?.shopId) {
    params.push(options.shopId);
    whereSql = `WHERE c.shop_id = $${params.length}`;
  }
  const limit = Math.min(200, Math.max(1, Number(options?.limit || 100)));
  params.push(limit);

  const res = await query(
    `
    SELECT
      c.*,
      p.title AS product_title,
      p.slug AS product_slug,
      p.price AS product_price,
      (
        SELECT pi.image_url FROM product_images pi
        WHERE pi.product_id = c.product_id
        ORDER BY pi.sort_order ASC, pi.id ASC
        LIMIT 1
      ) AS product_image
    FROM sponsored_campaigns c
    LEFT JOIN products p ON p.id = c.product_id
    ${whereSql}
    ORDER BY
      CASE WHEN c.status = 'ACTIVE' AND c.ends_at > CURRENT_TIMESTAMP THEN 0
           WHEN c.status = 'PAUSED' AND c.ends_at > CURRENT_TIMESTAMP THEN 1
           ELSE 2 END ASC,
      c.created_at DESC
    LIMIT $${params.length};
    `,
    params
  );

  return (res.rows || []).map(mapCampaignRow);
}

export async function getSponsoredCampaignById(id: string): Promise<SponsoredCampaign | null> {
  await initSponsoredTables();
  const res = await query(
    `SELECT c.* FROM sponsored_campaigns c WHERE c.id = $1 LIMIT 1`,
    [id]
  );
  if (!res.rows?.length) return null;
  return mapCampaignRow(res.rows[0]);
}

/**
 * Create a new sponsored campaign or extend an existing active campaign for the same product.
 */
export async function createOrExtendSponsoredCampaign(input: {
  productId: string;
  variantName?: string | null;
  shopId: string;
  userId: string;
  packageId?: string | null;
  packageName: string;
  durationDays: number;
  pricePaid: number;
  isManual?: boolean;
  notes?: string | null;
}): Promise<{ campaign: SponsoredCampaign; extended: boolean }> {
  await initSponsoredTables();

  const days = Math.max(1, Math.round(Number(input.durationDays || 1)));
  const pricePaid = Math.max(0, Number(input.pricePaid || 0));
  const cleanVariant = input.variantName?.trim() || null;

  // Check if product (+ same variant scope) already has an ongoing ACTIVE or PAUSED campaign with future ends_at
  const existingRes = await query(
    `
    SELECT * FROM sponsored_campaigns
    WHERE product_id = $1
      AND LOWER(COALESCE(TRIM(variant_name), '')) = LOWER(COALESCE($2, ''))
      AND status IN ('ACTIVE', 'PAUSED')
      AND ends_at > CURRENT_TIMESTAMP
    ORDER BY ends_at DESC
    LIMIT 1
    `,
    [String(input.productId), cleanVariant || ""]
  );

  if (existingRes.rows?.length > 0) {
    const existing = existingRes.rows[0];
    const updRes = await query(
      `
      UPDATE sponsored_campaigns
      SET
        ends_at = ends_at + ($2::int * INTERVAL '1 day'),
        duration_days = duration_days + $2::int,
        price_paid = price_paid + $3,
        package_name = $4,
        status = 'ACTIVE',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *;
      `,
      [existing.id, days, pricePaid, input.packageName]
    );
    return { campaign: mapCampaignRow(updRes.rows[0]), extended: true };
  }

  const campaignId = `ads_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const insRes = await query(
    `
    INSERT INTO sponsored_campaigns (
      id, product_id, variant_name, shop_id, user_id, package_id, package_name,
      duration_days, price_paid, starts_at, ends_at, status, is_manual, notes
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8::int, $9, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + ($8::int * INTERVAL '1 day'), 'ACTIVE', $10, $11
    )
    RETURNING *;
    `,
    [
      campaignId,
      String(input.productId),
      cleanVariant,
      String(input.shopId),
      String(input.userId),
      input.packageId || null,
      input.packageName,
      days,
      pricePaid,
      Boolean(input.isManual),
      input.notes?.trim() || null,
    ]
  );

  return { campaign: mapCampaignRow(insRes.rows[0]), extended: false };
}

export async function updateSponsoredCampaignStatus(
  id: string,
  status: "ACTIVE" | "PAUSED" | "EXPIRED"
): Promise<SponsoredCampaign | null> {
  await initSponsoredTables();
  const res = await query(
    `
    UPDATE sponsored_campaigns
    SET status = $2, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING *;
    `,
    [id, status]
  );
  if (!res.rows?.length) return null;
  return mapCampaignRow(res.rows[0]);
}

export async function deleteSponsoredCampaign(id: string): Promise<boolean> {
  await initSponsoredTables();
  const res = await query(`DELETE FROM sponsored_campaigns WHERE id = $1`, [id]);
  return (res.rowCount || 0) > 0;
}

export async function incrementSponsoredMetric(
  campaignIds: string[],
  metric: "impression" | "click"
): Promise<void> {
  const cleanIds = Array.from(new Set(campaignIds.map((id) => String(id || "").trim()).filter(Boolean)));
  if (cleanIds.length === 0) return;

  try {
    await initSponsoredTables();
    const col = metric === "click" ? "clicks" : "impressions";
    await query(
      `
      UPDATE sponsored_campaigns
      SET ${col} = ${col} + 1
      WHERE id = ANY($1::varchar[])
        AND status = 'ACTIVE'
        AND ends_at > CURRENT_TIMESTAMP
      `,
      [cleanIds]
    );
  } catch (err) {
    console.warn("[SPONSORED] incrementSponsoredMetric warn:", err);
  }
}

/**
 * Attribute a completed/delivered digital product order to an active sponsored campaign
 * so sellers can see real orders & revenue generated by their Sponsored Ads.
 */
export async function recordSponsoredOrderConversion(
  productId: string,
  orderId: string,
  variantName?: string | null
): Promise<boolean> {
  if (!productId) return false;
  try {
    await initSponsoredTables();

    let orderAmount = 0;
    if (orderId) {
      const txRes = await query(
        `SELECT total_amount FROM transactions WHERE order_id = $1 OR id = $1 LIMIT 1`,
        [orderId]
      ).catch(() => ({ rows: [] }));
      orderAmount = Number(txRes.rows?.[0]?.total_amount || 0);
    }

    const vName = String(variantName || "").trim();
    const res = await query(
      `
      UPDATE sponsored_campaigns
      SET
        orders_count = COALESCE(orders_count, 0) + 1,
        revenue_amount = COALESCE(revenue_amount, 0) + $2::numeric,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = (
        SELECT id FROM sponsored_campaigns
        WHERE product_id = $1
          AND status = 'ACTIVE'
          AND starts_at <= CURRENT_TIMESTAMP
          AND ends_at > CURRENT_TIMESTAMP
          AND (
            variant_name IS NULL
            OR variant_name = ''
            OR LOWER(variant_name) = LOWER($3)
          )
        ORDER BY
          CASE WHEN variant_name IS NOT NULL AND variant_name <> '' AND LOWER(variant_name) = LOWER($3) THEN 0 ELSE 1 END ASC,
          ends_at DESC
        LIMIT 1
      )
      `,
      [String(productId), orderAmount, vName]
    );
    return (res.rowCount || 0) > 0;
  } catch (err) {
    console.warn("[SPONSORED] recordSponsoredOrderConversion warn:", err);
    return false;
  }
}
