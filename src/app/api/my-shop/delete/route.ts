import { NextResponse } from "next/server";
import { query, getClient, initDatabaseSchema } from "@/lib/database/db";
import { extractBearerToken, verifyFirebaseIdToken } from "@/lib/server-auth";
import { firebaseConfig } from "@/firebase/config";

export const dynamic = "force-dynamic";

/**
 * POST /api/my-shop/delete
 * Delete shop permanently:
 * 1. Checks user authorization (must be shop owner)
 * 2. Checks confirmation text
 * 3. Verifies no active pending transactions, disputes, or escrow funds
 * 4. Deletes shop products, images, files, licenses, subscriptions in Postgres
 * 5. Cleans up Firestore records
 */
export async function POST(req: Request) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Otentikasi diperlukan: Header Authorization Bearer wajib disertakan." },
        { status: 401 }
      );
    }

    const auth = await verifyFirebaseIdToken(token);
    if (!auth.valid || !auth.uid) {
      return NextResponse.json(
        { success: false, error: auth.error || "Sesi login tidak valid atau telah kedaluwarsa." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { shopId, confirmationName } = body;

    if (!shopId || typeof shopId !== "string") {
      return NextResponse.json(
        { success: false, error: "ID toko (shopId) wajib disertakan." },
        { status: 400 }
      );
    }

    const projectId = firebaseConfig.projectId || "marketpointid";
    const apiKey = firebaseConfig.apiKey;

    // 1. Fetch shop doc from Firestore
    let shopData: any = null;
    try {
      const fsRes = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}?key=${apiKey}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }
      );

      if (fsRes.ok) {
        const fsJson = await fsRes.json();
        const fields = fsJson.fields || {};
        shopData = {
          id: shopId,
          name: fields.name?.stringValue || fields.shopName?.stringValue || "",
          ownerId: fields.ownerId?.stringValue || "",
        };
      }
    } catch (fsErr) {
      console.warn("[SHOP DELETE FS FETCH WARN]", fsErr);
    }

    // 2. Authorization check: Only actual owner can delete
    const isDirectOwner = auth.uid === shopId;
    const isOwnerByField = shopData && shopData.ownerId === auth.uid;

    if (!isDirectOwner && !isOwnerByField && !auth.isAdmin) {
      return NextResponse.json(
        { success: false, error: "Akses ditolak: Hanya pemilik toko yang berhak menghapus toko ini." },
        { status: 403 }
      );
    }

    // 3. Confirmation check: Must match shop name or 'HAPUS TOKO'
    const expectedName = (shopData?.name || "").trim().toLowerCase();
    const cleanInput = (confirmationName || "").trim().toLowerCase();

    const isMatch =
      cleanInput === "hapus toko" ||
      cleanInput === "hapus" ||
      (expectedName && cleanInput === expectedName);

    if (!isMatch) {
      return NextResponse.json(
        {
          success: false,
          error: `Teks konfirmasi salah. Silakan ketik "${shopData?.name || "HAPUS TOKO"}" untuk melanjutkan.`,
        },
        { status: 400 }
      );
    }

    // 4. PostgreSQL Constraints Check
    await initDatabaseSchema();

    // 4a. Check pending / ongoing transactions
    try {
      const pendingTrx = await query(
        `SELECT COUNT(id)::int as count FROM transactions 
         WHERE shop_id = $1 AND status IN ('PENDING', 'UNPAID', 'PROCESSING', 'DISPUTED')`,
        [shopId]
      );
      const pendingCount = pendingTrx.rows?.[0]?.count || 0;
      if (pendingCount > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Toko tidak dapat dihapus karena masih ada ${pendingCount} pesanan yang sedang berjalan. Harap selesaikan atau batalkan pesanan tersebut terlebih dahulu.`,
          },
          { status: 400 }
        );
      }
    } catch (txErr) {
      console.warn("[CHECK PENDING TRX WARN]", txErr);
    }

    // 4b. Check ongoing disputes
    try {
      const activeDisputes = await query(
        `SELECT COUNT(id)::int as count FROM disputes 
         WHERE seller_id = $1 AND status IN ('OPEN', 'PENDING_SELLER', 'IN_MEDIATION')`,
        [shopId]
      );
      const disputeCount = activeDisputes.rows?.[0]?.count || 0;
      if (disputeCount > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Toko tidak dapat dihapus karena masih memiliki ${disputeCount} komplain/sengketa yang belum selesai.`,
          },
          { status: 400 }
        );
      }
    } catch (dispErr) {
      console.warn("[CHECK ACTIVE DISPUTES WARN]", dispErr);
    }

    // 4c. Check pending balance (escrow)
    try {
      const balRes = await query(
        `SELECT pending_balance, active_balance FROM shop_balances WHERE shop_id = $1`,
        [shopId]
      );
      const row = balRes.rows?.[0];
      if (row && Number(row.pending_balance) > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Toko masih memiliki saldo tertahan (escrow) sebesar Rp ${Number(row.pending_balance).toLocaleString("id-ID")}. Harap tunggu hingga pesanan selesai dan saldo dicairkan.`,
          },
          { status: 400 }
        );
      }
    } catch (balErr) {
      console.warn("[CHECK BALANCE WARN]", balErr);
    }

    // 5. Delete products and cleanup database records
    const client = await getClient();
    try {
      await client.query("BEGIN");

      // Cascading delete helper
      await client.query(
        `DELETE FROM product_license_keys WHERE product_id IN (SELECT id FROM products WHERE shop_id = $1)`,
        [shopId]
      );
      await client.query(
        `DELETE FROM product_files WHERE product_id IN (SELECT id FROM products WHERE shop_id = $1)`,
        [shopId]
      );
      await client.query(
        `DELETE FROM product_images WHERE product_id IN (SELECT id FROM products WHERE shop_id = $1)`,
        [shopId]
      );
      await client.query(`DELETE FROM products WHERE shop_id = $1`, [shopId]);
      await client.query(`DELETE FROM shop_subscriptions WHERE shop_id = $1`, [shopId]);

      await client.query("COMMIT");
    } catch (dbErr: any) {
      await client.query("ROLLBACK");
      console.error("[SHOP DELETE DB ERROR]", dbErr);
      return NextResponse.json(
        { success: false, error: "Gagal menghapus produk dan data toko dari basis data." },
        { status: 500 }
      );
    } finally {
      client.release();
    }

    // 6. Delete or mark deleted in Firestore REST API
    try {
      // Delete shop document
      await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}?key=${apiKey}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      // Update owner's user document
      const userPatchUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${auth.uid}?updateMask.fieldPaths=hasShop&updateMask.fieldPaths=hasOwnShop&updateMask.fieldPaths=activeShopId&updateMask.fieldPaths=shopSlug&key=${apiKey}`;
      await fetch(userPatchUrl, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fields: {
            hasShop: { booleanValue: false },
            hasOwnShop: { booleanValue: false },
            activeShopId: { nullValue: null },
            shopSlug: { nullValue: null },
          },
        }),
      });
    } catch (fsDelErr) {
      console.warn("[FIRESTORE DELETE REST WARN]", fsDelErr);
    }

    return NextResponse.json({
      success: true,
      message: "Toko dan seluruh katalog produk berhasil dihapus secara permanen.",
    });
  } catch (error: any) {
    console.error("[SHOP DELETE API ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Terjadi kesalahan internal saat menghapus toko." },
      { status: 500 }
    );
  }
}

