import { useRef, useState } from 'react';
import { Download, History, Shield, Trash2, Upload } from 'lucide-react';
import type {
  AuditLog,
  SchoolLogos,
  SchoolSettings,
  UserProfile,
  UserRole,
} from '../types';
import { DEFAULT_PROVINCE_LOGO, DEFAULT_SCHOOL_EMBLEM } from '../types';
import {
  exportFullBackupJson,
  logAudit,
  saveSchoolLogos,
  saveSchoolSettings,
  updateUserRole,
  type ActorInfo,
} from '../services/schoolData';
import { compressImageToDataUrl, ROLE_LABELS } from '../utils/format';
import { Letterhead } from './Letterhead';

interface SettingsViewProps {
  role: UserRole;
  actor: ActorInfo;
  settings: SchoolSettings;
  logos: SchoolLogos;
  users: UserProfile[];
  auditLogs: AuditLog[];
  onRefreshSettings: () => Promise<void>;
  onRefreshUsersAndLogs: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function SettingsView({
  role,
  actor,
  settings,
  logos,
  users,
  auditLogs,
  onRefreshSettings,
  onRefreshUsersAndLogs,
  onNotify,
}: SettingsViewProps) {
  const isAdmin = role === 'admin';
  const canViewAudit = role === 'admin' || role === 'kepala_sekolah';
  const [subTab, setSubTab] = useState<'school' | 'roles' | 'audit' | 'backup'>(
    isAdmin ? 'school' : 'audit'
  );

  const [form, setForm] = useState<SchoolSettings>({ ...settings });
  const [logoState, setLogoState] = useState<SchoolLogos>({ ...logos });
  const [saving, setSaving] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  const leftRef = useRef<HTMLInputElement | null>(null);
  const rightRef = useRef<HTMLInputElement | null>(null);

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSchoolSettings(form, actor);
      await saveSchoolLogos(logoState, actor);
      await onRefreshSettings();
      onNotify('success', 'Identitas sekolah dan kop cetak PDF berhasil diperbarui.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (side: 'left' | 'right', file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (side === 'left') {
        setLogoState((p) => ({ ...p, leftDataUrl: dataUrl, showLeft: true }));
      } else {
        setLogoState((p) => ({ ...p, rightDataUrl: dataUrl, showRight: true }));
      }
      onNotify('info', `Logo ${side === 'left' ? 'kiri' : 'kanan'} siap disimpan. Klik Simpan Pengaturan.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses gambar logo.');
    }
  };

  const handleChangeRole = async (u: UserProfile, nextRole: UserRole) => {
    try {
      await updateUserRole(u.uid, { role: nextRole, active: u.active, nip: u.nip, subjectSpecialty: u.subjectSpecialty, homeroomClassId: u.homeroomClassId }, actor);
      await onRefreshUsersAndLogs();
      onNotify('success', `Peran ${u.displayName} diperbarui menjadi ${ROLE_LABELS[nextRole]}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memperbarui peran.');
    }
  };

  const handleDownloadBackup = async () => {
    setBackingUp(true);
    try {
      const json = await exportFullBackupJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup_jurnal_sman14_tidore_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      await logAudit(actor, 'backup', 'database', 'Mengunduh berkas backup JSON lengkap aplikasi');
      await onRefreshUsersAndLogs();
      onNotify('success', 'Berkas backup JSON berhasil diunduh.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat backup.');
    } finally {
      setBackingUp(false);
    }
  };

  const formatTimestamp = (ts: unknown): string => {
    if (!ts) return '-';
    if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
      return (ts as { toDate: () => Date }).toDate().toLocaleString('id-ID');
    }
    return String(ts);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 inline-flex flex-wrap items-center gap-1">
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setSubTab('school')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${subTab === 'school' ? 'bg-[#0f2d52] text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              Identitas &amp; Kop PDF
            </button>
            <button
              type="button"
              onClick={() => setSubTab('roles')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${subTab === 'roles' ? 'bg-[#0f2d52] text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              Akun &amp; Peran ({users.length})
            </button>
          </>
        )}
        {canViewAudit && (
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${subTab === 'audit' ? 'bg-[#0f2d52] text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            Audit Log
          </button>
        )}
        {isAdmin && (
          <button
            type="button"
            onClick={() => setSubTab('backup')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${subTab === 'backup' ? 'bg-[#0f2d52] text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            Backup Data
          </button>
        )}
      </div>

      {subTab === 'school' && isAdmin && (
        <form onSubmit={(e) => void handleSaveSchool(e)} className="space-y-5">
          {/* Live Letterhead Preview */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 overflow-x-auto">
            <p className="text-xs font-medium text-slate-500 mb-4">Pratinjau Kop Surat Resmi PDF</p>
            <div className="min-w-[600px] border border-dashed border-slate-300 rounded-lg p-5">
              <Letterhead settings={form} logos={logoState} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h3 className="text-sm font-semibold text-slate-900">Identitas Sekolah &amp; Kepala Sekolah</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Baris Pemerintah (Atas)</label>
                <input
                  value={form.governmentHeader}
                  onChange={(e) => setForm({ ...form, governmentHeader: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Baris Dinas Pendidikan</label>
                <input
                  value={form.departmentHeader}
                  onChange={(e) => setForm({ ...form, departmentHeader: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Nama Sekolah</label>
                <input
                  required
                  value={form.schoolName}
                  onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-semibold"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Alamat Sekolah</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kode Pos</label>
                  <input
                    value={form.postalCode}
                    onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kota / Kab (Ttd)</label>
                  <input
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Kepala Sekolah</label>
                <input
                  required
                  value={form.principalName}
                  onChange={(e) => setForm({ ...form, principalName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">NIP Kepala Sekolah</label>
                <input
                  value={form.principalNip}
                  onChange={(e) => setForm({ ...form, principalNip: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">NPSN (Opsional)</label>
                <input
                  value={form.npsn}
                  onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Keterangan Kontak Kop</label>
                <input
                  value={form.contactInfo}
                  onChange={(e) => setForm({ ...form, contactInfo: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tahun Ajaran Aktif</label>
                <input
                  value={form.activeAcademicYear}
                  onChange={(e) => setForm({ ...form, activeAcademicYear: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Semester Aktif</label>
                <select
                  value={form.activeSemester}
                  onChange={(e) => setForm({ ...form, activeSemester: e.target.value as 'Ganjil' | 'Genap' })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
            </div>

            {/* Logo Upload Slots */}
            <div className="pt-5 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-5">
              {(['left', 'right'] as const).map((side) => {
                const isLeft = side === 'left';
                const currentUrl = isLeft
                  ? logoState.leftDataUrl || DEFAULT_PROVINCE_LOGO
                  : logoState.rightDataUrl || DEFAULT_SCHOOL_EMBLEM;
                const enabled = isLeft ? logoState.showLeft : logoState.showRight;
                return (
                  <div key={side} className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        {isLeft ? 'Logo Kop Kiri (Provinsi)' : 'Logo Kop Kanan (Sekolah)'}
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) =>
                            setLogoState((p) =>
                              isLeft ? { ...p, showLeft: e.target.checked } : { ...p, showRight: e.target.checked }
                            )
                          }
                        />
                        Tampilkan
                      </label>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-16 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0">
                        {currentUrl ? (
                          <img src={currentUrl} alt={`Preview Logo ${side}`} className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-[10px] text-slate-400">Kosong</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={isLeft ? leftRef : rightRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => void handleLogoUpload(side, e.target.files?.[0] || null)}
                        />
                        <button
                          type="button"
                          onClick={() => (isLeft ? leftRef.current?.click() : rightRef.current?.click())}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Unggah Logo
                        </button>
                        {(isLeft ? logoState.leftDataUrl : logoState.rightDataUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              setLogoState((p) =>
                                isLeft ? { ...p, leftDataUrl: '', showLeft: true } : { ...p, rightDataUrl: '', showRight: true }
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Identitas & Kop PDF'}
              </button>
            </div>
          </div>
        </form>
      )}

      {subTab === 'roles' && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0f2d52]" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Manajemen Akun &amp; Peran</h3>
              <p className="text-xs text-slate-500">Atur hak akses Admin/Kurikulum, Guru, Wali Kelas, atau Kepala Sekolah.</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Nama Pengguna</th>
                  <th className="py-3 px-3 font-medium">NIP</th>
                  <th className="py-3 px-3 font-medium">Peran Saat Ini</th>
                  <th className="py-3 px-4 font-medium text-right">Ubah Peran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4 font-medium text-slate-900">{u.displayName}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-600">{u.nip || '-'}</td>
                    <td className="py-3 px-3 text-slate-700">{ROLE_LABELS[u.role]}</td>
                    <td className="py-3 px-4 text-right">
                      <select
                        value={u.role}
                        onChange={(e) => void handleChangeRole(u, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        <option value="admin">Admin / Kurikulum</option>
                        <option value="guru">Guru Mata Pelajaran</option>
                        <option value="wali_kelas">Wali Kelas</option>
                        <option value="kepala_sekolah">Kepala Sekolah</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'audit' && canViewAudit && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-[#0f2d52]" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Audit Log Perubahan Data</h3>
              <p className="text-xs text-slate-500">Catatan permanen setiap penambahan, perubahan, penghapusan, dan impor.</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium whitespace-nowrap">Waktu</th>
                  <th className="py-3 px-3 font-medium">Pengguna</th>
                  <th className="py-3 px-3 font-medium">Aksi</th>
                  <th className="py-3 px-4 font-medium">Ringkasan Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">Belum ada catatan aktivitas.</td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="align-top">
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-600">
                        {formatTimestamp(log.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-medium text-slate-900">{log.actorName}</p>
                        <p className="text-[11px] text-slate-500">{ROLE_LABELS[log.actorRole]}</p>
                      </td>
                      <td className="py-2.5 px-3 uppercase text-[11px] font-medium text-slate-700">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">
                        <p>{log.summary}</p>
                        {log.details && <p className="text-[11px] text-slate-500 mt-0.5">{log.details}</p>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'backup' && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Cadangan (Backup) Database Sekolah</h3>
            <p className="text-xs text-slate-600 mt-1 max-w-xl leading-relaxed">
              Unduh seluruh data identitas sekolah, tahun ajaran, kelas, mata pelajaran, guru, siswa,
              jadwal, jurnal mengajar, dan catatan absensi dalam satu berkas JSON terstruktur untuk arsip.
            </p>
          </div>
          <button
            type="button"
            disabled={backingUp}
            onClick={() => void handleDownloadBackup()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            {backingUp ? 'Menyiapkan Backup...' : 'Unduh Backup JSON'}
          </button>
        </div>
      )}
    </div>
  );
}
