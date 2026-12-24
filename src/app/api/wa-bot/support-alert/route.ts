import { NextResponse } from "next/server";
import { sendWAMessage, formatPhoneNumber } from "@/wa-bot";
import { SITE_URL } from "@/lib/seo";

const ADMIN_SUPPORT_WA_NUMBER = "085658286012";

// Prevent accidental duplicate alerts for the same chat within 60 seconds
const recentAlertMap = new Map<string, number>();
const ALERT_COOLDOWN_MS = 60 * 1000;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      buyerName,
      buyerEmail,
      buyerId,
      message,
      chatId,
    }: {
      buyerName?: string;
      buyerEmail?: string;
      buyerId?: string;
      message?: string;
      chatId?: string;
    } = body || {};

    const cleanMessage = String(message || "").trim();
    if (!cleanMessage || !buyerId) {
      return NextResponse.json(
        { success: false, error: "Parameter buyerId dan message wajib diisi." },
        { status: 400 }
      );
    }

    const dedupeKey = String(chatId || buyerId);
    const lastSent = recentAlertMap.get(dedupeKey) || 0;
    if (Date.now() - lastSent < ALERT_COOLDOWN_MS) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: "cooldown",
      });
    }
    recentAlertMap.set(dedupeKey, Date.now());

    const formattedPhone = formatPhoneNumber(ADMIN_SUPPORT_WA_NUMBER);
    const now = new Date();
    const formattedDate = now.toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const displayName = String(buyerName || "Pengguna MarketPointID").trim();
    const displayEmail = String(buyerEmail || "-").trim();
    const previewMsg =
      cleanMessage.length > 500 ? `${cleanMessage.slice(0, 497)}...` : cleanMessage;
    const adminUrl = `${SITE_URL}/admin/support`;

    const waText =
      `📩 *Live Chat Support Baru — MarketPointID*\n\n` +
      `Pengguna baru memulai sesi Live Chat Bantuan:\n` +
      `• *Nama:* ${displayName}\n` +
      `• *Email:* ${displayEmail}\n` +
      `• *UID:* \`${buyerId}\`\n` +
      `• *Waktu:* ${formattedDate} WIB\n\n` +
      `💬 *Pesan Pertama:*\n` +
      `${previewMsg}\n\n` +
      `🔗 *Balas sekarang:*\n` +
      `${adminUrl}`;

    const result = await sendWAMessage(formattedPhone, waText);

    if (!result.success) {
      // Allow retry if WA failed to send
      recentAlertMap.delete(dedupeKey);
      return NextResponse.json(
        { success: false, error: result.error || "Gagal mengirim WA ke admin." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      messageId: result.messageId,
    });
  } catch (error: any) {
    console.error("[WA BOT SUPPORT ALERT ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Gagal mengirim notifikasi WA support." },
      { status: 500 }
    );
  }
}
