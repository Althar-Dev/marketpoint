/**
 * WhatsApp Bot Socket Client Singleton using eltherpro
 * Responsible strictly for connection lifecycle, pairing code, session management, and status.
 */

import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from "eltherpro";
import pino from "pino";
import fs from "fs";
import path from "path";
import { WA_CONFIG } from "./config";
import { appendBotLog } from "./logger";
import { formatPhoneNumber } from "./utils";
import { handleIncomingMessages } from "./commands";

export type BotStatus = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "PAIRING_CODE";

export interface BotState {
  status: BotStatus;
  pairingCode?: string;
  phone?: string;
  userJid?: string;
  error?: string;
  hasSession?: boolean;
}

declare global {
  var waSocketInstance: any;
  var waCurrentState: BotState | undefined;
  var waIsExplicitDisconnect: boolean | undefined;
  var waPairingReady: boolean | undefined;
}

let socketInstance: any = globalThis.waSocketInstance || null;
let currentState: BotState = globalThis.waCurrentState || {
  status: "DISCONNECTED",
};
let isExplicitDisconnect: boolean = globalThis.waIsExplicitDisconnect || false;
let isPairingReady: boolean = globalThis.waPairingReady || false;

const logger = pino({ level: "silent" });

const updateState = (newState: Partial<BotState>) => {
  currentState = { ...(globalThis.waCurrentState || currentState), ...newState };
  globalThis.waCurrentState = currentState;
};

const setSocketInstance = (inst: any) => {
  socketInstance = inst;
  globalThis.waSocketInstance = inst;
};

const setIsExplicitDisconnect = (val: boolean) => {
  isExplicitDisconnect = val;
  globalThis.waIsExplicitDisconnect = val;
};

const setPairingReady = (val: boolean) => {
  isPairingReady = val;
  globalThis.waPairingReady = val;
};

export function getActiveSocket(): any {
  return globalThis.waSocketInstance || socketInstance;
}

export function getBotStatus(): BotState {
  const credsExist =
    fs.existsSync(WA_CONFIG.SESSION_DIR) &&
    fs.existsSync(path.join(WA_CONFIG.SESSION_DIR, "creds.json"));
  const state = globalThis.waCurrentState || currentState;
  return {
    ...state,
    hasSession: credsExist,
  };
}

/**
 * Initialize / Connect WhatsApp Socket Bot
 */
export async function initWASocket(): Promise<any> {
  if (globalThis.waIsExplicitDisconnect || isExplicitDisconnect) {
    return null;
  }

  const active = getActiveSocket();
  const stateNow = globalThis.waCurrentState || currentState;
  if (active && stateNow.status === "CONNECTED") {
    return active;
  }

  if (!active) {
    setPairingReady(false);
    updateState({ status: "CONNECTING" });
    appendBotLog("Memulai koneksi ke server WhatsApp Socket...", "info");

    try {
      const { state, saveCreds } = await useMultiFileAuthState(WA_CONFIG.SESSION_DIR);
      let version: [number, number, number] = [2, 3000, 1060042243];
      try {
        const latest = await fetchLatestBaileysVersion();
        if (latest?.version) version = latest.version;
      } catch (vErr: any) {
        appendBotLog(`Gagal fetch versi WA terbaru, memakai fallback: ${vErr?.message || "unknown"}`, "warn");
      }

      const sock = makeWASocket({
        version,
        auth: state,
        logger,
        printQRInTerminal: false,
        browser: ["Ubuntu", "Chrome", "20.0.04"],
        connectTimeoutMs: 25000,
        defaultQueryTimeoutMs: 25000,
        keepAliveIntervalMs: 25000,
      });

      setSocketInstance(sock);

      sock.ev.on("creds.update", saveCreds);

      sock.ev.on("connection.update", (update: any) => {
        if (globalThis.waIsExplicitDisconnect || isExplicitDisconnect) return;

        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          setPairingReady(true);
        }

        if (connection === "connecting") {
          appendBotLog("Menghubungkan ke WhatsApp Web Socket...", "info");
        } else if (connection === "close") {
          setPairingReady(false);
          const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
          const shouldReconnect =
            !isExplicitDisconnect &&
            statusCode !== DisconnectReason.loggedOut &&
            statusCode !== 401 &&
            statusCode !== 403;

          updateState({
            status: "DISCONNECTED",
            error: lastDisconnect?.error?.message || `Koneksi terputus (Status: ${statusCode})`,
          });

          appendBotLog(`Koneksi terputus. Status Code: ${statusCode}. Reconnect: ${shouldReconnect}`, "warn");

          if (getActiveSocket() === sock) {
            setSocketInstance(null);
          }

          if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
            if (fs.existsSync(WA_CONFIG.SESSION_DIR)) {
              try {
                fs.rmSync(WA_CONFIG.SESSION_DIR, { recursive: true, force: true });
                appendBotLog("Sesi terdeteksi telah logged out, berkas sesi dibersihkan otomatis.", "warn");
              } catch (_) {}
            }
          }

          if (shouldReconnect) {
            setTimeout(() => initWASocket(), 5000);
          }
        } else if (connection === "open") {
          setPairingReady(true);
          const userJid = sock.user?.id || "";
          updateState({
            status: "CONNECTED",
            userJid,
            pairingCode: undefined,
            error: undefined,
          });
          appendBotLog(`Status: Terhubung sebagai ${userJid}`, "success");
        }
      });

      // Dispatch incoming messages to modular command handlers
      sock.ev.on("messages.upsert", async (payload: any) => {
        await handleIncomingMessages(sock, payload);
      });

      // Log server ACK errors (e.g. 463, 479, rejected interactive/stanza)
      sock.ev.on("messages.update", (updates: any[]) => {
        if (!Array.isArray(updates)) return;
        for (const item of updates) {
          if (item?.update?.status === 0) {
            const errCode = item?.update?.messageStubParameters?.join(", ") || "unknown";
            const remoteJid = item?.key?.remoteJid || "unknown";
            const msgId = item?.key?.id || "unknown";
            appendBotLog(
              `Server WhatsApp menolak pesan (${msgId}) ke ${remoteJid} — Error ACK: ${errCode}`,
              "error"
            );
          }
        }
      });
    } catch (err: any) {
      appendBotLog(`Gagal inisialisasi socket: ${err.message}`, "error");
      updateState({
        status: "DISCONNECTED",
        error: err.message,
      });
      setSocketInstance(null);
      throw err;
    }
  }

  return getActiveSocket();
}

/**
 * Ensure WhatsApp Socket is initialized and fully in CONNECTED state
 */
export async function ensureConnectedSocket(maxWaitMs = 10000): Promise<any> {
  if (globalThis.waIsExplicitDisconnect || isExplicitDisconnect) return null;

  let sock = await initWASocket();
  if (!sock) return null;

  const checkConnected = () => {
    const st = globalThis.waCurrentState || currentState;
    const active = getActiveSocket();
    return st.status === "CONNECTED" && active ? active : null;
  };

  const readyNow = checkConnected();
  if (readyNow) return readyNow;

  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const ready = checkConnected();
    if (ready) return ready;
    if (globalThis.waIsExplicitDisconnect || isExplicitDisconnect) return null;
    const st = globalThis.waCurrentState || currentState;
    if (st.status === "DISCONNECTED") {
      sock = await initWASocket();
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  return checkConnected();
}

/**
 * Wait until an unregistered socket has completed Noise handshake & is ready to request pairing code
 */
async function waitUntilPairingReady(sock: any, timeoutMs = 15000): Promise<void> {
  if (globalThis.waPairingReady || isPairingReady) return;

  return new Promise<void>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      if (sock?.ev) {
        sock.ev.off("connection.update", onUpdate);
      }
    };

    const onUpdate = (update: any) => {
      if (settled) return;
      if (update.qr || update.connection === "open") {
        settled = true;
        cleanup();
        setTimeout(resolve, 250);
      } else if (update.connection === "close") {
        settled = true;
        cleanup();
        reject(update.lastDisconnect?.error || new Error("Koneksi WhatsApp tertutup sebelum siap pairing."));
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Timeout menunggu koneksi WhatsApp Web Socket siap untuk pairing."));
    }, timeoutMs);

    sock.ev.on("connection.update", onUpdate);
  });
}

/**
 * Tear down an unregistered/stale socket & clean partial creds so a fresh pairing attempt succeeds
 */
async function cleanupUnregisteredSession() {
  setIsExplicitDisconnect(true);
  setPairingReady(false);

  const active = getActiveSocket();
  if (active) {
    try {
      if (active.ev) {
        active.ev.removeAllListeners("creds.update");
        active.ev.removeAllListeners("connection.update");
        active.ev.removeAllListeners("messages.upsert");
      }
      active.end(undefined);
    } catch (_) {}
    setSocketInstance(null);
  }

  await new Promise((resolve) => setTimeout(resolve, 300));

  if (fs.existsSync(WA_CONFIG.SESSION_DIR)) {
    try {
      const credsPath = path.join(WA_CONFIG.SESSION_DIR, "creds.json");
      let isRegistered = false;
      if (fs.existsSync(credsPath)) {
        const raw = JSON.parse(fs.readFileSync(credsPath, "utf-8"));
        isRegistered = Boolean(raw?.registered);
      }
      if (!isRegistered) {
        fs.rmSync(WA_CONFIG.SESSION_DIR, { recursive: true, force: true });
      }
    } catch (_) {
      try {
        fs.rmSync(WA_CONFIG.SESSION_DIR, { recursive: true, force: true });
      } catch (__) {}
    }
  }

  setIsExplicitDisconnect(false);
}

/**
 * Request Pairing Code for target WhatsApp phone number
 */
export async function requestBotPairingCode(
  phone: string
): Promise<{ success: boolean; pairingCode?: string; message: string }> {
  try {
    const formattedPhone = formatPhoneNumber(phone);
    if (!formattedPhone || formattedPhone.length < 10) {
      return { success: false, message: "Nomor WhatsApp tidak valid." };
    }

    const activeNow = getActiveSocket();
    const stateNow = globalThis.waCurrentState || currentState;
    if (stateNow.status === "CONNECTED" && activeNow?.authState?.creds?.registered) {
      appendBotLog("Bot WhatsApp sudah terdaftar & terhubung.", "warn");
      return { success: false, message: "Bot WhatsApp sudah terdaftar & terhubung." };
    }

    appendBotLog(`Meminta kode pairing untuk nomor ${formattedPhone}...`, "info");

    let lastErr: any = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await cleanupUnregisteredSession();

        const sock = await initWASocket();
        if (!sock) {
          throw new Error("Gagal membuat koneksi socket WhatsApp.");
        }

        if (sock.authState?.creds?.registered) {
          appendBotLog("Bot WhatsApp sudah terdaftar & terhubung.", "warn");
          return { success: false, message: "Bot WhatsApp sudah terdaftar & terhubung." };
        }

        await waitUntilPairingReady(sock, 15000);

        const pairingCode = await sock.requestPairingCode(formattedPhone, "STARVALE");

        updateState({
          status: "PAIRING_CODE",
          pairingCode,
          phone: formattedPhone,
          error: undefined,
        });

        appendBotLog(`Kode Pairing Diterima: ${pairingCode} (${formattedPhone})`, "success");

        return {
          success: true,
          pairingCode,
          message: `Kode pairing berhasil didapatkan: ${pairingCode}`,
        };
      } catch (attemptErr: any) {
        lastErr = attemptErr;
        appendBotLog(`Percobaan pairing #${attempt} gagal: ${attemptErr?.message || "Connection Closed"}`, "warn");
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 800));
        }
      }
    }

    throw lastErr || new Error("Gagal meminta kode pairing WhatsApp.");
  } catch (error: any) {
    console.error("[WA PAIRING CODE ERROR]", error);
    appendBotLog(`Gagal meminta kode pairing: ${error.message}`, "error");
    return {
      success: false,
      message: error.message || "Gagal meminta kode pairing WhatsApp.",
    };
  }
}

async function teardownAndDeleteSession(logoutFirst: boolean) {
  setIsExplicitDisconnect(true);
  setPairingReady(false);

  const active = getActiveSocket();
  if (active) {
    try {
      if (active.ev) {
        active.ev.removeAllListeners("creds.update");
        active.ev.removeAllListeners("connection.update");
        active.ev.removeAllListeners("messages.upsert");
      }
      if (logoutFirst) {
        try {
          await active.logout();
        } catch (_) {}
      }
      active.end(undefined);
    } catch (_) {}
    setSocketInstance(null);
  }

  updateState({
    status: "DISCONNECTED",
    userJid: undefined,
    phone: undefined,
    pairingCode: undefined,
    error: undefined,
  });

  await new Promise((resolve) => setTimeout(resolve, 500));

  let deleted = false;
  if (fs.existsSync(WA_CONFIG.SESSION_DIR)) {
    fs.rmSync(WA_CONFIG.SESSION_DIR, { recursive: true, force: true });
    deleted = true;
  }

  setIsExplicitDisconnect(false);
  return deleted;
}

export async function resetBotPairingState(): Promise<{ success: boolean; message: string }> {
  await teardownAndDeleteSession(true);
  appendBotLog("Permintaan kode pairing dibatalkan dan berkas sesi dihapus.", "warn");
  return { success: true, message: "Kode pairing berhasil dibatalkan dan sesi dihapus." };
}

export async function disconnectBotSession(): Promise<{ success: boolean; message: string }> {
  try {
    await teardownAndDeleteSession(true);
    appendBotLog("WhatsApp Bot Service diputuskan dan berkas sesi dihapus.", "warn");
    return {
      success: true,
      message: "Sesi Bot WhatsApp berhasil diputuskan dan dihapus.",
    };
  } catch (error: any) {
    setIsExplicitDisconnect(false);
    console.error("[WA DISCONNECT ERROR]", error);
    appendBotLog(`Gagal disconnect sesi: ${error.message}`, "error");
    return {
      success: false,
      message: error.message || "Gagal memutuskan sesi WhatsApp.",
    };
  }
}

export async function clearBotSession(): Promise<{ success: boolean; message: string }> {
  try {
    const deleted = await teardownAndDeleteSession(true);
    if (deleted) {
      appendBotLog("Berkas sesi WhatsApp bot telah berhasil dihapus secara permanen.", "warn");
      return { success: true, message: "Berkas sesi WhatsApp berhasil dihapus dari server." };
    }
    appendBotLog("Tidak ada berkas sesi WhatsApp tersisa yang perlu dihapus.", "info");
    return { success: true, message: "Tidak ada berkas sesi tersimpan yang perlu dihapus." };
  } catch (error: any) {
    setIsExplicitDisconnect(false);
    console.error("[WA CLEAR SESSION ERROR]", error);
    appendBotLog(`Gagal menghapus berkas sesi: ${error.message}`, "error");
    return {
      success: false,
      message: error.message || "Gagal menghapus berkas sesi WhatsApp.",
    };
  }
}
