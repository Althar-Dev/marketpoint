import { query } from "./db";
import { getShopByIdOrSlug } from "./shop-db";

let restockTableReady = false;

export async function ensureRestockAlertsTable() {
  if (restockTableReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS restock_alerts (
      id SERIAL PRIMARY KEY,
      product_id TEXT NOT NULL,
      variant_name TEXT NOT NULL DEFAULT '',
      user_id TEXT,
      phone TEXT NOT NULL,
      notified_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_restock_alerts_pending
      ON restock_alerts (product_id, notified_at)
      WHERE notified_at IS NULL;
  `);
  restockTableReady = true;
}

export function normalizeIndoPhone(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}

export async function subscribeRestockAlert(input: {
  productId: string;
  variantName?: string;
  userId?: string | null;
  phone: string;
}): Promise<{ id: number; alreadySubscribed: boolean }> {
  await ensureRestockAlertsTable();
  const phone = normalizeIndoPhone(input.phone);
  if (phone.length < 10 || phone.length > 16) {
    throw new Error("Nomor WhatsApp tidak valid. Gunakan format 08xxx atau 628xxx.");
  }
  const variant = String(input.variantName || "").trim();

  const existing = await query(
    `SELECT id FROM restock_alerts
     WHERE product_id = $1 AND variant_name = $2 AND phone = $3 AND notified_at IS NULL
     LIMIT 1`,
    [String(input.productId), variant, phone]
  );

  if (existing.rows.length > 0) {
    return { id: Number(existing.rows[0].id), alreadySubscribed: true };
  }

  const inserted = await query(
    `INSERT INTO restock_alerts (product_id, variant_name, user_id, phone)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [String(input.productId), variant, input.userId || null, phone]
  );

  return { id: Number(inserted.rows[0].id), alreadySubscribed: false };
}

export async function checkRestockAlertStatus(params: {
  productId: string;
  variantName?: string;
  userId?: string | null;
  phone?: string | null;
}): Promise<boolean> {
  await ensureRestockAlertsTable();
  const variant = String(params.variantName || "").trim();
  const phone = params.phone ? normalizeIndoPhone(params.phone) : "";

  if (!params.userId && !phone) return false;

  const res = await query(
    `SELECT 1 FROM restock_alerts
     WHERE product_id = $1
       AND variant_name = $2
       AND notified_at IS NULL
       AND (
         ($3::text <> '' AND phone = $3)
         OR ($4::text <> '' AND user_id = $4)
       )
     LIMIT 1`,
    [String(params.productId), variant, phone, params.userId || ""]
  );
  return res.rows.length > 0;
}

/**
 * Trigger WhatsApp restock notifications for buyers waiting on a product (or specific variants)
 * whose stock is now > 0.
 */
export async function triggerRestockAlertsForProduct(product: any): Promise<number> {
  if (!product?.id) return 0;
  await ensureRestockAlertsTable();

  const pendingRes = await query(
    `SELECT id, variant_name, user_id, phone
     FROM restock_alerts
     WHERE product_id = $1 AND notified_at IS NULL
     ORDER BY created_at ASC
     LIMIT 100`,
    [String(product.id)]
  );

  if (pendingRes.rows.length === 0) return 0;

  const variants: any[] = Array.isArray(product.attributes?.variants)
    ? product.attributes.variants
    : [];
  const parentStock = Number(product.stockCount ?? product.stock_count ?? 0);

  // Filter rows whose requested variant (or product) actually has stock > 0 now
  const eligible = pendingRes.rows.filter((row: any) => {
    const vName = String(row.variant_name || "").trim();
    if (!vName) {
      if (parentStock > 0) return true;
      return variants.some((v) => Number(v?.stock ?? v?.stockCount ?? 0) > 0);
    }
    const matched = variants.find(
      (v) => String(v?.name || "").trim().toLowerCase() === vName.toLowerCase()
    );
    if (matched) {
      return Number(matched.stock ?? matched.stockCount ?? 0) > 0;
    }
    return parentStock > 0;
  });

  if (eligible.length === 0) return 0;

  let shopSlug = String(product.shopSlug || "").trim();
  if (!shopSlug && product.shopId) {
    try {
      const shop = await getShopByIdOrSlug(String(product.shopId));
      if (shop?.slug) shopSlug = shop.slug;
    } catch {
      // ignore
    }
  }
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://marketpoint.id").replace(/\/$/, "");
  const productUrl = shopSlug
    ? `${baseUrl}/${shopSlug}/${product.slug || product.id}`
    : `${baseUrl}/products/${product.id}`;

  const { sendWAMessage } = await import("@/wa-bot/service/messaging");

  let sentCount = 0;
  for (const row of eligible) {
    const vName = String(row.variant_name || "").trim();
    const variantLine = vName ? `\n• Varian: *${vName}*` : "";
    const priceNum = Number(product.price || 0);
    const priceLine = priceNum > 0 ? `\n• Harga mulai: *Rp${priceNum.toLocaleString("id-ID")}*` : "";
    const msg =
      `🔔 *Stok Tersedia Kembali — MarketPointID*\n\n` +
      `Halo! Produk yang Anda tunggu sudah *ready stock* lagi:\n\n` +
      `• Produk: *${product.title}*${variantLine}${priceLine}\n\n` +
      `Yuk langsung checkout sebelum kehabisan lagi:\n${productUrl}`;

    try {
      const res = await sendWAMessage(row.phone, msg);
      if (res.success) {
        await query(`UPDATE restock_alerts SET notified_at = NOW() WHERE id = $1`, [row.id]);
        sentCount++;
        if (row.user_id) {
          import("./notification-db")
            .then(({ createUserNotification }) =>
              createUserNotification({
                userId: String(row.user_id),
                category: "UPDATE",
                type: "RESTOCK",
                title: "Stok Tersedia Kembali!",
                message: `${product.title}${vName ? ` (${vName})` : ""} kini ready stock lagi. Yuk checkout sebelum kehabisan!`,
                href: shopSlug ? `/${shopSlug}/${product.slug || product.id}` : `/products/${product.id}`,
              })
            )
            .catch(() => {});
        }
      }
    } catch (e) {
      console.warn("[RESTOCK ALERT WA SEND WARN]", e);
    }
  }

  return sentCount;
}
