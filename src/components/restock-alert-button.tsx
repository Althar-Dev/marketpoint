"use client";

import { useState, useEffect } from "react";
import { Bell, BellRing, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  userId?: string | null;
  defaultPhone?: string | null;
  className?: string;
  compact?: boolean;
}

export function RestockAlertButton({
  productId,
  productTitle,
  variantName,
  userId,
  defaultPhone,
  className,
  compact = false,
}: RestockAlertButtonProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(defaultPhone || "");
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  useEffect(() => {
    if (defaultPhone && !phone) setPhone(defaultPhone);
  }, [defaultPhone, phone]);

  useEffect(() => {
    if (!productId || (!userId && !defaultPhone)) return;
    const params = new URLSearchParams({
      productId: String(productId),
      variantName: variantName || "",
      userId: userId || "",
      phone: defaultPhone || "",
    });
    fetch(`/api/products/restock-alert?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success && data.subscribed) setSubscribed(true);
        else setSubscribed(false);
      })
      .catch(() => {});
  }, [productId, variantName, userId, defaultPhone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phone.trim();
    if (!cleaned) {
      toast({
        variant: "destructive",
        title: "Nomor WhatsApp diperlukan",
        description: "Masukkan nomor WhatsApp aktif Anda (contoh: 081234567890).",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/products/restock-alert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          variantName: variantName || "",
          userId: userId || null,
          phone: cleaned,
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
              {compact ? "Ingatkan via WA" : "Ingatkan via WA saat Restock"}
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
              Bot WhatsApp MarketPointID akan otomatis mengirim pesan begitu stok{" "}
              <strong className="text-slate-800 dark:text-neutral-200">
                {productTitle}
                {variantName ? ` (${variantName})` : ""}
              </strong>{" "}
              tersedia kembali.
            </DialogDescription>
          </DialogHeader>

          {subscribed ? (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-[#00AA5B]/30 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-[#00AA5B] shrink-0 mt-0.5" />
              <span>
                Nomor WhatsApp Anda sudah terdaftar! Anda akan langsung dihubungi saat penjual mengisi ulang stok.
              </span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-neutral-300">
                  Nomor WhatsApp Aktif
                </label>
                <Input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="h-10 rounded-xl text-sm"
                  autoFocus
                />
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
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Aktifkan Pengingat</span>
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
