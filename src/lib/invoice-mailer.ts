/**
 * MarketPointID Official Transaction Invoice Mailer
 * Full-width, flush-left responsive HTML email (no narrow centered card wrapper).
 */

import { sendOutgoingEmail, SendEmailResult } from "./mailer";

export interface TransactionInvoiceItem {
  title: string;
  variant?: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface TransactionInvoiceParams {
  recipientName: string;
  recipientEmail: string;
  invoiceNumber: string;
  orderId: string;
  transactionDate: string;
  paymentMethod: string;
  shopName: string;
  items: TransactionInvoiceItem[];
  subtotalAmount: number;
  discountAmount?: number;
  voucherCode?: string;
  serviceFee?: number;
  totalAmount: number;
  orderDetailUrl?: string;
  downloadInvoiceUrl?: string;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function renderTransactionInvoiceEmailHtml(params: TransactionInvoiceParams): string {
  const {
    recipientName,
    invoiceNumber,
    orderId,
    transactionDate,
    paymentMethod,
    shopName,
    items,
    subtotalAmount,
    discountAmount = 0,
    voucherCode,
    serviceFee = 0,
    totalAmount,
    orderDetailUrl = `https://marketpoint.id/transactions/${orderId}`,
  } = params;

  const itemsRows = items
    .map(
      (item) => `
      <tr>
        <td style="padding: 10px 0; border-bottom: 1px solid #f1f5f9; vertical-align: top;">
          <div style="font-size: 13.5px; font-weight: 600; color: #0f172a; line-height: 1.4;">
            ${item.title}
          </div>
          ${
            item.variant
              ? `<div style="font-size: 11.5px; color: #64748b; margin-top: 2px;">Varian: ${item.variant}</div>`
              : ""
          }
          <div style="font-size: 11.5px; color: #94a3b8; margin-top: 2px;">
            ${item.quantity} × ${formatRupiah(item.unitPrice)}
          </div>
        </td>
        <td style="padding: 10px 0; border-bottom: 1px solid #f1f5f9; vertical-align: top; text-align: right; font-size: 13.5px; font-weight: 700; color: #0f172a; white-space: nowrap;">
          ${formatRupiah(item.subtotal)}
        </td>
      </tr>
    `
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Invoice Pembayaran ${invoiceNumber} - MarketPointID</title>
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
      .meta-label, .meta-val { display: block !important; width: 100% !important; text-align: left !important; }
      .meta-val { padding-top: 2px !important; padding-bottom: 8px !important; }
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
                Pembayaran Berhasil
              </span>
            </td>
          </tr>
        </table>

        <h1 style="margin: 0 0 8px 0; font-size: 17px; font-weight: 700; color: #0f172a;">
          Bukti Pembayaran Resmi
        </h1>
        <p style="margin: 0 0 18px 0; font-size: 14px; color: #334155; line-height: 1.65;">
          Halo <strong>${recipientName}</strong>, pembayaran pesanan Anda telah berhasil diverifikasi oleh sistem escrow <strong>MarketPointID</strong>.
        </p>

        <!-- Ringkasan Invoice -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top: 1px solid #eef2f6; border-bottom: 1px solid #eef2f6; margin: 14px 0 20px 0; font-size: 13px;">
          <tr>
            <td class="meta-label" style="padding: 8px 0; color: #64748b; width: 170px; border-bottom: 1px solid #f8fafc;">No. Invoice</td>
            <td class="meta-val" style="padding: 8px 0; font-weight: 700; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace; border-bottom: 1px solid #f8fafc;">${invoiceNumber}</td>
          </tr>
          <tr>
            <td class="meta-label" style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Waktu Transaksi</td>
            <td class="meta-val" style="padding: 8px 0; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f8fafc;">${transactionDate}</td>
          </tr>
          <tr>
            <td class="meta-label" style="padding: 8px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Metode Pembayaran</td>
            <td class="meta-val" style="padding: 8px 0; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f8fafc;">${paymentMethod}</td>
          </tr>
          <tr>
            <td class="meta-label" style="padding: 8px 0; color: #64748b;">Toko Penjual</td>
            <td class="meta-val" style="padding: 8px 0; font-weight: 700; color: #00AA5B;">${shopName}</td>
          </tr>
        </table>

        <!-- Rincian Produk -->
        <div style="font-size: 11.5px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px;">
          Rincian Produk
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          ${itemsRows}
        </table>

        <!-- Total Pembayaran -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 12px; font-size: 13px; color: #64748b;">
          <tr>
            <td style="padding: 4px 0;">Subtotal Produk</td>
            <td style="padding: 4px 0; text-align: right; color: #0f172a; font-weight: 600;">${formatRupiah(subtotalAmount)}</td>
          </tr>
          ${
            discountAmount > 0
              ? `<tr>
                  <td style="padding: 4px 0; color: #059669;">Diskon Voucher ${voucherCode ? `(${voucherCode})` : ""}</td>
                  <td style="padding: 4px 0; text-align: right; color: #059669; font-weight: 700;">- ${formatRupiah(discountAmount)}</td>
                </tr>`
              : ""
          }
          ${
            serviceFee > 0
              ? `<tr>
                  <td style="padding: 4px 0;">Biaya Layanan</td>
                  <td style="padding: 4px 0; text-align: right; color: #0f172a; font-weight: 600;">${formatRupiah(serviceFee)}</td>
                </tr>`
              : ""
          }
          <tr>
            <td style="padding: 12px 0 4px; border-top: 1px dashed #cbd5e1; font-size: 14px; font-weight: 700; color: #0f172a;">Total Pembayaran</td>
            <td style="padding: 12px 0 4px; border-top: 1px dashed #cbd5e1; text-align: right; font-size: 16px; font-weight: 800; color: #00AA5B;">${formatRupiah(totalAmount)}</td>
          </tr>
        </table>

        <div style="margin: 22px 0 8px 0;">
          <a
            href="${orderDetailUrl}"
            target="_blank"
            class="cta-btn"
            style="display: inline-block; background-color: #00AA5B; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; padding: 10px 20px; border-radius: 8px;"
          >
            Buka Rincian Pesanan &amp; Lisensi
          </a>
        </div>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 28px; border-top: 1px solid #eef2f6;">
          <tr>
            <td style="padding-top: 14px; font-size: 11.5px; color: #94a3b8; line-height: 1.6;">
              Bukti pembayaran resmi otomatis dari <strong>MarketPointID</strong> (<a href="https://marketpoint.id" style="color: #00AA5B; text-decoration: none;">marketpoint.id</a>) • Mohon tidak membalas email ini secara langsung.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendTransactionInvoiceEmail(
  params: TransactionInvoiceParams
): Promise<SendEmailResult> {
  const { recipientEmail, invoiceNumber } = params;

  if (!recipientEmail) {
    throw new Error("Alamat email penerima wajib disertakan untuk pengiriman invoice.");
  }

  const subject = `[Invoice Resmi] Pembayaran Berhasil - No. ${invoiceNumber}`;
  const html = renderTransactionInvoiceEmailHtml(params);
  const text = `Bukti Pembayaran Resmi MarketPointID
No. Invoice: ${params.invoiceNumber}
Waktu: ${params.transactionDate}
Total: ${formatRupiah(params.totalAmount)}
Metode: ${params.paymentMethod}
Toko: ${params.shopName}

Rincian pesanan dan lisensi produk dapat Anda akses di: ${params.orderDetailUrl || "https://marketpoint.id"}`;

  return await sendOutgoingEmail({
    from: "MarketPointID Billing <no-reply@marketpoint.id>",
    to: recipientEmail,
    subject,
    text,
    html,
  });
}
