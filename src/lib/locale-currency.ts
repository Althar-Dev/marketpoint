"use client";

import { useEffect, useState } from "react";

export interface LanguageOption {
  code: string;        // Google Translate / ISO code (id, en, zh-CN, vi, ru, de, es, it, ja, ko, ms, th)
  countryCode: string; // Short badge shown on the left (ID, GB, CN, ...)
  nativeName: string;  // e.g. Bahasa Indonesia, English, 中文
  localName: string;   // e.g. Indonesia, Inggris, Mandarin
  shortLabel: string;  // Shown on header trigger pill (Indonesia, English, ...)
}

export interface CurrencyOption {
  code: string;        // IDR, USD, EUR, ...
  countryCode: string; // ID, US, EU, ...
  name: string;        // Rupiah Indonesia, Dolar AS, ...
  symbol: string;      // Rp, $, €, ...
  fallbackRateFromIdr: number; // 1 IDR = X currency
  decimals: number;
}

export const LANGUAGES: LanguageOption[] = [
  { code: "id", countryCode: "ID", nativeName: "Bahasa Indonesia", localName: "Indonesia", shortLabel: "Indonesia" },
  { code: "en", countryCode: "GB", nativeName: "English", localName: "Inggris", shortLabel: "English" },
  { code: "zh-CN", countryCode: "CN", nativeName: "中文 (简体)", localName: "Mandarin (Sederhana)", shortLabel: "中文" },
  { code: "zh-TW", countryCode: "TW", nativeName: "中文 (繁體)", localName: "Mandarin (Tradisional)", shortLabel: "繁體中文" },
  { code: "vi", countryCode: "VN", nativeName: "Tiếng Việt", localName: "Vietnam", shortLabel: "Tiếng Việt" },
  { code: "ms", countryCode: "MY", nativeName: "Bahasa Melayu", localName: "Melayu", shortLabel: "Melayu" },
  { code: "th", countryCode: "TH", nativeName: "ไทย", localName: "Thailand", shortLabel: "ไทย" },
  { code: "tl", countryCode: "PH", nativeName: "Filipino", localName: "Filipina / Tagalog", shortLabel: "Filipino" },
  { code: "ja", countryCode: "JP", nativeName: "日本語", localName: "Jepang", shortLabel: "日本語" },
  { code: "ko", countryCode: "KR", nativeName: "한국어", localName: "Korea", shortLabel: "한국어" },
  { code: "ar", countryCode: "SA", nativeName: "العربية", localName: "Arab", shortLabel: "العربية" },
  { code: "hi", countryCode: "IN", nativeName: "हिन्दी", localName: "Hindi", shortLabel: "हिन्दी" },
  { code: "ru", countryCode: "RU", nativeName: "Русский", localName: "Rusia", shortLabel: "Русский" },
  { code: "de", countryCode: "DE", nativeName: "Deutsch", localName: "Jerman", shortLabel: "Deutsch" },
  { code: "fr", countryCode: "FR", nativeName: "Français", localName: "Prancis", shortLabel: "Français" },
  { code: "es", countryCode: "ES", nativeName: "Español", localName: "Spanyol", shortLabel: "Español" },
  { code: "pt", countryCode: "BR", nativeName: "Português", localName: "Portugis", shortLabel: "Português" },
  { code: "it", countryCode: "IT", nativeName: "Italiano", localName: "Italia", shortLabel: "Italiano" },
  { code: "nl", countryCode: "NL", nativeName: "Nederlands", localName: "Belanda", shortLabel: "Nederlands" },
  { code: "tr", countryCode: "TR", nativeName: "Türkçe", localName: "Turki", shortLabel: "Türkçe" },
  { code: "pl", countryCode: "PL", nativeName: "Polski", localName: "Polandia", shortLabel: "Polski" },
  { code: "uk", countryCode: "UA", nativeName: "Українська", localName: "Ukraina", shortLabel: "Українська" },
  { code: "sv", countryCode: "SE", nativeName: "Svenska", localName: "Swedia", shortLabel: "Svenska" },
  { code: "el", countryCode: "GR", nativeName: "Ελληνικά", localName: "Yunani", shortLabel: "Ελληνικά" },
];

export const CURRENCIES: CurrencyOption[] = [
  { code: "IDR", countryCode: "ID", name: "Rupiah Indonesia", symbol: "Rp", fallbackRateFromIdr: 1, decimals: 0 },
  { code: "USD", countryCode: "US", name: "Dolar AS", symbol: "$", fallbackRateFromIdr: 0.000062, decimals: 2 },
  { code: "EUR", countryCode: "EU", name: "Euro", symbol: "€", fallbackRateFromIdr: 0.000057, decimals: 2 },
  { code: "SGD", countryCode: "SG", name: "Dolar Singapura", symbol: "S$", fallbackRateFromIdr: 0.000083, decimals: 2 },
  { code: "MYR", countryCode: "MY", name: "Ringgit Malaysia", symbol: "RM", fallbackRateFromIdr: 0.000275, decimals: 2 },
  { code: "CNY", countryCode: "CN", name: "Yuan Tiongkok", symbol: "¥", fallbackRateFromIdr: 0.00045, decimals: 2 },
  { code: "TWD", countryCode: "TW", name: "Dolar Taiwan", symbol: "NT$", fallbackRateFromIdr: 0.002, decimals: 0 },
  { code: "HKD", countryCode: "HK", name: "Dolar Hong Kong", symbol: "HK$", fallbackRateFromIdr: 0.00048, decimals: 2 },
  { code: "JPY", countryCode: "JP", name: "Yen Jepang", symbol: "¥", fallbackRateFromIdr: 0.0095, decimals: 0 },
  { code: "KRW", countryCode: "KR", name: "Won Korea", symbol: "₩", fallbackRateFromIdr: 0.088, decimals: 0 },
  { code: "THB", countryCode: "TH", name: "Baht Thailand", symbol: "฿", fallbackRateFromIdr: 0.0021, decimals: 2 },
  { code: "VND", countryCode: "VN", name: "Dong Vietnam", symbol: "₫", fallbackRateFromIdr: 1.57, decimals: 0 },
  { code: "PHP", countryCode: "PH", name: "Peso Filipina", symbol: "₱", fallbackRateFromIdr: 0.0036, decimals: 2 },
  { code: "GBP", countryCode: "GB", name: "Poundsterling", symbol: "£", fallbackRateFromIdr: 0.000049, decimals: 2 },
  { code: "AUD", countryCode: "AU", name: "Dolar Australia", symbol: "A$", fallbackRateFromIdr: 0.000096, decimals: 2 },
  { code: "SAR", countryCode: "SA", name: "Riyal Arab Saudi", symbol: "SAR", fallbackRateFromIdr: 0.00023, decimals: 2 },
  { code: "AED", countryCode: "AE", name: "Dirham UEA", symbol: "AED", fallbackRateFromIdr: 0.00023, decimals: 2 },
  { code: "INR", countryCode: "IN", name: "Rupee India", symbol: "₹", fallbackRateFromIdr: 0.0052, decimals: 2 },
  { code: "BRL", countryCode: "BR", name: "Real Brasil", symbol: "R$", fallbackRateFromIdr: 0.00036, decimals: 2 },
  { code: "TRY", countryCode: "TR", name: "Lira Turki", symbol: "₺", fallbackRateFromIdr: 0.0021, decimals: 2 },
  { code: "RUB", countryCode: "RU", name: "Rubel Rusia", symbol: "₽", fallbackRateFromIdr: 0.0059, decimals: 0 },
  { code: "PLN", countryCode: "PL", name: "Zloty Polandia", symbol: "zł", fallbackRateFromIdr: 0.00025, decimals: 2 },
];

export const LOCALE_STORAGE_KEY = "mp_locale";
export const CURRENCY_STORAGE_KEY = "mp_currency";
export const RATES_CACHE_KEY = "mp_exchange_rates_v2";
export const CURRENCY_EVENT_NAME = "mp-currency-change";
export const LOCALE_EVENT_NAME = "mp-locale-change";

export function getStoredLanguage(): string {
  if (typeof window === "undefined") return "id";
  const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
  if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
  return "id";
}

export function getStoredCurrency(): string {
  if (typeof window === "undefined") return "IDR";
  const saved = localStorage.getItem(CURRENCY_STORAGE_KEY);
  if (saved && CURRENCIES.some((c) => c.code === saved)) return saved;
  return "IDR";
}

function setGoogTransCookie(langCode: string) {
  if (typeof document === "undefined") return;
  const host = window.location.hostname;
  const domainParts = host.split(".");
  const rootDomain =
    domainParts.length >= 2 && !/^\d+\.\d+\.\d+\.\d+$/.test(host) && host !== "localhost"
      ? `.${domainParts.slice(-2).join(".")}`
      : "";

  if (langCode === "id") {
    // Clear translation cookie so native Indonesian loads cleanly
    document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    if (rootDomain) {
      document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${rootDomain};`;
    }
    return;
  }

  const val = `/id/${langCode}`;
  document.cookie = `googtrans=${val}; path=/; max-age=31536000; SameSite=Lax`;
  if (rootDomain) {
    document.cookie = `googtrans=${val}; path=/; domain=${rootDomain}; max-age=31536000; SameSite=Lax`;
  }
}

export function applyLanguage(langCode: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LOCALE_STORAGE_KEY, langCode);
  document.documentElement.lang = langCode === "id" ? "id-ID" : langCode;
  setGoogTransCookie(langCode);
  window.dispatchEvent(new CustomEvent(LOCALE_EVENT_NAME, { detail: langCode }));
}

export function applyCurrency(currencyCode: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CURRENCY_STORAGE_KEY, currencyCode);
  window.dispatchEvent(new CustomEvent(CURRENCY_EVENT_NAME, { detail: currencyCode }));
}

let inFlightRatesPromise: Promise<Record<string, number>> | null = null;

export async function getExchangeRatesFromIdr(): Promise<Record<string, number>> {
  const fallback: Record<string, number> = {};
  for (const c of CURRENCIES) {
    fallback[c.code] = c.fallbackRateFromIdr;
  }

  if (typeof window === "undefined") return fallback;

  try {
    const cachedRaw = sessionStorage.getItem(RATES_CACHE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (parsed?.rates && Date.now() - Number(parsed.ts || 0) < 6 * 60 * 60 * 1000) {
        return { ...fallback, ...parsed.rates };
      }
    }
  } catch {
    // ignore storage errors
  }

  if (!inFlightRatesPromise) {
    // Fetch base USD instead of base IDR because open.er-api.com rounds rates to 6 decimals.
    // Base IDR gives USD=0.000054 (only 2 significant digits), whereas base USD gives
    // IDR=18433.156969 (10 significant digits) so (rates[code] / rates.IDR) stays exact.
    inFlightRatesPromise = fetch("https://open.er-api.com/v6/latest/USD")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const usdRates = data?.rates;
        const idrPerUsd = Number(usdRates?.IDR);
        if (usdRates && typeof usdRates === "object" && idrPerUsd > 0) {
          const fromIdr: Record<string, number> = {};
          for (const [code, perUsd] of Object.entries(usdRates)) {
            const num = Number(perUsd);
            if (Number.isFinite(num) && num > 0) {
              fromIdr[code] = num / idrPerUsd;
            }
          }
          fromIdr.IDR = 1;
          const merged = { ...fallback, ...fromIdr };
          try {
            sessionStorage.setItem(RATES_CACHE_KEY, JSON.stringify({ ts: Date.now(), rates: fromIdr }));
          } catch {
            // ignore
          }
          return merged;
        }
        return fallback;
      })
      .catch(() => fallback)
      .finally(() => {
        inFlightRatesPromise = null;
      });
  }

  return inFlightRatesPromise;
}

export function formatCurrencyPrice(
  idrAmount: number,
  currencyCode: string = "IDR",
  rates?: Record<string, number>
): string {
  const safeAmount = Number(idrAmount || 0);
  const opt = CURRENCIES.find((c) => c.code === currencyCode) || CURRENCIES[0];

  if (opt.code === "IDR") {
    return `Rp${Math.round(safeAmount).toLocaleString("id-ID")}`;
  }

  const rate = rates?.[opt.code] || opt.fallbackRateFromIdr;
  const sign = safeAmount < 0 ? "-" : "";
  const absConverted = Math.abs(safeAmount) * rate;

  if (safeAmount === 0) {
    return `${opt.symbol}${(0).toLocaleString("en-US", {
      minimumFractionDigits: opt.decimals,
      maximumFractionDigits: opt.decimals,
    })}`;
  }

  if (opt.decimals === 0) {
    const ceiled = Math.max(1, Math.ceil(absConverted - 1e-9));
    return `${sign}${opt.symbol}${ceiled.toLocaleString("en-US")}`;
  }

  const factor = Math.pow(10, opt.decimals);
  const ceiled = Math.max(1 / factor, Math.ceil(absConverted * factor - 1e-9) / factor);
  return `${sign}${opt.symbol}${ceiled.toLocaleString("en-US", {
    minimumFractionDigits: opt.decimals,
    maximumFractionDigits: opt.decimals,
  })}`;
}

export function useCurrency() {
  const [currencyCode, setCurrencyCode] = useState<string>("IDR");
  const [rates, setRates] = useState<Record<string, number> | undefined>(undefined);

  useEffect(() => {
    const current = getStoredCurrency();
    setCurrencyCode(current);
    if (current !== "IDR") {
      getExchangeRatesFromIdr().then(setRates);
    }

    const onCurrencyChange = (e: Event) => {
      const next = (e as CustomEvent)?.detail || getStoredCurrency();
      setCurrencyCode(next);
      if (next !== "IDR") {
        getExchangeRatesFromIdr().then(setRates);
      }
    };

    window.addEventListener(CURRENCY_EVENT_NAME, onCurrencyChange);
    return () => window.removeEventListener(CURRENCY_EVENT_NAME, onCurrencyChange);
  }, []);

  const currency = CURRENCIES.find((c) => c.code === currencyCode) || CURRENCIES[0];

  const formatPrice = (idrAmount: number) => formatCurrencyPrice(idrAmount, currency.code, rates);

  return { currency, currencyCode: currency.code, rates, formatPrice };
}
