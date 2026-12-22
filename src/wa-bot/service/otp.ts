import { WA_CONFIG } from "../config";
import { ensureConnectedSocket, getBotStatus } from "../client";
import { appendBotLog } from "../logger";
import { formatPhoneNumber } from "../utils";
import { resolveTargetJid, sendInteractiveNativeFlow } from "./messaging";

export { formatPhoneNumber };

interface OTPData {
  code: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

declare global {
  var waOtpStore: Map<string, OTPData> | undefined;
}

// In-memory store for active OTPs (Key: formatted phone number, persisted on globalThis)
const otpStore: Map<string, OTPData> = globalThis.waOtpStore || new Map<string, OTPData>();
globalThis.waOtpStore = otpStore;

/**
 * Generate a 6-digit OTP for the given phone number
 */
export function generateOTP(phone: string): {
  success: boolean;
  code?: string;
  message?: string;
  cooldownMs?: number;
} {
  const formattedPhone = formatPhoneNumber(phone);
  const now = Date.now();
  const existing = otpStore.get(formattedPhone);

  if (existing) {
    const elapsedSinceLastSent = now - existing.lastSentAt;
    if (elapsedSinceLastSent < WA_CONFIG.OTP_COOLDOWN_MS) {
      const remainingCooldown = Math.ceil(
        (WA_CONFIG.OTP_COOLDOWN_MS - elapsedSinceLastSent) / 1000
      );
      return {
        success: false,
        message: `Harap tunggu ${remainingCooldown} detik sebelum meminta OTP baru.`,
        cooldownMs: WA_CONFIG.OTP_COOLDOWN_MS - elapsedSinceLastSent,
      };
    }
  }

  const code = Math.floor(100000 + Math.random() * 900000).toString();

  otpStore.set(formattedPhone, {
    code,
    expiresAt: now + WA_CONFIG.OTP_EXPIRY_MS,
    lastSentAt: now,
    attempts: 0,
  });

  return { success: true, code };
}

/**
 * Verify input OTP code for given phone number
 */
export function verifyOTP(phone: string, inputCode: string): { success: boolean; message: string } {
  const formattedPhone = formatPhoneNumber(phone);
  const now = Date.now();
  const record = otpStore.get(formattedPhone);

  if (!record) {
    return { success: false, message: "Kode OTP tidak ditemukan. Silakan minta kode baru." };
  }

  if (now > record.expiresAt) {
    otpStore.delete(formattedPhone);
    return { success: false, message: "Kode OTP telah kadaluwarsa (lebih dari 5 menit)." };
  }

  if (record.attempts >= 5) {
    otpStore.delete(formattedPhone);
    return { success: false, message: "Terlalu banyak percobaan salah. Silakan minta kode OTP baru." };
  }

  if (record.code !== inputCode.trim()) {
    record.attempts += 1;
    return { success: false, message: "Kode OTP yang Anda masukkan salah." };
  }

  otpStore.delete(formattedPhone);
  return { success: true, message: "Verifikasi nomor WhatsApp berhasil!" };
}

/**
 * Send OTP Verification Message to target WhatsApp number.
 * Uses reliable standard text delivery by default (native cta_copy optional via WA_CONFIG.USE_NATIVE_BUTTONS).
 */
export async function sendOTPMessage(
  phone: string,
  otpCode: string
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const formattedPhone = formatPhoneNumber(phone);
    appendBotLog(`Mengirim OTP ke ${formattedPhone}...`, "info");

    const sock = await ensureConnectedSocket();
    const botStatus = getBotStatus();
    if (!sock || botStatus.status !== "CONNECTED") {
      return { success: false, error: "Bot WhatsApp belum terhubung." };
    }

    const targetJid = await resolveTargetJid(sock, formattedPhone);

    const messageText =
      `🔒 *Kode Verifikasi ${WA_CONFIG.BOT_NAME}*\n\n` +
      `Kode OTP Anda adalah:\n\n` +
      `\`\`\`${otpCode}\`\`\`\n\n` +
      `Kode ini berlaku selama *${Math.round(WA_CONFIG.OTP_EXPIRY_MS / 60000)} menit*. Jangan bagikan kode ini kepada siapa pun demi keamanan akun Anda.\n\n` +
      `© ${WA_CONFIG.BOT_NAME} Official`;

    if (WA_CONFIG.USE_NATIVE_BUTTONS) {
      try {
        const msgId = await sendInteractiveNativeFlow(sock, targetJid, {
          bodyText: messageText,
          footerText: `© ${WA_CONFIG.BOT_NAME} Official`,
          buttonName: "cta_copy",
          buttonParams: {
            display_text: "Salin Kode",
            id: "copy_code",
            copy_code: otpCode,
          },
        });
        appendBotLog(`OTP (Tombol Salin Kode) dikirim ke ${formattedPhone}`, "success");
        return { success: true, messageId: msgId };
      } catch (ctaErr: any) {
        console.warn("[WA BOT] Native cta_copy fallback to text:", ctaErr);
      }
    }

    const result = await sock.sendMessage(targetJid, { text: messageText });
    appendBotLog(`OTP berhasil dikirim ke ${formattedPhone} (${targetJid})`, "success");
    return {
      success: true,
      messageId: result?.key?.id,
    };
  } catch (error: any) {
    console.error("[WA SEND OTP ERROR]", error);
    const formattedPhone = formatPhoneNumber(phone);
    appendBotLog(`Gagal kirim OTP ke ${formattedPhone}: ${error.message}`, "error");
    return {
      success: false,
      error: error.message || "Gagal mengirim pesan OTP WhatsApp",
    };
  }
}

/**
 * Send a test OTP message (used by admin test tool)
 */
export async function sendTestOTPMessage(phone: string) {
  const otpResult = generateOTP(phone);
  if (!otpResult.success || !otpResult.code) {
    return { success: false, error: otpResult.message };
  }
  return sendOTPMessage(phone, otpResult.code);
}
