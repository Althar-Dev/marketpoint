/**
 * MarketPointID Official Transaction Invoice Mailer
 * Distinct from license delivery emails - focuses on official payment receipt, transaction breakdown, and legal records.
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
  transactionDate: string; // e.g. "04 Nov 2026, 07:45 WIB"
  paymentMethod: string;   // e.g. "QRIS Realtime", "BCA Virtual Account", "Saldo Dompet"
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

/**
 * Renders responsive, bulletproof HTML email for Official Transaction Invoice
 */
export function renderTransactionInvoiceEmailHtml(params: TransactionInvoiceParams): string {
  const {
    recipientName,
    recipientEmail,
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
    orderDetailUrl = `https://marketpoint.id/orders/${orderId}`,
    downloadInvoiceUrl = `https://marketpoint.id/api/invoice/download?orderId=${orderId}`,
  } = params;

  const itemsRows = items
    .map(
      (item) => `
      <tr>
        <td style="padding: 12px 0; border-bottom: 1px solid #f1f5f9; vertical-align: top;">
          <div style="font-size: 13px; font-weight: 700; color: #0f172a; line-height: 1.4;">
            ${item.title}
          </div>
          ${
            item.variant
              ? `<div style="font-size: 11px; color: #64748b; margin-top: 2px;">Varian: ${item.variant}</div>`
              : ""
          }
          <div style="font-size: 11px; color: #94a3b8; margin-top: 3px;">
            ${item.quantity} x ${formatRupiah(item.unitPrice)}
          </div>
        </td>
        <td style="padding: 12px 0; border-bottom: 1px solid #f1f5f9; vertical-align: top; text-align: right; font-size: 13px; font-weight: 700; color: #0f172a; white-space: nowrap;">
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
  <style type="text/css">
    body, table, td, p, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    @media only screen and (max-width: 600px) {
      .email-container {
        width: 100% !important;
        padding: 18px 14px !important;
      }
      .stack-col {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
      }
      .stack-col-right {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        margin-top: 6px !important;
      }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.5;">

  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; padding: 24px 0 40px;">
    <tr>
      <td align="center">
        
        <!-- Main Card Container -->
        <table class="email-container" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 540px; margin: 0 auto; background-color: #ffffff; border-radius: 18px; border: 1px solid #e2e8f0; padding: 28px 24px; text-align: left; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.04);">
          
          <!-- Header -->
          <tr>
            <td style="padding-bottom: 20px; border-bottom: 1px solid #f1f5f9;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align: middle;">
                    <table cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="vertical-align: middle; padding-right: 9px;">
                          <img 
                            src="https://marketpoint.id/assets/img/logo.png" 
                            alt="MarketPointID" 
                            width="28" 
                            height="28" 
                            style="display: block; width: 28px; height: 28px; object-fit: contain;"
                          />
                        </td>
                        <td style="vertical-align: middle;">
                          <div style="font-size: 16px; font-weight: 800; color: #0f172a; letter-spacing: -0.2px;">
                            MarketPoint<span style="color: #00AA5B;">ID</span>
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td style="vertical-align: middle; text-align: right;">
                    <span style="display: inline-block; padding: 4px 10px; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 20px; font-size: 10px; font-weight: 800; color: #047857; text-transform: uppercase; letter-spacing: 0.05em;">
                      ✓ Pembayaran Berhasil
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Hero Greeting -->
          <tr>
            <td style="padding: 22px 0 16px;">
              <h1 style="margin: 0 0 6px; font-size: 18px; font-weight: 800; color: #0f172a;">
                Bukti Pembayaran Resmi
              </h1>
              <p style="margin: 0; font-size: 13px; color: #64748b; line-height: 1.5;">
                Halo <strong>${recipientName}</strong>, pembayaran untuk pesanan Anda telah berhasil diverifikasi oleh sistem escrow MarketPointID.
              </p>
            </td>
          </tr>

          <!-- Invoice Summary Box -->
          <tr>
            <td style="padding-bottom: 20px;">
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px;">
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size: 12px;">
                  <tr>
                    <td class="stack-col" style="padding: 4px 0; color: #64748b;">No. Invoice</td>
                    <td class="stack-col-right" style="padding: 4px 0; text-align: right; font-weight: 700; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace;">
                      ${invoiceNumber}
                    </td>
                  </tr>
                  <tr>
                    <td class="stack-col" style="padding: 4px 0; color: #64748b;">Waktu Transaksi</td>
                    <td class="stack-col-right" style="padding: 4px 0; text-align: right; font-weight: 600; color: #0f172a;">
                      ${transactionDate}
                    </td>
                  </tr>
                  <tr>
                    <td class="stack-col" style="padding: 4px 0; color: #64748b;">Metode Pembayaran</td>
                    <td class="stack-col-right" style="padding: 4px 0; text-align: right; font-weight: 600; color: #0f172a;">
                      ${paymentMethod}
                    </td>
                  </tr>
                  <tr>
                    <td class="stack-col" style="padding: 4px 0; color: #64748b;">Toko Penjual</td>
                    <td class="stack-col-right" style="padding: 4px 0; text-align: right; font-weight: 700; color: #00AA5B;">
                      ${shopName}
                    </td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>

          <!-- Items Table -->
          <tr>
            <td>
              <div style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">
                Rincian Produk Digital
              </div>
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                ${itemsRows}
              </table>
            </td>
          </tr>

          <!-- Cost Calculation Breakdown -->
          <tr>
            <td style="padding-top: 14px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size: 12px; color: #64748b;">
                <tr>
                  <td style="padding: 4px 0;">Subtotal Produk</td>
                  <td style="padding: 4px 0; text-align: right; color: #0f172a; font-weight: 600;">
                    ${formatRupiah(subtotalAmount)}
                  </td>
                </tr>

                ${
                  discountAmount > 0
                    ? `
                <tr>
                  <td style="padding: 4px 0; color: #059669;">
                    Diskon Voucher ${voucherCode ? `(${voucherCode})` : ""}
                  </td>
                  <td style="padding: 4px 0; text-align: right; color: #059669; font-weight: 700;">
                    - ${formatRupiah(discountAmount)}
                  </td>
                </tr>
                `
                    : ""
                }

                ${
                  serviceFee > 0
                    ? `
                <tr>
                  <td style="padding: 4px 0;">Biaya Layanan / Admin</td>
                  <td style="padding: 4px 0; text-align: right; color: #0f172a; font-weight: 600;">
                    ${formatRupiah(serviceFee)}
                  </td>
                </tr>
                `
                    : ""
                }

                <tr>
                  <td style="padding: 12px 0 6px; border-top: 1px dashed #cbd5e1; font-size: 14px; font-weight: 800; color: #0f172a;">
                    Total Pembayaran
                  </td>
                  <td style="padding: 12px 0 6px; border-top: 1px dashed #cbd5e1; text-align: right; font-size: 16px; font-weight: 800; color: #00AA5B;">
                    ${formatRupiah(totalAmount)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- License Delivery Distinction Notice -->
          <tr>
            <td style="padding-top: 20px;">
              <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 14px; display: table; width: 100%; box-sizing: border-box;">
                <table cellpadding="0" cellspacing="0" border="0" width="100%">
                  <tr>
                    <td style="vertical-align: top; width: 20px; padding-right: 10px;">
                      <span style="font-size: 16px;">🔑</span>
                    </td>
                    <td style="vertical-align: top; font-size: 12px; color: #166534; line-height: 1.5;">
                      <strong>Di mana lisensi & file produk saya?</strong><br>
                      Untuk menjaga keamanan data kredensial, lisensi serial key & petunjuk aktivasi dikirimkan secara terpisah oleh <strong>delivery@marketpoint.id</strong> atau dapat langsung Anda akses pada menu pesanan.
                    </td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>

          <!-- Call To Action Buttons -->
          <tr>
            <td style="padding-top: 24px; text-align: center;">
              <table cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td align="center">
                    <a 
                      href="${orderDetailUrl}" 
                      target="_blank" 
                      style="display: inline-block; width: 100%; max-width: 320px; box-sizing: border-box; background-color: #00AA5B; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 800; padding: 12px 24px; border-radius: 12px; text-align: center; box-shadow: 0 2px 4px rgba(0, 170, 91, 0.25);"
                    >
                      Buka Rincian Pesanan & Lisensi ↗
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer Information -->
          <tr>
            <td style="padding-top: 28px; border-top: 1px solid #f1f5f9; margin-top: 24px; font-size: 11px; color: #94a3b8; line-height: 1.6; text-align: center;">
              <p style="margin: 0 0 6px;">
                Email ini merupakan bukti pembayaran resmi yang sah dari <strong>MarketPointID</strong>.
              </p>
              <p style="margin: 0 0 10px;">
                Jika Anda memiliki pertanyaan mengenai pesanan ini, hubungi Layanan Pelanggan atau ajukan komplain melalui Pusat Resolusi.
              </p>
              <p style="margin: 0; font-size: 10px; color: #cbd5e1;">
                © ${new Date().getFullYear()} MarketPointID • Automated Billing Service • Mohon tidak membalas email ini secara langsung.
              </p>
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
 * Dispatches an official transaction invoice email to the recipient
 */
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
