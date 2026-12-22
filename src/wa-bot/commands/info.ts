import { appendBotLog } from "../logger";
import type { BotCommand } from "./types";

export const infoCommand: BotCommand = {
  name: "!info",
  aliases: ["!otp"],
  description: "Informasi layanan verifikasi OTP & notifikasi MarketPointID",
  async execute({ sock, from, senderNum, command }) {
    await sock.sendMessage(from, {
      text: `ℹ️ Bot WhatsApp ini digunakan untuk mengirimkan kode verifikasi OTP dan notifikasi transaksi MarketPointID secara otomatis.`,
    });
    appendBotLog(`Auto-reply ${command} terkirim ke ${senderNum}`, "success");
  },
};
