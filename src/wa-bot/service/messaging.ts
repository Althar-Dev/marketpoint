import crypto from "crypto";
import { generateWAMessageFromContent, proto } from "eltherpro";
import { ensureConnectedSocket, getBotStatus } from "../client";
import { appendBotLog } from "../logger";
import { formatPhoneNumber } from "../utils";

/**
 * Resolve verified WhatsApp JID via onWhatsApp with fallback to standard PN JID
 */
export async function resolveTargetJid(sock: any, formattedPhone: string): Promise<string> {
  const defaultJid = `${formattedPhone}@s.whatsapp.net`;
  try {
    const results = await sock.onWhatsApp(formattedPhone);
    const match = Array.isArray(results) ? results.find((r: any) => r?.exists) : null;
    if (match?.jid) {
      return match.jid;
    }
    if (Array.isArray(results) && results.length > 0 && results[0]?.exists === false) {
      throw new Error(`Nomor +${formattedPhone} tidak terdaftar di WhatsApp.`);
    }
  } catch (err: any) {
    if (err?.message?.includes("tidak terdaftar di WhatsApp")) {
      throw err;
    }
  }
  return defaultJid;
}

/**
 * Send standard reliable WhatsApp text message to target phone number
 */
export async function sendWAMessage(
  phone: string,
  messageText: string
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const sock = await ensureConnectedSocket();
    const botStatus = getBotStatus();
    if (!sock || botStatus.status !== "CONNECTED") {
      return { success: false, error: "Bot WhatsApp belum terhubung." };
    }

    const formattedPhone = formatPhoneNumber(phone);
    const targetJid = await resolveTargetJid(sock, formattedPhone);

    const result = await sock.sendMessage(targetJid, { text: messageText });
    appendBotLog(`Pesan teks terkirim ke ${formattedPhone}`, "success");
    return {
      success: true,
      messageId: result?.key?.id,
    };
  } catch (error: any) {
    console.error("[WA SEND MSG ERROR]", error);
    appendBotLog(`Gagal kirim pesan ke ${phone}: ${error.message}`, "error");
    return {
      success: false,
      error: error.message || "Gagal mengirim pesan WhatsApp",
    };
  }
}

/**
 * Build and send an interactive Native Flow message (cta_copy / cta_url) with <biz> + <bot biz_bot="1"> nodes.
 * Note: Meta servers/clients may silently drop native flow messages on non-WABA personal accounts.
 */
export async function sendInteractiveNativeFlow(
  sock: any,
  targetJid: string,
  opts: {
    bodyText: string;
    footerText: string;
    buttonName: "cta_copy" | "cta_url";
    buttonParams: Record<string, any>;
  }
): Promise<string | undefined> {
  const { bodyText, footerText, buttonName, buttonParams } = opts;

  const interactivePayload = {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      messageSecret: crypto.randomBytes(32),
    },
    interactiveMessage: proto.Message.InteractiveMessage.create({
      body: proto.Message.InteractiveMessage.Body.create({
        text: bodyText,
      }),
      footer: proto.Message.InteractiveMessage.Footer.create({
        text: footerText,
      }),
      header: proto.Message.InteractiveMessage.Header.create({
        hasMediaAttachment: false,
      }),
      nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
        buttons: [
          {
            name: buttonName,
            buttonParamsJson: JSON.stringify(buttonParams),
          },
        ],
        messageParamsJson: "",
        messageVersion: 1,
      }),
    }),
  };

  const msg = generateWAMessageFromContent(targetJid, interactivePayload, {
    userJid: sock.user?.id,
  });

  const additionalNodes: any[] = [
    {
      tag: "biz",
      attrs: {},
      content: [
        {
          tag: "interactive",
          attrs: { type: "native_flow", v: "1" },
          content: [
            {
              tag: "native_flow",
              attrs: { v: "9", name: "mixed" },
            },
          ],
        },
      ],
    },
  ];

  if (!targetJid.endsWith("@g.us")) {
    additionalNodes.push({
      tag: "bot",
      attrs: { biz_bot: "1" },
    });
  }

  await sock.relayMessage(targetJid, msg.message, {
    messageId: msg.key.id,
    additionalNodes,
  });

  return msg.key.id;
}
