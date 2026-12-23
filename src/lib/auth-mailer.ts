/**
 * MarketPointID Security & Authentication Email Templates
 * Modern, centered card transactional HTML emails with Plus Jakarta Sans typography,
 * generous whitespace, crisp detail boxes, and isolated 6-digit OTP element.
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
      .email-card-body { padding: 20px 18px 22px 18px !important; }
      .email-card-header { padding: 16px 18px !important; }
      .email-card-footer { padding: 16px 18px 20px 18px !important; }
      .otp-code { font-size: 28px !important; letter-spacing: 6px !important; }
      .action-btn {
        display: block !important;
        width: 100% !important;
        margin-right: 0 !important;
        margin-bottom: 10px !important;
        text-align: center !important;
        box-sizing: border-box !important;
      }
      .detail-box { padding: 4px 14px !important; }
      .detail-label { font-size: 12px !important; padding-right: 10px !important; }
      .detail-val { font-size: 12.5px !important; }
    }
  </style>`;

function renderEmailShell({
  title,
  badgeText,
  badgeTone = "green",
  bodyHtml,
  year,
}: {
  title: string;
  badgeText: string;
  badgeTone?: "green" | "amber" | "red";
  bodyHtml: string;
  year: number;
}): string {
  const badgeStyle =
    badgeTone === "red"
      ? "background-color: #fef2f2; border: 1px solid #fecaca; color: #dc2626;"
      : badgeTone === "amber"
        ? "background-color: #fffbeb; border: 1px solid #fde68a; color: #d97706;"
        : "background-color: #ecfdf5; border: 1px solid #a7f3d0; color: #059669;";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  ${EMAIL_HEAD_STYLES}
</head>
<body style="margin: 0; padding: 0; width: 100% !important; background-color: #ffffff; font-family: ${FONT_STACK}; color: #111827; line-height: 1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden; border-collapse: separate;">
    <!-- Top Brand Accent Bar -->
    <tr>
      <td style="height: 4px; background-color: #00AA5B; font-size: 0; line-height: 0;">&nbsp;</td>
    </tr>

    <!-- Brand Header -->
    <tr>
      <td class="email-card-header" style="padding: 20px 28px; border-bottom: 1px solid #f1f5f9;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="vertical-align: middle;">
              <table cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align: middle; padding-right: 10px;">
                    <img
                      src="https://marketpoint.id/assets/img/logo.png"
                      alt="MarketPointID"
                      width="28"
                      height="28"
                      style="display: block; width: 28px; height: 28px; object-fit: contain;"
                    />
                  </td>
                  <td style="vertical-align: middle;">
                    <span style="font-family: ${FONT_STACK}; font-size: 16px; font-weight: 800; color: #111827; letter-spacing: -0.02em;">
                      MarketPoint<span style="color: #00AA5B;">ID</span>
                    </span>
                  </td>
                </tr>
              </table>
            </td>
            <td align="right" style="vertical-align: middle;">
              <span style="display: inline-block; padding: 4px 11px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.01em; ${badgeStyle}">
                ${badgeText}
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Main Body -->
    <tr>
      <td class="email-card-body" style="padding: 26px 28px 24px 28px; text-align: left;">
        ${bodyHtml}
      </td>
    </tr>

    <!-- Clean Inline Footer -->
    <tr>
      <td class="email-card-footer" style="padding: 18px 28px 22px 28px; border-top: 1px solid #f1f5f9; font-size: 11.5px; color: #6b7280; line-height: 1.65;">
        <div style="margin-bottom: 4px;">
          Email ini dikirim secara otomatis oleh sistem keamanan <strong style="color: #374151;">MarketPointID</strong>. Mohon tidak membalas email ini.
        </div>
        <div style="color: #9ca3af;">
          © ${year} MarketPointID ·
          <a href="https://marketpoint.id" style="color: #00AA5B; text-decoration: none; font-weight: 600;">marketpoint.id</a> ·
          <a href="https://marketpoint.id/support" style="color: #6b7280; text-decoration: none;">Pusat Bantuan</a>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderVerificationCodeEmailHtml({
  code,
  email,
  type = "change_password",
  expiresMinutes = 10,
}: VerificationEmailParams): string {
  const isAddEmail = type === "add_email" || type === "verify_email";
  const heading = isAddEmail
    ? "Verifikasi Alamat Email Anda"
    : "Verifikasi Ubah Kata Sandi";
  const actionText = isAddEmail
    ? "menghubungkan alamat email ke akun Anda"
    : "mengubah kata sandi akun Anda";
  const cleanCode = String(code).trim();
  const now = new Date();

  const bodyHtml = `
    <h1 style="margin: 0 0 10px 0; font-size: 20px; font-weight: 800; color: #111827; letter-spacing: -0.02em; line-height: 1.35;">
      ${heading}
    </h1>

    <p style="margin: 0 0 22px 0; font-size: 14px; color: #4b5563; line-height: 1.65;">
      Kami menerima permintaan pada akun <strong style="color: #111827;">MarketPointID</strong> (<span style="color: #111827; font-weight: 600;">${email}</span>) untuk <strong style="color: #111827;">${actionText}</strong>. Masukkan kode verifikasi berikut untuk melanjutkan:
    </p>

    <!-- Prominent OTP Box -->
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 22px 0;">
      <tr>
        <td align="center" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 22px 20px;">
          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin-bottom: 8px;">
            Kode Verifikasi 6 Digit
          </div>
          <strong class="otp-code" style="display: inline-block; font-family: ${MONO_STACK}; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #111827; line-height: 1.2; user-select: all; -webkit-user-select: all; padding-left: 8px;">${cleanCode}</strong>
          <div style="margin-top: 10px;">
            <span style="display: inline-block; font-size: 11px; font-weight: 600; color: #059669; background-color: #ecfdf5; border: 1px solid #a7f3d0; padding: 3px 10px; border-radius: 999px;">
              Berlaku ${expiresMinutes} menit
            </span>
          </div>
        </td>
      </tr>
    </table>

    <!-- Security Tip Callout -->
    <table width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="background-color: #f9fafb; border-left: 3px solid #00AA5B; border-radius: 0 8px 8px 0; padding: 12px 14px; font-size: 12.5px; color: #4b5563; line-height: 1.6;">
          <strong style="color: #111827;">Catatan Keamanan:</strong> Jangan pernah membagikan kode verifikasi ini kepada siapa pun, termasuk pihak yang mengatasnamakan MarketPointID. Jika Anda tidak merasa melakukan permintaan ini, abaikan email ini.
        </td>
      </tr>
    </table>
  `;

  return renderEmailShell({
    title: `Kode keamanan MarketPointID Anda: ${cleanCode}`,
    badgeText: "Kode Keamanan",
    badgeTone: "green",
    bodyHtml,
    year: now.getFullYear(),
  });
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

  const bodyHtml = `
    <h1 style="margin: 0 0 10px 0; font-size: 20px; font-weight: 800; color: #111827; letter-spacing: -0.02em; line-height: 1.35;">
      Login di Perangkat Baru Terdeteksi
    </h1>

    <p style="margin: 0 0 20px 0; font-size: 14px; color: #4b5563; line-height: 1.65;">
      Halo <strong style="color: #111827;">${displayName}</strong>, kami mendeteksi aktivitas login baru pada akun MarketPointID Anda dengan rincian sebagai berikut:
    </p>

    <!-- Rounded Detail Card -->
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; border-collapse: separate; margin: 0 0 20px 0; font-size: 13px;">
      <tr>
        <td style="background-color: #f3f4f6; padding: 9px 18px; border-bottom: 1px solid #e5e7eb; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #6b7280;">
          Rincian Login
        </td>
      </tr>
      <tr>
        <td class="detail-box" style="padding: 4px 18px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td class="detail-label" style="padding: 11px 12px 11px 0; color: #6b7280; vertical-align: top; white-space: nowrap; border-bottom: 1px solid #e5e7eb;">Perangkat</td>
              <td class="detail-val" align="right" style="padding: 11px 0; color: #111827; font-weight: 600; vertical-align: top; word-break: break-word; border-bottom: 1px solid #e5e7eb;">${deviceName}</td>
            </tr>
            <tr>
              <td class="detail-label" style="padding: 11px 12px 11px 0; color: #6b7280; vertical-align: top; white-space: nowrap; border-bottom: 1px solid #e5e7eb;">Browser / Sistem</td>
              <td class="detail-val" align="right" style="padding: 11px 0; color: #111827; font-weight: 600; vertical-align: top; word-break: break-word; border-bottom: 1px solid #e5e7eb;">${browser} · ${os}</td>
            </tr>
            <tr>
              <td class="detail-label" style="padding: 11px 12px 11px 0; color: #6b7280; vertical-align: top; white-space: nowrap; border-bottom: 1px solid #e5e7eb;">Perkiraan Lokasi</td>
              <td class="detail-val" align="right" style="padding: 11px 0; color: #111827; font-weight: 600; vertical-align: top; word-break: break-word; border-bottom: 1px solid #e5e7eb;">${location}</td>
            </tr>
            ${
              ipAddress
                ? `<tr>
                    <td class="detail-label" style="padding: 11px 12px 11px 0; color: #6b7280; vertical-align: top; white-space: nowrap; border-bottom: 1px solid #e5e7eb;">Alamat IP</td>
                    <td class="detail-val" align="right" style="padding: 11px 0; color: #111827; font-weight: 600; font-family: ${MONO_STACK}; vertical-align: top; word-break: break-all; border-bottom: 1px solid #e5e7eb;">${ipAddress}</td>
                  </tr>`
                : ""
            }
            <tr>
              <td class="detail-label" style="padding: 11px 12px 11px 0; color: #6b7280; vertical-align: top; white-space: nowrap;">Waktu Login</td>
              <td class="detail-val" align="right" style="padding: 11px 0; color: #111827; font-weight: 600; vertical-align: top;">${activityTimeStr}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Alert Callout -->
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 22px 0;">
      <tr>
        <td style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 12px 14px; font-size: 12.5px; color: #991b1b; line-height: 1.6;">
          Jika ini memang Anda, tidak ada tindakan yang perlu dilakukan. Namun jika Anda <strong>tidak mengenali aktivitas ini</strong>, segera keluarkan perangkat dan ubah kata sandi Anda.
        </td>
      </tr>
    </table>

    <div>
      <a
        href="https://marketpoint.id/settings/devices"
        class="action-btn"
        style="display: inline-block; background-color: #dc2626; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; padding: 11px 20px; border-radius: 10px; margin-right: 8px;"
      >
        Kelola Perangkat
      </a>
      <a
        href="https://marketpoint.id/settings/security/change-password"
        class="action-btn"
        style="display: inline-block; background-color: #f3f4f6; color: #111827; border: 1px solid #e5e7eb; font-size: 13px; font-weight: 700; text-decoration: none; padding: 10px 20px; border-radius: 10px;"
      >
        Ubah Kata Sandi
      </a>
    </div>
  `;

  return renderEmailShell({
    title: "Login di Perangkat Baru Terdeteksi - MarketPointID",
    badgeText: "Peringatan Login",
    badgeTone: "amber",
    bodyHtml,
    year: now.getFullYear(),
  });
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
    mainDesc = `kata sandi untuk akun MarketPointID Anda (<strong style="color: #111827;">${email}</strong>) telah berhasil diperbarui. Jika Anda yang melakukan perubahan ini, Anda dapat mengabaikan email ini.`;
    detailVal = "Pembaruan Kata Sandi Akun";
    actionLink = "https://marketpoint.id/settings/security/change-password";
    actionText = "Amankan Kata Sandi";
  } else if (eventType === "pin_changed") {
    title = "PIN Transaksi Berhasil Diperbarui";
    mainDesc = `PIN 6 digit keamanan transaksi untuk akun MarketPointID Anda (<strong style="color: #111827;">${email}</strong>) telah berhasil diperbarui.`;
    detailVal = "Pengaturan PIN Transaksi";
    actionLink = "https://marketpoint.id/settings/security";
    actionText = "Pengaturan Keamanan";
  } else if (eventType === "phone_changed") {
    title = "Nomor Handphone Berhasil Diperbarui";
    mainDesc = `nomor handphone yang terhubung ke akun MarketPointID Anda (<strong style="color: #111827;">${email}</strong>) telah diperbarui menjadi <strong style="color: #111827;">${newValue || "nomor baru"}</strong>.`;
    detailVal = "Pembaruan Nomor Handphone";
    actionLink = "https://marketpoint.id/settings/profile";
    actionText = "Lihat Profil Akun";
  }

  const bodyHtml = `
    <h1 style="margin: 0 0 10px 0; font-size: 20px; font-weight: 800; color: #111827; letter-spacing: -0.02em; line-height: 1.35;">
      ${title}
    </h1>

    <p style="margin: 0 0 20px 0; font-size: 14px; color: #4b5563; line-height: 1.65;">
      Halo <strong style="color: #111827;">${displayName}</strong>, ${mainDesc}
    </p>

    <!-- Rounded Detail Card -->
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; border-collapse: separate; margin: 0 0 20px 0; font-size: 13px;">
      <tr>
        <td style="background-color: #f3f4f6; padding: 9px 18px; border-bottom: 1px solid #e5e7eb; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #6b7280;">
          Rincian Aktivitas
        </td>
      </tr>
      <tr>
        <td class="detail-box" style="padding: 4px 18px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td class="detail-label" style="padding: 11px 12px 11px 0; color: #6b7280; vertical-align: top; white-space: nowrap; border-bottom: 1px solid #e5e7eb;">Jenis Aktivitas</td>
              <td class="detail-val" align="right" style="padding: 11px 0; color: #111827; font-weight: 600; vertical-align: top; word-break: break-word; border-bottom: 1px solid #e5e7eb;">${detailVal}</td>
            </tr>
            <tr>
              <td class="detail-label" style="padding: 11px 12px 11px 0; color: #6b7280; vertical-align: top; white-space: nowrap; border-bottom: 1px solid #e5e7eb;">Akun Email</td>
              <td class="detail-val" align="right" style="padding: 11px 0; color: #111827; font-weight: 600; vertical-align: top; word-break: break-all; border-bottom: 1px solid #e5e7eb;">${email}</td>
            </tr>
            <tr>
              <td class="detail-label" style="padding: 11px 12px 11px 0; color: #6b7280; vertical-align: top; white-space: nowrap;">Waktu Perubahan</td>
              <td class="detail-val" align="right" style="padding: 11px 0; color: #111827; font-weight: 600; vertical-align: top;">${activityTimeStr}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Warning Callout -->
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 22px 0;">
      <tr>
        <td style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 12px 14px; font-size: 12.5px; color: #991b1b; line-height: 1.6;">
          <strong>Bukan Anda yang melakukan perubahan ini?</strong> Segera ubah kata sandi dan amankan sesi perangkat akun Anda.
        </td>
      </tr>
    </table>

    <div>
      <a
        href="${actionLink}"
        class="action-btn"
        style="display: inline-block; background-color: #00AA5B; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; padding: 11px 22px; border-radius: 10px;"
      >
        ${actionText}
      </a>
    </div>
  `;

  return renderEmailShell({
    title: `${title} - MarketPointID`,
    badgeText: "Keamanan Akun",
    badgeTone: "green",
    bodyHtml,
    year: now.getFullYear(),
  });
}
