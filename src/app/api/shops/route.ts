import { NextResponse } from "next/server";
import { query } from "@/lib/database/db";
import {
  getAllShops,
  getShopByIdOrSlug,
  upsertShop,
  patchShop,
  deleteShopById,
  syncAllShopsFromFirestore,
} from "@/lib/database/shop-db";
import {
  extractBearerToken,
  verifyFirebaseIdToken,
  verifyAdminRequest,
  verifyShopAuthorization,
} from "@/lib/server-auth";

export const dynamic = "force-dynamic";

async function getRatingMap(): Promise<Map<string, { ratingAvg: number; totalReviews: number }>> {
  const ratingMap = new Map<string, { ratingAvg: number; totalReviews: number }>();
  try {
    const reviewRes = await query(`
      SELECT shop_id as "shopId", ROUND(AVG(rating), 1)::float as "ratingAvg", COUNT(id)::int as "totalReviews"
      FROM reviews
      GROUP BY shop_id
    `);
    for (const r of reviewRes.rows || []) {
      ratingMap.set(String(r.shopId), {
        ratingAvg: Number(r.ratingAvg) || 0,
        totalReviews: Number(r.totalReviews) || 0,
      });
    }
  } catch (err) {
    console.warn("[API SHOPS RATINGS WARN]", err);
  }
  return ratingMap;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const idOrSlug = searchParams.get("id") || searchParams.get("slug");

    if (idOrSlug) {
      const [shop, ratingMap] = await Promise.all([
        getShopByIdOrSlug(idOrSlug),
        getRatingMap(),
      ]);
      if (!shop) {
        return NextResponse.json({ success: false, error: "Toko tidak ditemukan." }, { status: 404 });
      }
      const stats = ratingMap.get(shop.id) || ratingMap.get(shop.slug) || { ratingAvg: 0, totalReviews: 0 };
      return NextResponse.json({
        success: true,
        shop: {
          ...shop,
          ratingAvg: stats.ratingAvg,
          totalReviews: stats.totalReviews,
        },
      });
    }

    const [shops, ratingMap] = await Promise.all([getAllShops(), getRatingMap()]);
    const enriched = shops.map((shop) => {
      const stats = ratingMap.get(shop.id) || ratingMap.get(shop.slug) || { ratingAvg: 0, totalReviews: 0 };
      const isOfficial = Boolean(shop.isOfficial || shop.official || shop.slug === "marketpoint" || shop.id === "marketpoint");
      const isVerified = Boolean(shop.isVerified || shop.verified || isOfficial);
      return {
        ...shop,
        isOfficial,
        official: isOfficial,
        isVerified,
        verified: isVerified,
        city: shop.location || shop.extraData?.city || "Indonesia",
        ratingAvg: stats.ratingAvg,
        totalReviews: stats.totalReviews,
      };
    });

    return NextResponse.json({ success: true, shops: enriched });
  } catch (err: any) {
    console.error("[API SHOPS GET ERROR]", err);
    return NextResponse.json({ success: true, shops: [] });
  }
}

export async function POST(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action");

    // Admin force-sync all shops from Firestore -> PostgreSQL
    if (action === "sync") {
      const adminAuth = await verifyAdminRequest(req);
      if (!adminAuth.authorized) {
        return NextResponse.json(
          { success: false, error: adminAuth.error || "Akses admin diperlukan." },
          { status: 403 }
        );
      }
      const result = await syncAllShopsFromFirestore();
      return NextResponse.json({
        success: true,
        ...result,
        message: `Berhasil menyinkronkan ${result.synced} toko dari Firestore ke PostgreSQL.`,
      });
    }

    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json({ success: false, error: "Autentikasi diperlukan." }, { status: 401 });
    }
    const auth = await verifyFirebaseIdToken(token);
    if (!auth.valid || !auth.uid) {
      return NextResponse.json({ success: false, error: "Token autentikasi tidak valid." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const shopId = String(body.id || body.shopId || auth.uid).trim();

    if (!auth.isAdmin && shopId !== auth.uid) {
      const access = await verifyShopAuthorization(auth.uid, shopId, undefined, token);
      if (!access.authorized) {
        return NextResponse.json({ success: false, error: "Akses ditolak." }, { status: 403 });
      }
    }

    const saved = await upsertShop({
      ...body,
      id: shopId,
      ownerId: body.ownerId || auth.uid,
    });

    return NextResponse.json({ success: true, shop: saved });
  } catch (err: any) {
    console.error("[API SHOPS POST ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal menyimpan data toko." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json({ success: false, error: "Autentikasi diperlukan." }, { status: 401 });
    }
    const auth = await verifyFirebaseIdToken(token);
    if (!auth.valid || !auth.uid) {
      return NextResponse.json({ success: false, error: "Token autentikasi tidak valid." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const shopId = String(body.id || body.shopId || "").trim();
    if (!shopId) {
      return NextResponse.json({ success: false, error: "Parameter shopId wajib diisi." }, { status: 400 });
    }

    const isAdminReq = auth.isAdmin || (await verifyAdminRequest(req)).authorized;
    if (!isAdminReq && shopId !== auth.uid) {
      const access = await verifyShopAuthorization(auth.uid, shopId, "products", token);
      if (!access.authorized) {
        return NextResponse.json({ success: false, error: "Akses ditolak untuk mengubah toko ini." }, { status: 403 });
      }
    }

    const { id: _id, shopId: _sid, ...patch } = body;
    // Prevent non-admins from self-granting official/verified flags unless updating via subscription
    if (!isAdminReq && !patch._allowBadgeSync) {
      delete patch.isOfficial;
      delete patch.official;
      delete patch.isVerified;
      delete patch.verified;
    }
    delete patch._allowBadgeSync;

    const updated = await patchShop(shopId, patch);
    return NextResponse.json({ success: true, shop: updated });
  } catch (err: any) {
    console.error("[API SHOPS PATCH ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal memperbarui data toko." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const adminAuth = await verifyAdminRequest(req);
    if (!adminAuth.authorized) {
      return NextResponse.json({ success: false, error: "Akses admin diperlukan." }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json({ success: false, error: "Parameter id wajib diisi." }, { status: 400 });
    }
    const deleted = await deleteShopById(id);
    return NextResponse.json({ success: true, deleted });
  } catch (err: any) {
    console.error("[API SHOPS DELETE ERROR]", err);
    return NextResponse.json({ success: false, error: err?.message || "Gagal menghapus toko." }, { status: 500 });
  }
}
