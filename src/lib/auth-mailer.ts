/**
 * MarketPointID Security & Authentication Email Templates
 * Full-width, flush-left, responsive HTML emails (no narrow centered card wrapper).
 * Structured so Gmail's OTP Smart Summary Card ("Code Requested / Copy code")
 * and mobile OS autofill recognize the 6-digit verification code cleanly.
 */

export interface VerificationEmailParams {
  code: string;
  email: string;
  type?: "change_password" | "add_email" | "verify_email";
  expiresMinutes?: number;
}

function renderEmailHeader(badgeText?: string): string {
  return `
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom: 1px solid #eef2f6; margin-bottom: 22px;">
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
      ${
        badgeText
          ? `<td align="right" style="padding: 0 0 14px 0; vertical-align: middle;">
              <span style="display: inline-block; padding: 3px 10px; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 999px; font-size: 10px; font-weight: 700; color: #059669; letter-spacing: 0.03em;">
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
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 28px; border-top: 1px solid #eef2f6;">
    <tr>
      <td style="padding-top: 14px; font-size: 11.5px; color: #94a3b8; line-height: 1.6;">
        Email otomatis dari <strong>MarketPointID</strong> (<a href="https://marketpoint.id" style="color: #00AA5B; text-decoration: none;">marketpoint.id</a>) • Mohon tidak membalas email ini.<br/>
        © ${year} MarketPointID. Seluruh hak cipta dilindungi undang-undang.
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
  <style type="text/css">
    body, table, td, p, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    @media only screen and (max-width: 600px) {
      .email-root { padding: 12px 12px 24px 12px !important; }
      .otp-code { font-size: 24px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; width: 100% !important; background-color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #ffffff;">
    <tr>
      <td class="email-root" align="left" style="padding: 12px 16px 28px 16px; text-align: left;">
        ${renderEmailHeader()}

        <p style="margin: 0 0 16px 0; font-size: 14px; color: #334155; line-height: 1.65;">
          Kami menerima permintaan pada akun <strong>MarketPointID</strong> Anda (<span style="color: #0f172a; font-weight: 600;">${email}</span>) untuk <strong>${actionText}</strong>. Gunakan kode verifikasi ini:
        </p>

        <p class="otp-code" style="margin: 18px 0 20px 0; font-family: ui-monospace, 'SF Mono', Menlo, Monaco, Consolas, monospace; font-size: 26px; font-weight: 800; letter-spacing: 2px; color: #0f172a; line-height: 1.2;">${cleanCode}</p>

        <p style="margin: 0 0 10px 0; font-size: 13.5px; color: #475569; line-height: 1.6;">
          Kode ini berlaku selama <strong style="color: #0f172a;">${expiresMinutes} menit</strong>. Jika Anda tidak merasa melakukan permintaan ini, Anda dapat mengabaikan email ini dengan aman.
        </p>

        <p style="margin: 0; font-size: 12.5px; color: #64748b; line-height: 1.6;">
          Demi keamanan akun Anda, jangan pernah membagikan kode ini kepada siapa pun termasuk pihak yang mengaku dari MarketPointID.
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
  <style type="text/css">
    body, table, td, p, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    @media only screen and (max-width: 600px) {
      .email-root { padding: 12px 12px 24px 12px !important; }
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
      .detail-val { padding-top: 2px !important; padding-bottom: 8px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; width: 100% !important; background-color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #ffffff;">
    <tr>
      <td class="email-root" align="left" style="padding: 12px 16px 28px 16px; text-align: left;">
        ${renderEmailHeader("Notifikasi Keamanan")}

        <h1 style="margin: 0 0 10px 0; font-size: 17px; font-weight: 700; color: #0f172a; line-height: 1.4;">
          Login di Perangkat Baru Terdeteksi
        </h1>

        <p style="margin: 0 0 16px 0; font-size: 14px; color: #334155; line-height: 1.65;">
          Halo <strong>${displayName}</strong>, kami mendeteksi aktivitas login baru pada akun MarketPointID Anda dengan rincian berikut:
        </p>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top: 1px solid #eef2f6; border-bottom: 1px solid #eef2f6; margin: 14px 0 18px 0; font-size: 13px;">
          <tr>
            <td class="detail-label" style="padding: 9px 0; color: #64748b; width: 180px; border-bottom: 1px solid #f8fafc;">Perangkat</td>
            <td class="detail-val" style="padding: 9px 0; color: #0f172a; font-weight: 600; border-bottom: 1px solid #f8fafc;">${deviceName}</td>
          </tr>
          <tr>
            <td class="detail-label" style="padding: 9px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Browser / Sistem</td>
            <td class="detail-val" style="padding: 9px 0; color: #0f172a; font-weight: 600; border-bottom: 1px solid #f8fafc;">${browser} • ${os}</td>
          </tr>
          <tr>
            <td class="detail-label" style="padding: 9px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Perkiraan Lokasi</td>
            <td class="detail-val" style="padding: 9px 0; color: #0f172a; font-weight: 600; border-bottom: 1px solid #f8fafc;">${location}</td>
          </tr>
          ${
            ipAddress
              ? `<tr>
                  <td class="detail-label" style="padding: 9px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Alamat IP</td>
                  <td class="detail-val" style="padding: 9px 0; color: #0f172a; font-weight: 600; font-family: ui-monospace, Menlo, Consolas, monospace; border-bottom: 1px solid #f8fafc;">${ipAddress}</td>
                </tr>`
              : ""
          }
          <tr>
            <td class="detail-label" style="padding: 9px 0; color: #64748b;">Waktu Login</td>
            <td class="detail-val" style="padding: 9px 0; color: #0f172a; font-weight: 600;">${activityTimeStr}</td>
          </tr>
        </table>

        <p style="margin: 0 0 16px 0; font-size: 13.5px; color: #475569; line-height: 1.6;">
          Jika ini memang Anda, tidak ada tindakan yang perlu dilakukan. Namun jika Anda <strong>tidak mengenali</strong> aktivitas ini, segera amankan akun Anda:
        </p>

        <div style="margin: 16px 0 8px 0;">
          <a
            href="https://marketpoint.id/settings/devices"
            class="action-btn"
            style="display: inline-block; background-color: #dc2626; color: #ffffff; font-size: 13px; font-weight: 600; text-decoration: none; padding: 9px 18px; border-radius: 8px; margin-right: 8px;"
          >
            Kelola Perangkat
          </a>
          <a
            href="https://marketpoint.id/settings/security/change-password"
            class="action-btn"
            style="display: inline-block; background-color: #f1f5f9; color: #0f172a; font-size: 13px; font-weight: 600; text-decoration: none; padding: 9px 18px; border-radius: 8px;"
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
    mainDesc = `Kata sandi untuk akun MarketPointID Anda (<strong>${email}</strong>) telah berhasil diperbarui. Jika Anda yang melakukan perubahan ini, Anda dapat mengabaikan email ini.`;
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
    mainDesc = `Nomor handphone yang terhubung ke akun MarketPointID Anda (<strong>${email}</strong>) telah diperbarui menjadi <strong>${newValue || "nomor baru"}</strong>.`;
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
  <style type="text/css">
    body, table, td, p, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    @media only screen and (max-width: 600px) {
      .email-root { padding: 12px 12px 24px 12px !important; }
      .action-btn {
        display: block !important;
        width: 100% !important;
        text-align: center !important;
        box-sizing: border-box !important;
      }
      .detail-label, .detail-val {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
      }
      .detail-val { padding-top: 2px !important; padding-bottom: 8px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; width: 100% !important; background-color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #ffffff;">
    <tr>
      <td class="email-root" align="left" style="padding: 12px 16px 28px 16px; text-align: left;">
        ${renderEmailHeader("Keamanan Akun")}

        <h1 style="margin: 0 0 10px 0; font-size: 17px; font-weight: 700; color: #0f172a; line-height: 1.4;">
          ${title}
        </h1>

        <p style="margin: 0 0 16px 0; font-size: 14px; color: #334155; line-height: 1.65;">
          Halo <strong>${displayName}</strong>, ${mainDesc}
        </p>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top: 1px solid #eef2f6; border-bottom: 1px solid #eef2f6; margin: 14px 0 18px 0; font-size: 13px;">
          <tr>
            <td class="detail-label" style="padding: 9px 0; color: #64748b; width: 180px; border-bottom: 1px solid #f8fafc;">Jenis Aktivitas</td>
            <td class="detail-val" style="padding: 9px 0; color: #0f172a; font-weight: 600; border-bottom: 1px solid #f8fafc;">${detailVal}</td>
          </tr>
          <tr>
            <td class="detail-label" style="padding: 9px 0; color: #64748b; border-bottom: 1px solid #f8fafc;">Akun Email</td>
            <td class="detail-val" style="padding: 9px 0; color: #0f172a; font-weight: 600; word-break: break-all; border-bottom: 1px solid #f8fafc;">${email}</td>
          </tr>
          <tr>
            <td class="detail-label" style="padding: 9px 0; color: #64748b;">Waktu Perubahan</td>
            <td class="detail-val" style="padding: 9px 0; color: #0f172a; font-weight: 600;">${activityTimeStr}</td>
          </tr>
        </table>

        <p style="margin: 0 0 16px 0; font-size: 13px; color: #b91c1c; line-height: 1.6;">
          <strong>Bukan Anda yang melakukan perubahan ini?</strong> Segera ubah kata sandi dan amankan sesi perangkat akun Anda.
        </p>

        <div style="margin: 14px 0 8px 0;">
          <a
            href="${actionLink}"
            class="action-btn"
            style="display: inline-block; background-color: #00AA5B; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; padding: 9px 18px; border-radius: 8px;"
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
