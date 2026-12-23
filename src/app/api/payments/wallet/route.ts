import { NextResponse } from "next/server";
import { verifyFirebaseIdToken } from "@/lib/server-auth";
import { deductUserBalance } from "@/lib/database/balance";
import { createDbTransaction } from "@/lib/database/transaction-db";

export const dynamic = "force-dynamic";

/**
 * POST /api/payments/wallet
 * Atomically deducts user's MarketPoint Pay balance and records a PAID transaction in PostgreSQL.
 */
export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!token) {
      return NextResponse.json(
        { success: false, message: "Autentikasi diperlukan untuk membayar dengan saldo." },
        { status: 401 }
      );
    }

    const tokenAuth = await verifyFirebaseIdToken(token);
    if (!tokenAuth.valid || !tokenAuth.uid) {
      return NextResponse.json(
        { success: false, message: tokenAuth.error || "Sesi login tidak valid. Silakan masuk ulang." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const amount = Math.round(Number(body?.amount || 0));
    const invoiceNumber = String(body?.invoiceNumber || "").trim();

    if (!invoiceNumber || isNaN(amount) || amount < 1) {
      return NextResponse.json(
        { success: false, message: "Data tagihan atau nominal pembayaran tidak valid." },
        { status: 400 }
      );
    }

    // Atomic row-locked deduction in PostgreSQL
    const deductRes = await deductUserBalance(tokenAuth.uid, amount);
    if (!deductRes.success) {
      return NextResponse.json(
        {
          success: false,
          message: deductRes.message || "Saldo Anda tidak mencukupi.",
          balance: deductRes.balance,
        },
        { status: 400 }
      );
    }

    // Record PAID transaction in PostgreSQL
    const txPayload = body?.transaction || {};
    await createDbTransaction({
      ...txPayload,
      invoiceNumber,
      userId: tokenAuth.uid,
      totalAmount: amount,
      paymentMethod: "wallet_balance",
      paymentMethodName: "Saldo MarketPoint Pay",
      paymentCategory: "WALLET",
      channelCode: "WALLET_BALANCE",
      paymentCode: invoiceNumber,
      status: "PAID",
    });

    return NextResponse.json({
      success: true,
      invoiceNumber,
      newBalance: deductRes.balance,
      status: "PAID",
    });
  } catch (error: any) {
    console.error("[API PAYMENTS WALLET ERROR]", error);
    return NextResponse.json(
      { success: false, message: error.message || "Terjadi kesalahan saat memproses pembayaran saldo." },
      { status: 500 }
    );
  }
}
