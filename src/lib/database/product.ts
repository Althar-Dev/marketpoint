import { query, getClient, initDatabaseSchema } from "./db";

export interface ProductCategory {
  id: number;
  name: string;
  slug: string;
  icon?: string;
  description?: string;
}

export interface ProductImage {
  id?: number;
  productId?: string;
  imageUrl: string;
  isPrimary?: boolean;
  sortOrder?: number;
}

export interface ProductFile {
  id?: number;
  productId?: string;
  fileName: string;
  fileUrl: string;
  fileSize?: number;
  version?: string;
}

export interface DigitalProduct {
  id: string;
  shopId: string;
  categoryId: number;
  categoryName?: string;
  title: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  price: number;
  discountPrice?: number | null;
  stockType: "REUSABLE" | "SINGLE_USE";
  stockCount: number;
  demoUrl?: string;
  status: "DRAFT" | "ACTIVE" | "INACTIVE" | "ARCHIVED";
  attributes?: Record<string, any>;
  salesCount: number;
  viewsCount: number;
  ratingAvg: number;
  ratingCount: number;
  images: ProductImage[];
  files: ProductFile[];
  licenseKeys?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateProductInput {
  shopId: string;
  categoryId: number;
  title: string;
  slug?: string;
  shortDescription?: string;
  description?: string;
  price: number;
  discountPrice?: number | null;
  stockType?: "REUSABLE" | "SINGLE_USE";
  stockCount?: number;
  demoUrl?: string;
  status?: "DRAFT" | "ACTIVE" | "INACTIVE";
  attributes?: Record<string, any>;
  images?: string[];
  files?: Array<{ fileName: string; fileUrl: string; fileSize?: number; version?: string }>;
  licenseKeys?: string[];
}

let isDbInitialized = false;

async function ensureSchema() {
  if (!isDbInitialized) {
    await initDatabaseSchema();
    isDbInitialized = true;
  }
}

/**
 * Generate URL-friendly slug from product title
 */
export function generateProductSlug(title: string): string {
  const baseSlug = title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${baseSlug}-${Math.random().toString(36).substring(2, 7)}`;
}

const DEFAULT_CATEGORIES: ProductCategory[] = [
  { id: 1, name: "App Premium", slug: "app-premium", icon: "smartphone" },
  { id: 2, name: "Asset Design", slug: "asset-design", icon: "palette" },
  { id: 3, name: "Bot", slug: "bot", icon: "bot" },
  { id: 4, name: "Ebook", slug: "ebook", icon: "book-open" },
  { id: 5, name: "Script", slug: "script", icon: "terminal" },
  { id: 6, name: "Source Code", slug: "source-code", icon: "code" },
  { id: 7, name: "Lainnya", slug: "lainnya", icon: "package" },
];

/**
 * Get all categories with graceful fallback & auto-schema retry
 */
export async function getCategories(): Promise<ProductCategory[]> {
  try {
    await ensureSchema();
    const res = await query(
      "SELECT id, name, slug, icon, description FROM categories ORDER BY CASE WHEN LOWER(name) = 'lainnya' OR slug = 'lainnya' THEN 1 ELSE 0 END ASC, id ASC"
    );
    return res.rows.length > 0 ? res.rows : DEFAULT_CATEGORIES;
  } catch (err: any) {
    if (err?.code === "42P01") {
      try {
        await initDatabaseSchema(true);
        const res = await query(
          "SELECT id, name, slug, icon, description FROM categories ORDER BY CASE WHEN LOWER(name) = 'lainnya' OR slug = 'lainnya' THEN 1 ELSE 0 END ASC, id ASC"
        );
        return res.rows.length > 0 ? res.rows : DEFAULT_CATEGORIES;
      } catch (retryErr) {
        console.warn("⚠️ PostgreSQL belum terhubung. Menggunakan daftar kategori default.");
        return DEFAULT_CATEGORIES;
      }
    }
    console.warn("⚠️ PostgreSQL belum terhubung. Menggunakan daftar kategori default.");
    return DEFAULT_CATEGORIES;
  }
}

/**
 * Get all products for a specific shop with graceful fallback & auto-schema retry
 */
export async function getProductsByShop(shopId: string): Promise<DigitalProduct[]> {
  try {
    await ensureSchema();

    const fetchProductsData = async () => {
      const sql = `
        SELECT 
          p.id, p.shop_id as "shopId", p.category_id as "categoryId", c.name as "categoryName",
          p.title, p.slug, p.short_description as "shortDescription", p.description,
          p.price, p.discount_price as "discountPrice", p.stock_type as "stockType",
          p.stock_count as "stockCount", p.demo_url as "demoUrl", p.status,
          p.attributes, p.sales_count as "salesCount", p.views_count as "viewsCount",
          p.rating_avg as "ratingAvg", p.rating_count as "ratingCount",
          p.created_at as "createdAt", p.updated_at as "updatedAt"
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.shop_id = $1 AND p.status != 'ARCHIVED'
        ORDER BY p.created_at DESC
      `;

      const res = await query(sql, [shopId]);
      const products = res.rows;

      if (products.length === 0) return [];

      const productIds = products.map((p) => p.id);

      const imgRes = await query(
        `SELECT id, product_id as "productId", image_url as "imageUrl", is_primary as "isPrimary" FROM product_images WHERE product_id = ANY($1::varchar[]) ORDER BY sort_order ASC`,
        [productIds]
      );

      const fileRes = await query(
        `SELECT id, product_id as "productId", file_name as "fileName", file_url as "fileUrl", file_size as "fileSize", version FROM product_files WHERE product_id = ANY($1::varchar[])`,
        [productIds]
      );

      const keyRes = await query(
        `SELECT product_id as "productId", license_key as "licenseKey" FROM product_license_keys WHERE product_id = ANY($1::varchar[]) AND is_used = FALSE ORDER BY id ASC`,
        [productIds]
      );

      return products.map((p) => ({
        ...p,
        price: Number(p.price),
        discountPrice: p.discountPrice ? Number(p.discountPrice) : null,
        ratingAvg: Number(p.ratingAvg),
        images: imgRes.rows.filter((img) => img.productId === p.id),
        files: fileRes.rows.filter((f) => f.productId === p.id),
        licenseKeys: keyRes.rows
          .filter((k) => k.productId === p.id)
          .map((k) => k.licenseKey),
      }));
    };

    return await fetchProductsData();
  } catch (err: any) {
    if (err?.code === "42P01") {
      try {
        await initDatabaseSchema(true);
        const res = await query("SELECT p.id FROM products p WHERE p.shop_id = $1 LIMIT 1", [shopId]);
        if (res.rows.length === 0) return [];
      } catch (retryErr) {
        console.warn(`⚠️ PostgreSQL belum terhubung. Gagal mengambil produk toko ${shopId}.`);
        return [];
      }
    }
    console.warn(`⚠️ PostgreSQL belum terhubung. Gagal mengambil produk toko ${shopId}.`);
    return [];
  }
}

/**
 * Get product by ID
 */
export async function getProductById(id: string): Promise<DigitalProduct | null> {
  await ensureSchema();
  const sql = `
    SELECT 
      p.id, p.shop_id as "shopId", p.category_id as "categoryId", c.name as "categoryName",
      p.title, p.slug, p.short_description as "shortDescription", p.description,
      p.price, p.discount_price as "discountPrice", p.stock_type as "stockType",
      p.stock_count as "stockCount", p.demo_url as "demoUrl", p.status,
      p.attributes, p.sales_count as "salesCount", p.views_count as "viewsCount",
      p.rating_avg as "ratingAvg", p.rating_count as "ratingCount",
      p.created_at as "createdAt", p.updated_at as "updatedAt"
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.id = $1 OR p.slug = $1
  `;

  const res = await query(sql, [id]);
  if (res.rows.length === 0) return null;

  const product = res.rows[0];
  const actualId = product.id;

  const imgRes = await query(
    `SELECT id, product_id as "productId", image_url as "imageUrl", is_primary as "isPrimary" FROM product_images WHERE product_id = $1 ORDER BY sort_order ASC`,
    [actualId]
  );

  const fileRes = await query(
    `SELECT id, product_id as "productId", file_name as "fileName", file_url as "fileUrl", file_size as "fileSize", version FROM product_files WHERE product_id = $1`,
    [actualId]
  );

  const keyRes = await query(
    `SELECT license_key as "licenseKey" FROM product_license_keys WHERE product_id = $1 AND is_used = FALSE ORDER BY id ASC`,
    [actualId]
  );

  return {
    ...product,
    price: Number(product.price),
    discountPrice: product.discountPrice ? Number(product.discountPrice) : null,
    ratingAvg: Number(product.ratingAvg),
    images: imgRes.rows,
    files: fileRes.rows,
    licenseKeys: keyRes.rows.map((k) => k.licenseKey),
  };
}

/**
 * Generate clean, URL-safe product ID from title
 */
export function generateProductIdFromTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "product"
  );
}

/**
 * Fast product count for a shop (avoids loading all product rows, images, files, and license keys)
 */
export async function countProductsByShop(shopId: string): Promise<number> {
  await ensureSchema();
  const res = await query(
    `SELECT COUNT(*)::int as count FROM products WHERE shop_id = $1`,
    [shopId]
  );
  return Number(res.rows?.[0]?.count || 0);
}

/**
 * Create new digital product
 */
export async function createProduct(input: CreateProductInput): Promise<DigitalProduct> {
  await ensureSchema();

  const client = await getClient();
  try {
    await client.query("BEGIN");

    // Generate clean base ID from product title (sanitized from special characters)
    const baseId = generateProductIdFromTitle(input.title);
    let productId = baseId;
    let existingIdCheck = await client.query("SELECT id FROM products WHERE id = $1", [productId]);

    while (existingIdCheck.rows.length > 0) {
      const randomSuffix = Math.random().toString(36).substring(2, 7);
      productId = `${baseId}-${randomSuffix}`;
      existingIdCheck = await client.query("SELECT id FROM products WHERE id = $1", [productId]);
    }

    const slug = input.slug?.trim() || generateProductIdFromTitle(input.title);

    const productSql = `
      INSERT INTO products (
        id, shop_id, category_id, title, slug, short_description, description,
        price, discount_price, stock_type, stock_count, demo_url, status, attributes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING 
        id, shop_id as "shopId", category_id as "categoryId", title, slug,
        short_description as "shortDescription", description, price,
        discount_price as "discountPrice", stock_type as "stockType",
        stock_count as "stockCount", demo_url as "demoUrl", status,
        attributes, sales_count as "salesCount", views_count as "viewsCount",
        rating_avg as "ratingAvg", rating_count as "ratingCount", created_at as "createdAt"
    `;

    const stockType = input.stockType || "REUSABLE";
    const licenseKeys = (input.licenseKeys || []).filter((k) => k.trim().length > 0);
    const stockCount = stockType === "SINGLE_USE" ? (licenseKeys.length || input.stockCount || 0) : (input.stockCount || 9999);

    const productParams = [
      productId,
      input.shopId,
      input.categoryId,
      input.title,
      slug,
      input.shortDescription || null,
      input.description || null,
      input.price,
      input.discountPrice || null,
      stockType,
      stockCount,
      input.demoUrl || null,
      input.status || "ACTIVE",
      JSON.stringify(input.attributes || {}),
    ];

    const prodRes = await client.query(productSql, productParams);
    const newProduct = prodRes.rows[0];

    // Bulk Insert Images (1 query instead of N round-trips)
    let createdImages: ProductImage[] = [];
    if (input.images && input.images.length > 0) {
      const imgUrls = input.images;
      const isPrimaries = input.images.map((_, i) => i === 0);
      const sortOrders = input.images.map((_, i) => i);
      const imgRes = await client.query(
        `INSERT INTO product_images (product_id, image_url, is_primary, sort_order)
         SELECT $1, u, p, s
         FROM UNNEST($2::text[], $3::boolean[], $4::int[]) AS t(u, p, s)
         RETURNING id, image_url as "imageUrl", is_primary as "isPrimary"`,
        [productId, imgUrls, isPrimaries, sortOrders]
      );
      createdImages = imgRes.rows;
    }

    // Bulk Insert Files (1 query instead of N round-trips)
    let createdFiles: ProductFile[] = [];
    if (input.files && input.files.length > 0) {
      const fileNames = input.files.map((f) => f.fileName);
      const fileUrls = input.files.map((f) => f.fileUrl);
      const fileSizes = input.files.map((f) => f.fileSize || 0);
      const versions = input.files.map((f) => f.version || "v1.0.0");
      const fileRes = await client.query(
        `INSERT INTO product_files (product_id, file_name, file_url, file_size, version)
         SELECT $1, fn, fu, fs, fv
         FROM UNNEST($2::text[], $3::text[], $4::bigint[], $5::text[]) AS t(fn, fu, fs, fv)
         RETURNING id, file_name as "fileName", file_url as "fileUrl", file_size as "fileSize", version`,
        [productId, fileNames, fileUrls, fileSizes, versions]
      );
      createdFiles = fileRes.rows;
    }

    // Bulk Insert License Keys (1 query instead of N round-trips)
    if (stockType === "SINGLE_USE" && licenseKeys.length > 0) {
      await client.query(
        `INSERT INTO product_license_keys (product_id, license_key)
         SELECT $1, k FROM UNNEST($2::text[]) AS t(k)`,
        [productId, licenseKeys]
      );
    }

    await client.query("COMMIT");

    return {
      ...newProduct,
      price: Number(newProduct.price),
      discountPrice: newProduct.discountPrice ? Number(newProduct.discountPrice) : null,
      ratingAvg: Number(newProduct.ratingAvg),
      images: createdImages,
      files: createdFiles,
    };
  } catch (err: any) {
    await client.query("ROLLBACK");
    console.error("[CREATE PRODUCT ERROR]", err);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Delete product and its related database records
 */
export async function deleteProduct(productId: string, shopId: string): Promise<DigitalProduct | null> {
  await ensureSchema();
  const product = await getProductById(productId);
  if (!product || product.shopId !== shopId) return null;

  const client = await getClient();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM product_images WHERE product_id = $1", [productId]);
    await client.query("DELETE FROM product_files WHERE product_id = $1", [productId]);
    await client.query("DELETE FROM product_license_keys WHERE product_id = $1", [productId]);
    await client.query("DELETE FROM products WHERE id = $1 AND shop_id = $2", [productId, shopId]);
    await client.query("COMMIT");
    return product;
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[DELETE PRODUCT ERROR]", err);
    throw err;
  } finally {
    client.release();
  }
}

export interface UpdateProductInput {
  id: string;
  shopId: string;
  categoryId?: number;
  title?: string;
  shortDescription?: string;
  description?: string;
  price?: number;
  discountPrice?: number | null;
  stockType?: "REUSABLE" | "SINGLE_USE";
  stockCount?: number;
  demoUrl?: string;
  status?: "DRAFT" | "ACTIVE" | "INACTIVE";
  attributes?: Record<string, any>;
  images?: string[];
  files?: Array<{ fileName: string; fileUrl: string; fileSize?: number }>;
  licenseKeys?: string[];
}

/**
 * Update an existing digital product
 */
export async function updateProduct(input: UpdateProductInput): Promise<DigitalProduct | null> {
  await ensureSchema();
  const client = await getClient();
  try {
    await client.query("BEGIN");

    const { id, shopId } = input;

    const checkRes = await client.query("SELECT id FROM products WHERE id = $1 AND shop_id = $2", [id, shopId]);
    if (checkRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    const updates: string[] = [];
    const params: any[] = [id, shopId];

    if (input.title !== undefined) {
      params.push(input.title);
      updates.push(`title = $${params.length}`);
      const newSlug = generateProductIdFromTitle(input.title);
      params.push(newSlug);
      updates.push(`slug = $${params.length}`);
    }
    if (input.categoryId !== undefined) {
      params.push(input.categoryId);
      updates.push(`category_id = $${params.length}`);
    }
    if (input.price !== undefined) {
      params.push(input.price);
      updates.push(`price = $${params.length}`);
    }
    if (input.shortDescription !== undefined) {
      params.push(input.shortDescription || null);
      updates.push(`short_description = $${params.length}`);
    }
    if (input.description !== undefined) {
      params.push(input.description || null);
      updates.push(`description = $${params.length}`);
    }
    if (input.stockType !== undefined) {
      params.push(input.stockType);
      updates.push(`stock_type = $${params.length}`);
    }
    if (input.stockCount !== undefined) {
      params.push(input.stockCount);
      updates.push(`stock_count = $${params.length}`);
    }
    if (input.demoUrl !== undefined) {
      params.push(input.demoUrl || null);
      updates.push(`demo_url = $${params.length}`);
    }
    if (input.status !== undefined) {
      params.push(input.status);
      updates.push(`status = $${params.length}`);
    }
    if (input.attributes !== undefined) {
      params.push(JSON.stringify(input.attributes || {}));
      updates.push(`attributes = $${params.length}`);
    }

    updates.push(`updated_at = CURRENT_TIMESTAMP`);

    if (updates.length > 2) {
      const sql = `UPDATE products SET ${updates.join(", ")} WHERE id = $1 AND shop_id = $2`;
      await client.query(sql, params);
    }

    if (input.images !== undefined) {
      await client.query("DELETE FROM product_images WHERE product_id = $1", [id]);
      if (input.images.length > 0) {
        const isPrimaries = input.images.map((_, i) => i === 0);
        const sortOrders = input.images.map((_, i) => i);
        await client.query(
          `INSERT INTO product_images (product_id, image_url, is_primary, sort_order)
           SELECT $1, u, p, s
           FROM UNNEST($2::text[], $3::boolean[], $4::int[]) AS t(u, p, s)`,
          [id, input.images, isPrimaries, sortOrders]
        );
      }
    }

    if (input.files !== undefined) {
      await client.query("DELETE FROM product_files WHERE product_id = $1", [id]);
      if (input.files.length > 0) {
        const fileNames = input.files.map((f) => f.fileName);
        const fileUrls = input.files.map((f) => f.fileUrl);
        const fileSizes = input.files.map((f) => f.fileSize || 0);
        const versions = input.files.map(() => "v1.0.0");
        await client.query(
          `INSERT INTO product_files (product_id, file_name, file_url, file_size, version)
           SELECT $1, fn, fu, fs, fv
           FROM UNNEST($2::text[], $3::text[], $4::bigint[], $5::text[]) AS t(fn, fu, fs, fv)`,
          [id, fileNames, fileUrls, fileSizes, versions]
        );
      }
    }

    if (input.stockType === "SINGLE_USE" && input.licenseKeys !== undefined) {
      await client.query("DELETE FROM product_license_keys WHERE product_id = $1 AND is_used = FALSE", [id]);
      const cleanKeys = input.licenseKeys.map((k) => k.trim()).filter(Boolean);
      if (cleanKeys.length > 0) {
        await client.query(
          `INSERT INTO product_license_keys (product_id, license_key)
           SELECT $1, k FROM UNNEST($2::text[]) AS t(k)`,
          [id, cleanKeys]
        );
      }
      await client.query(
        "UPDATE products SET stock_count = $1 WHERE id = $2 AND shop_id = $3",
        [cleanKeys.length, id, shopId]
      );
    }

    await client.query("COMMIT");
    return await getProductById(id);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[UPDATE PRODUCT ERROR]", err);
    throw err;
  } finally {
    client.release();
  }
}

export interface ProductFilterOptions {
  instantOnly?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sort?: "newest" | "price_asc" | "price_desc" | "popular";
}

function buildActiveProductWhereClause(
  categoryId?: number,
  search?: string,
  options?: ProductFilterOptions
): { whereSql: string; params: any[] } {
  const conditions: string[] = ["p.status = 'ACTIVE'"];
  const params: any[] = [];

  if (categoryId && !isNaN(Number(categoryId))) {
    params.push(Number(categoryId));
    conditions.push(`p.category_id = $${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(p.title ILIKE $${idx} OR p.description ILIKE $${idx} OR c.name ILIKE $${idx} OR COALESCE(p.attributes::text, '') ILIKE $${idx})`
    );
  }
  if (options?.instantOnly) {
    conditions.push(`COALESCE(p.stock_count, 0) > 0 AND p.stock_type IN ('REUSABLE', 'SINGLE_USE')`);
  }
  if (options?.minPrice !== undefined && !isNaN(Number(options.minPrice))) {
    params.push(Number(options.minPrice));
    conditions.push(`p.price >= $${params.length}`);
  }
  if (options?.maxPrice !== undefined && !isNaN(Number(options.maxPrice))) {
    params.push(Number(options.maxPrice));
    conditions.push(`p.price <= $${params.length}`);
  }

  return { whereSql: conditions.join(" AND "), params };
}

/**
 * Count active products (for server-side pagination metadata)
 */
export async function countActiveProducts(
  categoryId?: number,
  search?: string,
  options?: ProductFilterOptions
): Promise<number> {
  try {
    await ensureSchema();
    const { whereSql, params } = buildActiveProductWhereClause(categoryId, search, options);
    const sql = `
      SELECT COUNT(*)::int AS total
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE ${whereSql}
    `;
    const res = await query(sql, params);
    return Number(res.rows?.[0]?.total || 0);
  } catch {
    return 0;
  }
}

/**
 * Get active products across all shops with server-side category, search, price, instant-delivery, sort, limit, and offset pagination
 */
export async function getAllActiveProducts(
  categoryId?: number,
  limit = 60,
  offset = 0,
  search?: string,
  options?: ProductFilterOptions
): Promise<DigitalProduct[]> {
  try {
    await ensureSchema();

    const safeLimit = Math.min(120, Math.max(1, Number(limit) || 60));
    const safeOffset = Math.max(0, Number(offset) || 0);

    const runQuery = async () => {
      const { whereSql, params } = buildActiveProductWhereClause(categoryId, search, options);

      let orderBySql = "p.created_at DESC";
      if (options?.sort === "price_asc") orderBySql = "p.price ASC, p.created_at DESC";
      else if (options?.sort === "price_desc") orderBySql = "p.price DESC, p.created_at DESC";
      else if (options?.sort === "popular") orderBySql = "p.sales_count DESC, p.views_count DESC, p.created_at DESC";

      params.push(safeLimit);
      const limitIdx = params.length;
      params.push(safeOffset);
      const offsetIdx = params.length;

      const sql = `
        SELECT 
          p.id, p.shop_id as "shopId",
          p.category_id as "categoryId", c.name as "categoryName", c.slug as "categorySlug",
          p.title, p.slug, p.short_description as "shortDescription", p.description,
          p.price, p.discount_price as "discountPrice", p.stock_type as "stockType",
          p.stock_count as "stockCount", p.demo_url as "demoUrl", p.status,
          p.attributes, p.sales_count as "salesCount", p.views_count as "viewsCount",
          p.rating_avg as "ratingAvg", p.rating_count as "ratingCount",
          p.created_at as "createdAt", p.updated_at as "updatedAt"
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE ${whereSql}
        ORDER BY ${orderBySql}
        LIMIT $${limitIdx} OFFSET $${offsetIdx}
      `;

      const res = await query(sql, params);
      const products = res.rows;

      if (products.length === 0) return [];

      const productIds = products.map((p) => p.id);

      const imgRes = await query(
        `SELECT id, product_id as "productId", image_url as "imageUrl", is_primary as "isPrimary" FROM product_images WHERE product_id = ANY($1::varchar[]) ORDER BY sort_order ASC`,
        [productIds]
      );

      return products.map((p) => ({
        ...p,
        price: Number(p.price),
        discountPrice: p.discountPrice ? Number(p.discountPrice) : null,
        ratingAvg: Number(p.ratingAvg || 0),
        ratingCount: Number(p.ratingCount || 0),
        images: imgRes.rows.filter((img) => img.productId === p.id),
        files: [],
      }));
    };

    return await runQuery();
  } catch (err: any) {
    if (err?.code === "42P01") {
      try {
        await initDatabaseSchema(true);
        const res = await query("SELECT p.id FROM products p WHERE p.status = 'ACTIVE' LIMIT 1");
        if (res.rows.length === 0) return [];
      } catch (retryErr) {
        console.warn("⚠️ PostgreSQL belum terhubung / schema error:", retryErr);
        return [];
      }
    }
    console.warn("⚠️ Error fetching active products:", err);
    return [];
  }
}

