import { NextResponse } from "next/server";
import { verifyOTP, formatPhoneNumber, sendWAMessage } from "@/wa-bot";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { extractBearerToken, verifyFirebaseIdToken } from "@/lib/server-auth";
import { createUserNotification } from "@/lib/database/notification-db";
import { sendOutgoingEmail } from "@/lib/mailer";
import { renderSecurityAlertEmailHtml } from "@/lib/auth-mailer";

export async function POST(req: Request) {
  try {
    const clientIp = getClientIp(req);
    const body = await req.json();
    const { phone, code, purpose, displayName, email, isChange, oldPhone } = body;

    if (!phone || !code) {
      return NextResponse.json(
        { success: false, error: "Nomor WhatsApp dan kode OTP wajib diisi." },
        { status: 400 }
      );
    }

    const formattedPhone = formatPhoneNumber(phone);

    // Rate Limiting: Max 5 attempts per 5 minutes per phone & IP
    const rl = checkRateLimit(`wa-otp-verify:${formattedPhone}:${clientIp}`, {
      intervalMs: 5 * 60 * 1000,
      maxRequests: 5,
    });

    if (!rl.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak percobaan kode OTP WhatsApp yang salah. Silakan tunggu 5 menit." },
        { status: 429 }
      );
    }

    const result = verifyOTP(formattedPhone, code);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.message },
        { status: 400 }
      );
    }

    // Dispatch Bell (In-App), WhatsApp, and Email notifications when verifying/changing profile phone
    if (purpose === "profile_phone") {
      const userDisplayName = String(displayName || "Pengguna").trim();
      const actionLabel = isChange ? "diubah" : "ditambahkan";
      const notifTitle = isChange
        ? "Nomor WhatsApp Berhasil Diubah"
        : "Nomor WhatsApp Berhasil Ditambahkan";
      const notifMessage = `Nomor WhatsApp akun Anda berhasil ${actionLabel} dan diverifikasi ke +${formattedPhone}.`;

      // 1. In-App Bell Notification (PostgreSQL)
      const token = extractBearerToken(req);
      if (token) {
        const auth = await verifyFirebaseIdToken(token).catch(() => ({ valid: false, uid: undefined }));
        if (auth.valid && auth.uid) {
          await createUserNotification({
            userId: auth.uid,
            category: "UPDATE",
            type: "SECURITY",
            title: notifTitle,
            message: notifMessage,
            href: "/settings/security",
          }).catch((e) => console.warn("[PHONE VERIFY BELL NOTIF WARN]", e));
        }
      }

      // 2. WhatsApp Confirmation Message to new number (and alert to old number if changed)
      const nowStr = new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }).format(new Date()) + " WIB";

      const waConfirmMsg =
        `✅ *${notifTitle} — MarketPointID*\n\n` +
        `Halo *${userDisplayName}*,\n` +
        `Nomor WhatsApp *+${formattedPhone}* telah berhasil ${actionLabel} dan terverifikasi pada akun MarketPointID Anda.\n\n` +
        `• Waktu: ${nowStr}\n\n` +
        `Jika Anda tidak merasa melakukan perubahan ini, segera amankan akun Anda di:\nhttps://marketpoint.id/settings/security`;

      sendWAMessage(formattedPhone, waConfirmMsg).catch((e) =>
        console.warn("[PHONE VERIFY WA CONFIRM WARN]", e)
      );

      if (isChange && oldPhone) {
        const formattedOld = formatPhoneNumber(String(oldPhone));
        if (formattedOld && formattedOld !== formattedPhone && formattedOld.length >= 10) {
          const waOldAlertMsg =
            `⚠️ *Peringatan Keamanan — MarketPointID*\n\n` +
            `Halo *${userDisplayName}*,\n` +
            `Nomor WhatsApp akun MarketPointID Anda baru saja diubah dari +${formattedOld} ke +${formattedPhone} pada ${nowStr}.\n\n` +
            `Jika ini BUKAN Anda, segera amankan akun Anda di:\nhttps://marketpoint.id/settings/security`;
          sendWAMessage(formattedOld, waOldAlertMsg).catch((e) =>
            console.warn("[PHONE VERIFY WA OLD ALERT WARN]", e)
          );
        }
      }

      // 3. Email Security Notification
      const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
      if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        const subject = isChange
          ? "Nomor Handphone Akun MarketPointID Anda Berhasil Diubah"
          : "Nomor Handphone Akun MarketPointID Anda Berhasil Ditambahkan";
        const html = renderSecurityAlertEmailHtml({
          email: cleanEmail,
          displayName: userDisplayName,
          eventType: "phone_changed",
          newValue: `+${formattedPhone}`,
        });
        const text = `Halo ${userDisplayName},\n\n${notifMessage}\nWaktu: ${nowStr}\n\nJika ini BUKAN Anda, segera amankan akun Anda di https://marketpoint.id/settings/security\n\nSalam,\nTim MarketPointID`;

        sendOutgoingEmail({
          from: `"MarketPointID" <no-reply@marketpoint.id>`,
          to: cleanEmail,
          subject,
          text,
          html,
        }).catch((e) => console.warn("[PHONE VERIFY EMAIL WARN]", e));
      }
    }

    return NextResponse.json({
      success: true,
      message: "Verifikasi nomor WhatsApp berhasil!",
      phone: formattedPhone,
    });
  } catch (error: any) {
    console.error("[API OTP VERIFY ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Terjadi kesalahan internal server." },
      { status: 500 }
    );
  }
}
