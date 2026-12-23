import { NextResponse } from "next/server";
import crypto from "crypto";
import { sendOutgoingEmail } from "@/lib/mailer";
import { renderVerificationCodeEmailHtml } from "@/lib/auth-mailer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const AUTH_SECRET = process.env.NEXTAUTH_SECRET || "marketpoint_auth_secret_key_2026_salt";

export async function POST(req: Request) {
  try {
    const clientIp = getClientIp(req);
    const body = await req.json();
    const rawEmail = body?.email;

    if (!rawEmail || typeof rawEmail !== "string") {
      return NextResponse.json(
        { success: false, error: "Alamat email wajib diisi." },
        { status: 400 }
      );
    }

    const email = rawEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { success: false, error: "Format alamat email tidak valid." },
        { status: 400 }
      );
    }

    // Rate Limiting: Max 3 sends per 5 minutes to prevent email spam / abuse
    const rl = checkRateLimit(`send-code:${email}:${clientIp}`, {
      intervalMs: 5 * 60 * 1000,
      maxRequests: 3,
    });

    if (!rl.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan kode ke email ini. Silakan tunggu 5 menit sebelum meminta kode baru." },
        { status: 429 }
      );
    }

    const type = body?.type === "add_email" ? "add_email" : "change_password";

    // Generate 6-digit verification code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    // Generate cryptographic verification token
    const token = crypto
      .createHmac("sha256", AUTH_SECRET)
      .update(`${email}:${code}:${expiresAt}`)
      .digest("hex");

    // Render HTML Email
    const html = renderVerificationCodeEmailHtml({
      code,
      email,
      type,
      expiresMinutes: 10,
    });

    const isAddEmail = type === "add_email";
    const actionLabel = isAddEmail ? "menambahkan alamat email" : "mengubah kata sandi";
    // Format subjek dengan kode 6 digit di akhir agar Gmail otomatis memunculkan kartu "Code Requested / Copy code"
    const subject = `Kode keamanan MarketPointID Anda: ${code}`;

    // Send email using MarketPoint's mailer
    const sendResult = await sendOutgoingEmail({
      from: `"MarketPointID" <no-reply@marketpoint.id>`,
      to: email,
      subject,
      text: `Kami menerima permintaan pada akun MarketPointID Anda (${email}) untuk ${actionLabel}. Gunakan kode verifikasi ini:\n\n${code}\n\nKode ini berlaku selama 10 menit. Jika Anda tidak merasa melakukan permintaan ini, abaikan email ini.`,
      html,
    });

    if (!sendResult.success && sendResult.error) {
      console.warn("[SEND VERIFICATION CODE WARN] Direct send issue:", sendResult.error);
    }

    return NextResponse.json({
      success: true,
      message: `Kode verifikasi telah dikirimkan ke ${email}`,
      token,
      expiresAt,
    });
  } catch (error: any) {
    console.error("[API SEND VERIFICATION CODE ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengirimkan kode verifikasi. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
