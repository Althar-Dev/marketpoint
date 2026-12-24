/**
 * Next.js Server Startup Instrumentation Hook
 * Automatically reconnects the WhatsApp Bot on server start / PM2 restart
 * whenever a saved session (creds.json) exists, without requiring a manual admin refresh.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  // Delay slightly so Next.js finishes binding the HTTP server first
  setTimeout(async () => {
    try {
      const { getBotStatus, initWASocket } = await import("@/wa-bot");
      const status = getBotStatus();
      if (status.hasSession && status.status === "DISCONNECTED") {
        console.log("[INSTRUMENTATION] Sesi WA Bot terdeteksi, menghubungkan ulang otomatis...");
        await initWASocket();
      }
    } catch (err) {
      console.error("[INSTRUMENTATION] Gagal auto-start WA Bot:", err);
    }
  }, 2000);
}
