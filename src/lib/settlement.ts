/**
 * Sistem Tier Settlement Berjenjang MarketPointID
 *
 * 5 Tier Settlement:
 * - Restricted (H+15): Toko dalam pengawasan risiko / rasio komplain >= 5% / peninjauan admin
 * - Reguler    (H+7) : Seller baru (masa probation, tidak bisa di-bypass oleh subscription)
 * - Standard   (H+5 Free / H+4 Verified & Official): Seller aktif dengan reputasi stabil
 * - Express    (H+3) : Seller terpercaya dengan rekam jejak tinggi
 * - Priority   (H+2) : Official Partner (batas minimal siklus kliring Xendit)
 */

export type SettlementTier = "ADMIN" | "RESTRICTED" | "REGULER" | "STANDARD" | "EXPRESS" | "PRIORITY";

export interface SettlementMetrics {
  uniqueCompletedOrders: number;
  totalCompletedOrders: number;
  shopAgeDays: number;
  averageRating: number;
  totalReviews: number;
  disputeCount: number;
  disputeRatePercent: number;
}

export interface SettlementNextTierTarget {
  targetTier: SettlementTier;
  targetLabel: string;
  targetDays: number;
  requiredUniqueOrders: number;
  requiredAgeDays: number;
  requiredRating: number;
  maxDisputeRate: number;
  requiresOfficialPartner?: boolean;
}

export interface SettlementProfile {
  tier: SettlementTier;
  /** @deprecated Gunakan `tier` untuk kode baru */
  level: number;
  label: string;
  shortLabel: string;
  days: number;
  ms: number;
  dailyWithdrawLimit: number | null; // Batas penarikan harian per tier (IDR), null = tanpa batas (Admin Store)
  isSubscribed: boolean;
  hasSubscriptionBoost: boolean;
  isRestricted: boolean;
  isManualOverride: boolean;
  metrics: SettlementMetrics;
  nextLevel: SettlementNextTierTarget | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_QUALIFYING_ORDER_AMOUNT = 10_000;

function parseTimestampMs(raw: any): number | null {
  if (!raw) return null;
  if (typeof raw === "number") return raw > 1e12 ? raw : raw * 1000;
  if (typeof raw?.toDate === "function") return raw.toDate().getTime();
  if (typeof raw?.seconds === "number") return raw.seconds * 1000;
  if (typeof raw?._seconds === "number") return raw._seconds * 1000;
  const parsed = new Date(raw).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

export function computeShopSettlementProfile(params: {
  shop?: any | null;
  activePlanId?: string | null;
  orders?: any[];
  reviews?: any[];
}): SettlementProfile {
  const { shop, activePlanId, orders = [], reviews = [] } = params;

  const plan = String(
    activePlanId || shop?.subscription?.planId || shop?.subscriptionPlan || shop?.planId || shop?.tier || "free"
  ).toLowerCase();

  // Khusus Toko Admin (Platform Store): bebas dari sistem level settlement & batas tarik
  const isAdminStore = plan === "admin" || Boolean(shop?.isAdminShop);
  if (isAdminStore) {
    return {
      tier: "ADMIN",
      level: 99,
      label: "Admin Store (Bebas Settlement)",
      shortLabel: "Admin Store",
      days: 0,
      ms: 0,
      dailyWithdrawLimit: null,
      isSubscribed: true,
      hasSubscriptionBoost: true,
      isRestricted: false,
      isManualOverride: false,
      metrics: {
        uniqueCompletedOrders: 0,
        totalCompletedOrders: orders.length,
        shopAgeDays: 0,
        averageRating: Number(shop?.rating || 5.0),
        totalReviews: reviews.length,
        disputeCount: 0,
        disputeRatePercent: 0,
      },
      nextLevel: null,
    };
  }

  const isSubscribed =
    plan === "plus" ||
    plan === "pro" ||
    plan === "prime" ||
    plan === "admin" ||
    Boolean(shop?.isVerified) ||
    Boolean(shop?.isOfficial);

  const isOfficialTier =
    plan === "prime" || plan === "admin" || Boolean(shop?.isOfficial);
  const isOfficialPartner =
    isOfficialTier && Boolean(shop?.settlementPartnerApproved || shop?.isOfficialPartner);

  // 1. Usia toko dalam hari
  const shopCreatedMs =
    parseTimestampMs(shop?.createdAt) ||
    parseTimestampMs(shop?.created_at) ||
    Date.now();
  const shopAgeDays = Math.max(0, Math.floor((Date.now() - shopCreatedMs) / DAY_MS));

  // 2. Hitung transaksi selesai & pembeli unik (anti-fake-order)
  const completedStatuses = new Set(["PAID", "COMPLETED", "SETTLED"]);
  const disputeStatuses = new Set(["DISPUTED", "REFUNDED", "COMPLAINED", "CHARGEBACK"]);

  const seenInvoices = new Set<string>();
  const uniqueQualifyingBuyers = new Set<string>();
  let totalCompletedOrders = 0;
  let disputeCount = 0;

  for (const o of orders) {
    const key = String(o.invoiceNumber || o.id || "");
    if (key && seenInvoices.has(key)) continue;
    if (key) seenInvoices.add(key);

    const status = String(o.status || "").toUpperCase();
    if (disputeStatuses.has(status) || Boolean(o.hasDispute || o.isDisputed)) {
      disputeCount += 1;
    }

    if (completedStatuses.has(status)) {
      totalCompletedOrders += 1;
      const orderValue = Number(o.itemsSubtotal || o.totalAmount || o.amount || 0);
      if (orderValue >= MIN_QUALIFYING_ORDER_AMOUNT) {
        const buyerKey = String(
          o.buyerId || o.userId || o.buyerEmail || o.customerEmail || o.buyerName || key
        )
          .trim()
          .toLowerCase();
        if (buyerKey) {
          uniqueQualifyingBuyers.add(buyerKey);
        }
      }
    }
  }

  const uniqueCompletedOrders = uniqueQualifyingBuyers.size;
  const totalEvaluated = totalCompletedOrders + disputeCount;
  const disputeRatePercent =
    totalEvaluated > 0 ? Number(((disputeCount / totalEvaluated) * 100).toFixed(1)) : 0;

  // 3. Rating rata-rata toko
  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? Number(
          (
            reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / totalReviews
          ).toFixed(2)
        )
      : Number(shop?.rating || 5.0);

  const metrics: SettlementMetrics = {
    uniqueCompletedOrders,
    totalCompletedOrders,
    shopAgeDays,
    averageRating,
    totalReviews,
    disputeCount,
    disputeRatePercent,
  };

  // Manual override admin (misal anomaly hold / review risiko)
  const manualDays = Number(shop?.settlementDaysOverride || 0);
  const isManualOverride = manualDays >= 2;

  // Restricted jika rasio komplain >= 5% atau ditandai berisiko oleh admin
  const isRestricted = disputeRatePercent >= 5 || Boolean(shop?.isRiskRestricted);

  const expressRequiredOrders = isSubscribed ? 30 : 50;

  let tier: SettlementTier = "REGULER";
  let level = 1;
  let label = "Reguler (Probation)";
  let shortLabel = "Reguler";
  let days = 7;
  let dailyWithdrawLimit = 500_000;
  let hasSubscriptionBoost = false;
  let nextLevel: SettlementNextTierTarget | null = {
    targetTier: "STANDARD",
    targetLabel: "Standard",
    targetDays: isSubscribed ? 4 : 5,
    requiredUniqueOrders: 10,
    requiredAgeDays: 14,
    requiredRating: 4.5,
    maxDisputeRate: 5,
  };

  if (isRestricted) {
    tier = "RESTRICTED";
    level = 0;
    label = "Restricted (Pengawasan Risiko)";
    shortLabel = "Restricted";
    days = 15;
    dailyWithdrawLimit = 250_000;
    hasSubscriptionBoost = false;
    nextLevel = {
      targetTier: "REGULER",
      targetLabel: "Reguler",
      targetDays: 7,
      requiredUniqueOrders: 10,
      requiredAgeDays: 14,
      requiredRating: 4.5,
      maxDisputeRate: 5,
    };
  } else if (
    isOfficialPartner &&
    uniqueCompletedOrders >= 100 &&
    shopAgeDays >= 60 &&
    averageRating >= 4.9 &&
    disputeRatePercent < 1
  ) {
    tier = "PRIORITY";
    level = 4;
    label = "Priority (Official Partner)";
    shortLabel = "Priority";
    days = 2;
    dailyWithdrawLimit = 25_000_000;
    hasSubscriptionBoost = true;
    nextLevel = null;
  } else if (
    uniqueCompletedOrders >= expressRequiredOrders &&
    shopAgeDays >= 30 &&
    averageRating >= 4.8 &&
    disputeRatePercent < 2
  ) {
    tier = "EXPRESS";
    level = 3;
    label = "Express (Seller Terpercaya)";
    shortLabel = "Express";
    days = 3;
    dailyWithdrawLimit = 10_000_000;
    hasSubscriptionBoost = isSubscribed;
    nextLevel = {
      targetTier: "PRIORITY",
      targetLabel: "Priority",
      targetDays: 2,
      requiredUniqueOrders: 100,
      requiredAgeDays: 60,
      requiredRating: 4.9,
      maxDisputeRate: 1,
      requiresOfficialPartner: true,
    };
  } else if (
    uniqueCompletedOrders >= 10 &&
    shopAgeDays >= 14 &&
    averageRating >= 4.5 &&
    disputeRatePercent < 5
  ) {
    tier = "STANDARD";
    level = 2;
    label = "Standard (Seller Aktif)";
    shortLabel = "Standard";
    days = isSubscribed ? 4 : 5;
    dailyWithdrawLimit = 2_000_000;
    hasSubscriptionBoost = isSubscribed;
    nextLevel = {
      targetTier: "EXPRESS",
      targetLabel: "Express",
      targetDays: 3,
      requiredUniqueOrders: expressRequiredOrders,
      requiredAgeDays: 30,
      requiredRating: 4.8,
      maxDisputeRate: 2,
    };
  }

  if (isManualOverride) {
    days = manualDays;
  }

  return {
    tier,
    level,
    label,
    shortLabel,
    days,
    ms: days * DAY_MS,
    dailyWithdrawLimit,
    isSubscribed,
    hasSubscriptionBoost,
    isRestricted,
    isManualOverride,
    metrics,
    nextLevel,
  };
}
