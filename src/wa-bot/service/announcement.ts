import { WA_CONFIG, saveBotConfig } from "../config";
import { ensureConnectedSocket, getBotStatus } from "../client";
import { appendBotLog } from "../logger";

/**
 * Send Shop Announcement Message to Community / Groups with Banner & Shop Link
 */
export async function sendShopAnnouncementMessage(data: {
  shopName: string;
  slug: string;
  city?: string;
  province?: string;
  logoUrl?: string;
  bannerUrl?: string;
  description?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const sock = await ensureConnectedSocket();
    const botStatus = getBotStatus();
    if (!sock || botStatus.status !== "CONNECTED") {
      appendBotLog("Gagal kirim pengumuman toko: Bot belum terhubung", "warn");
      return { success: false, error: "Bot belum terhubung." };
    }

    const { shopName, slug, city, province, description } = data;
    const locationText = [city, province].filter(Boolean).join(", ") || "Indonesia";
    const shopUrl = `https://marketpoint.id/${slug}`;
    const descriptionLine = description?.trim()
      ? `• *Deskripsi Toko:* ${description.trim()}\n`
      : "";

    const bannerImageUrl = "https://cdn.marketpoint.id/marketpointid.png";

    const targetJids: string[] = [];
    let communityParentId = WA_CONFIG.COMMUNITY_JID
      ? WA_CONFIG.COMMUNITY_JID.includes("@")
        ? WA_CONFIG.COMMUNITY_JID
        : `${WA_CONFIG.COMMUNITY_JID}@g.us`
      : "";

    try {
      const groups = await sock.groupFetchAllParticipating();
      const keys = Object.keys(groups || {});

      const groupSummaries = keys.map((k) => `"${groups[k]?.subject}" (${k})`).join(", ");
      appendBotLog(`Bot berpartisipasi di ${keys.length} grup: [${groupSummaries}]`, "info");

      if (!communityParentId && WA_CONFIG.COMMUNITY_LINK) {
        const match = WA_CONFIG.COMMUNITY_LINK.match(/chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/);
        if (match && match[1]) {
          try {
            const inviteInfo = await sock.groupGetInviteInfo(match[1]);
            if (inviteInfo && inviteInfo.id) {
              communityParentId = inviteInfo.id.includes("@")
                ? inviteInfo.id
                : `${inviteInfo.id}@g.us`;
              try {
                saveBotConfig({ communityJid: communityParentId });
                appendBotLog(
                  `Community JID (${communityParentId}) berhasil disimpan otomatis ke config.json`,
                  "success"
                );
              } catch (_) { }
            }
          } catch (invErr: any) {
            appendBotLog(
              `Gagal resolve link grup pengumuman (${WA_CONFIG.COMMUNITY_LINK}): ${invErr?.message}`,
              "warn"
            );
          }
        }
      }

      let bestJid = "";

      if (keys.length > 0) {
        if (communityParentId) {
          for (const k of keys) {
            const grp = groups[k];
            const parent = (grp as any)?.linkedParent || (grp as any)?.parent || "";
            const subject = (grp?.subject || "").toLowerCase();
            const isAnnounce =
              (grp as any)?.isCommunityAnnounce ||
              grp?.announce ||
              subject.includes("pengumuman") ||
              subject.includes("announcement");

            if (parent === communityParentId || k === communityParentId) {
              if (isAnnounce) {
                bestJid = k;
                appendBotLog(
                  `Ditemukan sub-grup pengumuman komunitas: "${grp.subject}" (${k})`,
                  "success"
                );
                break;
              } else if (!bestJid && k !== communityParentId) {
                bestJid = k;
              }
            }
          }
        }

        if (!bestJid && communityParentId && groups[communityParentId]) {
          bestJid = communityParentId;
        }

        if (!bestJid) {
          for (const k of keys) {
            const grp = groups[k];
            const subject = (grp?.subject || "").toLowerCase();
            if (
              subject.includes("marketpoint") ||
              subject.includes("pengumuman") ||
              subject.includes("seller") ||
              subject.includes("komunitas")
            ) {
              bestJid = k;
              appendBotLog(`Ditemukan grup berdasarkan nama: "${grp.subject}" (${k})`, "info");
              break;
            }
          }
        }

        if (!bestJid && keys.length === 1) {
          bestJid = keys[0];
          appendBotLog(
            `Bot hanya berada di 1 grup: "${groups[bestJid]?.subject}" (${bestJid})`,
            "info"
          );
        }
      }

      if (!bestJid && communityParentId) {
        bestJid = communityParentId;
      }

      if (bestJid) {
        targetJids.push(bestJid);
      }
    } catch (err: any) {
      appendBotLog(`Gagal mengambil daftar grup bot: ${err?.message}`, "error");
      if (communityParentId) targetJids.push(communityParentId);
    }

    if (targetJids.length === 0) {
      appendBotLog(
        "Tidak ada grup/komunitas tujuan yang sesuai untuk pengumuman toko baru.",
        "warn"
      );
      return { success: false, error: "Bot belum bergabung di grup/komunitas MarketPointID." };
    }

    const captionText =
      `🎉 *Selamat Toko Baru Bergabung!*\n\n` +
      `Mari sambut *${shopName}* yang baru saja resmi bergabung dan membuka toko di MarketPointID!\n\n` +
      `📌 *DETAIL TOKO:* \n` +
      `• *Nama Toko:* ${shopName}\n` +
      `• *Lokasi:* ${locationText}\n` +
      `${descriptionLine}\n\n` +
      `Yuk dukung seller baru kita! Kunjungi toko melalui link berikut:\n` +
      `👉 *${shopUrl}*`;

    for (const targetJid of targetJids) {
      appendBotLog(
        `Mengirimkan pengumuman toko ${shopName} ke grup/komunitas ${targetJid}...`,
        "info"
      );

      try {
        if (bannerImageUrl) {
          await sock.sendMessage(targetJid, {
            image: { url: bannerImageUrl },
            caption: captionText,
          });
          appendBotLog(
            `Pengumuman toko ${shopName} (Gambar Banner + Teks) berhasil terkirim ke ${targetJid}`,
            "success"
          );
        } else {
          await sock.sendMessage(targetJid, { text: captionText });
          appendBotLog(
            `Pengumuman toko ${shopName} (Teks) berhasil terkirim ke ${targetJid}`,
            "success"
          );
        }
      } catch (sendErr: any) {
        console.error(`[ANNOUNCEMENT SEND ERROR ${targetJid}]`, sendErr);
        await sock.sendMessage(targetJid, { text: captionText });
      }
    }

    return { success: true };
  } catch (error: any) {
    console.error("[SHOP ANNOUNCEMENT ERROR]", error);
    return { success: false, error: error.message };
  }
}
