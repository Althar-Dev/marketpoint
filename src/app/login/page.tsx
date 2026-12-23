"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signInWithEmailAndPassword, GoogleAuthProvider, FacebookAuthProvider, signInWithPopup, signInWithCredential, updateProfile } from "firebase/auth";
import { doc, setDoc, serverTimestamp, getDoc } from "firebase/firestore";
import { useAuth, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import Image from "next/image";
import Script from "next/script";
import { registerOrUpdateDevice } from "@/lib/device-service";

declare global {
  interface Window {
    google: any;
  }
}

function SignInContent() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  const auth = useAuth();
  const db = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams.get("redirect") || "/";
  const { toast } = useToast();

  const authMethodsRef = useMemoFirebase(() => doc(db, "settings", "auth_methods"), [db]);
  const { data: authMethodsData } = useDoc(authMethodsRef);

  const isGoogleLoginEnabled = authMethodsData ? (authMethodsData.googleLoginEnabled ?? true) : true;
  const isFacebookLoginEnabled = authMethodsData ? (authMethodsData.facebookLoginEnabled ?? true) : true;

  const handleGoogleResponse = async (response: any) => {
    if (!response || !response.credential) {
      console.error("GIS Credential missing");
      return;
    }
    try {
      setLoading(true);
      const credential = GoogleAuthProvider.credential(response.credential);
      const result = await signInWithCredential(auth, credential);
      const user = result.user;

      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);

      // Logika Avatar Acak jika belum ada
      const defaultAvatars = ["/assets/avatar/hawk.png", "/assets/avatar/duck.png"];
      const randomAvatar = defaultAvatars[Math.floor(Math.random() * defaultAvatars.length)];

      const existingData = userDoc.exists() ? userDoc.data() : null;
      let finalDisplayName = existingData?.displayName || user.displayName || "Pengguna";
      let finalPhotoURL = existingData?.photoURL || user.photoURL || randomAvatar;
      if (finalPhotoURL === "/assets/avatar/duck.png") finalPhotoURL = "/assets/avatar/duck.png";

      await setDoc(userDocRef, {
        uid: user.uid,
        email: user.email,
        displayName: finalDisplayName,
        photoURL: finalPhotoURL,
        lastLogin: serverTimestamp(),
      }, { merge: true });

      if (user.photoURL !== finalPhotoURL) {
        await updateProfile(user, { photoURL: finalPhotoURL });
      }

      if (!userDoc.exists()) {
        await setDoc(doc(db, "users", user.uid, "wallet", "info"), {
          balance: 0,
          currency: "IDR",
          userId: user.uid,
        }, { merge: true });
      }

      // Daftarkan sesi perangkat & kirim notifikasi jika perangkat baru
      await registerOrUpdateDevice(db, user);

      toast({
        title: "Berhasil Masuk",
        description: `Selamat datang kembali, ${finalDisplayName}!`,
      });

      router.push(redirectTarget);
    } catch (error: any) {
      console.error("Gagal login Google:", error);
      const errorMsg =
        error.code === "auth/account-exists-with-different-credential"
          ? "Email ini sudah terdaftar via Email & Password. Silakan masuk menggunakan Email & Password terlebih dahulu."
          : "Terjadi kesalahan saat masuk dengan Google. Silakan coba lagi.";
      toast({
        variant: "destructive",
        title: "Gagal Masuk",
        description: errorMsg,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFacebookSignIn = async () => {
    if (!isFacebookLoginEnabled) {
      toast({
        variant: "destructive",
        title: "Metode Dinonaktifkan",
        description: "Metode masuk dengan Facebook sedang dinonaktifkan sementara oleh administrator.",
      });
      return;
    }
    try {
      setLoading(true);
      const provider = new FacebookAuthProvider();
      provider.addScope("email");
      provider.addScope("public_profile");
      provider.setCustomParameters({
        display: "popup",
      });

      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);

      const defaultAvatars = ["/assets/avatar/hawk.png", "/assets/avatar/duck.png"];
      const randomAvatar = defaultAvatars[Math.floor(Math.random() * defaultAvatars.length)];

      const existingData = userDoc.exists() ? userDoc.data() : null;
      let finalDisplayName = existingData?.displayName || user.displayName || "Pengguna";
      let finalPhotoURL = existingData?.photoURL || user.photoURL || randomAvatar;
      if (finalPhotoURL === "/assets/avatar/duck.png") finalPhotoURL = "/assets/avatar/duck.png";

      // Ekstraksi email secara menyeluruh dari semua sumber provider Firebase Auth
      const providerEmail = user.providerData?.find((p) => p.email)?.email;
      const tokenEmail = (result as any)?._tokenResponse?.email;
      const finalEmail = user.email || providerEmail || tokenEmail || existingData?.email || null;
      const finalFacebookEmail = providerEmail || user.email || tokenEmail || existingData?.facebookEmail || null;

      await setDoc(userDocRef, {
        uid: user.uid,
        email: finalEmail,
        displayName: finalDisplayName,
        photoURL: finalPhotoURL,
        connectedAccounts: {
          facebook: true,
        },
        facebookName: user.displayName || null,
        facebookEmail: finalFacebookEmail,
        lastLogin: serverTimestamp(),
      }, { merge: true });

      if (user.photoURL !== finalPhotoURL) {
        await updateProfile(user, { photoURL: finalPhotoURL });
      }

      if (!userDoc.exists()) {
        await setDoc(doc(db, "users", user.uid, "wallet", "info"), {
          balance: 0,
          currency: "IDR",
          userId: user.uid,
        }, { merge: true });
      }

      // Daftarkan sesi perangkat & kirim notifikasi jika perangkat baru
      await registerOrUpdateDevice(db, user);

      toast({
        title: "Berhasil Masuk",
        description: `Selamat datang kembali, ${finalDisplayName}!`,
      });

      router.push(redirectTarget);
    } catch (error: any) {
      if (error.code === "auth/popup-closed-by-user") {
        return;
      }
      console.error("Gagal login Facebook:", error);
      let errorMsg = "Terjadi kesalahan saat masuk dengan Facebook. Silakan coba lagi.";
      if (error.code === "auth/account-exists-with-different-credential") {
        errorMsg = "Email dari akun Facebook ini sudah terdaftar via Google atau Email & Sandi. Silakan masuk menggunakan metode tersebut.";
      }
      toast({
        variant: "destructive",
        title: "Gagal Masuk",
        description: errorMsg,
      });
    } finally {
      setLoading(false);
    }
  };

  const initializeGoogleAuth = () => {
    if (typeof window !== "undefined" && window.google?.accounts?.id) {
      window.google.accounts.id.initialize({
        client_id: "620953736474-l19n5ca8ke0nlhfkojh13e1fi0ppqc8o.apps.googleusercontent.com",
        callback: handleGoogleResponse,
      });

      if (googleBtnRef.current) {
        googleBtnRef.current.innerHTML = "";
        const containerWidth = googleBtnRef.current.clientWidth || 360;
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          width: Math.min(Math.max(containerWidth, 240), 400).toString(),
          text: "signin_with",
          shape: "rectangular",
          logo_alignment: "left",
        });
      }
    }
  };

  const handleManualGoogleClick = () => {
    if (typeof window !== "undefined" && window.google?.accounts?.id) {
      const innerTarget =
        googleBtnRef.current?.querySelector<HTMLElement>("iframe") ||
        googleBtnRef.current?.querySelector<HTMLElement>("div[role='button']");
      if (innerTarget) {
        innerTarget.click();
      } else {
        window.google.accounts.id.prompt();
      }
    }
  };

  useEffect(() => {
    let intervalId: any;
    let attempts = 0;
    const maxAttempts = 30; // 3 detik polling

    const checkAndInit = () => {
      attempts++;
      if (typeof window !== "undefined" && window.google?.accounts?.id) {
        initializeGoogleAuth();
        if (intervalId) clearInterval(intervalId);
        return true;
      }
      if (attempts >= maxAttempts && intervalId) {
        clearInterval(intervalId);
      }
      return false;
    };

    if (!checkAndInit()) {
      intervalId = setInterval(checkAndInit, 100);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, []);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      const user = result.user;

      const userDocRef = doc(db, "users", user.uid);
      const userDocSnap = await getDoc(userDocRef);
      const defaultAvatars = ["/assets/avatar/hawk.png", "/assets/avatar/duck.png"];

      let currentPhoto = user.photoURL;
      if (userDocSnap.exists()) {
        const data = userDocSnap.data();
        if (data.photoURL) currentPhoto = data.photoURL;
      }

      if (!currentPhoto || currentPhoto === "/assets/avatar/duck.png") {
        currentPhoto = defaultAvatars[Math.floor(Math.random() * defaultAvatars.length)];
      } else if (currentPhoto === "/assets/avatar/duck.png") {
        currentPhoto = "/assets/avatar/duck.png";
      }

      await setDoc(userDocRef, {
        photoURL: currentPhoto,
        lastLogin: serverTimestamp(),
      }, { merge: true });

      if (user.photoURL !== currentPhoto) {
        await updateProfile(user, { photoURL: currentPhoto });
      }

      // Daftarkan sesi perangkat & kirim notifikasi jika perangkat baru
      await registerOrUpdateDevice(db, user);

      toast({
        title: "Berhasil Masuk",
        description: "Anda telah masuk ke dashboard MarketPointID.",
      });

      router.push(redirectTarget);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Masuk",
        description: "Email atau kata sandi yang Anda masukkan salah.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen max-h-screen overflow-hidden flex bg-white font-body relative">
      {/* Brand Header di Pojok Kiri Atas */}
      <Link
        href="/"
        className="absolute top-4 left-4 sm:top-6 sm:left-6 md:top-7 md:left-8 z-30 flex items-center gap-2 hover:opacity-90 transition-opacity"
      >
        <img src="/assets/img/logo.png" alt="MarketPointID Logo" className="h-7 w-auto object-contain drop-shadow-xs" />
        <div className="h-4 w-px bg-border lg:bg-white/30 mx-0.5" />
        <span className="text-[11px] font-bold tracking-widest text-muted-foreground lg:text-white/90 uppercase">MASUK</span>
      </Link>

      <Script
        src="https://accounts.google.com/gsi/client"
        onLoad={initializeGoogleAuth}
        strategy="afterInteractive"
      />
      <div className="hidden lg:flex lg:w-1/2 h-full relative bg-gradient-to-br from-[#00AA5B] via-[#009951] to-[#047857] text-white flex-col justify-between p-10 xl:p-12 overflow-hidden">
        {/* Subtle dot pattern + soft ambient light */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage: "radial-gradient(rgba(255,255,255,0.5) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        />
        <div aria-hidden="true" className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-white/15 blur-3xl pointer-events-none" />
        <div aria-hidden="true" className="absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-emerald-300/20 blur-3xl pointer-events-none" />

        <div className="h-8 shrink-0" />

        {/* Center Illustration */}
        <div className="relative z-10 flex-1 flex items-center justify-center my-4">
          <div className="relative w-full h-full max-h-[360px] max-w-[400px] transition-transform hover:scale-105 duration-700 drop-shadow-[0_20px_35px_rgba(0,0,0,0.22)]">
            <Image
              src="/assets/img/auth.png"
              alt="MarketPointID Auth Illustration"
              fill
              className="object-contain"
              priority
              data-ai-hint="auth illustration"
            />
          </div>
        </div>

        {/* Bottom Brand Copy & Trust Pills */}
        <div className="relative z-10 space-y-3">
          <div className="space-y-1.5">
            <h2 className="text-2xl xl:text-3xl font-black font-headline tracking-tight text-white">
              MarketPointID
            </h2>
            <p className="text-xs xl:text-sm font-medium text-emerald-50/90 max-w-md leading-relaxed">
              Marketplace produk digital, lisensi original, dan top up instan terpercaya di Indonesia.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs border border-white/20 text-[11px] font-semibold text-white">
              Pengiriman Instan
            </span>
            <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs border border-white/20 text-[11px] font-semibold text-white">
              Proteksi Escrow
            </span>
            <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs border border-white/20 text-[11px] font-semibold text-white">
              Produk Original
            </span>
          </div>
        </div>
      </div>

      <div className="w-full lg:w-1/2 h-full flex items-center justify-center p-4 md:p-6 lg:p-8 bg-white overflow-y-auto">
        <div className="w-full max-w-[380px] my-auto space-y-4 py-3">
          <div className="space-y-1.5 pt-4 sm:pt-0">
            <h1 className="text-2xl font-bold font-headline tracking-tight text-foreground">Login</h1>
            <p className="text-muted-foreground text-xs font-medium">Masuk ke dashboard MarketPointID Anda sekarang.</p>
          </div>

          <div className="space-y-3.5">
            <form onSubmit={handleEmailSignIn} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="email" className="text-[10px] font-bold tracking-wider text-muted-foreground/70">ALAMAT EMAIL</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="nama@perusahaan.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-xl h-9.5 bg-muted/30 border-transparent focus:border-[#00AA5B] focus:ring-4 focus:ring-[#00AA5B]/5 transition-all text-sm"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-[10px] font-bold tracking-wider text-muted-foreground/70">KATA SANDI</Label>
                  <Link href="/settings/security/change-password" className="text-[10px] text-[#00AA5B] font-bold hover:underline">Lupa Sandi?</Link>
                </div>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-xl h-9.5 bg-muted/30 border-transparent focus:border-[#00AA5B] focus:ring-4 focus:ring-[#00AA5B]/5 transition-all text-sm"
                />
              </div>
              <Button
                type="submit"
                className="w-full h-9.5 rounded-xl bg-[#00AA5B] hover:bg-[#00AA5B]/90 font-bold text-sm transition-all active:scale-95 shadow-lg shadow-[#00AA5B]/10 mt-1"
                disabled={loading}
              >
                {loading ? "Memproses..." : "Masuk Sekarang"}
              </Button>
            </form>

            {(isGoogleLoginEnabled || isFacebookLoginEnabled) && (
              <>
                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-[9px] font-bold tracking-widest">
                    <span className="bg-white px-3 text-muted-foreground">ATAU</span>
                  </div>
                </div>

                <div className="space-y-2">
                  {isGoogleLoginEnabled && (
                    <div className="relative w-full h-9.5">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={loading}
                        onClick={handleManualGoogleClick}
                        className="w-full h-9.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 border-border hover:bg-muted/50 transition-all active:scale-95 cursor-pointer"
                      >
                        <svg className="h-4 w-4" viewBox="0 0 24 24">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05" />
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.47 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335" />
                        </svg>
                        Masuk dengan Google
                      </Button>
                      <div
                        ref={googleBtnRef}
                        className="absolute inset-0 opacity-0 overflow-hidden cursor-pointer flex items-center justify-center pointer-events-auto [&>div]:!w-full [&>div]:!h-full [&_iframe]:!w-full [&_iframe]:!h-full [&_iframe]:!min-w-full [&_iframe]:!scale-105"
                      />
                    </div>
                  )}

                  {isFacebookLoginEnabled && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={loading}
                      onClick={handleFacebookSignIn}
                      className="w-full h-9.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 border-border hover:bg-muted/50 transition-all active:scale-95 cursor-pointer"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24">
                        <path
                          fill="#1877F2"
                          d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
                        />
                      </svg>
                      Masuk dengan Facebook
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="pt-2 flex justify-center">
            <p className="text-xs text-muted-foreground font-medium">
              Baru di MarketPointID?{" "}
              <Link
                href={redirectTarget !== "/" ? `/register?redirect=${encodeURIComponent(redirectTarget)}` : "/register"}
                className="font-bold text-[#00AA5B] hover:underline"
              >
                Daftar Akun
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white">
          <div className="h-8 w-8 rounded-full border-2 border-[#00AA5B] border-t-transparent animate-spin" />
        </div>
      }
    >
      <SignInContent />
    </Suspense>
  );
}
