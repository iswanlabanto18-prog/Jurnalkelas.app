import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, generateId, makeSafeId } from '../firebase';
import type {
  Religion,
  Schedule,
  SchoolClass,
  Student,
  Subject,
  SubjectCategory,
  Teacher,
  UserRole,
} from '../types';
import { logAudit, type ActorInfo } from '../services/schoolData';
import { detectReligionSubjectFromName, normalizeReligion } from '../utils/religion';
import {
  downloadScheduleTemplate,
  downloadStudentTemplate,
  downloadSubjectTemplate,
  downloadTeacherTemplate,
  getColumnValue,
  parseSpreadsheetFile,
} from '../utils/xlsxHelper';

export type ImportKind = 'students' | 'teachers' | 'subjects' | 'schedules';

interface PreviewRow {
  rowNum: number;
  valid: boolean;
  errors: string[];
  display: Record<string, string>;
  payload: Record<string, unknown>;
  createClassName?: string;
}

interface BulkImportModalProps {
  kind: ImportKind;
  existingClasses: SchoolClass[];
  existingStudents: Student[];
  existingTeachers: Teacher[];
  existingSubjects: Subject[];
  activeAcademicYearId: string;
  actor: ActorInfo;
  onClose: () => void;
  onSuccess: (summary: string) => void;
}

const KIND_LABELS: Record<ImportKind, { title: string; subtitle: string; cols: string[] }> = {
  students: {
    title: 'Impor Massal Data Siswa',
    subtitle: 'Unggah berkas CSV atau Excel (.xlsx) berisi NIS, NISN, Nama Lengkap, Jenis Kelamin, Kelas, dan Agama.',
    cols: ['NIS', 'NISN', 'Nama Lengkap', 'JK', 'Kelas', 'Agama'],
  },
  teachers: {
    title: 'Impor Massal Data Guru',
    subtitle: 'Unggah daftar guru lengkap dengan NIP, Nama Lengkap, Jenis Kelamin, Peran, dan Mata Pelajaran.',
    cols: ['NIP', 'Nama Lengkap', 'JK', 'Peran', 'Mata Pelajaran'],
  },
  subjects: {
    title: 'Impor Massal Mata Pelajaran',
    subtitle: 'Tentukan kategori (umum/agama/peminatan/muatan_lokal) serta Target Agama untuk filter absensi otomatis.',
    cols: ['Kode', 'Nama Mapel', 'Kategori', 'Target Agama', 'Jam/Mg'],
  },
  schedules: {
    title: 'Impor Massal Jadwal Mengajar',
    subtitle: 'Unggah jadwal rombel mingguan berdasarkan Hari, Jam Mulai–Selesai, Kelas, Mapel, dan Guru.',
    cols: ['Hari', 'Jam', 'Kelas', 'Mapel', 'Guru', 'Ruang'],
  },
};

export function BulkImportModal({
  kind,
  existingClasses,
  existingStudents,
  existingTeachers,
  existingSubjects,
  activeAcademicYearId,
  actor,
  onClose,
  onSuccess,
}: BulkImportModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState<{ saved: number; failed: number; skipped: number; createdClasses: number } | null>(null);

  const meta = KIND_LABELS[kind];

  const handleDownloadTemplate = (fmt: 'xlsx' | 'csv') => {
    if (kind === 'students') downloadStudentTemplate(fmt);
    else if (kind === 'teachers') downloadTeacherTemplate(fmt);
    else if (kind === 'subjects') downloadSubjectTemplate(fmt);
    else downloadScheduleTemplate(fmt);
  };

  const validateFileRows = (rawRows: Array<Record<string, string>>): PreviewRow[] => {
    const classByName = new Map<string, SchoolClass>();
    for (const c of existingClasses) {
      classByName.set(c.name.trim().toLowerCase(), c);
    }
    const subjectByName = new Map<string, Subject>();
    for (const s of existingSubjects) {
      subjectByName.set(s.name.trim().toLowerCase(), s);
      subjectByName.set(s.code.trim().toLowerCase(), s);
    }
    const teacherByName = new Map<string, Teacher>();
    for (const t of existingTeachers) {
      teacherByName.set(t.name.trim().toLowerCase(), t);
    }

    const existingNis = new Set(existingStudents.map((s) => s.nis.trim().toLowerCase()));
    const existingNisn = new Set(existingStudents.map((s) => s.nisn.trim().toLowerCase()));
    const existingNip = new Set(existingTeachers.filter((t) => t.nip).map((t) => t.nip.trim().toLowerCase()));
    const existingSubjCodes = new Set(existingSubjects.map((s) => s.code.trim().toLowerCase()));

    const seenKeys = new Set<string>();

    return rawRows.map((raw, idx): PreviewRow => {
      const rowNum = idx + 2;
      const errors: string[] = [];

      if (kind === 'students') {
        const nis = getColumnValue(raw, ['nis']);
        const nisn = getColumnValue(raw, ['nisn']);
        const fullName = getColumnValue(raw, ['nama lengkap', 'nama', 'fullname', 'nama siswa']);
        const jkRaw = getColumnValue(raw, ['jenis kelamin', 'jk', 'gender', 'kelamin']).toUpperCase();
        const gender: 'L' | 'P' | null =
          jkRaw === 'L' || jkRaw.startsWith('LAKI') ? 'L' : jkRaw === 'P' || jkRaw.startsWith('PEREM') ? 'P' : null;
        const className = getColumnValue(raw, ['kelas', 'rombel', 'class']);
        const relRaw = getColumnValue(raw, ['agama', 'religion']);
        const religion = normalizeReligion(relRaw);
        const statusRaw = getColumnValue(raw, ['status']).toLowerCase();
        const status: Student['status'] =
          statusRaw === 'pindah' ? 'pindah' : statusRaw === 'lulus' ? 'lulus' : 'aktif';

        if (!nis) errors.push('NIS wajib diisi');
        if (!nisn) errors.push('NISN wajib diisi');
        if (!fullName) errors.push('Nama Lengkap wajib diisi');
        if (!gender) errors.push('Jenis Kelamin harus L atau P');
        if (!className) errors.push('Kelas wajib diisi');
        if (!religion) errors.push(`Agama "${relRaw || '-'}" tidak dikenali`);

        if (nis && existingNis.has(nis.toLowerCase())) errors.push(`NIS ${nis} sudah ada di database`);
        if (nisn && existingNisn.has(nisn.toLowerCase())) errors.push(`NISN ${nisn} sudah ada di database`);
        const fileKey = `stu:${nis.toLowerCase()}|${nisn.toLowerCase()}`;
        if ((nis || nisn) && seenKeys.has(fileKey)) errors.push('Baris duplikat di dalam file');
        seenKeys.add(fileKey);

        const matchedClass = classByName.get(className.trim().toLowerCase());
        const classId = matchedClass?.id || makeSafeId(`kls-${className.toLowerCase()}`);

        return {
          rowNum,
          valid: errors.length === 0,
          errors,
          display: {
            NIS: nis || '-',
            NISN: nisn || '-',
            'Nama Lengkap': fullName || '-',
            JK: gender || jkRaw || '-',
            Kelas: matchedClass ? matchedClass.name : className ? `${className} (baru)` : '-',
            Agama: religion || relRaw || '-',
          },
          createClassName: !matchedClass && className ? className : undefined,
          payload: {
            nis: nis.slice(0, 30),
            nisn: nisn.slice(0, 30),
            fullName: fullName.slice(0, 140),
            gender: gender || 'L',
            classId,
            className: (matchedClass?.name || className).slice(0, 60),
            religion: (religion || 'Islam') as Religion,
            status,
          },
        };
      }

      if (kind === 'teachers') {
        const nip = getColumnValue(raw, ['nip']);
        const name = getColumnValue(raw, ['nama lengkap', 'nama', 'nama guru']);
        const jkRaw = getColumnValue(raw, ['jenis kelamin', 'jk', 'gender']).toUpperCase();
        const gender: 'L' | 'P' | null =
          jkRaw === 'L' || jkRaw.startsWith('LAKI') ? 'L' : jkRaw === 'P' || jkRaw.startsWith('PEREM') ? 'P' : 'L';
        const roleRaw = getColumnValue(raw, ['peran', 'role', 'jabatan']).toLowerCase();
        let roleLabel: UserRole = 'guru';
        if (roleRaw.includes('admin') || roleRaw.includes('kurikulum')) roleLabel = 'admin';
        else if (roleRaw.includes('wali')) roleLabel = 'wali_kelas';
        else if (roleRaw.includes('kepala')) roleLabel = 'kepala_sekolah';
        const subjectNames = getColumnValue(raw, ['mata pelajaran', 'mapel', 'pengampu']);
        const homeroomName = getColumnValue(raw, ['wali kelas', 'rombel']);
        const homeroomClass = homeroomName ? classByName.get(homeroomName.toLowerCase()) : undefined;

        if (!name) errors.push('Nama Lengkap guru wajib diisi');
        if (nip && existingNip.has(nip.toLowerCase())) errors.push(`NIP ${nip} sudah terdaftar`);
        const fileKey = `tch:${(nip || name).toLowerCase()}`;
        if (seenKeys.has(fileKey)) errors.push('Duplikat dalam file');
        seenKeys.add(fileKey);

        return {
          rowNum,
          valid: errors.length === 0,
          errors,
          display: {
            NIP: nip || '-',
            'Nama Lengkap': name || '-',
            JK: gender || 'L',
            Peran: roleLabel,
            'Mata Pelajaran': subjectNames || '-',
          },
          payload: {
            nip: nip.slice(0, 40),
            name: name.slice(0, 140),
            gender: gender || 'L',
            roleLabel,
            subjectNames: subjectNames.slice(0, 240),
            homeroomClassId: homeroomClass?.id || '',
            linkedUid: '',
          },
        };
      }

      if (kind === 'subjects') {
        const code = getColumnValue(raw, ['kode', 'code', 'kode mapel']).toUpperCase();
        const name = getColumnValue(raw, ['nama mata pelajaran', 'nama mapel', 'nama', 'mata pelajaran']);
        const catRaw = getColumnValue(raw, ['kategori', 'category', 'kelompok']).toLowerCase();
        let category: SubjectCategory = 'umum';
        if (catRaw.includes('agama')) category = 'agama';
        else if (catRaw.includes('peminat') || catRaw.includes('pilihan')) category = 'peminatan';
        else if (catRaw.includes('muatan') || catRaw.includes('lokal') || catRaw.includes('mulok')) category = 'muatan_lokal';

        const targetRaw = getColumnValue(raw, ['target agama', 'agama', 'religion']);
        let religionTarget: '' | Religion = targetRaw ? normalizeReligion(targetRaw) || '' : '';
        if (!religionTarget && (category === 'agama' || detectReligionSubjectFromName(name))) {
          religionTarget = detectReligionSubjectFromName(name);
          if (religionTarget) category = 'agama';
        }
        const hoursRaw = getColumnValue(raw, ['jam per minggu', 'jam', 'jp', 'hours']);
        const hoursPerWeek = Math.max(0, Math.min(20, Number(hoursRaw) || 2));

        if (!code) errors.push('Kode mapel wajib diisi');
        if (!name) errors.push('Nama mata pelajaran wajib diisi');
        if (category === 'agama' && !religionTarget) errors.push('Target Agama wajib diisi untuk mapel agama');
        if (code && existingSubjCodes.has(code.toLowerCase())) errors.push(`Kode ${code} sudah ada`);
        const fileKey = `subj:${code.toLowerCase()}`;
        if (code && seenKeys.has(fileKey)) errors.push('Kode duplikat di file');
        seenKeys.add(fileKey);

        return {
          rowNum,
          valid: errors.length === 0,
          errors,
          display: {
            Kode: code || '-',
            'Nama Mapel': name || '-',
            Kategori: category,
            'Target Agama': religionTarget || 'Semua siswa',
            'Jam/Mg': String(hoursPerWeek),
          },
          payload: {
            code: code.slice(0, 30),
            name: name.slice(0, 120),
            category,
            religionTarget,
            hoursPerWeek,
          },
        };
      }

      // Schedules
      const dayRaw = getColumnValue(raw, ['hari', 'day']);
      const validDays: Schedule['day'][] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      const day = validDays.find((d) => d.toLowerCase() === dayRaw.toLowerCase());
      const periodStart = Math.max(1, Math.min(16, Number(getColumnValue(raw, ['jam mulai', 'mulai', 'start'])) || 1));
      const periodEnd = Math.max(periodStart, Math.min(16, Number(getColumnValue(raw, ['jam selesai', 'selesai', 'end'])) || periodStart));
      const className = getColumnValue(raw, ['kelas', 'rombel']);
      const subjectName = getColumnValue(raw, ['mata pelajaran', 'mapel']);
      const teacherName = getColumnValue(raw, ['guru', 'pengajar']);
      const room = getColumnValue(raw, ['ruang', 'ruangan', 'room']);

      const matchedClass = classByName.get(className.toLowerCase());
      const matchedSubject = subjectByName.get(subjectName.toLowerCase());
      const matchedTeacher = teacherByName.get(teacherName.toLowerCase());

      if (!day) errors.push(`Hari "${dayRaw || '-'}" tidak valid`);
      if (!matchedClass) errors.push(`Kelas "${className || '-'}" belum ada`);
      if (!matchedSubject) errors.push(`Mapel "${subjectName || '-'}" belum ada`);
      if (!teacherName) errors.push('Nama guru wajib diisi');

      return {
        rowNum,
        valid: errors.length === 0,
        errors,
        display: {
          Hari: day || dayRaw || '-',
          Jam: `${periodStart}–${periodEnd}`,
          Kelas: matchedClass?.name || className || '-',
          Mapel: matchedSubject?.name || subjectName || '-',
          Guru: teacherName || '-',
          Ruang: room || '-',
        },
        payload: {
          day: day || 'Senin',
          periodStart,
          periodEnd,
          classId: matchedClass?.id || '',
          className: matchedClass?.name || className,
          subjectId: matchedSubject?.id || '',
          subjectName: matchedSubject?.name || subjectName,
          teacherId: matchedTeacher?.id || '',
          teacherName: (matchedTeacher?.name || teacherName).slice(0, 140),
          room: room.slice(0, 60),
          academicYearId: activeAcademicYearId,
        },
      };
    });
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setParseError(null);
    setReport(null);
    setFileName(file.name);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.length === 0) {
        setParseError('File kosong atau tidak memiliki baris data.');
        setRows([]);
        return;
      }
      setRows(validateFileRows(parsed));
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Gagal membaca berkas Excel/CSV.');
      setRows([]);
    }
  };

  const validRows = rows.filter((r) => r.valid);
  const invalidRows = rows.filter((r) => !r.valid);

  const handleCommitImport = async () => {
    if (validRows.length === 0) return;
    setImporting(true);
    let saved = 0;
    let failed = 0;
    let createdClasses = 0;

    try {
      const now = serverTimestamp();

      // Auto-create missing classes when importing students
      const classesToCreate = new Map<string, string>();
      if (kind === 'students') {
        for (const r of validRows) {
          if (r.createClassName) {
            classesToCreate.set(String(r.payload.classId), r.createClassName);
          }
        }
      }

      const ops: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];
      for (const [cid, cname] of classesToCreate.entries()) {
        const gradeLevel = cname.trim().startsWith('XII')
          ? 'XII'
          : cname.trim().startsWith('XI')
            ? 'XI'
            : 'X';
        ops.push({
          col: 'classes',
          id: cid,
          data: {
            name: cname.slice(0, 60),
            gradeLevel,
            major: 'Umum',
            homeroomTeacherId: '',
            homeroomTeacherName: '',
            academicYearId: activeAcademicYearId,
            createdAt: now,
            updatedAt: now,
          },
        });
        createdClasses++;
      }

      for (const r of validRows) {
        const id =
          kind === 'students'
            ? makeSafeId(`stu-${String(r.payload.nis || generateId('s'))}`)
            : kind === 'subjects'
              ? makeSafeId(`mpl-${String(r.payload.code || generateId('m'))}`)
              : kind === 'teachers'
                ? makeSafeId(`guru-${String(r.payload.nip || r.payload.name).slice(0, 40)}`)
                : generateId('sch');
        ops.push({
          col: kind,
          id,
          data: { ...r.payload, createdAt: now, updatedAt: now },
        });
      }

      // Commit in chunks of 350 to stay safely below Firestore 500-op batch limit
      for (let i = 0; i < ops.length; i += 350) {
        const chunk = ops.slice(i, i + 350);
        const batch = writeBatch(db);
        for (const op of chunk) {
          batch.set(doc(db, op.col, op.id), op.data);
        }
        try {
          await batch.commit();
          saved += chunk.filter((c) => c.col === kind).length;
        } catch {
          failed += chunk.filter((c) => c.col === kind).length;
        }
      }

      const summary = `Impor massal ${kind}: ${saved} berhasil, ${invalidRows.length} dilewati (validasi), ${failed} gagal${createdClasses > 0 ? `, ${createdClasses} kelas baru dibuat` : ''}`;
      await logAudit(actor, 'import', kind, summary, fileName || kind);
      setReport({ saved, failed, skipped: invalidRows.length, createdClasses });
      onSuccess(summary);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Gagal menyimpan data impor.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{meta.title}</h2>
            <p className="text-xs text-slate-600 mt-1">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog impor"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Template download + upload zone */}
          <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between p-4 rounded-lg bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-5 h-5 text-[#0f2d52] shrink-0" />
              <div className="text-xs text-slate-700">
                <p className="font-medium text-slate-900">1. Unduh template sesuai format resmi</p>
                <p className="text-slate-500 mt-0.5">
                  Mendukung file <span className="font-mono">.xlsx</span>,{' '}
                  <span className="font-mono">.xls</span>, dan <span className="font-mono">.csv</span>.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleDownloadTemplate('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Template Excel
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTemplate('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Template CSV
              </button>
            </div>
          </div>

          <div
            onClick={() => inputRef.current?.click()}
            className="border border-dashed border-slate-300 rounded-xl p-6 text-center hover:border-[#0f2d52] hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0] || null)}
            />
            <Upload className="w-6 h-6 text-[#0f2d52] mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900">
              {fileName ? `Berkas dipilih: ${fileName}` : '2. Klik untuk memilih berkas CSV atau Excel (.xlsx)'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Semua baris akan divalidasi dan dipratinjau sebelum disimpan ke database.
            </p>
          </div>

          {parseError && (
            <div className="flex items-start gap-2 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {report && (
            <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Laporan Hasil Impor</p>
                <p className="text-xs mt-1 tabular-nums">
                  Berhasil disimpan: <strong>{report.saved}</strong> · Dilewati (validasi error/duplikat):{' '}
                  <strong>{report.skipped}</strong> · Gagal tulis: <strong>{report.failed}</strong>
                  {report.createdClasses > 0 ? ` · Kelas baru otomatis dibuat: ${report.createdClasses}` : ''}
                </p>
              </div>
            </div>
          )}

          {rows.length > 0 && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="text-xs font-medium text-slate-700 tabular-nums">
                  Pratinjau Data: <strong>{rows.length}</strong> baris ·{' '}
                  <span className="text-emerald-700 font-semibold">{validRows.length} valid</span> ·{' '}
                  <span className="text-rose-700 font-semibold">{invalidRows.length} bermasalah</span>
                </p>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Baris</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      {meta.cols.map((col) => (
                        <th key={col} className="py-2.5 px-3 font-medium whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                      <th className="py-2.5 px-3 font-medium">Keterangan Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.rowNum} className={r.valid ? 'bg-white' : 'bg-rose-50/50'}>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-500">{r.rowNum}</td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {r.valid ? (
                            <span className="text-emerald-700 font-medium">Valid</span>
                          ) : (
                            <span className="text-rose-700 font-medium">Error</span>
                          )}
                        </td>
                        {meta.cols.map((col) => (
                          <td key={col} className="py-2 px-3 text-slate-800 whitespace-nowrap">
                            {r.display[col] ?? '-'}
                          </td>
                        ))}
                        <td className="py-2 px-3 text-slate-600">
                          {r.valid ? 'Siap disimpan' : r.errors.join('; ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {report ? 'Tutup' : 'Batal'}
          </button>
          {!report && (
            <button
              type="button"
              disabled={importing || validRows.length === 0}
              onClick={() => void handleCommitImport()}
              className="px-4 py-2 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] disabled:opacity-50 cursor-pointer tabular-nums"
            >
              {importing ? 'Menyimpan Data...' : `Simpan ${validRows.length} Baris Valid`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
