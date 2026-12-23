import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import type {
  AttendanceRecord,
  Journal,
  SchoolClass,
  SchoolLogos,
  SchoolSettings,
  Student,
  Subject,
  Teacher,
} from '../types';
import {
  calcAttendancePercentage,
  formatDateId,
  JOURNAL_STATUS_LABELS,
  todayIso,
} from '../utils/format';
import { getSubjectReligionRule } from '../utils/religion';
import { downloadWorkbook } from '../utils/xlsxHelper';
import { Letterhead, SignatureBlock } from './Letterhead';

type ReportType = 'journal_list' | 'attendance_subject' | 'student_recap' | 'single_journal';

interface ReportsPrintViewProps {
  settings: SchoolSettings;
  logos: SchoolLogos;
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: Teacher[];
  students: Student[];
  journals: Journal[];
  attendanceRecords: AttendanceRecord[];
  initialSingleJournal?: Journal | null;
  onClearSingleJournal?: () => void;
}

export function ReportsPrintView({
  settings,
  logos,
  classes,
  subjects,
  teachers,
  students,
  journals,
  attendanceRecords,
  initialSingleJournal,
  onClearSingleJournal,
}: ReportsPrintViewProps) {
  const [reportType, setReportType] = useState<ReportType>(
    initialSingleJournal ? 'single_journal' : 'journal_list'
  );
  const [selectedJournalId, setSelectedJournalId] = useState(
    initialSingleJournal?.id || journals[0]?.id || ''
  );
  const [classFilter, setClassFilter] = useState(classes[0]?.id || '');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [periodMode, setPeriodMode] = useState<'all' | 'daily' | 'monthly' | 'range'>('all');
  const [dateFrom, setDateFrom] = useState(todayIso().slice(0, 8) + '01');
  const [dateTo, setDateTo] = useState(todayIso());
  const [monthValue, setMonthValue] = useState(todayIso().slice(0, 7));
  const [paperSize, setPaperSize] = useState<'A4' | 'F4'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [printDate, setPrintDate] = useState(todayIso());
  const [signTeacherId, setSignTeacherId] = useState('');

  const activeDateCheck = (d: string): boolean => {
    if (periodMode === 'all') return true;
    if (periodMode === 'daily') return d === dateTo;
    if (periodMode === 'monthly') return d.startsWith(monthValue);
    return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
  };

  const selectedClassObj = useMemo(
    () => classes.find((c) => c.id === classFilter) || null,
    [classes, classFilter]
  );

  const selectedSubjectObj = useMemo(
    () => subjects.find((s) => s.id === subjectFilter) || null,
    [subjects, subjectFilter]
  );

  const selectedJournalObj = useMemo(
    () => journals.find((j) => j.id === selectedJournalId) || initialSingleJournal || null,
    [journals, selectedJournalId, initialSingleJournal]
  );

  const signTeacher = useMemo(
    () => teachers.find((t) => t.id === signTeacherId) || null,
    [teachers, signTeacherId]
  );

  const filteredJournals = useMemo(() => {
    return journals
      .filter((j) => {
        if (classFilter && j.classId !== classFilter) return false;
        if (subjectFilter && j.subjectId !== subjectFilter) return false;
        return activeDateCheck(j.date);
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.periodStart - b.periodStart);
  }, [journals, classFilter, subjectFilter, periodMode, dateFrom, dateTo, monthValue]);

  const subjectAttendanceRecap = useMemo(() => {
    const rule = getSubjectReligionRule(selectedSubjectObj);
    const matchingRecords = attendanceRecords.filter((r) => {
      if (classFilter && r.classId !== classFilter) return false;
      if (subjectFilter && r.subjectId !== subjectFilter) return false;
      if (!activeDateCheck(r.date)) return false;
      if (rule.isReligionSubject && rule.religionTarget && r.religion !== rule.religionTarget) {
        return false;
      }
      return true;
    });

    const studentPool = students.filter((s) => {
      if (classFilter && s.classId !== classFilter) return false;
      if (s.status !== 'aktif') return false;
      if (rule.isReligionSubject && rule.religionTarget && s.religion !== rule.religionTarget) {
        return false;
      }
      return true;
    });

    const map = new Map<
      string,
      { nis: string; nisn: string; name: string; gender: string; religion: string; H: number; S: number; I: number; A: number; D: number; T: number }
    >();
    for (const s of studentPool) {
      map.set(s.id, {
        nis: s.nis,
        nisn: s.nisn,
        name: s.fullName,
        gender: s.gender,
        religion: s.religion,
        H: 0,
        S: 0,
        I: 0,
        A: 0,
        D: 0,
        T: 0,
      });
    }
    for (const rec of matchingRecords) {
      const cur = map.get(rec.studentId) || {
        nis: rec.nis,
        nisn: rec.nisn,
        name: rec.studentName,
        gender: rec.gender,
        religion: rec.religion,
        H: 0,
        S: 0,
        I: 0,
        A: 0,
        D: 0,
        T: 0,
      };
      cur[rec.status]++;
      map.set(rec.studentId, cur);
    }
    const rows = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'id'));
    const totalClassStudents = students.filter(
      (s) => (!classFilter || s.classId === classFilter) && s.status === 'aktif'
    ).length;

    return {
      rows,
      isReligionSubject: rule.isReligionSubject,
      religionTarget: rule.religionTarget,
      excludedCount: Math.max(0, totalClassStudents - rows.length),
    };
  }, [attendanceRecords, students, classFilter, subjectFilter, selectedSubjectObj, periodMode, dateFrom, dateTo, monthValue]);

  const singleJournalAttendance = useMemo(() => {
    if (!selectedJournalObj) return [];
    return attendanceRecords
      .filter((r) => r.journalId === selectedJournalObj.id)
      .sort((a, b) => a.studentName.localeCompare(b.studentName, 'id'));
  }, [attendanceRecords, selectedJournalObj]);

  const periodSubtitle = useMemo(() => {
    if (periodMode === 'daily') return `Tanggal: ${formatDateId(dateTo)}`;
    if (periodMode === 'monthly') return `Periode Bulan: ${monthValue}`;
    if (periodMode === 'range') return `Periode: ${formatDateId(dateFrom)} s.d. ${formatDateId(dateTo)}`;
    return `Tahun Ajaran ${settings.activeAcademicYear} · Semester ${settings.activeSemester}`;
  }, [periodMode, dateFrom, dateTo, monthValue, settings]);

  const handleExport = (fmt: 'xlsx' | 'csv') => {
    if (reportType === 'journal_list') {
      downloadWorkbook(
        [
          {
            name: 'Jurnal_Kelas',
            rows: filteredJournals.map((j, i) => ({
              No: i + 1,
              Tanggal: j.date,
              Jam: j.periodLabel,
              Kelas: j.className,
              'Mata Pelajaran': j.subjectName,
              'Filter Agama': j.isReligionSubject ? j.religionTarget : 'Semua',
              Guru: j.teacherName,
              Materi: j.topic,
              Metode: j.method,
              Tugas: j.homework,
              Hadir: j.presentCount,
              Sakit: j.sickCount,
              Izin: j.permitCount,
              Alpha: j.absentCount,
              Dispensasi: j.dispensationCount,
              Terlambat: j.lateCount,
              Dikecualikan: j.excludedStudentCount,
              Status: JOURNAL_STATUS_LABELS[j.status],
            })),
          },
        ],
        `rekap_jurnal_sman14_tidore.${fmt}`,
        fmt
      );
      return;
    }

    if (reportType === 'single_journal' && selectedJournalObj) {
      downloadWorkbook(
        [
          {
            name: 'Absensi_Pertemuan',
            rows: singleJournalAttendance.map((r, i) => ({
              No: i + 1,
              NIS: r.nis,
              NISN: r.nisn,
              'Nama Siswa': r.studentName,
              JK: r.gender,
              Agama: r.religion,
              Status: r.status,
              Keterangan: r.note,
            })),
          },
        ],
        `absensi_${selectedJournalObj.date}_${selectedJournalObj.className.replace(/\s+/g, '_')}.${fmt}`,
        fmt
      );
      return;
    }

    downloadWorkbook(
      [
        {
          name: 'Rekap_Absensi',
          rows: subjectAttendanceRecap.rows.map((r, i) => {
            const total = r.H + r.S + r.I + r.A + r.D + r.T;
            return {
              No: i + 1,
              NIS: r.nis,
              NISN: r.nisn,
              'Nama Lengkap': r.name,
              JK: r.gender,
              Agama: r.religion,
              Hadir: r.H,
              Sakit: r.S,
              Izin: r.I,
              Alpha: r.A,
              Dispensasi: r.D,
              Terlambat: r.T,
              'Total Pertemuan': total,
              'Persentase (%)': calcAttendancePercentage(r.H, r.T, r.D, total),
            };
          }),
        },
      ],
      `rekap_absensi_siswa_sman14_tidore.${fmt}`,
      fmt
    );
  };

  // Dynamic CSS @page size (F4 = 215mm x 330mm Indonesian Folio)
  const pageSizeCss =
    paperSize === 'F4'
      ? orientation === 'landscape'
        ? '330mm 215mm'
        : '215mm 330mm'
      : `A4 ${orientation}`;

  const docTitle =
    reportType === 'journal_list'
      ? 'REKAPITULASI JURNAL MENGAJAR KELAS'
      : reportType === 'attendance_subject'
        ? `REKAPITULASI ABSENSI ${selectedSubjectObj ? selectedSubjectObj.name.toUpperCase() : 'MATA PELAJARAN'}`
        : reportType === 'student_recap'
          ? 'REKAPITULASI KEHADIRAN SISWA'
          : 'BERITA ACARA JURNAL & ABSENSI PERTEMUAN';

  const resolvedTeacherName =
    reportType === 'single_journal' && selectedJournalObj
      ? selectedJournalObj.teacherName
      : signTeacher?.name || selectedClassObj?.homeroomTeacherName || '.................................';

  const resolvedTeacherNip =
    reportType === 'single_journal' && selectedJournalObj
      ? selectedJournalObj.teacherNip || ''
      : signTeacher?.nip || '';

  return (
    <div className="space-y-5">
      <style>{`@media print { @page { size: ${pageSizeCss}; margin: 12mm 14mm; } }`}</style>

      {/* Non-printing controls toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'journal_list', label: 'Jurnal Kelas' },
              { id: 'attendance_subject', label: 'Absensi per Mapel' },
              { id: 'student_recap', label: 'Rekap Siswa' },
              { id: 'single_journal', label: 'Lembar Pertemuan' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setReportType(item.id as ReportType);
                  if (item.id !== 'single_journal' && onClearSingleJournal) {
                    onClearSingleJournal();
                  }
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  reportType === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak / Simpan PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {reportType === 'single_journal' ? (
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-600 mb-1">Pilih Pertemuan Jurnal</label>
              <select
                value={selectedJournalId}
                onChange={(e) => setSelectedJournalId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                {journals.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.date} · {j.className} · {j.subjectName}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Kelas</label>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Semua Kelas</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Mata Pelajaran</label>
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Semua Mata Pelajaran</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.category === 'agama' && s.religionTarget ? ` (${s.religionTarget})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Periode Rekap</label>
                <select
                  value={periodMode}
                  onChange={(e) => setPeriodMode(e.target.value as typeof periodMode)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="all">Semester Aktif (Semua)</option>
                  <option value="daily">Harian</option>
                  <option value="monthly">Bulanan</option>
                  <option value="range">Rentang Tanggal</option>
                </select>
              </div>
              {periodMode === 'monthly' && (
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Pilih Bulan</label>
                  <input
                    type="month"
                    value={monthValue}
                    onChange={(e) => setMonthValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              )}
              {periodMode === 'daily' && (
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Pilih Tanggal</label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              )}
              {periodMode === 'range' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Dari</label>
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      className="w-full px-2 py-2 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Sampai</label>
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="w-full px-2 py-2 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-600 mb-1">Ukuran Kertas</label>
            <select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as 'A4' | 'F4')}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="F4">F4 / Folio (215 × 330 mm)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Orientasi</label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="landscape">Landscape (Mendatar)</option>
              <option value="portrait">Portrait (Tegak)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Tanggal Cetak</label>
            <input
              type="date"
              value={printDate}
              onChange={(e) => setPrintDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Guru Penandatangan</label>
            <select
              value={signTeacherId}
              onChange={(e) => setSignTeacherId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="">Otomatis (Guru / Wali Kelas)</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Live Printable Official Letterhead Document Preview */}
      <div className="print-root bg-white border border-slate-200 rounded-xl p-6 sm:p-10 shadow-sm overflow-x-auto">
        <div className={orientation === 'landscape' ? 'min-w-[820px]' : 'min-w-[640px]'}>
          <Letterhead
            settings={settings}
            logos={logos}
            documentTitle={docTitle}
            documentSubtitle={`${selectedClassObj ? `Kelas: ${selectedClassObj.name} · ` : ''}${periodSubtitle}`}
          />

          {/* Report Body */}
          {reportType === 'journal_list' && (
            <table className="print-table w-full text-[9.5pt] text-left">
              <thead>
                <tr>
                  <th className="w-8 text-center">No</th>
                  <th>Tanggal / Jam</th>
                  <th>Kelas</th>
                  <th>Mata Pelajaran</th>
                  <th>Materi / Topik Pokok</th>
                  <th>Metode &amp; Tugas</th>
                  <th>Guru</th>
                  <th className="text-center">H/S/I/A</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredJournals.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-6 text-slate-600">
                      Tidak ada catatan jurnal untuk filter periode ini.
                    </td>
                  </tr>
                ) : (
                  filteredJournals.map((j, idx) => (
                    <tr key={j.id}>
                      <td className="text-center tabular-nums">{idx + 1}</td>
                      <td className="whitespace-nowrap tabular-nums">
                        {formatDateId(j.date)}
                        <div className="text-[8.5pt]">{j.periodLabel}</div>
                      </td>
                      <td className="whitespace-nowrap">{j.className}</td>
                      <td>
                        {j.subjectName}
                        {j.isReligionSubject && j.religionTarget && (
                          <div className="text-[8pt]">
                            (Khusus {j.religionTarget} · {j.excludedStudentCount} dikecualikan)
                          </div>
                        )}
                      </td>
                      <td>
                        {j.topic}
                        {j.notes && <div className="text-[8pt] text-slate-700">Catatan: {j.notes}</div>}
                      </td>
                      <td>
                        {j.method || '-'}
                        {j.homework && <div className="text-[8pt]">PR: {j.homework}</div>}
                      </td>
                      <td>{j.teacherName}</td>
                      <td className="text-center whitespace-nowrap font-mono tabular-nums">
                        {j.presentCount}/{j.sickCount}/{j.permitCount}/{j.absentCount}
                      </td>
                      <td className="whitespace-nowrap">{JOURNAL_STATUS_LABELS[j.status]}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {(reportType === 'attendance_subject' || reportType === 'student_recap') && (
            <>
              {subjectAttendanceRecap.isReligionSubject && (
                <p className="text-[9.5pt] mb-3">
                  <strong>Catatan Aturan Mapel Agama:</strong> Daftar ini otomatis difilter khusus
                  siswa beragama <strong>{subjectAttendanceRecap.religionTarget}</strong>. Sebanyak{' '}
                  <strong>{subjectAttendanceRecap.excludedCount}</strong> siswa beragama lain di
                  kelas ini dikecualikan.
                </p>
              )}
              <table className="print-table w-full text-[9.5pt] text-left">
                <thead>
                  <tr>
                    <th className="w-8 text-center">No</th>
                    <th>NIS / NISN</th>
                    <th>Nama Lengkap Siswa</th>
                    <th className="text-center w-10">JK</th>
                    <th>Agama</th>
                    <th className="text-center w-10">H</th>
                    <th className="text-center w-10">S</th>
                    <th className="text-center w-10">I</th>
                    <th className="text-center w-10">A</th>
                    <th className="text-center w-10">D</th>
                    <th className="text-center w-10">T</th>
                    <th className="text-right w-16">% Hadir</th>
                  </tr>
                </thead>
                <tbody>
                  {subjectAttendanceRecap.rows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="text-center py-6 text-slate-600">
                        Tidak ada data siswa atau absensi pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    subjectAttendanceRecap.rows.map((r, idx) => {
                      const total = r.H + r.S + r.I + r.A + r.D + r.T;
                      const pct = calcAttendancePercentage(r.H, r.T, r.D, total);
                      return (
                        <tr key={`${r.nis}-${idx}`}>
                          <td className="text-center tabular-nums">{idx + 1}</td>
                          <td className="font-mono tabular-nums whitespace-nowrap text-[8.5pt]">
                            {r.nis} / {r.nisn}
                          </td>
                          <td>{r.name}</td>
                          <td className="text-center">{r.gender}</td>
                          <td>{r.religion}</td>
                          <td className="text-center tabular-nums">{r.H}</td>
                          <td className="text-center tabular-nums">{r.S}</td>
                          <td className="text-center tabular-nums">{r.I}</td>
                          <td className="text-center tabular-nums font-bold">{r.A}</td>
                          <td className="text-center tabular-nums">{r.D}</td>
                          <td className="text-center tabular-nums">{r.T}</td>
                          <td className="text-right tabular-nums font-mono">{pct.toFixed(1)}%</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              <p className="text-[8.5pt] mt-2 text-slate-700">
                Keterangan: H = Hadir · S = Sakit · I = Izin · A = Alpha · D = Dispensasi · T = Terlambat
              </p>
            </>
          )}

          {reportType === 'single_journal' && selectedJournalObj && (
            <div className="space-y-4">
              <table className="w-full text-[9.5pt] border-collapse">
                <tbody>
                  <tr>
                    <td className="py-1 w-40 font-bold">Tanggal / Jam Ke-</td>
                    <td className="py-1">: {formatDateId(selectedJournalObj.date)} ({selectedJournalObj.periodLabel})</td>
                    <td className="py-1 w-40 font-bold">Kelas / Rombel</td>
                    <td className="py-1">: {selectedJournalObj.className}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-bold">Mata Pelajaran</td>
                    <td className="py-1">
                      : {selectedJournalObj.subjectName}
                      {selectedJournalObj.isReligionSubject && selectedJournalObj.religionTarget
                        ? ` (Agama ${selectedJournalObj.religionTarget})`
                        : ''}
                    </td>
                    <td className="py-1 font-bold">Guru Pengajar</td>
                    <td className="py-1">: {selectedJournalObj.teacherName}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-bold">Materi / Topik Pokok</td>
                    <td colSpan={3} className="py-1">: {selectedJournalObj.topic}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-bold">Metode Pembelajaran</td>
                    <td colSpan={3} className="py-1">: {selectedJournalObj.method || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-bold">Tugas / PR</td>
                    <td colSpan={3} className="py-1">: {selectedJournalObj.homework || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-bold">Catatan Kelas</td>
                    <td colSpan={3} className="py-1">: {selectedJournalObj.notes || '-'}</td>
                  </tr>
                </tbody>
              </table>

              {selectedJournalObj.isReligionSubject && (
                <p className="text-[9pt]">
                  <strong>Filter Mapel Agama:</strong> Menampilkan{' '}
                  {selectedJournalObj.eligibleStudentCount} siswa beragama{' '}
                  {selectedJournalObj.religionTarget} ({selectedJournalObj.excludedStudentCount}{' '}
                  siswa beragama lain dikecualikan).
                </p>
              )}

              <table className="print-table w-full text-[9.5pt] text-left">
                <thead>
                  <tr>
                    <th className="w-8 text-center">No</th>
                    <th>NIS</th>
                    <th>Nama Lengkap Siswa</th>
                    <th className="text-center w-10">JK</th>
                    <th>Agama</th>
                    <th className="text-center w-20">Status</th>
                    <th>Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {singleJournalAttendance.map((r, idx) => (
                    <tr key={r.id}>
                      <td className="text-center tabular-nums">{idx + 1}</td>
                      <td className="font-mono tabular-nums">{r.nis}</td>
                      <td>{r.studentName}</td>
                      <td className="text-center">{r.gender}</td>
                      <td>{r.religion}</td>
                      <td className="text-center font-bold">{r.status}</td>
                      <td>{r.note || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <SignatureBlock
            settings={settings}
            teacherName={resolvedTeacherName}
            teacherNip={resolvedTeacherNip}
            teacherLabel={reportType === 'student_recap' ? 'Wali Kelas' : 'Guru Mata Pelajaran'}
            printDate={printDate}
          />
        </div>
      </div>
    </div>
  );
}
