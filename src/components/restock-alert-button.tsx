"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { doc } from "firebase/firestore";
import {
  Bell,
  BellRing,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Smartphone,
  LogIn,
  AlertCircle,
} from "lucide-react";
import { useUser, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface RestockAlertButtonProps {
  productId: string;
  productTitle: string;
  variantName?: string;
  className?: string;
  compact?: boolean;
}

export function RestockAlertButton({
  productId,
  productTitle,
  variantName,
  className,
  compact = false,
}: RestockAlertButtonProps) {
  const pathname = usePathname();
  const { user, loading: isUserLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const userDocRef = useMemoFirebase(() => {
    if (!db || !user?.uid) return null;
    return doc(db, "users", user.uid);
  }, [db, user?.uid]);
  const { data: userData, loading: isProfileLoading } = useDoc(userDocRef);

  const accountPhone = String(
    userData?.phoneNumber || userData?.phone || userData?.whatsapp || user?.phoneNumber || ""
  ).trim();
  const isPhoneVerified = Boolean(accountPhone) && userData?.phoneVerified === true;

  useEffect(() => {
    if (!productId || !user?.uid || !isPhoneVerified) {
      setSubscribed(false);
      return;
    }
    const params = new URLSearchParams({
      productId: String(productId),
      variantName: variantName || "",
      userId: user.uid,
      phone: accountPhone,
    });
    fetch(`/api/products/restock-alert?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        setSubscribed(Boolean(data?.success && data.subscribed));
      })
      .catch(() => { });
  }, [productId, variantName, user?.uid, accountPhone, isPhoneVerified]);

  const handleActivate = async () => {
    if (!user || !isPhoneVerified) return;

    setSubmitting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/products/restock-alert", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          productId,
          variantName: variantName || "",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menyimpan pengingat restock.");
      }

      setSubscribed(true);
      setOpen(false);
      toast({
        title: "Pengingat Restock Aktif",
        description: data.message,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mengaktifkan Pengingat",
        description: err.message || "Silakan coba lagi.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const loginHref = `/login?redirect=${encodeURIComponent(pathname || "/")}`;

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "rounded-xl font-bold transition-colors gap-1.5 cursor-pointer",
          subscribed
            ? "bg-emerald-50 hover:bg-emerald-100 text-[#00AA5B] border border-[#00AA5B]/30"
            : "bg-amber-500 hover:bg-amber-600 text-white",
          compact ? "h-10 text-xs px-3" : "w-full h-10 text-[13px]",
          className
        )}
      >
        {subscribed ? (
          <>
            <BellRing className="w-4 h-4 shrink-0" />
            <span className="truncate">Pengingat WA Aktif</span>
          </>
        ) : (
          <>
            <Bell className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {compact ? "Ingatkan" : "Ingatkan saat Restock"}
            </span>
          </>
        )}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100%-24px)] max-w-sm rounded-2xl p-5 bg-white dark:bg-[#141414] border border-slate-200 dark:border-neutral-800">
          <DialogHeader className="space-y-1.5 text-left">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#00AA5B] shrink-0" />
              <span>Ingatkan via WhatsApp</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
              Bot WhatsApp MarketPointID akan mengirim notifikasi otomatis begitu stok{" "}
              <strong className="text-slate-800 dark:text-neutral-200">
                {productTitle}
                {variantName ? ` (${variantName})` : ""}
              </strong>{" "}
              tersedia kembali.
            </DialogDescription>
          </DialogHeader>

          {isUserLoading || (user && isProfileLoading) ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#00AA5B]" />
              <span>Memeriksa status akun...</span>
            </div>
          ) : !user ? (
            <div className="space-y-3 pt-1">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
                <LogIn className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
                <span>
                  Silakan masuk ke akun MarketPointID Anda terlebih dahulu untuk mengaktifkan pengingat restock via WhatsApp.
                </span>
              </div>
              <DialogFooter className="flex flex-row justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                  className="h-9 rounded-xl text-xs font-semibold"
                >
                  Nanti Saja
                </Button>
                <Button
                  asChild
                  className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold"
                >
                  <Link href={loginHref}>Masuk Akun</Link>
                </Button>
              </DialogFooter>
            </div>
          ) : !isPhoneVerified ? (
            <div className="space-y-3 pt-1">
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Nomor HP/WhatsApp Anda belum ditambahkan atau belum terverifikasi di profil akun. Tambahkan dan verifikasi nomor HP terlebih dahulu agar kami bisa mengirim notifikasi restock.
                </span>
              </div>
              <DialogFooter className="flex flex-row justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                  className="h-9 rounded-xl text-xs font-semibold"
                >
                  Batal
                </Button>
                <Button
                  asChild
                  className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold gap-1.5"
                >
                  <Link href={`/settings/profile/phone?redirect=${encodeURIComponent(pathname || "/")}`}>
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Atur Nomor HP</span>
                  </Link>
                </Button>
              </DialogFooter>
            </div>
          ) : subscribed ? (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-[#00AA5B]/30 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
              <span>
                Pengingat sudah aktif untuk nomor terverifikasi{" "}
                <strong>{accountPhone}</strong>. Anda akan langsung dihubungi saat stok diisi ulang.
              </span>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#00AA5B] flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] text-slate-500 dark:text-neutral-400">
                      Nomor WhatsApp Terverifikasi
                    </p>
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {accountPhone}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-[#00AA5B] border border-[#00AA5B]/25 shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  Terverifikasi
                </span>
              </div>

              <DialogFooter className="flex flex-row justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                  className="h-9 rounded-xl text-xs font-semibold"
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  onClick={handleActivate}
                  disabled={submitting}
                  className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Aktifkan Pengingat</span>
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
