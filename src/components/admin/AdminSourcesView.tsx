import { useEffect, useState } from 'react';
import {
  Globe,
  ShieldCheck,
  ShieldBan,
  Plus,
  Trash2,
  Users,
  Wallet,
  Lock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import type {
  AdminBudgetSettings,
  AdminPublicUser,
  AdminRole,
  MediaSourceRule,
} from '../../admin-server/types';

interface AdminSourcesViewProps {
  userRole: AdminRole;
  currentUserId: string;
}

export function AdminSourcesView({ userRole, currentUserId }: AdminSourcesViewProps) {
  const isSuper = userRole === 'super_admin';

  const [sources, setSources] = useState<MediaSourceRule[]>([]);
  const [teamUsers, setTeamUsers] = useState<AdminPublicUser[]>([]);
  const [budget, setBudget] = useState<AdminBudgetSettings>({
    dailyUsdLimit: 5,
    usdToIdrRate: 16200,
  });

  // Domain whitelist/blacklist form (Super Admin)
  const [domain, setDomain] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [listType, setListType] = useState<'whitelist' | 'blacklist'>('whitelist');
  const [hasImageLicense, setHasImageLicense] = useState(false);
  const [autoPublish, setAutoPublish] = useState(false);
  const [notes, setNotes] = useState('');

  // New team member form (Super Admin)
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<AdminRole>('editor');

  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setStatusMsg({ kind, text });
    window.setTimeout(() => setStatusMsg(null), 4000);
  };

  const loadAll = async () => {
    try {
      const [srcRes, statsRes] = await Promise.all([
        adminApi.listSources(),
        adminApi.getStats(),
      ]);
      setSources(srcRes.sources);
      setBudget(statsRes.summary.budget);
      if (isSuper) {
        const usersRes = await adminApi.listUsers();
        setTeamUsers(usersRes.users);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadAll();
  }, [isSuper]);

  const handleSaveSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuper) return;
    try {
      await adminApi.saveSource({
        domain,
        name: sourceName || domain,
        listType,
        hasImageLicense: listType === 'whitelist' ? hasImageLicense : false,
        autoPublish: listType === 'whitelist' ? autoPublish : false,
        notes,
      });
      setDomain('');
      setSourceName('');
      setNotes('');
      setHasImageLicense(false);
      setAutoPublish(false);
      await loadAll();
      showNotice('ok', 'Aturan sumber media berhasil disimpan.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menyimpan sumber.');
    }
  };

  const handleQuickToggle = async (
    src: MediaSourceRule,
    field: 'autoPublish' | 'hasImageLicense'
  ) => {
    if (!isSuper || src.listType === 'blacklist') return;
    try {
      await adminApi.saveSource({
        domain: src.domain,
        name: src.name,
        listType: src.listType,
        hasImageLicense: field === 'hasImageLicense' ? !src.hasImageLicense : src.hasImageLicense,
        autoPublish: field === 'autoPublish' ? !src.autoPublish : src.autoPublish,
        notes: src.notes,
      });
      await loadAll();
      showNotice(
        'ok',
        `${field === 'autoPublish' ? 'Auto-publish' : 'Izin gambar sumber'} untuk ${src.domain} diperbarui.`
      );
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal memperbarui sumber.');
    }
  };

  const handleDeleteSource = async (dom: string) => {
    if (!isSuper) return;
    try {
      await adminApi.deleteSource(dom);
      await loadAll();
      showNotice('ok', `Domain ${dom} dihapus dari daftar.`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menghapus domain.');
    }
  };

  const handleAddTeamUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuper) return;
    try {
      await adminApi.createUser({
        name: newUserName,
        email: newUserEmail,
        password: newUserPassword,
        role: newUserRole,
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      await loadAll();
      showNotice('ok', 'Anggota tim redaksi baru berhasil ditambahkan.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menambah anggota tim.');
    }
  };

  const handleDeleteTeamUser = async (id: string) => {
    if (!isSuper) return;
    try {
      await adminApi.deleteUser(id);
      await loadAll();
      showNotice('ok', 'Akun tim berhasil dihapus.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menghapus akun.');
    }
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuper) return;
    try {
      const res = await adminApi.updateBudget(budget);
      setBudget(res.budget);
      showNotice('ok', 'Batas biaya AI harian berhasil diperbarui.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menyimpan batas biaya.');
    }
  };

  return (
    <div className="space-y-8 max-w-5xl pb-12">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold text-stone-950 dark:text-slate-50">
          Sumber Media, Biaya AI &amp; Tim Redaksi
        </h1>
        <p className="text-sm text-stone-600 dark:text-slate-400">
          Atur daftar whitelist/blacklist domain rujukan untuk Mesin Konten, batas biaya AI harian, serta akun tim redaksi.
        </p>
      </div>

      {!isSuper && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Kamu masuk sebagai <strong>Editor</strong>. Perubahan whitelist/blacklist domain, batas biaya AI, dan manajemen akun hanya dapat dilakukan oleh <strong>Super Admin</strong>.
          </span>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className={`rounded-xl p-3.5 text-xs flex items-center gap-2 border ${
            statusMsg.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {statusMsg.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* MEDIA SOURCES SECTION */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h2 className="font-display text-lg font-semibold text-stone-950 dark:text-slate-50">
            Aturan Domain Sumber Media Resmi
          </h2>
        </div>

        {isSuper && (
          <form
            onSubmit={handleSaveSource}
            className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="Domain (contoh: kompas.com)"
                className="h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
              />
              <input
                type="text"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="Nama Media Resmi (contoh: Kompas.com)"
                className="h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
              />
              <select
                value={listType}
                onChange={(e) =>
                  setListType(e.target.value === 'blacklist' ? 'blacklist' : 'whitelist')
                }
                className="h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
              >
                <option value="whitelist">Whitelist (Tepercaya)</option>
                <option value="blacklist">Blacklist (Blokir Otomatis)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-5 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={listType === 'blacklist'}
                    checked={hasImageLicense}
                    onChange={(e) => setHasImageLicense(e.target.checked)}
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span>Ada izin/kerja sama gambar asli</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={listType === 'blacklist'}
                    checked={autoPublish}
                    onChange={(e) => setAutoPublish(e.target.checked)}
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span>Auto-publish (default OFF)</span>
                </label>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-950 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Simpan Aturan Sumber</span>
              </button>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan redaksi (opsional)"
              className="w-full h-9 px-3 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-[#0D1119] text-xs"
            />
          </form>
        )}

        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 dark:border-slate-800 text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                <th className="py-3 px-4">Domain &amp; Media</th>
                <th className="py-3 px-3">Kategori Daftar</th>
                <th className="py-3 px-3">Izin Gambar Asli</th>
                <th className="py-3 px-3">Auto-Publish</th>
                {isSuper && <th className="py-3 px-4 text-right">Hapus</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-slate-800 text-xs">
              {sources.map((src) => (
                <tr key={src.domain} className="hover:bg-stone-50 dark:hover:bg-slate-800/40">
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-stone-950 dark:text-slate-100">{src.name}</p>
                    <p className="text-[11px] font-mono text-stone-500 dark:text-slate-400">
                      {src.domain}
                      {src.notes ? ` · ${src.notes}` : ''}
                    </p>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    {src.listType === 'whitelist' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Whitelist</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                        <ShieldBan className="w-3.5 h-3.5" />
                        <span>Blacklist</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    {src.listType === 'whitelist' ? (
                      <button
                        type="button"
                        disabled={!isSuper}
                        onClick={() => void handleQuickToggle(src, 'hasImageLicense')}
                        className={`text-xs font-semibold cursor-pointer disabled:cursor-default ${
                          src.hasImageLicense
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-stone-500 dark:text-slate-400'
                        }`}
                      >
                        {src.hasImageLicense ? 'Diizinkan (Kerja Sama)' : 'Tidak (Wajib AI/Upload)'}
                      </button>
                    ) : (
                      <span className="text-stone-400">—</span>
                    )}
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    {src.listType === 'whitelist' ? (
                      <button
                        type="button"
                        disabled={!isSuper}
                        onClick={() => void handleQuickToggle(src, 'autoPublish')}
                        className={`px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                          src.autoPublish
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-stone-300 dark:border-slate-700 text-stone-600 dark:text-slate-400'
                        }`}
                      >
                        {src.autoPublish ? 'ON' : 'OFF'}
                      </button>
                    ) : (
                      <span className="text-stone-400">—</span>
                    )}
                  </td>
                  {isSuper && (
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteSource(src.domain)}
                        aria-label={`Hapus sumber ${src.domain}`}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* AI COST LIMIT & TEAM MANAGEMENT (Super Admin Only) */}
      {isSuper && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-stone-950 dark:text-slate-50">
                Batas Biaya AI Harian
              </h2>
            </div>

            <form onSubmit={handleSaveBudget} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Batas Harian (USD)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={500}
                  value={budget.dailyUsdLimit}
                  onChange={(e) =>
                    setBudget({ ...budget, dailyUsdLimit: Number(e.target.value) || 5 })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Kurs Estimasi (IDR per 1 USD)
                </label>
                <input
                  type="number"
                  step={100}
                  min={10000}
                  max={30000}
                  value={budget.usdToIdrRate}
                  onChange={(e) =>
                    setBudget({ ...budget, usdToIdrRate: Number(e.target.value) || 16200 })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm font-mono tabular-nums"
                />
              </div>

              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-stone-950 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                Simpan Batas Biaya
              </button>
            </form>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-stone-950 dark:text-slate-50">
                Akun Tim Redaksi (Super Admin &amp; Editor)
              </h2>
            </div>

            <form onSubmit={handleAddTeamUser} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Nama"
                  className="h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                />
                <select
                  value={newUserRole}
                  onChange={(e) =>
                    setNewUserRole(e.target.value === 'super_admin' ? 'super_admin' : 'editor')
                  }
                  className="h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                >
                  <option value="editor">Editor (Input &amp; Review)</option>
                  <option value="super_admin">Super Admin (Semua Akses)</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="Email tim"
                  className="h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="Kata sandi (min. 8)"
                  className="h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-stone-950 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                Tambah Anggota Tim
              </button>
            </form>

            <div className="divide-y divide-stone-200 dark:divide-slate-800 border-t border-stone-200 dark:border-slate-800 pt-2">
              {teamUsers.map((u) => (
                <div key={u.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-stone-950 dark:text-slate-100">
                      {u.name}{' '}
                      <span className="font-normal text-stone-500">
                        · {u.role === 'super_admin' ? 'Super Admin' : 'Editor'}
                      </span>
                    </p>
                    <p className="text-[11px] text-stone-500 font-mono">{u.email}</p>
                  </div>
                  {u.id !== currentUserId && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteTeamUser(u.id)}
                      className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Hapus ${u.email}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
