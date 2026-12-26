import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BookOpen, Database, Plus, Users } from 'lucide-react';
import type {
  AttendanceRecord,
  Journal,
  SchoolClass,
  Student,
  Subject,
  Teacher,
  UserRole,
} from '../types';
import { calcAttendancePercentage, formatDateId, JOURNAL_STATUS_LABELS } from '../utils/format';

interface DashboardViewProps {
  role: UserRole;
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: Teacher[];
  students: Student[];
  journals: Journal[];
  attendanceRecords: AttendanceRecord[];
  seeding: boolean;
  onSeedDemoData: () => void;
  onNewJournal: () => void;
  onNavigate: (tab: string) => void;
}

export function DashboardView({
  role,
  classes,
  subjects,
  teachers,
  students,
  journals,
  attendanceRecords,
  seeding,
  onSeedDemoData,
  onNewJournal,
  onNavigate,
}: DashboardViewProps) {
  const canWrite = role === 'admin' || role === 'guru' || role === 'wali_kelas';
  const activeStudents = useMemo(() => students.filter((s) => s.status === 'aktif'), [students]);

  const metrics = useMemo(() => {
    let totalPresent = 0;
    let totalLate = 0;
    let totalDisp = 0;
    let totalEligible = 0;
    let religionSessions = 0;

    for (const j of journals) {
      totalPresent += j.presentCount;
      totalLate += j.lateCount;
      totalDisp += j.dispensationCount;
      totalEligible += j.eligibleStudentCount;
      if (j.isReligionSubject) religionSessions++;
    }

    const avgPct = calcAttendancePercentage(totalPresent, totalLate, totalDisp, totalEligible);
    const doneSessions = journals.filter((j) => j.status === 'terlaksana').length;

    return {
      totalSessions: journals.length,
      doneSessions,
      religionSessions,
      avgPct,
      totalActiveStudents: activeStudents.length,
    };
  }, [journals, activeStudents]);

  const chartByClass = useMemo(() => {
    const map = new Map<string, { name: string; hadir: number; total: number; pertemuan: number }>();
    for (const c of classes) {
      map.set(c.id, { name: c.name, hadir: 0, total: 0, pertemuan: 0 });
    }
    for (const j of journals) {
      const cur = map.get(j.classId) || { name: j.className, hadir: 0, total: 0, pertemuan: 0 };
      cur.hadir += j.presentCount + j.lateCount + j.dispensationCount;
      cur.total += j.eligibleStudentCount;
      cur.pertemuan += 1;
      map.set(j.classId, cur);
    }
    return Array.from(map.values()).map((v) => ({
      name: v.name,
      kehadiran: v.total > 0 ? Math.round((v.hadir / v.total) * 1000) / 10 : 0,
      pertemuan: v.pertemuan,
    }));
  }, [classes, journals]);

  const topAlphaStudents = useMemo(() => {
    const map = new Map<string, { studentId: string; name: string; className: string; religion: string; alpha: number; sick: number; permit: number }>();
    for (const rec of attendanceRecords) {
      if (rec.status !== 'A' && rec.status !== 'S' && rec.status !== 'I') continue;
      const cur = map.get(rec.studentId) || {
        studentId: rec.studentId,
        name: rec.studentName,
        className: rec.className,
        religion: rec.religion,
        alpha: 0,
        sick: 0,
        permit: 0,
      };
      if (rec.status === 'A') cur.alpha++;
      else if (rec.status === 'S') cur.sick++;
      else if (rec.status === 'I') cur.permit++;
      map.set(rec.studentId, cur);
    }
    return Array.from(map.values())
      .filter((x) => x.alpha > 0)
      .sort((a, b) => b.alpha - a.alpha)
      .slice(0, 6);
  }, [attendanceRecords]);

  const teacherJournalCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of journals) {
      counts.set(j.teacherName, (counts.get(j.teacherName) ?? 0) + 1);
    }
    const items = teachers
      .filter((t) => t.roleLabel !== 'kepala_sekolah')
      .map((t) => ({
        id: t.id,
        name: t.name,
        subjects: t.subjectNames,
        count: counts.get(t.name) ?? 0,
      }));
    return items.sort((a, b) => b.count - a.count).slice(0, 6);
  }, [teachers, journals]);

  const religionSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of activeStudents) {
      counts.set(s.religion, (counts.get(s.religion) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeStudents]);

  const isEmptyDatabase = classes.length === 0 && students.length === 0 && journals.length === 0;

  return (
    <div className="space-y-6">
      {/* Empty database onboarding prompt for Admin */}
      {isEmptyDatabase && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-[#0f2d52] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Database Sekolah Masih Kosong
              </h2>
              <p className="text-xs text-slate-600 mt-1 max-w-xl leading-relaxed">
                Anda dapat mengimpor data siswa, guru, dan mata pelajaran melalui menu Data Master,
                atau memuat data awal contoh SMA NEGERI 14 KOTA TIDORE KEPULAUAN (termasuk siswa
                multi-agama dan contoh jurnal Pendidikan Agama Islam &amp; Kristen).
              </p>
            </div>
          </div>
          {role === 'admin' && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedDemoData}
              className="px-4 py-2.5 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {seeding ? 'Memuat Data...' : 'Muat Data Awal Sekolah'}
            </button>
          )}
        </div>
      )}

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Pertemuan Tercatat</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums font-mono">
            {metrics.totalSessions}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.doneSessions} terlaksana penuh · {metrics.religionSessions} mapel agama
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Rata-rata Kehadiran</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums font-mono">
            {metrics.avgPct.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Dihitung dari siswa sesuai aturan mapel
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Siswa Aktif Terdaftar</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums font-mono">
            {metrics.totalActiveStudents}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {classes.length} rombel · {teachers.length} guru
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Mata Pelajaran Terdaftar</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums font-mono">
            {subjects.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {subjects.filter((s) => s.category === 'agama').length} mapel agama terkonfigurasi
          </p>
        </div>
      </div>

      {/* Main Chart + Religion Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Persentase Kehadiran per Kelas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekap otomatis gabungan mapel umum dan mapel agama
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={onNewJournal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Jurnal
              </button>
            )}
          </div>

          {chartByClass.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-slate-500">
              Belum ada data kelas atau pertemuan untuk ditampilkan.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartByClass} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} unit="%" />
                  <Tooltip
                    formatter={(val) => [`${val}%`, 'Kehadiran']}
                    contentStyle={{ borderRadius: 8, borderColor: '#cbd5e1', fontSize: 12 }}
                  />
                  <Bar dataKey="kehadiran" fill="#0f2d52" radius={[6, 6, 0, 0]} maxBarSize={52} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center gap-2 mb-1">
            <Users className="w-4 h-4 text-[#0f2d52]" />
            <h2 className="text-sm font-semibold text-slate-900">Komposisi Agama Siswa</h2>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Dasar filter otomatis absensi mata pelajaran agama
          </p>

          {religionSummary.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 py-8">
              Belum ada data siswa aktif.
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {religionSummary.map(([religion, count]) => {
                const pct = activeStudents.length > 0 ? Math.round((count / activeStudents.length) * 100) : 0;
                return (
                  <div key={religion}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800">{religion}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {count} siswa · {pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-[#0f2d52] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Alpha Alerts (+ Teacher Journal Completion only for Admin / Kepala Sekolah) */}
      <div className={`grid grid-cols-1 ${role === 'admin' || role === 'kepala_sekolah' ? 'lg:grid-cols-2' : ''} gap-5`}>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <h2 className="text-sm font-semibold text-slate-900">Siswa dengan Alpha Tertinggi</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-[#0f2d52] hover:underline cursor-pointer"
            >
              Lihat Rekap
            </button>
          </div>
          {topAlphaStudents.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Tidak ada catatan ketidakhadiran tanpa keterangan (Alpha).
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Nama Siswa</th>
                    <th className="py-2 px-2 font-medium">Kelas</th>
                    <th className="py-2 px-2 font-medium text-right">Alpha</th>
                    <th className="py-2 pl-2 font-medium text-right">S/I</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topAlphaStudents.map((st) => (
                    <tr key={st.studentId}>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-slate-900">{st.name}</p>
                        <p className="text-[11px] text-slate-500">{st.religion}</p>
                      </td>
                      <td className="py-2.5 px-2 text-slate-700 whitespace-nowrap">{st.className}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-rose-700">
                        {st.alpha}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-slate-600">
                        {st.sick}/{st.permit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {(role === 'admin' || role === 'kepala_sekolah') && (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#0f2d52]" />
                <h2 className="text-sm font-semibold text-slate-900">Status Pengisian Jurnal Guru</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('journals')}
                className="text-xs font-medium text-[#0f2d52] hover:underline cursor-pointer"
              >
                Semua Jurnal
              </button>
            </div>
            {teacherJournalCounts.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">Belum ada data guru terdaftar.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Nama Guru</th>
                      <th className="py-2 px-2 font-medium">Pengampu</th>
                      <th className="py-2 pl-2 font-medium text-right">Jurnal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teacherJournalCounts.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 pr-3 font-medium text-slate-900">{t.name}</td>
                        <td className="py-2.5 px-2 text-slate-600 truncate max-w-[180px]">{t.subjects || '-'}</td>
                        <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-medium text-slate-900">
                          {t.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Recent Journals */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Pertemuan Jurnal Terbaru</h2>
          <button
            type="button"
            onClick={() => onNavigate('journals')}
            className="text-xs font-medium text-[#0f2d52] hover:underline cursor-pointer"
          >
            Buka Riwayat Lengkap
          </button>
        </div>
        {journals.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            Belum ada jurnal mengajar yang dicatat.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Tanggal</th>
                  <th className="py-2 px-2 font-medium">Kelas · Mapel</th>
                  <th className="py-2 px-2 font-medium">Materi Pokok</th>
                  <th className="py-2 px-2 font-medium text-right">H/S/I/A</th>
                  <th className="py-2 pl-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {journals.slice(0, 5).map((j) => (
                  <tr key={j.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 whitespace-nowrap text-slate-700 font-mono tabular-nums">
                      {formatDateId(j.date)}
                      <div className="text-[11px] text-slate-500 font-sans">{j.periodLabel}</div>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <p className="font-medium text-slate-900">{j.subjectName}</p>
                      <p className="text-[11px] text-slate-500">
                        {j.className}
                        {j.isReligionSubject && j.religionTarget ? ` · Agama ${j.religionTarget}` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 text-slate-700 max-w-xs truncate">{j.topic}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-800">
                      {j.presentCount}/{j.sickCount}/{j.permitCount}/{j.absentCount}
                      {j.excludedStudentCount > 0 && (
                        <div className="text-[10px] text-slate-500 font-sans">
                          {j.excludedStudentCount} agama lain
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap text-slate-700">
                      {JOURNAL_STATUS_LABELS[j.status]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
