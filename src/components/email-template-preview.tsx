"use client";

import { useState, useMemo } from "react";
import {
  renderVerificationCodeEmailHtml,
  renderNewDeviceAlertEmailHtml,
  renderSecurityAlertEmailHtml,
} from "@/lib/auth-mailer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Smartphone,
  Monitor,
  Moon,
  Sun,
  Send,
  Loader2,
  CheckCircle2,
  Shield,
  KeyRound,
  Laptop,
  Lock,
  Phone,
  RefreshCw,
  ExternalLink,
  Mail,
  Copy,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

type TemplateType =
  | "otp_add_email"
  | "otp_change_password"
  | "new_device"
  | "password_changed"
  | "pin_changed"
  | "phone_changed";

export function EmailTemplatePreview() {
  const { toast } = useToast();

  // Template State
  const [template, setTemplate] = useState<TemplateType>("otp_add_email");
  const [deviceMode, setDeviceMode] = useState<"mobile" | "desktop">("desktop");
  const [previewBg, setPreviewBg] = useState<"light" | "dark">("light");

  // Customizable Props
  const [email, setEmail] = useState("althar.dev@gmail.com");
  const [otpCode, setOtpCode] = useState("249826");
  const [displayName, setDisplayName] = useState("Althar");
  const [deviceName, setDeviceName] = useState("Chrome on Windows 11");
  const [browser, setBrowser] = useState("Chrome 128.0");
  const [os, setOs] = useState("Windows 11");
  const [location, setLocation] = useState("Jakarta, Indonesia");
  const [ipAddress, setIpAddress] = useState("103.145.22.84");
  const [newPhone, setNewPhone] = useState("0812-3456-7890");

  // Test Send State
  const [testEmailRecipient, setTestEmailRecipient] = useState(email);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);

  // Compute rendered HTML
  const renderedHtml = useMemo(() => {
    switch (template) {
      case "otp_add_email":
        return renderVerificationCodeEmailHtml({
          code: otpCode || "249826",
          email: email || "althar.dev@gmail.com",
          type: "add_email",
          expiresMinutes: 10,
        });

      case "otp_change_password":
        return renderVerificationCodeEmailHtml({
          code: otpCode || "249826",
          email: email || "althar.dev@gmail.com",
          type: "change_password",
          expiresMinutes: 10,
        });

      case "new_device":
        return renderNewDeviceAlertEmailHtml({
          email: email || "althar.dev@gmail.com",
          displayName: displayName || "Pengguna",
          deviceName: deviceName || "Chrome on Windows",
          browser: browser || "Chrome",
          os: os || "Windows",
          location: location || "Jakarta, Indonesia",
          ipAddress: ipAddress || "103.145.22.84",
          deviceType: "desktop",
        });

      case "password_changed":
        return renderSecurityAlertEmailHtml({
          email: email || "althar.dev@gmail.com",
          displayName: displayName || "Pengguna",
          eventType: "password_changed",
        });

      case "pin_changed":
        return renderSecurityAlertEmailHtml({
          email: email || "althar.dev@gmail.com",
          displayName: displayName || "Pengguna",
          eventType: "pin_changed",
        });

      case "phone_changed":
        return renderSecurityAlertEmailHtml({
          email: email || "althar.dev@gmail.com",
          displayName: displayName || "Pengguna",
          eventType: "phone_changed",
          newValue: newPhone || "0812-3456-7890",
        });

      default:
        return "";
    }
  }, [
    template,
    email,
    otpCode,
    displayName,
    deviceName,
    browser,
    os,
    location,
    ipAddress,
    newPhone,
  ]);

  const handleCopyHtml = () => {
    navigator.clipboard.writeText(renderedHtml);
    setCopiedHtml(true);
    setTimeout(() => setCopiedHtml(false), 2000);
    toast({
      title: "HTML Berhasil Disalin",
      description: "Kode HTML template email telah disalin ke clipboard.",
    });
  };

  const handleSendTestEmail = async () => {
    const targetEmail = testEmailRecipient.trim().toLowerCase();
    if (!targetEmail) {
      toast({
        variant: "destructive",
        title: "Alamat Email Diperlukan",
        description: "Masukkan alamat email penerima untuk mengirimkan tes.",
      });
      return;
    }

    setIsSendingTest(true);
    try {
      let endpoint = "/api/auth/send-verification-code";
      let payload: any = { email: targetEmail, type: "add_email" };

      if (template === "otp_change_password") {
        endpoint = "/api/auth/send-verification-code";
        payload = { email: targetEmail, type: "change_password" };
      } else if (template === "new_device") {
        endpoint = "/api/auth/send-new-device-alert";
        payload = {
          email: targetEmail,
          displayName,
          deviceName,
          browser,
          os,
          deviceType: "desktop",
          location,
          ipAddress,
        };
      } else if (
        template === "password_changed" ||
        template === "pin_changed" ||
        template === "phone_changed"
      ) {
        endpoint = "/api/auth/send-security-alert";
        payload = {
          email: targetEmail,
          displayName,
          eventType: template,
          newValue: template === "phone_changed" ? newPhone : undefined,
        };
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal mengirimkan email tes.");
      }

      toast({
        title: "Email Tes Terkirim!",
        description: `Template berhasil dikirimkan ke ${targetEmail}. Silakan periksa inbox Anda.`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mengirim",
        description: err.message || "Terjadi gangguan saat mengirimkan email tes.",
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  const templateList = [
    {
      id: "otp_add_email" as TemplateType,
      label: "OTP: Penambahan Email",
      category: "Verifikasi",
      icon: Mail,
      badge: "OTP",
    },
    {
      id: "otp_change_password" as TemplateType,
      label: "OTP: Ubah Kata Sandi",
      category: "Verifikasi",
      icon: KeyRound,
      badge: "OTP",
    },
    {
      id: "new_device" as TemplateType,
      label: "Notifikasi Login Perangkat Baru",
      category: "Keamanan",
      icon: Laptop,
      badge: "Alert",
    },
    {
      id: "password_changed" as TemplateType,
      label: "Kata Sandi Berhasil Diperbarui",
      category: "Keamanan",
      icon: Lock,
      badge: "Keamanan",
    },
    {
      id: "pin_changed" as TemplateType,
      label: "PIN Transaksi Berhasil Diatur",
      category: "Keamanan",
      icon: Shield,
      badge: "Keamanan",
    },
    {
      id: "phone_changed" as TemplateType,
      label: "Nomor HP Berhasil Diperbarui",
      category: "Keamanan",
      icon: Phone,
      badge: "Keamanan",
    },
  ];

  return (
    <div className="flex flex-col h-full bg-transparent font-body overflow-hidden">
      {/* Top Header Bar */}
      <div className="h-14 px-4 sm:px-5 bg-white dark:bg-[#0F0F0F] border-b border-border/70 dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/20 flex items-center justify-center shrink-0">
            <Mail className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-headline font-bold text-foreground tracking-tight flex items-center gap-2 truncate">
              Preview Template Email
              <span className="bg-[#00AA5B]/10 text-[#00AA5B] border border-[#00AA5B]/25 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                Live Studio
              </span>
            </h1>
            <p className="text-[11px] text-muted-foreground hidden sm:block truncate">
              Simulasi tampilan email autentikasi &amp; keamanan MarketPointID
            </p>
          </div>
        </div>

        {/* Viewport Toggles & Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Device Switcher */}
          <div className="inline-flex items-center p-0.5 rounded-xl bg-neutral-100 dark:bg-[#141414] border border-border/70 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={() => setDeviceMode("desktop")}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-xs font-semibold transition-all cursor-pointer",
                deviceMode === "desktop"
                  ? "bg-white dark:bg-[#0A0A0A] text-[#00AA5B] shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode("mobile")}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-xs font-semibold transition-all cursor-pointer",
                deviceMode === "mobile"
                  ? "bg-white dark:bg-[#0A0A0A] text-[#00AA5B] shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mobile</span>
            </button>
          </div>

          {/* Theme Canvas Switcher */}
          <div className="inline-flex items-center p-0.5 rounded-xl bg-neutral-100 dark:bg-[#141414] border border-border/70 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={() => setPreviewBg("light")}
              title="Latar Stage Terang"
              className={cn(
                "p-1.5 rounded-[9px] text-xs transition-all cursor-pointer",
                previewBg === "light"
                  ? "bg-white dark:bg-[#0A0A0A] text-[#00AA5B] shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPreviewBg("dark")}
              title="Latar Stage Gelap"
              className={cn(
                "p-1.5 rounded-[9px] text-xs transition-all cursor-pointer",
                previewBg === "dark"
                  ? "bg-white dark:bg-[#0A0A0A] text-[#00AA5B] shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyHtml}
            className="h-8 text-xs font-semibold rounded-xl border-border dark:border-white/10 bg-white dark:bg-[#141414] gap-1.5 hidden md:inline-flex cursor-pointer"
          >
            {copiedHtml ? <Check className="w-3.5 h-3.5 text-[#00AA5B]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedHtml ? "Tersalin" : "Salin HTML"}
          </Button>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
        {/* Left Side: Compact Template Selector & Customizer Panel */}
        <div className="w-full lg:w-[320px] xl:w-[340px] bg-white dark:bg-[#0F0F0F] border-b lg:border-b-0 lg:border-r border-border/70 dark:border-white/[0.08] shrink-0 flex flex-col min-h-0 max-h-[45vh] lg:max-h-none">
          <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/60 dark:divide-white/[0.06]">
            {/* Template Selection */}
            <div className="p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 px-1">
                Pilih Template
              </p>
              <div className="space-y-1">
                {templateList.map((item) => {
                  const Icon = item.icon;
                  const isActive = template === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTemplate(item.id)}
                      className={cn(
                        "w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between text-xs transition-all cursor-pointer border",
                        isActive
                          ? "bg-[#00AA5B]/12 text-[#00AA5B] border-[#00AA5B]/30 font-bold"
                          : "border-transparent hover:bg-neutral-100 dark:hover:bg-white/[0.05] text-foreground/80 font-medium"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <div
                          className={cn(
                            "w-7 h-7 rounded-lg flex items-center justify-center shrink-0",
                            isActive
                              ? "bg-[#00AA5B] text-white"
                              : "bg-neutral-100 dark:bg-[#1C1C1C] text-muted-foreground"
                          )}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <span className="truncate">{item.label}</span>
                      </div>
                      <span
                        className={cn(
                          "text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0",
                          isActive
                            ? "bg-[#00AA5B]/20 text-[#00AA5B]"
                            : "bg-neutral-100 dark:bg-[#1C1C1C] text-muted-foreground"
                        )}
                      >
                        {item.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Parameter Editor */}
            <div className="p-3.5 space-y-3">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Uji Variabel
                </span>
                <span className="text-[10px] text-[#00AA5B] font-semibold">Real-time</span>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <Label htmlFor="preview-email" className="text-[11px] font-semibold text-muted-foreground">
                    Email Akun
                  </Label>
                  <Input
                    id="preview-email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setTestEmailRecipient(e.target.value);
                    }}
                    className="h-9 text-xs rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
                    placeholder="contoh@gmail.com"
                  />
                </div>

                {(template === "otp_add_email" || template === "otp_change_password") && (
                  <div className="space-y-1">
                    <Label htmlFor="preview-otp" className="text-[11px] font-semibold text-muted-foreground">
                      Kode OTP (6 Digit)
                    </Label>
                    <Input
                      id="preview-otp"
                      value={otpCode}
                      maxLength={6}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="h-9 text-xs font-mono font-bold tracking-widest text-[#00AA5B] rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
                      placeholder="249826"
                    />
                  </div>
                )}

                {template !== "otp_add_email" && template !== "otp_change_password" && (
                  <div className="space-y-1">
                    <Label htmlFor="preview-name" className="text-[11px] font-semibold text-muted-foreground">
                      Nama Penerima
                    </Label>
                    <Input
                      id="preview-name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="h-9 text-xs rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
                      placeholder="Althar"
                    />
                  </div>
                )}

                {template === "new_device" && (
                  <>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-muted-foreground">Nama Perangkat</Label>
                      <Input
                        value={deviceName}
                        onChange={(e) => setDeviceName(e.target.value)}
                        className="h-9 text-xs rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-muted-foreground">Perkiraan Lokasi</Label>
                      <Input
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        className="h-9 text-xs rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-muted-foreground">Alamat IP</Label>
                      <Input
                        value={ipAddress}
                        onChange={(e) => setIpAddress(e.target.value)}
                        className="h-9 text-xs font-mono rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
                      />
                    </div>
                  </>
                )}

                {template === "phone_changed" && (
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-muted-foreground">Nomor HP Baru</Label>
                    <Input
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      className="h-9 text-xs rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Pinned Bottom Test Send Footer */}
          <div className="p-3.5 bg-[#FAFAFA] dark:bg-[#0A0A0A] border-t border-border/70 dark:border-white/[0.08] space-y-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-[#00AA5B]" />
              <span className="text-xs font-semibold text-foreground">
                Kirim Email Tes
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Input
                value={testEmailRecipient}
                onChange={(e) => setTestEmailRecipient(e.target.value)}
                placeholder="email-anda@gmail.com"
                className="h-9 text-xs rounded-xl bg-white dark:bg-[#141414] border-border dark:border-white/10"
              />
              <Button
                type="button"
                size="sm"
                disabled={isSendingTest}
                onClick={handleSendTestEmail}
                className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00924c] text-white font-semibold text-xs shrink-0 cursor-pointer"
              >
                {isSendingTest ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  "Kirim"
                )}
              </Button>
            </div>
          </div>
        </div>

        {/* Right Side: Clean Visual Preview Stage */}
        <div
          className={cn(
            "flex-1 p-4 sm:p-6 flex flex-col items-center justify-start overflow-y-auto transition-colors duration-200 min-h-0",
            previewBg === "dark"
              ? "bg-[#0A0A0A]"
              : "bg-neutral-100/80 dark:bg-[#0A0A0A]"
          )}
        >
          {deviceMode === "mobile" ? (
            /* Mobile Smartphone Simulator Frame */
            <div className="my-auto w-[375px] max-w-full bg-white dark:bg-[#141414] rounded-[34px] shadow-xl border-[6px] border-neutral-800 dark:border-white/15 overflow-hidden flex flex-col h-[640px] shrink-0">
              <div className="h-5 bg-neutral-900 w-full flex items-center justify-center shrink-0">
                <div className="w-16 h-2 bg-neutral-700 rounded-full" />
              </div>

              <div className="px-4 py-2 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/70 dark:border-white/[0.08] flex items-center justify-between text-[11px] font-semibold text-foreground shrink-0">
                <span className="truncate">Kotak Masuk · MarketPointID</span>
                <span className="text-[10px] text-muted-foreground tabular-nums">08:42</span>
              </div>

              <div className="flex-1 w-full bg-white p-2 overflow-hidden">
                <iframe
                  title="Mobile Email Preview"
                  srcDoc={renderedHtml}
                  className="w-full h-full border-0 bg-white"
                  sandbox="allow-same-origin"
                />
              </div>

              <div className="h-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] w-full flex items-center justify-center shrink-0 border-t border-border/50 dark:border-white/[0.06]">
                <div className="w-24 h-1 bg-neutral-300 dark:bg-white/20 rounded-full" />
              </div>
            </div>
          ) : (
            /* Desktop Email Client Preview Frame */
            <div className="w-full max-w-3xl bg-white dark:bg-[#141414] rounded-2xl shadow-lg border border-border/80 dark:border-white/[0.08] overflow-hidden flex flex-col shrink-0">
              {/* Client Top Bar */}
              <div className="px-5 py-3.5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/70 dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-full bg-[#00AA5B]/10 border border-[#00AA5B]/25 flex items-center justify-center shrink-0">
                    <img src="/assets/img/logo.png" alt="MarketPointID" className="h-5 w-5 object-contain" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-foreground">MarketPointID</span>
                      <span className="text-[11px] text-muted-foreground">&lt;no-reply@marketpoint.id&gt;</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">kepada {email || "saya"}</p>
                  </div>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0">Baru saja</span>
              </div>

              {/* Clean Full-Width Rounded Email Canvas (Single Card, No Gray Outer Box) */}
              <div className="w-full bg-white p-4">
                <iframe
                  title="Desktop Email Preview"
                  srcDoc={renderedHtml}
                  className="w-full h-[640px] border-0 bg-white block"
                  sandbox="allow-same-origin"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
