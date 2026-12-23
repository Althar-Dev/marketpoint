"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Lock,
  Bell,
  Globe,
  Database,
  Mail,
  Smartphone,
  Save,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Zap,
  Wrench,
  Clock,
  Loader2,
  SlidersHorizontal,
  Server,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";

export default function AdminSettingsPage() {
  const { toast } = useToast();
  const db = useFirestore();
  const [mounted, setMounted] = useState(false);

  // Firestore Maintenance Binding
  const maintenanceDocRef = useMemoFirebase(() => doc(db, "settings", "maintenance"), [db]);
  const { data: maintenanceData, loading: maintenanceLoading } = useDoc(maintenanceDocRef);

  const [isMaintenanceEnabled, setIsMaintenanceEnabled] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState<"global" | "topup">("global");
  const [maintenanceTitle, setMaintenanceTitle] = useState("");
  const [maintenanceMessage, setMaintenanceMessage] = useState("");
  const [estimatedEndTime, setEstimatedEndTime] = useState("");
  const [savingMaintenance, setSavingMaintenance] = useState(false);

  // Firestore Auth Methods Binding
  const authMethodsDocRef = useMemoFirebase(() => doc(db, "settings", "auth_methods"), [db]);
  const { data: authMethodsData, loading: authMethodsLoading } = useDoc(authMethodsDocRef);

  const [isGoogleLoginEnabled, setIsGoogleLoginEnabled] = useState(true);
  const [isFacebookLoginEnabled, setIsFacebookLoginEnabled] = useState(true);
  const [savingAuthMethods, setSavingAuthMethods] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (maintenanceData) {
      setIsMaintenanceEnabled(maintenanceData.isEnabled ?? false);
      setMaintenanceMode(maintenanceData.mode ?? "global");
      setMaintenanceTitle(maintenanceData.title ?? "");
      setMaintenanceMessage(maintenanceData.message ?? "");
      setEstimatedEndTime(maintenanceData.estimatedEndTime ?? "");
    }
  }, [maintenanceData]);

  useEffect(() => {
    if (authMethodsData) {
      setIsGoogleLoginEnabled(authMethodsData.googleLoginEnabled ?? true);
      setIsFacebookLoginEnabled(authMethodsData.facebookLoginEnabled ?? true);
    }
  }, [authMethodsData]);

  const handleSaveAuthMethods = async () => {
    setSavingAuthMethods(true);
    try {
      await setDoc(
        authMethodsDocRef,
        {
          googleLoginEnabled: isGoogleLoginEnabled,
          facebookLoginEnabled: isFacebookLoginEnabled,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      toast({
        title: "Pengaturan Autentikasi Disimpan",
        description: `Metode login: Google (${isGoogleLoginEnabled ? "Aktif" : "Nonaktif"}), Facebook (${isFacebookLoginEnabled ? "Aktif" : "Nonaktif"}).`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Menyimpan",
        description: err.message || "Gagal memperbarui pengaturan autentikasi.",
      });
    } finally {
      setSavingAuthMethods(false);
    }
  };

  const handleSaveMaintenance = async () => {
    setSavingMaintenance(true);
    try {
      await setDoc(
        maintenanceDocRef,
        {
          isEnabled: isMaintenanceEnabled,
          mode: maintenanceMode,
          title:
            maintenanceTitle.trim() ||
            (maintenanceMode === "global"
              ? "Sistem Sedang Dalam Pemeliharaan"
              : "Layanan Topup Sedang Pemeliharaan"),
          message:
            maintenanceMessage.trim() ||
            (maintenanceMode === "global"
              ? "Kami sedang melakukan pemeliharaan rutin dan peningkatan performa server. Silakan coba beberapa saat lagi."
              : "Layanan isi pulsa, kuota, e-wallet, dan voucher game sedang dalam pemeliharaan teknis berkala. Transaksi pasar produk toko tetap normal."),
          estimatedEndTime: estimatedEndTime.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      toast({
        title: "Berhasil Disimpan!",
        description: isMaintenanceEnabled
          ? `Mode Maintenance (${maintenanceMode === "global" ? "Global Platform" : "Hanya Topup"}) telah diaktifkan!`
          : "Mode Maintenance telah dinonaktifkan. Sistem beroperasi normal.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Menyimpan",
        description: err.message || "Gagal memperbarui pengaturan pemeliharaan.",
      });
    } finally {
      setSavingMaintenance(false);
    }
  };

  if (!mounted) return null;

  return (
    <main className="flex-1 min-h-screen bg-white dark:bg-[#0A0A0A] px-3.5 py-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6 pb-16">
        {/* Header Section */}
        <div className="hidden sm:flex items-center justify-between gap-4 pb-4 border-b border-border/70 dark:border-white/[0.08]">
          <div className="space-y-1">
            <h2 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
              Pengaturan Sistem
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Konfigurasi identitas platform, mode pemeliharaan, keamanan OAuth, dan infrastruktur.
            </p>
          </div>
        </div>

        <Tabs defaultValue="umum" className="w-full space-y-5">
          {/* Refined Scrollable Tabs List */}
          <div className="w-full overflow-x-auto no-scrollbar pb-0.5">
            <TabsList className="bg-neutral-100 dark:bg-[#141414] p-1 h-10 rounded-xl w-fit flex gap-1 border border-border/70 dark:border-white/[0.08] shadow-none">
              <TabsTrigger
                value="umum"
                className="rounded-lg text-xs font-semibold px-4 h-full text-muted-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#0A0A0A] data-[state=active]:text-[#00AA5B] data-[state=active]:shadow-xs border-none transition-all cursor-pointer gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Umum
              </TabsTrigger>
              <TabsTrigger
                value="keamanan"
                className="rounded-lg text-xs font-semibold px-4 h-full text-muted-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#0A0A0A] data-[state=active]:text-[#00AA5B] data-[state=active]:shadow-xs border-none transition-all cursor-pointer gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Keamanan
              </TabsTrigger>
              <TabsTrigger
                value="notifikasi"
                className="rounded-lg text-xs font-semibold px-4 h-full text-muted-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#0A0A0A] data-[state=active]:text-[#00AA5B] data-[state=active]:shadow-xs border-none transition-all cursor-pointer gap-1.5"
              >
                <Bell className="w-3.5 h-3.5" />
                Notifikasi
              </TabsTrigger>
              <TabsTrigger
                value="sistem"
                className="rounded-lg text-xs font-semibold px-4 h-full text-muted-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#0A0A0A] data-[state=active]:text-[#00AA5B] data-[state=active]:shadow-xs border-none transition-all cursor-pointer gap-1.5"
              >
                <Server className="w-3.5 h-3.5" />
                Infrastruktur
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Tab: Umum */}
          <TabsContent value="umum" className="space-y-4 sm:space-y-5 outline-none">
            <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                <CardTitle className="text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                  <Globe className="w-4 h-4 text-[#00AA5B]" />
                  Identitas & Branding
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Informasi dasar platform yang tampil pada metadata dan kontak bantuan.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">Nama Platform</Label>
                    <Input
                      defaultValue="MarketPointID"
                      className="h-9 rounded-xl bg-white dark:bg-[#0F0F0F] border-border dark:border-white/10 text-xs sm:text-sm font-medium"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">Support Email</Label>
                    <Input
                      defaultValue="support@marketpoint.id"
                      className="h-9 rounded-xl bg-white dark:bg-[#0F0F0F] border-border dark:border-white/10 text-xs sm:text-sm font-medium"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground">Meta Deskripsi (SEO)</Label>
                  <Input
                    defaultValue="Pasar Infrastruktur Digital & API Terpercaya"
                    className="h-9 rounded-xl bg-white dark:bg-[#0F0F0F] border-border dark:border-white/10 text-xs sm:text-sm font-medium"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Card: Mode Pemeliharaan (Maintenance) */}
            <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                    <Wrench className="w-4 h-4 text-amber-500" />
                    Mode Pemeliharaan (Maintenance)
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    Batasi akses sementara selama pembaruan sistem atau gangguan layanan.
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg w-fit",
                    !isMaintenanceEnabled &&
                      "border-[#00AA5B]/30 bg-[#00AA5B]/10 text-[#00AA5B]",
                    isMaintenanceEnabled &&
                      maintenanceMode === "global" &&
                      "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 animate-pulse",
                    isMaintenanceEnabled &&
                      maintenanceMode === "topup" &&
                      "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  )}
                >
                  {!isMaintenanceEnabled && "Normal / Nonaktif"}
                  {isMaintenanceEnabled && maintenanceMode === "global" && "Global Maintenance Aktif"}
                  {isMaintenanceEnabled && maintenanceMode === "topup" && "Topup Maintenance Aktif"}
                </Badge>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 space-y-5">
                {/* Master Switch */}
                <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.06]">
                  <div className="space-y-0.5">
                    <p className="text-xs sm:text-sm font-semibold text-foreground">
                      Aktifkan Pemeliharaan
                    </p>
                    <p className="text-[11px] sm:text-xs text-muted-foreground">
                      Aktifkan untuk membatasi akses pengguna umum saat sistem sedang diperbaiki.
                    </p>
                  </div>
                  <Switch
                    checked={isMaintenanceEnabled}
                    onCheckedChange={setIsMaintenanceEnabled}
                    className="data-[state=checked]:bg-[#00AA5B]"
                  />
                </div>

                {/* Lingkup Pemeliharaan */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-foreground">
                    Pilih Lingkup Pemeliharaan
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Option 1: Global */}
                    <button
                      type="button"
                      onClick={() => setMaintenanceMode("global")}
                      className={cn(
                        "p-3.5 rounded-xl border text-left cursor-pointer transition-all space-y-1.5",
                        maintenanceMode === "global"
                          ? "border-rose-500/60 bg-rose-500/10"
                          : "border-border/70 dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0F0F0F] hover:border-foreground/30"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            className={cn(
                              "p-1.5 rounded-lg",
                              maintenanceMode === "global"
                                ? "bg-rose-500/15 text-rose-500"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            <Globe className="w-3.5 h-3.5" />
                          </div>
                          <p className="text-xs font-bold text-foreground">Global Platform</p>
                        </div>
                        <span
                          className={cn(
                            "w-4 h-4 rounded-full border flex items-center justify-center",
                            maintenanceMode === "global"
                              ? "border-rose-500 bg-rose-500"
                              : "border-muted-foreground/40"
                          )}
                        >
                          {maintenanceMode === "global" && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Menutup <b className="text-foreground">seluruh website</b> untuk pengunjung umum. Hanya Administrator yang dapat mengakses situs.
                      </p>
                    </button>

                    {/* Option 2: Hanya Topup */}
                    <button
                      type="button"
                      onClick={() => setMaintenanceMode("topup")}
                      className={cn(
                        "p-3.5 rounded-xl border text-left cursor-pointer transition-all space-y-1.5",
                        maintenanceMode === "topup"
                          ? "border-amber-500/60 bg-amber-500/10"
                          : "border-border/70 dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0F0F0F] hover:border-foreground/30"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            className={cn(
                              "p-1.5 rounded-lg",
                              maintenanceMode === "topup"
                                ? "bg-amber-500/15 text-amber-500"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            <Zap className="w-3.5 h-3.5" />
                          </div>
                          <p className="text-xs font-bold text-foreground">Hanya Topup</p>
                        </div>
                        <span
                          className={cn(
                            "w-4 h-4 rounded-full border flex items-center justify-center",
                            maintenanceMode === "topup"
                              ? "border-amber-500 bg-amber-500"
                              : "border-muted-foreground/40"
                          )}
                        >
                          {maintenanceMode === "topup" && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Hanya menutup halaman & transaksi <b className="text-foreground">Topup & PPOB</b>. Transaksi produk toko tetap berjalan normal.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Detail Informasi Pesan */}
                <div className="space-y-3.5 pt-3 border-t border-border/60 dark:border-white/[0.06]">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">
                      Judul Pemberitahuan (Opsional)
                    </Label>
                    <Input
                      value={maintenanceTitle}
                      onChange={(e) => setMaintenanceTitle(e.target.value)}
                      placeholder={
                        maintenanceMode === "global"
                          ? "Sistem Sedang Dalam Pemeliharaan"
                          : "Layanan Topup Sedang Pemeliharaan"
                      }
                      className="h-9 rounded-xl bg-white dark:bg-[#0F0F0F] border-border dark:border-white/10 text-xs sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">
                      Pesan / Alasan Pemeliharaan
                    </Label>
                    <Textarea
                      value={maintenanceMessage}
                      onChange={(e) => setMaintenanceMessage(e.target.value)}
                      placeholder="Tuliskan pesan penjelasan yang akan tampil kepada pengunjung..."
                      rows={3}
                      className="rounded-xl bg-white dark:bg-[#0F0F0F] border-border dark:border-white/10 text-xs sm:text-sm leading-relaxed resize-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                      Estimasi Waktu Selesai (Opsional)
                    </Label>
                    <Input
                      value={estimatedEndTime}
                      onChange={(e) => setEstimatedEndTime(e.target.value)}
                      placeholder="Contoh: 15:00 WIB atau 30 Menit Lagi"
                      className="h-9 rounded-xl bg-white dark:bg-[#0F0F0F] border-border dark:border-white/10 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                {/* Save Button */}
                <div className="pt-1 flex justify-end">
                  <Button
                    onClick={handleSaveMaintenance}
                    disabled={savingMaintenance || maintenanceLoading}
                    className="w-full sm:w-auto h-9 px-5 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-semibold gap-1.5 cursor-pointer"
                  >
                    {savingMaintenance ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Simpan Pengaturan Maintenance
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Card: Registrasi Pengguna Baru */}
            <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-xs sm:text-sm font-semibold text-foreground">
                      Registrasi Pengguna Baru
                    </p>
                    <p className="text-[11px] sm:text-xs text-muted-foreground">
                      Izinkan pengunjung baru untuk membuat akun di platform.
                    </p>
                  </div>
                  <Switch defaultChecked className="data-[state=checked]:bg-[#00AA5B]" />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab: Keamanan */}
          <TabsContent value="keamanan" className="space-y-4 sm:space-y-5 outline-none">
            {/* Card: Metode Login Sosial (Google & Facebook) */}
            <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F] flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                    <ShieldCheck className="w-4 h-4 text-[#00AA5B]" />
                    Metode Login Sosial (OAuth)
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    Atur penyedia login cepat yang tampil pada halaman masuk & daftar.
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className="text-[10px] font-bold px-2.5 py-0.5 rounded-lg border-[#00AA5B]/30 bg-[#00AA5B]/10 text-[#00AA5B] shrink-0"
                >
                  Realtime Sync
                </Badge>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 space-y-3.5">
                {/* Switch: Google Login */}
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.06]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-white dark:bg-[#141414] flex items-center justify-center border border-border/70 dark:border-white/[0.08] shrink-0">
                      <svg className="h-4 w-4" viewBox="0 0 24 24">
                        <path
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          fill="#4285F4"
                        />
                        <path
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          fill="#34A853"
                        />
                        <path
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                          fill="#FBBC05"
                        />
                        <path
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.47 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                          fill="#EA4335"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-xs sm:text-sm font-semibold text-foreground">
                          Login dengan Google
                        </p>
                        <Badge
                          className={cn(
                            "text-[10px] font-bold px-2 py-0 rounded-md border",
                            isGoogleLoginEnabled
                              ? "bg-[#00AA5B]/10 text-[#00AA5B] border-[#00AA5B]/25"
                              : "bg-muted text-muted-foreground border-border"
                          )}
                        >
                          {isGoogleLoginEnabled ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Tampilkan tombol Masuk & Daftar cepat dengan akun Google di halaman auth.
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={isGoogleLoginEnabled}
                    onCheckedChange={setIsGoogleLoginEnabled}
                    className="data-[state=checked]:bg-[#00AA5B] shrink-0"
                  />
                </div>

                {/* Switch: Facebook Login */}
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.06]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20 shrink-0">
                      <svg className="h-4 w-4" viewBox="0 0 24 24">
                        <path
                          fill="#1877F2"
                          d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-xs sm:text-sm font-semibold text-foreground">
                          Login dengan Facebook
                        </p>
                        <Badge
                          className={cn(
                            "text-[10px] font-bold px-2 py-0 rounded-md border",
                            isFacebookLoginEnabled
                              ? "bg-[#00AA5B]/10 text-[#00AA5B] border-[#00AA5B]/25"
                              : "bg-muted text-muted-foreground border-border"
                          )}
                        >
                          {isFacebookLoginEnabled ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Tampilkan tombol Masuk & Daftar cepat dengan akun Facebook di halaman auth.
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={isFacebookLoginEnabled}
                    onCheckedChange={setIsFacebookLoginEnabled}
                    className="data-[state=checked]:bg-[#00AA5B] shrink-0"
                  />
                </div>

                {/* Save Button for Auth Methods */}
                <div className="pt-2 flex justify-end">
                  <Button
                    onClick={handleSaveAuthMethods}
                    disabled={savingAuthMethods || authMethodsLoading}
                    className="w-full sm:w-auto h-9 px-5 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-semibold gap-1.5 cursor-pointer"
                  >
                    {savingAuthMethods ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Simpan Metode Login
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                <CardTitle className="text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                  <Lock className="w-4 h-4 text-[#00AA5B]" />
                  Otentikasi & Keamanan Akses
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.06]">
                  <div className="space-y-0.5">
                    <p className="text-xs sm:text-sm font-semibold text-foreground">
                      Wajib Verifikasi Email
                    </p>
                    <p className="text-[11px] sm:text-xs text-muted-foreground">
                      Pengguna harus memverifikasi email sebelum melakukan transaksi.
                    </p>
                  </div>
                  <Switch defaultChecked className="data-[state=checked]:bg-[#00AA5B]" />
                </div>
                <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.06]">
                  <div className="space-y-0.5">
                    <p className="text-xs sm:text-sm font-semibold text-foreground">
                      Two-Factor Authentication (2FA)
                    </p>
                    <p className="text-[11px] sm:text-xs text-muted-foreground">
                      Aktifkan lapisan keamanan tambahan untuk seluruh akun administrator.
                    </p>
                  </div>
                  <Switch defaultChecked className="data-[state=checked]:bg-[#00AA5B]" />
                </div>
                <div className="pt-1">
                  <Button
                    variant="outline"
                    className="h-9 px-4 rounded-xl border-rose-500/30 bg-rose-500/5 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/15 cursor-pointer"
                  >
                    Reset Seluruh Sesi Login
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab: Notifikasi */}
          <TabsContent value="notifikasi" className="space-y-4 outline-none">
            <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              <CardHeader className="p-4 sm:p-5 border-b border-border/60 dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-[#0F0F0F]">
                <CardTitle className="text-sm font-headline font-bold flex items-center gap-2 text-foreground">
                  <Bell className="w-4 h-4 text-[#00AA5B]" />
                  Saluran Pengiriman Pesan
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Integrasi email & bot WhatsApp untuk notifikasi pesanan dan kode OTP.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.06]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-[#00AA5B]/10 flex items-center justify-center border border-[#00AA5B]/20 shrink-0">
                      <Mail className="w-4 h-4 text-[#00AA5B]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-foreground">
                        Layanan Email (Webmail & Delivery)
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#00AA5B]" />
                        <p className="text-[11px] text-muted-foreground">
                          Status: <span className="text-[#00AA5B] font-semibold">Aktif</span>
                        </p>
                      </div>
                    </div>
                  </div>
                  <Link href="/email" className="shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full sm:w-auto h-8 px-3.5 rounded-xl text-xs font-semibold text-[#00AA5B] border-[#00AA5B]/30 bg-[#00AA5B]/5 hover:bg-[#00AA5B]/15 cursor-pointer"
                    >
                      Buka Webmail
                    </Button>
                  </Link>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/70 dark:border-white/[0.06]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20 shrink-0">
                      <Smartphone className="w-4 h-4 text-blue-500" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-foreground">
                        WhatsApp Bot Gateway
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Kelola pairing perangkat, OTP otomatis, dan log pengiriman WhatsApp.
                      </p>
                    </div>
                  </div>
                  <Link href="/admin/wa-bot" className="shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full sm:w-auto h-8 px-3.5 rounded-xl text-xs font-semibold text-foreground border-border dark:border-white/10 bg-white dark:bg-[#141414] hover:bg-muted/60 cursor-pointer"
                    >
                      Kelola Bot WA
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab: Sistem */}
          <TabsContent value="sistem" className="space-y-4 outline-none">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
                <CardContent className="p-5 space-y-4 text-center">
                  <div className="h-11 w-11 bg-[#00AA5B]/10 rounded-2xl flex items-center justify-center mx-auto border border-[#00AA5B]/20">
                    <RefreshCw className="w-5 h-5 text-[#00AA5B]" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-headline font-bold text-foreground">Cache Sistem</p>
                    <p className="text-xs text-muted-foreground max-w-[220px] mx-auto leading-relaxed">
                      Bersihkan data sementara untuk penyegaran tampilan & katalog platform.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() =>
                      toast({
                        title: "Cache Disegarkan",
                        description: "Cache lokal sesi admin berhasil dibersihkan.",
                      })
                    }
                    className="w-full h-9 rounded-xl border-border dark:border-white/10 text-xs font-semibold hover:bg-muted/60 cursor-pointer"
                  >
                    Eksekusi
                  </Button>
                </CardContent>
              </Card>

              <Card className="border border-border/80 dark:border-white/[0.08] shadow-none rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
                <CardContent className="p-5 space-y-4 text-center">
                  <div className="h-11 w-11 bg-blue-500/10 rounded-2xl flex items-center justify-center mx-auto border border-blue-500/20">
                    <Database className="w-5 h-5 text-blue-500" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-headline font-bold text-foreground">Database Backup</p>
                    <p className="text-xs text-muted-foreground max-w-[220px] mx-auto leading-relaxed">
                      Amankan seluruh data transaksi PostgreSQL secara berkala.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() =>
                      toast({
                        title: "Snapshot Terjadwal",
                        description: "Backup otomatis database berjalan harian di server VPS.",
                      })
                    }
                    className="w-full h-9 rounded-xl border-border dark:border-white/10 text-xs font-semibold hover:bg-muted/60 cursor-pointer"
                  >
                    Backup
                  </Button>
                </CardContent>
              </Card>
            </div>

            <Card className="border border-dashed border-amber-500/30 bg-amber-500/10 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5">
              <div className="h-9 w-9 rounded-xl bg-amber-500/15 flex items-center justify-center border border-amber-500/25 shrink-0">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xs sm:text-sm font-headline font-bold text-foreground">
                  Peringatan Infrastruktur
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Pengaturan di tab ini berdampak langsung pada stabilitas server. Perubahan yang salah dapat mengakibatkan layanan terhenti secara global. Pastikan selalu melakukan verifikasi ganda.
                </p>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}
