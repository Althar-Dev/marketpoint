import { NextResponse } from "next/server";
import { query, getClient, initDatabaseSchema } from "@/lib/database/db";
import { extractBearerToken, verifyFirebaseIdToken } from "@/lib/server-auth";
import { deleteR2ObjectsByUrls } from "@/lib/r2-cleanup";
import { firebaseConfig } from "@/firebase/config";

export const dynamic = "force-dynamic";

const PROTECTED_SHARED_ASSETS = [
  "marketpointid.png",
  "marketpoint-logo",
  "/assets/",
];

function isDeletableShopAsset(url: unknown): url is string {
  if (typeof url !== "string" || !url.trim().startsWith("http")) return false;
  const lower = url.toLowerCase();
  if (PROTECTED_SHARED_ASSETS.some((p) => lower.includes(p))) return false;
  return true;
}

/**
 * Recursively collect all documents in a Firestore subcollection via REST API and delete them.
 */
async function deleteFirestoreSubcollection(
  projectId: string,
  apiKey: string,
  token: string,
  shopId: string,
  subcollection: string
): Promise<Array<{ name: string; fields?: Record<string, any> }>> {
  const deletedDocs: Array<{ name: string; fields?: Record<string, any> }> = [];
  try {
    const listUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}/${subcollection}?pageSize=500&key=${apiKey}`;
    const res = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return deletedDocs;

    const json = await res.json();
    const docs: Array<{ name: string; fields?: Record<string, any> }> = json.documents || [];
    if (docs.length === 0) return deletedDocs;

    await Promise.allSettled(
      docs.map(async (d) => {
        const delUrl = `https://firestore.googleapis.com/v1/${d.name}?key=${apiKey}`;
        await fetch(delUrl, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
        deletedDocs.push(d);
      })
    );
  } catch (err) {
    console.warn(`[SHOP DELETE FS SUBCOL WARN] ${subcollection}:`, err);
  }
  return deletedDocs;
}

/**
 * POST /api/my-shop/delete
 * Delete shop permanently along with ALL associated assets and records:
 * 1. Checks user authorization (must be shop owner or admin)
 * 2. Checks confirmation text
 * 3. Verifies no active pending transactions, disputes, escrow funds, or pending withdrawals
 * 4. Collects ALL R2 image/file URLs (shop logo/banner, product images, product files, variant assets)
 * 5. Deletes all PostgreSQL shop records (products, images, files, licenses, reviews, subscriptions, balances)
 * 6. Deletes all collected R2 objects permanently from Cloudflare R2
 * 7. Deletes all Firestore shop subcollections (admins, audit_logs, orders, customers, followers, reviews, vouchers, flashSales), revokes staff access, deletes shop doc, and resets owner profile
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
    const { shopId, confirmationName, action = "schedule", forcePurge = false } = body;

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
    const shopAssetUrls: string[] = [];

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
          logoUrl: fields.logoUrl?.stringValue || fields.avatar?.stringValue || "",
          bannerUrl: fields.bannerUrl?.stringValue || fields.coverUrl?.stringValue || "",
          deletionStatus: fields.deletionStatus?.stringValue || null,
          deletionRequestedAt: fields.deletionRequestedAt?.stringValue || null,
          deletionScheduledAt: fields.deletionScheduledAt?.stringValue || null,
        };

        if (isDeletableShopAsset(shopData.logoUrl)) shopAssetUrls.push(shopData.logoUrl);
        if (isDeletableShopAsset(shopData.bannerUrl)) shopAssetUrls.push(shopData.bannerUrl);
      }
    } catch (fsErr) {
      console.warn("[SHOP DELETE FS FETCH WARN]", fsErr);
    }

    // 2. Authorization check: Only actual owner or admin can manage deletion
    const isDirectOwner = auth.uid === shopId;
    const isOwnerByField = shopData && shopData.ownerId === auth.uid;

    if (!isDirectOwner && !isOwnerByField && !auth.isAdmin) {
      return NextResponse.json(
        { success: false, error: "Akses ditolak: Hanya pemilik toko yang berhak mengelola penghapusan toko ini." },
        { status: 403 }
      );
    }

    await initDatabaseSchema();

    // ─── ACTION: RESTORE (Pulihkan toko sebelum 14 hari) ──────────────────────
    if (action === "restore") {
      if (shopData?.deletionStatus !== "SCHEDULED") {
        return NextResponse.json(
          { success: false, error: "Toko ini tidak sedang dalam masa penangguhan penghapusan." },
          { status: 400 }
        );
      }

      if (shopData.deletionScheduledAt && !auth.isAdmin) {
        const scheduledMs = new Date(shopData.deletionScheduledAt).getTime();
        if (!isNaN(scheduledMs) && Date.now() >= scheduledMs) {
          return NextResponse.json(
            { success: false, error: "Masa tenggang 14 hari telah berakhir sehingga toko tidak dapat dipulihkan lagi." },
            { status: 400 }
          );
        }
      }

      // Reactivate inactive products in PostgreSQL
      try {
        await query(
          `UPDATE products SET status = 'ACTIVE' WHERE shop_id = $1 AND status = 'INACTIVE'`,
          [shopId]
        );
      } catch (prodRestoreErr) {
        console.warn("[SHOP RESTORE PRODUCTS WARN]", prodRestoreErr);
      }

      // Clear suspension/deletion fields on Firestore shop document
      const restoreUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}?updateMask.fieldPaths=deletionStatus&updateMask.fieldPaths=deletionRequestedAt&updateMask.fieldPaths=deletionScheduledAt&updateMask.fieldPaths=isSuspended&updateMask.fieldPaths=status&key=${apiKey}`;
      await fetch(restoreUrl, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fields: {
            deletionStatus: { nullValue: null },
            deletionRequestedAt: { nullValue: null },
            deletionScheduledAt: { nullValue: null },
            isSuspended: { booleanValue: false },
            status: { stringValue: "ACTIVE" },
          },
        }),
      });

      return NextResponse.json({
        success: true,
        mode: "RESTORED",
        message: "Toko Anda berhasil dipulihkan dan katalog produk telah diaktifkan kembali!",
      });
    }

    // 3. Confirmation check (required for schedule & purge)
    if (action === "schedule" || (action === "purge" && !auth.isAdmin)) {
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
    }

    // 4. PostgreSQL Constraints Check (applies to BOTH schedule and final purge)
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
         WHERE seller_id = $1 AND status IN ('OPEN', 'SELLER_RESPONDED', 'ADMIN_REVIEW', 'PENDING_SELLER', 'IN_MEDIATION')`,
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

    // 4c. Check pending balance (escrow) & pending withdrawals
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

      const wdRes = await query(
        `SELECT COUNT(id)::int as count FROM shop_withdrawals WHERE shop_id = $1 AND status = 'PENDING'`,
        [shopId]
      );
      const pendingWd = wdRes.rows?.[0]?.count || 0;
      if (pendingWd > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Toko masih memiliki ${pendingWd} pengajuan penarikan dana yang sedang diproses admin.`,
          },
          { status: 400 }
        );
      }
    } catch (balErr) {
      console.warn("[CHECK BALANCE WARN]", balErr);
    }

    // ─── ACTION: SCHEDULE (Suspend 14 Hari sebelum hapus permanen) ────────────
    if (action === "schedule") {
      const now = new Date();
      const scheduledAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
      const requestedIso = now.toISOString();
      const scheduledIso = scheduledAt.toISOString();

      // Temporarily deactivate shop products so no new orders can enter during 14-day grace period
      try {
        await query(
          `UPDATE products SET status = 'INACTIVE' WHERE shop_id = $1 AND status = 'ACTIVE'`,
          [shopId]
        );
      } catch (deactErr) {
        console.warn("[SHOP SCHEDULE DEACTIVATE PRODUCTS WARN]", deactErr);
      }

      // Mark shop as suspended & scheduled for deletion in Firestore
      const scheduleUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}?updateMask.fieldPaths=deletionStatus&updateMask.fieldPaths=deletionRequestedAt&updateMask.fieldPaths=deletionScheduledAt&updateMask.fieldPaths=isSuspended&updateMask.fieldPaths=status&key=${apiKey}`;
      await fetch(scheduleUrl, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fields: {
            deletionStatus: { stringValue: "SCHEDULED" },
            deletionRequestedAt: { stringValue: requestedIso },
            deletionScheduledAt: { stringValue: scheduledIso },
            isSuspended: { booleanValue: true },
            status: { stringValue: "SUSPENDED_DELETION" },
          },
        }),
      });

      return NextResponse.json({
        success: true,
        mode: "SCHEDULED",
        deletionRequestedAt: requestedIso,
        deletionScheduledAt: scheduledIso,
        message:
          "Toko Anda telah ditangguhkan (suspend) selama 14 hari. Jika tidak ada kendala atau komplain dari pelanggan, seluruh data & gambar toko akan dihapus permanen setelah 14 hari. Anda masih dapat memulihkan toko sebelum batas waktu berakhir.",
      });
    }

    // ─── ACTION: PURGE (Hapus permanen setelah 14 hari / admin force) ─────────
    if (action !== "purge") {
      return NextResponse.json(
        { success: false, error: "Aksi tidak valid. Gunakan 'schedule', 'restore', atau 'purge'." },
        { status: 400 }
      );
    }

    if (!(auth.isAdmin && forcePurge)) {
      if (shopData?.deletionStatus !== "SCHEDULED" || !shopData?.deletionScheduledAt) {
        return NextResponse.json(
          {
            success: false,
            error: "Toko wajib melalui masa penangguhan (suspend) 14 hari terlebih dahulu sebelum dihapus permanen.",
          },
          { status: 400 }
        );
      }

      const scheduledMs = new Date(shopData.deletionScheduledAt).getTime();
      if (isNaN(scheduledMs) || Date.now() < scheduledMs) {
        const remainingDays = Math.ceil((scheduledMs - Date.now()) / (1000 * 60 * 60 * 24));
        return NextResponse.json(
          {
            success: false,
            error: `Masa penangguhan 14 hari belum selesai (tersisa ${remainingDays} hari lagi).`,
          },
          { status: 400 }
        );
      }
    }

    // 5. Collect ALL R2 asset URLs from PostgreSQL products before deleting rows
    const r2UrlsToDelete = new Set<string>(shopAssetUrls);

    try {
      const imgRows = await query(
        `SELECT image_url FROM product_images WHERE product_id IN (SELECT id FROM products WHERE shop_id = $1)`,
        [shopId]
      );
      for (const r of imgRows.rows || []) {
        if (isDeletableShopAsset(r.image_url)) r2UrlsToDelete.add(r.image_url);
      }

      const fileRows = await query(
        `SELECT file_url FROM product_files WHERE product_id IN (SELECT id FROM products WHERE shop_id = $1)`,
        [shopId]
      );
      for (const r of fileRows.rows || []) {
        if (isDeletableShopAsset(r.file_url)) r2UrlsToDelete.add(r.file_url);
      }

      const prodAttrRows = await query(
        `SELECT attributes FROM products WHERE shop_id = $1`,
        [shopId]
      );
      for (const r of prodAttrRows.rows || []) {
        const attrs = r.attributes;
        if (!attrs || typeof attrs !== "object") continue;
        if (Array.isArray(attrs.variants)) {
          for (const v of attrs.variants) {
            if (isDeletableShopAsset(v?.fileUrl)) r2UrlsToDelete.add(v.fileUrl);
            if (isDeletableShopAsset(v?.downloadUrl)) r2UrlsToDelete.add(v.downloadUrl);
            if (isDeletableShopAsset(v?.imageUrl)) r2UrlsToDelete.add(v.imageUrl);
          }
        }
        if (Array.isArray(attrs.previewImages)) {
          for (const p of attrs.previewImages) {
            const url = typeof p === "string" ? p : p?.imageUrl;
            if (isDeletableShopAsset(url)) r2UrlsToDelete.add(url);
          }
        }
      }
    } catch (collectErr) {
      console.warn("[SHOP DELETE COLLECT R2 WARN]", collectErr);
    }

    // 6. Delete all shop records from PostgreSQL atomically
    const client = await getClient();
    try {
      await client.query("BEGIN");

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

      // Clean reseller references if table exists
      try {
        await client.query("SAVEPOINT sp_reseller");
        await client.query(
          `DELETE FROM reseller_products WHERE product_id IN (SELECT id FROM products WHERE shop_id = $1)`,
          [shopId]
        );
        await client.query("RELEASE SAVEPOINT sp_reseller");
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT sp_reseller");
      }

      // Clean reviews, products, subscriptions, and shop balance record
      try {
        await client.query("SAVEPOINT sp_reviews");
        await client.query(`DELETE FROM reviews WHERE shop_id = $1`, [shopId]);
        await client.query("RELEASE SAVEPOINT sp_reviews");
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT sp_reviews");
      }

      await client.query(`DELETE FROM products WHERE shop_id = $1`, [shopId]);
      await client.query(`DELETE FROM shop_subscriptions WHERE shop_id = $1`, [shopId]);

      try {
        await client.query("SAVEPOINT sp_balance");
        await client.query(`DELETE FROM shop_balances WHERE shop_id = $1`, [shopId]);
        await client.query("RELEASE SAVEPOINT sp_balance");
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT sp_balance");
      }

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

    // 7. Delete ALL collected R2 images & digital files permanently from Cloudflare R2
    let deletedAssetsCount = 0;
    if (r2UrlsToDelete.size > 0) {
      deletedAssetsCount = await deleteR2ObjectsByUrls(Array.from(r2UrlsToDelete));
    }

    // 8. Delete all Firestore subcollections, revoke staff access, delete shop doc & reset owner profile
    try {
      const subcollections = [
        "admins",
        "audit_logs",
        "customers",
        "orders",
        "followers",
        "reviews",
        "vouchers",
        "flashSales",
      ];

      const subResults = await Promise.all(
        subcollections.map((sub) =>
          deleteFirestoreSubcollection(projectId, apiKey, token, shopId, sub)
        )
      );

      // Revoke staff flags on each deleted admin user doc if userId is present
      const deletedAdmins = subResults[0] || [];
      await Promise.allSettled(
        deletedAdmins.map(async (adminDoc) => {
          const staffUid = adminDoc.fields?.userId?.stringValue;
          if (!staffUid || staffUid === auth.uid) return;
          const staffPatchUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${staffUid}?updateMask.fieldPaths=isStaff&updateMask.fieldPaths=staffShopId&updateMask.fieldPaths=staffRole&updateMask.fieldPaths=staffRoleLabel&updateMask.fieldPaths=activeShopId&key=${apiKey}`;
          await fetch(staffPatchUrl, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              fields: {
                isStaff: { booleanValue: false },
                staffShopId: { nullValue: null },
                staffRole: { nullValue: null },
                staffRoleLabel: { nullValue: null },
                activeShopId: { nullValue: null },
              },
            }),
          });
        })
      );

      // Delete main shop document
      await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/shops/${shopId}?key=${apiKey}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      // Update owner's user document
      const ownerUid = shopData?.ownerId || auth.uid;
      const userPatchUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${ownerUid}?updateMask.fieldPaths=hasShop&updateMask.fieldPaths=hasOwnShop&updateMask.fieldPaths=activeShopId&updateMask.fieldPaths=shopSlug&key=${apiKey}`;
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
      deletedAssetsCount,
      message: `Toko, seluruh katalog produk, data terkait, dan ${deletedAssetsCount} file/gambar storage berhasil dihapus secara permanen.`,
    });
  } catch (error: any) {
    console.error("[SHOP DELETE API ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Terjadi kesalahan internal saat menghapus toko." },
      { status: 500 }
    );
  }
}

