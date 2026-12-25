import { NextResponse } from "next/server";
import {
  subscribeRestockAlert,
  checkRestockAlertStatus,
} from "@/lib/database/restock-alert-db";
import { extractBearerToken, verifyFirebaseIdToken } from "@/lib/server-auth";
import { firebaseConfig } from "@/firebase/config";

export const dynamic = "force-dynamic";

async function fetchVerifiedUserPhone(uid: string, token: string): Promise<{
  phone: string;
  isVerified: boolean;
}> {
  const projectId = firebaseConfig.projectId || "marketpointid";
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return { phone: "", isVerified: false };
    const data = await res.json();
    const fields = data?.fields || {};
    const phone =
      fields.phoneNumber?.stringValue ||
      fields.phone?.stringValue ||
      fields.whatsapp?.stringValue ||
      "";
    const explicitFalse = fields.phoneVerified?.booleanValue === false;
    return {
      phone: phone.trim(),
      isVerified: Boolean(phone.trim()) && !explicitFalse,
    };
  } catch {
    return { phone: "", isVerified: false };
  }
}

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
    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Silakan login terlebih dahulu untuk mengaktifkan pengingat restock." },
        { status: 401 }
      );
    }

    const auth = await verifyFirebaseIdToken(token);
    if (!auth.valid || !auth.uid) {
      return NextResponse.json(
        { success: false, error: "Sesi login tidak valid. Silakan login ulang." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { productId, variantName } = body || {};

    if (!productId) {
      return NextResponse.json(
        { success: false, error: "ID produk wajib diisi." },
        { status: 400 }
      );
    }

    const { phone, isVerified } = await fetchVerifiedUserPhone(auth.uid, token);
    if (!phone || !isVerified) {
      return NextResponse.json(
        {
          success: false,
          code: "PHONE_NOT_VERIFIED",
          error:
            "Nomor WhatsApp Anda belum ditambahkan atau belum terverifikasi. Silakan lengkapi & verifikasi nomor HP di Pengaturan Profil terlebih dahulu.",
        },
        { status: 400 }
      );
    }

    const result = await subscribeRestockAlert({
      productId: String(productId),
      variantName: variantName ? String(variantName) : "",
      userId: auth.uid,
      phone,
    });

    return NextResponse.json({
      success: true,
      alreadySubscribed: result.alreadySubscribed,
      message: result.alreadySubscribed
        ? "Nomor WhatsApp terverifikasi Anda sudah terdaftar untuk pengingat restock produk ini."
        : "Berhasil! Kami akan mengirim pesan WhatsApp ke nomor terverifikasi Anda begitu stok tersedia lagi.",
    });
  } catch (error: any) {
    console.error("[API RESTOCK ALERT POST ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mendaftarkan pengingat restock" },
      { status: 400 }
    );
  }
}
