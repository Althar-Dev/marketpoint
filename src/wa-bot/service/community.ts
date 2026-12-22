import { WA_CONFIG } from "../config";
import { ensureConnectedSocket, getBotStatus } from "../client";
import { appendBotLog } from "../logger";
import { formatPhoneNumber, normalizeJidOrPhone } from "../utils";
import { resolveTargetJid, sendInteractiveNativeFlow } from "./messaging";

/**
 * Send WhatsApp invitation to join WhatsApp Community
 */
export async function sendCommunityInviteMessage(
  phone: string,
  communityLink: string
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const formattedPhone = formatPhoneNumber(phone);
    const sock = await ensureConnectedSocket();
    const botStatus = getBotStatus();
    if (!sock || botStatus.status !== "CONNECTED") {
      return { success: false, error: "Bot belum terhubung." };
    }

    const targetJid = await resolveTargetJid(sock, formattedPhone);
    const messageText =
      `⚠️ *Syarat Verifikasi Seller ${WA_CONFIG.BOT_NAME}*\n\n` +
      `Halo! Nomor WhatsApp Anda (*+${formattedPhone}*) belum terdaftar di Komunitas Resmi WhatsApp ${WA_CONFIG.BOT_NAME}.\n\n` +
      `Sebelum mendapatkan kode OTP verifikasi dan membuka toko, Anda diwajibkan bergabung ke komunitas resmi seller ${WA_CONFIG.BOT_NAME} terlebih dahulu.\n\n` +
      `👉 *Gabung Komunitas WhatsApp:*\n${communityLink}\n\n` +
      `Setelah bergabung, silakan klik tombol *"Saya Sudah Gabung"* di website ${WA_CONFIG.BOT_NAME}. 🚀`;

    if (WA_CONFIG.USE_NATIVE_BUTTONS) {
      try {
        const msgId = await sendInteractiveNativeFlow(sock, targetJid, {
          bodyText: messageText,
          footerText: `© ${WA_CONFIG.BOT_NAME} Official`,
          buttonName: "cta_url",
          buttonParams: {
            display_text: "Gabung Komunitas",
            url: communityLink,
            merchant_url: communityLink,
          },
        });
        appendBotLog(`Pesan instruksi gabung komunitas (Tombol URL) dikirim ke +${formattedPhone}`, "info");
        return { success: true, messageId: msgId };
      } catch (btnErr) {
        console.warn("[WA BOT] Native cta_url fallback to text:", btnErr);
      }
    }

    const result = await sock.sendMessage(targetJid, { text: messageText });
    appendBotLog(`Pesan instruksi gabung komunitas terkirim ke +${formattedPhone}`, "info");
    return { success: true, messageId: result?.key?.id };
  } catch (error: any) {
    console.error("[WA SEND INVITE ERROR]", error);
    return { success: false, error: error.message };
  }
}

/**
 * Check if a phone number is a member of the WhatsApp Community / Groups
 */
export async function checkIsCommunityMember(
  phone: string
): Promise<{ isMember: boolean; groupName?: string; communityLink: string }> {
  const formattedPhone = formatPhoneNumber(phone);
  const communityLink = WA_CONFIG.COMMUNITY_LINK;
  const targetNum = normalizeJidOrPhone(formattedPhone);

  if (!targetNum || targetNum.length < 10) {
    appendBotLog(`Nomor telepon tidak valid untuk cek komunitas: ${formattedPhone}`, "warn");
    return { isMember: false, communityLink };
  }

  const checkParticipantMatch = (p: any, target: string): boolean => {
    if (!p) return false;
    const fields = [
      typeof p === "string" ? p : null,
      p?.id,
      p?.jid,
      p?.phoneNumber,
      p?.phone,
      p?.user,
      p?.pn,
    ].filter(Boolean);

    for (const raw of fields) {
      const norm = normalizeJidOrPhone(raw);
      if (norm && norm.length >= 10 && norm === target) return true;
    }
    return false;
  };

  try {
    const sock = await ensureConnectedSocket();
    const botStatus = getBotStatus();
    if (!sock || botStatus.status !== "CONNECTED") {
      appendBotLog("Gagal cek komunitas: Bot belum terhubung", "warn");
      throw new Error(
        "Bot WhatsApp MarketPointID belum terhubung. Silakan aktifkan Bot terlebih dahulu di Panel Admin."
      );
    }

    appendBotLog(`Memeriksa keanggotaan Komunitas MarketPointID untuk +${targetNum}...`, "info");

    let isMember = false;
    let memberGroupName = "";

    try {
      const allGroups = await sock.groupFetchAllParticipating();
      const keys = Object.keys(allGroups || {});

      let communityParentId = WA_CONFIG.COMMUNITY_JID
        ? WA_CONFIG.COMMUNITY_JID.includes("@")
          ? WA_CONFIG.COMMUNITY_JID
          : `${WA_CONFIG.COMMUNITY_JID}@g.us`
        : "";

      if (!communityParentId && communityLink) {
        const match = communityLink.match(/chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/);
        if (match && match[1]) {
          try {
            const inviteInfo = await sock.groupGetInviteInfo(match[1]);
            if (inviteInfo?.id) {
              communityParentId = inviteInfo.id.includes("@")
                ? inviteInfo.id
                : `${inviteInfo.id}@g.us`;
            }
          } catch (_) {}
        }
      }

      const marketPointGroupKeys = keys.filter((k) => {
        const grp = allGroups[k];
        if (!grp) return false;
        const parent = (grp as any)?.linkedParent || (grp as any)?.parent || "";
        const subject = (grp?.subject || "").toLowerCase();

        return (
          (communityParentId && (k === communityParentId || parent === communityParentId)) ||
          subject.includes("marketpoint") ||
          subject.includes("komunitas marketpoint") ||
          subject.includes("seller marketpoint")
        );
      });

      const candidateKeys =
        marketPointGroupKeys.length > 0
          ? marketPointGroupKeys
          : keys.filter((k) => {
              const grp = allGroups[k];
              const subject = (grp?.subject || "").toLowerCase();
              return (
                subject.includes("pengumuman") ||
                subject.includes("seller") ||
                subject.includes("komunitas")
              );
            });

      const finalKeysToCheck = candidateKeys.length > 0 ? candidateKeys : keys;

      appendBotLog(
        `Memeriksa keanggotaan pada ${finalKeysToCheck.length} grup MarketPointID: [${finalKeysToCheck
          .map((k) => `"${allGroups[k]?.subject}"`)
          .join(", ")}]`,
        "info"
      );

      for (const k of finalKeysToCheck) {
        const grp = allGroups[k];
        if (!grp) continue;
        const participants = grp.participants || [];
        const found = participants.some((p: any) => checkParticipantMatch(p, targetNum));

        if (found) {
          isMember = true;
          memberGroupName = grp.subject || "Komunitas MarketPointID";
          appendBotLog(
            `User +${targetNum} terverifikasi anggota grup MarketPointID "${memberGroupName}" (${participants.length} peserta)`,
            "success"
          );
          break;
        }
      }

      if (!isMember && finalKeysToCheck.length > 0) {
        for (const k of finalKeysToCheck) {
          try {
            const meta = await sock.groupMetadata(k);
            const participants = meta?.participants || [];
            if (participants.some((p: any) => checkParticipantMatch(p, targetNum))) {
              isMember = true;
              memberGroupName = meta?.subject || "Komunitas MarketPointID";
              appendBotLog(
                `User +${targetNum} terverifikasi anggota via metadata di grup "${memberGroupName}"`,
                "success"
              );
              break;
            }
          } catch (_) {}
        }
      }
    } catch (gErr: any) {
      appendBotLog(`Gagal mengambil data grup bot: ${gErr?.message}`, "error");
    }

    if (isMember) {
      appendBotLog(
        `User +${targetNum} TERVERIFIKASI anggota komunitas MarketPointID ("${memberGroupName}")`,
        "success"
      );
    } else {
      appendBotLog(
        `User +${targetNum} BELUM terdaftar di Komunitas WhatsApp MarketPointID.`,
        "warn"
      );
    }

    return {
      isMember,
      groupName: memberGroupName,
      communityLink,
    };
  } catch (error: any) {
    console.error("[WA CHECK COMMUNITY ERROR]", error);
    throw error;
  }
}
