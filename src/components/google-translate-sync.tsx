"use client";

import { useEffect } from "react";
import { getStoredLanguage, LANGUAGES, LOCALE_EVENT_NAME } from "@/lib/locale-currency";

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: any;
  }
}

function clearGoogTransCookies() {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const host = window.location.hostname;
  const domainParts = host.split(".");
  const rootDomain =
    domainParts.length >= 2 && !/^\d+\.\d+\.\d+\.\d+$/.test(host) && host !== "localhost"
      ? `.${domainParts.slice(-2).join(".")}`
      : "";

  document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
  document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${host};`;
  if (rootDomain) {
    document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${rootDomain};`;
  }
}

function ensureGoogleTranslateLoaded() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  // Exclude 'id' so Google Translate never re-translates original Indonesian text
  const included = LANGUAGES.filter((l) => l.code !== "id")
    .map((l) => l.code)
    .join(",");

  window.googleTranslateElementInit = () => {
    try {
      const container = document.getElementById("mp_google_translate_element");
      if (container && container.childElementCount === 0 && window.google?.translate?.TranslateElement) {
        new window.google.translate.TranslateElement(
          {
            pageLanguage: "id",
            includedLanguages: included,
            autoDisplay: false,
          },
          "mp_google_translate_element"
        );
      }
    } catch {
      // ignore init error
    }
  };

  if (window.google?.translate?.TranslateElement) {
    window.googleTranslateElementInit();
    return;
  }

  if (!document.getElementById("mp-google-translate-script")) {
    const script = document.createElement("script");
    script.id = "mp-google-translate-script";
    script.src =
      "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    script.async = true;
    document.body.appendChild(script);
  }
}

function restoreOriginalIndonesian() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  clearGoogTransCookies();

  const htmlEl = document.documentElement;
  const isCurrentlyTranslated =
    htmlEl.classList.contains("translated-ltr") ||
    htmlEl.classList.contains("translated-rtl") ||
    Boolean(document.querySelector(".goog-te-combo"));

  if (!isCurrentlyTranslated) return;

  // Try clicking Google Translate's built-in "Show original" button inside its hidden iframe (zero reload)
  try {
    const iframes = document.querySelectorAll<HTMLIFrameElement>(
      "iframe.goog-te-banner-frame, iframe.VIpgJd-ZVi9od-ORHb-OEVmcd"
    );
    for (const iframe of Array.from(iframes)) {
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) continue;
      const restoreBtn = iframeDoc.querySelector<HTMLElement>(
        'button[id$=".restore"], a[id$=".restore"], [id=":1.restore"]'
      );
      if (restoreBtn) {
        restoreBtn.click();
        return;
      }
    }
  } catch {
    // Fallback below if iframe is inaccessible
  }

  // Clean fallback: reload once with cleared cookies so 100% original Indonesian DOM is restored without translation
  window.location.reload();
}

function triggerComboLanguage(langCode: string) {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  if (langCode === "id") {
    restoreOriginalIndonesian();
    return;
  }

  let attempts = 0;
  const maxAttempts = 40; // up to 4 seconds while script initializes

  const trySelect = () => {
    const combo = document.querySelector<HTMLSelectElement>(".goog-te-combo");
    if (combo) {
      if (combo.value !== langCode) {
        combo.value = langCode;
      }
      combo.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }

    attempts += 1;
    if (attempts < maxAttempts) {
      window.setTimeout(trySelect, 100);
    }
  };

  trySelect();
}

export function GoogleTranslateSync() {
  useEffect(() => {
    // Guard against React NotFoundError caused by Google Translate / browser translation
    // wrapping React-managed text nodes inside <font> tags (facebook/react#11538)
    if (typeof Node === "function" && Node.prototype) {
      const w = window as any;
      if (!w.__mpDomPatchApplied) {
        w.__mpDomPatchApplied = true;
        const originalRemoveChild = Node.prototype.removeChild;
        Node.prototype.removeChild = function <T extends Node>(child: T): T {
          if (child.parentNode !== this) {
            return child;
          }
          return originalRemoveChild.call(this, child) as T;
        };

        const originalInsertBefore = Node.prototype.insertBefore;
        Node.prototype.insertBefore = function <T extends Node>(
          newNode: T,
          referenceNode: Node | null
        ): T {
          if (referenceNode && referenceNode.parentNode !== this) {
            return newNode;
          }
          return originalInsertBefore.call(this, newNode, referenceNode) as T;
        };
      }
    }

    const initialLang = getStoredLanguage();
    document.documentElement.lang = initialLang === "id" ? "id-ID" : initialLang;

    if (initialLang === "id") {
      clearGoogTransCookies();
    } else {
      ensureGoogleTranslateLoaded();
      triggerComboLanguage(initialLang);
    }

    const onLocaleChange = (e: Event) => {
      const nextLang = (e as CustomEvent)?.detail || getStoredLanguage();
      if (nextLang === "id") {
        restoreOriginalIndonesian();
        return;
      }
      ensureGoogleTranslateLoaded();
      triggerComboLanguage(nextLang);
    };

    window.addEventListener(LOCALE_EVENT_NAME, onLocaleChange);
    return () => window.removeEventListener(LOCALE_EVENT_NAME, onLocaleChange);
  }, []);

  return <div id="mp_google_translate_element" className="hidden" aria-hidden="true" />;
}
