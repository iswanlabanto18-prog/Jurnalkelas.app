import { useMemo, useState } from 'react';
import { Copy, Pencil, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import type { Journal, SchoolClass, Subject, Teacher, UserRole } from '../types';
import {
  calcAttendancePercentage,
  formatDateId,
  JOURNAL_STATUS_LABELS,
} from '../utils/format';

interface JournalsViewProps {
  role: UserRole;
  currentUid: string;
  journals: Journal[];
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: Teacher[];
  onNewJournal: () => void;
  onEditJournal: (j: Journal) => void;
  onDuplicateJournal: (j: Journal) => void;
  onDeleteJournal: (j: Journal) => Promise<void>;
  onPrintJournal: (j: Journal) => void;
}

export function JournalsView({
  role,
  currentUid,
  journals,
  classes,
  subjects,
  teachers,
  onNewJournal,
  onEditJournal,
  onDuplicateJournal,
  onDeleteJournal,
  onPrintJournal,
}: JournalsViewProps) {
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterTeacher, setFilterTeacher] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<Journal | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = role === 'admin' || role === 'guru' || role === 'wali_kelas';

  const canModify = (j: Journal) =>
    role === 'admin' || ((role === 'guru' || role === 'wali_kelas') && j.authorUid === currentUid);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return journals.filter((j) => {
      if (filterClass && j.classId !== filterClass) return false;
      if (filterSubject && j.subjectId !== filterSubject) return false;
      if (filterTeacher && j.teacherName !== filterTeacher) return false;
      if (dateFrom && j.date < dateFrom) return false;
      if (dateTo && j.date > dateTo) return false;
      if (q) {
        const hay = `${j.topic} ${j.className} ${j.subjectName} ${j.teacherName} ${j.notes} ${j.religionTarget}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [journals, search, filterClass, filterSubject, filterTeacher, dateFrom, dateTo]);

  const teacherOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of teachers) set.add(t.name);
    for (const j of journals) set.add(j.teacherName);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [teachers, journals]);

  const resetFilters = () => {
    setSearch('');
    setFilterClass('');
    setFilterSubject('');
    setFilterTeacher('');
    setDateFrom('');
    setDateTo('');
  };

  const hasFilter = Boolean(search || filterClass || filterSubject || filterTeacher || dateFrom || dateTo);

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await onDeleteJournal(confirmDelete);
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari materi, mapel, kelas, atau guru..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f2d52]/20 focus:border-[#0f2d52]"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Reset Filter
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={onNewJournal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Tambah Jurnal
              </button>
            )}
          </div>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 ${role === 'admin' || role === 'kepala_sekolah' ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-3`}>
          <input
            type="date"
            aria-label="Tanggal mulai"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 font-mono tabular-nums"
          />
          <input
            type="date"
            aria-label="Tanggal akhir"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 font-mono tabular-nums"
          />
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 bg-white"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 bg-white"
          >
            <option value="">Semua Mapel</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {(role === 'admin' || role === 'kepala_sekolah') && (
            <select
              value={filterTeacher}
              onChange={(e) => setFilterTeacher(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 bg-white"
            >
              <option value="">Semua Guru</option>
              {teacherOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Journal List Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600 tabular-nums">
          <span>
            Menampilkan <strong>{filtered.length}</strong> dari {journals.length} pertemuan jurnal
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm font-medium text-slate-800">Belum ada jurnal yang cocok</p>
            <p className="text-xs text-slate-500 mt-1">
              Ubah filter pencarian atau tambahkan jurnal mengajar baru.
            </p>
            {canCreate && !hasFilter && (
              <button
                type="button"
                onClick={onNewJournal}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Input Jurnal Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-medium whitespace-nowrap">Tanggal / Jam</th>
                  <th className="py-3 px-3 font-medium whitespace-nowrap">Kelas · Mapel</th>
                  <th className="py-3 px-3 font-medium">Materi Pokok &amp; Guru</th>
                  <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Kehadiran (H/S/I/A)</th>
                  <th className="py-3 px-3 font-medium whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 font-medium text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((j) => {
                  const pct = calcAttendancePercentage(
                    j.presentCount,
                    j.lateCount,
                    j.dispensationCount,
                    j.eligibleStudentCount
                  );
                  return (
                    <tr key={j.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-slate-800">
                        {formatDateId(j.date)}
                        <div className="text-[11px] font-sans text-slate-500 mt-0.5">
                          {j.periodLabel}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{j.className}</p>
                        <p className="text-slate-700 mt-0.5">{j.subjectName}</p>
                        {j.isReligionSubject && j.religionTarget && (
                          <p className="text-[11px] text-sky-700 mt-0.5 font-medium">
                            Filter Agama {j.religionTarget}
                            {j.excludedStudentCount > 0
                              ? ` · ${j.excludedStudentCount} dikecualikan`
                              : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-sm">
                        <p className="text-slate-900 font-medium leading-snug">{j.topic}</p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {j.teacherName}
                          {j.method ? ` · ${j.method}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap font-mono tabular-nums">
                        <p className="font-semibold text-slate-900">{pct.toFixed(1)}%</p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {j.presentCount}/{j.sickCount}/{j.permitCount}/{j.absentCount}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        {JOURNAL_STATUS_LABELS[j.status]}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Cetak PDF Jurnal Ini"
                            onClick={() => onPrintJournal(j)}
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0f2d52] cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {canCreate && (
                            <button
                              type="button"
                              title="Duplikasi Jurnal"
                              onClick={() => onDuplicateJournal(j)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0f2d52] cursor-pointer"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                          )}
                          {canModify(j) && (
                            <>
                              <button
                                type="button"
                                title="Edit Jurnal"
                                onClick={() => onEditJournal(j)}
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0f2d52] cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                title="Hapus Jurnal"
                                onClick={() => setConfirmDelete(j)}
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">Hapus Jurnal Mengajar?</h3>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Jurnal <strong>{confirmDelete.subjectName}</strong> kelas{' '}
              <strong>{confirmDelete.className}</strong> tanggal{' '}
              <strong>{formatDateId(confirmDelete.date)}</strong> beserta seluruh baris absensinya
              akan dihapus permanen.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
