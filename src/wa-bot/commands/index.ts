import { appendBotLog } from "../logger";
import { pingCommand } from "./ping";
import { helpCommand } from "./help";
import { infoCommand } from "./info";
import type { BotCommand } from "./types";

const COMMANDS: BotCommand[] = [pingCommand, helpCommand, infoCommand];

function extractMessageText(msg: any): string {
  return (
    msg?.message?.conversation ||
    msg?.message?.extendedTextMessage?.text ||
    msg?.message?.imageMessage?.caption ||
    msg?.message?.videoMessage?.caption ||
    ""
  );
}

/**
 * Dispatch incoming WhatsApp messages to matching command handlers
 */
export async function handleIncomingMessages(sock: any, payload: { messages: any[]; type: string }) {
  const { messages, type } = payload;
  if (type !== "notify" || !Array.isArray(messages)) return;

  for (const msg of messages) {
    if (!msg?.message || msg.key?.fromMe) continue;

    const from = msg.key?.remoteJid;
    if (!from) continue;

    const text = extractMessageText(msg);
    if (!text) continue;

    const trimmed = text.trim();
    if (!trimmed.startsWith("!")) continue;

    const parts = trimmed.split(/\s+/);
    const command = parts[0].toLowerCase();
    const args = parts.slice(1);
    const senderNum = from.split("@")[0] || "Unknown";

    const handler = COMMANDS.find(
      (cmd) => cmd.name === command || (cmd.aliases && cmd.aliases.includes(command))
    );

    if (!handler) continue;

    appendBotLog(`Command ${command} dari ${senderNum}: "${trimmed}"`, "info");

    try {
      await handler.execute({
        sock,
        msg,
        from,
        senderNum,
        text: trimmed,
        command,
        args,
      });
    } catch (err: any) {
      appendBotLog(`Error menjalankan command ${command}: ${err?.message || err}`, "error");
    }
  }
}

export { COMMANDS };
export type { BotCommand, CommandContext } from "./types";
