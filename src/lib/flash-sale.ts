export interface FlashSaleProductItem {
  productId: string;
  /** Optional: if set, this flash sale entry applies only to this specific variant name. If omitted/empty, applies to all variants of the product. */
  variantName?: string | null;
  title: string;
  imageUrl?: string;
  originalPrice: number;
  discountPrice: number;
  discountPercentage: number;
  quota: number;
  sold: number;
}

export interface FlashSaleSession {
  id: string;
  name: string;
  startTime: string; // YYYY-MM-DDTHH:mm
  endTime: string;   // YYYY-MM-DDTHH:mm
  status: "ACTIVE" | "INACTIVE";
  products: FlashSaleProductItem[];
  createdAt: string;
  updatedAt?: string;
}

export interface ActiveFlashSaleInfo {
  session: FlashSaleSession;
  item: FlashSaleProductItem;
  variantName?: string | null;
  originalPrice: number;
  discountPrice: number;
  discountPercentage: number;
  quota: number;
  sold: number;
  remainingQuota: number;
  endTimeMs: number;
  startTimeMs: number;
  isOngoing: boolean;
  isUpcoming: boolean;
}

function normalizeVariant(v?: string | null): string {
  return String(v || "").trim().toLowerCase();
}

export function makeVariantKey(productId: string | number, variantName: string): string {
  return `${String(productId)}::${String(variantName || "").trim()}`;
}

/**
 * Checks whether a voucher applies to a given product (and optional selected variant).
 * Backward-compatible with legacy vouchers that only set applicableProductIds.
 */
export function isVoucherApplicableToProductVariant(
  voucher: {
    scope?: string;
    applicableProductIds?: string[];
    applicableVariantKeys?: string[];
  },
  productId: string | number,
  variantName?: string | null
): boolean {
  if (!voucher) return false;
  if (voucher.scope !== "SPECIFIC_PRODUCTS") return true;

  const pid = String(productId);
  const prodIds = Array.isArray(voucher.applicableProductIds)
    ? voucher.applicableProductIds.map(String)
    : [];
  const varKeys = Array.isArray(voucher.applicableVariantKeys)
    ? voucher.applicableVariantKeys.map(String)
    : [];

  // Check if voucher restricts specific variants for this product
  const productVarKeys = varKeys.filter((k) => k.startsWith(`${pid}::`));
  if (productVarKeys.length > 0) {
    if (!variantName) return true; // Product-level card check (at least one variant eligible)
    const targetNorm = normalizeVariant(variantName);
    return productVarKeys.some(
      (k) => normalizeVariant(k.slice(pid.length + 2)) === targetNorm
    );
  }

  // Otherwise fall back to product-level match
  return prodIds.includes(pid);
}

/**
 * Check if a product (or a specific variant of that product) is part of an ongoing active flash sale session.
 * - If `variantName` is provided: matches an exact variant entry first, or a product-wide entry (no variantName).
 * - If `variantName` is omitted: returns the best (lowest discountPrice) active flash sale entry for the product.
 */
export function getProductActiveFlashSale(
  productId: string,
  flashSales?: FlashSaleSession[] | null,
  nowMs: number = Date.now(),
  variantName?: string | null
): ActiveFlashSaleInfo | null {
  if (!flashSales || !Array.isArray(flashSales) || !productId) return null;

  const targetVar = normalizeVariant(variantName);
  let bestMatch: ActiveFlashSaleInfo | null = null;

  for (const session of flashSales) {
    if (session.status !== "ACTIVE") continue;

    const startMs = new Date(session.startTime).getTime();
    const endMs = new Date(session.endTime).getTime();

    if (nowMs >= startMs && nowMs <= endMs) {
      const matchingItems = (session.products || []).filter(
        (p) => String(p.productId) === String(productId)
      );

      for (const item of matchingItems) {
        const quota = Number(item.quota || 0);
        const sold = Number(item.sold || 0);
        const remainingQuota = Math.max(0, quota - sold);
        if (remainingQuota <= 0) continue;

        const itemVar = normalizeVariant(item.variantName);

        if (targetVar) {
          // Variant-specific lookup: accept exact variant match or product-wide (empty itemVar)
          if (itemVar && itemVar !== targetVar) continue;
        }

        const candidate: ActiveFlashSaleInfo = {
          session,
          item,
          variantName: item.variantName || null,
          originalPrice: Number(item.originalPrice || 0),
          discountPrice: Number(item.discountPrice || 0),
          discountPercentage: Number(item.discountPercentage || 0),
          quota,
          sold,
          remainingQuota,
          endTimeMs: endMs,
          startTimeMs: startMs,
          isOngoing: true,
          isUpcoming: false,
        };

        // Prefer exact variant match over product-wide fallback; otherwise pick lowest price
        if (targetVar && itemVar === targetVar) {
          return candidate;
        }
        if (!bestMatch || candidate.discountPrice < bestMatch.discountPrice) {
          bestMatch = candidate;
        }
      }
    }
  }

  return bestMatch;
}

/**
 * Returns a Set of lowercase variant names that have an active flash sale for a product,
 * plus a boolean indicating whether ALL variants are on flash sale (product-wide entry).
 */
export function getProductFlashSaleVariantMap(
  productId: string,
  flashSales?: FlashSaleSession[] | null,
  nowMs: number = Date.now()
): { allVariants: boolean; variantNames: Set<string> } {
  const variantNames = new Set<string>();
  let allVariants = false;

  if (!flashSales || !Array.isArray(flashSales) || !productId) {
    return { allVariants, variantNames };
  }

  for (const session of flashSales) {
    if (session.status !== "ACTIVE") continue;
    const startMs = new Date(session.startTime).getTime();
    const endMs = new Date(session.endTime).getTime();
    if (nowMs < startMs || nowMs > endMs) continue;

    for (const item of session.products || []) {
      if (String(item.productId) !== String(productId)) continue;
      const remaining = Math.max(0, Number(item.quota || 0) - Number(item.sold || 0));
      if (remaining <= 0) continue;

      const v = normalizeVariant(item.variantName);
      if (!v) {
        allVariants = true;
      } else {
        variantNames.add(v);
      }
    }
  }

  return { allVariants, variantNames };
}

/**
 * Check if a product (or specific variant) is part of an upcoming flash sale session in the shop.
 */
export function getProductUpcomingFlashSale(
  productId: string,
  flashSales?: FlashSaleSession[] | null,
  nowMs: number = Date.now(),
  variantName?: string | null
): ActiveFlashSaleInfo | null {
  if (!flashSales || !Array.isArray(flashSales) || !productId) return null;

  const targetVar = normalizeVariant(variantName);

  for (const session of flashSales) {
    if (session.status !== "ACTIVE") continue;

    const startMs = new Date(session.startTime).getTime();
    const endMs = new Date(session.endTime).getTime();

    if (nowMs < startMs) {
      const matchingItems = (session.products || []).filter(
        (p) => String(p.productId) === String(productId)
      );
      for (const item of matchingItems) {
        const itemVar = normalizeVariant(item.variantName);
        if (targetVar && itemVar && itemVar !== targetVar) continue;
        return {
          session,
          item,
          variantName: item.variantName || null,
          originalPrice: Number(item.originalPrice || 0),
          discountPrice: Number(item.discountPrice || 0),
          discountPercentage: Number(item.discountPercentage || 0),
          quota: Number(item.quota || 0),
          sold: Number(item.sold || 0),
          remainingQuota: Math.max(0, Number(item.quota || 0) - Number(item.sold || 0)),
          endTimeMs: endMs,
          startTimeMs: startMs,
          isOngoing: false,
          isUpcoming: true,
        };
      }
    }
  }

  return null;
}

/**
 * Formats seconds into HH:MM:SS or DD hari HH:MM:SS
 */
export function formatCountdown(totalSeconds: number): string {
  if (totalSeconds <= 0) return "00:00:00";

  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  if (days > 0) {
    return `${days}h ${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}:${ss}`;
}

/**
 * Recursively strips `undefined` properties so Firestore updateDoc/setDoc never rejects payloads.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) return data;
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof data === "object" && Object.getPrototypeOf(data) === Object.prototype) {
    const cleaned: Record<string, any> = {};
    for (const [k, v] of Object.entries(data as Record<string, any>)) {
      if (v !== undefined) {
        cleaned[k] = sanitizeForFirestore(v);
      }
    }
    return cleaned as T;
  }
  return data;
}
