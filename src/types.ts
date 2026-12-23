export type UserRole = 'admin' | 'guru' | 'wali_kelas' | 'kepala_sekolah';

export type Religion =
  | 'Islam'
  | 'Kristen'
  | 'Katolik'
  | 'Hindu'
  | 'Buddha'
  | 'Konghucu'
  | 'Lainnya';

export type AttendanceStatus = 'H' | 'S' | 'I' | 'A' | 'D' | 'T';

export type JournalExecutionStatus = 'terlaksana' | 'sebagian' | 'tidak_terlaksana';

export type SubjectCategory = 'umum' | 'agama' | 'peminatan' | 'muatan_lokal';

export type Semester = 'Ganjil' | 'Genap';

export type Gender = 'L' | 'P';

export interface UserProfile {
  uid: string;
  displayName: string;
  nip?: string;
  role: UserRole;
  subjectSpecialty?: string;
  homeroomClassId?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolSettings {
  governmentHeader: string;
  departmentHeader: string;
  schoolName: string;
  address: string;
  postalCode: string;
  city: string;
  principalName: string;
  principalNip: string;
  npsn: string;
  contactInfo: string;
  activeAcademicYearId: string;
  activeAcademicYear: string;
  activeSemester: Semester;
  updatedAt?: unknown;
  updatedByUid?: string;
}

export interface SchoolLogos {
  leftDataUrl: string;
  rightDataUrl: string;
  showLeft: boolean;
  showRight: boolean;
  updatedAt?: unknown;
  updatedByUid?: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  semester: Semester;
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolClass {
  id: string;
  name: string;
  gradeLevel: 'X' | 'XI' | 'XII';
  major: string;
  homeroomTeacherId?: string;
  homeroomTeacherName?: string;
  academicYearId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  category: SubjectCategory;
  religionTarget: '' | Religion;
  hoursPerWeek: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Teacher {
  id: string;
  nip: string;
  name: string;
  gender: Gender;
  roleLabel: UserRole;
  subjectNames: string;
  homeroomClassId?: string;
  linkedUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id: string;
  nis: string;
  nisn: string;
  fullName: string;
  gender: Gender;
  classId: string;
  className: string;
  religion: Religion;
  status: 'aktif' | 'pindah' | 'lulus';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Schedule {
  id: string;
  day: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
  periodStart: number;
  periodEnd: number;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  teacherId?: string;
  teacherName: string;
  room?: string;
  academicYearId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Journal {
  id: string;
  date: string;
  periodStart: number;
  periodEnd: number;
  periodLabel: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  isReligionSubject: boolean;
  religionTarget: '' | Religion;
  teacherId?: string;
  teacherName: string;
  teacherNip?: string;
  academicYear: string;
  semester: Semester;
  topic: string;
  method: string;
  notes: string;
  homework: string;
  status: JournalExecutionStatus;
  presentCount: number;
  sickCount: number;
  permitCount: number;
  absentCount: number;
  dispensationCount: number;
  lateCount: number;
  eligibleStudentCount: number;
  excludedStudentCount: number;
  authorUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  journalId: string;
  studentId: string;
  nis: string;
  nisn: string;
  studentName: string;
  gender: Gender;
  religion: Religion;
  status: AttendanceStatus;
  note: string;
  date: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  isReligionSubject: boolean;
  religionTarget: '' | Religion;
  academicYear: string;
  semester: Semester;
  authorUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  action: 'create' | 'update' | 'delete' | 'import' | 'backup' | 'settings';
  entityType: string;
  entityId?: string;
  summary: string;
  details?: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  createdAt?: unknown;
}

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  governmentHeader: 'PEMERINTAH PROVINSI MALUKU UTARA',
  departmentHeader: 'DINAS PENDIDIKAN DAN KEBUDAYAAN',
  schoolName: 'SMA NEGERI 14 KOTA TIDORE KEPULAUAN',
  address: 'Jln. Trans Halmahera',
  postalCode: '97852',
  city: 'Tidore Kepulauan',
  principalName: 'Karsina Mahmud, S.Pd',
  principalNip: '198105052007012027',
  npsn: '',
  contactInfo: 'Kode Pos 97852 · Kota Tidore Kepulauan, Maluku Utara',
  activeAcademicYearId: '2025-2026-genap',
  activeAcademicYear: '2025/2026',
  activeSemester: 'Genap',
};

export const DEFAULT_SCHOOL_EMBLEM = '/assets/aistudio/LOGO_SEKOLAH.jpg_5077bc59.jpeg';
export const DEFAULT_PROVINCE_LOGO = '/assets/aistudio/IMG-20261029-WA0002_2__77e90cb2.jpg';
export const DEFAULT_CAMPUS_HERO = '/src/assets/images/school_campus_hero_1798067936213.jpg';
