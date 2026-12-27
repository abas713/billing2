import React, { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  Lock,
  User as UserIcon,
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import {
  registerWithEmail,
  sendResetPassword,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { ThemeToggle } from './ThemeToggle';
import { INPUT_CLASS, LABEL_CLASS, MODULE_HIGHLIGHTS } from './ui';

type AuthMode = 'login' | 'register' | 'reset';

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau kata sandi tidak sesuai. Periksa kembali lalu coba lagi.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan gagal. Tunggu beberapa saat sebelum mencoba lagi.';
    case 'auth/operation-not-allowed':
      return 'Metode login Email/Password belum diaktifkan di Firebase Console. Gunakan Google Sign-In atau aktifkan Email/Password terlebih dahulu.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai.';
    default:
      return 'Terjadi kendala saat memproses autentikasi. Pastikan koneksi internet stabil.';
  }
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginView() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setNotice('');
  };

  async function handleGoogleSignIn() {
    setGoogleLoading(true);
    setError('');
    setNotice('');
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google sign in failed:', err);
      setError(mapAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Alamat email wajib diisi.');
      return;
    }

    if (mode === 'reset') {
      setLoading(true);
      try {
        await sendResetPassword(cleanEmail);
        setNotice('Tautan reset kata sandi telah dikirim ke email Anda. Periksa kotak masuk atau folder spam.');
      } catch (err) {
        setError(mapAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setError('Nama lengkap minimal 2 karakter.');
        return;
      }
      if (password.length < 6) {
        setError('Kata sandi minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi tidak sama.');
        return;
      }
      setLoading(true);
      try {
        await registerWithEmail({
          displayName: fullName.trim(),
          email: cleanEmail,
          password,
        });
        setNotice('Akun berhasil dibuat. Silakan cek email Anda untuk verifikasi.');
      } catch (err) {
        console.error('Register failed:', err);
        setError(mapAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    // Login mode
    if (!password) {
      setError('Kata sandi wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmail(cleanEmail, password);
    } catch (err) {
      console.error('Email sign in failed:', err);
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-white dark:bg-zinc-950 transition-colors duration-200">
      {/* Left Visual Brand Column */}
      <div className="lg:col-span-7 relative hidden lg:flex flex-col justify-between overflow-hidden bg-zinc-950">
        <img
          src="/src/assets/images/noc_fiber_hero_1798352370036.jpg"
          alt="Pusat operasi jaringan fiber optik NusaNet"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/95 via-zinc-950/60 to-teal-950/40" />

        <div className="relative z-10 p-10">
          <span className="font-display text-xl font-extrabold tracking-tight text-white">
            NusaNet Billing
          </span>
        </div>

        <div className="relative z-10 p-10 max-w-xl">
          <h1 className="font-display text-4xl font-bold text-white leading-[1.15] tracking-tight [text-wrap:balance]">
            Kendali Billing ISP Multi-Cabang dan Integrasi Jaringan dalam Satu Panel
          </h1>
          <p className="text-sm text-zinc-200 mt-4 leading-relaxed">
            Kelola pelanggan PPPoE, tagihan bulanan, router MikroTik, RADIUS Server, perangkat ONT GenieACS,
            OLT GPON, peta FTTH, voucher hotspot, dan WhatsApp Gateway dengan hak akses kustom per cabang.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 pt-6 border-t border-white/15">
            {MODULE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-teal-500/20 text-teal-200 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-display text-sm font-semibold text-white">{item.title}</div>
                    <div className="text-xs text-zinc-300 mt-0.5">{item.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Auth Column */}
      <div className="lg:col-span-5 relative flex flex-col justify-center px-6 sm:px-10 lg:px-14 py-12 bg-zinc-50 dark:bg-zinc-950">
        <div className="absolute top-5 right-5">
          <ThemeToggle />
        </div>

        <div className="max-w-md w-full mx-auto">
          <div className="lg:hidden mb-6">
            <span className="font-display text-2xl font-extrabold tracking-tight text-teal-700 dark:text-teal-400">
              NusaNet Billing
            </span>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-sm">
            {/* Segmented Mode Switcher */}
            {mode !== 'reset' ? (
              <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-zinc-800/80 rounded-xl mb-6">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  Daftar Akun
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 mb-5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Kembali ke halaman masuk
              </button>
            )}

            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                {mode === 'login'
                  ? 'Masuk ke Panel ISP'
                  : mode === 'register'
                  ? 'Registrasi Operator Baru'
                  : 'Reset Kata Sandi'}
              </h2>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
                {mode === 'login'
                  ? 'Masuk dengan email dan kata sandi atau akun Google untuk mengelola jaringan dan billing.'
                  : mode === 'register'
                  ? 'Buat akun operator baru. Setelah verifikasi email, Super Admin dapat menetapkan cabang dan role.'
                  : 'Masukkan email terdaftar Anda untuk menerima tautan pengaturan ulang kata sandi.'}
              </p>
            </div>

            {error && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300 leading-relaxed">
                {error}
              </div>
            )}

            {notice && (
              <div className="mt-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/80 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{notice}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className={LABEL_CLASS}>Nama Lengkap</label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Contoh: Rizky Pratama"
                      className={`${INPUT_CLASS} pl-9`}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className={LABEL_CLASS}>Alamat Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operator@perusahaan.id"
                    autoComplete="email"
                    className={`${INPUT_CLASS} pl-9`}
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Kata Sandi
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        Lupa kata sandi?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'register' ? 6 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'Minimal 6 karakter' : 'Masukkan kata sandi'}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      className={`${INPUT_CLASS} pl-9 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <label className={LABEL_CLASS}>Konfirmasi Kata Sandi</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      autoComplete="new-password"
                      className={`${INPUT_CLASS} pl-9`}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-teal-700 dark:bg-teal-600 text-white rounded-xl hover:bg-teal-800 dark:hover:bg-teal-500 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {loading
                    ? 'Memproses...'
                    : mode === 'login'
                    ? 'Masuk'
                    : mode === 'register'
                    ? 'Buat Akun Baru'
                    : 'Kirim Link Reset'}
                </span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {mode !== 'reset' && (
              <>
                <div className="relative my-5">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
                  </div>
                  <div className="relative flex justify-center text-[11px]">
                    <span className="px-3 bg-white dark:bg-zinc-900 text-zinc-400 dark:text-zinc-500">
                      atau lanjutkan dengan
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading || loading}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <GoogleIcon />
                  <span>
                    {googleLoading
                      ? 'Menghubungkan...'
                      : mode === 'register'
                      ? 'Daftar dengan Google'
                      : 'Masuk dengan Google'}
                  </span>
                </button>
              </>
            )}

            <div className="mt-6 pt-5 border-t border-zinc-100 dark:border-zinc-800/80 flex items-start gap-2.5 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                Akses dilindungi oleh isolasi data multi-cabang dan validasi permission role. Akun baru otomatis menunggu penugasan cabang dari Super Admin.
              </span>
            </div>
          </div>

          {mode !== 'reset' && (
            <p className="text-center text-xs text-zinc-500 dark:text-zinc-400 mt-5">
              {mode === 'login' ? 'Belum punya akun operator? ' : 'Sudah memiliki akun? '}
              <button
                type="button"
                onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                {mode === 'login' ? 'Daftar sekarang' : 'Masuk di sini'}
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
