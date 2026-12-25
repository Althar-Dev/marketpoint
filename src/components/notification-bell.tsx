"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ArrowRight, Settings } from "lucide-react";
import { Icon } from "@iconify/react";
import { useUser, useFirestore } from "@/firebase";
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface UserNotification {
  id: string;
  source?: "USER_NOTIF" | "PG_NOTIF" | "UPDATE_FEED" | "TRANSFER_FALLBACK";
  type?: string;
  category?: "TRANSACTION" | "UPDATE";
  title: string;
  message: string;
  href?: string;
  read?: boolean;
  createdAt?: any;
}

const TRANSACTION_TYPES = new Set([
  "TRANSACTION",
  "ORDER",
  "PAYMENT",
  "DELIVERY",
  "WITHDRAWAL",
  "DISPUTE",
  "REFUND",
  "TOPUP",
]);

function resolveNotifCategory(notif: UserNotification): "TRANSACTION" | "UPDATE" {
  if (notif.category === "TRANSACTION" || notif.category === "UPDATE") {
    return notif.category;
  }
  const t = String(notif.type || "").toUpperCase();
  return TRANSACTION_TYPES.has(t) ? "TRANSACTION" : "UPDATE";
}

function formatRelativeTime(raw: any): string {
  if (!raw) return "";
  try {
    const date =
      typeof raw?.toDate === "function"
        ? raw.toDate()
        : raw instanceof Date
          ? raw
          : new Date(raw);
    if (isNaN(date.getTime())) return "";
    const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (diffSec < 60) return "Baru saja";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} menit lalu`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} jam lalu`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay} hari lalu`;
    return date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "";
  }
}

export function NotificationBell({
  className,
  openOnHover = false,
  onOpenChangeExternal,
}: {
  className?: string;
  openOnHover?: boolean;
  onOpenChangeExternal?: (open: boolean) => void;
}) {
  const { user } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const updateOpen = (next: boolean) => {
    setOpen(next);
    onOpenChangeExternal?.(next);
  };
  const [activeTab, setActiveTab] = useState<"TRANSACTION" | "UPDATE">("TRANSACTION");
  const closeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnter = () => {
    if (!openOnHover) return;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    updateOpen(true);
  };

  const handleMouseLeave = () => {
    if (!openOnHover) return;
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      updateOpen(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      onOpenChangeExternal?.(false);
    };
  }, []);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [pgNotifications, setPgNotifications] = useState<UserNotification[]>([]);
  const [rawAnnouncements, setRawAnnouncements] = useState<any[]>([]);
  const [rawShops, setRawShops] = useState<any[]>([]);
  const [readUpdateIds, setReadUpdateIds] = useState<Set<string>>(new Set());
  const [transferFallbackNotif, setTransferFallbackNotif] = useState<UserNotification | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const fetchPgNotifications = React.useCallback(async () => {
    if (!user) {
      setPgNotifications([]);
      return;
    }
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/notifications?limit=30", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.notifications)) {
        setPgNotifications(
          data.notifications.map((n: any) => ({
            id: String(n.id),
            source: "PG_NOTIF" as const,
            type: n.type || "GENERAL",
            category: n.category === "UPDATE" ? "UPDATE" : "TRANSACTION",
            title: n.title || "Notifikasi",
            message: n.message || "",
            href: n.href || "",
            read: Boolean(n.read),
            createdAt: n.createdAt,
          }))
        );
      }
    } catch {
      // silent
    }
  }, [user]);

  useEffect(() => {
    if (!user?.uid) {
      setPgNotifications([]);
      return;
    }
    fetchPgNotifications();
    const timer = setInterval(fetchPgNotifications, 60_000);
    const onFocus = () => fetchPgNotifications();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [user?.uid, fetchPgNotifications]);

  useEffect(() => {
    if (open && user?.uid) {
      fetchPgNotifications();
    }
  }, [open, user?.uid, fetchPgNotifications]);

  useEffect(() => {
    if (!user?.uid || !db) {
      setNotifications([]);
      setRawAnnouncements([]);
      setRawShops([]);
      setReadUpdateIds(new Set());
      setTransferFallbackNotif(null);
      return;
    }

    const q = query(
      collection(db, "users", user.uid, "notifications"),
      orderBy("createdAt", "desc"),
      limit(20)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: UserNotification[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            source: "USER_NOTIF",
            type: data.type || "GENERAL",
            title: data.title || "Notifikasi",
            message: data.message || "",
            href: data.href || "",
            read: Boolean(data.read),
            createdAt: data.createdAt,
          };
        });
        setNotifications(items);
      },
      (err) => {
        console.warn("[NotificationBell] listener warning:", err);
      }
    );

    // Sync with /updates feed: platform announcements, active shop flash sales & vouchers, and readUpdates
    const unsubAnnouncements = onSnapshot(
      collection(db, "announcements"),
      (snap) => {
        setRawAnnouncements(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => { }
    );

    // Fetch shops from PostgreSQL /api/shops instead of Firestore onSnapshot (saves Firestore reads)
    fetch("/api/shops")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success && Array.isArray(data.shops)) {
          setRawShops(data.shops);
        }
      })
      .catch(() => { });

    const unsubReadUpdates = onSnapshot(
      collection(db, "users", user.uid, "readUpdates"),
      (snap) => {
        setReadUpdateIds(new Set(snap.docs.map((d) => d.id)));
      },
      () => { }
    );

    // Fallback: detect transferred shop directly on shops/{uid} (works even before notifications rules are published)
    const unsubShop = onSnapshot(
      doc(db, "shops", user.uid),
      (shopSnap) => {
        if (!shopSnap.exists()) {
          setTransferFallbackNotif(null);
          return;
        }
        const sData = shopSnap.data();
        if (sData?.transferredFrom && sData?.transferredAt) {
          const tsKey =
            typeof sData.transferredAt?.toMillis === "function"
              ? String(sData.transferredAt.toMillis())
              : String(sData.transferredAt);
          const fallbackId = `shop-transfer-${user.uid}-${tsKey}`;
          const storageKey = `notif_read_${fallbackId}`;
          const isReadLocally =
            typeof window !== "undefined" && localStorage.getItem(storageKey) === "1";

          setTransferFallbackNotif({
            id: fallbackId,
            source: "TRANSFER_FALLBACK",
            type: "SHOP_TRANSFER",
            category: "UPDATE",
            title: "Anda Menerima Kepemilikan Toko!",
            message: `Toko "${sData.name || sData.shopName || "Toko"}" telah dialihkan kepemilikannya kepada Anda. Klik untuk membuka dashboard toko.`,
            href: "/my-shop",
            read: isReadLocally,
            createdAt: sData.transferredAt,
          });
        } else {
          setTransferFallbackNotif(null);
        }
      },
      () => { }
    );

    return () => {
      unsub();
      unsubAnnouncements();
      unsubReadUpdates();
      unsubShop();
    };
  }, [user?.uid, db]);

  const feedUpdateNotifications = React.useMemo<UserNotification[]>(() => {
    const items: UserNotification[] = [];
    const now = Date.now();

    // 1. Platform announcements
    rawAnnouncements.forEach((ann) => {
      if (ann.isActive === false || ann.status === "INACTIVE") return;
      const updateId = `ann-${ann.id}`;
      const ts =
        typeof ann.createdAt?.toMillis === "function"
          ? ann.createdAt.toMillis()
          : ann.createdAt
            ? new Date(ann.createdAt).getTime()
            : now - 3600000;
      items.push({
        id: updateId,
        source: "UPDATE_FEED",
        type: "ANNOUNCEMENT",
        category: "UPDATE",
        title: ann.title || "Pengumuman MarketPointID",
        message: ann.message || ann.content || "",
        href: ann.actionUrl || "/updates",
        read: readUpdateIds.has(updateId),
        createdAt: new Date(isNaN(ts) ? now : ts),
      });
    });

    // 2. Active Flash Sales & Vouchers from shops (synced with /updates)
    rawShops.forEach((shopItem) => {
      const shopName = shopItem.name || shopItem.shopName || "Toko";
      const shopSlug = shopItem.slug || shopItem.id;

      const flashSales = Array.isArray(shopItem.flashSales) ? shopItem.flashSales : [];
      flashSales.forEach((fs: any) => {
        if (fs.status === "ENDED" || fs.status === "CANCELLED" || fs.isActive === false) return;
        const endMs = fs.endTime ? new Date(fs.endTime).getTime() : 0;
        if (endMs && endMs < now) return;
        const fsItems = Array.isArray(fs.items) ? fs.items : [];
        if (fsItems.length === 0) return;
        const firstItem = fsItems[0];
        const updateId = `fs-${fs.id || shopItem.id}-${firstItem.productId || "0"}`;
        const ts = fs.createdAt ? new Date(fs.createdAt).getTime() : now - 1800000;
        items.push({
          id: updateId,
          source: "UPDATE_FEED",
          type: "FLASH_SALE",
          category: "UPDATE",
          title: `Flash Sale dari ${shopName}!`,
          message: `${firstItem.productTitle || "Produk pilihan"} sedang promo Flash Sale. Buruan sebelum kuota habis!`,
          href: "/updates",
          read: readUpdateIds.has(updateId),
          createdAt: new Date(isNaN(ts) ? now : ts),
        });
      });

      const vouchers = Array.isArray(shopItem.vouchers) ? shopItem.vouchers : [];
      vouchers.forEach((v: any) => {
        if (v.status && v.status !== "ACTIVE") return;
        if (v.expiry && new Date(v.expiry).getTime() < now) return;
        const updateId = `voucher-${v.id || v.code}`;
        const discountText =
          v.type === "percentage"
            ? `Diskon ${v.value}%`
            : `Potongan Rp${Number(v.value || 0).toLocaleString("id-ID")}`;
        const ts = v.createdAt ? new Date(v.createdAt).getTime() : now - 3600000;
        items.push({
          id: updateId,
          source: "UPDATE_FEED",
          type: "VOUCHER",
          category: "UPDATE",
          title: `Voucher Toko: ${discountText} dari ${shopName}`,
          message: `Gunakan kode ${v.code} saat checkout di ${shopName}.`,
          href: `/${shopSlug}`,
          read: readUpdateIds.has(updateId),
          createdAt: new Date(isNaN(ts) ? now : ts),
        });
      });
    });

    items.sort((a, b) => {
      const aMs = a.createdAt instanceof Date ? a.createdAt.getTime() : 0;
      const bMs = b.createdAt instanceof Date ? b.createdAt.getTime() : 0;
      return bMs - aMs;
    });

    return items.slice(0, 15);
  }, [rawAnnouncements, rawShops, readUpdateIds]);

  const combinedNotifications = React.useMemo(() => {
    const hasTransferInDb = notifications.some((n) => n.type === "SHOP_TRANSFER");
    const base = transferFallbackNotif && !hasTransferInDb
      ? [transferFallbackNotif, ...pgNotifications, ...notifications]
      : [...pgNotifications, ...notifications];
    const merged = [...base, ...feedUpdateNotifications];
    merged.sort((a, b) => {
      const toMs = (raw: any) => {
        if (!raw) return 0;
        if (typeof raw?.toMillis === "function") return raw.toMillis();
        if (raw instanceof Date) return raw.getTime();
        const t = new Date(raw).getTime();
        return isNaN(t) ? 0 : t;
      };
      return toMs(b.createdAt) - toMs(a.createdAt);
    });
    return merged;
  }, [pgNotifications, notifications, transferFallbackNotif, feedUpdateNotifications]);

  const transactionNotifications = React.useMemo(
    () => combinedNotifications.filter((n) => resolveNotifCategory(n) === "TRANSACTION"),
    [combinedNotifications]
  );

  const updateNotifications = React.useMemo(
    () => combinedNotifications.filter((n) => resolveNotifCategory(n) === "UPDATE"),
    [combinedNotifications]
  );

  const unreadTransactionCount = transactionNotifications.filter((n) => !n.read).length;
  const unreadUpdateCount = updateNotifications.filter((n) => !n.read).length;
  const unreadCount = unreadTransactionCount + unreadUpdateCount;
  const visibleNotifications =
    activeTab === "TRANSACTION" ? transactionNotifications : updateNotifications;

  const handleClickNotification = (notif: UserNotification) => {
    updateOpen(false);
    if (notif.source === "PG_NOTIF") {
      if (!notif.read && user) {
        setPgNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
        );
        user
          .getIdToken()
          .then((token) =>
            fetch("/api/notifications", {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ id: notif.id }),
            })
          )
          .catch(() => { });
      }
    } else if (notif.source === "TRANSFER_FALLBACK" || notif.id.startsWith("shop-transfer-")) {
      if (typeof window !== "undefined") {
        localStorage.setItem(`notif_read_${notif.id}`, "1");
      }
      setTransferFallbackNotif((prev) => (prev ? { ...prev, read: true } : null));
    } else if (notif.source === "UPDATE_FEED" && !notif.read && user?.uid && db) {
      setDoc(doc(db, "users", user.uid, "readUpdates", notif.id), {
        readAt: serverTimestamp(),
      }).catch(() => { });
    } else if (!notif.read && user?.uid && db) {
      updateDoc(doc(db, "users", user.uid, "notifications", notif.id), {
        read: true,
      }).catch(() => { });
    }
  };

  const handleMarkAllRead = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user?.uid || !db || unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      if (pgNotifications.some((n) => !n.read)) {
        setPgNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        user
          .getIdToken()
          .then((token) =>
            fetch("/api/notifications", {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ markAll: true }),
            })
          )
          .catch(() => { });
      }
      if (transferFallbackNotif && !transferFallbackNotif.read) {
        if (typeof window !== "undefined") {
          localStorage.setItem(`notif_read_${transferFallbackNotif.id}`, "1");
        }
        setTransferFallbackNotif((prev) => (prev ? { ...prev, read: true } : null));
      }
      const batch = writeBatch(db);
      let hasWrites = false;

      notifications
        .filter((n) => !n.read)
        .forEach((n) => {
          batch.update(doc(db, "users", user.uid, "notifications", n.id), {
            read: true,
          });
          hasWrites = true;
        });

      feedUpdateNotifications
        .filter((n) => !n.read)
        .forEach((n) => {
          batch.set(doc(db, "users", user.uid, "readUpdates", n.id), {
            readAt: serverTimestamp(),
          });
          hasWrites = true;
        });

      if (hasWrites) {
        await batch.commit();
      }
    } catch (err) {
      console.warn("[NotificationBell] mark all read error:", err);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave} className="inline-flex">
      <DropdownMenu open={open} onOpenChange={updateOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className={cn(
              "relative rounded-xl h-10 w-10 text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-800 transition-all duration-150 hover:scale-105 active:scale-95 [&_svg]:size-[18px] md:[&_svg]:size-5 cursor-pointer",
              open && "bg-slate-100 text-slate-900 dark:bg-neutral-800 dark:text-white",
              className
            )}
            aria-label="Notifikasi"
          >
            <Bell className="w-4 h-4 md:w-5 md:h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-0.5 right-0.5 md:top-1.5 md:right-1.5 min-w-[14px] h-[14px] md:min-w-[16px] md:h-4 px-0.5 md:px-1 rounded-full bg-[#FF385C] text-white text-[9px] md:text-[10px] font-extrabold leading-none flex items-center justify-center ring-[1.5px] md:ring-2 ring-white dark:ring-[#0A0A0A] tabular-nums">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="center"
          collisionPadding={12}
          sideOffset={11}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          className="header-dropdown-roll w-[330px] sm:w-[370px] rounded-t-none rounded-b-2xl border border-t-0 border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-0 shadow-[0_14px_38px_rgba(15,23,42,0.14)] overflow-hidden origin-top"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/80 dark:border-neutral-800 bg-slate-50/70 dark:bg-[#101010]">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Notifikasi
              </span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#FF385C]/10 text-[#FF385C] text-[10.5px] font-bold tabular-nums">
                  {unreadCount} baru
                </span>
              )}
            </div>
            <Link
              href="/settings/notifications"
              onClick={() => setOpen(false)}
              title="Pengaturan Notifikasi"
              aria-label="Pengaturan Notifikasi"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-neutral-800 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>

          {/* 2 Tabs: Transaksi | Update */}
          <div className="grid grid-cols-2 border-b border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414]">
            <button
              type="button"
              onClick={() => setActiveTab("TRANSACTION")}
              className={cn(
                "relative flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold transition-colors cursor-pointer border-0 border-b-2 outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0",
                activeTab === "TRANSACTION"
                  ? "border-b-[#00AA5B] text-[#00AA5B]"
                  : "border-b-transparent text-slate-500 hover:text-slate-800 dark:text-neutral-400 dark:hover:text-neutral-200"
              )}
            >
              <span>Transaksi</span>
              {unreadTransactionCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#FF385C] text-white text-[10px] font-extrabold leading-none flex items-center justify-center tabular-nums">
                  {unreadTransactionCount > 9 ? "9+" : unreadTransactionCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("UPDATE")}
              className={cn(
                "relative flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold transition-colors cursor-pointer border-0 border-b-2 outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0",
                activeTab === "UPDATE"
                  ? "border-b-[#00AA5B] text-[#00AA5B]"
                  : "border-b-transparent text-slate-500 hover:text-slate-800 dark:text-neutral-400 dark:hover:text-neutral-200"
              )}
            >
              <span>Update</span>
              {unreadUpdateCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#FF385C] text-white text-[10px] font-extrabold leading-none flex items-center justify-center tabular-nums">
                  {unreadUpdateCount > 9 ? "9+" : unreadUpdateCount}
                </span>
              )}
            </button>
          </div>

          {/* Notification List */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800/80">
            {visibleNotifications.length === 0 ? (
              <div className="py-10 px-6 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-neutral-800 text-slate-400 dark:text-neutral-500 flex items-center justify-center mx-auto">
                  {activeTab === "TRANSACTION" ? (
                    <Icon icon="solar:bill-list-bold-duotone" className="w-5 h-5" />
                  ) : (
                    <Icon icon="solar:bell-bing-bold-duotone" className="w-5 h-5" />
                  )}
                </div>
                <p className="text-xs font-bold text-slate-700 dark:text-neutral-200">
                  {activeTab === "TRANSACTION"
                    ? "Belum ada notifikasi transaksi"
                    : "Belum ada update terbaru"}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-relaxed">
                  {activeTab === "TRANSACTION"
                    ? "Status pesanan, pembayaran, pengiriman digital, dan penarikan saldo akan muncul di sini."
                    : "Info transfer toko, keamanan akun, promo, dan pembaruan platform akan muncul di sini."}
                </p>
              </div>
            ) : (
              visibleNotifications.map((notif) => {
                const isTransfer = notif.type === "SHOP_TRANSFER";
                const isFlashSale = notif.type === "FLASH_SALE";
                const isVoucher = notif.type === "VOUCHER";
                const isAnnouncement = notif.type === "ANNOUNCEMENT";
                const isTx = resolveNotifCategory(notif) === "TRANSACTION";
                const targetHref = isTx
                  ? notif.href || "/transactions"
                  : isFlashSale
                    ? "/updates?tab=flash_sale"
                    : isVoucher
                      ? "/updates?tab=voucher"
                      : "/updates?tab=system";
                return (
                  <Link
                    key={notif.id}
                    href={targetHref}
                    onClick={() => handleClickNotification(notif)}
                    className={cn(
                      "group w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer",
                      !notif.read
                        ? "bg-[#00AA5B]/[0.05] hover:bg-[#00AA5B]/[0.09] dark:bg-[#00AA5B]/[0.08] dark:hover:bg-[#00AA5B]/[0.13]"
                        : "hover:bg-slate-50 dark:hover:bg-neutral-800/60"
                    )}
                  >
                    <div
                      className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5",
                        isTransfer
                          ? "bg-emerald-500/12 text-[#00AA5B] border border-[#00AA5B]/25"
                          : isFlashSale
                            ? "bg-rose-500/12 text-rose-500 border border-rose-500/25"
                            : isVoucher
                              ? "bg-orange-500/12 text-orange-500 border border-orange-500/25"
                              : isAnnouncement
                                ? "bg-sky-500/12 text-sky-500 border border-sky-500/25"
                                : isTx
                                  ? "bg-emerald-500/12 text-[#00AA5B] border border-[#00AA5B]/25"
                                  : "bg-indigo-500/12 text-indigo-500 border border-indigo-500/25"
                      )}
                    >
                      {isTransfer ? (
                        <Icon icon="solar:shop-2-bold-duotone" className="w-5 h-5" />
                      ) : isFlashSale ? (
                        <Icon icon="solar:fire-bold-duotone" className="w-5 h-5" />
                      ) : isVoucher ? (
                        <Icon icon="solar:ticket-sale-bold-duotone" className="w-5 h-5" />
                      ) : isAnnouncement ? (
                        <Icon icon="solar:chat-round-dots-bold-duotone" className="w-5 h-5" />
                      ) : isTx ? (
                        <Icon icon="solar:bill-list-bold-duotone" className="w-5 h-5" />
                      ) : (
                        <Icon icon="solar:bell-bing-bold-duotone" className="w-5 h-5" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[12.5px] font-bold text-slate-900 dark:text-white leading-snug group-hover:text-[#00AA5B] transition-colors">
                          {notif.title}
                        </p>
                        {!notif.read && (
                          <span className="w-2 h-2 rounded-full bg-[#00AA5B] shrink-0 mt-1.5" />
                        )}
                      </div>
                      <p className="text-[11.5px] text-slate-600 dark:text-neutral-300 leading-relaxed line-clamp-2">
                        {notif.message}
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10.5px] text-slate-400 dark:text-neutral-500 font-medium">
                          {formatRelativeTime(notif.createdAt)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00AA5B]">
                          <span>Lihat</span>
                          <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
          {/* Footer Bar: Tandai semua dibaca | Lihat selengkapnya */}
          <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414]">
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || markingAll}
              className={cn(
                "text-xs font-semibold transition-colors",
                unreadCount > 0
                  ? "text-[#00AA5B] hover:text-[#00944F] cursor-pointer"
                  : "text-[#00AA5B]/60 cursor-default"
              )}
            >
              Tandai semua dibaca
            </button>
            <Link
              href={activeTab === "TRANSACTION" ? "/transactions" : "/updates"}
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-[#00AA5B] hover:text-[#00944F] transition-colors"
            >
              Lihat selengkapnya
            </Link>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
