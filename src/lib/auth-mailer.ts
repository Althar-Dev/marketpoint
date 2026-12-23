/**
 * MarketPointID Security & Authentication Email Templates
 * Full-width, flush-left, responsive HTML emails with Plus Jakarta Sans typography.
 * Clean typographic hierarchy & isolated 6-digit OTP element for Gmail Smart Cards.
 */

export interface VerificationEmailParams {
  code: string;
  email: string;
  type?: "change_password" | "add_email" | "verify_email";
  expiresMinutes?: number;
}

const FONT_STACK = `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`;
const MONO_STACK = `ui-monospace, 'SF Mono', Menlo, Monaco, Consolas, 'Liberation Mono', monospace`;

const EMAIL_HEAD_STYLES = `
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style type="text/css">
    @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
    body, table, td, p, a, h1, h2, span, div {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
      font-family: ${FONT_STACK};
    }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    @media only screen and (max-width: 600px) {
      .email-root { padding: 8px 4px 20px 4px !important; }
      .otp-code { font-size: 26px !important; letter-spacing: 4px !important; }
      .action-btn {
        display: block !important;
        width: 100% !important;
        margin-right: 0 !important;
        margin-bottom: 8px !important;
        text-align: center !important;
        box-sizing: border-box !important;
      }
      .detail-label, .detail-val {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
      }
      .detail-val { padding-top: 2px !important; padding-bottom: 10px !important; }
    }
  </style>`;

function renderEmailHeader(badgeText?: string): string {
  return `
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom: 1px solid #e2e8f0; margin-bottom: 24px;">
    <tr>
      <td style="padding: 0 0 14px 0; vertical-align: middle;">
        <table cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="vertical-align: middle; padding-right: 9px;">
              <img
                src="https://marketpoint.id/assets/img/logo.png"
                alt="MarketPointID"
                width="26"
                height="26"
                style="display: block; width: 26px; height: 26px; object-fit: contain;"
              />
            </td>
            <td style="vertical-align: middle;">
              <span style="font-family: ${FONT_STACK}; font-size: 16px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em;">
                MarketPoint<span style="color: #00AA5B;">ID</span>
              </span>
            </td>
          </tr>
        </table>
      </td>
      ${
        badgeText
          ? `<td align="right" style="padding: 0 0 14px 0; vertical-align: middle;">
              <span style="display: inline-block; padding: 4px 10px; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 999px; font-size: 11px; font-weight: 700; color: #059669; letter-spacing: 0.01em;">
                ${badgeText}
              </span>
            </td>`
          : ""
      }
    </tr>
  </table>`;
}

function renderEmailFooter(year: number): string {
  return `
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 32px; border-top: 1px solid #e2e8f0;">
    <tr>
      <td style="padding-top: 16px; font-size: 12px; color: #64748b; line-height: 1.65;">
        <div style="margin-bottom: 4px;">
          Email ini dikirim secara otomatis oleh sistem keamanan <strong style="color: #0f172a;">MarketPointID</strong>. Mohon tidak membalas email ini.
        </div>
        <div style="font-size: 11.5px; color: #94a3b8;">
          © ${year} MarketPointID • <a href="https://marketpoint.id" style="color: #00AA5B; text-decoration: none; font-weight: 600;">marketpoint.id</a> • <a href="https://marketpoint.id/support" style="color: #64748b; text-decoration: none;">Pusat Bantuan</a>
        </div>
      </td>
    </tr>
  </table>`;
}

export function renderVerificationCodeEmailHtml({
  code,
  email,
  type = "change_password",
  expiresMinutes = 10,
}: VerificationEmailParams): string {
  const isAddEmail = type === "add_email" || type === "verify_email";
  const heading = isAddEmail
    ? "Verifikasi Alamat Email"
    : "Verifikasi Ubah Kata Sandi";
  const actionText = isAddEmail
    ? "menghubungkan alamat email ke akun Anda"
    : "mengubah kata sandi akun Anda";
  const cleanCode = String(code).trim();
  const now = new Date();

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Kode keamanan MarketPointID Anda: ${cleanCode}</title>
  ${EMAIL_HEAD_STYLES}
</head>
<body style="margin: 0; padding: 0; width: 100% !important; background-color: #ffffff; font-family: ${FONT_STACK}; color: #0f172a; line-height: 1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #ffffff;">
    <tr>
      <td class="email-root" align="left" style="padding: 4px 0 24px 0; text-align: left;">
        ${renderEmailHeader("Kode Keamanan")}

        <h1 style="margin: 0 0 10px 0; font-size: 19px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; line-height: 1.35;">
          ${heading}
        </h1>

        <p style="margin: 0 0 20px 0; font-size: 14px; color: #334155; line-height: 1.65;">
          Kami menerima permintaan pada akun <strong>MarketPointID</strong> Anda (<span style="color: #0f172a; font-weight: 600;">${email}</span>) untuk <strong>${actionText}</strong>. Gunakan kode verifikasi berikut:
        </p>

        <!-- Clean Left-Accented OTP Block (1-click select, contiguous 6 digits) -->
        <table cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0 22px 0;">
          <tr>
            <td style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #00AA5B; border-radius: 8px; padding: 14px 24px;">
              <strong class="otp-code" style="display: block; font-family: ${MONO_STACK}; font-size: 30px; font-weight: 800; letter-spacing: 5px; color: #0f172a; line-height: 1.15; user-select: all; -webkit-user-select: all;">${cleanCode}</strong>
            </td>
          </tr>
        </table>

        <p style="margin: 0 0 10px 0; font-size: 13.5px; color: #334155; line-height: 1.65;">
          Kode ini berlaku selama <strong style="color: #0f172a;">${expiresMinutes} menit</strong>. Jika Anda tidak merasa melakukan permintaan ini, Anda dapat mengabaikan email ini dengan aman.
        </p>

        <p style="margin: 0; font-size: 12.5px; color: #64748b; line-height: 1.6;">
          Demi keamanan akun Anda, jangan pernah membagikan kode verifikasi ini kepada siapa pun.
        </p>

        ${renderEmailFooter(now.getFullYear())}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface NewDeviceAlertEmailParams {
  email: string;
  displayName?: string;
  deviceName: string;
  browser: string;
  os: string;
  deviceType?: "desktop" | "mobile" | "tablet";
  location: string;
  ipAddress?: string;
  loginTime?: string;
}

export function renderNewDeviceAlertEmailHtml({
  displayName = "Pengguna",
  deviceName,
  browser,
  os,
  location,
  ipAddress,
  loginTime,
}: NewDeviceAlertEmailParams): string {
  const now = new Date();
  const timeFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  });
  const dateFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const activityTimeStr =
    loginTime || `${dateFormatter.format(now)}, ${timeFormatter.format(now)} WIB`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login di Perangkat Baru Terdeteksi - MarketPointID</title>
  ${EMAIL_HEAD_STYLES}
</head>
<body style="margin: 0; padding: 0; width: 100% !important; background-color: #ffffff; font-family: ${FONT_STACK}; color: #0f172a; line-height: 1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #ffffff;">
    <tr>
      <td class="email-root" align="left" style="padding: 4px 0 24px 0; text-align: left;">
        ${renderEmailHeader("Notifikasi Keamanan")}

        <h1 style="margin: 0 0 10px 0; font-size: 19px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; line-height: 1.35;">
          Login di Perangkat Baru Terdeteksi
        </h1>

        <p style="margin: 0 0 18px 0; font-size: 14px; color: #334155; line-height: 1.65;">
          Halo <strong style="color: #0f172a;">${displayName}</strong>, kami mendeteksi aktivitas login baru pada akun MarketPointID Anda dengan rincian berikut:
        </p>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; margin: 16px 0 20px 0; font-size: 13.5px;">
          <tr>
            <td class="detail-label" style="padding: 10px 0; color: #64748b; width: 180px; border-bottom: 1px solid #f1f5f9;">Perangkat</td>
            <td class="detail-val" style="padding: 10px 0; color: #0f172a; font-weight: 600; border-bottom: 1px solid #f1f5f9;">${deviceName}</td>
          </tr>
          <tr>
            <td class="detail-label" style="padding: 10px 0; color: #64748b; border-bottom: 1px solid #f1f5f9;">Browser / Sistem</td>
            <td class="detail-val" style="padding: 10px 0; color: #0f172a; font-weight: 600; border-bottom: 1px solid #f1f5f9;">${browser} • ${os}</td>
          </tr>
          <tr>
            <td class="detail-label" style="padding: 10px 0; color: #64748b; border-bottom: 1px solid #f1f5f9;">Perkiraan Lokasi</td>
            <td class="detail-val" style="padding: 10px 0; color: #0f172a; font-weight: 600; border-bottom: 1px solid #f1f5f9;">${location}</td>
          </tr>
          ${
            ipAddress
              ? `<tr>
                  <td class="detail-label" style="padding: 10px 0; color: #64748b; border-bottom: 1px solid #f1f5f9;">Alamat IP</td>
                  <td class="detail-val" style="padding: 10px 0; color: #0f172a; font-weight: 600; font-family: ${MONO_STACK}; border-bottom: 1px solid #f1f5f9;">${ipAddress}</td>
                </tr>`
              : ""
          }
          <tr>
            <td class="detail-label" style="padding: 10px 0; color: #64748b;">Waktu Login</td>
            <td class="detail-val" style="padding: 10px 0; color: #0f172a; font-weight: 600;">${activityTimeStr}</td>
          </tr>
        </table>

        <p style="margin: 0 0 18px 0; font-size: 13.5px; color: #475569; line-height: 1.65;">
          Jika ini memang Anda, tidak ada tindakan yang perlu dilakukan. Namun jika Anda <strong style="color: #0f172a;">tidak mengenali</strong> aktivitas ini, segera amankan akun Anda:
        </p>

        <div style="margin: 16px 0 8px 0;">
          <a
            href="https://marketpoint.id/settings/devices"
            class="action-btn"
            style="display: inline-block; background-color: #dc2626; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; padding: 10px 20px; border-radius: 8px; margin-right: 8px;"
          >
            Kelola Perangkat
          </a>
          <a
            href="https://marketpoint.id/settings/security/change-password"
            class="action-btn"
            style="display: inline-block; background-color: #f1f5f9; color: #0f172a; font-size: 13px; font-weight: 700; text-decoration: none; padding: 10px 20px; border-radius: 8px;"
          >
            Ubah Kata Sandi
          </a>
        </div>

        ${renderEmailFooter(now.getFullYear())}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface SecurityAlertEmailParams {
  email: string;
  displayName?: string;
  eventType: "password_changed" | "pin_changed" | "phone_changed";
  newValue?: string;
  changeTime?: string;
}

export function renderSecurityAlertEmailHtml({
  email,
  displayName = "Pengguna",
  eventType,
  newValue,
  changeTime,
}: SecurityAlertEmailParams): string {
  const now = new Date();
  const timeFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  });
  const dateFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const activityTimeStr =
    changeTime || `${dateFormatter.format(now)}, ${timeFormatter.format(now)} WIB`;

  let title = "Pemberitahuan Keamanan Akun";
  let mainDesc = "";
  let detailVal = "";
  let actionLink = "https://marketpoint.id/settings/security";
  let actionText = "Periksa Keamanan Akun";

  if (eventType === "password_changed") {
    title = "Kata Sandi Berhasil Diperbarui";
    mainDesc = `kata sandi untuk akun MarketPointID Anda (<strong>${email}</strong>) telah berhasil diperbarui. Jika Anda yang melakukan perubahan ini, Anda dapat mengabaikan email ini.`;
    detailVal = "Pembaruan Kata Sandi Akun";
    actionLink = "https://marketpoint.id/settings/security/change-password";
    actionText = "Amankan Kata Sandi";
  } else if (eventType === "pin_changed") {
    title = "PIN Transaksi Berhasil Diperbarui";
    mainDesc = `PIN 6 digit keamanan transaksi untuk akun MarketPointID Anda (<strong>${email}</strong>) telah diperbarui.`;
    detailVal = "Pengaturan PIN Transaksi";
    actionLink = "https://marketpoint.id/settings/security";
    actionText = "Pengaturan Keamanan";
  } else if (eventType === "phone_changed") {
    title = "Nomor Handphone Berhasil Diperbarui";
    mainDesc = `nomor handphone yang terhubung ke akun MarketPointID Anda (<strong>${email}</strong>) telah diperbarui menjadi <strong>${newValue || "nomor baru"}</strong>.`;
    detailVal = "Pembaruan Nomor Handphone";
    actionLink = "https://marketpoint.id/settings/profile";
    actionText = "Lihat Profil Akun";
  }

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} - MarketPointID</title>
  ${EMAIL_HEAD_STYLES}
</head>
<body style="margin: 0; padding: 0; width: 100% !important; background-color: #ffffff; font-family: ${FONT_STACK}; color: #0f172a; line-height: 1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #ffffff;">
    <tr>
      <td class="email-root" align="left" style="padding: 4px 0 24px 0; text-align: left;">
        ${renderEmailHeader("Keamanan Akun")}

        <h1 style="margin: 0 0 10px 0; font-size: 19px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; line-height: 1.35;">
          ${title}
        </h1>

        <p style="margin: 0 0 18px 0; font-size: 14px; color: #334155; line-height: 1.65;">
          Halo <strong style="color: #0f172a;">${displayName}</strong>, ${mainDesc}
        </p>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; margin: 16px 0 20px 0; font-size: 13.5px;">
          <tr>
            <td class="detail-label" style="padding: 10px 0; color: #64748b; width: 180px; border-bottom: 1px solid #f1f5f9;">Jenis Aktivitas</td>
            <td class="detail-val" style="padding: 10px 0; color: #0f172a; font-weight: 600; border-bottom: 1px solid #f1f5f9;">${detailVal}</td>
          </tr>
          <tr>
            <td class="detail-label" style="padding: 10px 0; color: #64748b; border-bottom: 1px solid #f1f5f9;">Akun Email</td>
            <td class="detail-val" style="padding: 10px 0; color: #0f172a; font-weight: 600; word-break: break-all; border-bottom: 1px solid #f1f5f9;">${email}</td>
          </tr>
          <tr>
            <td class="detail-label" style="padding: 10px 0; color: #64748b;">Waktu Perubahan</td>
            <td class="detail-val" style="padding: 10px 0; color: #0f172a; font-weight: 600;">${activityTimeStr}</td>
          </tr>
        </table>

        <p style="margin: 0 0 18px 0; font-size: 13px; color: #b91c1c; line-height: 1.6;">
          <strong>Bukan Anda yang melakukan perubahan ini?</strong> Segera ubah kata sandi dan amankan sesi perangkat akun Anda.
        </p>

        <div style="margin: 14px 0 8px 0;">
          <a
            href="${actionLink}"
            class="action-btn"
            style="display: inline-block; background-color: #00AA5B; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; padding: 10px 20px; border-radius: 8px;"
          >
            ${actionText}
          </a>
        </div>

        ${renderEmailFooter(now.getFullYear())}
      </td>
    </tr>
  </table>
</body>
</html>`;
}
