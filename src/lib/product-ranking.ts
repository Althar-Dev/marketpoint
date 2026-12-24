/**
 * Smart Marketplace Discovery & Ranking Engine (Tokopedia/Shopee-style)
 * Combines:
 *  1. Product quality score (sales, rating, active Flash Sale/Voucher, Official/Verified, freshness)
 *  2. Lightweight user personalization (recently viewed categories & search keywords in localStorage)
 *  3. Controlled per-session jitter so listings stay fresh across visits without flickering mid-session
 *  4. Shop diversity (prevents one shop from monopolizing consecutive slots when multiple shops exist)
 *  5. Fair Sponsored rotation & strategic slot interleaving (#1, #5, #9, ...)
 */

import { getProductActiveFlashSale } from "@/lib/flash-sale";

const INTEREST_STORAGE_KEY = "mp_user_interests_v1";

export interface UserInterests {
  categories: Record<string, number>; // categoryId or lowercase name -> weight
  keywords: string[]; // recent search keywords
  updatedAt: number;
}

export function getUserInterests(): UserInterests {
  if (typeof window === "undefined") {
    return { categories: {}, keywords: [], updatedAt: 0 };
  }
  try {
    const raw = window.localStorage.getItem(INTEREST_STORAGE_KEY);
    if (!raw) return { categories: {}, keywords: [], updatedAt: 0 };
    const parsed = JSON.parse(raw);
    return {
      categories: parsed?.categories && typeof parsed.categories === "object" ? parsed.categories : {},
      keywords: Array.isArray(parsed?.keywords) ? parsed.keywords.slice(0, 10) : [],
      updatedAt: Number(parsed?.updatedAt || 0),
    };
  } catch {
    return { categories: {}, keywords: [], updatedAt: 0 };
  }
}

export function recordProductInterest(input: {
  categoryId?: string | number | null;
  categoryName?: string | null;
  keyword?: string | null;
}): void {
  if (typeof window === "undefined") return;
  try {
    const current = getUserInterests();

    if (input.categoryId !== undefined && input.categoryId !== null && String(input.categoryId).trim()) {
      const key = `id:${String(input.categoryId).trim()}`;
      current.categories[key] = Math.min(10, (current.categories[key] || 0) + 1);
    }
    if (input.categoryName && input.categoryName.trim()) {
      const key = `name:${input.categoryName.trim().toLowerCase()}`;
      current.categories[key] = Math.min(10, (current.categories[key] || 0) + 1);
    }
    if (input.keyword && input.keyword.trim().length >= 2) {
      const kw = input.keyword.trim().toLowerCase();
      current.keywords = [kw, ...current.keywords.filter((k) => k !== kw)].slice(0, 8);
    }

    // Keep top 16 category weights
    const entries = Object.entries(current.categories)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16);
    current.categories = Object.fromEntries(entries);
    current.updatedAt = Date.now();

    window.localStorage.setItem(INTEREST_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Fast deterministic hash -> float in [0, 1)
 */
function seededRandom(str: string, seed: number): number {
  let h = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Reorder list so no single shop dominates more than `maxConsecutive` adjacent slots
 * when products from other shops are available.
 */
function applyShopDiversity<T extends { shopId?: string; shopSlug?: string }>(
  items: T[],
  maxConsecutive = 2
): T[] {
  if (items.length <= maxConsecutive) return items;

  const uniqueShops = new Set(items.map((p) => String(p.shopId || p.shopSlug || "")));
  if (uniqueShops.size <= 1) return items;

  const pool = [...items];
  const result: T[] = [];

  while (pool.length > 0) {
    let pickIdx = 0;
    if (result.length >= maxConsecutive) {
      const lastShop = String(result[result.length - 1]?.shopId || result[result.length - 1]?.shopSlug || "");
      let streak = 1;
      for (let i = result.length - 2; i >= 0 && streak < maxConsecutive; i--) {
        const s = String(result[i]?.shopId || result[i]?.shopSlug || "");
        if (s === lastShop) streak++;
        else break;
      }

      if (streak >= maxConsecutive) {
        const altIdx = pool.findIndex(
          (p) => String(p.shopId || p.shopSlug || "") !== lastShop
        );
        if (altIdx !== -1) pickIdx = altIdx;
      }
    }

    result.push(pool.splice(pickIdx, 1)[0]);
  }

  return result;
}

export interface RankProductsOptions {
  /** Session-stable random seed (e.g. generated once per mount) */
  seed: number;
  /** Optional preferred category ID (e.g. on Product Detail recommendations) */
  preferCategoryId?: number | null;
  /** Interleave gap between sponsored items (default 4 -> slots #1, #5, #9, ...) */
  sponsoredStep?: number;
  /** Current timestamp in ms for freshness & Flash Sale checks */
  nowMs?: number;
  /** Whether to apply shop diversity (default true) */
  diversifyShops?: boolean;
}

export function rankProductsSmart<T extends Record<string, any>>(
  products: T[],
  options: RankProductsOptions
): T[] {
  if (!Array.isArray(products) || products.length <= 1) return products;

  const {
    seed,
    preferCategoryId = null,
    sponsoredStep = 4,
    nowMs = Date.now(),
    diversifyShops = true,
  } = options;

  const interests = getUserInterests();
  const DAY_MS = 24 * 60 * 60 * 1000;

  const scoreProduct = (p: T): number => {
    let score = 0;

    // 1. Sales & Rating performance
    const sold = Number(p.salesCount ?? p.soldCount ?? p.sold ?? 0);
    if (sold > 0) score += Math.min(26, Math.log10(sold + 1) * 15);

    const rating = Number(p.ratingAvg || 0);
    if (rating > 0) score += rating * 4;

    // 2. Active promos (Flash Sale / Voucher / Discount)
    const hasFs = Boolean(
      p.flashSale || getProductActiveFlashSale(String(p.id), p.shopFlashSales, nowMs)
    );
    if (hasFs) score += 16;
    else if (p.discountPrice && Number(p.discountPrice) > Number(p.price || 0)) score += 6;

    if (Array.isArray(p.shopVouchers) && p.shopVouchers.some((v: any) => v?.status === "ACTIVE")) {
      score += 5;
    }

    // 3. Shop trust signals
    if (p.shopIsOfficial) score += 10;
    else if (p.shopIsVerified) score += 5;

    // 4. Freshness boost for new listings
    if (p.createdAt) {
      const ageDays = Math.max(0, (nowMs - new Date(p.createdAt).getTime()) / DAY_MS);
      if (ageDays <= 7) score += 12;
      else if (ageDays <= 30) score += 6;
    }

    // 5. Contextual category match (e.g. similar products)
    if (preferCategoryId && Number(p.categoryId) === Number(preferCategoryId)) {
      score += 24;
    }

    // 6. Lightweight user interest match
    if (p.categoryId && interests.categories[`id:${String(p.categoryId)}`]) {
      score += Math.min(18, interests.categories[`id:${String(p.categoryId)}`] * 4);
    } else if (p.categoryName && interests.categories[`name:${String(p.categoryName).toLowerCase()}`]) {
      score += Math.min(18, interests.categories[`name:${String(p.categoryName).toLowerCase()}`] * 4);
    }

    if (interests.keywords.length > 0) {
      const titleLower = String(p.title || "").toLowerCase();
      if (interests.keywords.some((kw) => titleLower.includes(kw))) {
        score += 14;
      }
    }

    // 7. Controlled per-session jitter (± fresh rotation across page visits)
    score += seededRandom(String(p.id || p.title || ""), seed) * 28;

    return score;
  };

  // Separate Sponsored vs Organic
  const sponsored = products.filter((p) => Boolean(p.isSponsored));
  const organic = products.filter((p) => !p.isSponsored);

  // Rotate sponsored products fairly each visit (with slight preference for matching category)
  const rankedSponsored = [...sponsored].sort((a, b) => {
    const aCat = preferCategoryId && Number(a.categoryId) === Number(preferCategoryId) ? 1 : 0;
    const bCat = preferCategoryId && Number(b.categoryId) === Number(preferCategoryId) ? 1 : 0;
    if (aCat !== bCat) return bCat - aCat;
    return seededRandom(`sp-${a.id}`, seed) - seededRandom(`sp-${b.id}`, seed);
  });

  // Rank organic products by composite score + jitter
  const scoredOrganic = organic
    .map((p) => ({ item: p, score: scoreProduct(p) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);

  const diversifiedOrganic = diversifyShops
    ? applyShopDiversity(scoredOrganic, 2)
    : scoredOrganic;

  if (rankedSponsored.length === 0) return diversifiedOrganic;
  if (diversifiedOrganic.length === 0) return rankedSponsored;

  // Interleave Sponsored products at strategic slots (#1, #5, #9, ...)
  const step = Math.max(2, sponsoredStep);
  const finalList: T[] = [];
  let spIdx = 0;
  let orgIdx = 0;

  while (spIdx < rankedSponsored.length || orgIdx < diversifiedOrganic.length) {
    const isSponsoredSlot = finalList.length % step === 0;
    if (isSponsoredSlot && spIdx < rankedSponsored.length) {
      finalList.push(rankedSponsored[spIdx++]);
    } else if (orgIdx < diversifiedOrganic.length) {
      finalList.push(diversifiedOrganic[orgIdx++]);
    } else if (spIdx < rankedSponsored.length) {
      finalList.push(rankedSponsored[spIdx++]);
    }
  }

  return finalList;
}
