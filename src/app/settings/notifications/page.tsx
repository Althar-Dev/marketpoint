"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, useDoc, useMemoFirebase, useAuth } from "@/firebase";
import { doc, updateDoc } from "firebase/firestore";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { DesktopSettings } from "@/components/desktop-settings";
import { DesktopProfileSkeleton } from "@/components/desktop-profile-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Bell,
  Mail,
  Smartphone,
  ShieldCheck,
  ShoppingBag,
  CreditCard,
  Receipt,
  PackageCheck,
  RotateCcw,
  AlertCircle,
  Tag,
  Sparkles,
  Flame,
  Hourglass,
  Heart,
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  KeyRound,
  Store,
  MessageSquare,
  Boxes,
  Star,
  Lock,
  Send,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface NotificationConfig {
  // Saluran / Channels
  pushEnabled: boolean;
  emailEnabled: boolean;
  telegramEnabled: boolean;

  // 1. Update Pesanan & Transaksi
  orderPaymentPending: boolean;
  orderPaidInvoice: boolean;
  orderCompleted: boolean;
  orderCancelledRefund: boolean;
  orderDisputeUpdates: boolean;

  // 2. Diskon & Promo Voucher
  followedShopVouchers: boolean;
  promotionsFlashSale: boolean;
  voucherExpiringSoon: boolean;
  wishlistPriceDrop: boolean;

  // 3. Aktivitas Keuangan & Dompet
  walletBalanceIn: boolean;
  walletWithdrawal: boolean;

  // 4. Keamanan Akun (Wajib Aktif)
  securityNewDevice: boolean;
  securityPasswordPin: boolean;
  securityContactUpdates: boolean;

  // 5. Khusus Penjual (Jika memiliki toko)
  sellerNewOrders: boolean;
  sellerChat: boolean;
  sellerLowStock: boolean;
  sellerReviews: boolean;

  // Backward compatibility legacy fields
  orderUpdates?: boolean;
  deliveryUpdates?: boolean;
  disputeUpdates?: boolean;
  securityAlerts?: boolean;
  promotions?: boolean;
  productRecommendations?: boolean;
  newsletter?: boolean;
  smsEnabled?: boolean;
}

const DEFAULT_SETTINGS: NotificationConfig = {
  pushEnabled: true,
  emailEnabled: true,
  telegramEnabled: false,

  orderPaymentPending: true,
  orderPaidInvoice: true,
  orderCompleted: true,
  orderCancelledRefund: true,
  orderDisputeUpdates: true,

  followedShopVouchers: true,
  promotionsFlashSale: true,
  voucherExpiringSoon: true,
  wishlistPriceDrop: true,

  walletBalanceIn: true,
  walletWithdrawal: true,

  securityNewDevice: true,
  securityPasswordPin: true,
  securityContactUpdates: true,

  sellerNewOrders: true,
  sellerChat: true,
  sellerLowStock: true,
  sellerReviews: true,

  // legacy fallbacks
  orderUpdates: true,
  deliveryUpdates: true,
  disputeUpdates: true,
  securityAlerts: true,
  promotions: true,
  productRecommendations: true,
  newsletter: false,
  smsEnabled: true,
};

export default function NotificationsSettingsPage() {
  const { user, loading: authLoading } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const [mounted, setMounted] = useState(false);
  const [settings, setSettings] = useState<NotificationConfig>(DEFAULT_SETTINGS);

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

    if (userData?.notificationSettings) {
      setSettings((prev) => ({
        ...prev,
        ...userData.notificationSettings,
      }));
    }
  }, [user, authLoading, router, userData]);

  const handleToggle = async (key: keyof NotificationConfig, value: boolean) => {
    // Keamanan akun bersifat wajib untuk melindungi user
    if (
      key === "securityNewDevice" ||
      key === "securityPasswordPin" ||
      key === "securityContactUpdates" ||
      key === "securityAlerts"
    ) {
      toast({
        title: "Notifikasi Keamanan Wajib",
        description: "Notifikasi keamanan akun wajib aktif untuk melindungi akun dan saldo Anda.",
      });
      return;
    }

    const newSettings = { ...settings, [key]: value };
    setSettings(newSettings);

    if (userRef) {
      try {
        await updateDoc(userRef, {
          notificationSettings: newSettings,
          updatedAt: new Date().toISOString(),
        });
        toast({
          title: "Pengaturan Disimpan",
          description: "Preferensi notifikasi berhasil diperbarui.",
        });
      } catch (err) {
        console.error("Gagal menyimpan preferensi notifikasi:", err);
      }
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
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-48" />
            </div>
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="p-3.5 rounded-xl border border-slate-100 flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-9 h-9 rounded-xl" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-28" />
                      <Skeleton className="h-3 w-40" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-11 rounded-full shrink-0" />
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
            setDisplayName={() => { }}
            isEditing={false}
            setIsEditing={() => { }}
            handleUpdateProfile={() => { }}
            handleLogout={() => auth.signOut().then(() => router.push("/login"))}
            updating={false}
            activeTab="notifikasi"
          />
        </main>
        <MarketFooter />
      </div>

      {/* Dedicated Mobile View (Tokopedia Style) */}
      <div className="block md:hidden min-h-screen bg-white font-body text-[#212121]">
        {/* Header */}
        <header className="px-4 py-3.5 flex items-center gap-3.5 bg-white sticky top-0 z-30 border-b border-slate-100">
          <button
            type="button"
            onClick={() => router.back()}
            className="p-1 -ml-1 text-[#212121] hover:bg-muted/50 rounded-full transition-colors active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 text-[#212121]" />
          </button>
          <h1 className="text-[17px] font-bold text-[#212121] tracking-tight">Notifikasi</h1>
        </header>

        <main className="px-4 py-4 pb-20 space-y-6">

          {/* 1. Saluran Notifikasi */}
          <section className="space-y-2.5">
            <div className="py-0.5">
              <h3 className="text-[13px] font-bold text-[#212121]">Saluran Notifikasi</h3>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Pilih media pengiriman pesan pemberitahuan akun Anda
              </p>
            </div>

            <div className="space-y-2">
              {/* Push Notifikasi */}
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <Smartphone className="w-4.5 h-4.5 text-slate-700" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#212121]">Push Notifikasi</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Pemberitahuan pop-up langsung di perangkat</p>
                  </div>
                </div>
                <Switch
                  checked={settings.pushEnabled}
                  onCheckedChange={(val) => handleToggle("pushEnabled", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              {/* Email Notifikasi */}
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <Mail className="w-4.5 h-4.5 text-slate-700" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#212121]">Email Notifikasi</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                      Kirim invoice & ringkasan ke {user?.email || "email terdaftar"}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={settings.emailEnabled}
                  onCheckedChange={(val) => handleToggle("emailEnabled", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              {/* Telegram Bot Notifikasi */}
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#229ED9]/10 flex items-center justify-center shrink-0">
                    <Send className="w-4.5 h-4.5 text-[#229ED9]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#212121]">Telegram Bot</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Pemberitahuan instan tanpa delay via bot Telegram</p>
                  </div>
                </div>
                <Switch
                  checked={settings.telegramEnabled}
                  onCheckedChange={(val) => handleToggle("telegramEnabled", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>
            </div>
          </section>

          {/* 2. Update Pesanan & Transaksi */}
          <section className="space-y-2.5 pt-1">
            <div className="py-0.5">
              <h3 className="text-[13px] font-bold text-[#212121]">Update Pesanan & Transaksi</h3>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Status pembayaran, invoice resmi, dan proses penyelesaian pesanan
              </p>
            </div>

            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-2xs">
              {/* Menunggu Pembayaran */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Menunggu Pembayaran</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Instruksi bayar, kode QRIS/Virtual Account, dan hitung mundur batas waktu
                  </p>
                </div>
                <Switch
                  checked={settings.orderPaymentPending}
                  onCheckedChange={(val) => handleToggle("orderPaymentPending", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              {/* Pembayaran Berhasil & Invoice Resmi */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Invoice & Bukti Pembayaran Resmi</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Kuitansi sah transaksi pembayaran (terpisah dari pengiriman data lisensi)
                  </p>
                </div>
                <Switch
                  checked={settings.orderPaidInvoice}
                  onCheckedChange={(val) => handleToggle("orderPaidInvoice", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              {/* Pesanan Selesai */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <PackageCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Pesanan Selesai</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Konfirmasi pesanan telah ditutup dan pelepasan dana escrow ke penjual
                  </p>
                </div>
                <Switch
                  checked={settings.orderCompleted}
                  onCheckedChange={(val) => handleToggle("orderCompleted", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              {/* Pembatalan & Pengembalian Dana */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Pembatalan & Pengembalian Dana</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Pesanan kedaluwarsa atau dibatalkan beserta rincian pengembalian saldo
                  </p>
                </div>
                <Switch
                  checked={settings.orderCancelledRefund}
                  onCheckedChange={(val) => handleToggle("orderCancelledRefund", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              {/* Komplain & Pusat Resolusi */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Pusat Resolusi & Garansi</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Pembaruan status diskusi komplain garansi lisensi digital dari penjual/admin
                  </p>
                </div>
                <Switch
                  checked={settings.orderDisputeUpdates}
                  onCheckedChange={(val) => handleToggle("orderDisputeUpdates", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>
            </div>
          </section>

          {/* 3. Diskon & Promo Voucher */}
          <section className="space-y-2.5 pt-1">
            <div className="py-0.5">
              <h3 className="text-[13px] font-bold text-[#212121]">Diskon & Promo Voucher</h3>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Kupon diskon eksklusif, cashback, dan promo toko favorit
              </p>
            </div>

            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-2xs">
              {/* Voucher Toko Diikuti */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Voucher Toko yang Diikuti</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Kupon diskon & cashback baru yang diterbitkan oleh toko langganan Anda
                  </p>
                </div>
                <Switch
                  checked={settings.followedShopVouchers}
                  onCheckedChange={(val) => handleToggle("followedShopVouchers", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              {/* Flash Sale & Promo Spesial */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Flash Sale & Promo Spesial</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Promo gajian (Payday), diskon tanggal kembar, dan event promo platform
                  </p>
                </div>
                <Switch
                  checked={settings.promotionsFlashSale}
                  onCheckedChange={(val) => handleToggle("promotionsFlashSale", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              {/* Pengingat Voucher Hangus */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <Hourglass className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Pengingat Masa Berlaku Voucher</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Peringatan 24 jam sebelum voucher belanja Anda kedaluwarsa
                  </p>
                </div>
                <Switch
                  checked={settings.voucherExpiringSoon}
                  onCheckedChange={(val) => handleToggle("voucherExpiringSoon", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              {/* Wishlist Price Drop */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Wishlist: Turun Harga & Restock</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Kabar saat produk di wishlist Anda turun harga atau stok lisensinya diisi kembali
                  </p>
                </div>
                <Switch
                  checked={settings.wishlistPriceDrop}
                  onCheckedChange={(val) => handleToggle("wishlistPriceDrop", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>
            </div>
          </section>

          {/* 4. Aktivitas Saldo & Dompet */}
          <section className="space-y-2.5 pt-1">
            <div className="py-0.5">
              <h3 className="text-[13px] font-bold text-[#212121]">Aktivitas Saldo & Dompet</h3>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Riwayat dana masuk, top-up saldo, dan pencairan rekening
              </p>
            </div>

            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-2xs">
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Saldo Masuk & Penjualan</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Konfirmasi saldo bertambah dari top-up atau pencairan dana hasil penjualan
                  </p>
                </div>
                <Switch
                  checked={settings.walletBalanceIn}
                  onCheckedChange={(val) => handleToggle("walletBalanceIn", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>

              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <ArrowUpFromLine className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Penarikan Dana (Withdrawal)</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Status proses transfer penarikan saldo ke rekening bank pribadi Anda
                  </p>
                </div>
                <Switch
                  checked={settings.walletWithdrawal}
                  onCheckedChange={(val) => handleToggle("walletWithdrawal", val)}
                  className="data-[state=checked]:bg-[#00AA5B]"
                />
              </div>
            </div>
          </section>

          {/* 5. Keamanan Akun (Wajib) */}
          <section className="space-y-2.5 pt-1">
            <div className="py-0.5">
              <h3 className="text-[13px] font-bold text-[#212121]">Keamanan Akun</h3>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Perlindungan akun krusial (wajib aktif demi keamanan data & saldo Anda)
              </p>
            </div>

            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-2xs">
              {/* Login Perangkat Baru */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Login Perangkat Baru</p>
                    <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                      Wajib
                    </span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Notifikasi instan saat akun diakses dari ponsel/browser baru lengkap dengan lokasi nyata
                  </p>
                </div>
                <Switch
                  checked={true}
                  disabled
                  className="data-[state=checked]:bg-[#00AA5B] opacity-80 cursor-not-allowed"
                />
              </div>

              {/* Perubahan Password & PIN */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Perubahan Sandi & PIN Transaksi</p>
                    <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                      Wajib
                    </span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Peringatan keamanan saat kata sandi login atau PIN 6-digit dompet diubah
                  </p>
                </div>
                <Switch
                  checked={true}
                  disabled
                  className="data-[state=checked]:bg-[#00AA5B] opacity-80 cursor-not-allowed"
                />
              </div>

              {/* Perubahan Email & Nomor HP */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                    <p className="text-xs font-bold text-[#212121]">Perubahan Email & No. HP</p>
                    <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                      Wajib
                    </span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Konfirmasi penggantian kontak utama akun demi mencegah pengambilalihan akun
                  </p>
                </div>
                <Switch
                  checked={true}
                  disabled
                  className="data-[state=checked]:bg-[#00AA5B] opacity-80 cursor-not-allowed"
                />
              </div>
            </div>
          </section>

          {/* 6. Toko Saya (Khusus Penjual) */}
          {hasShop && (
            <section className="space-y-2.5 pt-1">
              <div className="py-0.5">
                <h3 className="text-[13px] font-bold text-[#212121]">Aktivitas Toko (Penjual)</h3>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  Notifikasi operasional untuk mengelola penjualan produk digital Anda
                </p>
              </div>

              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-2xs">
                {/* Pesanan Baru Masuk */}
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                      <p className="text-xs font-bold text-[#212121]">Pesanan Baru Masuk</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Pemberitahuan kilat saat pembeli melakukan checkout produk toko Anda
                    </p>
                  </div>
                  <Switch
                    checked={settings.sellerNewOrders}
                    onCheckedChange={(val) => handleToggle("sellerNewOrders", val)}
                    className="data-[state=checked]:bg-[#00AA5B]"
                  />
                </div>

                {/* Chat & Pertanyaan Pembeli */}
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <p className="text-xs font-bold text-[#212121]">Chat & Diskusi Pembeli</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Pesan baru dari calon pembeli terkait aktivasi atau konsultasi produk
                    </p>
                  </div>
                  <Switch
                    checked={settings.sellerChat}
                    onCheckedChange={(val) => handleToggle("sellerChat", val)}
                    className="data-[state=checked]:bg-[#00AA5B]"
                  />
                </div>

                {/* Stok Lisensi Menipis / Habis */}
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <Boxes className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                      <p className="text-xs font-bold text-[#212121]">Peringatan Stok Lisensi Menipis</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Peringatan otomatis saat stok kode lisensi atau akun digital tersisa sedikit/habis
                    </p>
                  </div>
                  <Switch
                    checked={settings.sellerLowStock}
                    onCheckedChange={(val) => handleToggle("sellerLowStock", val)}
                    className="data-[state=checked]:bg-[#00AA5B]"
                  />
                </div>

                {/* Ulasan & Rating Baru */}
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <p className="text-xs font-bold text-[#212121]">Ulasan & Penilaian Baru</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Pemberitahuan saat pembeli memberi bintang dan testimoni kepuasan
                    </p>
                  </div>
                  <Switch
                    checked={settings.sellerReviews}
                    onCheckedChange={(val) => handleToggle("sellerReviews", val)}
                    className="data-[state=checked]:bg-[#00AA5B]"
                  />
                </div>
              </div>
            </section>
          )}

          {/* Privacy Note */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              Anda dapat mengubah preferensi notifikasi ini kapan saja. Notifikasi verifikasi keamanan akun, perubahan kata sandi, dan tagihan invoice resmi akan tetap dikirimkan demi keselamatan transaksi Anda.
            </p>
          </div>
        </main>
      </div>
    </>
  );
}
