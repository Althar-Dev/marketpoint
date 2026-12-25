"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { doc, updateDoc, deleteDoc, serverTimestamp, collection, query, where, getDocs } from "firebase/firestore";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Camera,
  MapPin,
  Phone,
  Globe,
  ShieldCheck,
  Clock,
  Loader2,
  Image as ImageIcon,
  Instagram,
  Facebook,
  CheckCircle2,
  AlertCircle,
  XCircle,
  RefreshCw,
  ShieldAlert,
  Mail,
  Send,
  Youtube,
  Twitter,
  Headphones,
  Sparkles,
  FileText,
  Store,
  ExternalLink,
  Trash2,
  AlertTriangle,
  ArrowRightLeft,
  UserCheck,
  UserPlus,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Image from "next/image";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Icon } from "@iconify/react";
import { cn } from "@/lib/utils";
import { useMerchantShop } from "@/context/merchant-context";

export default function MerchantSettingsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploading, setUploading] = useState<{ type: 'logo' | 'banner' | null }>({ type: null });

  // Tab, Delete & Transfer states
  const [activeTab, setActiveTab] = useState("profil");
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Transfer states
  const [isTransferDialogOpen, setIsTransferDialogOpen] = useState(false);
  const [targetEmail, setTargetEmail] = useState("");
  const [transferConfirmText, setTransferConfirmText] = useState("");
  const [keepAsStaff, setKeepAsStaff] = useState(false);
  const [isCheckingRecipient, setIsCheckingRecipient] = useState(false);
  const [recipientInfo, setRecipientInfo] = useState<{
    uid: string;
    name: string;
    email: string;
    photoURL?: string;
  } | null>(null);
  const [recipientError, setRecipientError] = useState<string | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  const {
    shopId,
    isOwner,
    isStaff,
    staffRole,
    loading: merchantLoading
  } = useMerchantShop();

  const activeShopId = shopId || user?.uid;

  // Slug checking states
  const [isSlugAvailable, setIsSlugAvailable] = useState<boolean | null>(null);
  const [isCheckingSlug, setIsCheckingSlug] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const shopRef = useMemoFirebase(() => {
    if (!activeShopId) return null;
    return doc(db, "shops", activeShopId);
  }, [db, activeShopId]);

  const { data: shop, loading: shopLoading } = useDoc(shopRef);

  // Form states
  const [shopData, setShopData] = useState({
    name: "",
    slug: "",
    tagline: "",
    description: "",
    warrantyPolicy: "",
    whatsapp: "",
    email: "",
    website: "",
    location: {
      province: "",
      city: "",
      district: "",
      address: "",
      postalCode: ""
    },
    socials: {
      instagram: "",
      facebook: "",
      tiktok: "",
      youtube: "",
      telegram: "",
      twitter: ""
    },
    operational: {
      isAutoClose: false,
      supportNote: "",
      schedule: [
        { day: "Senin", open: "08:00", close: "20:00", active: true },
        { day: "Selasa", open: "08:00", close: "20:00", active: true },
        { day: "Rabu", open: "08:00", close: "20:00", active: true },
        { day: "Kamis", open: "08:00", close: "20:00", active: true },
        { day: "Jumat", open: "08:00", close: "20:00", active: true },
        { day: "Sabtu", open: "09:00", close: "17:00", active: true },
        { day: "Minggu", open: "00:00", close: "00:00", active: false },
      ]
    },
    logoUrl: "",
    bannerUrl: ""
  });

  useEffect(() => {
    setMounted(true);
    if (shop) {
      setShopData({
        name: shop.name || "",
        slug: shop.slug || "",
        tagline: shop.tagline || "",
        description: shop.description || "",
        warrantyPolicy: shop.warrantyPolicy || "",
        whatsapp: shop.whatsapp || "",
        email: shop.email || "",
        website: shop.website || "",
        location: {
          province: shop.location?.province || "",
          city: shop.location?.city || "",
          district: shop.location?.district || "",
          address: shop.location?.address || "",
          postalCode: shop.location?.postalCode || ""
        },
        socials: {
          instagram: shop.socials?.instagram || "",
          facebook: shop.socials?.facebook || "",
          tiktok: shop.socials?.tiktok || "",
          youtube: shop.socials?.youtube || "",
          telegram: shop.socials?.telegram || "",
          twitter: shop.socials?.twitter || ""
        },
        operational: {
          isAutoClose: shop.operational?.isAutoClose ?? false,
          supportNote: shop.operational?.supportNote || "",
          schedule: shop.operational?.schedule && Array.isArray(shop.operational.schedule) && shop.operational.schedule.length > 0
            ? shop.operational.schedule
            : [
              { day: "Senin", open: "08:00", close: "20:00", active: true },
              { day: "Selasa", open: "08:00", close: "20:00", active: true },
              { day: "Rabu", open: "08:00", close: "20:00", active: true },
              { day: "Kamis", open: "08:00", close: "20:00", active: true },
              { day: "Jumat", open: "08:00", close: "20:00", active: true },
              { day: "Sabtu", open: "09:00", close: "17:00", active: true },
              { day: "Minggu", open: "00:00", close: "00:00", active: false },
            ]
        },
        logoUrl: shop.logoUrl || "",
        bannerUrl: shop.bannerUrl || ""
      });
    }
  }, [shop]);

  // Debounced Slug Check
  useEffect(() => {
    if (!mounted || !shopData.slug) {
      setIsSlugAvailable(null);
      return;
    }

    // Don't check if it's the current slug
    if (shopData.slug === shop?.slug) {
      setIsSlugAvailable(true);
      return;
    }

    const checkSlug = async () => {
      setIsCheckingSlug(true);
      try {
        const q = query(collection(db, "shops"), where("slug", "==", shopData.slug));
        const querySnapshot = await getDocs(q);
        setIsSlugAvailable(querySnapshot.empty);
      } catch (error) {
        console.error("Error checking slug:", error);
      } finally {
        setIsCheckingSlug(false);
      }
    };

    const timeoutId = setTimeout(checkSlug, 600);
    return () => clearTimeout(timeoutId);
  }, [shopData.slug, shop?.slug, db, mounted]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'logo' | 'banner') => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading({ type });
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', type);
    formData.append('folder', type);

    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const data = await res.json();

      if (res.ok && data.url) {
        if (type === 'logo') setShopData(prev => ({ ...prev, logoUrl: data.url }));
        else setShopData(prev => ({ ...prev, bannerUrl: data.url }));

        toast({ title: "Berhasil", description: "Gambar berhasil diperbarui." });
      } else {
        throw new Error(data.error || 'Upload failed');
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal Mengunggah", description: error.message });
    } finally {
      setUploading({ type: null });
      if (e.target) e.target.value = '';
    }
  };

  const handleUpdateShop = async () => {
    if (!user || !shopRef || isSlugAvailable === false) return;
    setIsSubmitting(true);
    try {
      await updateDoc(shopRef, {
        ...shopData,
        updatedAt: serverTimestamp(),
      });
      user.getIdToken().then((token) =>
        fetch("/api/shops", {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ shopId: activeShopId || user.uid, ...shopData }),
        })
      ).catch(() => {});
      toast({
        title: "Berhasil Diperbarui",
        description: "Informasi toko Anda telah berhasil disimpan.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Memperbarui",
        description: error.message || "Terjadi kesalahan saat menyimpan perubahan.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isDeletionScheduled = shop?.deletionStatus === "SCHEDULED";
  const deletionScheduledDate = shop?.deletionScheduledAt ? new Date(shop.deletionScheduledAt) : null;
  const remainingDeleteMs = deletionScheduledDate ? deletionScheduledDate.getTime() - Date.now() : 0;
  const remainingDeleteDays = Math.max(0, Math.ceil(remainingDeleteMs / (1000 * 60 * 60 * 24)));
  const isReadyForFinalPurge = isDeletionScheduled && deletionScheduledDate !== null && remainingDeleteMs <= 0;

  const handleDeleteShop = async (action: "schedule" | "purge" = "schedule") => {
    if (!activeShopId || !user) return;
    const cleanInput = deleteConfirmText.trim().toLowerCase();
    const expectedName = (shopData.name || "").trim().toLowerCase();

    if (cleanInput !== expectedName && cleanInput !== "hapus toko" && cleanInput !== "hapus") {
      setDeleteError(`Ketik "${shopData.name || "HAPUS TOKO"}" untuk konfirmasi.`);
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/my-shop/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shopId: activeShopId,
          confirmationName: deleteConfirmText.trim(),
          action,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memproses penghapusan toko.");
      }

      if (data.mode === "SCHEDULED") {
        toast({
          title: "Toko Ditangguhkan (Masa Tenggang 14 Hari)",
          description:
            data.message ||
            "Toko ditangguhkan selama 14 hari sebelum dihapus permanen. Anda masih dapat memulihkan toko sebelum batas waktu berakhir.",
        });
        setIsDeleteDialogOpen(false);
        setDeleteConfirmText("");
        return;
      }

      // Final purge completed — local client Firestore cleanup fallback
      try {
        if (db) {
          await deleteDoc(doc(db, "shops", activeShopId));
          await updateDoc(doc(db, "users", user.uid), {
            hasShop: false,
            hasOwnShop: false,
            activeShopId: null,
            shopSlug: null,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (fsErr) {
        console.warn("[CLIENT FS CLEANUP WARN]", fsErr);
      }

      if (typeof window !== "undefined") {
        localStorage.removeItem("active_merchant_shop_id");
      }

      toast({
        title: "Toko Berhasil Dihapus Permanen",
        description:
          data.message ||
          "Toko, seluruh katalog produk, serta file & gambar terkait telah dihapus secara permanen.",
      });

      setIsDeleteDialogOpen(false);
      router.replace("/profile");
    } catch (err: any) {
      console.error("Error deleting shop:", err);
      setDeleteError(err.message || "Gagal memproses penghapusan toko.");
      toast({
        title: "Gagal Menghapus Toko",
        description: err.message || "Terjadi kesalahan saat menghapus toko.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRestoreShop = async () => {
    if (!activeShopId || !user) return;
    setIsRestoring(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/my-shop/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shopId: activeShopId,
          action: "restore",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memulihkan toko.");
      }
      toast({
        title: "Toko Berhasil Dipulihkan!",
        description:
          data.message ||
          "Masa penangguhan dibatalkan. Toko dan produk Anda kini aktif kembali.",
      });
    } catch (err: any) {
      toast({
        title: "Gagal Memulihkan Toko",
        description: err.message || "Terjadi kesalahan saat memulihkan toko.",
        variant: "destructive",
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleCheckRecipient = async (emailToCheck: string) => {
    const clean = emailToCheck.trim().toLowerCase();
    if (!clean) {
      setRecipientError("Silakan masukkan email pengguna penerima.");
      setRecipientInfo(null);
      return;
    }

    if (user?.email && clean === user.email.toLowerCase()) {
      setRecipientError("Anda tidak dapat mentransfer toko ke akun email Anda sendiri.");
      setRecipientInfo(null);
      return;
    }

    if (!db) return;

    setIsCheckingRecipient(true);
    setRecipientError(null);
    setRecipientInfo(null);

    try {
      const q = query(collection(db, "users"), where("email", "==", clean));
      const snap = await getDocs(q);
      if (snap.empty) {
        setRecipientError(`Pengguna dengan email "${clean}" tidak ditemukan di MarketPoint.`);
        return;
      }

      const docSnap = snap.docs[0];
      const d = docSnap.data();

      if (docSnap.id === user?.uid) {
        setRecipientError("Anda tidak dapat mentransfer toko ke akun sendiri.");
        return;
      }

      if (d.hasShop === true) {
        setRecipientError(`Pengguna (${clean}) sudah memiliki toko aktif di MarketPoint.`);
        return;
      }

      setRecipientInfo({
        uid: docSnap.id,
        name: d.displayName || d.name || clean.split("@")[0],
        email: clean,
        photoURL: d.photoURL || "",
      });
    } catch (err: any) {
      setRecipientError(err.message || "Gagal memeriksa data pengguna penerima.");
    } finally {
      setIsCheckingRecipient(false);
    }
  };

  const handleTransferShop = async () => {
    if (!activeShopId || !user || !recipientInfo) return;
    const cleanInput = transferConfirmText.trim().toLowerCase();
    const expectedName = (shopData.name || "").trim().toLowerCase();

    if (cleanInput !== expectedName && cleanInput !== "transfer toko" && cleanInput !== "transfer") {
      setTransferError(`Ketik "${shopData.name || "TRANSFER TOKO"}" untuk konfirmasi.`);
      return;
    }

    setIsTransferring(true);
    setTransferError(null);

    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/my-shop/transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shopId: activeShopId,
          targetEmail: recipientInfo.email,
          confirmationName: transferConfirmText.trim(),
          keepAsStaff,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal mentransfer kepemilikan toko.");
      }

      if (typeof window !== "undefined") {
        localStorage.removeItem("active_merchant_shop_id");
      }

      toast({
        title: "Transfer Toko Berhasil",
        description: `Kepemilikan toko "${shopData.name}" berhasil dialihkan kepada ${recipientInfo.email}.`,
      });

      setIsTransferDialogOpen(false);
      if (keepAsStaff) {
        router.replace("/my-shop");
      } else {
        router.replace("/profile");
      }
    } catch (err: any) {
      console.error("Error transferring shop:", err);
      setTransferError(err.message || "Terjadi kesalahan saat mentransfer toko.");
      toast({
        title: "Gagal Mentransfer Toko",
        description: err.message || "Terjadi kesalahan saat mentransfer toko.",
        variant: "destructive",
      });
    } finally {
      setIsTransferring(false);
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
    setShopData({ ...shopData, slug: val });
  };

  // Quick schedule presets
  const handleSetAll24Hours = () => {
    const newSched = shopData.operational.schedule.map(item => ({
      ...item,
      active: true,
      open: "00:00",
      close: "23:59"
    }));
    setShopData(prev => ({
      ...prev,
      operational: { ...prev.operational, schedule: newSched }
    }));
    toast({ title: "Jadwal Diperbarui", description: "Semua hari diatur buka 24 jam nonstop." });
  };

  const handleSetStandardHours = () => {
    const newSched = shopData.operational.schedule.map(item => ({
      ...item,
      active: item.day !== "Minggu",
      open: "08:00",
      close: "20:00"
    }));
    setShopData(prev => ({
      ...prev,
      operational: { ...prev.operational, schedule: newSched }
    }));
    toast({ title: "Jadwal Diperbarui", description: "Senin - Sabtu (08:00 - 20:00), Minggu libur." });
  };

  const handleSetWeekdaysOnly = () => {
    const newSched = shopData.operational.schedule.map(item => ({
      ...item,
      active: item.day !== "Sabtu" && item.day !== "Minggu",
      open: "09:00",
      close: "17:00"
    }));
    setShopData(prev => ({
      ...prev,
      operational: { ...prev.operational, schedule: newSched }
    }));
    toast({ title: "Jadwal Diperbarui", description: "Senin - Jumat (09:00 - 17:00), akhir pekan libur." });
  };

  if (!mounted || authLoading || shopLoading || merchantLoading) {
    return (
      <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A]">
        <div className="max-w-7xl mx-auto space-y-5">
          <Skeleton className="hidden sm:block h-8 w-48 rounded-xl" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
            <Skeleton className="lg:col-span-4 h-[300px] rounded-2xl" />
            <Skeleton className="lg:col-span-8 h-[560px] rounded-2xl" />
          </div>
        </div>
      </main>
    );
  }

  // Permission guard: Only Owner & Co-Owner can change shop settings
  if (isStaff && staffRole !== "CO_OWNER") {
    return (
      <main className="flex-1 p-4 md:p-8 flex items-center justify-center min-h-[70vh] bg-white dark:bg-[#0A0A0A]">
        <Card className="max-w-md w-full border border-border/70 dark:border-white/[0.08] shadow-sm rounded-2xl p-6 text-center space-y-4 bg-white dark:bg-[#141414]">
          <div className="h-14 w-14 rounded-2xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-200/70 dark:border-amber-500/20">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-base font-headline font-bold text-foreground">Akses Pengaturan Dibatasi</h2>
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
              Halaman <b>Pengaturan Toko</b> hanya dapat diakses oleh <b>Pemilik Toko</b> dan <b>Co-Owner</b>.
            </p>
          </div>
          <Button asChild className="w-full bg-[#00AA5B] hover:bg-[#00924c] text-white rounded-xl text-xs font-bold h-9 shadow-xs">
            <Link href="/my-shop">Kembali ke Dashboard Toko</Link>
          </Button>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 bg-white dark:bg-[#0A0A0A] pb-24 sm:pb-12">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6">

        {/* Top Header Bar (Desktop) */}
        <div className="hidden sm:flex items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl lg:text-2xl font-headline font-bold tracking-tight text-foreground">
              Pengaturan Toko
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Kelola profil, deskripsi, jam operasional, kontak media sosial, dan alamat toko Anda.
            </p>
          </div>
          {activeTab !== "danger" && (
            <Button
              onClick={handleUpdateShop}
              disabled={isSubmitting || isCheckingSlug || isSlugAvailable === false}
              className="h-9 px-5 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 font-bold text-white text-xs gap-2 shadow-xs disabled:opacity-50 cursor-pointer shrink-0"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              Simpan Perubahan
            </Button>
          )}
        </div>

        {/* Banner Masa Tenggang Penghapusan 14 Hari */}
        {isDeletionScheduled && (
          <Card className="border border-rose-300/80 dark:border-rose-500/35 bg-rose-50/70 dark:bg-rose-500/10 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-headline font-bold text-foreground">
                    Toko Sedang Ditangguhkan (Menuju Penghapusan Permanen)
                  </p>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {isReadyForFinalPurge ? (
                      <>
                        Masa tenggang <strong>14 hari</strong> telah selesai. Jika tidak ada komplain atau kendala pelanggan, Anda dapat menyelesaikan penghapusan permanen atau memulihkan toko.
                      </>
                    ) : (
                      <>
                        Tersisa <strong className="text-rose-600 dark:text-rose-400 tabular-nums">{remainingDeleteDays} hari lagi</strong>{" "}
                        (dijadwalkan hapus permanen pada{" "}
                        <strong className="text-foreground">
                          {deletionScheduledDate?.toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          })}
                        </strong>
                        ). Selama masa ini seluruh produk dinonaktifkan sementara dan Anda masih dapat memulihkan toko kapan saja.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  onClick={handleRestoreShop}
                  disabled={isRestoring}
                  className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold text-xs gap-1.5 cursor-pointer"
                >
                  {isRestoring ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  Pulihkan Toko
                </Button>
                {isReadyForFinalPurge && isOwner && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      setDeleteConfirmText("");
                      setDeleteError(null);
                      setIsDeleteDialogOpen(true);
                    }}
                    className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Permanen
                  </Button>
                )}
              </div>
            </div>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">

          {/* Visual Identity Section */}
          <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
            <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
              {/* Card Avatar & Detail */}
              <CardContent className="p-5 sm:p-6">
                <div className="flex flex-col items-center text-center space-y-3">
                  <div className="h-20 w-20 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.1] shadow-sm overflow-hidden relative group">
                    {shopData.logoUrl ? (
                      <Image src={shopData.logoUrl} alt="Logo" fill className="object-cover" />
                    ) : (
                      <div className="w-full h-full bg-[#00AA5B] flex items-center justify-center">
                        <span className="text-2xl font-headline font-bold text-white uppercase">{shopData.name.substring(0, 1) || "T"}</span>
                      </div>
                    )}
                    {/* Desktop Hover Overlay */}
                    <div
                      className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity hidden sm:flex items-center justify-center cursor-pointer"
                      onClick={() => logoInputRef.current?.click()}
                      title="Ganti Logo Toko"
                    >
                      {uploading.type === "logo" ? <Loader2 className="w-5 h-5 text-white animate-spin" /> : <Camera className="w-5 h-5 text-white" />}
                    </div>
                    {/* Mobile Touch Indicator */}
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="sm:hidden absolute bottom-1 right-1 bg-[#00AA5B] text-white rounded-md p-1 shadow-sm"
                      title="Ganti Logo"
                    >
                      <Camera className="w-3 h-3" />
                    </button>
                    <input type="file" ref={logoInputRef} className="hidden" accept="image/*" onChange={(e) => handleFileUpload(e, "logo")} />
                  </div>

                  <div>
                    <h3 className="text-sm font-headline font-bold text-foreground truncate max-w-[220px]">
                      {shopData.name || "Nama Toko"}
                    </h3>
                    <p className="text-xs text-[#00AA5B] font-semibold">@{shopData.slug || "slug"}</p>
                    {shopData.tagline && (
                      <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1 italic">
                        &quot;{shopData.tagline}&quot;
                      </p>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => logoInputRef.current?.click()}
                    disabled={uploading.type === "logo"}
                    className="h-8 px-3 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] bg-transparent hover:bg-neutral-50 dark:hover:bg-white/[0.05] gap-1.5 cursor-pointer"
                  >
                    {uploading.type === "logo" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                    {uploading.type === "logo" ? "Mengunggah..." : "Ganti Logo Toko"}
                  </Button>
                </div>

                <div className="mt-5 pt-3.5 border-t border-border/60 dark:border-white/[0.06] flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Tautan Toko</span>
                  <Button variant="ghost" size="sm" asChild className="h-8 px-2.5 text-xs font-bold text-[#00AA5B] hover:text-[#00AA5B] hover:bg-[#00AA5B]/10 rounded-lg">
                    <Link href={`/${shopData.slug || shop?.slug || ""}`} target="_blank">
                      Lihat Toko <ExternalLink className="w-3 h-3 ml-1" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Branding Tip Card */}
            <Card className="border border-emerald-200/70 dark:border-emerald-500/20 shadow-xs rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 p-4">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-[11px] font-bold text-[#00AA5B] uppercase tracking-wider">Tips Logo Toko</p>
                  <p className="text-xs text-foreground/80 leading-relaxed">
                    Gunakan logo rasio <b>1:1 (persegi)</b> minimal <b>300×300px</b> agar tampil tajam di desktop & HP.
                  </p>
                </div>
              </div>
            </Card>

            {/* Ownership & Danger Zone Quick Card */}
            {isOwner && (
              <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden divide-y divide-border/60 dark:divide-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("danger");
                    setIsTransferDialogOpen(true);
                  }}
                  className="w-full p-4 flex items-center gap-3 text-left hover:bg-neutral-50/80 dark:hover:bg-white/[0.03] transition-colors group cursor-pointer"
                >
                  <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Icon icon="solar:square-transfer-horizontal-bold-duotone" className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-foreground group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      Transfer Toko
                    </p>
                    <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2">
                      Alihkan kepemilikan toko ke pengguna MarketPointID lain.
                    </p>
                  </div>
                  <Icon
                    icon="ph:caret-right-bold"
                    className="w-4 h-4 text-muted-foreground/60 group-hover:text-indigo-500 transition-all group-hover:translate-x-0.5 shrink-0"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("danger")}
                  className="w-full p-4 flex items-center gap-3 text-left hover:bg-neutral-50/80 dark:hover:bg-white/[0.03] transition-colors group cursor-pointer"
                >
                  <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-foreground group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
                      Hapus Toko
                    </p>
                    <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2">
                      Tutup dan hapus toko serta seluruh produk selamanya.
                    </p>
                  </div>
                  <Icon
                    icon="ph:caret-right-bold"
                    className="w-4 h-4 text-muted-foreground/60 group-hover:text-rose-500 transition-all group-hover:translate-x-0.5 shrink-0"
                  />
                </button>
              </Card>
            )}
          </div>

          {/* Forms Section */}
          <div className="lg:col-span-8">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <Card className="border border-border/70 dark:border-white/[0.08] shadow-xs rounded-2xl bg-white dark:bg-[#141414] overflow-hidden">
                {/* Scrollable Tabs Header Bar */}
                <TabsList className="w-full justify-start h-12 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] rounded-none px-3 sm:px-5 gap-2 sm:gap-5 overflow-x-auto no-scrollbar">
                  <TabsTrigger value="profil" className="px-2 h-full rounded-none border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-[#00AA5B] data-[state=active]:text-[#00AA5B] data-[state=active]:bg-transparent data-[state=active]:shadow-none font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer">
                    Profil & Deskripsi
                  </TabsTrigger>
                  <TabsTrigger value="operasional" className="px-2 h-full rounded-none border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-[#00AA5B] data-[state=active]:text-[#00AA5B] data-[state=active]:bg-transparent data-[state=active]:shadow-none font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer">
                    Jam Operasional & Support
                  </TabsTrigger>
                  <TabsTrigger value="kontak" className="px-2 h-full rounded-none border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-[#00AA5B] data-[state=active]:text-[#00AA5B] data-[state=active]:bg-transparent data-[state=active]:shadow-none font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer">
                    Kontak & Media Sosial
                  </TabsTrigger>
                  <TabsTrigger value="alamat" className="px-2 h-full rounded-none border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-[#00AA5B] data-[state=active]:text-[#00AA5B] data-[state=active]:bg-transparent data-[state=active]:shadow-none font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer">
                    Alamat & Lokasi
                  </TabsTrigger>
                  <TabsTrigger value="danger" className="px-2 h-full rounded-none border-b-2 border-transparent text-muted-foreground hover:text-rose-500 data-[state=active]:border-rose-500 data-[state=active]:text-rose-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none font-bold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer">
                    <Icon icon="solar:square-transfer-horizontal-bold-duotone" className="w-4 h-4" />
                    Transfer & Hapus Toko
                  </TabsTrigger>
                </TabsList>

                {/* ========================================================================= */}
                {/* TAB 1: PROFIL & DESKRIPSI                                                */}
                {/* ========================================================================= */}
                <TabsContent value="profil" className="p-4 sm:p-6 mt-0 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5">
                        Nama Toko
                      </Label>
                      <Input
                        value={shopData.name}
                        onChange={(e) => setShopData({ ...shopData, name: e.target.value })}
                        placeholder="Contoh: Digital Prima Store"
                        className="h-10 rounded-xl text-xs font-semibold bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5">
                        Slogan / Tagline Toko
                      </Label>
                      <div className="relative">
                        <Sparkles className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                        <Input
                          value={shopData.tagline}
                          onChange={(e) => setShopData({ ...shopData, tagline: e.target.value })}
                          placeholder="Contoh: Lisensi Resmi 100% & Aktivasi Instan 24 Jam"
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Slug input */}
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5">
                      Slug Toko (URL Halaman)
                    </Label>
                    <div className="relative">
                      <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      <Input
                        value={shopData.slug}
                        onChange={handleSlugChange}
                        placeholder="nama-toko"
                        className={cn(
                          "h-10 pl-9 rounded-xl text-xs font-semibold bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08] transition-all",
                          isSlugAvailable === true && shopData.slug !== shop?.slug && "border-emerald-500 focus-visible:ring-emerald-500/20",
                          isSlugAvailable === false && "border-red-500 focus-visible:ring-red-500/20"
                        )}
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {isCheckingSlug && <RefreshCw className="w-3.5 h-3.5 text-muted-foreground animate-spin" />}
                        {isSlugAvailable === true && shopData.slug !== shop?.slug && !isCheckingSlug && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                        {isSlugAvailable === false && !isCheckingSlug && <XCircle className="w-4 h-4 text-red-500" />}
                      </div>
                    </div>
                    <div className="flex items-center justify-between min-h-[16px] flex-wrap gap-1">
                      <p className="text-[11px] text-muted-foreground ml-0.5 break-all">
                        Tautan Halaman: <span className="font-semibold text-foreground">marketpoint.id/{shopData.slug || "..."}</span>
                      </p>
                      {isSlugAvailable === false && !isCheckingSlug && (
                        <p className="text-[11px] font-bold text-red-500">Slug sudah digunakan.</p>
                      )}
                      {isSlugAvailable === true && shopData.slug !== shop?.slug && !isCheckingSlug && (
                        <p className="text-[11px] font-bold text-emerald-500">Slug tersedia!</p>
                      )}
                    </div>
                  </div>

                  {/* Complete Description */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5">
                        Deskripsi Lengkap Toko
                      </Label>
                      <span className="text-[11px] text-muted-foreground hidden sm:inline">Ditampilkan di tab &quot;Tentang Toko&quot;</span>
                    </div>
                    <Textarea
                      value={shopData.description}
                      onChange={(e) => setShopData({ ...shopData, description: e.target.value })}
                      placeholder="Ceritakan spesialisasi toko Anda, keaslian lisensi produk, jam respon pelayanan, dan keuntungan berbelanja di toko Anda..."
                      className="min-h-[110px] rounded-xl text-xs leading-relaxed resize-y bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                    />
                  </div>

                  {/* Warranty & Store Policy */}
                  <div className="space-y-1.5 pt-3 border-t border-border/60 dark:border-white/[0.06]">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#00AA5B]" />
                        Kebijakan & Ketentuan Garansi Toko (Opsional)
                      </Label>
                      <span className="text-[11px] text-muted-foreground hidden sm:inline">Tampil di Tentang Toko</span>
                    </div>
                    <Textarea
                      value={shopData.warrantyPolicy}
                      onChange={(e) => setShopData({ ...shopData, warrantyPolicy: e.target.value })}
                      placeholder="Contoh: Garansi replace baru 30 hari jika lisensi mengalami kendala. Panduan instalasi didampingi tim hingga berhasil. Refund berlaku bila kode tidak dapat diaktivasi."
                      className="min-h-[90px] rounded-xl text-xs leading-relaxed resize-y bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                    />
                  </div>
                </TabsContent>

                {/* ========================================================================= */}
                {/* TAB 2: JAM OPERASIONAL & SUPPORT                                         */}
                {/* ========================================================================= */}
                <TabsContent value="operasional" className="p-4 sm:p-6 mt-0 space-y-5">
                  {/* Auto Close Setting */}
                  <div className="flex items-start sm:items-center justify-between p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 gap-3">
                    <div className="flex items-start sm:items-center gap-3">
                      <div className="h-9 w-9 rounded-xl bg-white dark:bg-[#141414] border border-amber-200/70 dark:border-amber-500/20 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                        <Clock className="w-4 h-4 text-amber-500" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-foreground">Tutup Toko Otomatis</p>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          Nonaktifkan pesanan secara otomatis di luar jadwal operasional.
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={shopData.operational.isAutoClose}
                      onCheckedChange={(val) =>
                        setShopData({
                          ...shopData,
                          operational: { ...shopData.operational, isAutoClose: val }
                        })
                      }
                      className="data-[state=checked]:bg-[#00AA5B] shrink-0 mt-0.5 sm:mt-0"
                    />
                  </div>

                  {/* Support Response Note */}
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                      <Headphones className="w-3.5 h-3.5 text-[#00AA5B]" />
                      Catatan Layanan Dukungan & Jam Respon Chat
                    </Label>
                    <Textarea
                      value={shopData.operational.supportNote}
                      onChange={(e) =>
                        setShopData({
                          ...shopData,
                          operational: { ...shopData.operational, supportNote: e.target.value }
                        })
                      }
                      placeholder="Contoh: Pengiriman pesanan instan 24 jam. Layanan chat aktif setiap hari pukul 08:00 - 22:00 WIB (Respon < 10 menit)."
                      className="min-h-[85px] rounded-xl text-xs leading-relaxed resize-y bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                    />
                  </div>

                  {/* Weekly Schedule Section */}
                  <div className="space-y-3 pt-3 border-t border-border/60 dark:border-white/[0.06]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <h4 className="text-xs font-bold text-foreground uppercase tracking-wider ml-0.5">
                          Jadwal Mingguan Toko
                        </h4>
                        <p className="text-[11px] text-muted-foreground ml-0.5 mt-0.5">
                          Atur hari aktif dan jam operasional toko Anda.
                        </p>
                      </div>

                      {/* Quick preset buttons */}
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleSetAll24Hours}
                          className="h-8 text-[11px] font-semibold rounded-xl border-[#00AA5B]/40 text-[#00AA5B] bg-transparent hover:bg-[#00AA5B]/10 cursor-pointer shrink-0"
                        >
                          Buka 24 Jam
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleSetStandardHours}
                          className="h-8 text-[11px] font-semibold rounded-xl border-border/70 dark:border-white/[0.08] bg-transparent hover:bg-neutral-50 dark:hover:bg-white/[0.05] cursor-pointer shrink-0"
                        >
                          Senin-Sabtu (08-20)
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleSetWeekdaysOnly}
                          className="h-8 text-[11px] font-semibold rounded-xl border-border/70 dark:border-white/[0.08] bg-transparent hover:bg-neutral-50 dark:hover:bg-white/[0.05] cursor-pointer shrink-0"
                        >
                          Senin-Jumat (09-17)
                        </Button>
                      </div>
                    </div>

                    {/* Responsive Day Rows */}
                    <div className="space-y-2 pt-1">
                      {shopData.operational.schedule.map((item, idx) => (
                        <div
                          key={idx}
                          className={cn(
                            "p-3 rounded-xl border transition-colors space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:justify-between",
                            item.active
                              ? "border-border/70 dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0F0F0F]"
                              : "border-border/40 dark:border-white/[0.04] bg-neutral-100/50 dark:bg-white/[0.02] opacity-75"
                          )}
                        >
                          <div className="flex items-center justify-between sm:justify-start gap-3">
                            <div className="flex items-center gap-3">
                              <Switch
                                checked={item.active}
                                className="data-[state=checked]:bg-[#00AA5B]"
                                onCheckedChange={(val) => {
                                  const newSched = [...shopData.operational.schedule];
                                  newSched[idx].active = val;
                                  setShopData({
                                    ...shopData,
                                    operational: { ...shopData.operational, schedule: newSched }
                                  });
                                }}
                              />
                              <span
                                className={cn(
                                  "text-xs font-bold",
                                  item.active ? "text-foreground" : "text-muted-foreground line-through"
                                )}
                              >
                                {item.day}
                              </span>
                            </div>
                            <span className={cn(
                              "text-[10px] font-semibold px-2 py-0.5 rounded-md sm:hidden",
                              item.active
                                ? "bg-emerald-500/15 text-[#00AA5B]"
                                : "bg-neutral-200/70 dark:bg-white/[0.06] text-muted-foreground"
                            )}>
                              {item.active ? "Buka" : "Libur"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/50 dark:border-white/[0.05]">
                            <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
                              <span className="text-[11px] text-muted-foreground font-medium">Buka</span>
                              <Input
                                type="time"
                                value={item.open}
                                disabled={!item.active}
                                onChange={(e) => {
                                  const newSched = [...shopData.operational.schedule];
                                  newSched[idx].open = e.target.value;
                                  setShopData({
                                    ...shopData,
                                    operational: { ...shopData.operational, schedule: newSched }
                                  });
                                }}
                                className="h-8 w-full sm:w-28 rounded-lg text-xs font-semibold tabular-nums bg-white dark:bg-[#141414] border-border/70 dark:border-white/[0.08]"
                              />
                            </div>
                            <span className="text-xs text-muted-foreground font-bold">-</span>
                            <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
                              <span className="text-[11px] text-muted-foreground font-medium">Tutup</span>
                              <Input
                                type="time"
                                value={item.close}
                                disabled={!item.active}
                                onChange={(e) => {
                                  const newSched = [...shopData.operational.schedule];
                                  newSched[idx].close = e.target.value;
                                  setShopData({
                                    ...shopData,
                                    operational: { ...shopData.operational, schedule: newSched }
                                  });
                                }}
                                className="h-8 w-full sm:w-28 rounded-lg text-xs font-semibold tabular-nums bg-white dark:bg-[#141414] border-border/70 dark:border-white/[0.08]"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </TabsContent>

                {/* ========================================================================= */}
                {/* TAB 3: KONTAK & MEDIA SOSIAL                                             */}
                {/* ========================================================================= */}
                <TabsContent value="kontak" className="p-4 sm:p-6 mt-0 space-y-5">
                  <div>
                    <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                      Saluran Komunikasi Langsung
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Kontak resmi yang dapat dihubungi oleh pembeli untuk konsultasi teknis atau konfirmasi pesanan.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* WhatsApp */}
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#25D366]" />
                        WhatsApp Toko / CS
                      </Label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#25D366]" />
                        <Input
                          placeholder="081234567890 atau 6281234567890"
                          value={shopData.whatsapp}
                          onChange={(e) => setShopData({ ...shopData, whatsapp: e.target.value })}
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>

                    {/* Email Support */}
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-[#EA4335]" />
                        Email Bisnis / Dukungan
                      </Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#EA4335]" />
                        <Input
                          placeholder="support@namatoko.com"
                          value={shopData.email}
                          onChange={(e) => setShopData({ ...shopData, email: e.target.value })}
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>

                    {/* Website */}
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-[#00AA5B]" />
                        Website / Linktree Toko
                      </Label>
                      <div className="relative">
                        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#00AA5B]" />
                        <Input
                          placeholder="https://tokosaya.com atau linktr.ee/..."
                          value={shopData.website}
                          onChange={(e) => setShopData({ ...shopData, website: e.target.value })}
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>

                    {/* Telegram */}
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5 text-[#229ED9]" />
                        Telegram (Username atau Channel)
                      </Label>
                      <div className="relative">
                        <Send className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#229ED9]" />
                        <Input
                          placeholder="@tokosaya atau link t.me/..."
                          value={shopData.socials.telegram}
                          onChange={(e) =>
                            setShopData({
                              ...shopData,
                              socials: { ...shopData.socials, telegram: e.target.value }
                            })
                          }
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-border/60 dark:border-white/[0.06]">
                    <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                      Akun Media Sosial
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Hubungkan media sosial resmi untuk membagikan promo produk digital Anda.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Instagram */}
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <Instagram className="w-3.5 h-3.5 text-[#E4405F]" />
                        Instagram
                      </Label>
                      <div className="relative">
                        <Instagram className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#E4405F]" />
                        <Input
                          placeholder="Username Instagram (contoh: tokoku_id)"
                          value={shopData.socials.instagram}
                          onChange={(e) =>
                            setShopData({
                              ...shopData,
                              socials: { ...shopData.socials, instagram: e.target.value }
                            })
                          }
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>

                    {/* Facebook */}
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <Facebook className="w-3.5 h-3.5 text-[#1877F2]" />
                        Facebook Page / Profil
                      </Label>
                      <div className="relative">
                        <Facebook className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#1877F2]" />
                        <Input
                          placeholder="Username atau Link Facebook"
                          value={shopData.socials.facebook}
                          onChange={(e) =>
                            setShopData({
                              ...shopData,
                              socials: { ...shopData.socials, facebook: e.target.value }
                            })
                          }
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>

                    {/* TikTok */}
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 flex items-center justify-center font-black text-foreground text-[10px]">TT</span>
                        TikTok
                      </Label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-muted-foreground text-xs">@</span>
                        <Input
                          placeholder="Username TikTok (contoh: tokoku_official)"
                          value={shopData.socials.tiktok}
                          onChange={(e) =>
                            setShopData({
                              ...shopData,
                              socials: { ...shopData.socials, tiktok: e.target.value }
                            })
                          }
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>

                    {/* YouTube */}
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <Youtube className="w-3.5 h-3.5 text-[#FF0000]" />
                        YouTube Channel
                      </Label>
                      <div className="relative">
                        <Youtube className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#FF0000]" />
                        <Input
                          placeholder="Link Channel atau @Handle YouTube"
                          value={shopData.socials.youtube}
                          onChange={(e) =>
                            setShopData({
                              ...shopData,
                              socials: { ...shopData.socials, youtube: e.target.value }
                            })
                          }
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>

                    {/* Twitter / X */}
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5 flex items-center gap-1.5">
                        <Twitter className="w-3.5 h-3.5 text-foreground" />
                        X (Twitter)
                      </Label>
                      <div className="relative">
                        <Twitter className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground" />
                        <Input
                          placeholder="Username X / Twitter (contoh: tokoku_id)"
                          value={shopData.socials.twitter}
                          onChange={(e) =>
                            setShopData({
                              ...shopData,
                              socials: { ...shopData.socials, twitter: e.target.value }
                            })
                          }
                          className="h-10 pl-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                        />
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* ========================================================================= */}
                {/* TAB 4: ALAMAT & LOKASI                                                   */}
                {/* ========================================================================= */}
                <TabsContent value="alamat" className="p-4 sm:p-6 mt-0 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5">
                        Provinsi
                      </Label>
                      <Input
                        value={shopData.location.province}
                        onChange={(e) =>
                          setShopData({
                            ...shopData,
                            location: { ...shopData.location, province: e.target.value }
                          })
                        }
                        placeholder="Contoh: DKI Jakarta"
                        className="h-10 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5">
                        Kota / Kabupaten
                      </Label>
                      <Input
                        value={shopData.location.city}
                        onChange={(e) =>
                          setShopData({
                            ...shopData,
                            location: { ...shopData.location, city: e.target.value }
                          })
                        }
                        placeholder="Contoh: Jakarta Selatan"
                        className="h-10 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5">
                        Kecamatan
                      </Label>
                      <Input
                        value={shopData.location.district}
                        onChange={(e) =>
                          setShopData({
                            ...shopData,
                            location: { ...shopData.location, district: e.target.value }
                          })
                        }
                        placeholder="Contoh: Tebet"
                        className="h-10 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5">
                        Kode Pos
                      </Label>
                      <Input
                        value={shopData.location.postalCode}
                        onChange={(e) =>
                          setShopData({
                            ...shopData,
                            location: { ...shopData.location, postalCode: e.target.value }
                          })
                        }
                        placeholder="Contoh: 12810"
                        className="h-10 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider ml-0.5">
                      Alamat Lengkap / Patokan
                    </Label>
                    <Textarea
                      value={shopData.location.address}
                      onChange={(e) =>
                        setShopData({
                          ...shopData,
                          location: { ...shopData.location, address: e.target.value }
                        })
                      }
                      placeholder="Jalan, nomor gedung, patokan alamat toko..."
                      className="min-h-[85px] rounded-xl text-xs resize-y bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                    />
                  </div>
                </TabsContent>

                {/* ========================================================================= */}
                {/* TAB 5: ZONA KEPEMILIKAN & HAPUS TOKO                                     */}
                {/* ========================================================================= */}
                <TabsContent value="danger" className="p-4 sm:p-6 mt-0 space-y-5">

                  {/* 1. TRANSFER KEPEMILIKAN TOKO */}
                  <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/50 dark:bg-indigo-500/10 p-4 sm:p-5 space-y-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 flex items-center justify-center shrink-0 border border-indigo-200/80 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400">
                        <Icon icon="solar:square-transfer-horizontal-bold-duotone" className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm sm:text-base font-headline font-bold text-foreground">
                          Transfer Kepemilikan Toko
                        </h3>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          Alihkan hak kepemilikan toko ini beserta seluruh produk digital, etalase, saldo, dan lisensi kepada pengguna MarketPointID lainnya.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 pt-3.5 border-t border-indigo-200/60 dark:border-indigo-500/20 text-xs text-foreground/85">
                      <div className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                        <p>
                          <strong>Penerima:</strong> Calon pemilik baru harus sudah memiliki akun MarketPointID terdaftar dan belum memiliki toko aktif.
                        </p>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                        <p>
                          <strong>Pengalihan Aset:</strong> Seluruh katalog produk, transaksi, saldo dompet toko, dan reputasi ulasan akan dialihkan ke pemilik baru.
                        </p>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                        <p>
                          <strong>Pilihan Akses:</strong> Anda dapat memilih untuk tetap menjadi pengurus (Co-Owner/Staf) atau melepaskan akses sepenuhnya.
                        </p>
                      </div>
                    </div>

                    <div className="pt-3.5 border-t border-indigo-200/60 dark:border-indigo-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-foreground">
                          {isOwner ? "Alihkan ke Pengguna Lain" : "Izin Akses Terbatas"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {isOwner
                            ? "Pastikan Anda telah bersepakat dengan calon pemilik baru sebelum melakukan transfer."
                            : "Hanya pemilik utama toko yang dapat mentransfer toko ini."}
                        </p>
                      </div>

                      {isOwner ? (
                        <Button
                          type="button"
                          onClick={() => {
                            setTargetEmail("");
                            setRecipientInfo(null);
                            setRecipientError(null);
                            setTransferConfirmText("");
                            setTransferError(null);
                            setKeepAsStaff(false);
                            setIsTransferDialogOpen(true);
                          }}
                          className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-2 shrink-0 cursor-pointer shadow-xs"
                        >
                          <Icon icon="solar:square-transfer-horizontal-bold-duotone" className="w-4 h-4" />
                          Transfer Toko
                        </Button>
                      ) : (
                        <Button
                          disabled
                          variant="outline"
                          className="h-9 px-4 rounded-xl opacity-60 cursor-not-allowed text-xs font-medium"
                        >
                          Hanya Pemilik Toko
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* 2. TUTUP & HAPUS TOKO PERMANEN */}
                  <div className="rounded-2xl border border-rose-200/80 dark:border-rose-500/25 bg-rose-50/50 dark:bg-rose-500/10 p-4 sm:p-5 space-y-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-500/20 flex items-center justify-center shrink-0 border border-rose-200/80 dark:border-rose-500/30 text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm sm:text-base font-headline font-bold text-foreground">
                          Tutup & Hapus Toko (Masa Penangguhan 14 Hari)
                        </h3>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          Demi keamanan pembeli, toko Anda akan <strong>ditangguhkan (suspend) terlebih dahulu selama 14 hari</strong>. Selama masa ini, Anda tetap dapat memulihkan toko kapan saja. Jika tidak ada komplain atau masalah pelanggan setelah 14 hari, seluruh data & gambar toko akan dihapus permanen.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 pt-3.5 border-t border-rose-200/60 dark:border-rose-500/20 text-xs text-foreground/85">
                      <div className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                        <p>
                          <strong>Masa Suspend 14 Hari:</strong> Toko & katalog produk dinonaktifkan sementara agar tidak menerima pesanan baru, namun seluruh data & gambar masih aman dan dapat dipulihkan sebelum 14 hari.
                        </p>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                        <p>
                          <strong>Penghapusan Total (Setelah 14 Hari):</strong> Seluruh produk digital, gambar/logo di storage, file lisensi, ulasan, dan etalase toko akan dihapus permanen jika tidak ada kendala atau komplain dari pelanggan.
                        </p>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                        <p>
                          <strong>URL & Akses Staf:</strong> Tautan <code className="px-1.5 py-0.5 rounded bg-white dark:bg-[#0F0F0F] text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-500/30 font-mono text-[11px]">marketpoint.id/{shopData.slug || "slug"}</code> akan dibebaskan dan seluruh akses staf dicabut otomatis saat penghapusan permanen.
                        </p>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                        <p>
                          <strong>Riwayat Transaksi:</strong> Arsip transaksi masa lalu tetap tersimpan secara aman demi perlindungan konsumen dan audit faktur pembeli.
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 sm:p-4 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 text-xs text-amber-900 dark:text-amber-300 space-y-2">
                      <div className="flex items-center gap-1.5 font-bold">
                        <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Syarat Sebelum Menghapus Toko:</span>
                      </div>
                      <ul className="list-disc list-inside text-[11px] opacity-90 space-y-1 pl-1">
                        <li>Tidak memiliki pesanan aktif yang sedang diproses atau menunggu konfirmasi.</li>
                        <li>Tidak ada komplain atau sengketa pembeli (dispute) yang sedang berlangsung.</li>
                        <li>Pastikan seluruh saldo toko telah ditarik dan tidak ada dana tertahan (escrow) maupun penarikan pending.</li>
                      </ul>
                    </div>

                    <div className="pt-3.5 border-t border-rose-200/60 dark:border-rose-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-foreground">
                          {isDeletionScheduled
                            ? isReadyForFinalPurge
                              ? "Masa Tenggang 14 Hari Selesai"
                              : `Dalam Masa Suspend (${remainingDeleteDays} Hari Tersisa)`
                            : isOwner
                              ? "Konfirmasi Tindakan Pemilik"
                              : "Izin Akses Terbatas"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {isDeletionScheduled
                            ? "Anda dapat membatalkan penghapusan dan memulihkan toko kapan saja sebelum dihapus permanen."
                            : isOwner
                              ? "Toko akan disuspend 14 hari terlebih dahulu sebelum dihapus permanen."
                              : `Anda login sebagai staf (${staffRole || "Staf"}). Hanya pemilik utama toko yang dapat menghapus toko.`}
                        </p>
                      </div>

                      {isOwner ? (
                        isDeletionScheduled ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              type="button"
                              onClick={handleRestoreShop}
                              disabled={isRestoring}
                              className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 text-white font-bold text-xs gap-1.5 cursor-pointer"
                            >
                              {isRestoring ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                              Pulihkan Toko
                            </Button>
                            {isReadyForFinalPurge && (
                              <Button
                                type="button"
                                onClick={() => {
                                  setDeleteConfirmText("");
                                  setDeleteError(null);
                                  setIsDeleteDialogOpen(true);
                                }}
                                variant="destructive"
                                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-1.5 cursor-pointer shadow-xs"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus Permanen
                              </Button>
                            )}
                          </div>
                        ) : (
                          <Button
                            type="button"
                            onClick={() => {
                              setDeleteConfirmText("");
                              setDeleteError(null);
                              setIsDeleteDialogOpen(true);
                            }}
                            variant="destructive"
                            className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-2 shrink-0 cursor-pointer shadow-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Ajukan Hapus Toko
                          </Button>
                        )
                      ) : (
                        <Button
                          disabled
                          variant="outline"
                          className="h-9 px-4 rounded-xl opacity-60 cursor-not-allowed text-xs font-medium"
                        >
                          Hanya Pemilik Toko
                        </Button>
                      )}
                    </div>
                  </div>
                </TabsContent>
              </Card>
            </Tabs>
          </div>
        </div>

      </div>

      {/* Floating Save Action Bar on Mobile */}
      {activeTab !== "danger" && (
        <div className="fixed bottom-0 left-0 right-0 z-40 p-3 bg-white/95 dark:bg-[#0F0F0F]/95 backdrop-blur-md border-t border-border/70 dark:border-white/[0.08] sm:hidden flex items-center justify-between gap-3 shadow-lg">
          <div className="min-w-0">
            <p className="text-xs font-bold text-foreground truncate">Pengaturan Toko</p>
            <p className="text-[10px] text-muted-foreground">Simpan perubahan Anda</p>
          </div>
          <Button
            onClick={handleUpdateShop}
            disabled={isSubmitting || isCheckingSlug || isSlugAvailable === false}
            className="h-9 px-5 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 font-bold text-white text-xs gap-1.5 shadow-xs shrink-0 cursor-pointer"
          >
            {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            Simpan
          </Button>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={(open) => !isDeleting && setIsDeleteDialogOpen(open)}>
        <DialogContent className="w-[calc(100%-24px)] max-w-md max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
          <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] space-y-2.5 text-left shrink-0">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
                {isReadyForFinalPurge
                  ? `Hapus Permanen "${shopData.name || "Toko"}"?`
                  : `Tangguhkan & Hapus "${shopData.name || "Toko"}"?`}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-1 leading-relaxed">
                {isReadyForFinalPurge ? (
                  <>
                    Masa tenggang 14 hari telah selesai. Tindakan ini bersifat <strong className="text-rose-500">permanen dan tidak dapat dibatalkan</strong> — seluruh produk digital, gambar/file storage, dan data toko akan dihapus selamanya.
                  </>
                ) : (
                  <>
                    Toko akan <strong>ditangguhkan (suspend) selama 14 hari</strong> dan seluruh produk dinonaktifkan sementara. Jika tidak ada komplain atau kendala pelanggan, toko beserta seluruh gambar & datanya akan dihapus permanen setelah 14 hari. Anda masih dapat <strong>memulihkan toko sebelum 14 hari</strong>.
                  </>
                )}
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-400 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="font-medium leading-relaxed">{deleteError}</p>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs font-semibold text-foreground">
                Ketik <span className="text-rose-500 underline font-bold">{shopData.name || "HAPUS TOKO"}</span> untuk konfirmasi:
              </Label>
              <Input
                value={deleteConfirmText}
                onChange={(e) => {
                  setDeleteConfirmText(e.target.value);
                  if (deleteError) setDeleteError(null);
                }}
                placeholder={`Ketik "${shopData.name || "HAPUS TOKO"}"`}
                className="h-10 rounded-xl text-xs font-semibold bg-neutral-50 dark:bg-[#0F0F0F] border-rose-500/30 focus-visible:ring-rose-500/20"
                autoFocus
                disabled={isDeleting}
              />
            </div>
          </div>

          <DialogFooter className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 flex flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
              disabled={isDeleting}
              className="h-9 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] cursor-pointer"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={() => handleDeleteShop(isReadyForFinalPurge ? "purge" : "schedule")}
              disabled={
                isDeleting ||
                (deleteConfirmText.trim().toLowerCase() !== (shopData.name || "").trim().toLowerCase() &&
                  deleteConfirmText.trim().toUpperCase() !== "HAPUS TOKO")
              }
              variant="destructive"
              className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Memproses...
                </>
              ) : isReadyForFinalPurge ? (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Permanen Sekarang
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  Suspend 14 Hari & Hapus
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Transfer Ownership Dialog */}
      <Dialog open={isTransferDialogOpen} onOpenChange={(open) => !isTransferring && setIsTransferDialogOpen(open)}>
        <DialogContent className="w-[calc(100%-24px)] max-w-md max-h-[90dvh] flex flex-col p-0 rounded-2xl bg-white dark:bg-[#141414] border border-border/70 dark:border-white/[0.08] overflow-hidden">
          <DialogHeader className="p-4 sm:p-5 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-b border-border/60 dark:border-white/[0.06] space-y-2.5 text-left shrink-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Icon icon="solar:square-transfer-horizontal-bold-duotone" className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-sm sm:text-base font-headline font-bold text-foreground">
                Transfer Toko &quot;{shopData.name || "Toko"}&quot;
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-1 leading-relaxed">
                Alihkan kepemilikan toko secara resmi ke pengguna lain di MarketPoint.
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {transferError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-400 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="font-medium leading-relaxed">{transferError}</p>
              </div>
            )}

            {/* Input Email Penerima */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                Email Pengguna Penerima
              </Label>
              <div className="flex gap-2">
                <Input
                  value={targetEmail}
                  onChange={(e) => {
                    setTargetEmail(e.target.value);
                    if (recipientInfo) setRecipientInfo(null);
                    if (recipientError) setRecipientError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleCheckRecipient(targetEmail);
                    }
                  }}
                  placeholder="contoh: penerima@gmail.com"
                  className="h-9 rounded-xl text-xs bg-neutral-50 dark:bg-[#0F0F0F] border-border/70 dark:border-white/[0.08]"
                  disabled={isTransferring}
                />
                <Button
                  type="button"
                  onClick={() => handleCheckRecipient(targetEmail)}
                  disabled={isCheckingRecipient || !targetEmail.trim() || isTransferring}
                  variant="outline"
                  className="h-9 px-3.5 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] shrink-0 cursor-pointer"
                >
                  {isCheckingRecipient ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Periksa"}
                </Button>
              </div>

              {recipientError && (
                <p className="text-[11px] text-rose-500 font-medium mt-1">{recipientError}</p>
              )}
            </div>

            {/* Recipient Preview Card */}
            {recipientInfo && (
              <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar className="w-9 h-9 border border-indigo-500/30 shrink-0">
                    <AvatarImage src={recipientInfo.photoURL} />
                    <AvatarFallback className="bg-indigo-600 text-white font-bold text-xs">
                      {recipientInfo.name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{recipientInfo.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{recipientInfo.email}</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-[#00AA5B] bg-emerald-500/15 px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                  Siap Menerima
                </span>
              </div>
            )}

            {/* Keep As Staff Option */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0F0F0F] border border-border/60 dark:border-white/[0.06] gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-foreground">Tetap Jadi Staf (Co-Owner)</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Tetap memiliki akses mengelola produk, pesanan, dan chat toko sebagai staf.
                </p>
              </div>
              <Switch
                checked={keepAsStaff}
                onCheckedChange={setKeepAsStaff}
                disabled={isTransferring}
                className="data-[state=checked]:bg-[#00AA5B] shrink-0"
              />
            </div>

            {/* Confirmation Text */}
            <div className="space-y-1.5 pt-1">
              <Label className="text-xs font-semibold text-foreground">
                Ketik <span className="text-indigo-500 underline font-bold">{shopData.name || "TRANSFER TOKO"}</span> untuk konfirmasi:
              </Label>
              <Input
                value={transferConfirmText}
                onChange={(e) => {
                  setTransferConfirmText(e.target.value);
                  if (transferError) setTransferError(null);
                }}
                placeholder={`Ketik "${shopData.name || "TRANSFER TOKO"}"`}
                className="h-9 rounded-xl text-xs font-semibold bg-neutral-50 dark:bg-[#0F0F0F] border-indigo-500/30 focus-visible:ring-indigo-500/20"
                disabled={isTransferring || !recipientInfo}
              />
            </div>
          </div>

          <DialogFooter className="p-3.5 sm:p-4 bg-[#FAFAFA] dark:bg-[#0F0F0F] border-t border-border/60 dark:border-white/[0.06] shrink-0 flex flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsTransferDialogOpen(false)}
              disabled={isTransferring}
              className="h-9 rounded-xl text-xs font-semibold border-border/70 dark:border-white/[0.08] cursor-pointer"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleTransferShop}
              disabled={
                isTransferring ||
                !recipientInfo ||
                (transferConfirmText.trim().toLowerCase() !== (shopData.name || "").trim().toLowerCase() &&
                  transferConfirmText.trim().toUpperCase() !== "TRANSFER TOKO")
              }
              className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isTransferring ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Mentransfer...
                </>
              ) : (
                <>
                  <Icon icon="solar:square-transfer-horizontal-bold-duotone" className="w-4 h-4" />
                  Konfirmasi Transfer
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
