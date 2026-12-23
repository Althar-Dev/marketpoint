import { NextResponse } from "next/server";
import { query, initDatabaseSchema } from "@/lib/database/db";

let tableReady = false;

async function ensureShopFollowersTable() {
  if (tableReady) return;
  await initDatabaseSchema();
  await query(`
    CREATE TABLE IF NOT EXISTS shop_followers (
      shop_id VARCHAR(128) NOT NULL,
      user_id VARCHAR(128) NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (shop_id, user_id)
    );
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_shop_followers_shop_id ON shop_followers(shop_id);
  `);
  tableReady = true;
}

/**
 * GET /api/shops/follow?shopId=<id>&userId=<uid>
 * Returns real-time follower count and whether userId is following the shop.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = searchParams.get("shopId")?.trim() || "";
    const userId = searchParams.get("userId")?.trim() || "";

    if (!shopId) {
      return NextResponse.json(
        { success: false, error: "Parameter shopId diperlukan." },
        { status: 400 }
      );
    }

    await ensureShopFollowersTable();

    const countRes = await query(
      `SELECT COUNT(*)::int AS count FROM shop_followers WHERE shop_id = $1`,
      [shopId]
    );
    const followersCount = Number(countRes.rows[0]?.count || 0);

    let isFollowing = false;
    if (userId) {
      const followRes = await query(
        `SELECT 1 FROM shop_followers WHERE shop_id = $1 AND user_id = $2 LIMIT 1`,
        [shopId, userId]
      );
      isFollowing = followRes.rows.length > 0;
    }

    return NextResponse.json({
      success: true,
      followersCount,
      isFollowing,
    });
  } catch (error: any) {
    console.error("[API SHOPS FOLLOW GET ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memuat data pengikut." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/shops/follow
 * Body: { shopId: string, userId: string, action: "follow" | "unfollow" }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const shopId = String(body?.shopId || "").trim();
    const userId = String(body?.userId || "").trim();
    const action = body?.action === "unfollow" ? "unfollow" : "follow";

    if (!shopId || !userId) {
      return NextResponse.json(
        { success: false, error: "shopId dan userId wajib diisi." },
        { status: 400 }
      );
    }

    await ensureShopFollowersTable();

    if (action === "follow") {
      await query(
        `INSERT INTO shop_followers (shop_id, user_id) VALUES ($1, $2) ON CONFLICT (shop_id, user_id) DO NOTHING`,
        [shopId, userId]
      );
    } else {
      await query(
        `DELETE FROM shop_followers WHERE shop_id = $1 AND user_id = $2`,
        [shopId, userId]
      );
    }

    const countRes = await query(
      `SELECT COUNT(*)::int AS count FROM shop_followers WHERE shop_id = $1`,
      [shopId]
    );
    const followersCount = Number(countRes.rows[0]?.count || 0);

    return NextResponse.json({
      success: true,
      followersCount,
      isFollowing: action === "follow",
    });
  } catch (error: any) {
    console.error("[API SHOPS FOLLOW POST ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memperbarui status pengikut." },
      { status: 500 }
    );
  }
}
