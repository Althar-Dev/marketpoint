/**
 * Phone number & JID normalization helpers for MarketPointID WA Bot
 */

/**
 * Format phone number to WhatsApp digits format (e.g. 08123456789 -> 628123456789)
 */
export function formatPhoneNumber(phone: string): string {
  let cleaned = String(phone || "").replace(/\D/g, "");
  if (cleaned.startsWith("0")) {
    cleaned = "62" + cleaned.slice(1);
  } else if (!cleaned.startsWith("62") && cleaned.length >= 9) {
    cleaned = "62" + cleaned;
  }
  return cleaned;
}

/**
 * Normalize a JID or phone string to 62... digits for comparisons
 */
export function normalizeJidOrPhone(jidOrPhone?: string): string {
  if (!jidOrPhone) return "";
  const raw = String(jidOrPhone).split("@")[0].split(":")[0];
  return formatPhoneNumber(raw);
}
