"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useUser, useFirestore, useDoc, useMemoFirebase, useAuth } from "@/firebase";
import { doc } from "firebase/firestore";
import { MarketHeader } from "@/components/market-header";
import { MarketFooter } from "@/components/market-footer";
import { DesktopAccountSidebar } from "@/components/desktop-account-sidebar";
import { DesktopProfileSkeleton } from "@/components/desktop-profile-skeleton";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Star,
  ChevronLeft,
  Search,
  Store,
  MessageSquare,
  ShoppingBag,
  Loader2,
  CheckCircle2,
  Clock,
  X,
  Send,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface BuyerReview {
  id: string;
  transactionId: string;
  invoiceNumber: string;
  productId: string;
  productName: string;
  productSlug?: string | null;
  productImage?: string | null;
  variantName?: string | null;
  shopId: string;
  shopName?: string | null;
  shopSlug?: string | null;
  shopLogo?: string | null;
  shopIsVerified?: boolean;
  shopIsOfficial?: boolean;
  rating: number;
  comment: string;
  isAnonymous: boolean;
  sellerReply?: string | null;
  sellerRepliedAt?: string | null;
  totalAmount?: number;
  createdAt: string;
}

interface PendingReviewOrder {
  id: string;
  invoiceNumber: string;
  productId: string;
  productTitle: string;
  productImage?: string | null;
  variant?: string | null;
  shopId?: string | null;
  totalAmount: number;
  createdAt: string;
}

const RATING_LABELS: Record<number, string> = {
  1: "Sangat Buruk",
  2: "Kurang Memuaskan",
  3: "Cukup Baik",
  4: "Bagus",
  5: "Sangat Memuaskan!",
};

function formatDateId(raw?: string | null): string {
  if (!raw) return "";
  try {
    return new Date(raw).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export default function InboxReviewsPage() {
  const router = useRouter();
  const auth = useAuth();
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<"pending" | "reviewed">("pending");
  const [replyFilter, setReplyFilter] = useState<"all" | "replied">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [myReviews, setMyReviews] = useState<BuyerReview[]>([]);
  const [paidOrders, setPaidOrders] = useState<PendingReviewOrder[]>([]);

  // Write Review Modal state
  const [reviewTarget, setReviewTarget] = useState<PendingReviewOrder | null>(null);
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const userRef = useMemoFirebase(() => (db && user ? doc(db, "users", user.uid) : null), [db, user]);
  const walletRef = useMemoFirebase(
    () => (db && user ? doc(db, "users", user.uid, "wallet", "info") : null),
    [db, user]
  );
  const shopRef = useMemoFirebase(() => (db && user ? doc(db, "shops", user.uid) : null), [db, user]);

  const { data: userData } = useDoc(userRef);
  const { data: wallet } = useDoc(walletRef);
  const { data: shop } = useDoc(shopRef);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?redirect=/inbox/reviews");
    }
  }, [authLoading, user, router]);

  const loadData = useCallback(async () => {
    if (!user?.uid) return;
    setLoading(true);
    try {
      const [revRes, txRes] = await Promise.all([
        fetch(`/api/reviews?userId=${encodeURIComponent(user.uid)}&limit=100`, { cache: "no-store" }),
        fetch(`/api/transactions?userId=${encodeURIComponent(user.uid)}&limit=200`, { cache: "no-store" }),
      ]);
      const revData = revRes.ok ? await revRes.json() : null;
      const txData = txRes.ok ? await txRes.json() : null;

      const reviewsList: BuyerReview[] = Array.isArray(revData?.reviews) ? revData.reviews : [];
      setMyReviews(reviewsList);

      const txs: any[] = Array.isArray(txData?.transactions) ? txData.transactions : [];
      const paidProductTxs = txs
        .filter((t) => {
          const st = String(t.status || "").toUpperCase();
          const isPaid = ["PAID", "SETTLED", "COMPLETED", "SUCCESS", "DELIVERED"].includes(st);
          const isProduct = Boolean(t.productId) && !String(t.productTitle || "").toLowerCase().startsWith("top up saldo");
          return isPaid && isProduct;
        })
        .map((t) => ({
          id: String(t.id),
          invoiceNumber: String(t.invoiceNumber || t.id),
          productId: String(t.productId),
          productTitle: String(t.productTitle || "Produk Digital"),
          productImage: t.productImage || null,
          variant: t.variant || null,
          shopId: t.shopId || null,
          totalAmount: Number(t.totalAmount || 0),
          createdAt: t.createdAt || new Date().toISOString(),
        }));
      setPaidOrders(paidProductTxs);
    } catch (err) {
      console.error("[INBOX REVIEWS LOAD ERROR]", err);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    if (user?.uid) loadData();
  }, [user?.uid, loadData]);

  const reviewedKeys = useMemo(() => {
    const s = new Set<string>();
    for (const r of myReviews) {
      if (r.transactionId) s.add(String(r.transactionId));
      if (r.invoiceNumber) s.add(String(r.invoiceNumber));
    }
    return s;
  }, [myReviews]);

  const pendingOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return paidOrders.filter((o) => {
      if (reviewedKeys.has(o.id) || reviewedKeys.has(o.invoiceNumber)) return false;
      if (!q) return true;
      return (
        o.productTitle.toLowerCase().includes(q) ||
        o.invoiceNumber.toLowerCase().includes(q) ||
        String(o.variant || "").toLowerCase().includes(q)
      );
    });
  }, [paidOrders, reviewedKeys, searchQuery]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return myReviews.filter((r) => {
      if (replyFilter === "replied" && !r.sellerReply) return false;
      if (!q) return true;
      return (
        r.productName.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q) ||
        String(r.shopName || "").toLowerCase().includes(q) ||
        String(r.sellerReply || "").toLowerCase().includes(q)
      );
    });
  }, [myReviews, replyFilter, searchQuery]);

  // Switch automatically to "Ulasan Saya" if nothing pending but user already has reviews
  useEffect(() => {
    if (!loading && pendingOrders.length === 0 && myReviews.length > 0 && !searchQuery) {
      setActiveTab("reviewed");
    }
  }, [loading, pendingOrders.length, myReviews.length, searchQuery]);

  const openWriteModal = (order: PendingReviewOrder) => {
    setReviewTarget(order);
    setRating(5);
    setComment("");
    setIsAnonymous(false);
  };

  const handleSubmitReview = async () => {
    if (!reviewTarget || !user) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: reviewTarget.id,
          invoiceNumber: reviewTarget.invoiceNumber,
          productId: reviewTarget.productId,
          productName: reviewTarget.productTitle,
          shopId: reviewTarget.shopId || "marketpoint",
          userId: user.uid,
          userName: userData?.displayName || user.displayName || "Pembeli",
          userAvatar: userData?.photoURL || user.photoURL || null,
          rating,
          comment: comment.trim(),
          isAnonymous,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal mengirim ulasan.");
      }

      toast({
        title: "Ulasan Berhasil Dikirim!",
        description: `Terima kasih telah memberi rating ${rating} bintang untuk "${reviewTarget.productTitle}".`,
      });
      setReviewTarget(null);
      setActiveTab("reviewed");
      await loadData();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mengirim Ulasan",
        description: err.message || "Silakan coba lagi.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await auth?.signOut().catch(() => {});
    router.push("/login");
  };

  if (authLoading) {
    return <DesktopProfileSkeleton />;
  }

  const repliedCount = myReviews.filter((r) => Boolean(r.sellerReply)).length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0A0A] flex flex-col font-body text-slate-900 dark:text-neutral-100">
      {/* Desktop Header */}
      <div className="hidden md:block">
        <MarketHeader />
      </div>

      {/* Mobile Sticky Header */}
      <header className="md:hidden sticky top-0 z-40 h-12 bg-white dark:bg-[#0A0A0A] border-b border-slate-200 dark:border-neutral-800 px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Kembali"
            className="w-8 h-8 -ml-1 rounded-full flex items-center justify-center text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-sm font-bold text-slate-900 dark:text-white truncate">
            Ulasan Saya
          </h1>
        </div>
        <span className="text-[11px] font-semibold text-slate-400">
          {myReviews.length} ulasan
        </span>
      </header>

      <div className="flex-1 w-full md:pt-16 pb-20 md:pb-12">
        <main className="max-w-screen-xl mx-auto w-full px-3 py-3 sm:p-6">
          <div className="flex gap-6 items-start">
            {/* Desktop Account Sidebar */}
            <div className="hidden md:block shrink-0">
              <DesktopAccountSidebar
                user={user}
                userData={userData}
                wallet={wallet}
                shop={shop}
                hasShop={Boolean(userData?.hasShop || shop)}
                onLogout={handleLogout}
              />
            </div>

            {/* Main Content */}
            <div className="flex-1 min-w-0 space-y-4">
              {/* Desktop Page Title */}
              <div className="hidden md:flex items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Ulasan Produk
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Beri rating untuk pesanan selesai dan lihat balasan dari penjual.
                  </p>
                </div>
              </div>

              {/* Tabs + Search Bar */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden">
                <div className="flex border-b border-slate-100 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => setActiveTab("pending")}
                    className={cn(
                      "flex-1 py-3 text-xs sm:text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-1.5",
                      activeTab === "pending"
                        ? "border-[#00AA5B] text-[#00AA5B]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-neutral-200"
                    )}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Menunggu Diulas</span>
                    {pendingOrders.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-extrabold leading-none">
                        {pendingOrders.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("reviewed")}
                    className={cn(
                      "flex-1 py-3 text-xs sm:text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-1.5",
                      activeTab === "reviewed"
                        ? "border-[#00AA5B] text-[#00AA5B]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-neutral-200"
                    )}
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>Ulasan Saya</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 text-[10px] font-bold leading-none">
                      {myReviews.length}
                    </span>
                  </button>
                </div>

                {/* Search & Sub-filter */}
                <div className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari produk, toko, atau nomor invoice..."
                      className="h-9 pl-9 pr-8 rounded-xl text-xs bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-800"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {activeTab === "reviewed" && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setReplyFilter("all")}
                        className={cn(
                          "px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors",
                          replyFilter === "all"
                            ? "bg-[#00AA5B] text-white border-[#00AA5B]"
                            : "bg-white dark:bg-neutral-900 text-slate-600 dark:text-neutral-300 border-slate-200 dark:border-neutral-800"
                        )}
                      >
                        Semua ({myReviews.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyFilter("replied")}
                        className={cn(
                          "px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors",
                          replyFilter === "replied"
                            ? "bg-[#00AA5B] text-white border-[#00AA5B]"
                            : "bg-white dark:bg-neutral-900 text-slate-600 dark:text-neutral-300 border-slate-200 dark:border-neutral-800"
                        )}
                      >
                        Dibalas Toko ({repliedCount})
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* List Body */}
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="p-4 rounded-2xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414] space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        <Skeleton className="w-14 h-14 rounded-xl shrink-0" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-3.5 w-3/4 rounded" />
                          <Skeleton className="h-3 w-1/3 rounded" />
                        </div>
                      </div>
                      <Skeleton className="h-9 w-full rounded-xl" />
                    </div>
                  ))}
                </div>
              ) : activeTab === "pending" ? (
                pendingOrders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-neutral-800 bg-white dark:bg-[#141414] py-14 px-6 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00AA5B] flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 max-w-xs mx-auto">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Tidak Ada Pesanan Menunggu Diulas
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-neutral-400">
                        Semua pesanan selesai Anda sudah diulas atau belum ada transaksi produk digital.
                      </p>
                    </div>
                    <Button
                      asChild
                      size="sm"
                      className="bg-[#00AA5B] hover:bg-[#00944F] text-white rounded-xl text-xs font-bold"
                    >
                      <Link href="/">Mulai Belanja</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pendingOrders.map((order) => (
                      <div
                        key={order.id}
                        className="p-4 rounded-2xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-neutral-800 overflow-hidden shrink-0 border border-slate-200/60 dark:border-neutral-700">
                            {order.productImage ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={order.productImage}
                                alt={order.productTitle}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-400">
                                <ShoppingBag className="w-5 h-5" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                              {order.productTitle}
                            </p>
                            {order.variant && (
                              <p className="text-[11px] text-slate-500 dark:text-neutral-400 truncate">
                                Varian: {order.variant}
                              </p>
                            )}
                            <div className="flex items-center gap-2 flex-wrap text-[10.5px] text-slate-400">
                              <span>#{order.invoiceNumber}</span>
                              <span>•</span>
                              <span>{formatDateId(order.createdAt)}</span>
                              <span>•</span>
                              <span className="font-bold text-slate-700 dark:text-neutral-200">
                                Rp {order.totalAmount.toLocaleString("id-ID")}
                              </span>
                            </div>
                          </div>
                        </div>

                        <Button
                          type="button"
                          onClick={() => openWriteModal(order)}
                          className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 fill-white" />
                          <span>Tulis Ulasan</span>
                        </Button>
                      </div>
                    ))}
                  </div>
                )
              ) : filteredReviews.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-neutral-800 bg-white dark:bg-[#141414] py-14 px-6 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-neutral-800 text-slate-400 flex items-center justify-center mx-auto">
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <div className="space-y-1 max-w-xs mx-auto">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Belum Ada Ulasan
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-neutral-400">
                      {replyFilter === "replied"
                        ? "Belum ada ulasan Anda yang dibalas oleh penjual."
                        : "Ulasan yang Anda tulis untuk pesanan selesai akan muncul di sini."}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-4 rounded-2xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#141414] space-y-3"
                    >
                      {/* Shop & Date Header */}
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-neutral-800">
                        <Link
                          href={`/${rev.shopSlug || "marketpoint"}`}
                          className="flex items-center gap-2 min-w-0 group"
                        >
                          <Avatar className="w-6 h-6 rounded-full border border-slate-200 dark:border-neutral-700 shrink-0">
                            {rev.shopLogo && <AvatarImage src={rev.shopLogo} alt={rev.shopName || "Toko"} />}
                            <AvatarFallback className="bg-[#00AA5B]/10 text-[#00AA5B] text-[10px] font-bold">
                              {(rev.shopName || "T").slice(0, 1)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#00AA5B] truncate">
                            {rev.shopName || "Toko Seller"}
                          </span>
                          {rev.shopIsVerified && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src="/assets/badge/verified.png?v=3" alt="Verified" className="w-3.5 h-3.5 object-contain shrink-0" />
                          )}
                          {rev.shopIsOfficial && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src="/assets/badge/officials.png" alt="Official" className="w-3.5 h-3.5 object-contain shrink-0" />
                          )}
                        </Link>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {formatDateId(rev.createdAt)}
                        </span>
                      </div>

                      {/* Product Info */}
                      <Link
                        href={`/${rev.shopSlug || "marketpoint"}/${rev.productSlug || rev.productId}`}
                        className="flex items-center gap-3 group"
                      >
                        <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-neutral-800 overflow-hidden shrink-0 border border-slate-200/60 dark:border-neutral-700">
                          {rev.productImage ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={rev.productImage} alt={rev.productName} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <ShoppingBag className="w-4 h-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-[#00AA5B] line-clamp-1 transition-colors">
                            {rev.productName}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={cn(
                                    "w-3.5 h-3.5",
                                    star <= rev.rating
                                      ? "text-[#FFC400] fill-[#FFC400]"
                                      : "text-slate-200 dark:text-neutral-700"
                                  )}
                                />
                              ))}
                            </div>
                            {rev.variantName && (
                              <span className="text-[11px] text-slate-400">
                                • Varian: {rev.variantName}
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>

                      {/* Buyer Comment */}
                      {rev.comment && (
                        <p className="text-xs sm:text-[13px] text-slate-700 dark:text-neutral-200 leading-relaxed bg-slate-50/80 dark:bg-neutral-900/70 p-3 rounded-xl">
                          {rev.comment}
                        </p>
                      )}

                      {/* Seller Reply Box */}
                      {rev.sellerReply && (
                        <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-[#00AA5B]/20 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold text-[#00AA5B] flex items-center gap-1">
                              <Store className="w-3 h-3" />
                              Balasan Penjual
                            </span>
                            {rev.sellerRepliedAt && (
                              <span className="text-[10px] text-slate-400">
                                {formatDateId(rev.sellerRepliedAt)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 dark:text-neutral-200 leading-relaxed">
                            {rev.sellerReply}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      <div className="hidden md:block">
        <MarketFooter />
      </div>

      {/* Write Review Modal */}
      <Dialog open={Boolean(reviewTarget)} onOpenChange={(o) => !o && setReviewTarget(null)}>
        <DialogContent className="w-[calc(100%-24px)] max-w-md rounded-2xl p-5 bg-white dark:bg-[#141414] border border-slate-200 dark:border-neutral-800">
          <DialogHeader className="text-left space-y-1">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
              Tulis Ulasan Produk
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-neutral-400 line-clamp-2">
              {reviewTarget?.productTitle}
              {reviewTarget?.variant ? ` (${reviewTarget.variant})` : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Star Picker */}
            <div className="flex flex-col items-center gap-2 py-2 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200/70 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 transition-transform active:scale-90 cursor-pointer"
                  >
                    <Star
                      className={cn(
                        "w-8 h-8 transition-colors",
                        star <= rating
                          ? "text-[#FFC400] fill-[#FFC400]"
                          : "text-slate-300 dark:text-neutral-700"
                      )}
                    />
                  </button>
                ))}
              </div>
              <span className="text-xs font-bold text-slate-700 dark:text-neutral-200">
                {RATING_LABELS[rating]}
              </span>
            </div>

            {/* Comment */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-neutral-300">
                Ulasan Anda (opsional)
              </label>
              <Textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={4}
                placeholder="Ceritakan pengalaman Anda tentang kecepatan pengiriman, kualitas produk, atau pelayanan penjual..."
                className="rounded-xl text-xs resize-none"
              />
            </div>

            {/* Anonymous toggle */}
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-neutral-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="rounded border-slate-300 text-[#00AA5B] focus:ring-[#00AA5B]"
              />
              <span>Sembunyikan nama saya (tampil sebagai Anonim)</span>
            </label>
          </div>

          <DialogFooter className="flex flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReviewTarget(null)}
              className="h-9 rounded-xl text-xs font-semibold"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleSubmitReview}
              disabled={submitting}
              className="h-9 px-4 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] text-white text-xs font-bold gap-1.5"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>Kirim Ulasan</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
