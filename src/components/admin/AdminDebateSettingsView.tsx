import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Download,
  Loader2,
  Plus,
  Save,
  Shield,
  Sliders,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import type { AdminPublicUser, AdminRole } from '../../admin-server/types';
import {
  INDUSTRY_CATEGORIES,
  type DebateAdminSettings,
} from '../../lib/pollDebateTypes';

interface AdminDebateSettingsViewProps {
  currentUser: AdminPublicUser;
  settings: DebateAdminSettings;
  baselineMeta: {
    exportedAt: string;
    rowCount: number;
    purgedArticlesCount: number;
    purgedVotesCount: number;
  } | null;
  onSettingsUpdated: (next: DebateAdminSettings) => void;
}

export function AdminDebateSettingsView({
  currentUser,
  settings,
  baselineMeta,
  onSettingsUpdated,
}: AdminDebateSettingsViewProps) {
  const isSuperAdmin = currentUser.role === 'super_admin';

  // Settings form state
  const [categories, setCategories] = useState<string[]>(settings.categories);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [ringanRatioPct, setRinganRatioPct] = useState<number>(settings.ringanRatioPct);
  const [maxConsecutiveInsight, setMaxConsecutiveInsight] = useState<number>(
    settings.maxConsecutiveInsight
  );
  const [defaultDailyScheduleCount, setDefaultDailyScheduleCount] = useState<number>(
    settings.defaultDailyScheduleCount
  );
  const [wibHoursText, setWibHoursText] = useState<string>(
    settings.defaultScheduleWibHours.join(', ')
  );
  const [imageCostPerPhotoUsd, setImageCostPerPhotoUsd] = useState<number>(
    settings.imageCostPerPhotoUsd
  );
  const [usdToIdrRate, setUsdToIdrRate] = useState<number>(settings.usdToIdrRate);
  const [companyLegalName, setCompanyLegalName] = useState<string>(settings.companyLegalName || '');
  const [brandContactEmail, setBrandContactEmail] = useState<string>(
    settings.brandContactEmail || 'brand@kurioz.id'
  );
  const [pilotSlotsLeft, setPilotSlotsLeft] = useState<number>(
    Number.isFinite(settings.pilotSlotsLeft) ? settings.pilotSlotsLeft : 10
  );
  const [pricePerResponseIdr, setPricePerResponseIdr] = useState<number>(
    settings.pricePerResponseIdr || 1000
  );
  const [minSponsoredPriceIdr, setMinSponsoredPriceIdr] = useState<number>(
    settings.minSponsoredPriceIdr || 500000
  );
  const [customResearchStartPriceIdr, setCustomResearchStartPriceIdr] = useState<number>(
    settings.customResearchStartPriceIdr || 3500000
  );

  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [settingsErr, setSettingsErr] = useState<string | null>(null);

  // Team & Klien users state (Super Admin only)
  const [users, setUsers] = useState<AdminPublicUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('editor');
  const [newIndustries, setNewIndustries] = useState<string[]>(['FMCG']);
  const [userBusy, setUserBusy] = useState(false);
  const [userMsg, setUserMsg] = useState<string | null>(null);
  const [userErr, setUserErr] = useState<string | null>(null);

  // Demo reader account (Super Admin only)
  const [demoUsername, setDemoUsername] = useState('demo');
  const [demoEmail, setDemoEmail] = useState('demo@kurioz.id');
  const [demoDisplayName, setDemoDisplayName] = useState('Akun Demo');
  const [demoPassword, setDemoPassword] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoMsg, setDemoMsg] = useState<string | null>(null);
  const [demoErr, setDemoErr] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!isSuperAdmin) return;
    setUsersLoading(true);
    try {
      const [usersRes, demoRes] = await Promise.all([
        adminApi.listUsers(),
        adminApi.getDemoAccountStatus().catch(() => null),
      ]);
      setUsers(usersRes.users);
      if (demoRes) {
        setDemoUsername(demoRes.username || 'demo');
        setDemoEmail(demoRes.email || 'demo@kurioz.id');
        setDemoDisplayName(demoRes.displayName || 'Akun Demo');
      }
    } catch {
      // ignore
    } finally {
      setUsersLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleSaveDemoAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoPassword || demoPassword.length < 6) {
      setDemoErr('Kata sandi akun demo minimal 6 karakter.');
      return;
    }
    setDemoBusy(true);
    setDemoErr(null);
    setDemoMsg(null);
    try {
      const res = await adminApi.updateDemoAccountCredentials({
        username: demoUsername.trim() || 'demo',
        email: demoEmail.trim() || 'demo@kurioz.id',
        displayName: demoDisplayName.trim() || 'Akun Demo',
        password: demoPassword,
      });
      setDemoUsername(res.user.username);
      setDemoEmail(res.user.email);
      setDemoDisplayName(res.user.displayName);
      setDemoPassword('');
      setDemoMsg(`Kredensial akun demo (${res.user.username}) berhasil disimpan ke database.`);
    } catch (err) {
      setDemoErr(err instanceof Error ? err.message : 'Gagal memperbarui akun demo.');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleAddCategory = () => {
    const clean = newCategoryName.trim();
    if (!clean) return;
    if (categories.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    setCategories((prev) => [...prev, clean]);
    setNewCategoryName('');
  };

  const handleRenameCategory = (idx: number, val: string) => {
    setCategories((prev) => prev.map((c, i) => (i === idx ? val : c)));
  };

  const handleRemoveCategory = (idx: number) => {
    if (categories.length <= 1) return;
    setCategories((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveSettings = async () => {
    const cleanCats = categories.map((c) => c.trim()).filter(Boolean);
    if (cleanCats.length === 0) {
      setSettingsErr('Minimal harus ada 1 kategori polling.');
      return;
    }
    const parsedHours = wibHoursText
      .split(/[,;\s]+/)
      .map((h) => h.trim())
      .filter((h) => /^\d{1,2}:\d{2}$/.test(h));

    setSavingSettings(true);
    setSettingsErr(null);
    setSettingsMsg(null);
    try {
      const res = await adminApi.updateDebateSettings({
        categories: cleanCats,
        ringanRatioPct,
        insightRatioPct: 100 - ringanRatioPct,
        maxConsecutiveInsight,
        defaultDailyScheduleCount,
        defaultScheduleWibHours:
          parsedHours.length > 0 ? parsedHours : settings.defaultScheduleWibHours,
        imageCostPerPhotoUsd,
        usdToIdrRate,
        companyLegalName: companyLegalName.trim(),
        brandContactEmail: brandContactEmail.trim() || 'brand@kurioz.id',
        pilotSlotsLeft: Math.max(0, Math.round(pilotSlotsLeft)),
        pricePerResponseIdr: Math.max(100, Math.round(pricePerResponseIdr)),
        minSponsoredPriceIdr: Math.max(50000, Math.round(minSponsoredPriceIdr)),
        customResearchStartPriceIdr: Math.max(100000, Math.round(customResearchStartPriceIdr)),
      });
      onSettingsUpdated(res.settings);
      setSettingsMsg('Pengaturan berhasil disimpan.');
    } catch (err) {
      setSettingsErr(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleNewIndustry = (ind: string) => {
    setNewIndustries((prev) =>
      prev.includes(ind) ? prev.filter((x) => x !== ind) : [...prev, ind]
    );
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || newPassword.length < 8) {
      setUserErr('Nama, email, dan kata sandi (minimal 8 karakter) wajib diisi.');
      return;
    }
    if (newRole === 'klien' && newIndustries.length === 0) {
      setUserErr('Pilih minimal 1 kategori industri untuk akun Klien.');
      return;
    }
    setUserBusy(true);
    setUserErr(null);
    setUserMsg(null);
    try {
      await adminApi.createUser({
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
        assignedIndustries: newRole === 'klien' ? newIndustries : undefined,
      });
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setUserMsg('Akun baru berhasil ditambahkan.');
      await loadUsers();
    } catch (err) {
      setUserErr(err instanceof Error ? err.message : 'Gagal membuat akun.');
    } finally {
      setUserBusy(false);
    }
  };

  const handleDeleteUser = async (id: string) => {
    setUserBusy(true);
    setUserErr(null);
    try {
      await adminApi.deleteUser(id);
      await loadUsers();
    } catch (err) {
      setUserErr(err instanceof Error ? err.message : 'Gagal menghapus akun.');
    } finally {
      setUserBusy(false);
    }
  };

  const monthlyEntries = Object.entries(settings.imageMonthlyStats || {}).sort((a, b) =>
    b[0].localeCompare(a[0])
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-display font-bold text-stone-950 dark:text-white">
          Pengaturan Kurioz
        </h1>
        <p className="text-xs sm:text-sm text-stone-500 dark:text-slate-400 mt-0.5">
          Atur kategori polling, rasio feed RINGAN/INSIGHT, jadwal default, monitor biaya foto AI bulanan, dan akun tim/klien.
        </p>
      </div>

      {/* Section 1: Feed Ratio & Schedule */}
      <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-5">
        <div className="flex items-center gap-2 text-sm font-bold text-stone-950 dark:text-white">
          <Sliders className="w-4 h-4 text-violet-600" />
          <span>Rasio Feed &amp; Jadwal Terbit Default</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Rasio Feed: {ringanRatioPct}% RINGAN / {100 - ringanRatioPct}% INSIGHT</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={ringanRatioPct}
              onChange={(e) => setRinganRatioPct(Number(e.target.value))}
              className="w-full accent-violet-600 cursor-pointer"
            />
            <p className="text-[11px] text-stone-500">
              Default rekomendasi: 70% RINGAN dan 30% INSIGHT agar feed terasa santai.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700 dark:text-slate-300">
              Maksimal Kartu INSIGHT Berturut-turut
            </label>
            <input
              type="number"
              min={1}
              max={5}
              value={maxConsecutiveInsight}
              onChange={(e) => setMaxConsecutiveInsight(Math.max(1, Math.min(5, Number(e.target.value) || 2)))}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700 dark:text-slate-300">
              Default Import Massal: Kartu per Hari
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={defaultDailyScheduleCount}
              onChange={(e) => setDefaultDailyScheduleCount(Number(e.target.value) || 5)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700 dark:text-slate-300">
              Jam Terbit Default (WIB)
            </label>
            <input
              type="text"
              value={wibHoursText}
              onChange={(e) => setWibHoursText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm font-mono"
            />
          </div>
        </div>

        {/* Editable Categories */}
        <div className="pt-4 border-t border-stone-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Kategori Polling ({categories.length})
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {categories.map((cat, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={cat}
                  onChange={(e) => handleRenameCategory(idx, e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs font-medium"
                />
                <button
                  type="button"
                  disabled={categories.length <= 1}
                  onClick={() => handleRemoveCategory(idx)}
                  className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-30 cursor-pointer"
                  title="Hapus kategori"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Tambah kategori baru..."
              className="flex-1 max-w-sm px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
            />
            <button
              type="button"
              onClick={handleAddCategory}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-xs font-bold hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
        </div>

        {/* AI Photo Cost Settings */}
        <div className="pt-4 border-t border-stone-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-stone-700 dark:text-slate-300 mb-1">
              Estimasi Biaya per Foto AI (USD)
            </label>
            <input
              type="number"
              step="0.001"
              min="0.001"
              value={imageCostPerPhotoUsd}
              onChange={(e) => setImageCostPerPhotoUsd(Number(e.target.value) || 0.039)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 dark:text-slate-300 mb-1">
              Kurs USD ke IDR
            </label>
            <input
              type="number"
              step="100"
              min="1000"
              value={usdToIdrRate}
              onChange={(e) => setUsdToIdrRate(Number(e.target.value) || 16200)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm font-mono"
            />
          </div>
        </div>

        {/* Identity & Brand Services Settings */}
        <div className="pt-4 border-t border-stone-100 dark:border-slate-800 space-y-4">
          <div>
            <p className="text-xs font-bold text-stone-800 dark:text-slate-200">
              Identitas badan hukum &amp; layanan brand (/untuk-brand)
            </p>
            <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">
              Perubahan langsung aktif di footer, halaman Tentang, Privasi, Ketentuan, dan /untuk-brand tanpa perlu deploy ulang.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-company-legal-name"
                className="block text-xs font-bold text-stone-700 dark:text-slate-300"
              >
                Nama badan hukum (COMPANY_LEGAL_NAME)
              </label>
              <input
                id="admin-company-legal-name"
                type="text"
                maxLength={120}
                value={companyLegalName}
                onChange={(e) => setCompanyLegalName(e.target.value)}
                placeholder="PT Digitalisasi Bisnis Indonesia"
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm"
              />
              <p className="text-[11px] text-stone-500 dark:text-slate-400">
                Ditampilkan pada hak cipta footer (&ldquo;© 2026 Kurioz · [Nama PT]&rdquo;) serta halaman Tentang, Privasi, dan Ketentuan.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-brand-contact-email"
                className="block text-xs font-bold text-stone-700 dark:text-slate-300"
              >
                Email kontak brand (BRAND_CONTACT_EMAIL)
              </label>
              <input
                id="admin-brand-contact-email"
                type="email"
                maxLength={120}
                value={brandContactEmail}
                onChange={(e) => setBrandContactEmail(e.target.value)}
                placeholder="brand@kurioz.id"
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm"
              />
              <p className="text-[11px] text-stone-500 dark:text-slate-400">
                Tujuan notifikasi brief baru dan kontak di halaman /untuk-brand.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-pilot-slots-left"
                className="block text-xs font-bold text-stone-700 dark:text-slate-300"
              >
                Sisa kuota harga pilot (PILOT_SLOTS_LEFT)
              </label>
              <input
                id="admin-pilot-slots-left"
                type="number"
                min={0}
                max={999}
                value={pilotSlotsLeft}
                onChange={(e) => setPilotSlotsLeft(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums"
              />
              <p className="text-[11px] text-stone-500 dark:text-slate-400">
                Isi 0 untuk menyembunyikan kotak harga pilot di halaman /untuk-brand.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-price-per-response"
                className="block text-xs font-bold text-stone-700 dark:text-slate-300"
              >
                Harga per jawaban polling bersponsor (Rp)
              </label>
              <input
                id="admin-price-per-response"
                type="number"
                min={100}
                step={100}
                value={pricePerResponseIdr}
                onChange={(e) => setPricePerResponseIdr(Math.max(100, Number(e.target.value) || 1000))}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-min-sponsored-price"
                className="block text-xs font-bold text-stone-700 dark:text-slate-300"
              >
                Minimal biaya 1 polling bersponsor (Rp)
              </label>
              <input
                id="admin-min-sponsored-price"
                type="number"
                min={50000}
                step={50000}
                value={minSponsoredPriceIdr}
                onChange={(e) =>
                  setMinSponsoredPriceIdr(Math.max(50000, Number(e.target.value) || 500000))
                }
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-custom-research-price"
                className="block text-xs font-bold text-stone-700 dark:text-slate-300"
              >
                Harga mulai riset kustom (Rp)
              </label>
              <input
                id="admin-custom-research-price"
                type="number"
                min={100000}
                step={100000}
                value={customResearchStartPriceIdr}
                onChange={(e) =>
                  setCustomResearchStartPriceIdr(
                    Math.max(100000, Number(e.target.value) || 3500000)
                  )
                }
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        </div>

        {settingsErr && (
          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{settingsErr}</p>
        )}
        {settingsMsg && (
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>{settingsMsg}</span>
          </p>
        )}

        <button
          type="button"
          disabled={savingSettings}
          onClick={() => void handleSaveSettings()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-950 dark:bg-[#FFC83B] text-white dark:text-[#1E1230] text-xs font-bold disabled:opacity-50 cursor-pointer"
        >
          {savingSettings ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>Simpan Pengaturan</span>
        </button>
      </div>

      {/* Section 2: Monthly AI Image Cost Dashboard & Bagian 0 Baseline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-stone-950 dark:text-white">
            <Coins className="w-4 h-4 text-amber-600" />
            <span>Monitor Biaya Foto AI Bulanan</span>
          </div>
          {monthlyEntries.length === 0 ? (
            <p className="text-xs text-stone-500">
              Belum ada foto cover AI yang digenerate bulan ini.
            </p>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-slate-800 text-xs">
              {monthlyEntries.map(([month, st]) => {
                const estIdr = Math.round(st.estimatedUsd * usdToIdrRate);
                return (
                  <div key={month} className="py-2.5 flex items-center justify-between">
                    <span className="font-mono font-bold">{month}</span>
                    <span className="text-stone-600 dark:text-slate-300">{st.count} foto</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      ${st.estimatedUsd.toFixed(3)} (~Rp {estIdr.toLocaleString('id-ID')})
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-stone-950 dark:text-white">
            <Download className="w-4 h-4 text-violet-600" />
            <span>Arsip Baseline Konten Berita Lama (Bagian 0)</span>
          </div>
          <p className="text-xs text-stone-500 dark:text-slate-400 leading-relaxed">
            Mesin konten berita otomatis telah dinonaktifkan dan konten berita lama sudah dibersihkan. Anda tetap dapat mengunduh snapshot CSV baseline sebelumnya.
          </p>
          {baselineMeta ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-mono text-stone-500">
                {baselineMeta.rowCount} baris · diekspor {baselineMeta.exportedAt.slice(0, 10)}
              </span>
              <a
                href="/api/admin/baseline-csv"
                download="kurioz-baseline-lama.csv"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-xs font-bold hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Baseline CSV</span>
              </a>
            </div>
          ) : (
            <p className="text-xs text-stone-400 italic">Snapshot baseline belum tersedia.</p>
          )}
        </div>
      </div>

      {/* Section 3: Team & Klien Accounts (Super Admin Only) */}
      {isSuperAdmin && (
        <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold text-stone-950 dark:text-white">
            <Shield className="w-4 h-4 text-violet-600" />
            <span>Manajemen Tim &amp; Akun Klien (Baca Saja)</span>
          </div>

          {usersLoading ? (
            <div className="text-xs text-stone-500 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Memuat daftar akun...</span>
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-slate-800">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-stone-900 dark:text-white">
                      {u.name}{' '}
                      <span className="font-normal text-stone-500">({u.email})</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          u.role === 'super_admin'
                            ? 'bg-stone-950 text-white dark:bg-violet-600'
                            : u.role === 'klien'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'
                        }`}
                      >
                        {u.role === 'super_admin'
                          ? 'Super Admin'
                          : u.role === 'klien'
                            ? 'Klien (Baca Saja)'
                            : 'Editor'}
                      </span>
                      {u.role === 'klien' &&
                        (u.assignedIndustries || []).map((ind) => (
                          <span
                            key={ind}
                            className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-[10px] font-semibold text-stone-600 dark:text-slate-300"
                          >
                            {ind}
                          </span>
                        ))}
                    </div>
                  </div>

                  {u.id !== currentUser.id && (
                    <button
                      type="button"
                      disabled={userBusy}
                      onClick={() => void handleDeleteUser(u.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Add new user form */}
          <form
            onSubmit={(e) => void handleCreateUser(e)}
            className="pt-4 border-t border-stone-100 dark:border-slate-800 space-y-3"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Tambah Akun Tim / Klien Baru
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Nama lengkap / Nama brand"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <input
                type="email"
                placeholder="Email login"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <input
                type="password"
                placeholder="Kata sandi (min. 8 karakter)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as AdminRole)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs font-semibold"
              >
                <option value="editor">Editor</option>
                <option value="super_admin">Super Admin</option>
                <option value="klien">Klien (Hanya Lihat Insight)</option>
              </select>
            </div>

            {newRole === 'klien' && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-stone-600 dark:text-slate-300">
                  Pilih Kategori Industri yang Boleh Diakses Klien:
                </p>
                <div className="flex flex-wrap gap-2">
                  {INDUSTRY_CATEGORIES.map((ind) => {
                    const checked = newIndustries.includes(ind);
                    return (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => toggleNewIndustry(ind)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-violet-600 border-violet-600 text-white'
                            : 'border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300'
                        }`}
                      >
                        {ind}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {userErr && <p className="text-xs font-semibold text-rose-600">{userErr}</p>}
            {userMsg && <p className="text-xs font-semibold text-emerald-600">{userMsg}</p>}

            <button
              type="submit"
              disabled={userBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-950 dark:bg-violet-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Tambah Akun</span>
            </button>
          </form>
        </div>
      )}

      {isSuperAdmin && (
        <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-black">Akun Demo Pembaca (UAT)</h3>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Atur username dan kata sandi akun demo untuk tombol Masuk akun demo di halaman Profil. Tersimpan terenkripsi di database dan langsung aktif tanpa mengubah variabel lingkungan.
            </p>
          </div>

          <form onSubmit={(e) => void handleSaveDemoAccount(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Username (contoh: demo)"
                value={demoUsername}
                onChange={(e) => setDemoUsername(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <input
                type="email"
                placeholder="Email akun demo"
                value={demoEmail}
                onChange={(e) => setDemoEmail(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <input
                type="text"
                placeholder="Nama tampilan"
                value={demoDisplayName}
                onChange={(e) => setDemoDisplayName(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <input
                type="password"
                placeholder="Kata sandi baru (min. 6 karakter)"
                value={demoPassword}
                onChange={(e) => setDemoPassword(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
              />
            </div>

            {demoErr && <p className="text-xs font-semibold text-rose-600">{demoErr}</p>}
            {demoMsg && <p className="text-xs font-semibold text-emerald-600">{demoMsg}</p>}

            <button
              type="submit"
              disabled={demoBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-950 dark:bg-violet-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {demoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Simpan akun demo</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
