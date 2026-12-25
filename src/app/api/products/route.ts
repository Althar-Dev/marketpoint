import { NextResponse } from "next/server";
import {
  getProductsByShop,
  countProductsByShop,
  createProduct,
  deleteProduct,
  updateProduct,
  getCategories,
  getProductById,
  getAllActiveProducts,
  countActiveProducts,
} from "@/lib/database/product";
import { query } from "@/lib/database/db";
import { getActiveSponsoredMap } from "@/lib/database/sponsored-db";
import { getShopsMapByIds, getShopByIdOrSlug } from "@/lib/database/shop-db";
import { canShopUseFlashSale, canShopUseVouchers } from "@/lib/subscription-plans";
import { extractBearerToken, verifyFirebaseIdToken, verifyShopAuthorization } from "@/lib/server-auth";
import { deleteR2ObjectsByUrls } from "@/lib/r2-cleanup";

export const dynamic = "force-dynamic";

/**
 * Attach real-time sold counts from PostgreSQL paid transactions onto product list.
 */
async function attachRealSoldCounts(products: any[], includeSingleTxTimestamps = false): Promise<any[]> {
  if (!Array.isArray(products) || products.length === 0) return products;
  try {
    const ids = products.map((p) => String(p.id)).filter(Boolean);
    if (ids.length === 0) return products;

    const shopIds = Array.from(
      new Set(products.map((p) => String(p.shopId || "")).filter(Boolean))
    );

    const [soldRes, sponsoredMap, shopsMap] = await Promise.all([
      query(
        `
        SELECT
          product_id AS "productId",
          COALESCE(SUM(COALESCE(quantity, 1)), 0)::int AS "soldCount"
        FROM transactions
        WHERE product_id = ANY($1::varchar[])
          AND UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
          AND UPPER(COALESCE(payment_category, '')) <> 'MANUAL_TRANSFER'
        GROUP BY product_id
        `,
        [ids]
      ),
      getActiveSponsoredMap(),
      getShopsMapByIds(shopIds).catch(() => new Map()),
    ]);

    const soldMap = new Map<string, number>();
    for (const row of soldRes.rows || []) {
      soldMap.set(String(row.productId), Number(row.soldCount || 0));
    }

    let txMap = new Map<string, Array<{ quantity: number; createdAt: string }>>();
    if (includeSingleTxTimestamps && ids.length === 1) {
      const txRes = await query(
        `
        SELECT product_id AS "productId", COALESCE(quantity, 1)::int AS quantity, created_at AS "createdAt"
        FROM transactions
        WHERE product_id = $1
          AND UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
          AND UPPER(COALESCE(payment_category, '')) <> 'MANUAL_TRANSFER'
        ORDER BY created_at DESC
        LIMIT 200
        `,
        [ids[0]]
      );
      txMap.set(
        ids[0],
        (txRes.rows || []).map((r: any) => ({
          quantity: Number(r.quantity || 1),
          createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt || ""),
        }))
      );
    }

    return products.map((p) => {
      const pid = String(p.id);
      const dbSold = soldMap.get(pid) || 0;
      const mergedSold = Math.max(
        Number(p.salesCount || 0),
        Number(p.soldCount || 0),
        Number(p.sold || 0),
        dbSold
      );
      const sponsoredInfo = sponsoredMap.get(pid);
      const shop = shopsMap.get(String(p.shopId || ""));
      const planId = shop?.subscription?.planId;
      const planStatus = shop?.subscription?.status;
      const planExpires = shop?.subscription?.expiresAt;
      const isOfficial = Boolean(
        shop?.isOfficial || shop?.official || planId === "prime" || planId === "admin" || p.shopIsOfficial
      );
      const isVerified = Boolean(
        shop?.isVerified || shop?.verified || isOfficial || planId === "pro" || p.shopIsVerified
      );
      const hasFsFeature = shop ? canShopUseFlashSale(planId, planStatus, planExpires) : false;
      const hasVoucherFeature = shop ? canShopUseVouchers(planId, planStatus, planExpires) : false;

      return {
        ...p,
        salesCount: mergedSold,
        soldCount: mergedSold,
        sold: mergedSold,
        isSponsored: Boolean(sponsoredInfo),
        sponsoredCampaignId: sponsoredInfo?.campaignId || null,
        sponsoredEndsAt: sponsoredInfo?.endsAt || null,
        sponsoredVariantName: sponsoredInfo?.variantName || null,
        ...(shop
          ? {
            shopName: shop.name || p.shopName || "Toko Seller",
            shopSlug: shop.slug || p.shopSlug || shop.id,
            shopLogoUrl: shop.logoUrl || p.shopLogoUrl || "",
            shopIsVerified: isVerified,
            shopIsOfficial: isOfficial,
            shopFlashSales: hasFsFeature && Array.isArray(shop.flashSales) ? shop.flashSales : [],
            shopVouchers: hasVoucherFeature && Array.isArray(shop.vouchers) ? shop.vouchers : [],
          }
          : {}),
        ...(includeSingleTxTimestamps ? { soldTransactions: txMap.get(pid) || [] } : {}),
      };
    });
  } catch (err) {
    console.warn("[API PRODUCTS ATTACH SOLD COUNTS WARN]", err);
    return products;
  }
}

/**
 * Collect every R2-hosted asset URL associated with a product (images, files, variant files/images).
 */
function collectProductAssetUrls(product: any): string[] {
  if (!product || typeof product !== "object") return [];
  const urls: string[] = [];

  if (Array.isArray(product.images)) {
    for (const img of product.images) {
      if (typeof img === "string") urls.push(img);
      else if (img?.imageUrl) urls.push(img.imageUrl);
    }
  }

  if (Array.isArray(product.files)) {
    for (const f of product.files) {
      if (typeof f === "string") urls.push(f);
      else if (f?.fileUrl) urls.push(f.fileUrl);
    }
  }

  const attrs = product.attributes;
  if (attrs && typeof attrs === "object") {
    if (Array.isArray(attrs.variants)) {
      for (const v of attrs.variants) {
        if (!v || typeof v !== "object") continue;
        if (v.fileUrl) urls.push(v.fileUrl);
        if (v.downloadUrl) urls.push(v.downloadUrl);
        if (v.imageUrl) urls.push(v.imageUrl);
      }
    }
    if (Array.isArray(attrs.previewImages)) {
      for (const p of attrs.previewImages) {
        if (typeof p === "string") urls.push(p);
        else if (p?.imageUrl) urls.push(p.imageUrl);
      }
    }
  }

  return Array.from(
    new Set(urls.filter((u): u is string => typeof u === "string" && u.trim().length > 0))
  );
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = searchParams.get("shopId") || searchParams.get("shopSlug") || searchParams.get("slug");
    const productId = searchParams.get("id");
    const getCats = searchParams.get("categories");
    const categoryId = searchParams.get("categoryId");
    const limitParam = searchParams.get("limit");
    const offsetParam = searchParams.get("offset");
    const qParam = searchParams.get("q") || undefined;

    // 1. Tokopedia-style Navigation Blocker:
    // If a user types this API URL directly into the browser address bar (document navigation),
    // redirect them to the storefront / home page instead of exposing raw JSON.
    const secFetchMode = req.headers.get("sec-fetch-mode");
    const secFetchDest = req.headers.get("sec-fetch-dest");
    const acceptHeader = req.headers.get("accept") || "";

    const isDirectBrowserNavigation =
      secFetchMode === "navigate" ||
      secFetchDest === "document" ||
      (acceptHeader.includes("text/html") && !acceptHeader.includes("application/json"));

    if (isDirectBrowserNavigation) {
      const redirectTarget = productId ? `/products/${encodeURIComponent(productId)}` : "/";
      return NextResponse.redirect(new URL(redirectTarget, req.url), 307);
    }

    if (getCats === "true") {
      const categories = await getCategories();
      return NextResponse.json({ success: true, categories });
    }

    // 2. Determine if the caller is authorized merchant owner or platform admin
    let isOwner = false;
    try {
      const token = extractBearerToken(req);
      if (token) {
        const auth = await verifyFirebaseIdToken(token);
        if (auth.valid && auth.uid) {
          if (shopId) {
            const access = await verifyShopAuthorization(auth.uid, shopId, "products", token);
            isOwner = Boolean(access.authorized);
          } else if (auth.isAdmin) {
            isOwner = true;
          }
        }
      }
    } catch (_) { }

    // Helper: Strip sensitive digital product download URLs (fileUrl) from public responses
    const sanitizeProduct = (p: any) => {
      if (!p) return p;
      if (isOwner) return p; // Authorized store owner can see their own files in seller dashboard

      const safe = {
        ...p,
        files: [], // Do not expose files array to public visitors
        licenseKeys: [], // Never expose unused license keys / account credentials to public visitors
      };

      if (safe.attributes && typeof safe.attributes === "object") {
        const safeAttrs = { ...safe.attributes };
        if (Array.isArray(safeAttrs.variants)) {
          safeAttrs.variants = safeAttrs.variants.map((v: any) => {
            if (!v || typeof v !== "object") return v;
            const { fileUrl, downloadUrl, filePath, key, licenseKeys, licenseKeysText, ...cleanVariant } = v;
            return cleanVariant;
          });
        }
        safe.attributes = safeAttrs;
      }
      return safe;
    };

    if (productId) {
      const product = await getProductById(productId);
      if (!product) {
        return NextResponse.json({ success: false, error: "Produk tidak ditemukan." }, { status: 404 });
      }
      const [enriched] = await attachRealSoldCounts([product], true);
      return NextResponse.json(
        { success: true, product: sanitizeProduct(enriched) },
        { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
      );
    }

    if (shopId) {
      let products = await getProductsByShop(shopId);

      // If no products found, shopId might be a shop slug rather than shop UID — resolve from PostgreSQL shops
      if (products.length === 0) {
        try {
          const resolvedShop = await getShopByIdOrSlug(shopId);
          if (resolvedShop?.id && resolvedShop.id !== shopId) {
            products = await getProductsByShop(resolvedShop.id);
          }
        } catch (slugErr) {
          console.warn("[API PRODUCTS SLUG RESOLVE WARN]", slugErr);
        }
      }

      const enrichedShopProducts = await attachRealSoldCounts(products);
      return NextResponse.json({
        success: true,
        products: enrichedShopProducts.map(sanitizeProduct),
      });
    }

    // Default: Return public active products for homepage / market browsing (supports ?limit=&offset=&q=&instant=&minPrice=&maxPrice=&sort=)
    const parsedCatId = categoryId ? Number(categoryId) : undefined;
    const parsedLimit = limitParam ? Math.min(120, Math.max(1, Number(limitParam) || 24)) : 60;
    const parsedOffset = offsetParam ? Math.max(0, Number(offsetParam) || 0) : 0;
    const instantParam = searchParams.get("instant") === "true";
    const minPriceParam = searchParams.get("minPrice");
    const maxPriceParam = searchParams.get("maxPrice");
    const sortParam = searchParams.get("sort");
    const filterOptions = {
      instantOnly: instantParam,
      minPrice: minPriceParam !== null && minPriceParam !== "" ? Number(minPriceParam) : undefined,
      maxPrice: maxPriceParam !== null && maxPriceParam !== "" ? Number(maxPriceParam) : undefined,
      sort:
        sortParam === "price_asc" || sortParam === "price_desc" || sortParam === "popular" || sortParam === "newest"
          ? (sortParam as "price_asc" | "price_desc" | "popular" | "newest")
          : undefined,
    };

    const [products, totalCount] = await Promise.all([
      getAllActiveProducts(parsedCatId, parsedLimit, parsedOffset, qParam, filterOptions),
      limitParam !== null || offsetParam !== null || Boolean(qParam) || instantParam
        ? countActiveProducts(parsedCatId, qParam, filterOptions)
        : Promise.resolve(null),
    ]);
    const enrichedAllProducts = await attachRealSoldCounts(products);
    const total = totalCount !== null ? totalCount : enrichedAllProducts.length;
    return NextResponse.json({
      success: true,
      products: enrichedAllProducts.map(sanitizeProduct),
      pagination: {
        limit: parsedLimit,
        offset: parsedOffset,
        total,
        hasMore: parsedOffset + enrichedAllProducts.length < total,
      },
    });
  } catch (error: any) {
    console.error("[API PRODUCTS GET ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil data produk." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      shopId,
      categoryId,
      title,
      price,
      shortDescription,
      description,
      images,
      files,
      stockType,
      stockCount,
      demoUrl,
      licenseKeys,
      attributes,
    } = body;

    if (!shopId || !categoryId || !title || price === undefined) {
      return NextResponse.json(
        { success: false, error: "Field shopId, categoryId, title, dan price wajib diisi." },
        { status: 400 }
      );
    }

    // 1. RBAC & Shop Isolation Guard
    const internalSecret = req.headers.get("x-internal-secret");
    const isInternal = Boolean(process.env.INTERNAL_API_SECRET && internalSecret === process.env.INTERNAL_API_SECRET);

    let isVerifiedAdmin = false;

    if (!isInternal) {
      const token = extractBearerToken(req);
      if (!token) {
        return NextResponse.json(
          { success: false, error: "Otentikasi diperlukan. Header Authorization: Bearer <TOKEN> wajib disertakan." },
          { status: 401 }
        );
      }
      const auth = await verifyFirebaseIdToken(token);
      if (!auth.valid || !auth.uid) {
        return NextResponse.json(
          { success: false, error: auth.error || "Token autentikasi tidak valid atau telah kedaluwarsa." },
          { status: 401 }
        );
      }

      const shopAuth = await verifyShopAuthorization(auth.uid, shopId, "products", token);
      if (!shopAuth.authorized) {
        return NextResponse.json(
          { success: false, error: shopAuth.reason || "Akses ditolak: Anda tidak memiliki izin untuk mengelola produk toko ini." },
          { status: 403 }
        );
      }

      isVerifiedAdmin = shopAuth.isAdmin;
    }

    // 2. Subscription limit enforcement (fast COUNT query + parallel subscription lookup)
    let maxProducts = 5;
    let existingProductCount = 0;

    if (isVerifiedAdmin) {
      maxProducts = -1;
    } else {
      const [countRes, subRes] = await Promise.all([
        countProductsByShop(shopId),
        import("@/lib/database/subscription")
          .then(({ getShopSubscription }) => getShopSubscription(shopId))
          .catch(() => null),
      ]);
      existingProductCount = countRes;
      if (subRes?.maxProducts !== undefined) {
        maxProducts = subRes.maxProducts;
      }
    }

    if (maxProducts !== -1 && existingProductCount >= maxProducts) {
      return NextResponse.json(
        {
          success: false,
          error: `Batas kuota produk untuk paket berlangganan toko ini telah tercapai (Maksimal ${maxProducts} produk). Silakan tingkatkan ke Plan Plus (50), Pro (100), atau Prime (Unlimited) di menu Subscription.`,
        },
        { status: 400 }
      );
    }

    const newProduct = await createProduct({
      shopId,
      categoryId: Number(categoryId),
      title,
      price: Number(price),
      shortDescription,
      description,
      images,
      files,
      stockType,
      stockCount: Number(stockCount || 0),
      demoUrl,
      licenseKeys: Array.isArray(licenseKeys) ? licenseKeys : undefined,
      attributes,
    });

    return NextResponse.json({
      success: true,
      message: "Produk digital berhasil ditambahkan.",
      product: newProduct,
    });
  } catch (error: any) {
    console.error("[API PRODUCTS POST ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal menambahkan produk." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const {
      id,
      shopId,
      categoryId,
      title,
      price,
      shortDescription,
      description,
      images,
      files,
      stockType,
      stockCount,
      demoUrl,
      licenseKeys,
      attributes,
    } = body;

    if (!id || !shopId) {
      return NextResponse.json(
        { success: false, error: "Parameter id dan shopId wajib diisi." },
        { status: 400 }
      );
    }

    // RBAC & Shop Isolation Guard
    const internalSecret = req.headers.get("x-internal-secret");
    const isInternal = Boolean(process.env.INTERNAL_API_SECRET && internalSecret === process.env.INTERNAL_API_SECRET);

    if (!isInternal) {
      const token = extractBearerToken(req);
      if (!token) {
        return NextResponse.json(
          { success: false, error: "Otentikasi diperlukan. Header Authorization: Bearer <TOKEN> wajib disertakan." },
          { status: 401 }
        );
      }
      const auth = await verifyFirebaseIdToken(token);
      if (!auth.valid || !auth.uid) {
        return NextResponse.json(
          { success: false, error: auth.error || "Token autentikasi tidak valid atau telah kedaluwarsa." },
          { status: 401 }
        );
      }

      const shopAuth = await verifyShopAuthorization(auth.uid, shopId, "products");
      if (!shopAuth.authorized) {
        return NextResponse.json(
          { success: false, error: shopAuth.reason || "Akses ditolak: Anda tidak memiliki izin untuk mengedit produk toko ini." },
          { status: 403 }
        );
      }
    }

    // Snapshot existing asset URLs before updating so removed/replaced R2 files can be cleaned up
    const existingProduct = await getProductById(id);
    if (!existingProduct || existingProduct.shopId !== shopId) {
      return NextResponse.json(
        { success: false, error: "Produk tidak ditemukan atau tidak milik toko ini." },
        { status: 404 }
      );
    }
    const oldAssetUrls = collectProductAssetUrls(existingProduct);

    const updated = await updateProduct({
      id,
      shopId,
      categoryId: categoryId ? Number(categoryId) : undefined,
      title,
      price: price !== undefined ? Number(price) : undefined,
      shortDescription,
      description,
      stockType,
      stockCount: stockCount !== undefined ? Number(stockCount) : undefined,
      demoUrl,
      images,
      files,
      licenseKeys: Array.isArray(licenseKeys) ? licenseKeys : undefined,
      attributes,
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Produk tidak ditemukan atau tidak milik toko ini." },
        { status: 404 }
      );
    }

    // Delete any old R2 images/files that were removed or replaced during this edit
    const newAssetUrlSet = new Set(collectProductAssetUrls(updated));
    const removedAssetUrls = oldAssetUrls.filter((url) => !newAssetUrlSet.has(url));
    let deletedOldAssetsCount = 0;
    if (removedAssetUrls.length > 0) {
      deletedOldAssetsCount = await deleteR2ObjectsByUrls(removedAssetUrls);
    }

    // Fire-and-forget WhatsApp restock notifications if stock became available
    import("@/lib/database/restock-alert-db")
      .then(({ triggerRestockAlertsForProduct }) => triggerRestockAlertsForProduct(updated))
      .catch((err) => console.warn("[RESTOCK ALERT TRIGGER WARN]", err));

    return NextResponse.json({
      success: true,
      message: "Produk digital berhasil diperbarui.",
      product: updated,
      deletedOldAssetsCount,
    });
  } catch (error: any) {
    console.error("[API PRODUCTS PUT ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memperbarui produk." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const shopId = searchParams.get("shopId");

    if (!id || !shopId) {
      return NextResponse.json(
        { success: false, error: "Parameter id dan shopId wajib disertakan." },
        { status: 400 }
      );
    }

    // RBAC & Shop Isolation Guard
    const internalSecret = req.headers.get("x-internal-secret");
    const isInternal = Boolean(process.env.INTERNAL_API_SECRET && internalSecret === process.env.INTERNAL_API_SECRET);

    if (!isInternal) {
      const token = extractBearerToken(req);
      if (!token) {
        return NextResponse.json(
          { success: false, error: "Otentikasi diperlukan. Header Authorization: Bearer <TOKEN> wajib disertakan." },
          { status: 401 }
        );
      }
      const auth = await verifyFirebaseIdToken(token);
      if (!auth.valid || !auth.uid) {
        return NextResponse.json(
          { success: false, error: auth.error || "Token autentikasi tidak valid atau telah kedaluwarsa." },
          { status: 401 }
        );
      }

      const shopAuth = await verifyShopAuthorization(auth.uid, shopId, "products");
      if (!shopAuth.authorized) {
        return NextResponse.json(
          { success: false, error: shopAuth.reason || "Akses ditolak: Anda tidak memiliki izin untuk menghapus produk toko ini." },
          { status: 403 }
        );
      }
    }

    const deletedProduct = await deleteProduct(id, shopId);
    if (!deletedProduct) {
      return NextResponse.json(
        { success: false, error: "Produk tidak ditemukan atau gagal dihapus." },
        { status: 404 }
      );
    }

    // Delete ALL associated product assets (images, digital files, variant files/images) from Cloudflare R2
    const allAssetUrls = collectProductAssetUrls(deletedProduct);
    const deletedAssetsCount = await deleteR2ObjectsByUrls(allAssetUrls);

    return NextResponse.json({
      success: true,
      message: "Produk beserta seluruh gambar, file, dan data terkait berhasil dihapus permanen.",
      deletedAssetsCount,
    });
  } catch (error: any) {
    console.error("[API PRODUCTS DELETE ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal menghapus produk." },
      { status: 500 }
    );
  }
}
