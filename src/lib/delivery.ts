import { query, getClient, initDatabaseSchema } from "./database/db";
import { getProductById } from "./database/product";
import {
  sendDbMailMessage,
  createDbDeliveryLog,
  getDbDeliveryLogByOrderId,
  ensureDeliveryAccountExists,
} from "./database/mail-db";
import { sendOutgoingEmail, renderDeliveryEmailHtml, SendEmailResult } from "./mailer";

export interface DeliveryInput {
  orderId: string;
  productId?: string;
  productTitle?: string;
  recipientEmail: string;
  recipientName?: string;
  variant?: string | null;
  quantity?: number;
  forceResend?: boolean;
}

export interface DeliveryResult {
  success: boolean;
  isDuplicate?: boolean;
  message: string;
  orderId: string;
  recipientEmail: string;
  productTitle: string;
  licenseKeys: string[];
  mailId?: string;
  liveMailResult?: SendEmailResult;
  downloadFiles?: Array<{
    fileName: string;
    fileUrl: string;
    fileSize?: number;
    version?: string;
  }>;
}

/**
 * Generate formatted digital license key
 */
function generateOfficialLicenseKey(prefix: string, orderId: string): string {
  const cleanPrefix = (prefix || "MP")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 4)
    .toUpperCase();
  const orderSnippet = (orderId || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(-4)
    .toUpperCase() || "ORD1";
  const p1 = Math.random().toString(36).substring(2, 6).toUpperCase();
  const p2 = Math.random().toString(36).substring(2, 6).toUpperCase();

  return `MP-${cleanPrefix}-${orderSnippet}-${p1}-${p2}`;
}

/**
 * Main automated digital product delivery handler
 * Sends license & download instructions directly from delivery@marketpoint.id
 */
export async function deliverProductLicense(
  input: DeliveryInput
): Promise<DeliveryResult> {
  const {
    orderId,
    productId,
    productTitle,
    recipientEmail,
    recipientName = "Pelanggan MarketPointID",
    variant,
    quantity = 1,
    forceResend = false,
  } = input;

  if (!orderId || !recipientEmail) {
    throw new Error("Nomor pesanan (orderId) dan email penerima (recipientEmail) wajib disertakan.");
  }

  await initDatabaseSchema();
  await ensureDeliveryAccountExists();

  // 1. Cek pencegahan duplikasi (Idempotency)
  if (!forceResend) {
    const existingLog = await getDbDeliveryLogByOrderId(orderId);
    if (existingLog && existingLog.status === "DELIVERED") {
      return {
        success: true,
        isDuplicate: true,
        message: `Pesanan ${orderId} sudah pernah dikirimkan sebelumnya ke ${existingLog.recipient}.`,
        orderId,
        recipientEmail: existingLog.recipient,
        productTitle: existingLog.productTitle,
        licenseKeys: existingLog.fullSerialKey ? existingLog.fullSerialKey.split("\n") : [],
      };
    }
  }

  // 2. Ambil informasi produk dari PostgreSQL
  let resolvedTitle = productTitle || "Produk Digital MarketPointID";
  let allocatedKeys: string[] = [];
  let downloadFiles: Array<{ fileName: string; fileUrl: string; fileSize?: number; version?: string }> = [];
  let demoUrl: string | undefined;
  let descriptionSnippet: string | undefined;

  if (productId) {
    try {
      const product = await getProductById(productId);
      if (product) {
        resolvedTitle = product.title || resolvedTitle;
        downloadFiles = product.files || [];
        demoUrl = product.demoUrl;
        descriptionSnippet = product.shortDescription || product.description;

        // Tangani Lisensi berdasarkan tipe stok
        if (product.stockType === "SINGLE_USE") {
          const client = await getClient();
          const qtyToAllocate = Math.max(1, quantity);
          try {
            await client.query("BEGIN");

            // Lock product row for atomic stock_count + per-variant stock update
            const prodLockRes = await client.query(
              `SELECT attributes, stock_count FROM products WHERE id = $1 FOR UPDATE`,
              [product.id]
            );
            const lockedRow = prodLockRes.rows?.[0];
            const currentAttrs =
              lockedRow?.attributes && typeof lockedRow.attributes === "object"
                ? JSON.parse(JSON.stringify(lockedRow.attributes))
                : null;
            const variantsArr: any[] = Array.isArray(currentAttrs?.variants)
              ? currentAttrs.variants
              : [];

            // Find matching variant (case-insensitive) if product has variants
            const targetVarNorm = String(variant || "").trim().toLowerCase();
            let matchedVarIdx = -1;
            if (variantsArr.length > 0) {
              if (targetVarNorm) {
                matchedVarIdx = variantsArr.findIndex(
                  (v: any) => String(v?.name || "").trim().toLowerCase() === targetVarNorm
                );
              }
              if (matchedVarIdx === -1 && variantsArr.length === 1) {
                matchedVarIdx = 0;
              }
            }

            // 1. Prefer variant-specific licenseKeys if stored inside attributes.variants[idx]
            if (
              matchedVarIdx !== -1 &&
              Array.isArray(variantsArr[matchedVarIdx].licenseKeys) &&
              variantsArr[matchedVarIdx].licenseKeys.length > 0
            ) {
              const varKeys: string[] = variantsArr[matchedVarIdx].licenseKeys
                .map((k: any) => String(k || "").trim())
                .filter(Boolean);
              const taken = varKeys.slice(0, qtyToAllocate);
              const remaining = varKeys.slice(taken.length);
              allocatedKeys = taken;
              variantsArr[matchedVarIdx].licenseKeys = remaining;
              variantsArr[matchedVarIdx].stockCount = remaining.length;

              // Also mark matching keys as used in product_license_keys table
              if (taken.length > 0) {
                await client.query(
                  `
                  UPDATE product_license_keys
                  SET is_used = TRUE, used_at = CURRENT_TIMESTAMP, order_id = $1
                  WHERE id IN (
                    SELECT id FROM product_license_keys
                    WHERE product_id = $2 AND is_used = FALSE AND license_key = ANY($3::text[])
                    LIMIT $4
                  )
                `,
                  [orderId, product.id, taken, taken.length]
                );
              }
            } else {
              // 2. Fallback: allocate from product_license_keys table
              const keyRes = await client.query(
                `
                SELECT id, license_key
                FROM product_license_keys
                WHERE product_id = $1 AND is_used = FALSE
                ORDER BY id ASC
                LIMIT $2
                FOR UPDATE SKIP LOCKED
              `,
                [product.id, qtyToAllocate]
              );

              if (keyRes.rows.length > 0) {
                const ids = keyRes.rows.map((r) => r.id);
                allocatedKeys = keyRes.rows.map((r) => r.license_key);

                await client.query(
                  `
                  UPDATE product_license_keys
                  SET is_used = TRUE, used_at = CURRENT_TIMESTAMP, order_id = $1
                  WHERE id = ANY($2)
                `,
                  [orderId, ids]
                );
              }

              // Decrement numeric stockCount on matched variant if present
              if (matchedVarIdx !== -1) {
                const prevVarStock = Number(
                  variantsArr[matchedVarIdx].stockCount ??
                    variantsArr[matchedVarIdx].stock ??
                    0
                );
                variantsArr[matchedVarIdx].stockCount = Math.max(0, prevVarStock - qtyToAllocate);
              }
            }

            // Recompute total stock_count accurately
            const decrementBy = allocatedKeys.length > 0 ? allocatedKeys.length : qtyToAllocate;
            if (currentAttrs && variantsArr.length > 0) {
              currentAttrs.variants = variantsArr;
              const totalVarStock = variantsArr.reduce(
                (sum: number, v: any) => sum + Math.max(0, Number(v?.stockCount ?? v?.stock ?? 0)),
                0
              );
              await client.query(
                `
                UPDATE products
                SET stock_count = $1,
                    attributes = $2::jsonb,
                    sales_count = sales_count + $3,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $4
              `,
                [totalVarStock, JSON.stringify(currentAttrs), qtyToAllocate, product.id]
              );
            } else {
              await client.query(
                `
                UPDATE products
                SET stock_count = GREATEST(0, stock_count - $1),
                    sales_count = sales_count + $2,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $3
              `,
                [decrementBy, qtyToAllocate, product.id]
              );
            }

            await client.query("COMMIT");
          } catch (keyErr) {
            await client.query("ROLLBACK");
            console.warn("[DELIVERY KEY ALLOCATION WARN]", keyErr);
          } finally {
            client.release();
          }
        } else {
          // REUSABLE: Update sales_count
          try {
            await query(
              `UPDATE products SET sales_count = sales_count + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
              [Math.max(1, quantity), product.id]
            );
          } catch (scErr) {
            console.warn("[DELIVERY SALES COUNT WARN]", scErr);
          }
        }
      }
    } catch (dbErr) {
      console.warn("[DELIVERY PRODUCT FETCH WARN]", dbErr);
    }
  }

  // Jika belum ada serial key dari database (atau produk berjenis REUSABLE), generate key resmi
  if (allocatedKeys.length === 0) {
    for (let i = 0; i < Math.max(1, quantity); i++) {
      allocatedKeys.push(
        generateOfficialLicenseKey(resolvedTitle.slice(0, 4), `${orderId}-${i + 1}`)
      );
    }
  }

  const combinedKeysString = allocatedKeys.join("\n");

  // 3. Susun isi email yang sangat informatif, rapi, dan elegan
  const emailSubject = `[Delivery] Lisensi & Data Akses Produk - Pesanan #${orderId}`;

  const greetingName = recipientName ? recipientName.trim() : "Pelanggan Setia";
  const nowFormatted = new Date().toLocaleString("id-ID", {
    dateStyle: "full",
    timeStyle: "short",
  });

  let emailContent = `Halo ${greetingName},

Terima kasih telah berbelanja di MarketPointID! 
Pembayaran untuk pesanan Anda telah berhasil diverifikasi oleh sistem escrow kami pada ${nowFormatted}.

Berikut adalah data lisensi resmi dan akses produk digital Anda:

============================================================
RINCIAN PESANAN
============================================================
• Nomor Pesanan : #${orderId}
• Nama Produk   : ${resolvedTitle}${variant ? `\n• Varian        : ${variant}` : ""}${quantity > 1 ? `\n• Jumlah        : ${quantity} unit` : ""}
• Status        : Lunas & Terkirim Otomatis
• Pengirim      : delivery@marketpoint.id (MarketPointID Mail Engine)

============================================================
KODE LISENSI / SERIAL KEY RESMI
============================================================
${allocatedKeys
      .map((k, idx) => (allocatedKeys.length > 1 ? `[Unit ${idx + 1}] ${k}` : k))
      .join("\n")}

Harap simpan kode lisensi ini di tempat yang aman. Kode ini merupakan bukti kepemilikan lisensi digital Anda.
`;

  // Lampiran tautan unduhan jika ada
  if (downloadFiles.length > 0) {
    emailContent += `
============================================================
BERKAS UNDUHAN PRODUK DIGITAL
============================================================
Silakan unduh berkas produk Anda melalui tautan resmi di bawah ini:
${downloadFiles
        .map(
          (f, idx) =>
            `${idx + 1}. ${f.fileName} ${f.version ? `(${f.version})` : ""}\n   Unduh: ${f.fileUrl}`
        )
        .join("\n\n")}
`;
  }

  // Tautan demo atau panduan jika ada
  if (demoUrl) {
    emailContent += `
• Tautan Demo / Dokumentasi Langsung: ${demoUrl}
`;
  }

  // Petunjuk aktivasi standar
  emailContent += `
============================================================
PANDUAN AKTIVASI & PENGGUNAAN
============================================================
1. Salin kode serial key / lisensi resmi di atas.
2. Buka aplikasi, platform, atau berkas produk yang telah Anda dapatkan.
3. Masuk ke menu Aktivasi / Registrasi Lisensi atau ikuti berkas dokumentasi (README) yang disediakan.
4. Masukkan kode serial key untuk membuka fitur penuh atau aktivasi akun Anda.

============================================================
GARANSI TRANSAKSI & BANTUAN
============================================================
Semua transaksi di MarketPointID dilindungi garansi keamanan. Apabila Anda mengalami kendala saat aktivasi lisensi atau memerlukan bantuan teknis, Anda dapat langsung membalas email ini atau membuka tiket bantuan melalui platform MarketPointID.

Salam hangat,
MarketPointID Delivery Service
delivery@marketpoint.id | www.marketpoint.id`;

  // 4. Render HTML email resmi untuk pengiriman ke Gmail / email penerima
  const emailHtml = renderDeliveryEmailHtml({
    orderId,
    recipientName: greetingName,
    productTitle: resolvedTitle,
    variant,
    quantity,
    licenseKeys: allocatedKeys,
    downloadFiles,
    demoUrl,
    formattedDate: nowFormatted,
  });

  // 5. Kirim email nyata ke server mail penerima (Direct MX atau SMTP)
  let liveMailResult: SendEmailResult | undefined = undefined;
  try {
    liveMailResult = await sendOutgoingEmail({
      from: "MarketPointID Delivery <delivery@marketpoint.id>",
      to: recipientEmail.trim(),
      subject: emailSubject,
      text: emailContent,
      html: emailHtml,
    });
    console.log(`[DELIVERY ENGINE] Pengiriman email ke ${recipientEmail.trim()}:`, liveMailResult);
  } catch (liveErr: any) {
    console.warn("[LIVE EMAIL DISPATCH ERROR]:", liveErr?.message || liveErr);
  }

  // 6. Simpan email ke PostgreSQL mail_messages (folder: 'sent')
  const newMail = await sendDbMailMessage({
    from: "delivery@marketpoint.id",
    to: recipientEmail.trim(),
    subject: emailSubject,
    content: emailHtml,
    preview: `Lisensi pesanan #${orderId} untuk ${resolvedTitle}`,
  });

  // 7. Simpan log pengiriman ke PostgreSQL mail_delivery_logs
  await createDbDeliveryLog({
    orderId,
    productTitle: resolvedTitle,
    recipient: recipientEmail.trim(),
    serialKey: combinedKeysString,
    productId: productId || undefined,
    status: "DELIVERED",
  });

  // 8. Atribusi pesanan & omzet ke kampanye Bersponsor aktif (jika produk sedang diiklankan)
  if (productId) {
    import("./database/sponsored-db")
      .then(({ recordSponsoredOrderConversion }) =>
        recordSponsoredOrderConversion(String(productId), orderId, input.variant || null)
      )
      .catch((err) => console.warn("[SPONSORED CONVERSION WARN]", err));
  }

  // 9. Kirim notifikasi in-app ke pembeli & penjual di PostgreSQL
  (async () => {
    try {
      const { query } = await import("./database/db");
      const { createUserNotification } = await import("./database/notification-db");
      const txRes = await query(
        `SELECT user_id, shop_id FROM transactions WHERE order_id = $1 OR id = $1 LIMIT 1`,
        [orderId]
      );
      const txRow = txRes.rows?.[0];
      if (txRow?.user_id) {
        await createUserNotification({
          userId: String(txRow.user_id),
          category: "TRANSACTION",
          type: "DELIVERY",
          title: "Pesanan Terkirim!",
          message: `Lisensi & akses produk "${resolvedTitle}" (Order #${orderId}) telah dikirim ke email Anda.`,
          href: "/orders",
        });
      }
      if (txRow?.shop_id && String(txRow.shop_id) !== String(txRow.user_id || "")) {
        await createUserNotification({
          userId: String(txRow.shop_id),
          category: "TRANSACTION",
          type: "ORDER",
          title: "Pesanan Baru Masuk!",
          message: `Produk "${resolvedTitle}" (Order #${orderId}) telah dibayar dan dikirim otomatis ke pembeli.`,
          href: "/my-shop/orders",
        });
      }
    } catch (notifErr) {
      console.warn("[DELIVERY IN-APP NOTIF WARN]", notifErr);
    }
  })();

  return {
    success: true,
    isDuplicate: false,
    message: `Lisensi pesanan ${orderId} berhasil dikirimkan oleh delivery@marketpoint.id ke ${recipientEmail}.`,
    orderId,
    recipientEmail: recipientEmail.trim(),
    productTitle: resolvedTitle,
    licenseKeys: allocatedKeys,
    mailId: newMail.id,
    liveMailResult,
    downloadFiles,
  };
}
