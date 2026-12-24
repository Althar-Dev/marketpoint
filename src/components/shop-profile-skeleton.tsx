"use client";

import { Skeleton } from "@/components/ui/skeleton";

export function ShopProfileSkeleton() {
  return (
    <main className="flex-1 w-full bg-white dark:bg-[#0A0A0A] pt-[72px] md:pt-20 lg:pt-24 pb-24 lg:pb-16">
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 space-y-5 sm:space-y-6">
        {/* 1. Shop Identity + Action Buttons Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
            {/* Shop Logo */}
            <Skeleton className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl shrink-0" />

            {/* Shop Name, Handle, Rating */}
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <Skeleton className="h-6 sm:h-7 w-40 sm:w-56 rounded-lg" />
                <Skeleton className="h-5 w-5 rounded-md" />
                <Skeleton className="h-5 w-5 rounded-md" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-3.5 w-24 rounded" />
                <Skeleton className="h-3.5 w-20 rounded" />
              </div>
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-3.5 w-24 rounded" />
                <Skeleton className="h-3.5 w-16 rounded" />
              </div>
            </div>
          </div>

          {/* Action Buttons (Chat, Follow, Share) */}
          <div className="flex items-center gap-2 w-full lg:w-auto">
            <Skeleton className="h-9 flex-1 lg:flex-none lg:w-32 rounded-xl" />
            <Skeleton className="h-9 flex-1 lg:flex-none lg:w-28 rounded-xl" />
            <Skeleton className="h-9 w-9 rounded-xl shrink-0" />
          </div>
        </div>

        {/* 2. Bottom 2-Card Row: Left (3-col Stats) | Right (2x2 Performance) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Left Card: Produk, Pengikut, Sukses */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200/70 dark:border-white/[0.07] bg-slate-50/50 dark:bg-[#141414] p-4 grid grid-cols-3 divide-x divide-slate-200/70 dark:divide-white/[0.06]">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col items-center justify-center gap-1.5 px-2">
                <Skeleton className="h-5 w-10 rounded-md" />
                <Skeleton className="h-3 w-14 rounded" />
              </div>
            ))}
          </div>

          {/* Right Card: 2x2 Performance Grid */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200/70 dark:border-white/[0.07] bg-slate-50/50 dark:bg-[#141414] p-4 grid grid-cols-2 gap-x-4 gap-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-2.5">
                <Skeleton className="h-8 w-8 rounded-lg shrink-0" />
                <div className="space-y-1.5 flex-1 min-w-0">
                  <Skeleton className="h-3.5 w-20 rounded" />
                  <Skeleton className="h-3 w-28 rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Underline Navigation Tabs Bar */}
        <div className="border-b border-slate-200/70 dark:border-white/[0.07] flex items-center gap-6 pb-3 overflow-x-auto no-scrollbar">
          <Skeleton className="h-4 w-28 rounded shrink-0" />
          <Skeleton className="h-4 w-24 rounded shrink-0" />
          <Skeleton className="h-4 w-16 rounded shrink-0" />
          <Skeleton className="h-4 w-24 rounded shrink-0" />
        </div>

        {/* 4. Search & Filter Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Skeleton className="h-9 w-full sm:w-72 rounded-xl" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-36 rounded-xl" />
          </div>
        </div>

        {/* 5. Product Cards Grid (matches real ProductCard) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-200/70 dark:border-white/[0.07] bg-white dark:bg-transparent overflow-hidden flex flex-col"
            >
              <Skeleton className="aspect-square w-full rounded-t-xl rounded-b-none" />
              <div className="p-2.5 sm:p-3 space-y-2 flex-1">
                <Skeleton className="h-3.5 w-full rounded" />
                <Skeleton className="h-3.5 w-3/4 rounded" />
                <Skeleton className="h-4 w-1/2 rounded mt-1" />
                <div className="flex items-center justify-between pt-2">
                  <Skeleton className="h-3 w-16 rounded" />
                  <Skeleton className="h-3 w-10 rounded" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
