"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Globe, ChevronDown, Search, Check, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  LANGUAGES,
  CURRENCIES,
  getStoredLanguage,
  getStoredCurrency,
  applyLanguage,
  applyCurrency,
  CURRENCY_EVENT_NAME,
  LOCALE_EVENT_NAME,
} from "@/lib/locale-currency";

export function LocaleCurrencyPicker({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [selectedLang, setSelectedLang] = useState("id");
  const [selectedCurrency, setSelectedCurrency] = useState("IDR");
  const [langSearch, setLangSearch] = useState("");
  const [currencySearch, setCurrencySearch] = useState("");

  useEffect(() => {
    setSelectedLang(getStoredLanguage());
    setSelectedCurrency(getStoredCurrency());

    const syncCurrency = () => setSelectedCurrency(getStoredCurrency());
    const syncLocale = () => setSelectedLang(getStoredLanguage());

    window.addEventListener(CURRENCY_EVENT_NAME, syncCurrency);
    window.addEventListener(LOCALE_EVENT_NAME, syncLocale);
    return () => {
      window.removeEventListener(CURRENCY_EVENT_NAME, syncCurrency);
      window.removeEventListener(LOCALE_EVENT_NAME, syncLocale);
    };
  }, []);

  const currentLang = useMemo(
    () => LANGUAGES.find((l) => l.code === selectedLang) || LANGUAGES[0],
    [selectedLang]
  );

  const currentCurrency = useMemo(
    () => CURRENCIES.find((c) => c.code === selectedCurrency) || CURRENCIES[0],
    [selectedCurrency]
  );

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      (l) =>
        l.nativeName.toLowerCase().includes(q) ||
        l.localName.toLowerCase().includes(q) ||
        l.countryCode.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [langSearch]);

  const filteredCurrencies = useMemo(() => {
    const q = currencySearch.trim().toLowerCase();
    if (!q) return CURRENCIES;
    return CURRENCIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.countryCode.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
    );
  }, [currencySearch]);

  const handleSelectLanguage = (code: string) => {
    setSelectedLang(code);
    setOpen(false);
    applyLanguage(code);
  };

  const handleSelectCurrency = (code: string) => {
    setSelectedCurrency(code);
    applyCurrency(code);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setLangSearch("");
          setCurrencySearch("");
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className={cn(
            "notranslate inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer shrink-0",
            className
          )}
          aria-label="Pilih bahasa dan mata uang"
        >
          <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
          <span className="truncate max-w-[90px]">{currentLang.shortLabel}</span>
          <span className="text-slate-300 dark:text-zinc-600">·</span>
          <span className="font-semibold text-slate-800 dark:text-zinc-100">{currentCurrency.symbol}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
        </button>
      </DialogTrigger>

      <DialogContent className="notranslate w-[calc(100%-24px)] max-w-[680px] p-0 gap-0 rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden shadow-2xl [&>button]:hidden">
        {/* Modal Header */}
        <DialogHeader className="flex flex-row items-center justify-between px-5 py-3.5 border-b border-slate-200/80 dark:border-neutral-800 space-y-0">
          <DialogTitle className="text-[15px] font-bold text-slate-900 dark:text-white">
            Bahasa &amp; mata uang
          </DialogTitle>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Tutup"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </DialogHeader>

        {/* 2-Column Body */}
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-neutral-800">
          {/* Left Column: BAHASA */}
          <div className="flex flex-col p-4 space-y-3">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                Bahasa
              </p>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={langSearch}
                  onChange={(e) => setLangSearch(e.target.value)}
                  placeholder="Cari bahasa"
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50/70 dark:bg-[#0F0F0F] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00AA5B] focus:bg-white dark:focus:bg-[#141414] transition-colors"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-neutral-400 leading-snug">
                {LANGUAGES.length} bahasa · terjemahan otomatis instan
              </p>
            </div>

            <div className="max-h-[260px] sm:max-h-[340px] overflow-y-auto pr-1 space-y-0.5">
              {filteredLanguages.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">Bahasa tidak ditemukan</p>
              ) : (
                filteredLanguages.map((lang) => {
                  const isActive = lang.code === selectedLang;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => handleSelectLanguage(lang.code)}
                      className={cn(
                        "w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer",
                        isActive
                          ? "bg-[#00AA5B]/10 dark:bg-[#00AA5B]/15"
                          : "hover:bg-slate-100/80 dark:hover:bg-neutral-800/70"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={cn(
                            "w-5 text-[10.5px] font-bold tracking-tight shrink-0",
                            isActive
                              ? "text-[#00AA5B]"
                              : "text-slate-500 dark:text-neutral-400"
                          )}
                        >
                          {lang.countryCode}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              "text-xs font-semibold leading-tight truncate",
                              isActive
                                ? "text-[#00AA5B]"
                                : "text-slate-900 dark:text-white"
                            )}
                          >
                            {lang.nativeName}
                          </p>
                          <p className="text-[10.5px] leading-tight text-slate-500 dark:text-neutral-400 truncate">
                            {lang.localName}
                          </p>
                        </div>
                      </div>
                      {isActive && <Check className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: MATA UANG */}
          <div className="flex flex-col p-4 space-y-3">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                Mata Uang
              </p>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={currencySearch}
                  onChange={(e) => setCurrencySearch(e.target.value)}
                  placeholder="Cari mata uang"
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50/70 dark:bg-[#0F0F0F] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00AA5B] focus:bg-white dark:focus:bg-[#141414] transition-colors"
                />
              </div>
            </div>

            <div className="max-h-[260px] sm:max-h-[372px] overflow-y-auto pr-1 space-y-0.5">
              {filteredCurrencies.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">Mata uang tidak ditemukan</p>
              ) : (
                filteredCurrencies.map((curr) => {
                  const isActive = curr.code === selectedCurrency;
                  return (
                    <button
                      key={curr.code}
                      type="button"
                      onClick={() => handleSelectCurrency(curr.code)}
                      className={cn(
                        "w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer",
                        isActive
                          ? "bg-[#00AA5B]/10 dark:bg-[#00AA5B]/15"
                          : "hover:bg-slate-100/80 dark:hover:bg-neutral-800/70"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={cn(
                            "w-5 text-[10.5px] font-bold tracking-tight shrink-0",
                            isActive
                              ? "text-[#00AA5B]"
                              : "text-slate-500 dark:text-neutral-400"
                          )}
                        >
                          {curr.countryCode}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              "text-xs font-semibold leading-tight truncate",
                              isActive
                                ? "text-[#00AA5B]"
                                : "text-slate-900 dark:text-white"
                            )}
                          >
                            {curr.name}
                          </p>
                          <p className="text-[10.5px] leading-tight text-slate-500 dark:text-neutral-400 truncate">
                            {curr.code}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={cn(
                            "text-[11.5px] font-semibold tabular-nums",
                            isActive
                              ? "text-[#00AA5B]"
                              : "text-slate-500 dark:text-neutral-400"
                          )}
                        >
                          {curr.symbol}
                        </span>
                        {isActive && <Check className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
