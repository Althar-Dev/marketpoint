import { query } from "@/lib/database/db";
import { getShopByIdOrSlug } from "@/lib/database/shop-db";
import { initSponsoredTables } from "@/lib/database/sponsored-db";
import { normalizeIndoPhone } from "@/lib/database/restock-alert-db";

let reminderTableReady = false;

async function ensureReminderLogTable() {
  if (reminderTableReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS expiry_reminder_logs (
      id SERIAL PRIMARY KEY,
      kind VARCHAR(32) NOT NULL,
      ref_id VARCHAR(128) NOT NULL,
      target_ends_at TIMESTAMPTZ NOT NULL,
      phone VARCHAR(32) NOT NULL,
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (kind, ref_id, target_ends_at)
    );
  `);
  reminderTableReady = true;
}

function extractSellerPhone(shop: any): string {
  if (!shop) return "";
  const candidates = [
    shop.whatsapp,
    shop.whatsappNumber,
    shop.phone,
    shop.phoneNumber,
    shop.contactWhatsapp,
    shop.contactPhone,
    shop.socialLinks?.whatsapp,
    shop.extraData?.whatsapp,
    shop.extraData?.whatsappNumber,
    shop.extraData?.phone,
    shop.extraData?.phoneNumber,
    shop.extraData?.contactWhatsapp,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) {
      const normalized = normalizeIndoPhone(c.trim());
      if (normalized.length >= 10 && normalized.length <= 16) {
        return normalized;
      }
    }
  }
  return "";
}

function formatExpiryDateId(dateInput: string | Date): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }).format(new Date(dateInput)) + " WIB";
  } catch {
    return String(dateInput);
  }
}

/**
 * Checks for active Sponsored Campaigns & Paid Shop Subscriptions expiring within 24 hours
 * and sends a one-time WhatsApp H-1 reminder to each seller.
 */
export async function runExpiryRemindersJob(): Promise<{
  adsReminded: number;
  subsReminded: number;
}> {
  const { getBotStatus } = await import("@/wa-bot/client");
  const botStatus = getBotStatus();
  if (botStatus.status !== "CONNECTED") {
    return { adsReminded: 0, subsReminded: 0 };
  }

  await ensureReminderLogTable();
  await initSponsoredTables();

  const { sendWAMessage } = await import("@/wa-bot/service/messaging");
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://marketpoint.id").replace(/\/$/, "");

  let adsReminded = 0;
  let subsReminded = 0;

  // 1. Sponsored Campaigns expiring in <= 24 hours
  try {
    const expiringAds = await query(`
      SELECT
        sc.id,
        sc.shop_id,
        sc.product_id,
        sc.variant_name,
        sc.package_name,
        sc.ends_at,
        sc.impressions,
        sc.clicks,
        p.title AS product_title
      FROM sponsored_campaigns sc
      LEFT JOIN products p ON p.id = sc.product_id
      LEFT JOIN expiry_reminder_logs erl
        ON erl.kind = 'SPONSORED_AD'
        AND erl.ref_id = sc.id
        AND erl.target_ends_at = sc.ends_at
      WHERE sc.status = 'ACTIVE'
        AND sc.ends_at > NOW()
        AND sc.ends_at <= NOW() + INTERVAL '24 hours'
        AND erl.id IS NULL
      LIMIT 30
    `);

    for (const ad of expiringAds.rows) {
      const shop = await getShopByIdOrSlug(String(ad.shop_id)).catch(() => null);
      const phone = extractSellerPhone(shop);
      if (!phone) continue;

      const variantLine = ad.variant_name ? ` (Varian: *${ad.variant_name}*)` : "";
      const msg =
        `⏰ *Pengingat Iklan Bersponsor — MarketPointID*\n\n` +
        `Halo *${shop?.name || "Seller"}*,\n` +
        `Iklan Bersponsor Anda akan berakhir dalam *kurang dari 24 jam*:\n\n` +
        `• Produk: *${ad.product_title || ad.product_id}*${variantLine}\n` +
        `• Paket: *${ad.package_name}*\n` +
        `• Berakhir: *${formatExpiryDateId(ad.ends_at)}*\n` +
        `• Performa: *${Number(ad.impressions || 0)}* tayang · *${Number(ad.clicks || 0)}* klik\n\n` +
        `Perpanjang sekarang agar produk tetap tampil di urutan teratas:\n${baseUrl}/my-shop/ads`;

      const res = await sendWAMessage(phone, msg);
      if (res.success) {
        await query(
          `INSERT INTO expiry_reminder_logs (kind, ref_id, target_ends_at, phone)
           VALUES ('SPONSORED_AD', $1, $2, $3)
           ON CONFLICT (kind, ref_id, target_ends_at) DO NOTHING`,
          [String(ad.id), ad.ends_at, phone]
        );
        import("@/lib/database/notification-db")
          .then(({ createUserNotification }) =>
            createUserNotification({
              userId: String(shop?.ownerId || ad.shop_id),
              category: "UPDATE",
              type: "SPONSORED",
              title: "Iklan Bersponsor Hampir Berakhir",
              message: `Iklan "${ad.product_title || ad.product_id}" akan berakhir pada ${formatExpiryDateId(ad.ends_at)}. Perpanjang agar tetap di posisi atas.`,
              href: "/my-shop/ads",
            })
          )
          .catch(() => {});
        adsReminded++;
      }
    }
  } catch (err) {
    console.warn("[EXPIRY REMINDER ADS WARN]", err);
  }

  // 2. Paid Shop Subscriptions expiring in <= 24 hours
  try {
    const expiringSubs = await query(`
      SELECT
        ss.shop_id,
        ss.plan_id,
        ss.plan_name,
        ss.expires_at
      FROM shop_subscriptions ss
      LEFT JOIN expiry_reminder_logs erl
        ON erl.kind = 'SHOP_SUBSCRIPTION'
        AND erl.ref_id = ss.shop_id
        AND erl.target_ends_at = ss.expires_at
      WHERE ss.status = 'ACTIVE'
        AND ss.plan_id NOT IN ('free', 'admin')
        AND ss.expires_at IS NOT NULL
        AND ss.expires_at > NOW()
        AND ss.expires_at <= NOW() + INTERVAL '24 hours'
        AND erl.id IS NULL
      LIMIT 30
    `);

    for (const sub of expiringSubs.rows) {
      const shop = await getShopByIdOrSlug(String(sub.shop_id)).catch(() => null);
      const phone = extractSellerPhone(shop);
      if (!phone) continue;

      const msg =
        `⏰ *Pengingat Langganan Toko — MarketPointID*\n\n` +
        `Halo *${shop?.name || "Seller"}*,\n` +
        `Paket langganan toko Anda akan berakhir dalam *kurang dari 24 jam*:\n\n` +
        `• Paket: *${sub.plan_name || sub.plan_id}*\n` +
        `• Berakhir: *${formatExpiryDateId(sub.expires_at)}*\n\n` +
        `Perpanjang sekarang agar badge Verified, komisi rendah, dan kuota produk toko Anda tetap aktif:\n${baseUrl}/my-shop/subscription`;

      const res = await sendWAMessage(phone, msg);
      if (res.success) {
        await query(
          `INSERT INTO expiry_reminder_logs (kind, ref_id, target_ends_at, phone)
           VALUES ('SHOP_SUBSCRIPTION', $1, $2, $3)
           ON CONFLICT (kind, ref_id, target_ends_at) DO NOTHING`,
          [String(sub.shop_id), sub.expires_at, phone]
        );
        import("@/lib/database/notification-db")
          .then(({ createUserNotification }) =>
            createUserNotification({
              userId: String(shop?.ownerId || sub.shop_id),
              category: "UPDATE",
              type: "SUBSCRIPTION",
              title: "Langganan Toko Hampir Berakhir",
              message: `Paket ${sub.plan_name || sub.plan_id} toko Anda berakhir pada ${formatExpiryDateId(sub.expires_at)}. Perpanjang agar badge tetap aktif.`,
              href: "/my-shop/subscription",
            })
          )
          .catch(() => {});
        subsReminded++;
      }
    }
  } catch (err) {
    console.warn("[EXPIRY REMINDER SUBS WARN]", err);
  }

  return { adsReminded, subsReminded };
}
