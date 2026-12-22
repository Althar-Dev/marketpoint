import { appendBotLog } from "../logger";
import type { BotCommand } from "./types";

export const pingCommand: BotCommand = {
  name: "!ping",
  description: "Cek status keaktifan bot",
  async execute({ sock, from, senderNum }) {
    await sock.sendMessage(from, {
      text: "Pong! 🚀 Bot WhatsApp MarketPointID aktif & terhubung.",
    });
    appendBotLog(`Auto-reply !ping terkirim ke ${senderNum}`, "success");
  },
};
