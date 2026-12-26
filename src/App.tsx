import { useCallback, useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Printer,
  Settings,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { JournalsView } from './components/JournalsView';
import { MasterDataView } from './components/MasterDataView';
import { ReportsPrintView } from './components/ReportsPrintView';
import { SettingsView } from './components/SettingsView';
import { JournalFormModal } from './components/JournalFormModal';
import { ToastContainer, type ToastItem } from './components/Toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  deleteJournalWithAttendance,
  fetchAllMasterData,
  fetchAttendanceRecords,
  fetchAuditLogs,
  fetchJournals,
  fetchUsers,
  loadSchoolLogos,
  loadSchoolSettings,
  seedInitialSchoolData,
  type ActorInfo,
} from './services/schoolData';
import type {
  AcademicYear,
  AttendanceRecord,
  AuditLog,
  Journal,
  Schedule,
  SchoolClass,
  SchoolLogos,
  SchoolSettings,
  Student,
  Subject,
  Teacher,
  UserProfile,
  UserRole,
} from './types';
import { DEFAULT_SCHOOL_EMBLEM, DEFAULT_SCHOOL_SETTINGS } from './types';
import { ROLE_LABELS } from './utils/format';

type NavTab = 'dashboard' | 'journals' | 'master' | 'reports' | 'settings';

function AppShell() {
  const {
    firebaseUser,
    profile,
    effectiveRole,
    isActualAdmin,
    previewRole,
    setPreviewRole,
    authReady,
    logout,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [settings, setSettings] = useState<SchoolSettings>({ ...DEFAULT_SCHOOL_SETTINGS });
  const [logos, setLogos] = useState<SchoolLogos>({
    leftDataUrl: '',
    rightDataUrl: '',
    showLeft: true,
    showRight: true,
  });
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [journals, setJournals] = useState<Journal[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [journalModal, setJournalModal] = useState<{
    mode: 'create' | 'edit' | 'duplicate';
    journal: Journal | null;
  } | null>(null);
  const [printSingleJournal, setPrintSingleJournal] = useState<Journal | null>(null);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const actor: ActorInfo = {
    uid: firebaseUser?.uid || 'unknown',
    name: profile?.displayName || firebaseUser?.displayName || 'Pengguna Sekolah',
    role: effectiveRole,
  };

  const refreshSettings = useCallback(async () => {
    if (!firebaseUser) return;
    const [s, l] = await Promise.all([loadSchoolSettings(), loadSchoolLogos()]);
    setSettings(s);
    setLogos(l);
  }, [firebaseUser]);

  const refreshUsersAndLogs = useCallback(async () => {
    if (!firebaseUser) return;
    if (isActualAdmin || profile?.role === 'kepala_sekolah') {
      const [u, logs] = await Promise.all([fetchUsers(), fetchAuditLogs(150)]);
      setUsers(u);
      setAuditLogs(logs);
    }
  }, [firebaseUser, isActualAdmin, profile?.role]);

  const loadAllData = useCallback(async () => {
    if (!firebaseUser || !profile) return;
    setLoadingData(true);
    const scopeAuthorUid =
      effectiveRole === 'admin' || effectiveRole === 'kepala_sekolah'
        ? undefined
        : firebaseUser.uid;
    try {
      const [s, l, master, jList, attList] = await Promise.all([
        loadSchoolSettings(),
        loadSchoolLogos(),
        fetchAllMasterData(),
        fetchJournals(400, scopeAuthorUid),
        fetchAttendanceRecords(2000, scopeAuthorUid),
      ]);
      setSettings(s);
      setLogos(l);
      setAcademicYears(master.academicYears);
      setClasses(master.classes);
      setSubjects(master.subjects);
      setTeachers(master.teachers);
      setStudents(master.students);
      setSchedules(master.schedules);
      setJournals(jList);
      setAttendanceRecords(attList);

      if (isActualAdmin || profile.role === 'kepala_sekolah') {
        const [u, logs] = await Promise.all([fetchUsers(), fetchAuditLogs(150)]);
        setUsers(u);
        setAuditLogs(logs);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat data dari Firestore.');
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, profile, effectiveRole, isActualAdmin, notify]);

  useEffect(() => {
    if (authReady && firebaseUser && profile) {
      void loadAllData();
    } else if (authReady && !firebaseUser) {
      setAcademicYears([]);
      setClasses([]);
      setSubjects([]);
      setTeachers([]);
      setStudents([]);
      setSchedules([]);
      setJournals([]);
      setAttendanceRecords([]);
      setUsers([]);
      setAuditLogs([]);
      setJournalModal(null);
      setPrintSingleJournal(null);
      setActiveTab('dashboard');
    }
  }, [authReady, firebaseUser, profile, loadAllData]);

  const handleLogout = async () => {
    setSidebarOpen(false);
    await logout();
  };

  useEffect(() => {
    const isTeacher = effectiveRole === 'guru' || effectiveRole === 'wali_kelas';
    if (isTeacher && (activeTab === 'master' || activeTab === 'settings')) {
      setActiveTab('journals');
    }
  }, [effectiveRole, activeTab]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-600">Memuat sistem sekolah...</p>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <LoginView />;
  }

  const canCreateJournal =
    effectiveRole === 'admin' || effectiveRole === 'guru' || effectiveRole === 'wali_kelas';

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      const res = await seedInitialSchoolData(actor);
      await loadAllData();
      notify(
        'success',
        `Data awal berhasil dimuat: ${res.classesAdded} kelas, ${res.subjectsAdded} mapel, ${res.studentsAdded} siswa multi-agama, dan ${res.journalsAdded} contoh jurnal.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat data awal.');
    } finally {
      setSeeding(false);
    }
  };

  const handleDeleteJournal = async (j: Journal) => {
    try {
      await deleteJournalWithAttendance(j, actor);
      await loadAllData();
      notify('success', 'Jurnal dan absensi terkait berhasil dihapus.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menghapus jurnal.');
    }
  };

  const isSchoolWideRole = effectiveRole === 'admin' || effectiveRole === 'kepala_sekolah';

  const navItems: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: isSchoolWideRole ? 'Ringkasan' : 'Ringkasan Saya', icon: LayoutDashboard },
    { id: 'journals', label: isSchoolWideRole ? 'Jurnal & Absensi' : 'Jurnal Saya', icon: BookOpenCheck },
    ...(isSchoolWideRole
      ? [{ id: 'master' as NavTab, label: 'Data Master', icon: Database }]
      : []),
    { id: 'reports', label: 'Rekap & Cetak PDF', icon: Printer },
    ...(isSchoolWideRole
      ? [{ id: 'settings' as NavTab, label: 'Pengaturan', icon: Settings }]
      : []),
  ];

  const pageTitle: Record<NavTab, string> = {
    dashboard: isSchoolWideRole ? 'Ringkasan Sekolah' : 'Ringkasan Jurnal Saya',
    journals: isSchoolWideRole ? 'Jurnal Mengajar & Absensi' : 'Jurnal Mengajar Saya',
    master: 'Data Master & Impor Massal',
    reports: isSchoolWideRole ? 'Rekapitulasi & Cetak PDF Resmi' : 'Rekap & Cetak Jurnal Saya',
    settings: 'Pengaturan Sekolah & Audit Log',
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="no-print fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-[264px] shrink-0 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={logos.rightDataUrl || DEFAULT_SCHOOL_EMBLEM}
              alt="Logo SMA Negeri 14 Kota Tidore Kepulauan"
              referrerPolicy="no-referrer"
              className="w-9 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0f2d52] truncate">
                Jurnal Kelas
              </p>
              <p className="text-[11px] text-slate-500 truncate">SMAN 14 Tidore Kepulauan</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0f2d52] text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <div className="pt-1 mt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Keluar (Logout)</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          {isActualAdmin && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Pratinjau Tampilan Peran
              </label>
              <select
                value={previewRole || 'admin'}
                onChange={(e) => {
                  const val = e.target.value as UserRole;
                  setPreviewRole(val === 'admin' ? null : val);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-800"
              >
                <option value="admin">Admin / Kurikulum</option>
                <option value="guru">Guru Mata Pelajaran</option>
                <option value="wali_kelas">Wali Kelas</option>
                <option value="kepala_sekolah">Kepala Sekolah (Lihat)</option>
              </select>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{profile.displayName}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {ROLE_LABELS[effectiveRole]}
                {firebaseUser.email ? ` · ${firebaseUser.email}` : ''}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img
              src={logos.rightDataUrl || DEFAULT_SCHOOL_EMBLEM}
              alt="Logo SMA Negeri 14 Kota Tidore Kepulauan"
              referrerPolicy="no-referrer"
              className="w-9 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
                {pageTitle[activeTab]}
              </h1>
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                {settings.schoolName} · TA {settings.activeAcademicYear} Semester {settings.activeSemester}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canCreateJournal && (
              <button
                type="button"
                onClick={() => {
                  if (classes.length === 0 || subjects.length === 0) {
                    if (isSchoolWideRole) {
                      setActiveTab('master');
                      notify('info', 'Tambahkan atau impor Kelas & Mata Pelajaran terlebih dahulu.');
                    } else {
                      notify('info', 'Data Kelas atau Mata Pelajaran belum disiapkan oleh Admin.');
                    }
                    return;
                  }
                  setJournalModal({ mode: 'create', journal: null });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f2d52] text-white text-xs font-medium hover:bg-[#163d6e] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Catat Jurnal</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {loadingData && classes.length === 0 && journals.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Memuat data sekolah dari database...
            </div>
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              role={effectiveRole}
              classes={classes}
              subjects={subjects}
              teachers={teachers}
              students={students}
              journals={journals}
              attendanceRecords={attendanceRecords}
              seeding={seeding}
              onSeedDemoData={() => void handleSeedDemo()}
              onNewJournal={() => {
                if (classes.length === 0 || subjects.length === 0) {
                  setActiveTab('master');
                  notify('info', 'Tambahkan atau impor Kelas & Mata Pelajaran terlebih dahulu.');
                  return;
                }
                setJournalModal({ mode: 'create', journal: null });
              }}
              onNavigate={(t) => setActiveTab(t as NavTab)}
            />
          ) : activeTab === 'journals' ? (
            <JournalsView
              role={effectiveRole}
              currentUid={firebaseUser.uid}
              journals={journals}
              classes={classes}
              subjects={subjects}
              teachers={teachers}
              onNewJournal={() => {
                if (classes.length === 0 || subjects.length === 0) {
                  setActiveTab('master');
                  notify('info', 'Tambahkan atau impor Kelas & Mata Pelajaran terlebih dahulu.');
                  return;
                }
                setJournalModal({ mode: 'create', journal: null });
              }}
              onEditJournal={(j) => setJournalModal({ mode: 'edit', journal: j })}
              onDuplicateJournal={(j) => setJournalModal({ mode: 'duplicate', journal: j })}
              onDeleteJournal={handleDeleteJournal}
              onPrintJournal={(j) => {
                setPrintSingleJournal(j);
                setActiveTab('reports');
              }}
            />
          ) : activeTab === 'master' ? (
            <MasterDataView
              role={effectiveRole}
              actor={actor}
              activeAcademicYearId={settings.activeAcademicYearId || '2025-2026-genap'}
              academicYears={academicYears}
              classes={classes}
              subjects={subjects}
              teachers={teachers}
              students={students}
              schedules={schedules}
              onRefresh={loadAllData}
              onNotify={notify}
            />
          ) : activeTab === 'reports' ? (
            <ReportsPrintView
              settings={settings}
              logos={logos}
              classes={classes}
              subjects={subjects}
              teachers={teachers}
              students={students}
              journals={journals}
              attendanceRecords={attendanceRecords}
              initialSingleJournal={printSingleJournal}
              onClearSingleJournal={() => setPrintSingleJournal(null)}
            />
          ) : (
            <SettingsView
              role={effectiveRole}
              actor={actor}
              settings={settings}
              logos={logos}
              users={users}
              auditLogs={auditLogs}
              onRefreshSettings={refreshSettings}
              onRefreshUsersAndLogs={refreshUsersAndLogs}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {journalModal && (
        <JournalFormModal
          mode={journalModal.mode}
          initialJournal={journalModal.journal}
          classes={classes}
          subjects={subjects}
          teachers={teachers}
          students={students}
          settings={settings}
          actor={actor}
          onClose={() => setJournalModal(null)}
          onSaved={(msg) => {
            setJournalModal(null);
            void loadAllData();
            notify('success', msg);
          }}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
