"use client";

import React, { useState } from "react";
import { doc, setDoc } from "firebase/firestore";
import { useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { GalleryManager } from "@/components/gallery-manager";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import {
  DESKTOP_BANNER_ITEMS,
  MOBILE_BANNER_ITEMS,
  type BannerVisibilityConfig,
} from "@/lib/banner-config";
import { Image as ImageIcon, Monitor, Smartphone, Zap, Loader2 } from "lucide-react";

export default function AdminGalleryBannerPage() {
  const db = useFirestore();
  const { toast } = useToast();
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const publicSettingsRef = useMemoFirebase(
    () => (db ? doc(db, "settings", "public") : null),
    [db]
  );
  const { data: publicSettings } = useDoc(publicSettingsRef);

  const bannersConfig: BannerVisibilityConfig = publicSettings?.banners || {};

  const handleToggleBanner = async (
    platform: "desktop" | "mobile",
    id: string,
    nextEnabled: boolean
  ) => {
    if (!db) return;
    const key = `${platform}:${id}`;
    setSavingKey(key);
    try {
      await setDoc(
        doc(db, "settings", "public"),
        {
          banners: {
            ...(bannersConfig || {}),
            [platform]: {
              ...(bannersConfig?.[platform] || {}),
              [id]: nextEnabled,
            },
          },
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      toast({
        title: nextEnabled ? "Banner diaktifkan" : "Banner dinonaktifkan",
        description: `Pengaturan banner ${platform === "desktop" ? "Desktop" : "Mobile"} langsung berlaku di beranda.`,
      });
    } catch {
      toast({
        title: "Gagal menyimpan pengaturan banner",
        variant: "destructive",
      });
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Banner Visibility Controls */}
      <div className="px-4 sm:px-6 pt-4 sm:pt-6">
        <div className="rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-4 sm:p-5 space-y-5 shadow-xs">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Kontrol Banner Beranda (Desktop &amp; Mobile)
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Aktifkan atau nonaktifkan masing-masing slide banner interaktif beranda secara real-time untuk Desktop &amp; Mobile.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DESKTOP_BANNER_ITEMS.map((item) => {
              const isEnabled = bannersConfig?.desktop?.[item.id] !== false;
              const isSaving = savingKey === `desktop:${item.id}`;
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#1E1E1E] border border-slate-200/70 dark:border-neutral-800 flex items-center justify-center shrink-0 overflow-hidden p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.mascot}
                        alt={item.label}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {item.label}
                        </p>
                        {"requiresFlashSale" in item && item.requiresFlashSale && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-500 text-[9.5px] font-bold">
                            <Zap className="w-2.5 h-2.5" />
                            Auto Flash Sale
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-snug mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00AA5B]" />}
                    <Switch
                      checked={isEnabled}
                      disabled={isSaving}
                      onCheckedChange={(checked) =>
                        handleToggleBanner("desktop", item.id, checked)
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Existing Gallery Asset Manager */}
      <GalleryManager
        category="banner"
        title="Galeri Banner"
        description="Kelola koleksi banner promosi dan slider halaman."
        icon={ImageIcon}
        folder="gallery/banner"
      />
    </div>
  );
}
