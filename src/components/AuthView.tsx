import React, { useId, useState, useEffect } from "react";
import { motion } from "motion/react";
import {
  createUserWithEmailAndPassword,
  getMultiFactorResolver,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  TotpMultiFactorGenerator,
  type MultiFactorResolver,
} from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import {
  Loader2,
  Users,
  Stethoscope,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  ShieldCheck,
  Zap,
  CheckCircle2,
  Languages,
  Eye,
  EyeOff,
  ChevronDown,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../lib/utils";
import { UserRole } from "../types";
import { applySEO, PAGE_SEO } from "../lib/seo";
import {
  resolveQuickLoginAccounts,
  type QuickLoginAccount,
} from "../lib/quickLogin";
import { auth, db } from "../lib/firebase";
import { getGoogleAuthErrorMessage, signInWithGoogle } from "../lib/googleAuth";
import { useLanguage } from "../contexts/LanguageContext";
import { KINDO_LOGO_URL } from "./PageTransition";

const AUTH_INPUT_CLASS =
  "w-full px-4 py-3 rounded-full bg-[#0E1612] border border-[#223029] text-[#E8EEEA] placeholder:text-[#9BA8A1] text-base md:text-[14px] md:leading-[22px] focus:border-[#C3F266] focus:ring-1 focus:ring-[#C3F266] outline-none transition-colors duration-150 ease-out disabled:opacity-55 disabled:cursor-not-allowed";

const AUTH_SELECT_CLASS =
  "w-full appearance-none pl-4 pr-10 py-3 rounded-full bg-[#0E1612] border border-[#223029] text-[#E8EEEA] text-base md:text-[14px] md:leading-[22px] focus:border-[#C3F266] focus:ring-1 focus:ring-[#C3F266] outline-none transition-colors duration-150 ease-out disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer";

function AuthSelectField({
  children,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select {...rest} className={AUTH_SELECT_CLASS}>
        {children}
      </select>
      <ChevronDown
        className="w-4 h-4 text-[#9BA8A1] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
        aria-hidden="true"
      />
    </div>
  );
}

function AuthField({
  label,
  required,
  error,
  children,
}: {
  label: React.ReactNode;
  required?: boolean;
  error?: string;
  children: (fieldProps: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
  }) => React.ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        className="text-[14px] leading-[20px] font-semibold text-[#E8EEEA]"
      >
        {label}
        {required && (
          <span className="text-[#C3F266] ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {children({
        id,
        "aria-describedby": error ? errorId : undefined,
        "aria-invalid": error ? true : undefined,
      })}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-rose-300 flex items-start gap-1.5 leading-snug pt-0.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

function AuthPasswordInput({
  id,
  className,
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { id: string }) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        {...rest}
        id={id}
        type={visible ? "text" : "password"}
        className={cn(AUTH_INPUT_CLASS, "pl-4 pr-12", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-pressed={visible}
        aria-label={
          visible
            ? isEn
              ? "Hide password"
              : "Sembunyikan kata sandi"
            : isEn
              ? "Show password"
              : "Tampilkan kata sandi"
        }
        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[#9BA8A1] hover:text-[#E8EEEA] transition-colors duration-150 ease-out cursor-pointer"
      >
        {visible ? (
          <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
        ) : (
          <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

function GoogleMark({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
      />
    </svg>
  );
}

const QUICK_LOGIN_ACCOUNTS: QuickLoginAccount[] = import.meta.env.DEV
  ? resolveQuickLoginAccounts(true, {
      pasienEmail: import.meta.env.VITE_QUICK_LOGIN_PASIEN_EMAIL,
      pasienPassword: import.meta.env.VITE_QUICK_LOGIN_PASIEN_PASSWORD,
      nakesEmail: import.meta.env.VITE_QUICK_LOGIN_NAKES_EMAIL,
      nakesPassword: import.meta.env.VITE_QUICK_LOGIN_NAKES_PASSWORD,
      adminEmail: import.meta.env.VITE_QUICK_LOGIN_ADMIN_EMAIL,
      adminPassword: import.meta.env.VITE_QUICK_LOGIN_ADMIN_PASSWORD,
    })
  : [];

const QUICK_LOGIN_ICONS: Record<
  UserRole,
  React.ComponentType<{ className?: string }>
> = {
  orang_tua: Users,
  nakes: Stethoscope,
  admin: ShieldCheck,
};

function getAuthErrorMessage(err: any, lang: "id" | "en"): string {
  const isEn = lang === "en";
  const code = err?.code;
  if (code === "auth/email-already-in-use") {
    return isEn
      ? "This email is already registered. Please sign in or use another email."
      : "Email ini sudah terdaftar. Silakan login atau gunakan email lain.";
  }
  if (
    code === "auth/invalid-credential" ||
    code === "auth/invalid-login-credentials" ||
    code === "auth/wrong-password" ||
    code === "auth/user-not-found"
  ) {
    return isEn
      ? "Email or password is incorrect. Please check and try again."
      : "Email atau kata sandi tidak sesuai. Silakan periksa kembali.";
  }
  if (code === "auth/weak-password") {
    return isEn
      ? "Password is too short. Use at least 6 characters."
      : "Kata sandi terlalu pendek. Gunakan minimal 6 karakter.";
  }
  if (code === "auth/invalid-email") {
    return isEn
      ? "Invalid email format. Please check and try again."
      : "Format alamat email tidak valid. Silakan periksa kembali.";
  }
  if (code === "auth/user-disabled") {
    return isEn
      ? "Your account has been suspended by an administrator."
      : "Akun Anda sedang dinonaktifkan oleh Administrator. Hubungi pengelola untuk informasi lebih lanjut.";
  }
  if (code === "auth/too-many-requests") {
    return isEn
      ? "Too many failed attempts. Please wait a moment and try again."
      : "Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat sebelum mencoba kembali.";
  }
  if (code === "auth/network-request-failed") {
    return isEn
      ? "Network issue detected. Check your internet connection and try again."
      : "Koneksi jaringan bermasalah. Periksa koneksi internet Anda lalu coba lagi.";
  }
  if (
    code === "auth/account-exists-with-different-credential" ||
    code === "auth/popup-blocked" ||
    code === "auth/operation-not-allowed" ||
    code === "auth/unauthorized-domain"
  ) {
    return getGoogleAuthErrorMessage(err, "signin", lang);
  }
  return isEn
    ? "Something went wrong. Please try again."
    : "Terjadi kendala. Silakan coba lagi.";
}

export default function AuthView({
  onBack,
  initialMode = "login",
  initialError = "",
  onClearInitialError,
}: {
  onBack?: () => void;
  initialMode?: "login" | "register";
  initialError?: string;
  onClearInitialError?: () => void;
}) {
  const { language, setLanguage, t } = useLanguage();
  const lang: "id" | "en" = language === "en" ? "en" : "id";
  const isEn = lang === "en";
  const [isLogin, setIsLogin] = useState(initialMode === "login");

  useEffect(() => {
    setIsLogin(initialMode === "login");
  }, [initialMode]);

  useEffect(() => {
    if (initialMode === "login") {
      applySEO(PAGE_SEO.login());
    } else {
      applySEO(PAGE_SEO.register());
    }
  }, [initialMode]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [sip, setSip] = useState("");
  const [role, setRole] = useState<UserRole>("orang_tua");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [quickLoginRole, setQuickLoginRole] = useState<UserRole | null>(null);
  const [error, setError] = useState(initialError);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [mfaResolver, setMfaResolver] = useState<MultiFactorResolver | null>(
    null,
  );
  const [mfaCode, setMfaCode] = useState("");
  const [verifyingMfa, setVerifyingMfa] = useState(false);
  const isBusy = loading || googleLoading || verifyingMfa;

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  const [provinces, setProvinces] = useState<any[]>([]);
  const [regencies, setRegencies] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [villages, setVillages] = useState<any[]>([]);
  const [loadingRegion, setLoadingRegion] = useState<string | null>(null);

  const [selectedProvince, setSelectedProvince] = useState("");
  const [selectedRegency, setSelectedRegency] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [selectedVillage, setSelectedVillage] = useState("");

  useEffect(() => {
    if (!isLogin) {
      setLoadingRegion("province");
      fetch("/api/wilayah/provinces")
        .then((res) => res.json())
        .then((data) => setProvinces(data.data || []))
        .catch(console.error)
        .finally(() => setLoadingRegion(null));
    }
  }, [isLogin]);

  useEffect(() => {
    if (selectedProvince) {
      setLoadingRegion("regency");
      fetch(`/api/wilayah/regencies/${selectedProvince}`)
        .then((res) => res.json())
        .then((data) => setRegencies(data.data || []))
        .catch(console.error)
        .finally(() => setLoadingRegion(null));
      setSelectedRegency("");
      setDistricts([]);
      setSelectedDistrict("");
      setVillages([]);
      setSelectedVillage("");
    } else {
      setRegencies([]);
    }
  }, [selectedProvince]);

  useEffect(() => {
    if (selectedRegency) {
      setLoadingRegion("district");
      fetch(`/api/wilayah/districts/${selectedRegency}`)
        .then((res) => res.json())
        .then((data) => setDistricts(data.data || []))
        .catch(console.error)
        .finally(() => setLoadingRegion(null));
      setSelectedDistrict("");
      setVillages([]);
      setSelectedVillage("");
    } else {
      setDistricts([]);
    }
  }, [selectedRegency]);

  useEffect(() => {
    if (selectedDistrict) {
      setLoadingRegion("village");
      fetch(`/api/wilayah/villages/${selectedDistrict}`)
        .then((res) => res.json())
        .then((data) => setVillages(data.data || []))
        .catch(console.error)
        .finally(() => setLoadingRegion(null));
      setSelectedVillage("");
    } else {
      setVillages([]);
    }
  }, [selectedDistrict]);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setError("");
    setFieldErrors({});
    setNotice("");
    onClearInitialError?.();

    const nextFieldErrors: Record<string, string> = {};

    if (!email.trim()) {
      nextFieldErrors.email = isEn
        ? "Email address is required."
        : "Alamat email harus diisi.";
    }
    if (!password) {
      nextFieldErrors.password = isEn
        ? "Password is required."
        : "Kata sandi harus diisi.";
    } else if (password.length < 6) {
      nextFieldErrors.password = isEn
        ? "Password must be at least 6 characters."
        : "Kata sandi minimal 6 karakter.";
    }

    if (!isLogin) {
      if (!fullName.trim()) {
        nextFieldErrors.fullName =
          role === "orang_tua"
            ? isEn
              ? "Parent full name is required."
              : "Nama Orang Tua harus diisi."
            : isEn
              ? "Health worker full name is required."
              : "Nama Lengkap Tenaga Kesehatan harus diisi.";
      }
      if (role === "nakes" && !sip.trim()) {
        nextFieldErrors.sip = isEn
          ? "Practice license number (SIP) is required."
          : "Nomor SIP (Surat Izin Praktik) harus diisi.";
      }
      if (password !== confirmPassword) {
        nextFieldErrors.confirmPassword = isEn
          ? "Passwords do not match."
          : "Konfirmasi kata sandi tidak cocok.";
      }
      if (
        !selectedProvince ||
        !selectedRegency ||
        !selectedDistrict ||
        !selectedVillage
      ) {
        nextFieldErrors.region = isEn
          ? "Please complete your province, regency, district, and village."
          : "Mohon lengkapi data wilayah tempat tinggal / faskes.";
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError(Object.values(nextFieldErrors)[0]);
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        const selectedProvName =
          provinces.find((p) => p.code === selectedProvince)?.name || "";
        const selectedRegName =
          regencies.find((r) => r.code === selectedRegency)?.name || "";
        const selectedDistName =
          districts.find((d) => d.code === selectedDistrict)?.name || "";
        const selectedVillName =
          villages.find((v) => v.code === selectedVillage)?.name || "";

        const { user } = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password,
        );
        const isNakes = role === "nakes";
        try {
          await setDoc(doc(db, "users", user.uid), {
            uid: user.uid,
            email: user.email,
            name: fullName.trim(),
            role: isNakes ? "nakes" : "orang_tua",
            ...(isNakes
              ? {
                  sip: sip.trim(),
                  isVerified: false,
                  verificationStatus: "pending",
                }
              : {}),
            province: selectedProvName,
            regency: selectedRegName,
            district: selectedDistName,
            village: selectedVillName,
            provinceCode: selectedProvince,
            regencyCode: selectedRegency,
            districtCode: selectedDistrict,
            villageCode: selectedVillage,
            createdAt: new Date().toISOString(),
          });
        } catch (error) {
          await signOut(auth);
          throw error;
        }
        // Phase 4 (#24): Send email verification automatically upon Email/Password signup
        void sendEmailVerification(user).catch(() => {});
      }
    } catch (err: any) {
      if (err?.code === "auth/multi-factor-auth-required") {
        try {
          const resolver = getMultiFactorResolver(auth, err);
          setMfaResolver(resolver);
          setMfaCode("");
          setNotice(
            isEn
              ? "Two-factor authentication (TOTP) is enabled on this account. Enter the 6-digit code from your authenticator app."
              : "Autentikasi dua faktor (TOTP) aktif pada akun ini. Masukkan kode 6 digit dari aplikasi Authenticator Anda.",
          );
          return;
        } catch {
          // fall through to generic message
        }
      }
      setError(getAuthErrorMessage(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaResolver) return;
    const cleaned = mfaCode.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
      setError(
        isEn
          ? "Enter a valid 6-digit TOTP code."
          : "Masukkan 6 digit kode TOTP yang valid.",
      );
      return;
    }
    setError("");
    setVerifyingMfa(true);
    try {
      const totpHint =
        mfaResolver.hints.find(
          (h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID,
        ) || mfaResolver.hints[0];
      if (!totpHint) {
        throw new Error("No TOTP hint found");
      }
      const assertion = TotpMultiFactorGenerator.assertionForSignIn(
        totpHint.uid,
        cleaned,
      );
      await mfaResolver.resolveSignIn(assertion);
      setMfaResolver(null);
      setMfaCode("");
    } catch (err: any) {
      setError(
        err?.code === "auth/invalid-verification-code"
          ? isEn
            ? "Invalid or expired TOTP code. Check your authenticator app and try again."
            : "Kode TOTP tidak cocok atau kedaluwarsa. Periksa aplikasi Authenticator lalu coba lagi."
          : getAuthErrorMessage(err, lang),
      );
    } finally {
      setVerifyingMfa(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (isBusy) return;
    setError("");
    setNotice("");
    onClearInitialError?.();
    setGoogleLoading(true);
    try {
      const outcome = await signInWithGoogle(auth);
      if (outcome.status === "redirected") {
        return;
      }
    } catch (err: any) {
      setError(getGoogleAuthErrorMessage(err, "signin", lang));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (isBusy) return;
    setError("");
    setNotice("");
    onClearInitialError?.();
    if (!email.trim()) {
      const msg = isEn
        ? "Enter your email address first to reset your password."
        : "Isi alamat email untuk mengatur ulang kata sandi.";
      setFieldErrors({ email: msg });
      setError(msg);
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice(
        isEn
          ? "If the email is registered, a password reset link will be sent."
          : "Jika email terdaftar, tautan untuk mengatur ulang kata sandi akan dikirim.",
      );
    } catch (err: any) {
      if (err?.code === "auth/user-not-found") {
        setNotice(
          isEn
            ? "If the email is registered, a password reset link will be sent."
            : "Jika email terdaftar, tautan untuk mengatur ulang kata sandi akan dikirim.",
        );
      } else {
        setError(getAuthErrorMessage(err, lang));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (account: QuickLoginAccount) => {
    if (!import.meta.env.DEV) return;
    if (isBusy || quickLoginRole) return;
    setError("");
    onClearInitialError?.();

    if (!account.isConfigured) {
      setError(
        `Akun quick login ${account.label} belum diatur. Isi ${account.emailEnvKey} dan ${account.passwordEnvKey} di .env lalu restart dev server.`,
      );
      return;
    }

    setEmail(account.email);
    setPassword("");
    setQuickLoginRole(account.role);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, account.email, account.password);
    } catch (err: any) {
      setError(getAuthErrorMessage(err, lang));
    } finally {
      setLoading(false);
      setQuickLoginRole(null);
    }
  };

  return (
    <div
      className="min-h-screen min-h-dvh bg-[#080D0B] text-[#E8EEEA] antialiased selection:bg-[#C3F266] selection:text-[#141F00]"
      style={{
        fontFamily: '"Instrument Sans", "Plus Jakarta Sans", sans-serif',
      }}
    >
      <a href="#auth-main" className="skip-link">
        {t("common.skip_to_content")}
      </a>

      <main className="min-h-screen min-h-dvh grid grid-cols-1 lg:grid-cols-12">
        {/* BAGIAN KIRI: Ilustrasi Ibu & Anak / Nakes & Anak */}
        <section className="relative lg:col-span-6 min-h-[300px] lg:min-h-screen lg:sticky lg:top-0 lg:h-screen overflow-hidden bg-[#060A08] border-b lg:border-b-0 lg:border-r border-[#223029]">
          <img
            src={
              isLogin
                ? "/illustrations/auth-login-ibu-anak.webp"
                : "/illustrations/auth-register-nakes-anak.webp"
            }
            alt={
              isLogin
                ? isEn
                  ? "Mother monitoring child growth and development with KIA book at home"
                  : "Ibu memantau tumbuh kembang anak bersama buku KIA di rumah"
                : isEn
                  ? "Health worker measuring a child’s height together with the mother"
                  : "Tenaga kesehatan mengukur tinggi badan anak bersama ibu"
            }
            width={1440}
            height={810}
            decoding="async"
            fetchPriority="high"
            className={cn(
              "absolute inset-0 w-full h-full object-cover",
              isLogin ? "object-[72%_center]" : "object-[68%_center]",
            )}
          />
          {/* Dark scrim overlay so the photo stays calm and balanced with the dark theme */}
          <div
            className="absolute inset-0 bg-[#040806]/55"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#080D0B]/95 via-[#080D0B]/35 to-[#080D0B]/25"
            aria-hidden="true"
          />

          <div className="relative z-10 h-full min-h-[300px] lg:min-h-screen flex flex-col justify-end p-6 sm:p-8">
            <div className="max-w-[440px] flex flex-col gap-2">
              <span
                role="status"
                className="self-start inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#080D0B]/85 border border-[#223029] text-[#E8EEEA]"
              >
                <span
                  className="w-2 h-2 rounded-full bg-[#C3F266]"
                  aria-hidden="true"
                />
                <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium">
                  {isLogin
                    ? isEn
                      ? "Digital KIA Book & AI Support"
                      : "Buku KIA Digital & Bantuan AI"
                    : isEn
                      ? "KPSP Screening & Medical Consultation"
                      : "Skrining KPSP & Konsultasi Medis"}
                </span>
              </span>
              <p
                className="text-[22px] leading-[28px] tracking-[-0.2px] font-normal text-[#E8EEEA] text-balance"
                style={{ fontFamily: '"Alata", sans-serif' }}
              >
                {isLogin
                  ? isEn
                    ? "Every small step of your little one’s growth is calmly recorded from home."
                    : "Setiap langkah kecil pertumbuhan buah hati tercatat dengan tenang dari rumah."
                  : isEn
                    ? "Start tracking your child’s growth and development curve with trusted health workers."
                    : "Mulai pantau kurva pertumbuhan dan perkembangan anak bersama tenaga kesehatan terpercaya."}
              </p>
            </div>
          </div>
        </section>

        {/* BAGIAN KANAN: Form Login / Register */}
        <motion.section
          id="auth-main"
          tabIndex={-1}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="lg:col-span-6 bg-[#080D0B] flex flex-col justify-center px-6 py-10 lg:px-16 pt-[max(2.5rem,env(safe-area-inset-top,0px))] pb-[max(2.5rem,env(safe-area-inset-bottom,0px))] outline-none"
        >
          <div
            className={cn(
              "w-full mx-auto flex flex-col",
              isLogin ? "max-w-[440px] gap-6" : "max-w-[480px] gap-7",
            )}
          >
            {/* Breadcrumb & Back Action */}
            <div className="flex items-center justify-between gap-4">
              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-1 text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#9BA8A1]"
              >
                <Link
                  to="/"
                  className="inline-flex min-h-9 items-center hover:text-[#E8EEEA] transition-colors duration-150 ease-out"
                >
                  {isEn ? "Home" : "Beranda"}
                </Link>
                <span aria-hidden="true">/</span>
                <span aria-current="page" className="text-[#C3F266]">
                  {isLogin
                    ? isEn
                      ? "Sign In"
                      : "Masuk"
                    : isEn
                      ? "Register"
                      : "Daftar Akun"}
                </span>
              </nav>

              <div className="flex items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={() => setLanguage(isEn ? "id" : "en")}
                  aria-label={
                    isEn ? t("common.switch_to_id") : t("common.switch_to_en")
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#9BA8A1] hover:text-[#E8EEEA] transition-colors duration-150 ease-out cursor-pointer"
                >
                  <Languages className="w-4 h-4" aria-hidden="true" />
                  <span className="uppercase">{lang}</span>
                </button>
                <Link
                  to="/"
                  onClick={(e) => {
                    if (onBack) {
                      e.preventDefault();
                      onBack();
                    }
                  }}
                  className="inline-flex min-h-9 items-center gap-1 text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#9BA8A1] hover:text-[#E8EEEA] transition-colors duration-150 ease-out"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>{t("common.back")}</span>
                </Link>
              </div>
            </div>

            {/* Brand Mark (Logo Aplikasi Saat Ini) */}
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-full bg-white/95 border border-[#223029] p-1.5 flex items-center justify-center shrink-0 shadow-xs">
                <img
                  src={KINDO_LOGO_URL}
                  alt="Logo Kindo"
                  width={40}
                  height={40}
                  decoding="async"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </span>
              <div className="flex flex-col min-w-0">
                <span
                  className="text-[18px] leading-[26px] font-semibold text-[#E8EEEA] tracking-wide"
                  style={{ fontFamily: '"Alata", sans-serif' }}
                >
                  KINDO
                </span>
                <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#9BA8A1] truncate">
                  {t("common.tagline")}
                </span>
              </div>
            </div>

            {/* Header Copy */}
            <header className="flex flex-col gap-2">
              <h1
                className="text-[26px] leading-[32px] tracking-[-0.25px] md:text-[36px] md:leading-[44px] md:tracking-[-0.5px] font-normal text-[#E8EEEA] text-balance"
                style={{ fontFamily: '"Alata", sans-serif' }}
              >
                {isLogin
                  ? isEn
                    ? "Sign in to your account"
                    : "Masuk ke Akun Anda"
                  : isEn
                    ? "Create a new account"
                    : "Buat Akun Baru"}
              </h1>
              <p className="text-[14px] leading-[22px] font-normal text-[#9BA8A1] text-pretty">
                {isLogin
                  ? isEn
                    ? "Continue monitoring your child’s growth and development."
                    : "Lanjutkan pemantauan tumbuh kembang buah hati secara terpadu."
                  : isEn
                    ? "Sign up to start KPSP screenings and consult verified health workers."
                    : "Daftar untuk mulai skrining KPSP dan konsultasi tenaga medis."}
              </p>
            </header>

            {error && (
              <div
                role="alert"
                aria-live="assertive"
                className="p-3.5 bg-rose-950/50 border border-rose-500/40 rounded-2xl text-sm text-rose-200 flex items-start gap-2.5"
              >
                <AlertCircle
                  className="w-5 h-5 shrink-0 mt-0.5 text-rose-300"
                  aria-hidden="true"
                />
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            {notice && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-2xl bg-[#253600]/60 border border-[#C3F266]/35 p-3.5 text-sm text-[#D6FF86] leading-relaxed"
              >
                {notice}
              </p>
            )}

            {mfaResolver ? (
              <form
                onSubmit={handleVerifyMfa}
                noValidate
                className="flex flex-col gap-4"
              >
                <div className="p-4 rounded-2xl bg-[#121C17] border border-[#223029] space-y-1">
                  <p className="text-sm font-semibold text-[#C3F266] flex items-center gap-2">
                    <ShieldCheck
                      className="w-4 h-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {isEn
                        ? "Authenticator Verification (MFA TOTP)"
                        : "Verifikasi Authenticator (MFA TOTP)"}
                    </span>
                  </p>
                  <p className="text-xs text-[#9BA8A1] leading-relaxed">
                    {isEn
                      ? "Enter the 6-digit one-time code from Google Authenticator, Authy, or 1Password."
                      : "Masukkan kode 6 digit dari Google Authenticator, Authy, atau aplikasi TOTP Anda."}
                  </p>
                </div>

                <AuthField
                  label={isEn ? "6-Digit TOTP Code" : "Kode TOTP 6 Digit"}
                  required
                >
                  {(props) => (
                    <input
                      {...props}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={mfaCode}
                      onChange={(e) =>
                        setMfaCode(
                          e.target.value.replace(/\D/g, "").slice(0, 6),
                        )
                      }
                      placeholder="000000"
                      className={cn(
                        AUTH_INPUT_CLASS,
                        "text-center font-mono text-xl tracking-[0.4em]",
                      )}
                    />
                  )}
                </AuthField>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMfaResolver(null);
                      setMfaCode("");
                      setError("");
                      setNotice("");
                    }}
                    className="min-h-12 px-5 rounded-full bg-[#0E1612] border border-[#223029] hover:bg-[#18241E] text-sm font-semibold text-[#E8EEEA] transition-colors cursor-pointer"
                  >
                    {isEn ? "Cancel" : "Batal"}
                  </button>
                  <button
                    type="submit"
                    disabled={verifyingMfa || mfaCode.length !== 6}
                    className="flex-1 min-h-12 px-6 rounded-full bg-[#C3F266] hover:bg-[#D6FF86] text-[#141F00] text-[14px] leading-[20px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {verifyingMfa && (
                      <Loader2
                        className="w-4 h-4 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {isEn ? "Verify & Sign In" : "Verifikasi & Masuk"}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleSubmit}
                noValidate
                className={cn("flex flex-col", isLogin ? "gap-4" : "gap-5")}
              >
                {!isLogin && (
                  <fieldset className="flex flex-col gap-3">
                    <legend className="text-[12px] leading-[16px] mb-3 tracking-wider font-medium uppercase text-[#9BA8A1]">
                      {isEn ? "Choose Your Role" : "Pilih Peran Pengguna"}
                    </legend>
                    <div
                      className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3"
                      role="radiogroup"
                      aria-label={
                        isEn ? "Choose your role" : "Pilih peran pengguna"
                      }
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={role === "orang_tua"}
                        onClick={() => setRole("orang_tua")}
                        className={cn(
                          "relative flex flex-col items-start text-left gap-1.5 p-4 rounded-[16px] transition-colors duration-150 ease-out cursor-pointer",
                          role === "orang_tua"
                            ? "bg-[#121C17] border-2 border-[#C3F266]"
                            : "bg-[#0E1612] border border-[#223029] hover:bg-[#121C17]",
                        )}
                      >
                        <div className="w-full flex items-center justify-between mb-0.5">
                          <Users
                            className={cn(
                              "w-[18px] h-[18px]",
                              role === "orang_tua"
                                ? "text-[#C3F266]"
                                : "text-[#9BA8A1]",
                            )}
                            aria-hidden="true"
                          />
                          {role === "orang_tua" && (
                            <CheckCircle2
                              className="w-4 h-4 text-[#C3F266]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <span className="text-[14px] leading-[20px] font-semibold text-[#E8EEEA]">
                          {isEn ? "Parent" : "Orang Tua"}
                        </span>
                        <span className="text-[12px] leading-[16px] tracking-[0.4px] font-normal text-[#9BA8A1]">
                          {isEn
                            ? "Monitor child growth"
                            : "Pantau tumbuh kembang anak"}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={role === "nakes"}
                        onClick={() => setRole("nakes")}
                        className={cn(
                          "relative flex flex-col items-start text-left gap-1.5 p-4 rounded-[16px] transition-colors duration-150 ease-out cursor-pointer",
                          role === "nakes"
                            ? "bg-[#121C17] border-2 border-[#C3F266]"
                            : "bg-[#0E1612] border border-[#223029] hover:bg-[#121C17]",
                        )}
                      >
                        <div className="w-full flex items-center justify-between mb-0.5">
                          <Stethoscope
                            className={cn(
                              "w-[18px] h-[18px]",
                              role === "nakes"
                                ? "text-[#C3F266]"
                                : "text-[#9BA8A1]",
                            )}
                            aria-hidden="true"
                          />
                          {role === "nakes" && (
                            <CheckCircle2
                              className="w-4 h-4 text-[#C3F266]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <span className="text-[14px] leading-[20px] font-semibold text-[#E8EEEA]">
                          {isEn ? "Health Worker" : "Tenaga Kesehatan"}
                        </span>
                        <span className="text-[12px] leading-[16px] tracking-[0.4px] font-normal text-[#9BA8A1]">
                          {isEn
                            ? "Doctor, midwife, cadre"
                            : "Dokter, bidan, kader"}
                        </span>
                      </button>
                    </div>

                    {role === "nakes" && (
                      <div
                        role="note"
                        className="p-3.5 bg-[#121C17] border border-[#223029] rounded-[16px] flex items-start gap-2.5 text-sm text-[#BACE8F] leading-relaxed"
                      >
                        <ShieldCheck
                          className="w-5 h-5 shrink-0 mt-0.5 text-[#C3F266]"
                          aria-hidden="true"
                        />
                        <span>
                          {isEn
                            ? "Health worker accounts become active once the SIP license is verified by an administrator."
                            : "Akun Nakes akan aktif setelah nomor SIP diverifikasi oleh Admin."}
                        </span>
                      </div>
                    )}
                  </fieldset>
                )}

                {!isLogin && (
                  <AuthField
                    label={
                      role === "orang_tua"
                        ? isEn
                          ? "Parent Full Name"
                          : "Nama Orang Tua"
                        : isEn
                          ? "Health Worker Name"
                          : "Nama Tenaga Kesehatan"
                    }
                    required
                    error={fieldErrors.fullName}
                  >
                    {(props) => (
                      <input
                        {...props}
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          clearFieldError("fullName");
                        }}
                        className={AUTH_INPUT_CLASS}
                        placeholder={
                          role === "orang_tua"
                            ? isEn
                              ? "e.g. Siti Rahmawati"
                              : "Contoh: Siti Rahmawati"
                            : isEn
                              ? "e.g. Bd. Nadia Kusuma"
                              : "Contoh: Bd. Nadia Kusuma"
                        }
                        required
                      />
                    )}
                  </AuthField>
                )}

                {role === "nakes" && !isLogin && (
                  <AuthField
                    label={
                      isEn
                        ? "Practice License Number (SIP)"
                        : "Nomor SIP (Surat Izin Praktik)"
                    }
                    required
                    error={fieldErrors.sip}
                  >
                    {(props) => (
                      <input
                        {...props}
                        type="text"
                        value={sip}
                        onChange={(e) => {
                          setSip(e.target.value);
                          clearFieldError("sip");
                        }}
                        className={AUTH_INPUT_CLASS}
                        placeholder={
                          isEn
                            ? "Your official SIP number"
                            : "Nomor SIP resmi Anda"
                        }
                        required
                      />
                    )}
                  </AuthField>
                )}

                <AuthField
                  label={isEn ? "Email Address" : "Alamat Email"}
                  required
                  error={fieldErrors.email}
                >
                  {(props) => (
                    <input
                      {...props}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError("email");
                      }}
                      className={AUTH_INPUT_CLASS}
                      placeholder="nama@email.com"
                      required
                    />
                  )}
                </AuthField>

                {isLogin ? (
                  <AuthField
                    label={isEn ? "Password" : "Kata Sandi"}
                    required
                    error={fieldErrors.password}
                  >
                    {(props) => (
                      <AuthPasswordInput
                        {...props}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearFieldError("password");
                        }}
                        autoComplete="current-password"
                        placeholder={
                          isEn ? "At least 6 characters" : "Minimal 6 karakter"
                        }
                        required
                        minLength={6}
                      />
                    )}
                  </AuthField>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <AuthField
                      label={isEn ? "Password" : "Kata Sandi"}
                      required
                      error={fieldErrors.password}
                    >
                      {(props) => (
                        <AuthPasswordInput
                          {...props}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            clearFieldError("password");
                          }}
                          autoComplete="new-password"
                          placeholder={
                            isEn ? "Min. 6 chars" : "Min. 6 karakter"
                          }
                          required
                          minLength={6}
                        />
                      )}
                    </AuthField>

                    <AuthField
                      label={isEn ? "Confirm Password" : "Konfirmasi Sandi"}
                      required
                      error={fieldErrors.confirmPassword}
                    >
                      {(props) => (
                        <AuthPasswordInput
                          {...props}
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            clearFieldError("confirmPassword");
                          }}
                          autoComplete="new-password"
                          placeholder={
                            isEn ? "Repeat password" : "Ulangi sandi"
                          }
                          required
                          minLength={6}
                        />
                      )}
                    </AuthField>
                  </div>
                )}

                {!isLogin && (
                  <fieldset className="flex flex-col gap-3 pt-1">
                    <legend className="text-[12px] leading-[16px] mb-3 tracking-wider font-medium uppercase text-[#9BA8A1]">
                      {isEn
                        ? "Domicile / Health Facility Region"
                        : "Domisili / Wilayah Faskes"}
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3.5 gap-y-4">
                      <AuthField
                        label={isEn ? "Province" : "Provinsi"}
                        required
                      >
                        {(props) => (
                          <AuthSelectField
                            {...props}
                            value={selectedProvince}
                            onChange={(e) => {
                              setSelectedProvince(e.target.value);
                              clearFieldError("region");
                            }}
                            disabled={loadingRegion === "province"}
                            required
                          >
                            <option value="" disabled>
                              {loadingRegion === "province"
                                ? isEn
                                  ? "Loading provinces…"
                                  : "Memuat provinsi…"
                                : isEn
                                  ? "Select Province"
                                  : "Pilih Provinsi"}
                            </option>
                            {provinces.map((p) => (
                              <option key={p.code} value={p.code}>
                                {p.name}
                              </option>
                            ))}
                          </AuthSelectField>
                        )}
                      </AuthField>

                      <AuthField
                        label={isEn ? "City / Regency" : "Kota / Kabupaten"}
                        required
                      >
                        {(props) => (
                          <AuthSelectField
                            {...props}
                            value={selectedRegency}
                            onChange={(e) => {
                              setSelectedRegency(e.target.value);
                              clearFieldError("region");
                            }}
                            disabled={
                              !selectedProvince || loadingRegion === "regency"
                            }
                            required
                          >
                            <option value="" disabled>
                              {loadingRegion === "regency"
                                ? isEn
                                  ? "Loading regencies…"
                                  : "Memuat kab/kota…"
                                : isEn
                                  ? "Select City / Regency"
                                  : "Pilih Kota/Kab"}
                            </option>
                            {regencies.map((r) => (
                              <option key={r.code} value={r.code}>
                                {r.name}
                              </option>
                            ))}
                          </AuthSelectField>
                        )}
                      </AuthField>

                      <AuthField
                        label={isEn ? "District" : "Kecamatan"}
                        required
                      >
                        {(props) => (
                          <AuthSelectField
                            {...props}
                            value={selectedDistrict}
                            onChange={(e) => {
                              setSelectedDistrict(e.target.value);
                              clearFieldError("region");
                            }}
                            disabled={
                              !selectedRegency || loadingRegion === "district"
                            }
                            required
                          >
                            <option value="" disabled>
                              {loadingRegion === "district"
                                ? isEn
                                  ? "Loading districts…"
                                  : "Memuat kecamatan…"
                                : isEn
                                  ? "Select District"
                                  : "Pilih Kecamatan"}
                            </option>
                            {districts.map((d) => (
                              <option key={d.code} value={d.code}>
                                {d.name}
                              </option>
                            ))}
                          </AuthSelectField>
                        )}
                      </AuthField>

                      <AuthField
                        label={
                          isEn ? "Village / Sub-district" : "Kelurahan / Desa"
                        }
                        required
                        error={fieldErrors.region}
                      >
                        {(props) => (
                          <AuthSelectField
                            {...props}
                            value={selectedVillage}
                            onChange={(e) => {
                              setSelectedVillage(e.target.value);
                              clearFieldError("region");
                            }}
                            disabled={
                              !selectedDistrict || loadingRegion === "village"
                            }
                            required
                          >
                            <option value="" disabled>
                              {loadingRegion === "village"
                                ? isEn
                                  ? "Loading villages…"
                                  : "Memuat kelurahan…"
                                : isEn
                                  ? "Select Village"
                                  : "Pilih Kelurahan"}
                            </option>
                            {villages.map((v) => (
                              <option key={v.code} value={v.code}>
                                {v.name}
                              </option>
                            ))}
                          </AuthSelectField>
                        )}
                      </AuthField>
                    </div>
                  </fieldset>
                )}

                {/* Primary Submit CTA */}
                <button
                  type="submit"
                  disabled={isBusy}
                  className={cn(
                    "w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#C3F266] text-[#141F00] text-[14px] leading-[20px] font-semibold hover:bg-[#D6FF86] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C3F266] transition-colors duration-150 ease-out disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer active:scale-[0.99]",
                    isLogin ? "mt-1" : "mt-2",
                  )}
                >
                  {loading && !quickLoginRole ? (
                    <Loader2
                      className="w-5 h-5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : isLogin ? (
                    <span>{isEn ? "Sign In" : "Masuk"}</span>
                  ) : (
                    <>
                      <span>{isEn ? "Create Account" : "Daftar Sekarang"}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </>
                  )}
                </button>

                {(isLogin || role === "orang_tua") && (
                  <>
                    {/* Divider */}
                    <div className="flex items-center gap-4 py-1">
                      <div className="h-px flex-1 bg-[#223029]" />
                      <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#9BA8A1] uppercase">
                        {isEn ? "Or" : "Atau"}
                      </span>
                      <div className="h-px flex-1 bg-[#223029]" />
                    </div>

                    {/* Google Login CTA */}
                    <button
                      type="button"
                      onClick={handleGoogleLogin}
                      disabled={isBusy}
                      aria-busy={googleLoading}
                      className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#0E1612] text-[#E8EEEA] border border-[#223029] text-[14px] leading-[20px] font-semibold hover:bg-[#18241E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C3F266] transition-colors duration-150 ease-out cursor-pointer active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {googleLoading ? (
                        <Loader2
                          className="w-4 h-4 animate-spin text-[#C3F266]"
                          aria-hidden="true"
                        />
                      ) : (
                        <GoogleMark className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {isLogin
                          ? isEn
                            ? "Sign in with Google"
                            : "Masuk dengan Google"
                          : isEn
                            ? "Quick Sign up with Google"
                            : "Daftar Cepat dengan Google"}
                      </span>
                    </button>
                  </>
                )}

                {isLogin && (
                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={handlePasswordReset}
                      disabled={isBusy}
                      className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#C3F266] hover:underline cursor-pointer disabled:opacity-60 rounded-full px-3 py-1.5"
                    >
                      {isEn ? "Forgot password?" : "Lupa kata sandi?"}
                    </button>
                  </div>
                )}
              </form>
            )}

            {/* Quick Login (Dev Only) */}
            {import.meta.env.DEV &&
              isLogin &&
              QUICK_LOGIN_ACCOUNTS.length > 0 && (
                <div className="pt-4 border-t border-[#223029] flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Zap
                        className="w-4 h-4 text-[#C3F266]"
                        aria-hidden="true"
                      />
                      <span className="text-[12px] leading-[16px] tracking-wider font-medium text-[#9BA8A1] uppercase">
                        Quick Login
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#18241E] border border-[#223029] text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#9BA8A1]">
                      Dev Only
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {QUICK_LOGIN_ACCOUNTS.map((account) => {
                      const Icon = QUICK_LOGIN_ICONS[account.role];
                      const isRoleLoading = quickLoginRole === account.role;
                      return (
                        <button
                          key={account.role}
                          type="button"
                          disabled={isBusy}
                          aria-busy={isRoleLoading}
                          title={
                            account.isConfigured
                              ? `Masuk cepat sebagai ${account.label} (${account.email})`
                              : `Atur ${account.emailEnvKey} & ${account.passwordEnvKey} di .env`
                          }
                          onClick={() => handleQuickLogin(account)}
                          className={cn(
                            "flex flex-col items-center text-center gap-1 p-3 sm:p-4 rounded-[16px] border transition-colors duration-150 ease-out cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed",
                            account.isConfigured
                              ? "bg-[#0E1612] border-[#223029] hover:bg-[#121C17] hover:border-[#C3F266]/50"
                              : "bg-[#0E1612]/60 border-dashed border-[#223029] hover:border-[#5E6E66] opacity-80",
                          )}
                        >
                          <span className="w-8 h-8 rounded-full bg-[#18241E] flex items-center justify-center text-[#C3F266] shrink-0">
                            {isRoleLoading ? (
                              <Loader2
                                className="w-4 h-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Icon className="w-4 h-4" aria-hidden="true" />
                            )}
                          </span>
                          <span className="text-[12px] leading-[16px] tracking-[0.4px] font-medium text-[#E8EEEA] truncate max-w-full">
                            {account.label}
                          </span>
                          <span className="text-[12px] leading-[16px] tracking-[0.4px] font-normal text-[#9BA8A1] truncate max-w-full">
                            {account.isConfigured
                              ? account.subtitle
                              : "Atur .env"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* Switch Login / Register */}
            <div className="text-center text-[14px] leading-[22px] flex flex-wrap items-center justify-center gap-1">
              <span className="text-[#9BA8A1]">
                {isLogin
                  ? isEn
                    ? "Don't have an account?"
                    : "Belum memiliki akun?"
                  : isEn
                    ? "Already have an account?"
                    : "Sudah punya akun?"}
              </span>
              <Link
                to={isLogin ? "/auth/register" : "/auth/login"}
                onClick={() => {
                  setError("");
                  setFieldErrors({});
                  setNotice("");
                  onClearInitialError?.();
                  setPassword("");
                  setConfirmPassword("");
                }}
                className="inline-flex min-h-9 items-center px-1.5 text-[#C3F266] font-semibold hover:underline rounded-full"
              >
                {isLogin
                  ? isEn
                    ? "Register here"
                    : "Daftar di sini"
                  : isEn
                    ? "Sign in"
                    : "Masuk"}
              </Link>
            </div>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
