/**
 * Template Generator Email Pengiriman Lisensi Resmi MarketPointID
 * Full-width, flush-left, responsif di Gmail Desktop & Mobile, Apple Mail, Outlook, & Webmail (tanpa kotak card sempit di tengah).
 */

export interface DeliveryEmailTemplateParams {
  orderId: string;
  recipientName: string;
  productTitle: string;
  variant?: string | null;
  quantity: number;
  licenseKeys: string[];
  downloadFiles?: Array<{ fileName: string; fileUrl: string; fileSize?: number; version?: string }>;
  demoUrl?: string;
  formattedDate?: string;
}

export function renderDeliveryEmailHtml(params: DeliveryEmailTemplateParams): string {
  const {
    orderId,
    recipientName,
    productTitle,
    variant,
    quantity,
    licenseKeys,
    downloadFiles = [],
    demoUrl,
    formattedDate = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  } = params;

  const licenseListHtml = licenseKeys
    .map((k, idx) => {
      const label = licenseKeys.length > 1 ? `Unit ${idx + 1}` : "Kode / Data Produk";
      return `
        <div style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; margin-bottom: 10px; background-color: #ffffff;">
          <div style="background-color: #f8fafc; padding: 8px 14px; border-bottom: 1px solid #e2e8f0;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.05em;">
                  ${label}
                </td>
                <td align="right">
                  <span style="font-size: 10px; font-weight: 700; color: #059669;">
                    Siap Digunakan
                  </span>
                </td>
              </tr>
            </table>
          </div>
          <div style="padding: 12px 14px; font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 14.5px; font-weight: 700; color: #0f172a; word-break: break-all; line-height: 1.5;">
            ${k}
          </div>
        </div>
      `;
    })
    .join("");

  const downloadFilesHtml =
    downloadFiles.length > 0
      ? `
        <div style="margin-top: 20px; padding-top: 16px; border-top: 1px solid #eef2f6;">
          <div style="font-size: 11.5px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 10px;">
            Berkas Unduhan Produk
          </div>
          ${downloadFiles
            .map(
              (f, i) => `
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; margin-bottom: 8px;">
                <tr>
                  <td style="vertical-align: middle;">
                    <div style="font-size: 13px; font-weight: 600; color: #0f172a;">${i + 1}. ${f.fileName} ${f.version ? `(${f.version})` : ""}</div>
                    ${f.fileSize ? `<div style="font-size: 11px; color: #64748b; margin-top: 2px;">${(f.fileSize / (1024 * 1024)).toFixed(2)} MB</div>` : ""}
                  </td>
                  <td align="right" style="vertical-align: middle; white-space: nowrap; padding-left: 10px;">
                    <a href="${f.fileUrl}" style="display: inline-block; background-color: #00AA5B; color: #ffffff; text-decoration: none; padding: 7px 14px; border-radius: 6px; font-size: 12px; font-weight: 700;">Unduh</a>
                  </td>
                </tr>
              </table>
            `
            )
            .join("")}
        </div>
      `
      : "";

  const demoUrlHtml = demoUrl
    ? `
      <p style="margin: 14px 0 0 0; font-size: 13px; color: #475569;">
        Tautan Demo / Dokumentasi: <a href="${demoUrl}" style="color: #00AA5B; font-weight: 600; text-decoration: underline;">${demoUrl}</a>
      </p>
    `
    : "";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Pengiriman Pesanan #${orderId} - MarketPointID</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style type="text/css">
    @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
    body, table, td, p, a, h1, span, div {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    @media only screen and (max-width: 600px) {
      .email-root { padding: 8px 4px 20px 4px !important; }
      .cta-btn { display: block !important; width: 100% !important; text-align: center !important; box-sizing: border-box !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; width: 100% !important; background-color: #ffffff; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #ffffff;">
    <tr>
      <td class="email-root" align="left" style="padding: 4px 0 24px 0; text-align: left;">
        <!-- Header Full-Width -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom: 1px solid #eef2f6; margin-bottom: 20px;">
          <tr>
            <td style="padding: 0 0 14px 0; vertical-align: middle;">
              <table cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align: middle; padding-right: 8px;">
                    <img
                      src="https://marketpoint.id/assets/img/logo.png"
                      alt="MarketPointID"
                      width="24"
                      height="24"
                      style="display: block; width: 24px; height: 24px; object-fit: contain;"
                    />
                  </td>
                  <td style="vertical-align: middle;">
                    <span style="font-size: 15px; font-weight: 800; color: #0f172a; letter-spacing: -0.2px;">
                      MarketPoint<span style="color: #00AA5B;">ID</span>
                    </span>
                  </td>
                </tr>
              </table>
            </td>
            <td align="right" style="padding: 0 0 14px 0; vertical-align: middle;">
              <span style="display: inline-block; padding: 3px 10px; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 999px; font-size: 10px; font-weight: 700; color: #059669;">
                Lunas &amp; Terkirim
              </span>
            </td>
          </tr>
        </table>

        <h1 style="margin: 0 0 8px 0; font-size: 17px; font-weight: 700; color: #0f172a;">
          Halo, ${recipientName}
        </h1>
        <p style="margin: 0 0 18px 0; font-size: 14px; color: #334155; line-height: 1.65;">
          Terima kasih atas pesanan Anda di <strong>MarketPointID</strong>. Pembayaran pesanan <strong>#${orderId}</strong> telah terverifikasi dan data produk digital Anda siap digunakan di bawah ini:
        </p>

        <!-- Data Produk / Lisensi -->
        <div style="margin-bottom: 18px;">
          ${licenseListHtml}
        </div>

        <!-- Rincian Transaksi Ringkas -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top: 1px solid #eef2f6; border-bottom: 1px solid #eef2f6; margin: 16px 0; font-size: 13px;">
          <tr>
            <td style="padding: 8px 0; color: #64748b; width: 160px; border-bottom: 1px solid #f8fafc;">No. Pesanan</td>
            <td style="padding: 8px 0; font-weight: 700; color: #00AA5B; font-family: ui-monospace, Menlo, Consolas, monospace; border-bottom: 1px solid #f8fafc;">#${orderId}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Produk</td>
            <td style="padding: 8px 0; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f8fafc;">${productTitle}</td>
          </tr>
          ${
            variant
              ? `<tr>
                  <td style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Varian</td>
                  <td style="padding: 8px 0; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f8fafc;">${variant}</td>
                </tr>`
              : ""
          }
          ${
            quantity > 1
              ? `<tr>
                  <td style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Jumlah</td>
                  <td style="padding: 8px 0; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f8fafc;">${quantity} unit</td>
                </tr>`
              : ""
          }
          <tr>
            <td style="padding: 8px 0; color: #64748b;">Tanggal</td>
            <td style="padding: 8px 0; font-weight: 600; color: #334155;">${formattedDate}</td>
          </tr>
        </table>

        ${downloadFilesHtml}
        ${demoUrlHtml}

        <div style="margin: 22px 0 8px 0;">
          <a
            href="https://marketpoint.id/transactions/${encodeURIComponent(orderId)}"
            class="cta-btn"
            style="display: inline-block; background-color: #00AA5B; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-size: 13px; font-weight: 700;"
          >
            Lihat Detail Transaksi
          </a>
        </div>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 28px; border-top: 1px solid #eef2f6;">
          <tr>
            <td style="padding-top: 14px; font-size: 11.5px; color: #94a3b8; line-height: 1.6;">
              Email pengiriman otomatis dari <strong>MarketPointID</strong> (<a href="https://marketpoint.id" style="color: #00AA5B; text-decoration: none;">marketpoint.id</a>) • Seluruh transaksi dilindungi sistem escrow resmi.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Parser untuk mengonversi email delivery teks lama menjadi parameter template resmi
 */
export function parsePlainTextDeliveryEmail(content: string, subject: string): DeliveryEmailTemplateParams | null {
  if (!content.includes("RINCIAN PESANAN") && !content.includes("KODE LISENSI")) {
    return null;
  }

  const orderIdMatch = content.match(/Nomor Pesanan\s*:\s*#?([^\n\r]+)/i) || subject.match(/#([a-zA-Z0-9_-]+)/);
  const productMatch = content.match(/Nama Produk\s*:\s*([^\n\r]+)/i);
  const variantMatch = content.match(/Varian\s*:\s*([^\n\r]+)/i);
  const quantityMatch = content.match(/Jumlah\s*:\s*([0-9]+)/i);
  const greetingMatch = content.match(/Halo\s+([^,\n\r]+)/i);

  const keys: string[] = [];
  const licenseSection = content.split(/KODE LISENSI \/ SERIAL KEY RESMI/i)[1];
  if (licenseSection) {
    const rawKeysBlock = licenseSection.split(/Harap simpan|==|BERKAS UNDUHAN|PANDUAN/i)[0];
    const lines = rawKeysBlock.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("="));
    for (const line of lines) {
      const cleanKey = line.replace(/^\[Unit\s*\d+\]\s*/i, "").trim();
      if (cleanKey && cleanKey.length > 2) {
        keys.push(cleanKey);
      }
    }
  }

  return {
    orderId: orderIdMatch ? orderIdMatch[1].trim() : "Pesanan",
    recipientName: greetingMatch ? greetingMatch[1].trim() : "Pelanggan Setia",
    productTitle: productMatch ? productMatch[1].trim() : "Produk Digital MarketPointID",
    variant: variantMatch ? variantMatch[1].trim() : null,
    quantity: quantityMatch ? parseInt(quantityMatch[1], 10) : 1,
    licenseKeys: keys.length > 0 ? keys : ["Tervalidasi Resmi"],
  };
}
