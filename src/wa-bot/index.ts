/**
 * MarketPointID WhatsApp Bot Entry Point
 * Folder: src/wa-bot
 *
 * Structure:
 * - client.ts              -> Socket connection, pairing code, session & status
 * - config.ts              -> Configuration backed by database/config.json
 * - logger.ts              -> In-memory activity logs
 * - utils.ts               -> Phone & JID formatting helpers
 * - commands/              -> Auto-reply & bot command handlers (!ping, !help, !info, !otp)
 * - service/messaging.ts   -> Core WhatsApp text & interactive message senders
 * - service/otp.ts         -> OTP generation, verification, test OTP, & OTP delivery
 * - service/community.ts   -> Community membership verification & invite sender
 * - service/announcement.ts-> New shop community announcement broadcaster
 */

export { WA_CONFIG, getBotConfig, saveBotConfig } from "./config";
export type { WABotConfigJSON } from "./config";

export { appendBotLog, getBotLogs, clearBotLogs } from "./logger";
export type { BotLogEntry } from "./logger";

export { formatPhoneNumber, normalizeJidOrPhone } from "./utils";

export {
  initWASocket,
  ensureConnectedSocket,
  requestBotPairingCode,
  resetBotPairingState,
  getBotStatus,
  disconnectBotSession,
  clearBotSession,
} from "./client";
export type { BotStatus, BotState } from "./client";

export { handleIncomingMessages, COMMANDS } from "./commands";
export type { BotCommand, CommandContext } from "./commands";

export {
  resolveTargetJid,
  sendWAMessage,
  sendInteractiveNativeFlow,
} from "./service/messaging";

export {
  generateOTP,
  verifyOTP,
  sendOTPMessage,
  sendTestOTPMessage,
} from "./service/otp";

export {
  checkIsCommunityMember,
  sendCommunityInviteMessage,
} from "./service/community";

export { sendShopAnnouncementMessage } from "./service/announcement";
