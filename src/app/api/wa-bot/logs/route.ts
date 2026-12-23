import { NextResponse } from "next/server";
import { getBotLogs, clearBotLogs } from "@/wa-bot";
import { verifyAdminRequest } from "@/lib/server-auth";

export async function GET(req: Request) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error || "Akses ditolak." }, { status: 403 });
  }
  try {
    const logs = getBotLogs();
    return NextResponse.json({ success: true, logs });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil log bot" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error || "Akses ditolak." }, { status: 403 });
  }
  try {
    clearBotLogs();
    return NextResponse.json({ success: true, message: "Log berhasil dibersihkan" });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Gagal membersihkan log" },
      { status: 500 }
    );
  }
}
