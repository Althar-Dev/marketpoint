import { NextResponse } from "next/server";
import { extractBearerToken, verifyFirebaseIdToken } from "@/lib/server-auth";
import {
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/database/notification-db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const auth = await verifyFirebaseIdToken(token);
    if (!auth.valid || !auth.uid) {
      return NextResponse.json({ success: false, error: "Invalid token" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const limit = Number(searchParams.get("limit") || 30);
    const notifications = await getUserNotifications(auth.uid, limit);

    return NextResponse.json(
      { success: true, notifications },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: any) {
    console.error("[API NOTIFICATIONS GET ERROR]", err);
    return NextResponse.json(
      { success: false, error: err.message || "Gagal memuat notifikasi" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const auth = await verifyFirebaseIdToken(token);
    if (!auth.valid || !auth.uid) {
      return NextResponse.json({ success: false, error: "Invalid token" }, { status: 401 });
    }

    const body = await req.json();
    if (body?.markAll) {
      const cat =
        body.category === "TRANSACTION" || body.category === "UPDATE"
          ? body.category
          : undefined;
      await markAllNotificationsRead(auth.uid, cat);
      return NextResponse.json({ success: true });
    }

    if (body?.id) {
      await markNotificationRead(auth.uid, String(body.id));
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, error: "Parameter id atau markAll wajib diisi" }, { status: 400 });
  } catch (err: any) {
    console.error("[API NOTIFICATIONS PATCH ERROR]", err);
    return NextResponse.json(
      { success: false, error: err.message || "Gagal memperbarui notifikasi" },
      { status: 500 }
    );
  }
}
