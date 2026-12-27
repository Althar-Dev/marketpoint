"use client";

import React, { useState, useMemo, useRef } from "react";
import { doc, setDoc } from "firebase/firestore";
import { useFirestore, useDoc, useMemoFirebase, useUser, useAuth } from "@/firebase";
import { GalleryManager } from "@/components/gallery-manager";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  DEFAULT_BANNER_SLIDES,
  BANNER_FONT_OPTIONS,
  BANNER_GRADIENT_PRESETS,
  BUILTIN_MASCOT_OPTIONS,
  resolveBannerFontStack,
  type BannerVisibilityConfig,
  type CustomBannerSlideConfig,
  type BannerCardSource,
  type BannerFontFamily,
  type BannerButtonRadius,
} from "@/lib/banner-config";
import {
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Loader2,
  Monitor,
  Smartphone,
  Sparkles,
  RotateCcw,
  Save,
  X,
  Zap,
  Image as ImageIcon,
  Palette,
  Type,
  MousePointerClick,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";

const CARD_SOURCE_OPTIONS: Array<{ value: BannerCardSource; label: string }> = [
  { value: "popular", label: "Produk Populer (3 kartu)" },
  { value: "flash_sale", label: "Flash Sale Aktif (otomatis)" },
  { value: "sponsored", label: "Produk Bersponsor (otomatis)" },
  { value: "official", label: "Produk Official Store" },
  { value: "topup", label: "Shortcut Top Up (Game/Pulsa/E-Wallet)" },
  { value: "none", label: "Tanpa Kartu Produk (Banner Teks Penuh)" },
];

export default function AdminGalleryBannerPage() {
  const db = useFirestore();
  const { user } = useUser();
  const auth = useAuth();
  const { toast } = useToast();

  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<"mascot" | "bg" | null>(null);
  const [editingSlide, setEditingSlide] = useState<CustomBannerSlideConfig | null>(null);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");

  const mascotInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);

  const publicSettingsRef = useMemoFirebase(
    () => (db ? doc(db, "settings", "public") : null),
    [db]
  );
  const { data: publicSettings } = useDoc(publicSettingsRef);

  const bannersConfig: BannerVisibilityConfig = publicSettings?.banners || {};

  // Build effective merged list of slides (built-in overrides + custom slides)
  const slides: CustomBannerSlideConfig[] = useMemo(() => {
    const saved = Array.isArray(bannersConfig.customSlides) ? bannersConfig.customSlides : [];
    const overrideMap = new Map(saved.map((c) => [c.id, c]));
    const defaultIds = new Set(DEFAULT_BANNER_SLIDES.map((d) => d.id));

    const mergedDefaults = DEFAULT_BANNER_SLIDES.map((def) => {
      const ov = overrideMap.get(def.id);
      const desktopToggle = bannersConfig.desktop?.[def.id];
      const merged = ov ? { ...def, ...ov } : { ...def };
      if (ov?.enabled === undefined && desktopToggle !== undefined) {
        merged.enabled = desktopToggle;
      }
      return merged;
    });

    const customExtras = saved.filter((c) => !defaultIds.has(c.id));
    return [...mergedDefaults, ...customExtras].sort(
      (a, b) => Number(a.sortOrder ?? 99) - Number(b.sortOrder ?? 99)
    );
  }, [bannersConfig]);

  const persistSlides = async (
    nextSlides: CustomBannerSlideConfig[],
    successMsg?: string
  ) => {
    if (!db) return;
    setSaving(true);
    try {
      const normalized = nextSlides.map((s, idx) => ({ ...s, sortOrder: idx }));
      const nextDesktopMap: Record<string, boolean> = {
        ...(bannersConfig.desktop || {}),
      };
      normalized.forEach((s) => {
        nextDesktopMap[s.id] = s.enabled !== false;
      });

      await setDoc(
        doc(db, "settings", "public"),
        {
          banners: {
            ...(bannersConfig || {}),
            desktop: nextDesktopMap,
            customSlides: normalized,
          },
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      if (successMsg) {
        toast({ title: "Berhasil Disimpan", description: successMsg });
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Menyimpan Banner",
        description: err?.message || "Silakan coba lagi.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (slideId: string, nextEnabled: boolean) => {
    const updated = slides.map((s) =>
      s.id === slideId ? { ...s, enabled: nextEnabled } : s
    );
    await persistSlides(
      updated,
      nextEnabled ? "Banner diaktifkan di beranda." : "Banner dinonaktifkan dari beranda."
    );
  };

  const handleMoveSlide = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= slides.length) return;
    const copy = [...slides];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await persistSlides(copy, "Urutan banner diperbarui.");
  };

  const handleCreateNewSlide = () => {
    const newSlide: CustomBannerSlideConfig = {
      id: `custom-${Date.now()}`,
      enabled: true,
      isCustom: true,
      title: "Promo Spesial MarketPointID!",
      subtitle: "Dapatkan produk digital original dengan harga terbaik hari ini.",
      ctaLabel: "Belanja Sekarang",
      ctaHref: "/deals",
      mascotUrl: "/assets/mascot/laptop-thumbs-up.png",
      showMascot: true,
      bgFrom: "#046C3C",
      bgVia: "#009E54",
      bgTo: "#057A45",
      bgImageUrl: "",
      titleColor: "#FFFFFF",
      subtitleColor: "rgba(255,255,255,0.88)",
      ctaBgColor: "#FFFFFF",
      ctaTextColor: "#047857",
      ctaRadius: "rounded-xl",
      fontFamily: "jakarta",
      cardSource: "popular",
      sortOrder: slides.length,
    };
    setEditingSlide(newSlide);
  };

  const handleSaveEditingSlide = async () => {
    if (!editingSlide) return;
    if (!editingSlide.title.trim()) {
      toast({
        variant: "destructive",
        title: "Judul Banner Wajib Diisi",
        description: "Masukkan judul utama banner terlebih dahulu.",
      });
      return;
    }

    const exists = slides.some((s) => s.id === editingSlide.id);
    const nextSlides = exists
      ? slides.map((s) => (s.id === editingSlide.id ? editingSlide : s))
      : [...slides, editingSlide];

    await persistSlides(nextSlides, "Desain banner berhasil disimpan & langsung tayang di beranda.");
    setEditingSlide(null);
  };

  const handleDeleteCustomSlide = async (slideId: string) => {
    const nextSlides = slides.filter((s) => s.id !== slideId);
    if (editingSlide?.id === slideId) setEditingSlide(null);
    await persistSlides(nextSlides, "Banner kustom berhasil dihapus.");
  };

  const handleResetDefaultSlide = (slideId: string) => {
    const def = DEFAULT_BANNER_SLIDES.find((d) => d.id === slideId);
    if (!def) return;
    setEditingSlide({ ...def });
    toast({
      title: "Desain Direset ke Bawaan",
      description: "Klik Simpan Banner untuk menerapkan perubahan.",
    });
  };

  const handleUploadAsset = async (
    file: File,
    target: "mascot" | "bg"
  ) => {
    if (!editingSlide) return;
    setUploadingField(target);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "gallery/banner");
      formData.append("type", "banner");

      const activeUser = user || auth?.currentUser;
      const token = activeUser ? await activeUser.getIdToken() : "";
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

      const res = await fetch("/api/upload", {
        method: "POST",
        headers,
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Upload gagal.");
      }

      if (target === "mascot") {
        setEditingSlide((prev) =>
          prev ? { ...prev, mascotUrl: data.url, showMascot: true } : prev
        );
      } else {
        setEditingSlide((prev) =>
          prev ? { ...prev, bgImageUrl: data.url } : prev
        );
      }

      toast({
        title: target === "mascot" ? "Mascot Berhasil Diunggah" : "Background Berhasil Diunggah",
        description: "Gambar langsung tampil di pratinjau banner.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mengunggah Gambar",
        description: err?.message || "Pastikan format PNG/JPG/WebP.",
      });
    } finally {
      setUploadingField(null);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Banner Studio Header & Slide Manager */}
      <div className="px-4 sm:px-6 pt-4 sm:pt-6 space-y-5">
        <div className="rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-4 sm:p-5 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#00AA5B]" />
                Banner Studio &amp; Customizer Beranda
              </h2>
              <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                Edit banner bawaan, unggah mascot/background sendiri, atur font, warna, tombol CTA, atau desain banner promo baru.
              </p>
            </div>
            <Button
              type="button"
              onClick={handleCreateNewSlide}
              className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Desain Banner Baru
            </Button>
          </div>

          {/* LIVE EDITOR PANEL (Shown when editing or creating a slide) */}
          {editingSlide && (
            <div className="rounded-2xl border-2 border-[#00AA5B]/40 bg-slate-50/70 dark:bg-[#101010] p-4 sm:p-5 space-y-5">
              <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-slate-200 dark:border-neutral-800">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {editingSlide.isCustom ? "Desain Banner Kustom" : `Edit Banner: ${editingSlide.id}`}
                  </span>
                  {!editingSlide.isCustom && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleResetDefaultSlide(editingSlide.id)}
                      className="h-7 px-2 text-[11px] font-semibold text-slate-500 hover:text-slate-900 gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset Default
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#181818] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewMode("desktop")}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors",
                        previewMode === "desktop"
                          ? "bg-[#00AA5B] text-white"
                          : "text-slate-500 hover:text-slate-800"
                      )}
                    >
                      <Monitor className="w-3 h-3" />
                      Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("mobile")}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors",
                        previewMode === "mobile"
                          ? "bg-[#00AA5B] text-white"
                          : "text-slate-500 hover:text-slate-800"
                      )}
                    >
                      <Smartphone className="w-3 h-3" />
                      Mobile
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditingSlide(null)}
                    className="h-8 w-8 rounded-lg text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* LIVE INTERACTIVE PREVIEW */}
              <div className="flex justify-center">
                <div
                  className={cn(
                    "relative overflow-hidden rounded-2xl shadow-md transition-all duration-300",
                    previewMode === "desktop" ? "w-full h-[210px]" : "w-[360px] max-w-full h-[142px]"
                  )}
                  style={{
                    backgroundImage: editingSlide.bgImageUrl
                      ? `linear-gradient(90deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.22) 100%), url(${editingSlide.bgImageUrl})`
                      : `linear-gradient(90deg, ${editingSlide.bgFrom || "#046C3C"} 0%, ${editingSlide.bgVia || "#009E54"} 50%, ${editingSlide.bgTo || "#057A45"} 100%)`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    fontFamily: resolveBannerFontStack(editingSlide.fontFamily),
                  }}
                >
                  <div className="relative z-10 h-full px-4 sm:px-6 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {editingSlide.showMascot !== false && editingSlide.mascotUrl && (
                        <div
                          className={cn(
                            "shrink-0 flex items-center justify-center",
                            previewMode === "desktop" ? "w-[140px] h-[170px]" : "w-[74px] h-[94px]"
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={editingSlide.mascotUrl}
                            alt="Preview Mascot"
                            className="w-full h-full object-contain scale-110 drop-shadow-[0_10px_18px_rgba(0,0,0,0.28)]"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <h3
                          className={cn(
                            "font-extrabold tracking-tight leading-tight line-clamp-1",
                            previewMode === "desktop" ? "text-xl" : "text-[13px]"
                          )}
                          style={{ color: editingSlide.titleColor || "#FFFFFF" }}
                        >
                          {editingSlide.title.replace("{cheapestPrice}", "Rp1.000") || "Judul Banner"}
                        </h3>
                        <p
                          className={cn(
                            "font-medium leading-tight line-clamp-1",
                            previewMode === "desktop" ? "text-xs" : "text-[10px]"
                          )}
                          style={{ color: editingSlide.subtitleColor || "rgba(255,255,255,0.88)" }}
                        >
                          {editingSlide.subtitle || "Subjudul banner promo Anda"}
                        </p>
                        {editingSlide.ctaLabel && (
                          <div className="pt-1">
                            <span
                              className={cn(
                                "inline-flex items-center justify-center font-bold shadow-sm",
                                editingSlide.ctaRadius || "rounded-xl",
                                previewMode === "desktop" ? "h-8 px-4 text-xs" : "h-6 px-2.5 text-[10px]"
                              )}
                              style={{
                                backgroundColor: editingSlide.ctaBgColor || "#FFFFFF",
                                color: editingSlide.ctaTextColor || "#047857",
                              }}
                            >
                              {editingSlide.ctaLabel}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {previewMode === "desktop" && editingSlide.cardSource !== "none" && (
                      <div className="hidden lg:grid grid-cols-3 gap-2 w-[300px] shrink-0 opacity-90">
                        {[1, 2, 3].map((n) => (
                          <div
                            key={n}
                            className="rounded-xl bg-white/95 p-1.5 space-y-1 shadow-xs"
                          >
                            <div className="aspect-square rounded-lg bg-slate-200" />
                            <div className="h-2 w-4/5 rounded bg-slate-300" />
                            <div className="h-2 w-1/2 rounded bg-emerald-400" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* CUSTOMIZER CONTROLS GRID */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 1. Konten & Tombol CTA */}
                <div className="p-4 rounded-xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800 space-y-3">
                  <p className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-[#00AA5B]" />
                    Konten Teks &amp; Link CTA
                  </p>
                  <div className="space-y-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                        Judul Banner <span className="text-slate-400 font-normal">(opsional: gunakan {"{cheapestPrice}"})</span>
                      </label>
                      <Input
                        value={editingSlide.title}
                        onChange={(e) =>
                          setEditingSlide({ ...editingSlide, title: e.target.value })
                        }
                        className="h-9 rounded-lg text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                        Subjudul
                      </label>
                      <Input
                        value={editingSlide.subtitle}
                        onChange={(e) =>
                          setEditingSlide({ ...editingSlide, subtitle: e.target.value })
                        }
                        className="h-9 rounded-lg text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                          Teks Tombol CTA
                        </label>
                        <Input
                          value={editingSlide.ctaLabel}
                          onChange={(e) =>
                            setEditingSlide({ ...editingSlide, ctaLabel: e.target.value })
                          }
                          placeholder="Kosongkan utk sembunyikan"
                          className="h-9 rounded-lg text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                          URL Tujuan CTA
                        </label>
                        <Input
                          value={editingSlide.ctaHref}
                          onChange={(e) =>
                            setEditingSlide({ ...editingSlide, ctaHref: e.target.value })
                          }
                          placeholder="/deals"
                          className="h-9 rounded-lg text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                        Sumber Kartu Produk Sisi Kanan
                      </label>
                      <select
                        value={editingSlide.cardSource || "popular"}
                        onChange={(e) =>
                          setEditingSlide({
                            ...editingSlide,
                            cardSource: e.target.value as BannerCardSource,
                          })
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 text-xs font-medium"
                      >
                        {CARD_SOURCE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 2. Mascot Custom & Upload */}
                <div className="p-4 rounded-xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#00AA5B]" />
                      Mascot Banner
                    </p>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                      <span>Tampilkan</span>
                      <Switch
                        checked={editingSlide.showMascot !== false}
                        onCheckedChange={(v) =>
                          setEditingSlide({ ...editingSlide, showMascot: v })
                        }
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-6 gap-2 max-h-[210px] overflow-y-auto pr-1">
                    {BUILTIN_MASCOT_OPTIONS.map((m) => (
                      <button
                        key={m.url}
                        type="button"
                        onClick={() =>
                          setEditingSlide({ ...editingSlide, mascotUrl: m.url, showMascot: true })
                        }
                        title={m.label}
                        className={cn(
                          "aspect-square rounded-xl border p-1.5 bg-slate-50 dark:bg-neutral-900 flex items-center justify-center transition-all cursor-pointer",
                          editingSlide.mascotUrl === m.url
                            ? "border-[#00AA5B] ring-2 ring-[#00AA5B]/25"
                            : "border-slate-200 dark:border-neutral-800 hover:border-slate-300"
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.url} alt={m.label} className="w-full h-full object-contain" />
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      ref={mascotInputRef}
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadAsset(f, "mascot");
                        e.target.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingField === "mascot"}
                      onClick={() => mascotInputRef.current?.click()}
                      className="h-9 rounded-lg text-xs font-bold gap-1.5 flex-1"
                    >
                      {uploadingField === "mascot" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Upload Mascot Custom (PNG/WebP)
                    </Button>
                  </div>
                </div>

                {/* 3. Background & Gradient */}
                <div className="p-4 rounded-xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800 space-y-3">
                  <p className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-[#00AA5B]" />
                    Warna Background &amp; Gambar
                  </p>

                  {/* Gradient Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {BANNER_GRADIENT_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() =>
                          setEditingSlide({
                            ...editingSlide,
                            bgFrom: preset.from,
                            bgVia: preset.via,
                            bgTo: preset.to,
                            ctaTextColor: preset.ctaText,
                            bgImageUrl: "",
                          })
                        }
                        className="px-2.5 py-1 rounded-full text-[10.5px] font-bold text-white shadow-xs active:scale-95 transition-transform cursor-pointer"
                        style={{
                          backgroundImage: `linear-gradient(90deg, ${preset.from}, ${preset.to})`,
                        }}
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>

                  {/* 3-Color Custom Gradient Pickers */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { key: "bgFrom", label: "Kiri" },
                        { key: "bgVia", label: "Tengah" },
                        { key: "bgTo", label: "Kanan" },
                      ] as const
                    ).map((c) => (
                      <label
                        key={c.key}
                        className="flex items-center gap-2 p-1.5 rounded-lg border border-slate-200 dark:border-neutral-800 text-[11px] font-semibold cursor-pointer"
                      >
                        <input
                          type="color"
                          value={(editingSlide[c.key] as string) || "#009E54"}
                          onChange={(e) =>
                            setEditingSlide({
                              ...editingSlide,
                              [c.key]: e.target.value,
                            })
                          }
                          className="w-6 h-6 rounded border-0 cursor-pointer bg-transparent"
                        />
                        <span>{c.label}</span>
                      </label>
                    ))}
                  </div>

                  {/* Optional Custom Background Image */}
                  <div className="flex items-center gap-2">
                    <input
                      ref={bgInputRef}
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadAsset(f, "bg");
                        e.target.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingField === "bg"}
                      onClick={() => bgInputRef.current?.click()}
                      className="h-8 rounded-lg text-xs font-bold gap-1.5 flex-1"
                    >
                      {uploadingField === "bg" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {editingSlide.bgImageUrl ? "Ganti Gambar Background" : "Upload Gambar Background"}
                    </Button>
                    {editingSlide.bgImageUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingSlide({ ...editingSlide, bgImageUrl: "" })}
                        className="h-8 px-2.5 text-xs text-rose-500 hover:text-rose-600"
                      >
                        Hapus BG
                      </Button>
                    )}
                  </div>
                </div>

                {/* 4. Font & Gaya Tombol CTA */}
                <div className="p-4 rounded-xl bg-white dark:bg-[#141414] border border-slate-200/80 dark:border-neutral-800 space-y-3">
                  <p className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                    <MousePointerClick className="w-3.5 h-3.5 text-[#00AA5B]" />
                    Tipografi &amp; Gaya Tombol CTA
                  </p>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                        Jenis Font
                      </label>
                      <select
                        value={editingSlide.fontFamily || "default"}
                        onChange={(e) =>
                          setEditingSlide({
                            ...editingSlide,
                            fontFamily: e.target.value as BannerFontFamily,
                          })
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2 text-xs font-medium"
                      >
                        {BANNER_FONT_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                        Bentuk Tombol
                      </label>
                      <select
                        value={editingSlide.ctaRadius || "rounded-xl"}
                        onChange={(e) =>
                          setEditingSlide({
                            ...editingSlide,
                            ctaRadius: e.target.value as BannerButtonRadius,
                          })
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2 text-xs font-medium"
                      >
                        <option value="rounded-lg">Kotak Lembut (lg)</option>
                        <option value="rounded-xl">Rounded Modern (xl)</option>
                        <option value="rounded-full">Kapsul (Pill)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <label className="flex items-center gap-1.5 p-1.5 rounded-lg border border-slate-200 dark:border-neutral-800 text-[10.5px] font-semibold cursor-pointer">
                      <input
                        type="color"
                        value={editingSlide.titleColor || "#FFFFFF"}
                        onChange={(e) =>
                          setEditingSlide({ ...editingSlide, titleColor: e.target.value })
                        }
                        className="w-5 h-5 rounded cursor-pointer bg-transparent"
                      />
                      <span>Judul</span>
                    </label>
                    <label className="flex items-center gap-1.5 p-1.5 rounded-lg border border-slate-200 dark:border-neutral-800 text-[10.5px] font-semibold cursor-pointer">
                      <input
                        type="color"
                        value={
                          editingSlide.subtitleColor?.startsWith("#")
                            ? editingSlide.subtitleColor
                            : "#F1F5F9"
                        }
                        onChange={(e) =>
                          setEditingSlide({ ...editingSlide, subtitleColor: e.target.value })
                        }
                        className="w-5 h-5 rounded cursor-pointer bg-transparent"
                      />
                      <span>Subjudul</span>
                    </label>
                    <label className="flex items-center gap-1.5 p-1.5 rounded-lg border border-slate-200 dark:border-neutral-800 text-[10.5px] font-semibold cursor-pointer">
                      <input
                        type="color"
                        value={editingSlide.ctaBgColor || "#FFFFFF"}
                        onChange={(e) =>
                          setEditingSlide({ ...editingSlide, ctaBgColor: e.target.value })
                        }
                        className="w-5 h-5 rounded cursor-pointer bg-transparent"
                      />
                      <span>BG CTA</span>
                    </label>
                    <label className="flex items-center gap-1.5 p-1.5 rounded-lg border border-slate-200 dark:border-neutral-800 text-[10.5px] font-semibold cursor-pointer">
                      <input
                        type="color"
                        value={editingSlide.ctaTextColor || "#047857"}
                        onChange={(e) =>
                          setEditingSlide({ ...editingSlide, ctaTextColor: e.target.value })
                        }
                        className="w-5 h-5 rounded cursor-pointer bg-transparent"
                      />
                      <span>Teks CTA</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Editor Footer Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-neutral-800">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingSlide(null)}
                  className="h-9 rounded-xl text-xs font-semibold"
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveEditingSlide}
                  className="h-9 px-5 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold gap-1.5 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Simpan Banner
                </Button>
              </div>
            </div>
          )}

          {/* SLIDES LIST */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <Layers className="w-3.5 h-3.5 text-[#00AA5B]" />
              <span>Daftar Slide Banner ({slides.length})</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {slides.map((slide, idx) => {
                const isEnabled = slide.enabled !== false;
                return (
                  <div
                    key={slide.id}
                    className={cn(
                      "p-3.5 rounded-xl border bg-white dark:bg-[#141414] flex items-center justify-between gap-3 transition-colors",
                      editingSlide?.id === slide.id
                        ? "border-[#00AA5B] ring-1 ring-[#00AA5B]/30"
                        : "border-slate-200/80 dark:border-neutral-800"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="w-12 h-12 rounded-xl border border-slate-200/70 dark:border-neutral-800 flex items-center justify-center shrink-0 overflow-hidden p-1"
                        style={{
                          backgroundImage: slide.bgImageUrl
                            ? `url(${slide.bgImageUrl})`
                            : `linear-gradient(135deg, ${slide.bgFrom || "#046C3C"}, ${slide.bgTo || "#057A45"})`,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        }}
                      >
                        {slide.showMascot !== false && slide.mascotUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={slide.mascotUrl}
                            alt={slide.title}
                            className="w-full h-full object-contain drop-shadow"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[200px]">
                            {slide.title.replace("{cheapestPrice}", "Rp1.000")}
                          </p>
                          {slide.isCustom && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-[#00AA5B] text-[9px] font-bold">
                              Kustom
                            </span>
                          )}
                          {slide.requiresFlashSale && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-500 text-[9px] font-bold">
                              <Zap className="w-2.5 h-2.5" />
                              Auto Flash Sale
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-neutral-400 truncate mt-0.5">
                          {slide.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === 0 || saving}
                        onClick={() => handleMoveSlide(idx, -1)}
                        className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-700"
                        title="Geser ke atas"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === slides.length - 1 || saving}
                        onClick={() => handleMoveSlide(idx, 1)}
                        className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-700"
                        title="Geser ke bawah"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => setEditingSlide({ ...slide })}
                        className="h-7 w-7 rounded-lg text-slate-600 hover:text-[#00AA5B] hover:border-[#00AA5B]"
                        title="Edit Desain Banner"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      {slide.isCustom && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={saving}
                          onClick={() => handleDeleteCustomSlide(slide.id)}
                          className="h-7 w-7 rounded-lg text-rose-500 hover:bg-rose-50"
                          title="Hapus Banner Kustom"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      <Switch
                        checked={isEnabled}
                        disabled={saving}
                        onCheckedChange={(checked) => handleToggleEnabled(slide.id, checked)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Existing R2 Banner Image Assets Manager */}
      <GalleryManager
        category="banner"
        folder="gallery/banner"
        icon={ImageIcon}
        title="Galeri Aset Gambar Banner"
        description="Kelola koleksi gambar banner promosi dan aset visual yang tersimpan di Cloudflare R2."
      />
    </div>
  );
}
