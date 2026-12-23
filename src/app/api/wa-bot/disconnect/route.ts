import { NextResponse } from "next/server";
import { clearBotSession } from "@/wa-bot";
import { verifyAdminRequest } from "@/lib/server-auth";

export async function POST(req: Request) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error || "Akses ditolak." }, { status: 403 });
  }
  try {
    const result = await clearBotSession();
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Gagal menghapus sesi WhatsApp." },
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
    const result = await clearBotSession();
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Gagal menghapus sesi WhatsApp." },
      { status: 500 }
    );
  }
}
