import { NextResponse } from "next/server";
import {
  subscribeRestockAlert,
  checkRestockAlertStatus,
} from "@/lib/database/restock-alert-db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const productId = searchParams.get("productId") || "";
    const variantName = searchParams.get("variantName") || "";
    const userId = searchParams.get("userId") || "";
    const phone = searchParams.get("phone") || "";

    if (!productId) {
      return NextResponse.json(
        { success: false, error: "productId wajib diisi" },
        { status: 400 }
      );
    }

    const subscribed = await checkRestockAlertStatus({
      productId,
      variantName,
      userId,
      phone,
    });

    return NextResponse.json({ success: true, subscribed });
  } catch (error: any) {
    console.error("[API RESTOCK ALERT GET ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memeriksa status pengingat" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { productId, variantName, userId, phone } = body || {};

    if (!productId || !phone) {
      return NextResponse.json(
        { success: false, error: "Produk dan nomor WhatsApp wajib diisi." },
        { status: 400 }
      );
    }

    const result = await subscribeRestockAlert({
      productId: String(productId),
      variantName: variantName ? String(variantName) : "",
      userId: userId ? String(userId) : null,
      phone: String(phone),
    });

    return NextResponse.json({
      success: true,
      alreadySubscribed: result.alreadySubscribed,
      message: result.alreadySubscribed
        ? "Nomor WhatsApp Anda sudah terdaftar untuk pengingat restock produk ini."
        : "Berhasil! Kami akan mengirim pesan WhatsApp otomatis begitu stok tersedia lagi.",
    });
  } catch (error: any) {
    console.error("[API RESTOCK ALERT POST ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mendaftarkan pengingat restock" },
      { status: 400 }
    );
  }
}
