import { NextResponse } from "next/server";
import { getShopSubscription, updateShopSubscription } from "@/lib/database/subscription";
import { patchShop } from "@/lib/database/shop-db";
import { getPlatformSettings } from "@/lib/database/settings";
import { deductUserBalance, addUserBalance } from "@/lib/database/balance";
import { extractBearerToken, verifyAdminRequest, verifyFirebaseIdToken, verifyShopAuthorization } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = searchParams.get("shopId");

    const settings = await getPlatformSettings();
    const commissions = settings?.commissions || {
      free: 7.0,
      plus: 5.0,
      pro: 3.5,
      prime: 2.0,
    };

    let subscription = null;
    if (shopId) {
      subscription = await getShopSubscription(shopId);
    }

    return NextResponse.json({
      success: true,
      subscription,
      commissions,
      plans: settings?.plans || [],
    });
  } catch (error: any) {
    console.error("[API SUBSCRIPTION GET ERROR]", error);
    return NextResponse.json({ success: false, error: error.message || "Gagal mengambil data berlangganan." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { shopId, planId, billingCycle, paymentMethod } = body;

    if (!shopId || !planId) {
      return NextResponse.json({ success: false, error: "Field shopId dan planId wajib diisi." }, { status: 400 });
    }

    const validPlanIds = ["free", "plus", "pro", "prime", "admin"];
    if (!validPlanIds.includes(planId)) {
      return NextResponse.json({ success: false, error: "Paket berlangganan tidak valid." }, { status: 400 });
    }

    // Check internal secret (e.g. payment webhook activating subscription)
    const internalSecret = req.headers.get("x-internal-secret");
    const isInternal = Boolean(process.env.INTERNAL_API_SECRET && internalSecret === process.env.INTERNAL_API_SECRET);

    let callerUid: string | null = null;

    if (!isInternal) {
      const token = extractBearerToken(req);
      if (!token) {
        return NextResponse.json(
          { success: false, error: "Otentikasi diperlukan: Header Authorization: Bearer <TOKEN> wajib disertakan." },
          { status: 401 }
        );
      }

      const auth = await verifyFirebaseIdToken(token);
      if (!auth.valid || !auth.uid) {
        return NextResponse.json(
          { success: false, error: auth.error || "Token autentikasi tidak valid." },
          { status: 401 }
        );
      }
      callerUid = auth.uid;

      const access = await verifyShopAuthorization(auth.uid, shopId, undefined, token);
      if (!access.authorized) {
        return NextResponse.json(
          { success: false, error: access.reason || "Akses ditolak: Anda tidak memiliki wewenang untuk toko ini." },
          { status: 403 }
        );
      }

      // Non-admins cannot grant themselves the 'admin' plan for free.
      if (planId === "admin" && !access.isAdmin) {
        const adminCheck = await verifyAdminRequest(req);
        if (!adminCheck.authorized) {
          return NextResponse.json(
            { success: false, error: "Akses ditolak: Paket Admin hanya dapat diaktifkan oleh Administrator Platform." },
            { status: 403 }
          );
        }
      }
    }

    const cycle = billingCycle === "yearly" ? "yearly" : "monthly";

    // Handle atomic wallet balance payment (Saldo MPointID)
    let remainingBalance: number | undefined = undefined;
    let chargedAmount = 0;

    if (paymentMethod === "wallet_balance" && planId !== "free" && planId !== "admin") {
      if (!callerUid) {
        return NextResponse.json(
          { success: false, error: "Autentikasi pengguna diperlukan untuk membayar dengan Saldo MPointID." },
          { status: 401 }
        );
      }

      const DEFAULT_PRICES: Record<string, { monthly: number; yearly: number }> = {
        plus: { monthly: 49000, yearly: 490000 },
        pro: { monthly: 129000, yearly: 1290000 },
        prime: { monthly: 299000, yearly: 2990000 },
      };

      const settings = await getPlatformSettings().catch(() => null);
      const planCfg = settings?.plans?.find((p: any) => p.id === planId);
      const fallback = DEFAULT_PRICES[planId] || { monthly: 0, yearly: 0 };
      const planPrice =
        cycle === "yearly"
          ? Number(planCfg?.yearlyPrice ?? fallback.yearly)
          : Number(planCfg?.monthlyPrice ?? fallback.monthly);

      if (planPrice > 0) {
        const deduction = await deductUserBalance(callerUid, planPrice);
        if (!deduction.success) {
          return NextResponse.json(
            {
              success: false,
              error:
                deduction.message ||
                `Saldo MPointID tidak mencukupi. Dibutuhkan Rp ${planPrice.toLocaleString("id-ID")}.`,
              balance: deduction.balance,
            },
            { status: 400 }
          );
        }
        remainingBalance = deduction.balance;
        chargedAmount = planPrice;
      }
    }

    let subscription;
    try {
      subscription = await updateShopSubscription(shopId, planId as any, cycle);
      // Sync badges & subscription status to PostgreSQL shops table
      const isVerified = planId === "pro" || planId === "prime" || planId === "admin";
      const isOfficial = planId === "prime" || planId === "admin";
      await patchShop(shopId, {
        isVerified,
        verified: isVerified,
        isOfficial,
        official: isOfficial,
        subscription: {
          planId: subscription.planId,
          planName: subscription.planName,
          billingCycle: subscription.billingCycle,
          maxProducts: subscription.maxProducts,
          commissionRate: subscription.commissionRate,
          status: subscription.status,
          expiresAt: subscription.expiresAt || null,
        },
      }).catch((syncErr) => console.warn("[SUBSCRIPTION PG SHOP SYNC WARN]", syncErr));
    } catch (subErr) {
      if (chargedAmount > 0 && callerUid) {
        await addUserBalance(callerUid, chargedAmount).catch(() => {});
      }
      throw subErr;
    }

    if (callerUid) {
      import("@/lib/database/notification-db")
        .then(({ createUserNotification }) =>
          createUserNotification({
            userId: callerUid,
            category: "TRANSACTION",
            type: "PAYMENT",
            title: `Paket Toko ${subscription.planName} Aktif!`,
            message:
              chargedAmount > 0
                ? `Pembayaran Rp ${chargedAmount.toLocaleString("id-ID")} via Saldo MPointID berhasil. Fitur & kuota paket ${subscription.planName} sudah aktif.`
                : `Paket langganan toko Anda telah diperbarui ke ${subscription.planName}.`,
            href: "/my-shop/subscription",
          })
        )
        .catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message:
        chargedAmount > 0
          ? `Pembayaran Rp ${chargedAmount.toLocaleString("id-ID")} dengan Saldo MPointID berhasil! Paket ${subscription.planName} aktif.`
          : `Berhasil mengubah paket toko ke ${subscription.planName}.`,
      subscription,
      balance: remainingBalance,
      paidAmount: chargedAmount,
    });
  } catch (error: any) {
    console.error("[API SUBSCRIPTION POST ERROR]", error);
    return NextResponse.json({ success: false, error: error.message || "Gagal memproses berlangganan." }, { status: 500 });
  }
}
