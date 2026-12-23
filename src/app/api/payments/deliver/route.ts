import { NextResponse } from "next/server";
import { deliverProductLicense } from "@/lib/delivery";
import { getDbTransactionByInvoice } from "@/lib/database/transaction-db";
import { verifyAdminRequest } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      orderId,
      productId,
      productTitle,
      recipientEmail,
      recipientName,
      variant,
      quantity,
      forceResend,
    } = body;

    if (!orderId || !recipientEmail) {
      return NextResponse.json(
        {
          success: false,
          error: "orderId dan recipientEmail wajib disertakan.",
        },
        { status: 400 }
      );
    }

    // Security Gate: Check internal secret OR admin auth OR verified PAID transaction matching buyer email
    const internalSecret = req.headers.get("x-internal-secret");
    const isAuthorizedInternal = Boolean(
      process.env.INTERNAL_API_SECRET && internalSecret === process.env.INTERNAL_API_SECRET
    );
    const adminCheck = !isAuthorizedInternal ? await verifyAdminRequest(req) : { authorized: true };
    const isPrivileged = isAuthorizedInternal || adminCheck.authorized;

    let safeRecipientEmail = String(recipientEmail).trim().toLowerCase();
    let safeForceResend = Boolean(forceResend);

    if (!isPrivileged) {
      // Look up transaction in PostgreSQL database to verify payment status
      const tx = await getDbTransactionByInvoice(orderId);
      if (!tx) {
        return NextResponse.json(
          {
            success: false,
            error: `Nomor pesanan ${orderId} tidak ditemukan dalam sistem database.`,
          },
          { status: 404 }
        );
      }

      const txStatus = String(tx.status || "").toUpperCase();
      const isPaid = txStatus === "PAID" || txStatus === "SETTLED" || txStatus === "SUCCESS";
      if (!isPaid) {
        return NextResponse.json(
          {
            success: false,
            error: `Akses ditolak: Pesanan ${orderId} belum terverifikasi lunas (Status saat ini: ${tx.status}).`,
          },
          { status: 403 }
        );
      }

      // Prevent hijacking digital license delivery to an arbitrary attacker email
      const txBuyerEmail = String(tx.buyerEmail || "").trim().toLowerCase();
      if (txBuyerEmail && txBuyerEmail !== safeRecipientEmail) {
        return NextResponse.json(
          {
            success: false,
            error: "Akses ditolak: Email penerima tidak sesuai dengan email pembeli pada transaksi ini.",
          },
          { status: 403 }
        );
      }
      if (txBuyerEmail) {
        safeRecipientEmail = txBuyerEmail;
      }
      // Disallow unauthenticated arbitrary forceResend spamming
      safeForceResend = false;
    }

    const result = await deliverProductLicense({
      orderId,
      productId,
      productTitle,
      recipientEmail: safeRecipientEmail,
      recipientName,
      variant,
      quantity: Number(quantity) || 1,
      forceResend: safeForceResend,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("[API PAYMENTS DELIVER ERROR]", err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || "Gagal memproses pengiriman produk.",
      },
      { status: 500 }
    );
  }
}
