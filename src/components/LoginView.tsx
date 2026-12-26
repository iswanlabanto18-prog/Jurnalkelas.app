import { useState } from 'react';
import { BookOpenCheck, FileSpreadsheet, Printer, ShieldCheck } from 'lucide-react';
import {
  DEFAULT_CAMPUS_HERO,
  DEFAULT_PROVINCE_LOGO,
  DEFAULT_SCHOOL_EMBLEM,
  DEFAULT_SCHOOL_SETTINGS,
} from '../types';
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
            Setiap guru masuk menggunakan akun Google masing-masing untuk mengelola jurnal
            mengajar dan absensi pribadinya, sementara admin kurikulum dan kepala sekolah
            memantau rekapitulasi serta mencetak laporan PDF ber-kop resmi.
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
          {/* Official school & province logos */}
          <div className="flex items-center justify-center gap-4 mb-6">
            <img
              src={DEFAULT_PROVINCE_LOGO}
              alt="Logo Provinsi Maluku Utara"
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-contain"
            />
            <div className="h-9 w-px bg-slate-200" aria-hidden="true" />
            <img
              src={DEFAULT_SCHOOL_EMBLEM}
              alt="Logo SMA Negeri 14 Kota Tidore Kepulauan"
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-contain"
            />
          </div>

          <div className="text-center mb-7">
            <p className="text-xs font-medium text-slate-500">
              {DEFAULT_SCHOOL_SETTINGS.schoolName}
            </p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
              Masuk ke Jurnal Kelas
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Masuk menggunakan akun Google pribadi atau akun sekolah Anda untuk mulai mencatat
              jurnal mengajar dan absensi kelas.
            </p>
          </div>

          {authError && (
            <div className="mb-5 p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 leading-relaxed">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void loginWithGoogle()}
            className="w-full flex items-center justify-center gap-3 px-4 py-3.5 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm font-semibold shadow-sm hover:bg-slate-50 hover:border-slate-400 disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f2d52] focus-visible:ring-offset-2"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
            {signingIn ? 'Menghubungkan ke Google...' : 'Masuk dengan Akun Google'}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#0f2d52] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-800">Privasi &amp; Hak Akses Terpisah</p>
                <p className="mt-1">
                  Setiap guru hanya dapat melihat dan mengelola jurnal pribadinya. Anda dapat
                  keluar kapan saja melalui tombol <strong>Keluar</strong> di header atau sidebar.
                </p>
              </div>
            </div>
          </div>

          <p className="mt-6 text-center text-[11px] text-slate-500">
            {DEFAULT_SCHOOL_SETTINGS.address}, Kode Pos {DEFAULT_SCHOOL_SETTINGS.postalCode}
          </p>
        </div>
      </div>
    </div>
  );
}
