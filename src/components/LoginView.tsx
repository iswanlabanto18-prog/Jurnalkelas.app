import { useState } from 'react';
import { BookOpenCheck, FileSpreadsheet, Printer, ShieldCheck } from 'lucide-react';
import { DEFAULT_CAMPUS_HERO, DEFAULT_SCHOOL_EMBLEM, DEFAULT_SCHOOL_SETTINGS } from '../types';
import { useAuth } from '../context/AuthContext';

export function LoginView() {
  const { loginWithGoogle, signingIn, authError } = useAuth();
  const [heroFailed, setHeroFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12">
      {/* Left campus editorial panel */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between overflow-hidden bg-[#0f2d52] text-white p-10">
        {!heroFailed && (
          <img
            src={DEFAULT_CAMPUS_HERO}
            alt="Gedung SMA Negeri 14 Kota Tidore Kepulauan"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#091c34]/95 via-[#0f2d52]/65 to-[#0f2d52]/40" />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0">
            {!logoFailed ? (
              <img
                src={DEFAULT_SCHOOL_EMBLEM}
                alt="Logo SMA Negeri 14 Kota Tidore Kepulauan"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <BookOpenCheck className="w-6 h-6 text-[#0f2d52]" />
            )}
          </div>
          <div className="leading-snug">
            <p className="text-sm font-semibold tracking-tight text-white">
              {DEFAULT_SCHOOL_SETTINGS.schoolName}
            </p>
            <p className="text-xs text-slate-200">
              {DEFAULT_SCHOOL_SETTINGS.address}, Kode Pos {DEFAULT_SCHOOL_SETTINGS.postalCode}
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <h1
            className="text-3xl xl:text-4xl font-semibold tracking-tight leading-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            Sistem Jurnal Kelas &amp; Absensi Terpadu Berbasis Agama
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-200">
            Dirancang khusus untuk memudahkan guru mata pelajaran, wali kelas, admin kurikulum,
            dan kepala sekolah dalam pencatatan pertemuan, filter otomatis absensi mata pelajaran
            agama sesuai agama siswa, impor massal Excel/CSV, hingga cetak laporan PDF ber-kop resmi.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-5 border-t border-white/20 pt-6">
            <div>
              <BookOpenCheck className="w-4 h-4 text-amber-300 mb-2" />
              <p className="text-sm font-medium text-white">Filter Agama Otomatis</p>
              <p className="text-xs text-slate-300 mt-1">
                Mapel agama hanya menampilkan siswa sesuai agama masing-masing.
              </p>
            </div>
            <div>
              <FileSpreadsheet className="w-4 h-4 text-amber-300 mb-2" />
              <p className="text-sm font-medium text-white">Impor CSV / Excel</p>
              <p className="text-xs text-slate-300 mt-1">
                Validasi duplikat dan pratinjau baris sebelum disimpan ke database.
              </p>
            </div>
            <div>
              <Printer className="w-4 h-4 text-amber-300 mb-2" />
              <p className="text-sm font-medium text-white">Cetak PDF Kop Resmi</p>
              <p className="text-xs text-slate-300 mt-1">
                Siap cetak A4/F4 lengkap dengan garis kop ganda dan tanda tangan.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-300">
          Kepala Sekolah: {DEFAULT_SCHOOL_SETTINGS.principalName} · NIP {DEFAULT_SCHOOL_SETTINGS.principalNip}
        </div>
      </div>

      {/* Right authentication panel */}
      <div className="lg:col-span-5 flex flex-col justify-center items-center p-6 sm:p-10 lg:p-14 bg-white">
        <div className="w-full max-w-sm">
          <div className="flex lg:hidden items-center gap-3 mb-8 pb-5 border-b border-slate-200">
            <img
              src={DEFAULT_SCHOOL_EMBLEM}
              alt="Logo Sekolah"
              referrerPolicy="no-referrer"
              className="w-11 h-11 object-contain"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {DEFAULT_SCHOOL_SETTINGS.schoolName}
              </p>
              <p className="text-xs text-slate-500">
                Jln. Trans Halmahera · Kode Pos 97852
              </p>
            </div>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Masuk ke Jurnal Kelas
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Gunakan akun Google resmi sekolah atau akun Google yang telah terdaftar untuk
            mengakses sistem sesuai peran Anda.
          </p>

          {authError && (
            <div className="mt-5 p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 leading-relaxed">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void loginWithGoogle()}
            className="mt-6 w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-[#0f2d52] text-white text-sm font-medium hover:bg-[#163d6e] disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f2d52] focus-visible:ring-offset-2"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1H12v2.9h5.35c-.23 1.48-1.64 4.34-5.35 4.34-3.22 0-5.85-2.66-5.85-5.94s2.63-5.94 5.85-5.94c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.68 3.91 14.54 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.19 0 8.63-3.65 8.63-8.79 0-.59-.06-1.04-.14-1.11z"
              />
            </svg>
            {signingIn ? 'Menghubungkan Akun...' : 'Masuk dengan Google'}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200">
            <div className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#0f2d52] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-800">Akses Berbasis Peran</p>
                <p className="mt-1">
                  Admin / Kurikulum · Guru Mata Pelajaran · Wali Kelas · Kepala Sekolah (mode
                  pantau &amp; rekapitulasi).
                </p>
              </div>
            </div>
          </div>

          <p className="mt-8 text-xs text-slate-500">
            Data tersimpan persisten dengan audit log perubahan absensi dan jurnal.
          </p>
        </div>
      </div>
    </div>
  );
}
