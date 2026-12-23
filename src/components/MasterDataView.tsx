import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import type {
  AcademicYear,
  Gender,
  Religion,
  Schedule,
  SchoolClass,
  Semester,
  Student,
  Subject,
  SubjectCategory,
  Teacher,
  UserRole,
} from '../types';
import {
  deleteMasterDoc,
  upsertMasterDoc,
  type ActorInfo,
} from '../services/schoolData';
import { RELIGION_BADGE_STYLES, RELIGIONS } from '../utils/religion';
import { ROLE_LABELS } from '../utils/format';
import { downloadWorkbook } from '../utils/xlsxHelper';
import { BulkImportModal, type ImportKind } from './BulkImportModal';

type MasterTab = 'students' | 'teachers' | 'subjects' | 'classes' | 'schedules' | 'academic_years';

interface MasterDataViewProps {
  role: UserRole;
  actor: ActorInfo;
  activeAcademicYearId: string;
  academicYears: AcademicYear[];
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: Teacher[];
  students: Student[];
  schedules: Schedule[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function MasterDataView({
  role,
  actor,
  activeAcademicYearId,
  academicYears,
  classes,
  subjects,
  teachers,
  students,
  schedules,
  onRefresh,
  onNotify,
}: MasterDataViewProps) {
  const isAdmin = role === 'admin';
  const [tab, setTab] = useState<MasterTab>('students');
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [religionFilter, setReligionFilter] = useState('');
  const [importKind, setImportKind] = useState<ImportKind | null>(null);
  const [editing, setEditing] = useState<{ kind: MasterTab; id: string | null; data: Record<string, string | number | boolean> } | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter && s.classId !== classFilter) return false;
      if (religionFilter && s.religion !== religionFilter) return false;
      if (q && !`${s.fullName} ${s.nis} ${s.nisn} ${s.className}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [students, search, classFilter, religionFilter]);

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) =>
      !q || `${t.name} ${t.nip} ${t.subjectNames}`.toLowerCase().includes(q)
    );
  }, [teachers, search]);

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects.filter((s) =>
      !q || `${s.code} ${s.name} ${s.category} ${s.religionTarget}`.toLowerCase().includes(q)
    );
  }, [subjects, search]);

  const openAdd = () => {
    if (tab === 'students') {
      setEditing({
        kind: 'students',
        id: null,
        data: { nis: '', nisn: '', fullName: '', gender: 'L', classId: classes[0]?.id || '', religion: 'Islam', status: 'aktif' },
      });
    } else if (tab === 'teachers') {
      setEditing({
        kind: 'teachers',
        id: null,
        data: { nip: '', name: '', gender: 'L', roleLabel: 'guru', subjectNames: '', homeroomClassId: '' },
      });
    } else if (tab === 'subjects') {
      setEditing({
        kind: 'subjects',
        id: null,
        data: { code: '', name: '', category: 'umum', religionTarget: '', hoursPerWeek: 3 },
      });
    } else if (tab === 'classes') {
      setEditing({
        kind: 'classes',
        id: null,
        data: { name: '', gradeLevel: 'X', major: 'Umum', homeroomTeacherId: '' },
      });
    } else if (tab === 'schedules') {
      setEditing({
        kind: 'schedules',
        id: null,
        data: {
          day: 'Senin',
          periodStart: 1,
          periodEnd: 2,
          classId: classes[0]?.id || '',
          subjectId: subjects[0]?.id || '',
          teacherId: teachers[0]?.id || '',
          room: '',
        },
      });
    } else {
      setEditing({
        kind: 'academic_years',
        id: null,
        data: { name: '2026/2027', semester: 'Ganjil', startDate: '2026-07-13', endDate: '2026-12-19', isActive: false },
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const d = editing.data;
      if (editing.kind === 'students') {
        const cls = classes.find((c) => c.id === String(d.classId));
        if (!cls) throw new Error('Pilih kelas yang valid.');
        await upsertMasterDoc(
          'students',
          editing.id,
          {
            nis: String(d.nis).trim().slice(0, 30),
            nisn: String(d.nisn).trim().slice(0, 30),
            fullName: String(d.fullName).trim().slice(0, 140),
            gender: d.gender as Gender,
            classId: cls.id,
            className: cls.name,
            religion: d.religion as Religion,
            status: d.status as Student['status'],
          },
          actor,
          `${editing.id ? 'Mengubah' : 'Menambah'} data siswa: ${String(d.fullName)}`
        );
      } else if (editing.kind === 'teachers') {
        await upsertMasterDoc(
          'teachers',
          editing.id,
          {
            nip: String(d.nip || '').trim().slice(0, 40),
            name: String(d.name).trim().slice(0, 140),
            gender: d.gender as Gender,
            roleLabel: d.roleLabel as UserRole,
            subjectNames: String(d.subjectNames || '').trim().slice(0, 240),
            homeroomClassId: String(d.homeroomClassId || ''),
            linkedUid: '',
          },
          actor,
          `${editing.id ? 'Mengubah' : 'Menambah'} data guru: ${String(d.name)}`
        );
      } else if (editing.kind === 'subjects') {
        const category = d.category as SubjectCategory;
        await upsertMasterDoc(
          'subjects',
          editing.id,
          {
            code: String(d.code).trim().toUpperCase().slice(0, 30),
            name: String(d.name).trim().slice(0, 120),
            category,
            religionTarget: category === 'agama' ? String(d.religionTarget || '') : '',
            hoursPerWeek: Math.max(0, Math.min(20, Number(d.hoursPerWeek) || 2)),
          },
          actor,
          `${editing.id ? 'Mengubah' : 'Menambah'} mata pelajaran: ${String(d.name)}`
        );
      } else if (editing.kind === 'classes') {
        const tch = teachers.find((t) => t.id === String(d.homeroomTeacherId));
        await upsertMasterDoc(
          'classes',
          editing.id,
          {
            name: String(d.name).trim().slice(0, 60),
            gradeLevel: d.gradeLevel as SchoolClass['gradeLevel'],
            major: String(d.major || 'Umum').trim().slice(0, 60),
            homeroomTeacherId: tch?.id || '',
            homeroomTeacherName: tch?.name || '',
            academicYearId: activeAcademicYearId,
          },
          actor,
          `${editing.id ? 'Mengubah' : 'Menambah'} kelas: ${String(d.name)}`
        );
      } else if (editing.kind === 'schedules') {
        const cls = classes.find((c) => c.id === String(d.classId));
        const sbj = subjects.find((s) => s.id === String(d.subjectId));
        const tch = teachers.find((t) => t.id === String(d.teacherId));
        if (!cls || !sbj || !tch) throw new Error('Pilih kelas, mapel, dan guru yang valid.');
        const pStart = Math.max(1, Math.min(16, Number(d.periodStart) || 1));
        const pEnd = Math.max(pStart, Math.min(16, Number(d.periodEnd) || pStart));
        await upsertMasterDoc(
          'schedules',
          editing.id,
          {
            day: d.day as Schedule['day'],
            periodStart: pStart,
            periodEnd: pEnd,
            classId: cls.id,
            className: cls.name,
            subjectId: sbj.id,
            subjectName: sbj.name,
            teacherId: tch.id,
            teacherName: tch.name,
            room: String(d.room || '').trim().slice(0, 60),
            academicYearId: activeAcademicYearId,
          },
          actor,
          `${editing.id ? 'Mengubah' : 'Menambah'} jadwal: ${cls.name} — ${sbj.name}`
        );
      } else {
        await upsertMasterDoc(
          'academic_years',
          editing.id,
          {
            name: String(d.name).trim().slice(0, 40),
            semester: d.semester as Semester,
            startDate: String(d.startDate || '').slice(0, 20),
            endDate: String(d.endDate || '').slice(0, 20),
            isActive: Boolean(d.isActive),
          },
          actor,
          `${editing.id ? 'Mengubah' : 'Menambah'} tahun ajaran: ${String(d.name)} ${String(d.semester)}`
        );
      }

      setEditing(null);
      await onRefresh();
      onNotify('success', 'Data master berhasil disimpan.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan data.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (collectionName: MasterTab, id: string, label: string) => {
    try {
      await deleteMasterDoc(collectionName, id, actor, `Menghapus ${label}`);
      await onRefresh();
      onNotify('success', `${label} berhasil dihapus.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus data.');
    }
  };

  const handleExportStudents = () => {
    downloadWorkbook(
      [
        {
          name: 'Data_Siswa',
          rows: filteredStudents.map((s, i) => ({
            No: i + 1,
            NIS: s.nis,
            NISN: s.nisn,
            'Nama Lengkap': s.fullName,
            JK: s.gender,
            Kelas: s.className,
            Agama: s.religion,
            Status: s.status,
          })),
        },
      ],
      'data_siswa_sman14_tidore.xlsx',
      'xlsx'
    );
  };

  const tabItems: Array<{ key: MasterTab; label: string; count: number }> = [
    { key: 'students', label: 'Siswa', count: students.length },
    { key: 'teachers', label: 'Guru', count: teachers.length },
    { key: 'subjects', label: 'Mata Pelajaran', count: subjects.length },
    { key: 'classes', label: 'Kelas', count: classes.length },
    { key: 'schedules', label: 'Jadwal', count: schedules.length },
    { key: 'academic_years', label: 'Tahun Ajaran', count: academicYears.length },
  ];

  const importable = tab === 'students' || tab === 'teachers' || tab === 'subjects' || tab === 'schedules';

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto">
        {tabItems.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key);
              setSearch('');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
              tab === t.key
                ? 'bg-[#0f2d52] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      {/* Action bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          {(tab === 'students' || tab === 'teachers' || tab === 'subjects') && (
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari data..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-[#0f2d52]"
              />
            </div>
          )}
          {tab === 'students' && (
            <>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="">Semua Kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={religionFilter}
                onChange={(e) => setReligionFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="">Semua Agama</option>
                {RELIGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tab === 'students' && students.length > 0 && (
            <button
              type="button"
              onClick={handleExportStudents}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor Excel
            </button>
          )}
          {isAdmin && importable && (
            <button
              type="button"
              onClick={() => setImportKind(tab as ImportKind)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0f2d52] text-[#0f2d52] bg-white text-xs font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Impor CSV / Excel
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Manual
            </button>
          )}
        </div>
      </div>

      {/* Tables */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'students' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">NIS / NISN</th>
                  <th className="py-3 px-3 font-medium">Nama Lengkap</th>
                  <th className="py-3 px-3 font-medium">JK</th>
                  <th className="py-3 px-3 font-medium">Kelas</th>
                  <th className="py-3 px-3 font-medium">Agama</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  {isAdmin && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Belum ada data siswa. Gunakan tombol Impor CSV / Excel atau Tambah Manual.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {s.nis}
                        <div className="text-[11px] text-slate-500">{s.nisn}</div>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{s.fullName}</td>
                      <td className="py-2.5 px-3 text-slate-700">{s.gender}</td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{s.className}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded border ${RELIGION_BADGE_STYLES[s.religion]}`}>
                          {s.religion}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 capitalize">{s.status}</td>
                      {isAdmin && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                kind: 'students',
                                id: s.id,
                                data: { nis: s.nis, nisn: s.nisn, fullName: s.fullName, gender: s.gender, classId: s.classId, religion: s.religion, status: s.status },
                              })
                            }
                            className="p-1.5 text-slate-600 hover:text-[#0f2d52] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete('students', s.id, `siswa ${s.fullName}`)}
                            className="p-1.5 text-slate-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'teachers' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">NIP</th>
                  <th className="py-3 px-3 font-medium">Nama Lengkap</th>
                  <th className="py-3 px-3 font-medium">JK</th>
                  <th className="py-3 px-3 font-medium">Peran</th>
                  <th className="py-3 px-3 font-medium">Mata Pelajaran</th>
                  {isAdmin && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Belum ada data guru terdaftar.
                    </td>
                  </tr>
                ) : (
                  filteredTeachers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">{t.nip || '-'}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{t.name}</td>
                      <td className="py-2.5 px-3 text-slate-700">{t.gender}</td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{ROLE_LABELS[t.roleLabel]}</td>
                      <td className="py-2.5 px-3 text-slate-600">{t.subjectNames || '-'}</td>
                      {isAdmin && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                kind: 'teachers',
                                id: t.id,
                                data: { nip: t.nip, name: t.name, gender: t.gender, roleLabel: t.roleLabel, subjectNames: t.subjectNames, homeroomClassId: t.homeroomClassId || '' },
                              })
                            }
                            className="p-1.5 text-slate-600 hover:text-[#0f2d52] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete('teachers', t.id, `guru ${t.name}`)}
                            className="p-1.5 text-slate-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'subjects' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Kode</th>
                  <th className="py-3 px-3 font-medium">Nama Mata Pelajaran</th>
                  <th className="py-3 px-3 font-medium">Kategori</th>
                  <th className="py-3 px-3 font-medium">Aturan Filter Absensi</th>
                  <th className="py-3 px-3 font-medium text-right">JP/Minggu</th>
                  {isAdmin && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubjects.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Belum ada mata pelajaran terdaftar.
                    </td>
                  </tr>
                ) : (
                  filteredSubjects.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-800">{s.code}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{s.name}</td>
                      <td className="py-2.5 px-3 text-slate-700 capitalize">{s.category.replace('_', ' ')}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {s.category === 'agama' && s.religionTarget ? (
                          <span className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded border ${RELIGION_BADGE_STYLES[s.religionTarget]}`}>
                            Khusus Agama {s.religionTarget}
                          </span>
                        ) : (
                          <span className="text-slate-500">Semua siswa di kelas</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{s.hoursPerWeek}</td>
                      {isAdmin && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                kind: 'subjects',
                                id: s.id,
                                data: { code: s.code, name: s.name, category: s.category, religionTarget: s.religionTarget, hoursPerWeek: s.hoursPerWeek },
                              })
                            }
                            className="p-1.5 text-slate-600 hover:text-[#0f2d52] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete('subjects', s.id, `mapel ${s.name}`)}
                            className="p-1.5 text-slate-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'classes' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Nama Kelas</th>
                  <th className="py-3 px-3 font-medium">Tingkat</th>
                  <th className="py-3 px-3 font-medium">Jurusan</th>
                  <th className="py-3 px-3 font-medium">Wali Kelas</th>
                  <th className="py-3 px-3 font-medium text-right">Siswa Aktif</th>
                  {isAdmin && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Belum ada kelas / rombel.
                    </td>
                  </tr>
                ) : (
                  classes.map((c) => {
                    const count = students.filter((s) => s.classId === c.id && s.status === 'aktif').length;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{c.name}</td>
                        <td className="py-2.5 px-3 text-slate-700">{c.gradeLevel}</td>
                        <td className="py-2.5 px-3 text-slate-700">{c.major}</td>
                        <td className="py-2.5 px-3 text-slate-700">{c.homeroomTeacherName || '-'}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{count}</td>
                        {isAdmin && (
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setEditing({
                                  kind: 'classes',
                                  id: c.id,
                                  data: { name: c.name, gradeLevel: c.gradeLevel, major: c.major, homeroomTeacherId: c.homeroomTeacherId || '' },
                                })
                              }
                              className="p-1.5 text-slate-600 hover:text-[#0f2d52] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete('classes', c.id, `kelas ${c.name}`)}
                              className="p-1.5 text-slate-600 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'schedules' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Hari / Jam</th>
                  <th className="py-3 px-3 font-medium">Kelas</th>
                  <th className="py-3 px-3 font-medium">Mata Pelajaran</th>
                  <th className="py-3 px-3 font-medium">Guru</th>
                  <th className="py-3 px-3 font-medium">Ruang</th>
                  {isAdmin && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Belum ada jadwal mengajar.
                    </td>
                  </tr>
                ) : (
                  schedules.map((sc) => (
                    <tr key={sc.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 whitespace-nowrap text-slate-800">
                        <span className="font-medium">{sc.day}</span> · Jam {sc.periodStart}–{sc.periodEnd}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800">{sc.className}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{sc.subjectName}</td>
                      <td className="py-2.5 px-3 text-slate-700">{sc.teacherName}</td>
                      <td className="py-2.5 px-3 text-slate-600">{sc.room || '-'}</td>
                      {isAdmin && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void handleDelete('schedules', sc.id, `jadwal ${sc.className} ${sc.subjectName}`)}
                            className="p-1.5 text-slate-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'academic_years' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Tahun Ajaran</th>
                  <th className="py-3 px-3 font-medium">Semester</th>
                  <th className="py-3 px-3 font-medium">Periode</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  {isAdmin && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {academicYears.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      Belum ada tahun ajaran terdaftar.
                    </td>
                  </tr>
                ) : (
                  academicYears.map((y) => (
                    <tr key={y.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-900">{y.name}</td>
                      <td className="py-2.5 px-3 text-slate-800">{y.semester}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                        {y.startDate} s.d. {y.endDate}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{y.isActive ? 'Aktif' : 'Arsip'}</td>
                      {isAdmin && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                kind: 'academic_years',
                                id: y.id,
                                data: { name: y.name, semester: y.semester, startDate: y.startDate, endDate: y.endDate, isActive: y.isActive },
                              })
                            }
                            className="p-1.5 text-slate-600 hover:text-[#0f2d52] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete('academic_years', y.id, `tahun ajaran ${y.name}`)}
                            className="p-1.5 text-slate-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Bulk Import Modal */}
      {importKind && (
        <BulkImportModal
          kind={importKind}
          existingClasses={classes}
          existingStudents={students}
          existingTeachers={teachers}
          existingSubjects={subjects}
          activeAcademicYearId={activeAcademicYearId}
          actor={actor}
          onClose={() => setImportKind(null)}
          onSuccess={(summary) => {
            void onRefresh();
            onNotify('success', summary);
          }}
        />
      )}

      {/* Add / Edit Manual Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {editing.id ? 'Edit Data' : 'Tambah Data Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              {editing.kind === 'students' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">NIS</label>
                      <input
                        required
                        value={String(editing.data.nis)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, nis: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">NISN</label>
                      <input
                        required
                        value={String(editing.data.nisn)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, nisn: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Nama Lengkap</label>
                    <input
                      required
                      value={String(editing.data.fullName)}
                      onChange={(e) => setEditing({ ...editing, data: { ...editing.data, fullName: e.target.value } })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Jenis Kelamin</label>
                      <select
                        value={String(editing.data.gender)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, gender: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="L">Laki-laki (L)</option>
                        <option value="P">Perempuan (P)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Agama</label>
                      <select
                        value={String(editing.data.religion)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, religion: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        {RELIGIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Kelas</label>
                      <select
                        required
                        value={String(editing.data.classId)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, classId: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Status</label>
                      <select
                        value={String(editing.data.status)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, status: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="aktif">Aktif</option>
                        <option value="pindah">Pindah</option>
                        <option value="lulus">Lulus</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {editing.kind === 'teachers' && (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">NIP</label>
                    <input
                      value={String(editing.data.nip)}
                      onChange={(e) => setEditing({ ...editing, data: { ...editing.data, nip: e.target.value } })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Nama Lengkap &amp; Gelar</label>
                    <input
                      required
                      value={String(editing.data.name)}
                      onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Jenis Kelamin</label>
                      <select
                        value={String(editing.data.gender)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, gender: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="L">Laki-laki (L)</option>
                        <option value="P">Perempuan (P)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Peran</label>
                      <select
                        value={String(editing.data.roleLabel)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, roleLabel: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="guru">Guru Mata Pelajaran</option>
                        <option value="wali_kelas">Wali Kelas</option>
                        <option value="admin">Admin / Kurikulum</option>
                        <option value="kepala_sekolah">Kepala Sekolah</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Mata Pelajaran yang Diampu</label>
                    <input
                      value={String(editing.data.subjectNames)}
                      onChange={(e) => setEditing({ ...editing, data: { ...editing.data, subjectNames: e.target.value } })}
                      placeholder="Contoh: Pendidikan Agama Islam"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </>
              )}

              {editing.kind === 'subjects' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Kode Mapel</label>
                      <input
                        required
                        value={String(editing.data.code)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, code: e.target.value } })}
                        placeholder="PAI / MTK"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Jam / Minggu</label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={Number(editing.data.hoursPerWeek)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, hoursPerWeek: Number(e.target.value) } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Nama Mata Pelajaran</label>
                    <input
                      required
                      value={String(editing.data.name)}
                      onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Kategori</label>
                      <select
                        value={String(editing.data.category)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, category: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="umum">Umum (Semua Siswa)</option>
                        <option value="agama">Agama (Filter Otomatis)</option>
                        <option value="peminatan">Peminatan</option>
                        <option value="muatan_lokal">Muatan Lokal</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Target Agama</label>
                      <select
                        disabled={editing.data.category !== 'agama'}
                        value={String(editing.data.religionTarget)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, religionTarget: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
                      >
                        <option value="">-- Tidak difilter --</option>
                        {RELIGIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              {editing.kind === 'classes' && (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Nama Kelas / Rombel</label>
                    <input
                      required
                      value={String(editing.data.name)}
                      onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })}
                      placeholder="Contoh: X Merdeka 1"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Tingkat</label>
                      <select
                        value={String(editing.data.gradeLevel)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, gradeLevel: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="X">Kelas X</option>
                        <option value="XI">Kelas XI</option>
                        <option value="XII">Kelas XII</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Jurusan / Program</label>
                      <input
                        value={String(editing.data.major)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, major: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Wali Kelas</label>
                    <select
                      value={String(editing.data.homeroomTeacherId)}
                      onChange={(e) => setEditing({ ...editing, data: { ...editing.data, homeroomTeacherId: e.target.value } })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="">-- Belum ditentukan --</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {editing.kind === 'schedules' && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Hari</label>
                      <select
                        value={String(editing.data.day)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, day: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Jam Mulai</label>
                      <input
                        type="number"
                        min={1}
                        max={16}
                        value={Number(editing.data.periodStart)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, periodStart: Number(e.target.value) } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Jam Selesai</label>
                      <input
                        type="number"
                        min={1}
                        max={16}
                        value={Number(editing.data.periodEnd)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, periodEnd: Number(e.target.value) } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Kelas</label>
                      <select
                        value={String(editing.data.classId)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, classId: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Mata Pelajaran</label>
                      <select
                        value={String(editing.data.subjectId)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, subjectId: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Guru</label>
                      <select
                        value={String(editing.data.teacherId)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, teacherId: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        {teachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Ruang</label>
                      <input
                        value={String(editing.data.room)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, room: e.target.value } })}
                        placeholder="R.101"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      />
                    </div>
                  </div>
                </>
              )}

              {editing.kind === 'academic_years' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Tahun Ajaran</label>
                      <input
                        required
                        value={String(editing.data.name)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })}
                        placeholder="2025/2026"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Semester</label>
                      <select
                        value={String(editing.data.semester)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, semester: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="Ganjil">Ganjil</option>
                        <option value="Genap">Genap</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Tanggal Mulai</label>
                      <input
                        type="date"
                        value={String(editing.data.startDate)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, startDate: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Tanggal Selesai</label>
                      <input
                        type="date"
                        value={String(editing.data.endDate)}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, endDate: e.target.value } })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editing.data.isActive)}
                      onChange={(e) => setEditing({ ...editing, data: { ...editing.data, isActive: e.target.checked } })}
                      className="rounded border-slate-300"
                    />
                    Tandai sebagai tahun ajaran aktif
                  </label>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
