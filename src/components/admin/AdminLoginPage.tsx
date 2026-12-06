import { useEffect, useState } from 'react';
import { Lock, ShieldCheck, ArrowLeft, AlertTriangle, Clock } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { adminApi, AdminApiError } from '../../lib/adminApi';
import { auth, googleAuthProvider } from '../../lib/firebase';
import type { AdminPublicUser } from '../../admin-server/types';
import { BrandLogo } from '../BrandLogo';

interface AdminLoginPageProps {
  idleMessage?: string | null;
  onAuthenticated: (user: AdminPublicUser, idleExpiresAt: number) => void;
  onBackToApp: () => void;
}

export function AdminLoginPage({
  idleMessage,
  onAuthenticated,
  onBackToApp,
}: AdminLoginPageProps) {
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('Super Admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    adminApi
      .getAuthStatus()
      .then((res) => {
        setNeedsSetup(res.needsSetup);
      })
      .catch(() => {
        setNeedsSetup(false);
      })
      .finally(() => setCheckingSetup(false));
  }, []);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || lockoutSeconds > 0) return;
    setError(null);

    if (needsSetup) {
      if (password.length < 8) {
        setError('Kata sandi minimal 8 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = needsSetup
        ? await adminApi.setupFirstAdmin({ email, name, password })
        : await adminApi.login({ email, password });
      onAuthenticated(res.user, res.idleExpiresAt);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError(err.message);
        if (err.retryAfterSeconds && err.retryAfterSeconds > 0) {
          setLockoutSeconds(err.retryAfterSeconds);
        }
      } else {
        setError('Gagal terhubung ke server autentikasi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (submitting || googleSubmitting) return;
    setError(null);
    setGoogleSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken(true);
      const res = await adminApi.loginWithGoogle(idToken);
      onAuthenticated(res.user, res.idleExpiresAt);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError(err.message);
      } else if (err instanceof Error && err.message.includes('popup-closed-by-user')) {
        setError('Login Google dibatalkan.');
      } else {
        setError('Gagal masuk dengan akun Google. Coba lagi.');
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-[#F7F7F8] dark:bg-[#0A0D12] text-stone-950 dark:text-slate-100 flex flex-col">
      <header className="h-16 px-4 sm:px-6 border-b border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <BrandLogo height={28} />
          <span aria-hidden="true" className="hidden sm:inline text-stone-300 dark:text-slate-700">
            /
          </span>
          <span className="hidden sm:inline text-sm font-medium text-stone-600 dark:text-slate-400 whitespace-nowrap">
            Ruang Redaksi
          </span>
        </div>

        <button
          type="button"
          onClick={onBackToApp}
          className="inline-flex items-center gap-1.5 sm:gap-2 text-sm font-medium text-stone-700 dark:text-slate-300 hover:text-stone-950 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Kembali ke Aplikasi Pembaca</span>
          <span className="sm:hidden">Kembali</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-700 dark:text-blue-400">
              {needsSetup ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Aktivasi Awal Super Admin</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Autentikasi Redaksi Terpisah</span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl font-semibold text-stone-950 dark:text-slate-50">
              {needsSetup ? 'Buat Akun Super Admin Pertama' : 'Masuk Dashboard Admin'}
            </h1>
            <p className="text-sm text-stone-600 dark:text-slate-400 leading-relaxed">
              {needsSetup
                ? 'Belum ada kredensial admin yang aktif. Tetapkan email dan kata sandi Super Admin untuk membuka ruang kurasi berita Kurioz.'
                : 'Akses khusus tim Super Admin dan Editor. Sesi dilindungi cookie HTTP-only dengan auto-logout 30 menit tidak aktif.'}
            </p>
          </div>

          {idleMessage && (
            <div
              role="status"
              className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
            >
              <Clock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{idleMessage}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{error}</p>
                {lockoutSeconds > 0 && (
                  <p className="font-mono tabular-nums font-semibold">
                    Sisa waktu tunggu: {formatCountdown(lockoutSeconds)}
                  </p>
                )}
              </div>
            </div>
          )}

          {checkingSetup ? (
            <div className="space-y-3 py-4">
              <div className="h-10 rounded-lg bg-stone-100 dark:bg-slate-800 animate-pulse" />
              <div className="h-10 rounded-lg bg-stone-100 dark:bg-slate-800 animate-pulse" />
              <div className="h-11 rounded-lg bg-stone-200 dark:bg-slate-700 animate-pulse" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {needsSetup && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-name"
                    className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="admin-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Kepala Redaksi Kurioz"
                    className="w-full h-11 px-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm text-stone-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
                >
                  {needsSetup ? 'Email redaksi' : 'Username atau email'}
                </label>
                <input
                  id="admin-email"
                  type={needsSetup ? 'email' : 'text'}
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={needsSetup ? 'redaksi@kurioz.id' : 'Masukkan username atau email'}
                  className="w-full h-11 px-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm text-stone-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
                >
                  Kata Sandi
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  minLength={needsSetup ? 8 : 1}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
                  className="w-full h-11 px-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm text-stone-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {needsSetup && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-confirm-password"
                    className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
                  >
                    Konfirmasi Kata Sandi
                  </label>
                  <input
                    id="admin-confirm-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi"
                    className="w-full h-11 px-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm text-stone-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || googleSubmitting || lockoutSeconds > 0}
                className="w-full h-11 rounded-xl bg-stone-950 hover:bg-stone-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? 'Memproses...'
                  : lockoutSeconds > 0
                    ? `Terkunci (${formatCountdown(lockoutSeconds)})`
                    : needsSetup
                      ? 'Aktifkan Akun Super Admin'
                      : 'Masuk ke Dashboard'}
              </button>

              {!needsSetup && (
                <>
                  <div className="relative flex items-center py-1">
                    <div className="flex-1 border-t border-stone-200 dark:border-slate-800" />
                    <span className="px-3 text-[11px] font-medium text-stone-400 dark:text-slate-500">
                      atau
                    </span>
                    <div className="flex-1 border-t border-stone-200 dark:border-slate-800" />
                  </div>

                  <button
                    type="button"
                    disabled={submitting || googleSubmitting}
                    onClick={() => void handleGoogleLogin()}
                    className="w-full h-11 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] hover:bg-stone-50 dark:hover:bg-slate-800 text-stone-900 dark:text-slate-100 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2.5"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.66z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.94H1.28v3.1A12 12 0 0 0 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.28 6.61l4 3.1c.95-2.83 3.6-4.94 6.72-4.94z"
                      />
                    </svg>
                    <span>{googleSubmitting ? 'Menghubungkan Google...' : 'Masuk dengan Google'}</span>
                  </button>
                </>
              )}
            </form>
          )}

          <div className="pt-4 border-t border-stone-200 dark:border-slate-800 text-xs text-stone-500 dark:text-slate-400 space-y-1">
            <p>Proteksi keamanan aktif:</p>
            <p>Maksimal 5 percobaan login gagal (jeda 15 menit) · Auto-logout 30 menit tidak aktif.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
