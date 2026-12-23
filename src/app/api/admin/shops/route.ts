import { NextResponse } from "next/server";
import { query, getClient, initDatabaseSchema } from "@/lib/database/db";
import { verifyAdminRequest, extractBearerToken } from "@/lib/server-auth";
import { firebaseConfig } from "@/firebase/config";
import { deleteR2ObjectsByUrls } from "@/lib/r2-cleanup";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function parseFsString(f: any): string {
  return f?.stringValue || "";
}

function parseFsBool(f: any): boolean {
  return f?.booleanValue === true;
}

function parseFsTimestamp(f: any): string | null {
  if (!f) return null;
  if (f.timestampValue) return f.timestampValue;
  if (f.stringValue) return f.stringValue;
  return null;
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

    const projectId = firebaseConfig.projectId || "marketpointid";
    const token = extractBearerToken(req);

    // 1. Fetch all shops from Firestore REST API (handling pagination)
    const firestoreShops: any[] = [];
    let pageToken: string | null = null;
    try {
      do {
        const url = new URL(
          `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops`
        );
        url.searchParams.set("pageSize", "200");
        if (pageToken) url.searchParams.set("pageToken", pageToken);

        const fsRes = await fetch(url.toString(), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        if (!fsRes.ok) break;
        const fsData = await fsRes.json();
        for (const doc of fsData.documents || []) {
          const docId = doc.name.split("/").pop();
          const f = doc.fields || {};
          const locFields = f.location?.mapValue?.fields || {};
          const city =
            parseFsString(locFields.city) ||
            parseFsString(f.city) ||
            parseFsString(locFields.province) ||
            parseFsString(f.province) ||
            "-";

          const isOfficial =
            parseFsBool(f.isOfficial) ||
            parseFsBool(f.official) ||
            parseFsBool(f.isOfficialStore);
          const isVerified =
            parseFsBool(f.isVerified) ||
            parseFsBool(f.verified) ||
            isOfficial;

          firestoreShops.push({
            id: docId,
            name: parseFsString(f.name) || parseFsString(f.shopName) || docId,
            slug: parseFsString(f.slug) || docId,
            logoUrl: parseFsString(f.logoUrl) || parseFsString(f.logo) || parseFsString(f.photoURL) || "",
            status: parseFsString(f.status) || "ACTIVE",
            city,
            province: parseFsString(locFields.province) || "",
            ownerId: parseFsString(f.ownerId) || docId,
            whatsapp: parseFsString(f.whatsapp) || "",
            email: parseFsString(f.email) || "",
            isVerified,
            isOfficial,
            createdAt: parseFsTimestamp(f.createdAt) || doc.createTime || null,
          });
        }
        pageToken = fsData.nextPageToken || null;
      } while (pageToken);
    } catch (fsErr) {
      console.warn("[ADMIN SHOPS FS WARN]", fsErr);
    }

    // 2. Fetch PostgreSQL aggregations per shop_id
    const [prodStatsRes, txStatsRes, reviewStatsRes, subRes, balRes] = await Promise.all([
      query(`
        SELECT shop_id AS "shopId", COUNT(id)::int AS "productsCount", COALESCE(SUM(sales_count), 0)::int AS "totalSales"
        FROM products
        WHERE status != 'ARCHIVED'
        GROUP BY shop_id
      `).catch(() => ({ rows: [] })),
      query(`
        SELECT
          shop_id AS "shopId",
          COUNT(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN 1 END)::int AS "totalOrders",
          COALESCE(SUM(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN COALESCE(net_amount, total_amount) ELSE 0 END), 0)::numeric AS "totalRevenue"
        FROM transactions
        WHERE shop_id IS NOT NULL
        GROUP BY shop_id
      `).catch(() => ({ rows: [] })),
      query(`
        SELECT shop_id AS "shopId", ROUND(AVG(rating), 1)::float AS "ratingAvg", COUNT(id)::int AS "totalReviews"
        FROM reviews
        WHERE shop_id IS NOT NULL
        GROUP BY shop_id
      `).catch(() => ({ rows: [] })),
      query(`
        SELECT shop_id AS "shopId", plan_id AS "planId", plan_name AS "planName", status AS "subStatus"
        FROM shop_subscriptions
      `).catch(() => ({ rows: [] })),
      query(`
        SELECT shop_id AS "shopId", active_balance AS "activeBalance", pending_balance AS "pendingBalance"
        FROM shop_balances
      `).catch(() => ({ rows: [] })),
    ]);

    const prodMap = new Map<string, { productsCount: number; totalSales: number }>();
    for (const r of prodStatsRes.rows || []) {
      prodMap.set(r.shopId, {
        productsCount: Number(r.productsCount || 0),
        totalSales: Number(r.totalSales || 0),
      });
    }

    const txMap = new Map<string, { totalOrders: number; totalRevenue: number }>();
    for (const r of txStatsRes.rows || []) {
      txMap.set(r.shopId, {
        totalOrders: Number(r.totalOrders || 0),
        totalRevenue: Number(r.totalRevenue || 0),
      });
    }

    const revMap = new Map<string, { ratingAvg: number; totalReviews: number }>();
    for (const r of reviewStatsRes.rows || []) {
      revMap.set(r.shopId, {
        ratingAvg: Number(r.ratingAvg || 0),
        totalReviews: Number(r.totalReviews || 0),
      });
    }

    const subMap = new Map<string, { planId: string; planName: string; subStatus: string }>();
    for (const r of subRes.rows || []) {
      subMap.set(r.shopId, {
        planId: r.planId || "free",
        planName: r.planName || "Free",
        subStatus: r.subStatus || "ACTIVE",
      });
    }

    const balMap = new Map<string, { activeBalance: number; pendingBalance: number }>();
    for (const r of balRes.rows || []) {
      balMap.set(r.shopId, {
        activeBalance: Number(r.activeBalance || 0),
        pendingBalance: Number(r.pendingBalance || 0),
      });
    }

    // Merge shops & include any shop_id found in PG products that may not have a Firestore doc
    const mergedMap = new Map<string, any>();

    for (const shop of firestoreShops) {
      const pStats = prodMap.get(shop.id) || prodMap.get(shop.slug) || { productsCount: 0, totalSales: 0 };
      const tStats = txMap.get(shop.id) || txMap.get(shop.slug) || { totalOrders: 0, totalRevenue: 0 };
      const rStats = revMap.get(shop.id) || revMap.get(shop.slug) || { ratingAvg: 0, totalReviews: 0 };
      const sInfo = subMap.get(shop.id) || subMap.get(shop.slug) || { planId: "free", planName: "Free", subStatus: "ACTIVE" };
      const bInfo = balMap.get(shop.id) || balMap.get(shop.slug) || { activeBalance: 0, pendingBalance: 0 };

      const isOfficial = Boolean(
        shop.isOfficial || sInfo.planId === "prime" || sInfo.planId === "admin"
      );
      const isVerified = Boolean(
        shop.isVerified || isOfficial || sInfo.planId === "pro"
      );

      mergedMap.set(shop.id, {
        ...shop,
        ...pStats,
        ...tStats,
        ...rStats,
        ...sInfo,
        ...bInfo,
        isOfficial,
        isVerified,
      });
    }

    for (const [shopIdKey, pStats] of prodMap.entries()) {
      const alreadyExists = Array.from(mergedMap.values()).some(
        (s) => s.id === shopIdKey || s.slug === shopIdKey
      );
      if (!alreadyExists) {
        const tStats = txMap.get(shopIdKey) || { totalOrders: 0, totalRevenue: 0 };
        const rStats = revMap.get(shopIdKey) || { ratingAvg: 0, totalReviews: 0 };
        const sInfo = subMap.get(shopIdKey) || { planId: "free", planName: "Free", subStatus: "ACTIVE" };
        const bInfo = balMap.get(shopIdKey) || { activeBalance: 0, pendingBalance: 0 };
        mergedMap.set(shopIdKey, {
          id: shopIdKey,
          name: shopIdKey,
          slug: shopIdKey,
          logoUrl: "",
          status: "ACTIVE",
          city: "-",
          province: "",
          ownerId: shopIdKey,
          whatsapp: "",
          email: "",
          isVerified: sInfo.planId === "pro" || sInfo.planId === "prime",
          isOfficial: sInfo.planId === "prime",
          createdAt: null,
          ...pStats,
          ...tStats,
          ...rStats,
          ...sInfo,
          ...bInfo,
        });
      }
    }

    const shops = Array.from(mergedMap.values()).sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB - tA;
    });

    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const stats = {
      totalShops: shops.length,
      activeShops: shops.filter((s) => s.status === "ACTIVE").length,
      suspendedShops: shops.filter((s) => s.status !== "ACTIVE").length,
      newLast30Days: shops.filter((s) => s.createdAt && new Date(s.createdAt).getTime() >= thirtyDaysAgo).length,
      officialVerified: shops.filter((s) => s.isVerified || s.isOfficial).length,
    };

    return NextResponse.json({
      success: true,
      shops,
      stats,
    });
  } catch (error: any) {
    console.error("[API ADMIN SHOPS GET ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil data toko." },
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
    const {
      shopId,
      status,
      isVerified,
      isOfficial,
      settlementPartnerApproved,
      isRiskRestricted,
      settlementDaysOverride,
      riskNote,
    } = body;

    if (!shopId) {
      return NextResponse.json({ success: false, error: "shopId wajib diisi." }, { status: 400 });
    }

    const token = extractBearerToken(req);
    const projectId = firebaseConfig.projectId || "marketpointid";

    const updateMasks: string[] = ["updatedAt"];
    const fields: Record<string, any> = {
      updatedAt: { timestampValue: new Date().toISOString() },
    };

    if (status === "ACTIVE" || status === "SUSPENDED") {
      updateMasks.push("status");
      fields.status = { stringValue: status };
    }
    if (typeof isVerified === "boolean") {
      updateMasks.push("isVerified", "verified");
      fields.isVerified = { booleanValue: isVerified };
      fields.verified = { booleanValue: isVerified };
    }
    if (typeof isOfficial === "boolean") {
      updateMasks.push("isOfficial", "official", "isOfficialStore");
      fields.isOfficial = { booleanValue: isOfficial };
      fields.official = { booleanValue: isOfficial };
      fields.isOfficialStore = { booleanValue: isOfficial };
    }
    if (typeof settlementPartnerApproved === "boolean") {
      updateMasks.push("settlementPartnerApproved", "isOfficialPartner");
      fields.settlementPartnerApproved = { booleanValue: settlementPartnerApproved };
      fields.isOfficialPartner = { booleanValue: settlementPartnerApproved };
    }
    if (typeof isRiskRestricted === "boolean") {
      updateMasks.push("isRiskRestricted");
      fields.isRiskRestricted = { booleanValue: isRiskRestricted };
    }
    if (settlementDaysOverride !== undefined) {
      updateMasks.push("settlementDaysOverride");
      const parsedDays = Number(settlementDaysOverride);
      if (settlementDaysOverride === null || !parsedDays || parsedDays < 2) {
        fields.settlementDaysOverride = { nullValue: null };
      } else {
        fields.settlementDaysOverride = { integerValue: String(Math.min(60, Math.round(parsedDays))) };
      }
    }
    if (typeof riskNote === "string") {
      updateMasks.push("riskNote");
      fields.riskNote = { stringValue: riskNote.trim() };
    }

    const patchUrl = new URL(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}`
    );
    for (const m of updateMasks) {
      patchUrl.searchParams.append("updateMask.fieldPaths", m);
    }

    const fsRes = await fetch(patchUrl.toString(), {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ fields }),
    });

    if (!fsRes.ok) {
      const errText = await fsRes.text();
      return NextResponse.json(
        { success: false, error: `Gagal memperbarui toko di Firestore: ${errText}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Status toko berhasil diperbarui.",
    });
  } catch (error: any) {
    console.error("[API ADMIN SHOPS PATCH ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memperbarui toko." },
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
    let shopId = searchParams.get("shopId");
    if (!shopId) {
      const body = await req.json().catch(() => ({}));
      shopId = body?.shopId;
    }

    if (!shopId || typeof shopId !== "string") {
      return NextResponse.json(
        { success: false, error: "Parameter shopId wajib disertakan." },
        { status: 400 }
      );
    }

    const token = extractBearerToken(req);
    const projectId = firebaseConfig.projectId || "marketpointid";
    const apiKey = firebaseConfig.apiKey;
    const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    const r2Urls: string[] = [];
    const shopIdentifiers = new Set<string>([shopId]);
    let ownerId = shopId;
    let shopName = shopId;

    // 1. Read Firestore shop document to collect shop assets (logo/banner), slug, and ownerId
    try {
      const fsRes = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}?key=${apiKey}`,
        { headers: authHeaders, cache: "no-store" }
      );
      if (fsRes.ok) {
        const fsJson = await fsRes.json();
        const f = fsJson.fields || {};
        shopName = parseFsString(f.name) || parseFsString(f.shopName) || shopId;
        const slug = parseFsString(f.slug);
        if (slug) shopIdentifiers.add(slug);
        const parsedOwner = parseFsString(f.ownerId);
        if (parsedOwner) ownerId = parsedOwner;

        const logo = parseFsString(f.logoUrl) || parseFsString(f.logo);
        const banner = parseFsString(f.bannerUrl) || parseFsString(f.banner);
        if (logo) r2Urls.push(logo);
        if (banner) r2Urls.push(banner);
      }
    } catch (fsErr) {
      console.warn("[ADMIN SHOP DELETE FS READ WARN]", fsErr);
    }

    await initDatabaseSchema();
    const shopIdsArr = Array.from(shopIdentifiers);

    // 2. Collect all product R2 URLs (images, files, variant fileUrls) before deleting DB records
    const [prodRes, imgRes, fileRes] = await Promise.all([
      query(`SELECT id, attributes FROM products WHERE shop_id = ANY($1::varchar[])`, [shopIdsArr]),
      query(
        `SELECT image_url FROM product_images WHERE product_id IN (SELECT id FROM products WHERE shop_id = ANY($1::varchar[]))`,
        [shopIdsArr]
      ),
      query(
        `SELECT file_url FROM product_files WHERE product_id IN (SELECT id FROM products WHERE shop_id = ANY($1::varchar[]))`,
        [shopIdsArr]
      ),
    ]);

    for (const r of imgRes.rows || []) {
      if (r.image_url) r2Urls.push(r.image_url);
    }
    for (const r of fileRes.rows || []) {
      if (r.file_url) r2Urls.push(r.file_url);
    }
    for (const p of prodRes.rows || []) {
      const variants = p.attributes?.variants;
      if (Array.isArray(variants)) {
        for (const v of variants) {
          if (v?.fileUrl) r2Urls.push(v.fileUrl);
          if (v?.downloadUrl) r2Urls.push(v.downloadUrl);
        }
      }
    }

    // 3. Delete all shop-related PostgreSQL records atomically
    let deletedProductsCount = 0;
    const client = await getClient();
    try {
      await client.query("BEGIN");
      await client.query(
        `DELETE FROM reseller_products WHERE product_id IN (SELECT id FROM products WHERE shop_id = ANY($1::varchar[]))`,
        [shopIdsArr]
      );
      await client.query(
        `DELETE FROM product_license_keys WHERE product_id IN (SELECT id FROM products WHERE shop_id = ANY($1::varchar[]))`,
        [shopIdsArr]
      );
      await client.query(
        `DELETE FROM product_files WHERE product_id IN (SELECT id FROM products WHERE shop_id = ANY($1::varchar[]))`,
        [shopIdsArr]
      );
      await client.query(
        `DELETE FROM product_images WHERE product_id IN (SELECT id FROM products WHERE shop_id = ANY($1::varchar[]))`,
        [shopIdsArr]
      );
      await client.query(`DELETE FROM reviews WHERE shop_id = ANY($1::varchar[])`, [shopIdsArr]);
      const delProdRes = await client.query(
        `DELETE FROM products WHERE shop_id = ANY($1::varchar[])`,
        [shopIdsArr]
      );
      deletedProductsCount = delProdRes.rowCount || 0;
      await client.query(`DELETE FROM shop_subscriptions WHERE shop_id = ANY($1::varchar[])`, [shopIdsArr]);
      await client.query(`DELETE FROM shop_balances WHERE shop_id = ANY($1::varchar[])`, [shopIdsArr]);
      await client.query("COMMIT");
    } catch (dbErr) {
      await client.query("ROLLBACK");
      throw dbErr;
    } finally {
      client.release();
    }

    // 4. Delete all collected images & files in Cloudflare R2
    const deletedR2Count = await deleteR2ObjectsByUrls(r2Urls);

    // 5. Cleanup Firestore subcollections (admins, audit_logs, vouchers, orders, customers) & reset staff/owner users
    const staffUids: string[] = [];
    const subcollections = ["admins", "audit_logs", "vouchers", "orders", "customers"];
    for (const sub of subcollections) {
      try {
        const listRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}/${sub}?pageSize=300&key=${apiKey}`,
          { headers: authHeaders, cache: "no-store" }
        );
        if (!listRes.ok) continue;
        const listData = await listRes.json();
        const docs = listData.documents || [];
        for (const subDoc of docs) {
          if (sub === "admins") {
            const staffUid = parseFsString(subDoc.fields?.userId);
            if (staffUid) staffUids.push(staffUid);
          }
          await fetch(`https://firestore.googleapis.com/v1/${subDoc.name}?key=${apiKey}`, {
            method: "DELETE",
            headers: authHeaders,
          }).catch(() => {});
        }
      } catch (subErr) {
        console.warn(`[ADMIN SHOP DELETE SUB ${sub} WARN]`, subErr);
      }
    }

    // Reset staff user records linked to this shop
    for (const sUid of Array.from(new Set(staffUids))) {
      await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${sUid}?updateMask.fieldPaths=isStaff&updateMask.fieldPaths=staffShopId&updateMask.fieldPaths=activeShopId&key=${apiKey}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", ...authHeaders },
          body: JSON.stringify({
            fields: {
              isStaff: { booleanValue: false },
              staffShopId: { nullValue: null },
              activeShopId: { nullValue: null },
            },
          }),
        }
      ).catch(() => {});
    }

    // Reset owner user record
    if (ownerId) {
      await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${ownerId}?updateMask.fieldPaths=hasShop&updateMask.fieldPaths=hasOwnShop&updateMask.fieldPaths=activeShopId&updateMask.fieldPaths=shopSlug&key=${apiKey}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", ...authHeaders },
          body: JSON.stringify({
            fields: {
              hasShop: { booleanValue: false },
              hasOwnShop: { booleanValue: false },
              activeShopId: { nullValue: null },
              shopSlug: { nullValue: null },
            },
          }),
        }
      ).catch(() => {});
    }

    // Finally delete the main shop document
    await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}?key=${apiKey}`,
      {
        method: "DELETE",
        headers: authHeaders,
      }
    ).catch(() => {});

    return NextResponse.json({
      success: true,
      message: `Toko "${shopName}" berhasil dihapus beserta ${deletedProductsCount} produk, ${deletedR2Count} file/gambar R2, dan seluruh data terkait.`,
    });
  } catch (error: any) {
    console.error("[API ADMIN SHOPS DELETE ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal menghapus toko." },
      { status: 500 }
    );
  }
}
