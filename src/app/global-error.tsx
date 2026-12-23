"use client";

import React, { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[GLOBAL_ERROR_BOUNDARY]", error);
  }, [error]);

  return (
    <html lang="id" className="dark">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          backgroundColor: "#0A0A0A",
          color: "#F5F5F5",
          fontFamily:
            "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        {/* Top Bar */}
        <header
          style={{
            borderBottom: "1px solid rgba(255,255,255,0.08)",
            padding: "0 20px",
            height: 60,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            maxWidth: 1024,
            width: "100%",
            margin: "0 auto",
            boxSizing: "border-box",
          }}
        >
          <a
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              textDecoration: "none",
              color: "#FFFFFF",
              fontWeight: 800,
              fontSize: 16,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/img/logo.png"
              alt="MarketPointID"
              style={{ height: 30, width: "auto", objectFit: "contain" }}
            />
            <span>
              MarketPoint<span style={{ color: "#00AA5B" }}>ID</span>
            </span>
          </a>

          <a
            href="/support"
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "#A3A3A3",
              textDecoration: "none",
            }}
          >
            Pusat Bantuan
          </a>
        </header>

        {/* Main Centered Content */}
        <main
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "32px 16px",
          }}
        >
          <div style={{ maxWidth: 460, width: "100%", textAlign: "center" }}>
            <div
              style={{
                width: 80,
                height: 80,
                margin: "0 auto 14px",
                borderRadius: 24,
                backgroundColor: "rgba(244, 63, 94, 0.12)",
                border: "1px solid rgba(244, 63, 94, 0.28)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 32,
                fontWeight: 900,
                color: "#FB7185",
              }}
            >
              !
            </div>

            <div
              style={{
                fontSize: 54,
                fontWeight: 900,
                letterSpacing: "-0.04em",
                lineHeight: 1,
                marginBottom: 12,
              }}
            >
              505
            </div>

            <div
              style={{
                display: "inline-block",
                padding: "4px 12px",
                borderRadius: 999,
                backgroundColor: "rgba(244, 63, 94, 0.12)",
                border: "1px solid rgba(244, 63, 94, 0.25)",
                color: "#FB7185",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                marginBottom: 14,
              }}
            >
              Error 505 · Kesalahan Aplikasi
            </div>

            <h1
              style={{
                margin: "0 0 10px",
                fontSize: 24,
                fontWeight: 800,
                letterSpacing: "-0.02em",
                color: "#FFFFFF",
              }}
            >
              Ups, Terjadi Kesalahan Sistem
            </h1>

            <p
              style={{
                margin: "0 0 24px",
                fontSize: 13.5,
                color: "#A3A3A3",
                lineHeight: 1.65,
              }}
            >
              Aplikasi mengalami gangguan tak terduga saat memuat halaman ini. Silakan coba muat ulang atau kembali ke beranda.
            </p>

            {error?.digest && (
              <div
                style={{
                  display: "inline-block",
                  padding: "6px 12px",
                  borderRadius: 10,
                  backgroundColor: "#141414",
                  border: "1px solid rgba(255,255,255,0.08)",
                  fontSize: 11,
                  fontFamily: "monospace",
                  color: "#A3A3A3",
                  marginBottom: 22,
                }}
              >
                Ref: {error.digest}
              </div>
            )}

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 10,
              }}
            >
              <button
                type="button"
                onClick={() => reset()}
                style={{
                  height: 40,
                  padding: "0 22px",
                  borderRadius: 12,
                  border: "none",
                  backgroundColor: "#00AA5B",
                  color: "#FFFFFF",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Coba Lagi
              </button>

              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  height: 40,
                  padding: "0 20px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.12)",
                  backgroundColor: "#141414",
                  color: "#F5F5F5",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Muat Ulang
              </button>

              <a
                href="/"
                style={{
                  height: 40,
                  padding: "0 20px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.12)",
                  backgroundColor: "#141414",
                  color: "#F5F5F5",
                  fontSize: 12,
                  fontWeight: 700,
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                Ke Beranda
              </a>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer
          style={{
            padding: "16px",
            textAlign: "center",
            fontSize: 11,
            color: "#737373",
          }}
        >
          © {new Date().getFullYear()} MarketPointID · StarVale Technology Solution
        </footer>
      </body>
    </html>
  );
}
