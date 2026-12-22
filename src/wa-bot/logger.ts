/**
 * Shared in-memory logger for WhatsApp Bot Service & Commands
 */

export interface BotLogEntry {
  id: string;
  time: string;
  timestamp: number;
  text: string;
  type: "info" | "success" | "warn" | "error";
}

declare global {
  var waBotLogs: BotLogEntry[] | undefined;
}

let botLogs: BotLogEntry[] = globalThis.waBotLogs || [];

export function appendBotLog(
  text: string,
  type: "info" | "success" | "warn" | "error" = "info"
): BotLogEntry {
  const now = new Date();
  const time = now.toLocaleTimeString("id-ID", { hour12: false });
  const entry: BotLogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    time,
    timestamp: Date.now(),
    text,
    type,
  };
  const currentLogs = [...(globalThis.waBotLogs || botLogs || [])].sort(
    (a, b) => a.timestamp - b.timestamp
  );
  botLogs = [...currentLogs.slice(-99), entry];
  globalThis.waBotLogs = botLogs;
  return entry;
}

export function getBotLogs(): BotLogEntry[] {
  const current = globalThis.waBotLogs || botLogs;
  if (!current || current.length === 0) {
    appendBotLog("WhatsApp Bot Service initialized", "info");
  }
  return [...(globalThis.waBotLogs || botLogs)].sort((a, b) => a.timestamp - b.timestamp);
}

export function clearBotLogs() {
  botLogs = [];
  globalThis.waBotLogs = botLogs;
}
