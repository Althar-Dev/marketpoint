import { query, getClient } from "@/lib/database/db";
import {
  MarkupRule,
  DigiFlazzMarkupConfig,
  DEFAULT_MARKUP_CONFIG,
  calculateMarkupPrice,
} from "@/lib/markup-calc";

export type { MarkupRule, DigiFlazzMarkupConfig };
export { DEFAULT_MARKUP_CONFIG, calculateMarkupPrice };

export interface DigiFlazzCatalogItem {
  product_name: string;
  category: string;
  brand: string;
  type?: string;
  seller_name?: string;
  price?: number;
  admin?: number;
  commission?: number;
  buyer_sku_code: string;
  buyer_product_status: boolean | number;
  seller_product_status: boolean | number;
  unlimited_stock?: boolean | number;
  stock?: number;
  multi?: boolean | number;
  start_cut_off?: string;
  end_cut_off?: string;
  desc?: string;
  cmd_type?: "prepaid" | "pasca" | string;
  updated_at?: string;
}

let initPromise: Promise<void> | null = null;
let isInitialized = false;

export async function initCatalogDb(): Promise<void> {
  if (isInitialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      await query(`
        CREATE TABLE IF NOT EXISTS digiflazz_catalog (
          buyer_sku_code TEXT PRIMARY KEY,
          product_name TEXT NOT NULL,
          category TEXT DEFAULT '',
          brand TEXT DEFAULT '',
          type TEXT DEFAULT '',
          seller_name TEXT DEFAULT '',
          price DOUBLE PRECISION DEFAULT 0,
          admin DOUBLE PRECISION DEFAULT 0,
          commission DOUBLE PRECISION DEFAULT 0,
          buyer_product_status INTEGER DEFAULT 1,
          seller_product_status INTEGER DEFAULT 1,
          unlimited_stock INTEGER DEFAULT 1,
          stock INTEGER DEFAULT 0,
          multi INTEGER DEFAULT 0,
          start_cut_off TEXT DEFAULT '',
          end_cut_off TEXT DEFAULT '',
          "desc" TEXT DEFAULT '',
          cmd_type TEXT DEFAULT 'prepaid',
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_digiflazz_cat_brand ON digiflazz_catalog(category, brand);

        CREATE TABLE IF NOT EXISTS digiflazz_visuals_config (
          id TEXT PRIMARY KEY,
          data_json TEXT NOT NULL,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS digiflazz_markup_config (
          id TEXT PRIMARY KEY,
          data_json TEXT NOT NULL,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
      `);
      isInitialized = true;
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

export async function saveDigiFlazzCatalog(items: DigiFlazzCatalogItem[]): Promise<number> {
  await initCatalogDb();
  const validItems = (items || []).filter((i) => Boolean(i?.buyer_sku_code));
  if (validItems.length === 0) return 0;

  const client = await getClient();
  try {
    await client.query("BEGIN");
    for (const item of validItems) {
      await client.query(
        `INSERT INTO digiflazz_catalog (
          buyer_sku_code, product_name, category, brand, type, seller_name,
          price, admin, commission, buyer_product_status, seller_product_status,
          unlimited_stock, stock, multi, start_cut_off, end_cut_off, "desc", cmd_type, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,CURRENT_TIMESTAMP)
        ON CONFLICT (buyer_sku_code) DO UPDATE SET
          product_name = EXCLUDED.product_name,
          category = EXCLUDED.category,
          brand = EXCLUDED.brand,
          type = EXCLUDED.type,
          seller_name = EXCLUDED.seller_name,
          price = EXCLUDED.price,
          admin = EXCLUDED.admin,
          commission = EXCLUDED.commission,
          buyer_product_status = EXCLUDED.buyer_product_status,
          seller_product_status = EXCLUDED.seller_product_status,
          unlimited_stock = EXCLUDED.unlimited_stock,
          stock = EXCLUDED.stock,
          multi = EXCLUDED.multi,
          start_cut_off = EXCLUDED.start_cut_off,
          end_cut_off = EXCLUDED.end_cut_off,
          "desc" = EXCLUDED."desc",
          cmd_type = EXCLUDED.cmd_type,
          updated_at = CURRENT_TIMESTAMP`,
        [
          item.buyer_sku_code,
          item.product_name || "",
          item.category || "",
          item.brand || "",
          item.type || "",
          item.seller_name || "",
          Number(item.price ?? 0),
          Number(item.admin ?? 0),
          Number(item.commission ?? 0),
          item.buyer_product_status ? 1 : 0,
          item.seller_product_status ? 1 : 0,
          item.unlimited_stock ? 1 : 0,
          Number(item.stock ?? 0),
          item.multi ? 1 : 0,
          item.start_cut_off || "",
          item.end_cut_off || "",
          item.desc || "",
          item.cmd_type || "prepaid",
        ]
      );
    }
    await client.query("COMMIT");
    return validItems.length;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getDigiFlazzCatalog(params?: {
  search?: string;
  category?: string;
  brand?: string;
  cmd_type?: string;
  status?: "active" | "inactive" | string;
  sort?: "name_asc" | "name_desc" | "price_asc" | "price_desc" | string;
}): Promise<DigiFlazzCatalogItem[]> {
  await initCatalogDb();

  let sql = `SELECT * FROM digiflazz_catalog WHERE 1=1`;
  const sqlParams: any[] = [];

  if (params?.cmd_type && params.cmd_type !== "all") {
    sqlParams.push(params.cmd_type);
    sql += ` AND cmd_type = $${sqlParams.length}`;
  }

  if (params?.category && params.category !== "all") {
    sqlParams.push(params.category);
    sql += ` AND category = $${sqlParams.length}`;
  }

  if (params?.brand && params.brand !== "all") {
    sqlParams.push(params.brand);
    sql += ` AND brand = $${sqlParams.length}`;
  }

  if (params?.status === "active") {
    sql += ` AND buyer_product_status = 1 AND seller_product_status = 1`;
  } else if (params?.status === "inactive") {
    sql += ` AND (buyer_product_status = 0 OR seller_product_status = 0)`;
  }

  if (params?.search && params.search.trim()) {
    const q = `%${params.search.trim().toLowerCase()}%`;
    sqlParams.push(q);
    const idx = sqlParams.length;
    sql += ` AND (LOWER(product_name) LIKE $${idx} OR LOWER(buyer_sku_code) LIKE $${idx} OR LOWER(brand) LIKE $${idx} OR LOWER(category) LIKE $${idx})`;
  }

  if (params?.sort === "name_desc") {
    sql += ` ORDER BY brand DESC, price ASC, product_name ASC`;
  } else if (params?.sort === "price_asc") {
    sql += ` ORDER BY price ASC, brand ASC, product_name ASC`;
  } else if (params?.sort === "price_desc") {
    sql += ` ORDER BY price DESC, brand ASC, product_name ASC`;
  } else {
    sql += ` ORDER BY brand ASC, price ASC, product_name ASC`;
  }

  const res = await query(sql, sqlParams);
  return (res.rows || []).map((row: any) => ({
    buyer_sku_code: row.buyer_sku_code,
    product_name: row.product_name,
    category: row.category,
    brand: row.brand,
    type: row.type,
    seller_name: row.seller_name,
    price: Number(row.price || 0),
    admin: Number(row.admin || 0),
    commission: Number(row.commission || 0),
    buyer_product_status: row.buyer_product_status === 1 || row.buyer_product_status === true,
    seller_product_status: row.seller_product_status === 1 || row.seller_product_status === true,
    unlimited_stock: row.unlimited_stock === 1 || row.unlimited_stock === true,
    stock: Number(row.stock || 0),
    multi: row.multi === 1 || row.multi === true,
    start_cut_off: row.start_cut_off,
    end_cut_off: row.end_cut_off,
    desc: row.desc,
    cmd_type: row.cmd_type,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  }));
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getCatalogDbFileSize(totalProducts: number = 1): { formatted: string; bytes: number } {
  if (totalProducts === 0) return { formatted: "0 KB", bytes: 0 };
  return { formatted: "PostgreSQL", bytes: 0 };
}

export async function deleteDigiFlazzProduct(buyerSkuCode: string): Promise<boolean> {
  await initCatalogDb();
  const res = await query(`DELETE FROM digiflazz_catalog WHERE buyer_sku_code = $1`, [buyerSkuCode]);
  return (res.rowCount || 0) > 0;
}

export async function deleteDigiFlazzProducts(buyerSkuCodes: string[]): Promise<number> {
  if (!buyerSkuCodes || buyerSkuCodes.length === 0) return 0;
  await initCatalogDb();
  const res = await query(
    `DELETE FROM digiflazz_catalog WHERE buyer_sku_code = ANY($1::text[])`,
    [buyerSkuCodes]
  );
  return res.rowCount || 0;
}

export async function clearDigiFlazzCatalog(): Promise<boolean> {
  await initCatalogDb();
  await query(`DELETE FROM digiflazz_catalog`);
  return true;
}

export async function getCatalogStats(): Promise<{
  total: number;
  categories: string[];
  brands: string[];
  lastSync: string | null;
  dbSize: string;
  dbSizeBytes: number;
}> {
  await initCatalogDb();

  const statsRes = await query(`
    SELECT
      COUNT(*)::int AS total,
      MAX(updated_at) AS last_sync,
      pg_total_relation_size('digiflazz_catalog')::bigint AS size_bytes
    FROM digiflazz_catalog
  `);

  const row = statsRes.rows?.[0];
  const total = Number(row?.total || 0);
  const lastSync = row?.last_sync ? new Date(row.last_sync).toISOString() : null;
  const sizeBytes = total === 0 ? 0 : Number(row?.size_bytes || 0);

  if (total === 0) {
    return {
      total: 0,
      categories: [],
      brands: [],
      lastSync: null,
      dbSize: "0 KB",
      dbSizeBytes: 0,
    };
  }

  const [catRes, brandRes] = await Promise.all([
    query(`SELECT DISTINCT category FROM digiflazz_catalog WHERE category IS NOT NULL AND category != '' ORDER BY category ASC`),
    query(`SELECT DISTINCT brand FROM digiflazz_catalog WHERE brand IS NOT NULL AND brand != '' ORDER BY brand ASC`),
  ]);

  return {
    total,
    categories: (catRes.rows || []).map((r: any) => r.category),
    brands: (brandRes.rows || []).map((r: any) => r.brand),
    lastSync,
    dbSize: formatBytes(sizeBytes),
    dbSizeBytes: sizeBytes,
  };
}

export async function getDigiFlazzVisualsData(): Promise<any> {
  await initCatalogDb();
  try {
    const res = await query(
      `SELECT data_json FROM digiflazz_visuals_config WHERE id = 'visuals_data'`
    );
    const dataJson = res.rows?.[0]?.data_json;
    if (!dataJson) return null;
    return JSON.parse(dataJson);
  } catch {
    return null;
  }
}

export async function saveDigiFlazzVisualsData(data: any): Promise<boolean> {
  await initCatalogDb();
  const jsonStr = JSON.stringify(data || {});
  await query(
    `INSERT INTO digiflazz_visuals_config (id, data_json, updated_at)
     VALUES ('visuals_data', $1, CURRENT_TIMESTAMP)
     ON CONFLICT (id) DO UPDATE SET data_json = EXCLUDED.data_json, updated_at = CURRENT_TIMESTAMP`,
    [jsonStr]
  );
  return true;
}

export async function getDigiFlazzMarkupData(): Promise<DigiFlazzMarkupConfig> {
  await initCatalogDb();
  try {
    const res = await query(
      `SELECT data_json FROM digiflazz_markup_config WHERE id = 'markup_data'`
    );
    const dataJson = res.rows?.[0]?.data_json;
    if (!dataJson) return DEFAULT_MARKUP_CONFIG;

    const parsed = JSON.parse(dataJson);
    return {
      ...DEFAULT_MARKUP_CONFIG,
      ...parsed,
      global: parsed.global || DEFAULT_MARKUP_CONFIG.global,
      categories: parsed.categories || {},
      brands: parsed.brands || {},
      products: parsed.products || {},
    };
  } catch {
    return DEFAULT_MARKUP_CONFIG;
  }
}

export async function saveDigiFlazzMarkupData(data: DigiFlazzMarkupConfig): Promise<boolean> {
  await initCatalogDb();
  const jsonStr = JSON.stringify(data || DEFAULT_MARKUP_CONFIG);
  await query(
    `INSERT INTO digiflazz_markup_config (id, data_json, updated_at)
     VALUES ('markup_data', $1, CURRENT_TIMESTAMP)
     ON CONFLICT (id) DO UPDATE SET data_json = EXCLUDED.data_json, updated_at = CURRENT_TIMESTAMP`,
    [jsonStr]
  );
  return true;
}
