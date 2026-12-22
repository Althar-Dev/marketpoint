import { appendBotLog } from "../logger";
import type { BotCommand } from "./types";

export const helpCommand: BotCommand = {
  name: "!help",
  aliases: ["!menu"],
  description: "Menampilkan daftar perintah bot",
  async execute({ sock, from, senderNum }) {
    const menuText =
      `🤖 *MARKETPOINTID BOT HELP*\n\n` +
      `• *!ping* - Cek status keaktifan bot\n` +
      `• *!info* - Informasi layanan MarketPointID\n` +
      `• *!otp* - Bantuan verifikasi akun WhatsApp\n\n` +
      `Untuk verifikasi nomor telepon, silakan masukkan nomor Anda di halaman website MarketPointID.`;

    await sock.sendMessage(from, { text: menuText });
    appendBotLog(`Auto-reply !help terkirim ke ${senderNum}`, "success");
  },
};
