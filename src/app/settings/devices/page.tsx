"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase, useAuth } from "@/firebase";
import { doc, collection } from "firebase/firestore";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { DesktopSettings } from "@/components/desktop-settings";
import { DesktopProfileSkeleton } from "@/components/desktop-profile-skeleton";
import { RealisticDeviceIcon } from "@/components/realistic-device-icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Smartphone,
  Laptop,
  ShieldCheck,
  MapPin,
  Clock,
  Info,
  CheckCircle2,
  Pencil,
  ExternalLink,
  Globe,
  Navigation,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  registerOrUpdateDevice,
  revokeDevice,
  revokeAllOtherDevices,
  getOrCreateDeviceId,
  parseClientDevice,
  formatLastActive,
  getDeviceSignature,
  groupAndDeduplicateOtherDevices,
  updateDeviceCustomName,
  getDeviceMapsUrl,
  getDeviceEmbedMapsUrl,
  DeviceSession,
} from "@/lib/device-service";

export default function DevicesPage() {
  const { user, loading: authLoading } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const [mounted, setMounted] = useState(false);
  const [currentDeviceId, setCurrentDeviceId] = useState<string>("");
  const [isLogoutOtherDialogOpen, setIsLogoutOtherDialogOpen] = useState(false);
  const [selectedDeviceToLogout, setSelectedDeviceToLogout] = useState<DeviceSession | null>(null);
  const [selectedDeviceForLocation, setSelectedDeviceForLocation] = useState<DeviceSession | null>(null);
  const [isRenameDialogOpen, setIsRenameDialogOpen] = useState(false);
  const [editingDeviceName, setEditingDeviceName] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);

  const handleSaveDeviceName = async () => {
    if (!user || !currentDeviceId || !editingDeviceName.trim()) return;
    setIsSavingName(true);
    const ok = await updateDeviceCustomName(db, user.uid, currentDeviceId, editingDeviceName.trim());
    setIsSavingName(false);
    if (ok) {
      setIsRenameDialogOpen(false);
      toast({
        title: "Nama Perangkat Diperbarui ✨",
        description: `Perangkat kini dinamai "${editingDeviceName.trim()}".`,
      });
    } else {
      toast({
        variant: "destructive",
        title: "Gagal Mengubah Nama",
        description: "Terjadi kesalahan saat menyimpan nama perangkat.",
      });
    }
  };

  const userRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "users", user.uid);
  }, [db, user]);

  const walletRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "users", user.uid, "wallet", "info");
  }, [db, user]);

  const shopRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "shops", user.uid);
  }, [db, user]);

  const { data: userData, loading: userLoading } = useDoc(userRef);
  const { data: wallet, loading: walletLoading } = useDoc(walletRef);
  const { data: shop, loading: shopLoading } = useDoc(shopRef);

  useEffect(() => {
    setMounted(true);
    if (!authLoading && !user) {
      router.push("/login");
      return;
    }

    if (typeof window !== "undefined" && user) {
      const dId = getOrCreateDeviceId();
      setCurrentDeviceId(dId);
      registerOrUpdateDevice(db, user);
    }
  }, [user, authLoading, router, db]);

  const devicesQuery = useMemoFirebase(() => {
    if (!user) return null;
    return collection(db, "users", user.uid, "devices");
  }, [db, user]);

  const { data: devicesList, loading: devicesLoading } = useCollection<DeviceSession>(devicesQuery as any);

  const fallbackDevice = parseClientDevice();
  const currentDeviceSig = getDeviceSignature(fallbackDevice);
  const currentDeviceData = devicesList?.find(
    (d) => d.id === currentDeviceId || getDeviceSignature(d) === currentDeviceSig
  ) || {
    id: currentDeviceId,
    name: fallbackDevice.name,
    model: fallbackDevice.model,
    brand: fallbackDevice.brand,
    browser: fallbackDevice.browser,
    os: fallbackDevice.os,
    deviceType: fallbackDevice.deviceType,
    location: fallbackDevice.location,
    lastActiveAt: new Date(),
  };

  const otherDevices = groupAndDeduplicateOtherDevices(
    devicesList || [],
    currentDeviceId,
    fallbackDevice
  );

  const handleLogoutOtherDevices = async () => {
    if (!user) return;
    const ok = await revokeAllOtherDevices(db, user.uid, currentDeviceId, fallbackDevice);
    setIsLogoutOtherDialogOpen(false);
    if (ok) {
      toast({
        title: "Sesi Lain Dikeluarkan",
        description: "Seluruh perangkat lain telah berhasil dikeluarkan dari akun Anda.",
      });
    }
  };

  const handleLogoutSingleDevice = async (device: DeviceSession) => {
    if (!user) return;
    const ok = await revokeDevice(db, user.uid, device.allIds || device.id);
    setSelectedDeviceToLogout(null);
    if (ok) {
      toast({
        title: "Sesi Dikeluarkan",
        description: `Perangkat ${device.name} berhasil dikeluarkan.`,
      });
    }
  };

  if (!mounted || authLoading || (user && (userLoading || walletLoading || shopLoading))) {
    return (
      <>
        <div className="hidden md:block">
          <DesktopProfileSkeleton />
        </div>
        <div className="block md:hidden min-h-screen bg-white">
          <div className="px-4 py-3.5 flex items-center gap-4 bg-white">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-36" />
          </div>
          <div className="p-4 space-y-5">
            <div className="space-y-1">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-52" />
            </div>
            {/* Current Device Card Skeleton */}
            <div className="p-3.5 rounded-xl border border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Skeleton className="w-9 h-9 rounded-xl" />
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3 w-40" />
                </div>
              </div>
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
            <Skeleton className="h-10 w-full rounded-xl" />

            <div className="space-y-1 pt-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56" />
            </div>
            <div className="space-y-2">
              {[1, 2].map((i) => (
                <div key={i} className="p-3.5 rounded-xl border border-slate-100 flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-9 h-9 rounded-xl" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-32" />
                      <Skeleton className="h-3 w-44" />
                    </div>
                  </div>
                  <Skeleton className="h-7 w-14 rounded-lg" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </>
    );
  }

  if (!user) return null;

  const hasShop = userData?.hasShop === true || !!shop;

  return (
    <>
      {/* Desktop Fallback */}
      <div className="hidden md:flex flex-col min-h-screen">
        <MarketHeader />
        <main className="flex-1 pt-16 bg-[#F8FAFC]">
          <DesktopSettings
            user={user}
            userData={userData}
            wallet={wallet}
            hasShop={hasShop}
            displayName={userData?.displayName || user.displayName || ""}
            setDisplayName={() => {}}
            isEditing={false}
            setIsEditing={() => {}}
            handleUpdateProfile={() => {}}
            handleLogout={() => auth.signOut().then(() => router.push("/login"))}
            updating={false}
            activeTab="perangkat"
          />
        </main>
        <MarketFooter />
      </div>

      {/* Dedicated Mobile View (Tokopedia Style) */}
      <div className="block md:hidden min-h-screen bg-white font-body text-[#212121]">
        {/* Header - No bottom border */}
        <header className="px-4 py-3.5 flex items-center gap-3.5 bg-white sticky top-0 z-30">
          <button
            type="button"
            onClick={() => router.back()}
            className="p-1 -ml-1 text-[#212121] hover:bg-muted/50 rounded-full transition-colors active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 text-[#212121]" />
          </button>
          <h1 className="text-[17px] font-bold text-[#212121] tracking-tight">Perangkat & Sesi</h1>
        </header>

        <main className="px-4 pb-16 space-y-5">


          {/* Section: Aktivitas & Perangkat Masuk */}
          <section className="space-y-2">
            <div className="py-1">
              <h3 className="text-[13px] font-bold text-[#212121]">Aktivitas & Perangkat Masuk</h3>
              <p className="text-[10px] text-muted-foreground mt-0.5">Sesi login aktif pada akun MarketPointID Anda</p>
            </div>

            {/* Current Device Card */}
            <div className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0 pr-2">
                <RealisticDeviceIcon
                  deviceType={currentDeviceData.deviceType}
                  brand={currentDeviceData.brand}
                  model={currentDeviceData.model || currentDeviceData.name}
                  size="lg"
                  isCurrent={true}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-[#212121] truncate">
                      {currentDeviceData.customName || currentDeviceData.model || currentDeviceData.name}
                    </p>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDeviceName(currentDeviceData.customName || currentDeviceData.model || currentDeviceData.name);
                        setIsRenameDialogOpen(true);
                      }}
                      className="p-1 text-slate-400 hover:text-[#00AA5B] hover:bg-slate-100 rounded-md transition-colors cursor-pointer shrink-0"
                      title="Ubah nama perangkat"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5 truncate flex items-center gap-1">
                    <span>{currentDeviceData.browser} • {currentDeviceData.os} •</span>
                    <button
                      type="button"
                      onClick={() => setSelectedDeviceForLocation(currentDeviceData as DeviceSession)}
                      className="text-[#00AA5B] hover:underline inline-flex items-center gap-0.5 font-medium cursor-pointer"
                      title="Lihat detail lokasi & peta di Google Maps"
                    >
                      <MapPin className="w-2.5 h-2.5 text-[#00AA5B]" />
                      <span>{currentDeviceData.location}</span>
                    </button>
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
                Online
              </span>
            </div>

            {/* Logout Other Devices Button */}
            {otherDevices.length > 0 && (
              <button
                type="button"
                onClick={() => setIsLogoutOtherDialogOpen(true)}
                className="w-full py-2.5 text-center text-xs font-bold text-slate-700 hover:text-slate-900 border border-slate-200 rounded-xl hover:bg-slate-50 transition-all active:scale-98"
              >
                Keluar dari Semua Perangkat Lain
              </button>
            )}
          </section>

          {/* Section: Sesi Perangkat Lain */}
          <section className="space-y-2.5 pt-1">
            <div className="py-1">
              <h3 className="text-[13px] font-bold text-[#212121]">Perangkat Lain Terhubung</h3>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Daftar browser atau ponsel yang pernah login menggunakan akun ini
              </p>
            </div>

            {devicesLoading ? (
              <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 space-y-2">
                <div className="h-10 bg-slate-200/60 rounded-lg animate-pulse" />
              </div>
            ) : otherDevices.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center space-y-1.5">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                <p className="text-xs font-bold text-[#212121]">Tidak Ada Perangkat Lain</p>
                <p className="text-[10px] text-muted-foreground max-w-xs mx-auto">
                  Akun Anda saat ini hanya aktif di perangkat ini. Tidak ada sesi lain yang terhubung.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {otherDevices.map((dev) => (
                  <div
                    key={dev.id}
                    className="p-3.5 rounded-xl border border-slate-200/80 bg-white flex items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <RealisticDeviceIcon
                        deviceType={dev.deviceType}
                        brand={dev.brand}
                        model={dev.model || dev.name}
                        size="lg"
                        isCurrent={false}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#212121] truncate">{dev.model || dev.name}</p>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground flex-wrap">
                          <span className="truncate">
                            {dev.browser} • {dev.os}
                          </span>
                          <span>•</span>
                          <button
                            type="button"
                            onClick={() => setSelectedDeviceForLocation(dev)}
                            className="text-slate-600 hover:text-[#00AA5B] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer font-medium"
                            title="Buka peta lokasi perangkat ini"
                          >
                            <MapPin className="w-2.5 h-2.5 text-[#00AA5B]" />
                            <span>{dev.location}</span>
                          </button>
                          <span>•</span>
                          <span className="flex items-center gap-1 shrink-0">
                            <Clock className="w-2.5 h-2.5 text-slate-400" />
                            {formatLastActive(dev.lastActiveAt)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedDeviceForLocation(dev)}
                        className="px-2.5 py-1 text-[11px] font-bold text-[#00AA5B] hover:text-[#008f4c] bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors flex items-center gap-1 border border-emerald-200/70"
                        title="Lihat lokasi nyata di Google Maps"
                      >
                        <MapPin className="w-3 h-3 text-[#00AA5B]" />
                        <span>Peta</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDeviceToLogout(dev)}
                        className="px-2.5 py-1 text-[11px] font-bold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                      >
                        Keluar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Security Advice Card */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-[#00AA5B]" />
              <h4 className="text-xs font-bold text-[#212121]">Tips Keamanan Sesi</h4>
            </div>
            <ul className="text-[10px] text-muted-foreground space-y-1.5 list-disc list-inside leading-relaxed pl-1">
              <li>Jangan biarkan akun Anda login di komputer umum atau perangkat orang lain tanpa pengawasan.</li>
              <li>Jika Anda merasa curiga terhadap aktivitas akun, segera tekan tombol <strong>Keluar dari Semua Perangkat Lain</strong> dan ubah kata sandi di menu Keamanan Akun.</li>
            </ul>
          </div>
        </main>

        {/* Dialog Konfirmasi Keluar dari Semua Perangkat Lain */}
        <Dialog open={isLogoutOtherDialogOpen} onOpenChange={setIsLogoutOtherDialogOpen}>
          <DialogContent className="rounded-3xl max-w-[360px] w-[92vw] p-5 sm:p-6 mx-auto border-border/60 shadow-xl bg-white">
            <DialogHeader className="text-left space-y-1">
              <DialogTitle className="text-base font-bold text-[#212121]">Keluar Semua Perangkat?</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
                Akun Anda akan otomatis keluar dari semua browser dan aplikasi di ponsel lain, kecuali perangkat ini.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-2.5 pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsLogoutOtherDialogOpen(false)}
                className="h-10 rounded-xl font-bold text-xs border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={handleLogoutOtherDevices}
                className="h-10 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 font-bold text-white text-xs"
              >
                Ya, Keluar
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog Konfirmasi Keluar Satu Perangkat */}
        <Dialog
          open={!!selectedDeviceToLogout}
          onOpenChange={(open) => !open && setSelectedDeviceToLogout(null)}
        >
          <DialogContent className="rounded-3xl max-w-[360px] w-[92vw] p-5 sm:p-6 mx-auto border-border/60 shadow-xl bg-white">
            <DialogHeader className="text-left space-y-1">
              <DialogTitle className="text-base font-bold text-[#212121]">Keluarkan Perangkat?</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
                Anda yakin ingin mengeluarkan sesi dari{" "}
                <span className="font-bold text-slate-800">{selectedDeviceToLogout?.name}</span>? Pengguna pada perangkat tersebut harus login ulang.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-2.5 pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedDeviceToLogout(null)}
                className="h-10 rounded-xl font-bold text-xs border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={() => selectedDeviceToLogout && handleLogoutSingleDevice(selectedDeviceToLogout)}
                className="h-10 rounded-xl bg-red-600 hover:bg-red-700 font-bold text-white text-xs"
              >
                Ya, Keluarkan
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog Ubah Nama Perangkat */}
        <Dialog open={isRenameDialogOpen} onOpenChange={setIsRenameDialogOpen}>
          <DialogContent className="max-w-sm rounded-2xl p-5 border-slate-200 bg-white shadow-xl">
            <DialogHeader className="space-y-1.5">
              <DialogTitle className="text-base font-bold text-[#212121]">
                Ubah Nama Perangkat
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Beri nama khusus untuk perangkat ini (misal: Laptop ASUS ROG, PC Gaming, Laptop Kantor, dsb.)
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 pt-2">
              <Input
                value={editingDeviceName}
                onChange={(e) => setEditingDeviceName(e.target.value)}
                placeholder="Contoh: Laptop ASUS ROG Zephyrus"
                className="text-xs h-10 rounded-xl"
                maxLength={40}
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsRenameDialogOpen(false)}
                  className="text-xs rounded-xl h-9"
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveDeviceName}
                  disabled={isSavingName || !editingDeviceName.trim()}
                  className="text-xs bg-[#00AA5B] hover:bg-[#00AA5B]/90 font-bold text-white rounded-xl h-9 px-4"
                >
                  {isSavingName ? "Menyimpan..." : "Simpan"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog Detail & Peta Lokasi Perangkat */}
        <Dialog open={!!selectedDeviceForLocation} onOpenChange={(open) => !open && setSelectedDeviceForLocation(null)}>
          <DialogContent className="rounded-3xl max-w-[440px] w-[94vw] p-5 sm:p-6 mx-auto border-border/60 shadow-xl bg-white">
            {selectedDeviceForLocation && (
              <div className="space-y-4">
                <DialogHeader className="text-left space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-emerald-50 text-[#00AA5B]">
                      <MapPin className="w-4 h-4" />
                    </span>
                    <DialogTitle className="text-base font-bold text-[#212121]">
                      Detail Lokasi Perangkat
                    </DialogTitle>
                  </div>
                  <DialogDescription className="text-xs text-muted-foreground">
                    Lokasi geografis nyata saat perangkat ini terhubung ke MarketPointID.
                  </DialogDescription>
                </DialogHeader>

                {/* Device Info Summary */}
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <RealisticDeviceIcon
                      deviceType={selectedDeviceForLocation.deviceType}
                      brand={selectedDeviceForLocation.brand}
                      model={selectedDeviceForLocation.model || selectedDeviceForLocation.name}
                      size="md"
                      isCurrent={selectedDeviceForLocation.id === currentDeviceId}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#212121] truncate">
                        {selectedDeviceForLocation.customName || selectedDeviceForLocation.model || selectedDeviceForLocation.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {selectedDeviceForLocation.browser} • {selectedDeviceForLocation.os}
                      </p>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    selectedDeviceForLocation.id === currentDeviceId
                      ? "text-emerald-700 bg-emerald-100/70 border border-emerald-300"
                      : "text-slate-600 bg-slate-200/80"
                  }`}>
                    {selectedDeviceForLocation.id === currentDeviceId ? "Perangkat Ini" : "Perangkat Lain"}
                  </span>
                </div>

                {/* Location Details Grid */}
                <div className="space-y-2 bg-white rounded-xl p-3 border border-slate-200/70 text-xs">
                  <div className="flex items-start justify-between gap-2 py-1 border-b border-slate-100">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      Kota / Wilayah
                    </span>
                    <span className="font-bold text-[#212121] text-right">
                      {selectedDeviceForLocation.location || "Indonesia"}
                    </span>
                  </div>

                  {selectedDeviceForLocation.latitude && selectedDeviceForLocation.longitude && (
                    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        <Navigation className="w-3.5 h-3.5 text-slate-400" />
                        Koordinat GPS
                      </span>
                      <span className="font-mono text-[11px] text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                        {selectedDeviceForLocation.latitude.toFixed(4)}, {selectedDeviceForLocation.longitude.toFixed(4)}
                      </span>
                    </div>
                  )}

                  {selectedDeviceForLocation.ipAddress && (
                    <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                        Alamat IP
                      </span>
                      <span className="font-mono text-[11px] text-slate-700">
                        {selectedDeviceForLocation.ipAddress}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 py-1">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Terakhir Aktif
                    </span>
                    <span className="text-[11px] text-slate-700">
                      {formatLastActive(selectedDeviceForLocation.lastActiveAt)}
                    </span>
                  </div>
                </div>

                {/* Google Maps Interactive Preview */}
                <div className="relative rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-100 shadow-inner h-44">
                  <iframe
                    title="Peta Lokasi Perangkat"
                    src={getDeviceEmbedMapsUrl(selectedDeviceForLocation)}
                    className="w-full h-full border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={getDeviceMapsUrl(selectedDeviceForLocation)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2.5 px-4 bg-[#00AA5B] hover:bg-[#008f4c] text-white font-bold text-xs rounded-xl text-center flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                  >
                    <span>Buka di Google Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  {selectedDeviceForLocation.id !== currentDeviceId && (
                    <button
                      type="button"
                      onClick={() => {
                        const devToRevoke = selectedDeviceForLocation;
                        setSelectedDeviceForLocation(null);
                        setSelectedDeviceToLogout(devToRevoke);
                      }}
                      className="py-2.5 px-3 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs rounded-xl transition-colors"
                      title="Keluarkan perangkat"
                    >
                      Keluarkan
                    </button>
                  )}
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
}
