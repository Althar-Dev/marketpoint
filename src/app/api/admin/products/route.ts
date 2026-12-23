import { NextResponse } from "next/server";
import { query, getClient, initDatabaseSchema } from "@/lib/database/db";
import { verifyAdminRequest } from "@/lib/server-auth";
import { firebaseConfig } from "@/firebase/config";
import { deleteR2ObjectsByUrls } from "@/lib/r2-cleanup";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function extractString(field: any): string {
  return field?.stringValue || "";
}

export async function GET(req: Request) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error || "Akses ditolak." },
        { status: 403 }
      );
    }

    await initDatabaseSchema();

    // 1. Fetch all products with category & primary image & unused license count from PostgreSQL
    const [prodRes, imgRes, keyRes] = await Promise.all([
      query(`
        SELECT
          p.id,
          p.shop_id AS "shopId",
          p.category_id AS "categoryId",
          COALESCE(c.name, 'Lainnya') AS "categoryName",
          p.title,
          p.slug,
          p.price,
          p.discount_price AS "discountPrice",
          p.stock_type AS "stockType",
          p.stock_count AS "stockCount",
          p.status,
          GREATEST(COALESCE(p.sales_count, 0), COALESCE(tx_sold.sold_count, 0))::int AS "salesCount",
          p.views_count AS "viewsCount",
          COALESCE(rev.rating_avg, p.rating_avg, 0)::float AS "ratingAvg",
          GREATEST(COALESCE(p.rating_count, 0), COALESCE(rev.rating_count, 0))::int AS "ratingCount",
          p.created_at AS "createdAt",
          p.updated_at AS "updatedAt"
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN (
          SELECT
            product_id,
            COALESCE(SUM(COALESCE(quantity, 1)), 0)::int AS sold_count
          FROM transactions
          WHERE product_id IS NOT NULL
            AND UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
            AND UPPER(COALESCE(payment_category, '')) <> 'MANUAL_TRANSFER'
          GROUP BY product_id
        ) tx_sold ON tx_sold.product_id = p.id
        LEFT JOIN (
          SELECT
            product_id,
            ROUND(AVG(rating), 1)::float AS rating_avg,
            COUNT(id)::int AS rating_count
          FROM reviews
          WHERE product_id IS NOT NULL
          GROUP BY product_id
        ) rev ON rev.product_id = p.id
        ORDER BY p.created_at DESC
      `),
      query(`
        SELECT DISTINCT ON (product_id) product_id AS "productId", image_url AS "imageUrl"
        FROM product_images
        ORDER BY product_id, is_primary DESC, sort_order ASC, id ASC
      `),
      query(`
        SELECT product_id AS "productId", COUNT(*)::int AS "availableKeys"
        FROM product_license_keys
        WHERE is_used = FALSE
        GROUP BY product_id
      `),
    ]);

    const imageMap = new Map<string, string>();
    for (const row of imgRes.rows || []) {
      imageMap.set(row.productId, row.imageUrl);
    }

    const keysMap = new Map<string, number>();
    for (const row of keyRes.rows || []) {
      keysMap.set(row.productId, Number(row.availableKeys || 0));
    }

    // 2. Fetch shops from Firestore to map shopId -> shop name/slug/logo
    const shopMap = new Map<string, { name: string; slug: string; logoUrl: string }>();
    try {
      const projectId = firebaseConfig.projectId || "marketpointid";
      const fsRes = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops?pageSize=300`,
        { cache: "no-store" }
      );
      if (fsRes.ok) {
        const fsJson = await fsRes.json();
        for (const doc of fsJson.documents || []) {
          const docId = doc.name.split("/").pop();
          const f = doc.fields || {};
          const name = extractString(f.name) || extractString(f.shopName) || docId;
          const slug = extractString(f.slug) || docId;
          const logoUrl = extractString(f.logoUrl) || extractString(f.logo) || "";
          shopMap.set(docId, { name, slug, logoUrl });
          if (slug) shopMap.set(slug, { name, slug, logoUrl });
        }
      }
    } catch (fsErr) {
      console.warn("[ADMIN PRODUCTS FS SHOPS WARN]", fsErr);
    }

    // 3. Map & compute live stats
    const products = (prodRes.rows || []).map((row: any) => {
      const shopInfo = shopMap.get(row.shopId);
      const effectiveStock =
        row.stockType === "SINGLE_USE"
          ? keysMap.has(row.id)
            ? keysMap.get(row.id)!
            : Number(row.stockCount || 0)
          : Number(row.stockCount || 0);

      return {
        id: row.id,
        title: row.title,
        slug: row.slug,
        shopId: row.shopId,
        shopName: shopInfo?.name || row.shopId,
        shopSlug: shopInfo?.slug || row.shopId,
        categoryId: row.categoryId,
        categoryName: row.categoryName,
        price: Number(row.price || 0),
        discountPrice: row.discountPrice !== null ? Number(row.discountPrice) : null,
        stockType: row.stockType,
        stockCount: effectiveStock,
        status: row.status || "ACTIVE",
        salesCount: Number(row.salesCount || 0),
        viewsCount: Number(row.viewsCount || 0),
        ratingAvg: Number(row.ratingAvg || 0),
        ratingCount: Number(row.ratingCount || 0),
        imageUrl: imageMap.get(row.id) || "",
        createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
        updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
      };
    });

    const total = products.length;
    const active = products.filter((p) => p.status === "ACTIVE" && p.stockCount > 0).length;
    const outOfStock = products.filter((p) => p.status === "OUT_OF_STOCK" || p.stockCount <= 0).length;
    const nonActive = products.filter((p) => p.status !== "ACTIVE" && p.status !== "OUT_OF_STOCK").length;

    // Compute category breakdown
    const catCountMap = new Map<string, { count: number; sales: number }>();
    for (const p of products) {
      const prev = catCountMap.get(p.categoryName) || { count: 0, sales: 0 };
      catCountMap.set(p.categoryName, {
        count: prev.count + 1,
        sales: prev.sales + p.salesCount,
      });
    }
    let topCategory = { name: "-", count: 0, sales: 0 };
    for (const [name, info] of catCountMap.entries()) {
      if (info.sales > topCategory.sales || (info.sales === topCategory.sales && info.count > topCategory.count)) {
        topCategory = { name, count: info.count, sales: info.sales };
      }
    }

    return NextResponse.json({
      success: true,
      products,
      stats: {
        total,
        active,
        outOfStock,
        nonActive,
        topCategory,
      },
    });
  } catch (error: any) {
    console.error("[API ADMIN PRODUCTS GET ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil data katalog produk." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error || "Akses ditolak." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { id, status } = body;
    const allowedStatuses = ["ACTIVE", "SUSPENDED", "DRAFT", "PENDING_REVIEW", "OUT_OF_STOCK", "ARCHIVED"];

    if (!id || !status || !allowedStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, error: "ID produk dan status yang valid wajib diisi." },
        { status: 400 }
      );
    }

    await initDatabaseSchema();
    const res = await query(
      `UPDATE products SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING id, status`,
      [status, id]
    );

    if (res.rowCount === 0) {
      return NextResponse.json(
        { success: false, error: "Produk tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      product: res.rows[0],
      message: `Status produk diperbarui menjadi ${status}.`,
    });
  } catch (error: any) {
    console.error("[API ADMIN PRODUCTS PATCH ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memperbarui status produk." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error || "Akses ditolak." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    let id = searchParams.get("id");
    if (!id) {
      const body = await req.json().catch(() => ({}));
      id = body?.id;
    }

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { success: false, error: "ID produk wajib disertakan." },
        { status: 400 }
      );
    }

    await initDatabaseSchema();

    // Collect all image & file URLs before deleting rows
    const [prodRes, imgRes, fileRes] = await Promise.all([
      query(`SELECT id, title, attributes FROM products WHERE id = $1`, [id]),
      query(`SELECT image_url FROM product_images WHERE product_id = $1`, [id]),
      query(`SELECT file_url FROM product_files WHERE product_id = $1`, [id]),
    ]);

    if (prodRes.rowCount === 0) {
      return NextResponse.json(
        { success: false, error: "Produk tidak ditemukan." },
        { status: 404 }
      );
    }

    const productRow = prodRes.rows[0];
    const r2Urls: string[] = [];
    for (const r of imgRes.rows || []) {
      if (r.image_url) r2Urls.push(r.image_url);
    }
    for (const r of fileRes.rows || []) {
      if (r.file_url) r2Urls.push(r.file_url);
    }
    const variants = productRow.attributes?.variants;
    if (Array.isArray(variants)) {
      for (const v of variants) {
        if (v?.fileUrl) r2Urls.push(v.fileUrl);
        if (v?.downloadUrl) r2Urls.push(v.downloadUrl);
      }
    }

    const client = await getClient();
    try {
      await client.query("BEGIN");
      await client.query(`DELETE FROM reseller_products WHERE product_id = $1`, [id]);
      await client.query(`DELETE FROM product_license_keys WHERE product_id = $1`, [id]);
      await client.query(`DELETE FROM product_files WHERE product_id = $1`, [id]);
      await client.query(`DELETE FROM product_images WHERE product_id = $1`, [id]);
      await client.query(`DELETE FROM reviews WHERE product_id = $1`, [id]);
      await client.query(`DELETE FROM products WHERE id = $1`, [id]);
      await client.query("COMMIT");
    } catch (dbErr) {
      await client.query("ROLLBACK");
      throw dbErr;
    } finally {
      client.release();
    }

    const deletedAssets = await deleteR2ObjectsByUrls(r2Urls);

    return NextResponse.json({
      success: true,
      message: `Produk "${productRow.title}" beserta gambar, file, lisensi, dan ${deletedAssets} aset R2 berhasil dihapus permanen.`,
    });
  } catch (error: any) {
    console.error("[API ADMIN PRODUCTS DELETE ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal menghapus produk." },
      { status: 500 }
    );
  }
}
