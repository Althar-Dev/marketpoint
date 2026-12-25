"use client";

import Link from "next/link";
import { doc, collection } from "firebase/firestore";
import {
  useUser,
  useFirestore,
  useDoc,
  useCollection,
  useMemoFirebase,
} from "@/firebase";
import { useUserBalance } from "@/hooks/use-user-balance";
import { Heart, Store } from "lucide-react";

export function MobileHomeQuickBar() {
  const { user } = useUser();
  const db = useFirestore();
  const { balance: pgBalance } = useUserBalance();

  const userDocRef = useMemoFirebase(() => {
    if (!user || !db) return null;
    return doc(db, "users", user.uid);
  }, [db, user]);
  const { data: userData } = useDoc(userDocRef);

  const shopDocRef = useMemoFirebase(() => {
    if (!user || !db) return null;
    return doc(db, "shops", user.uid);
  }, [db, user]);
  const { data: shopData } = useDoc(shopDocRef);

  const walletRef = useMemoFirebase(() => {
    if (!user || !db) return null;
    return doc(db, "users", user.uid, "wallet", "info");
  }, [db, user]);
  const { data: wallet } = useDoc(walletRef);

  const wishlistColRef = useMemoFirebase(() => {
    if (!user || !db) return null;
    return collection(db, "users", user.uid, "wishlist");
  }, [db, user]);
  const { data: wishlistDocs } = useCollection(wishlistColRef);

  const displayBalance =
    typeof pgBalance === "number" ? pgBalance : Number(wallet?.balance || 0);
  const displayMCoins = Number(wallet?.mcoins ?? wallet?.coins ?? 0);
  const wishlistCount = Array.isArray(wishlistDocs) ? wishlistDocs.length : 0;

  const hasShop = Boolean(
    user &&
      ((shopData &&
        (shopData.name ||
          shopData.shopName ||
          shopData.slug ||
          shopData.id ||
          shopData.createdAt)) ||
        userData?.hasShop ||
        userData?.staffShopId ||
        userData?.shopId)
  );

  const shopLabel =
    shopData?.name || shopData?.shopName || "Kelola Toko";

  return (
    <section className="md:hidden px-3.5 pt-3 pb-1 bg-white dark:bg-[#0A0A0A]">
      <div className="grid grid-cols-3 divide-x divide-neutral-200 dark:divide-white/15 rounded-2xl border border-neutral-300/90 dark:border-white/15 bg-white dark:bg-[#141414] shadow-[0_1px_4px_rgba(15,23,42,0.06)] overflow-hidden">
        {/* 1. Saldo & MCoin (Left Aligned) */}
        <Link
          href={user ? "/wallet" : "/login"}
          className="px-3 py-2.5 flex flex-col items-start text-left justify-center gap-0.5 hover:bg-slate-50 active:bg-slate-100/70 transition-colors min-w-0"
        >
          <div className="flex items-center justify-start gap-1.5 min-w-0 max-w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/icon/wallets.png"
              alt="Saldo"
              className="w-4 h-4 object-contain shrink-0"
            />
            <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
              {user ? `Rp ${displayBalance.toLocaleString("id-ID")}` : "Saldo"}
            </span>
          </div>
          <div className="flex items-center justify-start gap-1 min-w-0 max-w-full pl-0.5">
            {user ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/icon/mcoins.png"
                  alt="MCoin"
                  className="w-3.5 h-3.5 object-contain shrink-0"
                />
                <span className="text-[10px] font-medium text-slate-500 dark:text-neutral-400 truncate">
                  {displayMCoins.toLocaleString("id-ID")} MCoin
                </span>
              </>
            ) : (
              <span className="text-[10px] font-medium text-[#00AA5B] truncate">
                Masuk dulu
              </span>
            )}
          </div>
        </Link>

        {/* 2. Wishlist (Center Aligned) */}
        <Link
          href={user ? "/wishlist" : "/login?redirect=/wishlist"}
          className="px-2.5 py-2.5 flex flex-col items-center text-center justify-center gap-0.5 hover:bg-slate-50 active:bg-slate-100/70 transition-colors min-w-0"
        >
          <div className="flex items-center justify-center gap-1.5 min-w-0 max-w-full">
            <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500/15 shrink-0" />
            <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
              Wishlist
            </span>
          </div>
          <span className="text-[10px] font-medium text-slate-500 dark:text-neutral-400 truncate max-w-full">
            {user && wishlistCount > 0
              ? `${wishlistCount} tersimpan`
              : "Produk impian"}
          </span>
        </Link>

        {/* 3. Toko / Buka Toko (Center Aligned) */}
        <Link
          href={
            !user
              ? "/login?redirect=/my-shop/setup"
              : hasShop
              ? "/my-shop"
              : "/my-shop/setup"
          }
          className="px-2.5 py-2.5 flex flex-col items-center text-center justify-center gap-0.5 hover:bg-slate-50 active:bg-slate-100/70 transition-colors min-w-0"
        >
          <div className="flex items-center justify-center gap-1.5 min-w-0 max-w-full">
            <Store className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
            <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
              {hasShop ? "Toko" : "Buka Toko"}
            </span>
          </div>
          <span className="text-[10px] font-medium text-[#00AA5B] truncate max-w-full">
            {hasShop ? shopLabel : "Gratis & mudah"}
          </span>
        </Link>
      </div>
    </section>
  );
}
