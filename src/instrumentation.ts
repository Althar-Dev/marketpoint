/**
 * Next.js Server Startup Instrumentation Hook
 * Automatically reconnects the WhatsApp Bot on server start / PM2 restart
 * whenever a saved session (creds.json) exists, without requiring a manual admin refresh.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_PHASE === "phase-production-build") return;

    const { getBotStatus, initWASocket } = await import("@/wa-bot/client");

    // Delay slightly so Next.js finishes binding the HTTP server first
    setTimeout(() => {
      try {
        const status = getBotStatus();
        if (status.hasSession && status.status === "DISCONNECTED") {
          console.log("[INSTRUMENTATION] Sesi WA Bot terdeteksi, menghubungkan ulang otomatis...");
          initWASocket().catch((err) => {
            console.error("[INSTRUMENTATION] Gagal auto-start WA Bot:", err);
          });
        }
      } catch (err) {
        console.error("[INSTRUMENTATION] Gagal cek status WA Bot:", err);
      }
    }, 2000);

    // Periodic H-1 WhatsApp expiry reminder job (Sponsored Ads & Shop Subscriptions)
    const g = globalThis as any;
    if (!g.__mpExpiryReminderScheduled) {
      g.__mpExpiryReminderScheduled = true;
      const runSafe = async () => {
        try {
          const { runExpiryRemindersJob } = await import("@/lib/expiry-reminders");
          const result = await runExpiryRemindersJob();
          if (result.adsReminded > 0 || result.subsReminded > 0) {
            console.log(
              `[EXPIRY REMINDER] Terkirim ${result.adsReminded} pengingat iklan & ${result.subsReminded} pengingat langganan.`
            );
          }
        } catch (err) {
          console.warn("[EXPIRY REMINDER JOB WARN]", err);
        }
      };
      // First check 2 minutes after boot, then every 30 minutes
      setTimeout(() => {
        runSafe();
        setInterval(runSafe, 30 * 60 * 1000);
      }, 2 * 60 * 1000);

      // Expire overdue PENDING transactions (> 15 min) & notify buyers every 2 minutes
      const runExpireTx = async () => {
        try {
          const { expireOverduePendingTransactions } = await import("@/lib/database/transaction-db");
          await expireOverduePendingTransactions();
        } catch (err) {
          console.warn("[EXPIRE TX JOB WARN]", err);
        }
      };
      setTimeout(() => {
        runExpireTx();
        setInterval(runExpireTx, 2 * 60 * 1000);
      }, 30 * 1000);
    }
  }
}
