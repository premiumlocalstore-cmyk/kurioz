import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';

export interface DemoAuthSessionPayload {
  token: string;
  user: {
    uid: string;
    email: string;
    displayName: string;
    isDemo: true;
  };
}

export interface EndUserAuth {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
  isDemo?: boolean;
  getIdToken: () => Promise<string>;
}

interface DemoStatusResponse {
  ok?: boolean;
  enabled?: boolean;
  configured?: boolean;
  canClaim?: boolean;
  username?: string;
  email?: string;
  displayName?: string;
}

interface DemoLoginPanelProps {
  onSuccess: (session: DemoAuthSessionPayload) => Promise<void>;
  onCancel?: () => void;
  compact?: boolean;
}

export function DemoLoginPanel({ onSuccess, onCancel, compact = false }: DemoLoginPanelProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [canClaim, setCanClaim] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('Akun Demo');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/public/auth/demo-status');
        const data = (await res.json().catch(() => ({}))) as DemoStatusResponse;
        if (!cancelled && res.ok) {
          setConfigured(Boolean(data.configured));
          setCanClaim(Boolean(data.canClaim));
          if (data.canClaim && data.email) {
            setIdentifier(data.email);
          }
          if (data.displayName) setDisplayName(data.displayName);
        }
      } catch {
        if (!cancelled) setError('Gagal memeriksa status akun demo.');
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier || !password) {
      setError('Username atau email dan kata sandi wajib diisi.');
      return;
    }

    if (canClaim) {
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
      const endpoint = canClaim ? '/api/public/auth/demo-setup' : '/api/public/auth/demo-login';
      const body = canClaim
        ? { email: trimmedIdentifier, password, displayName: displayName.trim() || undefined }
        : { username: trimmedIdentifier, email: trimmedIdentifier, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<DemoAuthSessionPayload> & {
        ok?: boolean;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.token || !data.user) {
        setError(data.error || 'Gagal masuk ke akun demo.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      await onSuccess({ token: data.token, user: data.user });
    } catch {
      setError('Koneksi terganggu. Coba lagi sebentar.');
    } finally {
      setSubmitting(false);
    }
  };

  if (statusLoading) {
    return (
      <div className="flex items-center gap-2 py-2 text-[12.5px] text-[#595270] dark:text-[#B8B0CE]">
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
        <span>Memuat formulir akun demo...</span>
      </div>
    );
  }

  if (!configured && !canClaim) {
    return (
      <div className="pt-2 border-t border-[#231535]/10 dark:border-white/10 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-[#595270] dark:text-[#B8B0CE]">
            Akun demo belum tersedia saat ini.
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="text-[12px] font-semibold text-[#595270] dark:text-[#B8B0CE] hover:underline cursor-pointer"
            >
              Tutup
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      data-testid={canClaim ? 'demo-setup-form' : 'demo-login-form'}
      className={`space-y-2.5 ${compact ? 'pt-2 border-t border-[#231535]/10 dark:border-white/10' : 'pt-2.5 border-t border-[#231535]/10 dark:border-white/10'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#181326] dark:text-[#F8F7FB]">
          <KeyRound className="w-3.5 h-3.5 text-[#7646E2]" aria-hidden="true" />
          <span>{canClaim ? 'Aktifkan akun demo' : 'Masuk akun demo'}</span>
        </span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-[12px] font-semibold text-[#595270] dark:text-[#B8B0CE] hover:underline cursor-pointer"
          >
            Tutup
          </button>
        )}
      </div>

      {canClaim && (
        <p className="text-[12px] leading-snug text-[#595270] dark:text-[#B8B0CE]">
          Buat kata sandi pertama kali untuk akun demo (disimpan terenkripsi di server).
        </p>
      )}

      {error && (
        <p
          role="alert"
          data-testid="demo-auth-error"
          className="text-[12px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 rounded-lg"
        >
          {error}
        </p>
      )}

      <div className="space-y-2">
        <div>
          <label
            htmlFor="kurioz-demo-email"
            className="block text-[11.5px] font-semibold text-[#595270] dark:text-[#B8B0CE] mb-1"
          >
            {canClaim ? 'Email akun demo' : 'Username atau email'}
          </label>
          <input
            id="kurioz-demo-email"
            data-testid="demo-email-input"
            type={canClaim ? 'email' : 'text'}
            autoComplete="username"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder={canClaim ? 'demo@kurioz.id' : 'Masukkan username atau email'}
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F6FC] dark:bg-white/[0.06] border border-[#231535]/12 dark:border-white/15 text-[13.5px] text-[#181326] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7646E2]"
          />
        </div>

        <div>
          <label
            htmlFor="kurioz-demo-password"
            className="block text-[11.5px] font-semibold text-[#595270] dark:text-[#B8B0CE] mb-1"
          >
            {canClaim ? 'Buat kata sandi (min. 8 karakter)' : 'Kata sandi'}
          </label>
          <div className="relative">
            <input
              id="kurioz-demo-password"
              data-testid={canClaim ? 'demo-setup-password' : 'demo-password-input'}
              type={showPassword ? 'text' : 'password'}
              autoComplete={canClaim ? 'new-password' : 'current-password'}
              required
              minLength={canClaim ? 8 : 1}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={canClaim ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
              className="w-full min-h-[42px] pl-3 pr-10 rounded-xl bg-[#F7F6FC] dark:bg-white/[0.06] border border-[#231535]/12 dark:border-white/15 text-[13.5px] text-[#181326] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7646E2]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#595270] dark:text-[#B8B0CE] cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {canClaim && (
          <div>
            <label
              htmlFor="kurioz-demo-confirm"
              className="block text-[11.5px] font-semibold text-[#595270] dark:text-[#B8B0CE] mb-1"
            >
              Ulangi kata sandi
            </label>
            <input
              id="kurioz-demo-confirm"
              data-testid="demo-setup-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ketik ulang kata sandi"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F6FC] dark:bg-white/[0.06] border border-[#231535]/12 dark:border-white/15 text-[13.5px] text-[#181326] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7646E2]"
            />
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={submitting}
        data-testid={canClaim ? 'demo-setup-submit' : 'demo-login-submit'}
        className="w-full min-h-[42px] px-4 rounded-xl bg-[#181326] dark:bg-[#FFC83B] text-white dark:text-[#181326] text-[13.5px] font-bold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
      >
        {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
        <span>{canClaim ? 'Aktifkan dan masuk akun demo' : 'Masuk akun demo'}</span>
      </button>
    </form>
  );
}
