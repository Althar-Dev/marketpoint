"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Search,
  ChevronRight,
  ShieldCheck,
  Zap,
  Layers,
  Gamepad2,
  Smartphone,
  Wallet as WalletIcon,
  Droplets,
  Ticket,
  Sparkles,
  Clock,
  Headphones,
  X,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const TOPUP_CATEGORIES = [
  { id: "all", label: "Semua", icon: Layers, match: [] as string[] },
  { id: "game", label: "Game", icon: Gamepad2, match: ["GAMES", "GAME"] },
  { id: "pulsa", label: "Pulsa & Data", icon: Smartphone, match: ["PULSA", "DATA"] },
  { id: "ewallet", label: "E-Wallet", icon: WalletIcon, match: ["E-MONEY", "E-WALLET", "SALDO"] },
  { id: "pln", label: "Listrik PLN", icon: Zap, match: ["PLN"] },
  { id: "pdam", label: "Air PDAM", icon: Droplets, match: ["PDAM"] },
  { id: "voucher", label: "Voucher", icon: Ticket, match: ["VOUCHER"] },
];

interface DigiFlazzBrand {
  brand: string;
  category: string;
  minPrice: number;
  skusCount: number;
  cmdType: string;
}

function TopUpCardSkeleton() {
  return (
    <div className="aspect-[4/5] w-full rounded-2xl overflow-hidden bg-slate-100 animate-pulse relative">
      <div className="absolute inset-x-0 bottom-0 p-3 space-y-1.5">
        <div className="h-3.5 w-3/4 bg-slate-200 rounded" />
        <div className="h-2.5 w-1/2 bg-slate-200/80 rounded" />
      </div>
    </div>
  );
}

function TopUpHubContent() {
  const searchParams = useSearchParams();
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedCat, setSelectedCat] = useState("all");
  const [digiflazzItems, setDigiflazzItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [visuals, setVisuals] = useState<any>(null);

  useEffect(() => {
    setMounted(true);
    const cat = searchParams.get("cat") || searchParams.get("category");
    const q = searchParams.get("q") || searchParams.get("search");
    if (cat) setSelectedCat(cat);
    if (q) setSearch(q);

    window.scrollTo({ top: 0, behavior: "instant" });
    fetchDigiFlazzCatalog();
    fetchVisuals();
  }, [searchParams]);

  useEffect(() => {
    const onHeaderSearch = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      setSearch(typeof customEvent.detail === "string" ? customEvent.detail : "");
    };
    window.addEventListener("topup-search-change", onHeaderSearch);
    return () => window.removeEventListener("topup-search-change", onHeaderSearch);
  }, []);

  const fetchVisuals = async () => {
    try {
      const res = await fetch("/api/admin/digiflazz/visuals");
      const data = await res.json();
      if (data.success && data.data) {
        setVisuals(data.data);
      }
    } catch (err) {
      console.error("Gagal mengambil visual config:", err);
    }
  };

  const fetchDigiFlazzCatalog = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/digiflazz/products?_t=${Date.now()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setDigiflazzItems(data.data);
      }
    } catch (err) {
      console.error("Gagal mengambil katalog DigiFlazz:", err);
    } finally {
      setLoading(false);
    }
  };

  const brandCards = useMemo(() => {
    const groups: Record<string, DigiFlazzBrand> = {};
    const activeItems = digiflazzItems.filter(
      (item) => item.buyer_product_status && item.seller_product_status
    );

    activeItems.forEach((item) => {
      const brandName = item.brand ? item.brand.toUpperCase() : "UNKNOWN";
      const price = item.price || item.admin || 0;

      if (!groups[brandName]) {
        groups[brandName] = {
          brand: brandName,
          category: item.category || "",
          minPrice: price,
          skusCount: 1,
          cmdType: item.cmd_type || "prepaid",
        };
      } else {
        groups[brandName].skusCount += 1;
        if (price > 0 && (groups[brandName].minPrice === 0 || price < groups[brandName].minPrice)) {
          groups[brandName].minPrice = price;
        }
      }
    });

    return Object.values(groups).sort((a, b) => a.brand.localeCompare(b.brand));
  }, [digiflazzItems]);

  const filteredBrands = useMemo(() => {
    return brandCards.filter((b) => {
      const matchesSearch = b.brand.toLowerCase().includes(search.toLowerCase().trim());
      if (!matchesSearch) return false;

      if (selectedCat === "all") return true;
      const catConfig = TOPUP_CATEGORIES.find((c) => c.id === selectedCat);
      if (catConfig?.match && catConfig.match.length > 0) {
        return catConfig.match.some((m) => b.category.toUpperCase().includes(m));
      }
      return true;
    });
  }, [brandCards, search, selectedCat]);

  const getSlugify = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  const formatBrandTitle = (raw: string) => {
    if (!raw) return "";
    const acronyms = ["PLN", "PDAM", "HP", "ID", "VA", "BCA", "BRI", "BNI", "OVO", "QRIS", "MLBB", "PUBG", "CODM", "XL", "BYU"];
    return raw
      .toLowerCase()
      .split(" ")
      .map((word) => {
        if (acronyms.includes(word.toUpperCase())) return word.toUpperCase();
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(" ");
  };

  const getBrandVisual = (brandName?: string) => {
    if (!brandName || !visuals?.brands) return null;
    const target = brandName.trim().toLowerCase();
    let merged: any = null;
    for (const [k, v] of Object.entries(visuals.brands)) {
      if (k.trim().toLowerCase() === target) {
        merged = { ...(merged || {}), ...(v as any) };
      }
    }
    return merged;
  };

  const groupedCategories = useMemo(() => {
    const activeCats = TOPUP_CATEGORIES.filter((c) => c.id !== "all");
    const assignedBrandNames = new Set<string>();

    const groups = activeCats
      .map((cat) => {
        const items = filteredBrands.filter((b) => {
          const catUpper = (b.category || "").toUpperCase();
          return cat.match.some((m) => catUpper.includes(m));
        });
        items.forEach((i) => assignedBrandNames.add(i.brand));
        return {
          ...cat,
          brands: items,
        };
      })
      .filter((g) => g.brands.length > 0);

    const otherBrands = filteredBrands.filter((b) => !assignedBrandNames.has(b.brand));
    if (otherBrands.length > 0) {
      groups.push({
        id: "other",
        label: "Layanan Lainnya",
        icon: Sparkles,
        match: [],
        brands: otherBrands,
      });
    }

    return groups;
  }, [filteredBrands]);

  const renderBrandCard = (b: DigiFlazzBrand) => {
    const visual = getBrandVisual(b.brand);
    const catSlug = getSlugify(b.category);
    const brandSlug = getSlugify(b.brand);

    return (
      <Link
        key={b.brand}
        href={`/topup/${catSlug}/${brandSlug}`}
        scroll={true}
        className="group relative aspect-[4/5] w-full rounded-2xl overflow-hidden bg-slate-900 ring-1 ring-inset ring-black/10 hover:ring-2 hover:ring-[#00AA5B] transition-all duration-200 active:scale-[0.98] block"
      >
        {visual?.iconUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={visual.iconUrl}
            alt={b.brand}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950">
            <Gamepad2 className="w-10 h-10 text-emerald-400/35" />
          </div>
        )}

        {/* Smooth Bottom Scrim Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/90 via-black/40 to-transparent"
        />

        {/* Brand Title & Starting Price Overlay */}
        <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-3 flex flex-col gap-0.5 min-w-0 z-10">
          <h4 className="text-white text-[12px] sm:text-[13.5px] font-bold leading-snug tracking-tight line-clamp-2 drop-shadow-xs group-hover:text-emerald-300 transition-colors">
            {formatBrandTitle(b.brand)}
          </h4>
          <p className="text-[10px] sm:text-[11px] text-emerald-300/95 font-semibold truncate tabular-nums">
            {b.minPrice > 0
              ? `Mulai Rp${b.minPrice.toLocaleString("id-ID")}`
              : `${b.skusCount} layanan`}
          </p>
        </div>
      </Link>
    );
  };

  if (!mounted) return null;

  return (
    <main className="flex-1 w-full pb-12 lg:pb-14 bg-white">
      {/* 1. Primary Green Gradient Hero Card (Matching /deals & /official) */}
      <section className="max-w-screen-xl mx-auto px-4 md:px-8 pt-4 sm:pt-5">
        <div className="relative overflow-hidden rounded-t-2xl sm:rounded-t-3xl rounded-b-none bg-gradient-to-br from-[#00AA5B] via-[#00B862] to-[#047857] text-white shadow-sm">
          {/* Subtle dot pattern + soft ambient glow */}
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage: "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          />
          <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/15 blur-3xl pointer-events-none" />
          <div className="absolute -left-10 -bottom-16 w-48 h-48 rounded-full bg-emerald-300/20 blur-3xl pointer-events-none" />

          <div className="px-5 sm:px-7 py-5 sm:py-7 relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/20 text-white backdrop-blur-xs border border-white/15">
                  <Zap className="w-3 h-3 fill-amber-300 text-amber-300" />
                  Otomatis 24 Jam
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-black/15 text-emerald-50 border border-white/10">
                  <ShieldCheck className="w-3 h-3 text-white" />
                  {brandCards.length > 0 ? `${brandCards.length} Brand Aktif` : "Harga Transparan"}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Top Up &amp; Tagihan Instan
              </h1>
              <p className="text-xs sm:text-sm text-emerald-50/90 max-w-lg">
                Isi ulang game, pulsa, paket data, token PLN, dan saldo e-wallet lebih cepat dan aman di MarketPointID.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Clean Centered Category Filter Bar */}
      <section className="max-w-screen-xl mx-auto px-4 md:px-8 pt-3 sm:pt-4">
        <div className="flex items-center sm:justify-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-1">
          {TOPUP_CATEGORIES.map((cat) => {
            const IconComp = cat.icon;
            const isActive = selectedCat === cat.id;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={cn(
                  "flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all shrink-0 whitespace-nowrap cursor-pointer",
                  isActive
                    ? "bg-[#00AA5B] text-white shadow-xs"
                    : "bg-slate-100/80 hover:bg-slate-200/70 text-slate-700"
                )}
              >
                <IconComp className={cn("w-3.5 h-3.5", isActive ? "text-white" : "text-slate-500")} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Catalog Grid */}
      <section className="max-w-screen-xl mx-auto px-4 md:px-8 pt-5 sm:pt-6 space-y-6 sm:space-y-8">
        {loading ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5 md:gap-4">
            {Array.from({ length: 12 }).map((_, idx) => (
              <TopUpCardSkeleton key={idx} />
            ))}
          </div>
        ) : filteredBrands.length === 0 ? (
          <div className="py-16 px-4 flex flex-col items-center justify-center text-center space-y-3 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
            <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center border border-slate-200/80">
              <Search className="w-5 h-5 text-slate-400" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-800">Layanan Tidak Ditemukan</h3>
              <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                Tidak ada provider atau game yang cocok dengan pencarian &quot;{search}&quot;.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSearch("");
                setSelectedCat("all");
              }}
              className="h-8.5 px-4 text-xs font-semibold rounded-xl cursor-pointer"
            >
              Reset Filter
            </Button>
          </div>
        ) : selectedCat === "all" ? (
          <div className="space-y-7 sm:space-y-9">
            {groupedCategories.map((group) => {
              const GroupIcon = group.icon;
              return (
                <div key={group.id} className="space-y-3 sm:space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="p-1.5 rounded-lg bg-emerald-50 text-[#00AA5B] shrink-0">
                        <GroupIcon className="w-4 h-4" />
                      </span>
                      <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 truncate">
                        {group.label}
                      </h2>
                      <span className="text-[11px] font-medium text-slate-400 shrink-0">
                        ({group.brands.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCat(group.id)}
                      className="text-xs font-semibold text-[#00AA5B] hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                    >
                      <span>Lihat Semua</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5 md:gap-4">
                    {group.brands.map(renderBrandCard)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="p-1.5 rounded-lg bg-emerald-50 text-[#00AA5B] shrink-0">
                  {(() => {
                    const IconComp = TOPUP_CATEGORIES.find((c) => c.id === selectedCat)?.icon || Layers;
                    return <IconComp className="w-4 h-4" />;
                  })()}
                </span>
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 truncate">
                  {TOPUP_CATEGORIES.find((c) => c.id === selectedCat)?.label || "Semua Layanan"}
                </h2>
                <span className="text-[11px] font-medium text-slate-400 shrink-0">
                  ({filteredBrands.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCat("all")}
                className="text-xs font-semibold text-slate-500 hover:text-[#00AA5B] cursor-pointer shrink-0"
              >
                Semua Kategori
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5 md:gap-4">
              {filteredBrands.map(renderBrandCard)}
            </div>
          </div>
        )}

        {/* 4. Compact Trust Highlights Strip */}
        <div className="pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-slate-50/80 border border-slate-200/60 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">Proses Instan 24 Jam</p>
                <p className="text-[11px] text-slate-500 leading-snug">Otomatis masuk dalam hitungan detik</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">Transaksi Terverifikasi</p>
                <p className="text-[11px] text-slate-500 leading-snug">Pembayaran aman dengan proteksi saldo</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-emerald-50 text-[#00AA5B] flex items-center justify-center shrink-0">
                <Headphones className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">Dukungan Responsif</p>
                <p className="text-[11px] text-slate-500 leading-snug">Bantuan siap sedia jika terjadi kendala</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default function TopUpHubPage() {
  return (
    <Suspense
      fallback={
        <main className="flex-1 w-full bg-white py-5">
          <div className="max-w-screen-xl mx-auto px-4 md:px-8 space-y-4">
            <div className="h-36 bg-slate-100 rounded-t-3xl animate-pulse" />
          </div>
        </main>
      }
    >
      <TopUpHubContent />
    </Suspense>
  );
}
