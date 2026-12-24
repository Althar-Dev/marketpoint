import { NextResponse } from "next/server";
import { query, getClient, initDatabaseSchema } from "@/lib/database/db";
import { extractBearerToken, verifyFirebaseIdToken } from "@/lib/server-auth";
import { firebaseConfig } from "@/firebase/config";

export const dynamic = "force-dynamic";

/**
 * POST /api/my-shop/transfer
 * Transfer ownership of a shop to another registered user:
 * 1. Checks current owner authorization
 * 2. Validates target user by email (must exist, not self, no existing shop)
 * 3. Verifies no pending blockers (disputes, active ongoing orders)
 * 4. Updates PostgreSQL tables (products, shop_balances, subscriptions, transactions, reviews)
 * 5. Migrates Firestore records (shops/{targetUid}, updates users/{auth.uid} and users/{targetUid})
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
    const { shopId, targetEmail, confirmationName, keepAsStaff } = body;

    if (!shopId || typeof shopId !== "string") {
      return NextResponse.json(
        { success: false, error: "ID toko (shopId) wajib disertakan." },
        { status: 400 }
      );
    }

    if (!targetEmail || typeof targetEmail !== "string" || !targetEmail.trim()) {
      return NextResponse.json(
        { success: false, error: "Email pengguna penerima wajib diisi." },
        { status: 400 }
      );
    }

    const cleanTargetEmail = targetEmail.trim().toLowerCase();
    const callerEmail = (auth.email || "").trim().toLowerCase();

    if (callerEmail && cleanTargetEmail === callerEmail) {
      return NextResponse.json(
        { success: false, error: "Anda tidak dapat mentransfer toko ke akun email Anda sendiri." },
        { status: 400 }
      );
    }

    const projectId = firebaseConfig.projectId || "marketpointid";
    const apiKey = firebaseConfig.apiKey;

    // 1. Fetch current shop doc from Firestore
    let rawShopDoc: any = null;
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
        rawShopDoc = await fsRes.json();
        const fields = rawShopDoc.fields || {};
        shopData = {
          id: shopId,
          name: fields.name?.stringValue || fields.shopName?.stringValue || "",
          slug: fields.slug?.stringValue || shopId,
          ownerId: fields.ownerId?.stringValue || "",
          description: fields.description?.stringValue || "",
        };
      }
    } catch (fsErr) {
      console.warn("[SHOP TRANSFER FS FETCH WARN]", fsErr);
    }

    if (!shopData) {
      return NextResponse.json(
        { success: false, error: "Data toko tidak ditemukan di sistem." },
        { status: 404 }
      );
    }

    // 2. Authorization check: Only actual owner can transfer
    const isDirectOwner = auth.uid === shopId;
    const isOwnerByField = shopData.ownerId === auth.uid;

    if (!isDirectOwner && !isOwnerByField && !auth.isAdmin) {
      return NextResponse.json(
        { success: false, error: "Akses ditolak: Hanya pemilik utama toko yang berhak mentransfer kepemilikan toko." },
        { status: 403 }
      );
    }

    // 3. Confirmation check: Must match shop name or 'TRANSFER TOKO'
    const expectedName = (shopData.name || "").trim().toLowerCase();
    const cleanInput = (confirmationName || "").trim().toLowerCase();

    const isMatch =
      cleanInput === "transfer toko" ||
      cleanInput === "transfer" ||
      (expectedName && cleanInput === expectedName);

    if (!isMatch) {
      return NextResponse.json(
        {
          success: false,
          error: `Teks konfirmasi salah. Silakan ketik "${shopData.name}" atau "TRANSFER TOKO" untuk melanjutkan.`,
        },
        { status: 400 }
      );
    }

    // 4. Find target user by email in Firestore
    const queryUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery?key=${apiKey}`;
    const userQueryRes = await fetch(queryUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "users" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "email" },
              op: "EQUAL",
              value: { stringValue: cleanTargetEmail },
            },
          },
          limit: 1,
        },
      }),
    });

    if (!userQueryRes.ok) {
      return NextResponse.json(
        { success: false, error: "Gagal memverifikasi data pengguna penerima." },
        { status: 500 }
      );
    }

    const queryData = await userQueryRes.json();
    const targetDocObj = Array.isArray(queryData) ? queryData.find((item: any) => item.document) : null;
    const targetDoc = targetDocObj?.document;

    if (!targetDoc || !targetDoc.name) {
      return NextResponse.json(
        {
          success: false,
          error: `Pengguna dengan email "${targetEmail}" tidak ditemukan di MarketPoint. Pastikan penerima telah terdaftar.`,
        },
        { status: 404 }
      );
    }

    const targetUid = targetDoc.name.split("/").pop();
    const targetFields = targetDoc.fields || {};

    if (targetUid === auth.uid) {
      return NextResponse.json(
        { success: false, error: "Anda tidak dapat mentransfer toko ke akun Anda sendiri." },
        { status: 400 }
      );
    }

    const targetHasShop = targetFields.hasShop?.booleanValue === true;
    if (targetHasShop) {
      return NextResponse.json(
        {
          success: false,
          error: `Pengguna (${targetEmail}) sudah memiliki toko aktif di MarketPoint. Satu akun hanya dapat memiliki satu toko utama.`,
        },
        { status: 400 }
      );
    }

    // 5. Constraints Check in PostgreSQL
    await initDatabaseSchema();

    // 5a. Check active ongoing disputes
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
            error: `Toko tidak dapat ditransfer karena masih memiliki ${disputeCount} sengketa/komplain pembeli yang belum selesai.`,
          },
          { status: 400 }
        );
      }
    } catch (dispErr) {
      console.warn("[CHECK ACTIVE DISPUTES WARN]", dispErr);
    }

    // 5b. Check pending ongoing transactions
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
            error: `Toko tidak dapat ditransfer karena masih ada ${pendingCount} pesanan yang sedang berjalan. Harap selesaikan pesanan terlebih dahulu.`,
          },
          { status: 400 }
        );
      }
    } catch (txErr) {
      console.warn("[CHECK PENDING TRX WARN]", txErr);
    }

    // 6. Create new shop document in Firestore FIRST and verify it succeeds before mutating DB or deleting old shop
    const nowIso = new Date().toISOString();
    const existingFields = rawShopDoc?.fields || {};
      const newShopFields = {
      ...existingFields,
      ownerId: { stringValue: targetUid },
      userId: { stringValue: targetUid },
      transferredFrom: { stringValue: auth.uid },
      transferredFromEmail: { stringValue: callerEmail || auth.uid },
      transferredAt: { timestampValue: nowIso },
      updatedAt: { timestampValue: nowIso },
    };

    const createShopRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops?documentId=${targetUid}&key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ fields: newShopFields }),
      }
    );

    if (!createShopRes.ok) {
      const errText = await createShopRes.text().catch(() => "");
      console.error("[SHOP TRANSFER CREATE FIRESTORE SHOP FAILED]", createShopRes.status, errText);
      return NextResponse.json(
        {
          success: false,
          error:
            createShopRes.status === 403
              ? "Izin Firestore ditolak saat membuat dokumen toko penerima. Pastikan firestore.rules terbaru sudah di-deploy."
              : "Gagal memindahkan dokumen toko ke akun penerima di Firestore.",
        },
        { status: 500 }
      );
    }

    // 7. Migrate PostgreSQL Data to new shop ID (targetUid)
    const client = await getClient();
    try {
      await client.query("BEGIN");

      await client.query(`UPDATE products SET shop_id = $1 WHERE shop_id = $2`, [targetUid, shopId]);
      await client.query(`UPDATE shop_balances SET shop_id = $1 WHERE shop_id = $2`, [targetUid, shopId]);
      await client.query(`UPDATE shop_subscriptions SET shop_id = $1 WHERE shop_id = $2`, [targetUid, shopId]);
      await client.query(`UPDATE transactions SET shop_id = $1 WHERE shop_id = $2`, [targetUid, shopId]);
      await client.query(`UPDATE reviews SET shop_id = $1 WHERE shop_id = $2`, [targetUid, shopId]);

      await client.query("COMMIT");
    } catch (dbErr: any) {
      await client.query("ROLLBACK");
      console.error("[SHOP TRANSFER DB ERROR]", dbErr);
      // Rollback newly created Firestore shop doc if PostgreSQL migration failed
      await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${targetUid}?key=${apiKey}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      ).catch(() => {});
      return NextResponse.json(
        { success: false, error: "Gagal memigrasi data produk dan transaksi di basis data." },
        { status: 500 }
      );
    } finally {
      client.release();
    }

    // 8. Finalize remaining Firestore updates (staff, audit log, recipient user, old shop cleanup, former owner user)
    try {
      // If keepAsStaff is requested, add old owner as CO_OWNER in shops/{targetUid}/admins
      if (keepAsStaff) {
        const adminId = `admin-${auth.uid}`;
        const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${targetUid}/admins?documentId=${adminId}&key=${apiKey}`;
        const staffRes = await fetch(adminDocUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            fields: {
              userId: { stringValue: auth.uid },
              email: { stringValue: callerEmail || auth.uid },
              role: { stringValue: "CO_OWNER" },
              roleLabel: { stringValue: "Co-Owner" },
              status: { stringValue: "ACTIVE" },
              createdAt: { timestampValue: nowIso },
              permissions: {
                mapValue: {
                  fields: {
                    products: { booleanValue: true },
                    finance: { booleanValue: true },
                    chat: { booleanValue: true },
                  },
                },
              },
            },
          }),
        });
        if (!staffRes.ok) {
          console.warn("[ADD CO-OWNER WARN]", staffRes.status, await staffRes.text().catch(() => ""));
        }
      }

      // Record audit log entry in new shop
      const logDocUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${targetUid}/audit_logs?key=${apiKey}`;
      await fetch(logDocUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fields: {
            action: { stringValue: "TRANSFER_OWNERSHIP" },
            actorId: { stringValue: auth.uid },
            actorEmail: { stringValue: callerEmail || "" },
            targetUid: { stringValue: targetUid },
            targetEmail: { stringValue: cleanTargetEmail },
            description: {
              stringValue: `Kepemilikan toko dialihkan dari ${callerEmail || auth.uid} ke ${cleanTargetEmail}.`,
            },
            createdAt: { timestampValue: nowIso },
          },
        }),
      }).catch((err) => console.warn("[AUDIT LOG WARN]", err));

      // Update new owner user document BEFORE deleting old shop (rules check transferredFrom on shops/{targetUid})
      const newOwnerPatchUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${targetUid}?updateMask.fieldPaths=hasShop&updateMask.fieldPaths=hasOwnShop&updateMask.fieldPaths=activeShopId&updateMask.fieldPaths=shopId&updateMask.fieldPaths=shopSlug&key=${apiKey}`;
      const newOwnerRes = await fetch(newOwnerPatchUrl, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fields: {
            hasShop: { booleanValue: true },
            hasOwnShop: { booleanValue: true },
            activeShopId: { stringValue: targetUid },
            shopId: { stringValue: targetUid },
            shopSlug: { stringValue: shopData.slug },
          },
        }),
      });
      if (!newOwnerRes.ok) {
        console.warn("[UPDATE NEW OWNER USER WARN]", newOwnerRes.status, await newOwnerRes.text().catch(() => ""));
      }

      // Send real-time in-app notification to the recipient
      const notifUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${targetUid}/notifications?key=${apiKey}`;
      const notifRes = await fetch(notifUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fields: {
            type: { stringValue: "SHOP_TRANSFER" },
            title: { stringValue: "Anda Menerima Kepemilikan Toko!" },
            message: {
              stringValue: `Toko "${shopData.name}" telah dialihkan kepemilikannya kepada Anda oleh ${callerEmail || "pemilik sebelumnya"}. Klik untuk membuka dashboard toko.`,
            },
            href: { stringValue: "/my-shop" },
            shopId: { stringValue: targetUid },
            shopName: { stringValue: shopData.name || "Toko" },
            read: { booleanValue: false },
            createdAt: { timestampValue: nowIso },
          },
        }),
      });
      if (!notifRes.ok) {
        console.warn("[RECIPIENT NOTIF WARN]", notifRes.status, await notifRes.text().catch(() => ""));
      }

      // Delete old shop document
      const delOldShopRes = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}?key=${apiKey}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!delOldShopRes.ok) {
        console.warn("[DELETE OLD SHOP WARN]", delOldShopRes.status, await delOldShopRes.text().catch(() => ""));
      }

      // Update former owner user document
      const oldOwnerPatchUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${auth.uid}?updateMask.fieldPaths=hasShop&updateMask.fieldPaths=hasOwnShop&updateMask.fieldPaths=activeShopId&updateMask.fieldPaths=shopId&updateMask.fieldPaths=isStaff&updateMask.fieldPaths=staffShopId&updateMask.fieldPaths=shopSlug&key=${apiKey}`;
      await fetch(oldOwnerPatchUrl, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fields: {
            hasShop: { booleanValue: Boolean(keepAsStaff) },
            hasOwnShop: { booleanValue: false },
            isStaff: { booleanValue: Boolean(keepAsStaff) },
            staffShopId: keepAsStaff ? { stringValue: targetUid } : { nullValue: null },
            activeShopId: keepAsStaff ? { stringValue: targetUid } : { nullValue: null },
            shopId: { nullValue: null },
            shopSlug: { nullValue: null },
          },
        }),
      });
    } catch (fsTransferErr) {
      console.warn("[FIRESTORE TRANSFER REST WARN]", fsTransferErr);
    }

    return NextResponse.json({
      success: true,
      message: `Kepemilikan toko "${shopData.name}" berhasil dialihkan ke ${cleanTargetEmail}.`,
      newShopId: targetUid,
    });
  } catch (error: any) {
    console.error("[SHOP TRANSFER API ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Terjadi kesalahan internal saat mentransfer toko." },
      { status: 500 }
    );
  }
}
