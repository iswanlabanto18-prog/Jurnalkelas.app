import { useEffect, useMemo, useState } from 'react';
import { CheckCheck, ChevronDown, ChevronUp, Info, ShieldAlert, X } from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  Journal,
  JournalExecutionStatus,
  SchoolClass,
  SchoolSettings,
  Student,
  Subject,
  Teacher,
} from '../types';
import {
  fetchAttendanceByJournal,
  saveJournalWithAttendance,
  type ActorInfo,
} from '../services/schoolData';
import {
  filterStudentsForSubject,
  RELIGION_BADGE_STYLES,
} from '../utils/religion';
import {
  calcAttendancePercentage,
  formatPeriodLabel,
  STATUS_LABELS,
  STATUS_SHORT_CLASSES,
  todayIso,
} from '../utils/format';

interface JournalFormModalProps {
  mode: 'create' | 'edit' | 'duplicate';
  initialJournal?: Journal | null;
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: Teacher[];
  students: Student[];
  settings: SchoolSettings;
  actor: ActorInfo;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const ATTENDANCE_STATUSES: AttendanceStatus[] = ['H', 'S', 'I', 'A', 'D', 'T'];

export function JournalFormModal({
  mode,
  initialJournal,
  classes,
  subjects,
  teachers,
  students,
  settings,
  actor,
  onClose,
  onSaved,
}: JournalFormModalProps) {
  const [date, setDate] = useState(
    mode === 'edit' && initialJournal ? initialJournal.date : todayIso()
  );
  const [periodStart, setPeriodStart] = useState(initialJournal?.periodStart ?? 1);
  const [periodEnd, setPeriodEnd] = useState(initialJournal?.periodEnd ?? 2);
  const [classId, setClassId] = useState(initialJournal?.classId || classes[0]?.id || '');
  const [subjectId, setSubjectId] = useState(initialJournal?.subjectId || subjects[0]?.id || '');
  const [teacherId, setTeacherId] = useState(initialJournal?.teacherId || '');
  const [teacherName, setTeacherName] = useState(initialJournal?.teacherName || actor.name);
  const [teacherNip, setTeacherNip] = useState(initialJournal?.teacherNip || '');
  const [topic, setTopic] = useState(initialJournal?.topic || '');
  const [method, setMethod] = useState(initialJournal?.method || '');
  const [notes, setNotes] = useState(initialJournal?.notes || '');
  const [homework, setHomework] = useState(initialJournal?.homework || '');
  const [status, setStatus] = useState<JournalExecutionStatus>(
    initialJournal?.status || 'terlaksana'
  );

  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, { status: AttendanceStatus; note: string }>
  >({});
  const [loadingAtt, setLoadingAtt] = useState(mode === 'edit' || mode === 'duplicate');
  const [showExcludedList, setShowExcludedList] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isTeacherRole = actor.role === 'guru' || actor.role === 'wali_kelas';

  useEffect(() => {
    if ((mode === 'edit' || mode === 'duplicate') && initialJournal) {
      let mounted = true;
      const scopeUid = isTeacherRole ? actor.uid : undefined;
      fetchAttendanceByJournal(initialJournal.id, scopeUid)
        .then((records) => {
          if (!mounted) return;
          const next: Record<string, { status: AttendanceStatus; note: string }> = {};
          for (const r of records) {
            next[r.studentId] = { status: r.status, note: r.note || '' };
          }
          setAttendanceMap(next);
        })
        .catch(() => {
          // Ignore and default to Hadir
        })
        .finally(() => {
          if (mounted) setLoadingAtt(false);
        });
      return () => {
        mounted = false;
      };
    }
    setLoadingAtt(false);
  }, [mode, initialJournal]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId) || null,
    [classes, classId]
  );

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === subjectId) || null,
    [subjects, subjectId]
  );

  const studentsInClass = useMemo(
    () => students.filter((s) => s.classId === classId),
    [students, classId]
  );

  // CORE FEATURE: Smart Religion-Based Attendance Filtering
  const filterResult = useMemo(
    () => filterStudentsForSubject(studentsInClass, selectedSubject),
    [studentsInClass, selectedSubject]
  );

  const handleTeacherSelect = (id: string) => {
    setTeacherId(id);
    const t = teachers.find((x) => x.id === id);
    if (t) {
      setTeacherName(t.name);
      setTeacherNip(t.nip || '');
    }
  };

  const getStudentStatus = (studentId: string): AttendanceStatus =>
    attendanceMap[studentId]?.status || 'H';

  const getStudentNote = (studentId: string): string =>
    attendanceMap[studentId]?.note || '';

  const setStudentStatus = (studentId: string, nextStatus: AttendanceStatus) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: { status: nextStatus, note: prev[studentId]?.note || '' },
    }));
  };

  const setStudentNote = (studentId: string, note: string) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: { status: prev[studentId]?.status || 'H', note },
    }));
  };

  const markAllPresent = () => {
    const next: Record<string, { status: AttendanceStatus; note: string }> = { ...attendanceMap };
    for (const s of filterResult.eligible) {
      next[s.id] = { status: 'H', note: next[s.id]?.note || '' };
    }
    setAttendanceMap(next);
  };

  const counts = useMemo(() => {
    const c = { H: 0, S: 0, I: 0, A: 0, D: 0, T: 0 };
    for (const s of filterResult.eligible) {
      const st = attendanceMap[s.id]?.status || 'H';
      c[st]++;
    }
    return c;
  }, [filterResult.eligible, attendanceMap]);

  const pct = calcAttendancePercentage(
    counts.H,
    counts.T,
    counts.D,
    filterResult.eligible.length
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedClass) {
      setErrorMsg('Pilih kelas terlebih dahulu.');
      return;
    }
    if (!selectedSubject) {
      setErrorMsg('Pilih mata pelajaran terlebih dahulu.');
      return;
    }
    if (!topic.trim()) {
      setErrorMsg('Materi / Topik Pokok wajib diisi.');
      return;
    }
    if (periodEnd < periodStart) {
      setErrorMsg('Jam selesai tidak boleh lebih kecil dari jam mulai.');
      return;
    }

    setSaving(true);
    try {
      const entries = filterResult.eligible.map((s) => ({
        studentId: s.id,
        nis: s.nis,
        nisn: s.nisn,
        studentName: s.fullName,
        gender: s.gender,
        religion: s.religion,
        status: (attendanceMap[s.id]?.status || 'H') as AttendanceRecord['status'],
        note: (attendanceMap[s.id]?.note || '').trim(),
      }));

      await saveJournalWithAttendance(
        mode === 'edit' && initialJournal ? initialJournal.id : null,
        {
          date,
          periodStart,
          periodEnd,
          periodLabel: formatPeriodLabel(periodStart, periodEnd),
          classId: selectedClass.id,
          className: selectedClass.name,
          subjectId: selectedSubject.id,
          subjectName: selectedSubject.name,
          isReligionSubject: filterResult.isReligionSubject,
          religionTarget: filterResult.religionTarget,
          teacherId,
          teacherName: teacherName.trim() || actor.name,
          teacherNip: teacherNip.trim(),
          academicYear: settings.activeAcademicYear || '2025/2026',
          semester: settings.activeSemester || 'Genap',
          topic: topic.trim(),
          method: method.trim(),
          notes: notes.trim(),
          homework: homework.trim(),
          status,
          presentCount: counts.H,
          sickCount: counts.S,
          permitCount: counts.I,
          absentCount: counts.A,
          dispensationCount: counts.D,
          lateCount: counts.T,
          eligibleStudentCount: filterResult.eligible.length,
          excludedStudentCount: filterResult.excluded.length,
        },
        entries,
        actor,
        mode === 'edit' && initialJournal ? initialJournal.authorUid : undefined
      );

      onSaved(
        mode === 'edit'
          ? 'Jurnal dan absensi berhasil diperbarui.'
          : mode === 'duplicate'
            ? 'Jurnal berhasil diduplikasi sebagai pertemuan baru.'
            : 'Jurnal mengajar dan absensi berhasil disimpan.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan jurnal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-5">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {mode === 'edit'
                ? 'Edit Jurnal Mengajar & Absensi'
                : mode === 'duplicate'
                  ? 'Duplikasi Jurnal Pertemuan Baru'
                  : 'Input Jurnal Mengajar & Absensi'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tahun Ajaran {settings.activeAcademicYear} · Semester {settings.activeSemester}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form jurnal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section 1: Session Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Jam Mulai</label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  required
                  value={periodStart}
                  onChange={(e) => setPeriodStart(Math.max(1, Math.min(16, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Jam Selesai</label>
                <input
                  type="number"
                  min={periodStart}
                  max={16}
                  required
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(Math.max(periodStart, Math.min(16, Number(e.target.value) || periodStart)))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kelas / Rombel</label>
              <select
                required
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mata Pelajaran</label>
              <select
                required
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.category === 'agama' && s.religionTarget ? ` (${s.religionTarget})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {isTeacherRole ? (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Guru Pengajar (Akun Aktif)
                </label>
                <input
                  type="text"
                  readOnly
                  value={teacherName}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-800 cursor-not-allowed"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Jurnal ini tersimpan pribadi atas nama akun Anda dan hanya dikelola oleh Anda.
                </p>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pilih Guru Pengajar</label>
                  <select
                    value={teacherId}
                    onChange={(e) => handleTeacherSelect(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
                  >
                    <option value="">-- Gunakan Nama Manual / Akun --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama Guru di Cetak</label>
                  <input
                    type="text"
                    required
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
                  />
                </div>
              </>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status Keterlaksanaan</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as JournalExecutionStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
              >
                <option value="terlaksana">Terlaksana</option>
                <option value="sebagian">Sebagian Terlaksana</option>
                <option value="tidak_terlaksana">Tidak Terlaksana</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Materi / Topik Pokok
              </label>
              <textarea
                rows={2}
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Contoh: Memahami Struktur Teks Eksposisi dan Analisis Kaidah Kebahasaan"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Metode Pembelajaran</label>
              <input
                type="text"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                placeholder="Diskusi kelompok, Tanya jawab, PBL..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tugas / PR</label>
              <input
                type="text"
                value={homework}
                onChange={(e) => setHomework(e.target.value)}
                placeholder="Opsional: nomor latihan atau tenggat pengumpulan"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Catatan / Kejadian Kelas
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan keaktifan siswa, kendala sarana, atau kejadian penting selama jam pelajaran"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
              />
            </div>
          </div>

          {/* Section 2: Smart Religion-Aware Attendance */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Daftar Absensi Siswa — {selectedClass?.name || '-'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {filterResult.eligible.length} siswa ditampilkan · Kehadiran{' '}
                  <strong className="text-slate-900">{pct.toFixed(1)}%</strong> · H:{counts.H} S:
                  {counts.S} I:{counts.I} A:{counts.A} D:{counts.D} T:{counts.T}
                </p>
              </div>
              <button
                type="button"
                onClick={markAllPresent}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium hover:bg-emerald-100 cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                <CheckCheck className="w-4 h-4" />
                Tandai Semua Hadir
              </button>
            </div>

            {/* Smart Religion Rule Info Banner */}
            {filterResult.isReligionSubject ? (
              <div className="p-3.5 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-950">
                <div className="flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold">
                      Filter Otomatis Mata Pelajaran Agama Aktif ({filterResult.religionTarget})
                    </p>
                    <p className="mt-1 text-sky-900 leading-relaxed tabular-nums">
                      Menampilkan <strong>{filterResult.eligible.length}</strong> siswa beragama{' '}
                      <strong>{filterResult.religionTarget}</strong> di kelas {selectedClass?.name}.{' '}
                      {filterResult.excluded.length > 0 ? (
                        <>
                          <strong>{filterResult.excluded.length} siswa agama lain dikecualikan</strong>{' '}
                          (
                          {filterResult.excludedBreakdown
                            .map((b) => `${b.count} ${b.religion}`)
                            .join(', ')}
                          ) karena mengikuti mapel agama masing-masing.
                        </>
                      ) : (
                        'Seluruh siswa aktif di kelas ini beragama sesuai mapel tersebut.'
                      )}
                    </p>
                    {filterResult.excluded.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowExcludedList((v) => !v)}
                        className="mt-2 inline-flex items-center gap-1 font-medium text-sky-800 hover:underline cursor-pointer"
                      >
                        {showExcludedList ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" /> Sembunyikan daftar siswa yang
                            dikecualikan
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" /> Lihat{' '}
                            {filterResult.excluded.length} siswa yang dikecualikan
                          </>
                        )}
                      </button>
                    )}
                    {showExcludedList && filterResult.excluded.length > 0 && (
                      <div className="mt-2.5 pt-2.5 border-t border-sky-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px] text-sky-900">
                        {filterResult.excluded.map((ex) => (
                          <div key={ex.id} className="truncate">
                            {ex.fullName} · <span className="font-medium">{ex.religion}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                <Info className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  Mata pelajaran umum: menampilkan <strong>seluruh {filterResult.eligible.length} siswa aktif</strong> di kelas {selectedClass?.name}.
                </span>
              </div>
            )}

            {loadingAtt ? (
              <div className="py-10 text-center text-xs text-slate-500">Memuat daftar absensi...</div>
            ) : filterResult.eligible.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 border border-slate-200 rounded-lg">
                {filterResult.isReligionSubject
                  ? `Tidak ditemukan siswa aktif beragama ${filterResult.religionTarget} di kelas ${selectedClass?.name}.`
                  : `Belum ada siswa aktif di kelas ${selectedClass?.name}.`}
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 font-medium w-10">No</th>
                      <th className="py-2.5 px-3 font-medium">NIS / Nama Siswa</th>
                      <th className="py-2.5 px-3 font-medium whitespace-nowrap">Agama</th>
                      <th className="py-2.5 px-3 font-medium whitespace-nowrap">Status Kehadiran</th>
                      <th className="py-2.5 px-3 font-medium">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filterResult.eligible.map((s, idx) => {
                      const st = getStudentStatus(s.id);
                      const note = getStudentNote(s.id);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-medium text-slate-900">{s.fullName}</p>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {s.nis} · {s.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded border ${RELIGION_BADGE_STYLES[s.religion]}`}
                            >
                              {s.religion}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {ATTENDANCE_STATUSES.map((code) => (
                                <button
                                  key={code}
                                  type="button"
                                  title={STATUS_LABELS[code]}
                                  onClick={() => setStudentStatus(s.id, code)}
                                  className={`w-7 h-7 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                                    st === code
                                      ? STATUS_SHORT_CLASSES[code]
                                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  {code}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 min-w-[160px]">
                            <input
                              type="text"
                              value={note}
                              onChange={(e) => setStudentNote(s.id, e.target.value)}
                              placeholder="Catatan opsional"
                              className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#0f2d52]"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-[11px] text-slate-500">
              Keterangan kode: <strong>H</strong> = Hadir · <strong>S</strong> = Sakit ·{' '}
              <strong>I</strong> = Izin · <strong>A</strong> = Alpha · <strong>D</strong> = Dispensasi ·{' '}
              <strong>T</strong> = Terlambat
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || classes.length === 0 || subjects.length === 0}
            className="px-5 py-2 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] disabled:opacity-50 cursor-pointer"
          >
            {saving
              ? 'Menyimpan...'
              : mode === 'edit'
                ? 'Simpan Perubahan'
                : 'Simpan Jurnal & Absensi'}
          </button>
        </div>
      </form>
    </div>
  );
}
