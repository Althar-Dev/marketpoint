import { NextResponse } from "next/server";
import { getBotStatus, initWASocket } from "@/wa-bot";
import { verifyAdminRequest } from "@/lib/server-auth";

export async function GET(req: Request) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error || "Akses ditolak." }, { status: 403 });
  }
  try {
    let status = getBotStatus();
    if (status.status === "DISCONNECTED" && status.hasSession) {
      // Auto reconnect using saved session files if disconnected
      initWASocket().catch((err) => console.error("Auto init socket error:", err));
      status = getBotStatus();
    }
    return NextResponse.json({ success: true, status });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error || "Akses ditolak." }, { status: 403 });
  }
  try {
    await initWASocket();
    const status = getBotStatus();
    return NextResponse.json({ success: true, message: "Inisialisasi WhatsApp Bot dimulai", status });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
