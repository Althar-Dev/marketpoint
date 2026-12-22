"use client";

import { useState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@/firebase";
import {
  Phone,
  RefreshCw,
  Copy,
  Check,
  Send,
  AlertCircle,
  Loader2,
  KeyRound,
  Smartphone,
  Terminal,
  Unlink,
  Link2,
  Trash2,
  RotateCcw,
  X,
  Settings2,
  SlidersHorizontal,
  Save,
  Radio,
  Cpu,
} from "lucide-react";

interface LogEntry {
  id: string;
  time: string;
  timestamp: number;
  text: string;
  type: "info" | "success" | "warn" | "error";
}

interface BotConfigState {
  botName: string;
  otpExpiryMinutes: number;
  otpCooldownSeconds: number;
  communityLink: string;
  communityJid: string;
  checkCommunity: boolean;
  useNativeButtons: boolean;
  sessionDir: string;
}

export default function AdminWABotPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const logContainerRef = useRef<HTMLDivElement>(null);

  const [status, setStatus] = useState<string>("DISCONNECTED");
  const [userJid, setUserJid] = useState<string>("");
  const [loadingStatus, setLoadingStatus] = useState<boolean>(false);

  // Pairing state
  const [pairPhone, setPairPhone] = useState<string>("6288976577650");
  const [pairingCode, setPairingCode] = useState<string>("");
  const [requestingPair, setRequestingPair] = useState<boolean>(false);
  const [copiedPair, setCopiedPair] = useState<boolean>(false);
  const [showPairingForm, setShowPairingForm] = useState<boolean>(false);
  const [disconnecting, setDisconnecting] = useState<boolean>(false);
  const [hasSession, setHasSession] = useState<boolean>(false);

  // Test OTP state
  const [testPhone, setTestPhone] = useState<string>("");
  const [sendingTest, setSendingTest] = useState<boolean>(false);

  // Live logs state
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logFilter, setLogFilter] = useState<"all" | "success" | "warn" | "error">("all");

  // Bot Config state
  const [botConfig, setBotConfig] = useState<BotConfigState>({
    botName: "MarketPointID",
    otpExpiryMinutes: 5,
    otpCooldownSeconds: 60,
    communityLink: "https://chat.whatsapp.com/MarketPointIDCommunity",
    communityJid: "",
    checkCommunity: true,
    useNativeButtons: false,
    sessionDir: "bot-session",
  });
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const fetchBotConfig = async () => {
    setLoadingConfig(true);
    try {
      const res = await fetch("/api/wa-bot/config");
      const data = await res.json();
      if (data.success && data.config) {
        setBotConfig((prev) => ({
          ...prev,
          ...data.config,
          useNativeButtons: data.config.useNativeButtons === true,
        }));
      }
    } catch (err) {
      console.error("[FETCH CONFIG ERROR]", err);
    } finally {
      setLoadingConfig(false);
    }
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      const token = await user?.getIdToken();
      const res = await fetch("/api/wa-bot/config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(botConfig),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: "Pengaturan Disimpan",
          description: "Konfigurasi WhatsApp Bot berhasil diperbarui.",
        });
      } else {
        throw new Error(data.error || "Gagal menyimpan konfigurasi.");
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Menyimpan",
        description: err.message,
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCancelPairing = async () => {
    setPairingCode("");
    setShowPairingForm(false);
    setStatus("DISCONNECTED");

    try {
      await fetch("/api/wa-bot/pair", { method: "DELETE" });
      await fetchBotStatus();
    } catch (err) {
      console.error("[CANCEL PAIRING ERROR]", err);
    }

    toast({
      title: "Pairing Dibatalkan",
      description: "Permintaan kode pairing telah dibatalkan.",
    });
  };

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, logFilter]);

  const fetchBotLogs = async () => {
    try {
      const res = await fetch("/api/wa-bot/logs");
      const data = await res.json();
      if (data.success && Array.isArray(data.logs)) {
        const sortedLogs = [...data.logs].sort(
          (a: LogEntry, b: LogEntry) => a.timestamp - b.timestamp
        );
        setLogs(sortedLogs);
      }
    } catch (err) {
      console.error("[FETCH LOGS ERROR]", err);
    }
  };

  const clearLogs = async () => {
    try {
      await fetch("/api/wa-bot/logs", { method: "DELETE" });
      setLogs([]);
      toast({
        title: "Log Dibersihkan",
        description: "Seluruh riwayat log berhasil dihapus.",
      });
    } catch (err) {
      console.error(err);
    }
  };

  const fetchBotStatus = async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/wa-bot/status");
      const data = await res.json();
      if (data.success && data.status) {
        setStatus(data.status.status);
        setHasSession(!!data.status.hasSession);
        if (data.status.userJid) {
          setUserJid(data.status.userJid);
          const rawNum = data.status.userJid.split("@")[0].split(":")[0];
          setPairPhone(rawNum);
        }
        if (data.status.pairingCode) {
          setPairingCode(data.status.pairingCode);
        } else if (data.status.status === "CONNECTED") {
          setPairingCode("");
        }
      }
      await fetchBotLogs();
    } catch (error: any) {
      console.error(error);
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    fetchBotStatus();
    fetchBotConfig();
    const interval = setInterval(() => {
      fetchBotStatus();
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleRequestPairing = async () => {
    if (!pairPhone.trim()) {
      toast({
        variant: "destructive",
        title: "Nomor Kosong",
        description: "Masukkan nomor WhatsApp pengirim bot.",
      });
      return;
    }

    setRequestingPair(true);
    try {
      const res = await fetch("/api/wa-bot/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: pairPhone }),
      });
      const data = await res.json();

      if (data.success && data.pairingCode) {
        setPairingCode(data.pairingCode);
        setStatus("PAIRING_CODE");
        toast({
          title: "Kode Pairing Dibuat",
          description: `Masukkan kode ${data.pairingCode} di WhatsApp HP Anda.`,
        });
      } else {
        throw new Error(data.error || "Gagal meminta kode pairing.");
      }
      await fetchBotLogs();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Meminta Kode Pairing",
        description: error.message || "Terjadi kesalahan.",
      });
    } finally {
      setRequestingPair(false);
    }
  };

  const handleCopyPairingCode = () => {
    if (!pairingCode) return;
    navigator.clipboard.writeText(pairingCode);
    setCopiedPair(true);
    toast({
      title: "Kode Disalin",
      description: "Kode pairing disalin ke clipboard.",
    });
    setTimeout(() => setCopiedPair(false), 2000);
  };

  const handleDisconnectSession = async () => {
    setDisconnecting(true);
    try {
      const res = await fetch("/api/wa-bot/disconnect", {
        method: "POST",
      });
      const data = await res.json();

      if (data.success) {
        setStatus("DISCONNECTED");
        setHasSession(false);
        setUserJid("");
        setPairingCode("");
        setShowPairingForm(false);
        toast({
          title: "Sesi Diputuskan",
          description: "Berkas sesi WhatsApp berhasil dihapus dari server.",
        });
      } else {
        throw new Error(data.error || "Gagal memutuskan sesi.");
      }
      await fetchBotLogs();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Memutuskan Sesi",
        description: error.message || "Terjadi kesalahan.",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSendTestOTP = async () => {
    if (!testPhone.trim()) {
      toast({
        variant: "destructive",
        title: "Nomor Kosong",
        description: "Masukkan nomor HP tujuan OTP.",
      });
      return;
    }

    setSendingTest(true);
    try {
      const res = await fetch("/api/wa-bot/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: testPhone }),
      });
      const data = await res.json();

      if (data.success) {
        toast({
          title: "OTP Uji Coba Terkirim",
          description: data.message || "Pesan WhatsApp OTP berhasil dikirim.",
        });
      } else {
        throw new Error(data.error || "Gagal mengirim OTP.");
      }
      await fetchBotLogs();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mengirim OTP",
        description: error.message || "Terjadi gangguan pada bot.",
      });
    } finally {
      setSendingTest(false);
    }
  };

  const formattedJid = userJid ? userJid.split("@")[0].split(":")[0] : "";
  const isConnected = status === "CONNECTED";
  const isPairing = status === "PAIRING_CODE";

  const filteredLogs =
    logFilter === "all" ? logs : logs.filter((entry) => entry.type === logFilter);

  const errorCount = logs.filter((l) => l.type === "error").length;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6 font-body text-slate-900">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/80">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              WhatsApp Bot
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                isConnected
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : isPairing
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-slate-100 text-slate-600 border-slate-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isConnected
                    ? "bg-[#00AA5B]"
                    : isPairing
                    ? "bg-amber-500 animate-pulse"
                    : "bg-slate-400"
                }`}
              />
              {isConnected
                ? "Terhubung"
                : isPairing
                ? "Menunggu Pairing"
                : "Terputus"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Kelola koneksi perangkat, pengujian OTP, konfigurasi, dan pemantauan log bot.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            onClick={fetchBotStatus}
            disabled={loadingStatus}
            variant="outline"
            size="sm"
            className="h-9 px-3.5 text-xs font-medium rounded-lg border-slate-200 bg-white text-slate-700 hover:bg-slate-50 gap-1.5 flex-1 sm:flex-none"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-500 ${
                loadingStatus ? "animate-spin" : ""
              }`}
            />
            Muat Ulang
          </Button>

          {isConnected && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={disconnecting}
                  className="h-9 px-3.5 text-xs font-medium rounded-lg border-red-200 bg-white text-red-600 hover:bg-red-50 hover:text-red-700 gap-1.5 flex-1 sm:flex-none"
                >
                  {disconnecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Unlink className="w-3.5 h-3.5" />
                  )}
                  Putuskan Sesi
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="rounded-xl max-w-md bg-white border border-slate-200 p-6">
                <AlertDialogHeader className="space-y-2">
                  <AlertDialogTitle className="text-base font-semibold text-slate-900">
                    Putuskan & Hapus Sesi WhatsApp?
                  </AlertDialogTitle>
                  <AlertDialogDescription className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    Tindakan ini akan mengeluarkan bot dari WhatsApp dan menghapus berkas autentikasi di server. Anda perlu menautkan ulang perangkat menggunakan kode pairing untuk mengaktifkannya kembali.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="pt-3 gap-2">
                  <AlertDialogCancel className="rounded-lg h-9 text-xs font-medium">
                    Batal
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleDisconnectSession}
                    className="rounded-lg h-9 text-xs font-medium bg-red-600 hover:bg-red-700 text-white"
                  >
                    Ya, Putuskan Sesi
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200/90 bg-white p-4 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-xs text-slate-500 font-medium">Status Layanan</p>
            <p className="text-sm font-semibold text-slate-900 truncate">
              {isConnected
                ? "Online & Siap Kirim"
                : isPairing
                ? "Menunggu Konfirmasi HP"
                : "Offline / Terputus"}
            </p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0">
            <Radio
              className={`w-4 h-4 ${
                isConnected
                  ? "text-[#00AA5B]"
                  : isPairing
                  ? "text-amber-500"
                  : "text-slate-400"
              }`}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-xs text-slate-500 font-medium">Nomor Bot Aktif</p>
            <p className="text-sm font-semibold text-slate-900 font-mono truncate">
              {isConnected && formattedJid ? `+${formattedJid}` : "Belum ditautkan"}
            </p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 text-slate-500" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-xs text-slate-500 font-medium">Engine & Perintah</p>
            <p className="text-sm font-semibold text-slate-900 truncate">
              EltherPro <span className="text-slate-400 font-normal">• !ping, !help, !info</span>
            </p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4 text-slate-500" />
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Tabs for Connection/OTP & Configuration */}
        <div className="lg:col-span-7 min-w-0">
          <Tabs defaultValue="connection" className="w-full space-y-4">
            <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto bg-slate-100/90 p-1 rounded-lg border border-slate-200/70 h-10">
              <TabsTrigger
                value="connection"
                className="rounded-md text-xs font-medium data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm px-4 gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Koneksi & Uji Coba
              </TabsTrigger>
              <TabsTrigger
                value="settings"
                className="rounded-md text-xs font-medium data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm px-4 gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Pengaturan Bot
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: Koneksi & Uji Coba */}
            <TabsContent value="connection" className="space-y-4 mt-0">
              {/* Device Connection Card */}
              {isConnected && !showPairingForm ? (
                <Card className="border border-slate-200/90 shadow-none rounded-xl bg-white">
                  <CardHeader className="p-5 pb-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <CardTitle className="text-sm sm:text-base font-semibold text-slate-900">
                          Perangkat Terhubung
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Sesi WhatsApp aktif dan siap memproses OTP maupun perintah bot.
                        </CardDescription>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-medium border border-emerald-200/80 shrink-0">
                        Aktif
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 space-y-4">
                    <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 divide-y divide-slate-200/80">
                      <div className="px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="text-slate-500">Nomor Pengirim</span>
                        <span className="font-mono font-semibold text-slate-900">
                          +{formattedJid}
                        </span>
                      </div>
                      <div className="px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="text-slate-500">Perintah Aktif</span>
                        <span className="font-mono text-xs text-slate-700">
                          !ping, !help, !info
                        </span>
                      </div>
                      <div className="px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="text-slate-500">Format OTP</span>
                        <span className="text-xs font-medium text-slate-700">
                          {botConfig.useNativeButtons
                            ? "Interaktif CTA (Eksperimental)"
                            : "Teks Standar (Monospace)"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowPairingForm(true)}
                        className="h-9 px-3.5 rounded-lg text-xs font-medium border-slate-200 text-slate-700 hover:bg-slate-50 gap-1.5 w-full sm:w-auto"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Ganti Perangkat
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border border-slate-200/90 shadow-none rounded-xl bg-white">
                  <CardHeader className="p-5 pb-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <CardTitle className="text-sm sm:text-base font-semibold text-slate-900">
                          Tautkan Perangkat WhatsApp
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          Hubungkan akun WhatsApp bot menggunakan 8 digit kode pairing tanpa scan QR.
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {hasSession && !isConnected && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={disconnecting}
                            onClick={handleDisconnectSession}
                            className="h-8 px-2.5 text-xs font-medium border-red-200 text-red-600 hover:bg-red-50 rounded-lg gap-1"
                          >
                            {disconnecting ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">Hapus Sesi</span>
                          </Button>
                        )}
                        {isConnected && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setShowPairingForm(false)}
                            className="h-8 px-2.5 text-xs font-medium text-slate-500 hover:text-slate-900"
                          >
                            Batal
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 space-y-4">
                    <div className="space-y-2">
                      <Label
                        htmlFor="pair-phone"
                        className="text-xs font-medium text-slate-700"
                      >
                        Nomor WhatsApp Bot (Format 62)
                      </Label>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <div className="relative flex-1">
                          <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <Input
                            id="pair-phone"
                            value={pairPhone}
                            onChange={(e) =>
                              setPairPhone(e.target.value.replace(/[^0-9]/g, ""))
                            }
                            placeholder="628xxxxxxxxxx"
                            className="pl-9 h-10 rounded-lg text-sm font-mono border-slate-200 bg-white focus-visible:ring-[#00AA5B]"
                          />
                        </div>
                        <Button
                          onClick={handleRequestPairing}
                          disabled={requestingPair}
                          className="h-10 px-4 rounded-lg bg-[#00AA5B] hover:bg-[#00944F] font-medium text-white text-xs sm:text-sm gap-2 shrink-0"
                        >
                          {requestingPair ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <KeyRound className="w-4 h-4" />
                          )}
                          Minta Kode Pairing
                        </Button>
                      </div>
                    </div>

                    {pairingCode ? (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-800">
                            Kode Pairing Aktif
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={handleCopyPairingCode}
                              className="h-7 px-2.5 text-xs font-medium rounded-md border-slate-200 bg-white text-slate-700 hover:bg-slate-50 gap-1"
                            >
                              {copiedPair ? (
                                <Check className="w-3.5 h-3.5 text-[#00AA5B]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              {copiedPair ? "Disalin" : "Salin"}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={handleCancelPairing}
                              className="h-7 px-2 text-xs font-medium rounded-md text-red-600 hover:bg-red-50 hover:text-red-700 gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              Batal
                            </Button>
                          </div>
                        </div>

                        <div className="py-3 px-4 bg-white rounded-lg border border-slate-200 text-center">
                          <span className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.25em] text-slate-900 select-all">
                            {pairingCode}
                          </span>
                        </div>

                        <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside">
                          <li>
                            Buka <span className="font-medium text-slate-900">WhatsApp</span> di ponsel nomor{" "}
                            <span className="font-mono font-medium text-slate-900">+{pairPhone}</span>.
                          </li>
                          <li>
                            Masuk ke <span className="font-medium text-slate-900">Perangkat Tertaut</span> →{" "}
                            <span className="font-medium text-slate-900">Tautkan Perangkat</span>.
                          </li>
                          <li>
                            Pilih <span className="font-medium text-slate-900">Tautkan dengan nomor telepon</span>, lalu masukkan kode di atas.
                          </li>
                        </ol>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/40 px-4 py-5 text-center">
                        <p className="text-xs text-slate-500">
                          Klik <span className="font-medium text-slate-700">Minta Kode Pairing</span> untuk membuat kode penautan 8 digit.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Test OTP Card */}
              <Card className="border border-slate-200/90 shadow-none rounded-xl bg-white">
                <CardHeader className="p-5 pb-4">
                  <CardTitle className="text-sm sm:text-base font-semibold text-slate-900">
                    Uji Coba Pengiriman OTP
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Kirim kode OTP percobaan ke nomor WhatsApp untuk memastikan koneksi berjalan normal.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 pt-0 space-y-3">
                  <div className="space-y-2">
                    <Label
                      htmlFor="test-phone"
                      className="text-xs font-medium text-slate-700"
                    >
                      Nomor Tujuan
                    </Label>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                          id="test-phone"
                          value={testPhone}
                          onChange={(e) =>
                            setTestPhone(e.target.value.replace(/[^0-9]/g, ""))
                          }
                          placeholder="Contoh: 085658286012 atau 628..."
                          className="pl-9 h-10 rounded-lg text-sm font-mono border-slate-200 bg-white focus-visible:ring-[#00AA5B]"
                        />
                      </div>
                      <Button
                        onClick={handleSendTestOTP}
                        disabled={sendingTest || !testPhone.trim() || !isConnected}
                        className="h-10 px-4 rounded-lg bg-[#00AA5B] hover:bg-[#00944F] font-medium text-white text-xs sm:text-sm gap-2 shrink-0"
                      >
                        {sendingTest ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        Kirim OTP
                      </Button>
                    </div>
                  </div>

                  {!isConnected && (
                    <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg px-3 py-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Hubungkan perangkat WhatsApp terlebih dahulu sebelum mengirim uji coba OTP.
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB 2: Pengaturan Bot */}
            <TabsContent value="settings" className="mt-0">
              <Card className="border border-slate-200/90 shadow-none rounded-xl bg-white">
                <CardHeader className="p-5 pb-4">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="space-y-1">
                      <CardTitle className="text-sm sm:text-base font-semibold text-slate-900 flex items-center gap-2">
                        <Settings2 className="w-4 h-4 text-slate-500" />
                        Konfigurasi Bot
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-500">
                        Atur identitas bot, durasi OTP, dan validasi grup komunitas.
                      </CardDescription>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200/80">
                      database/config.json
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="p-5 pt-0 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="bot-name"
                        className="text-xs font-medium text-slate-700"
                      >
                        Nama Bot
                      </Label>
                      <Input
                        id="bot-name"
                        value={botConfig.botName}
                        onChange={(e) =>
                          setBotConfig({ ...botConfig, botName: e.target.value })
                        }
                        placeholder="MarketPointID"
                        className="h-9 rounded-lg text-sm border-slate-200"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="community-link"
                        className="text-xs font-medium text-slate-700"
                      >
                        Link Komunitas WhatsApp
                      </Label>
                      <Input
                        id="community-link"
                        value={botConfig.communityLink}
                        onChange={(e) =>
                          setBotConfig({
                            ...botConfig,
                            communityLink: e.target.value,
                          })
                        }
                        placeholder="https://chat.whatsapp.com/..."
                        className="h-9 rounded-lg text-xs font-mono border-slate-200"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="otp-expiry"
                        className="text-xs font-medium text-slate-700"
                      >
                        Masa Berlaku OTP (Menit)
                      </Label>
                      <Input
                        id="otp-expiry"
                        type="number"
                        min={1}
                        value={botConfig.otpExpiryMinutes}
                        onChange={(e) =>
                          setBotConfig({
                            ...botConfig,
                            otpExpiryMinutes: Math.max(1, Number(e.target.value) || 5),
                          })
                        }
                        className="h-9 rounded-lg text-sm border-slate-200"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="otp-cooldown"
                        className="text-xs font-medium text-slate-700"
                      >
                        Cooldown Kirim Ulang (Detik)
                      </Label>
                      <Input
                        id="otp-cooldown"
                        type="number"
                        min={5}
                        value={botConfig.otpCooldownSeconds}
                        onChange={(e) =>
                          setBotConfig({
                            ...botConfig,
                            otpCooldownSeconds: Math.max(
                              5,
                              Number(e.target.value) || 60
                            ),
                          })
                        }
                        className="h-9 rounded-lg text-sm border-slate-200"
                      />
                    </div>
                  </div>

                  <Separator className="bg-slate-200/80" />

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200/80 p-3.5">
                      <div className="space-y-0.5">
                        <p className="text-xs sm:text-sm font-medium text-slate-900">
                          Wajibkan Cek Komunitas WA
                        </p>
                        <p className="text-[11px] sm:text-xs text-slate-500">
                          Pendaftar toko harus bergabung di grup komunitas sebelum meminta OTP.
                        </p>
                      </div>
                      <Switch
                        checked={botConfig.checkCommunity}
                        onCheckedChange={(checked) =>
                          setBotConfig({ ...botConfig, checkCommunity: checked })
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200/80 p-3.5">
                      <div className="space-y-0.5">
                        <p className="text-xs sm:text-sm font-medium text-slate-900">
                          Tombol Salin Kode Native (Eksperimental)
                        </p>
                        <p className="text-[11px] sm:text-xs text-slate-500">
                          Disarankan nonaktif untuk akun WhatsApp personal karena Meta sering memblokir tombol interaktif non-WABA.
                        </p>
                      </div>
                      <Switch
                        checked={botConfig.useNativeButtons}
                        onCheckedChange={(checked) =>
                          setBotConfig({ ...botConfig, useNativeButtons: checked })
                        }
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <Button
                      onClick={handleSaveConfig}
                      disabled={savingConfig || loadingConfig}
                      className="w-full sm:w-auto h-9 px-5 rounded-lg bg-[#00AA5B] hover:bg-[#00944F] font-medium text-white text-xs sm:text-sm gap-2"
                    >
                      {savingConfig ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      {savingConfig ? "Menyimpan..." : "Simpan Pengaturan"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Column: Live Activity Log */}
        <div className="lg:col-span-5 min-w-0">
          <Card className="border border-slate-200/90 shadow-none rounded-xl bg-white overflow-hidden">
            <CardHeader className="p-4 sm:p-5 pb-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Terminal className="w-4 h-4 text-slate-500 shrink-0" />
                  <CardTitle className="text-sm font-semibold text-slate-900 truncate">
                    Log Aktivitas
                  </CardTitle>
                  <span className="text-[11px] font-mono text-slate-400">
                    ({filteredLogs.length})
                  </span>
                </div>

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={clearLogs}
                  disabled={logs.length === 0}
                  className="h-7 px-2 text-xs font-medium text-slate-500 hover:text-slate-900 gap-1 shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Bersihkan
                </Button>
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {(
                  [
                    { key: "all", label: "Semua" },
                    { key: "success", label: "Sukses" },
                    { key: "warn", label: "Peringatan" },
                    {
                      key: "error",
                      label: errorCount > 0 ? `Error (${errorCount})` : "Error",
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setLogFilter(item.key)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors shrink-0 ${
                      logFilter === item.key
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-5 pt-0">
              <div
                ref={logContainerRef}
                className="h-[340px] lg:h-[490px] overflow-y-auto rounded-lg bg-slate-950 text-slate-200 font-mono text-[11px] leading-relaxed p-3.5 space-y-1.5 border border-slate-800"
              >
                {filteredLogs.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                    Belum ada aktivitas tercatat.
                  </div>
                ) : (
                  filteredLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start gap-2 border-b border-slate-900 pb-1.5 last:border-none last:pb-0 break-words"
                    >
                      <span className="text-slate-500 shrink-0 select-none">
                        {log.time}
                      </span>
                      <span
                        className={`min-w-0 break-words ${
                          log.type === "success"
                            ? "text-emerald-400"
                            : log.type === "warn"
                            ? "text-amber-400"
                            : log.type === "error"
                            ? "text-red-400"
                            : "text-slate-300"
                        }`}
                      >
                        {log.text}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
