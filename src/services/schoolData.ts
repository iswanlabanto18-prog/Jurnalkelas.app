import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, generateId, handleFirestoreError, makeSafeId, OperationType } from '../firebase';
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
} from '../types';
import { DEFAULT_SCHOOL_SETTINGS } from '../types';

export interface ActorInfo {
  uid: string;
  name: string;
  role: UserRole;
}

export async function logAudit(
  actor: ActorInfo,
  action: AuditLog['action'],
  entityType: string,
  summary: string,
  entityId?: string,
  details?: string
): Promise<void> {
  const logId = generateId('log');
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      action,
      entityType: entityType.slice(0, 60),
      ...(entityId ? { entityId: makeSafeId(entityId) } : {}),
      summary: summary.slice(0, 300),
      ...(details ? { details: details.slice(0, 1000) } : {}),
      actorUid: actor.uid,
      actorName: actor.name.slice(0, 140),
      actorRole: actor.role,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audit_logs/${logId}`);
  }
}

export async function loadSchoolSettings(): Promise<SchoolSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'school'));
    if (!snap.exists()) return { ...DEFAULT_SCHOOL_SETTINGS };
    return { ...DEFAULT_SCHOOL_SETTINGS, ...(snap.data() as Partial<SchoolSettings>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/school');
  }
}

export async function saveSchoolSettings(
  data: Omit<SchoolSettings, 'updatedAt' | 'updatedByUid'>,
  actor: ActorInfo
): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'school'), {
      governmentHeader: (data.governmentHeader || '').slice(0, 160),
      departmentHeader: (data.departmentHeader || '').slice(0, 160),
      schoolName: data.schoolName.trim().slice(0, 160),
      address: (data.address || '').slice(0, 240),
      postalCode: (data.postalCode || '').slice(0, 20),
      city: (data.city || '').slice(0, 120),
      principalName: data.principalName.trim().slice(0, 140),
      principalNip: (data.principalNip || '').slice(0, 40),
      npsn: (data.npsn || '').slice(0, 30),
      contactInfo: (data.contactInfo || '').slice(0, 180),
      activeAcademicYearId: (data.activeAcademicYearId || '').slice(0, 128),
      activeAcademicYear: (data.activeAcademicYear || '').slice(0, 40),
      activeSemester: data.activeSemester,
      updatedAt: serverTimestamp(),
      updatedByUid: actor.uid,
    });
    await logAudit(actor, 'settings', 'school_settings', `Memperbarui identitas sekolah & kop PDF: ${data.schoolName}`, 'school');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/school');
  }
}

export async function loadSchoolLogos(): Promise<SchoolLogos> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'logos'));
    if (!snap.exists()) {
      return { leftDataUrl: '', rightDataUrl: '', showLeft: true, showRight: true };
    }
    const d = snap.data() as Partial<SchoolLogos>;
    const hasCustomRight = Boolean(d.rightDataUrl);
    return {
      leftDataUrl: d.leftDataUrl || '',
      rightDataUrl: d.rightDataUrl || '',
      showLeft: d.showLeft ?? true,
      showRight: hasCustomRight ? Boolean(d.showRight) : true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/logos');
  }
}

export async function saveSchoolLogos(
  logos: Omit<SchoolLogos, 'updatedAt' | 'updatedByUid'>,
  actor: ActorInfo
): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'logos'), {
      leftDataUrl: (logos.leftDataUrl || '').slice(0, 140000),
      rightDataUrl: (logos.rightDataUrl || '').slice(0, 140000),
      showLeft: Boolean(logos.showLeft),
      showRight: Boolean(logos.showRight),
      updatedAt: serverTimestamp(),
      updatedByUid: actor.uid,
    });
    await logAudit(actor, 'settings', 'school_logos', 'Memperbarui logo kop surat resmi sekolah', 'logos');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/logos');
  }
}

export async function fetchAllMasterData() {
  try {
    const [yearsSnap, classesSnap, subjectsSnap, teachersSnap, studentsSnap, schedulesSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'academic_years'), limit(50))),
        getDocs(query(collection(db, 'classes'), limit(100))),
        getDocs(query(collection(db, 'subjects'), limit(120))),
        getDocs(query(collection(db, 'teachers'), limit(200))),
        getDocs(query(collection(db, 'students'), limit(1000))),
        getDocs(query(collection(db, 'schedules'), limit(500))),
      ]);

    const academicYears: AcademicYear[] = yearsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicYear, 'id'>) }))
      .sort((a, b) => b.name.localeCompare(a.name));

    const classes: SchoolClass[] = classesSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolClass, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));

    const subjects: Subject[] = subjectsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));

    const teachers: Teacher[] = teachersSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Teacher, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));

    const students: Student[] = studentsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));

    const schedules: Schedule[] = schedulesSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Schedule, 'id'>) }))
      .sort((a, b) => a.periodStart - b.periodStart);

    return { academicYears, classes, subjects, teachers, students, schedules };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'master_data');
  }
}

export async function fetchJournals(maxCount = 400, scopeAuthorUid?: string): Promise<Journal[]> {
  try {
    const q = scopeAuthorUid
      ? query(collection(db, 'journals'), where('authorUid', '==', scopeAuthorUid), limit(maxCount))
      : query(collection(db, 'journals'), orderBy('date', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Journal, 'id'>) }));
    return items.sort((a, b) => b.date.localeCompare(a.date) || b.periodStart - a.periodStart);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'journals');
  }
}

export async function fetchAttendanceByJournal(
  journalId: string,
  scopeAuthorUid?: string
): Promise<AttendanceRecord[]> {
  try {
    const q = scopeAuthorUid
      ? query(
          collection(db, 'attendance_records'),
          where('journalId', '==', journalId),
          where('authorUid', '==', scopeAuthorUid),
          limit(200)
        )
      : query(collection(db, 'attendance_records'), where('journalId', '==', journalId), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }))
      .sort((a, b) => a.studentName.localeCompare(b.studentName, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'attendance_records');
  }
}

export async function fetchAttendanceRecords(
  maxCount = 2000,
  scopeAuthorUid?: string
): Promise<AttendanceRecord[]> {
  try {
    const q = scopeAuthorUid
      ? query(
          collection(db, 'attendance_records'),
          where('authorUid', '==', scopeAuthorUid),
          limit(maxCount)
        )
      : query(collection(db, 'attendance_records'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'attendance_records');
  }
}

export async function fetchUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchAuditLogs(maxCount = 150): Promise<AuditLog[]> {
  try {
    const q = query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'audit_logs');
  }
}

export async function saveJournalWithAttendance(
  journalId: string | null,
  journalData: Omit<Journal, 'id' | 'createdAt' | 'updatedAt' | 'authorUid'>,
  attendanceEntries: Array<{
    studentId: string;
    nis: string;
    nisn: string;
    studentName: string;
    gender: 'L' | 'P';
    religion: Student['religion'];
    status: AttendanceRecord['status'];
    note: string;
  }>,
  actor: ActorInfo,
  existingAuthorUid?: string
): Promise<string> {
  const id = journalId || generateId('jrn');
  const isNew = !journalId;
  const authorUid = existingAuthorUid || actor.uid;

  try {
    const batch = writeBatch(db);
    const jRef = doc(db, 'journals', id);
    const now = serverTimestamp();

    const journalPayload = {
      date: journalData.date,
      periodStart: Number(journalData.periodStart),
      periodEnd: Number(journalData.periodEnd),
      periodLabel: journalData.periodLabel.slice(0, 30),
      classId: makeSafeId(journalData.classId),
      className: journalData.className.slice(0, 60),
      subjectId: makeSafeId(journalData.subjectId),
      subjectName: journalData.subjectName.slice(0, 120),
      isReligionSubject: Boolean(journalData.isReligionSubject),
      religionTarget: journalData.religionTarget || '',
      teacherId: journalData.teacherId ? makeSafeId(journalData.teacherId) : '',
      teacherName: journalData.teacherName.slice(0, 140),
      teacherNip: (journalData.teacherNip || '').slice(0, 40),
      academicYear: journalData.academicYear.slice(0, 40),
      semester: journalData.semester,
      topic: journalData.topic.trim().slice(0, 400),
      method: (journalData.method || '').slice(0, 200),
      notes: (journalData.notes || '').slice(0, 1000),
      homework: (journalData.homework || '').slice(0, 500),
      status: journalData.status,
      presentCount: journalData.presentCount,
      sickCount: journalData.sickCount,
      permitCount: journalData.permitCount,
      absentCount: journalData.absentCount,
      dispensationCount: journalData.dispensationCount,
      lateCount: journalData.lateCount,
      eligibleStudentCount: journalData.eligibleStudentCount,
      excludedStudentCount: journalData.excludedStudentCount,
      updatedAt: now,
    };

    if (isNew) {
      batch.set(jRef, { ...journalPayload, authorUid, createdAt: now });
    } else {
      batch.update(jRef, journalPayload);
    }

    // Track existing attendance records when editing so removed students are cleaned up
    const existingAttMap = new Map<string, AttendanceRecord>();
    if (!isNew) {
      const scopeUid = actor.role === 'admin' || actor.role === 'kepala_sekolah' ? undefined : actor.uid;
      const existingAtt = await fetchAttendanceByJournal(id, scopeUid);
      for (const rec of existingAtt) {
        existingAttMap.set(rec.studentId, rec);
      }
    }

    const activeStudentIds = new Set<string>();
    for (const entry of attendanceEntries) {
      activeStudentIds.add(entry.studentId);
      const recId = makeSafeId(`${id}_${entry.studentId}`);
      const rRef = doc(db, 'attendance_records', recId);
      const common = {
        status: entry.status,
        note: (entry.note || '').slice(0, 240),
        date: journalData.date,
        classId: makeSafeId(journalData.classId),
        className: journalData.className.slice(0, 60),
        subjectId: makeSafeId(journalData.subjectId),
        subjectName: journalData.subjectName.slice(0, 120),
        isReligionSubject: Boolean(journalData.isReligionSubject),
        religionTarget: journalData.religionTarget || '',
        academicYear: journalData.academicYear.slice(0, 40),
        semester: journalData.semester,
        updatedAt: now,
      };
      if (!isNew && existingAttMap.has(entry.studentId)) {
        batch.update(rRef, common);
      } else {
        batch.set(rRef, {
          ...common,
          journalId: id,
          studentId: makeSafeId(entry.studentId),
          nis: (entry.nis || '').slice(0, 30),
          nisn: (entry.nisn || '').slice(0, 30),
          studentName: entry.studentName.slice(0, 140),
          gender: entry.gender,
          religion: entry.religion,
          authorUid,
          createdAt: now,
        });
      }
    }

    if (!isNew) {
      for (const [stuId, rec] of existingAttMap.entries()) {
        if (!activeStudentIds.has(stuId)) {
          batch.delete(doc(db, 'attendance_records', rec.id));
        }
      }
    }

    await batch.commit();

    const relLabel = journalData.isReligionSubject
      ? ` [Filter Agama: ${journalData.religionTarget}]`
      : '';
    await logAudit(
      actor,
      isNew ? 'create' : 'update',
      'journal',
      `${isNew ? 'Menambah' : 'Memperbarui'} jurnal ${journalData.className} — ${journalData.subjectName} (${journalData.date})${relLabel}`,
      id,
      `H:${journalData.presentCount} S:${journalData.sickCount} I:${journalData.permitCount} A:${journalData.absentCount} · Dikecualikan:${journalData.excludedStudentCount}`
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `journals/${id}`);
  }
}

export async function deleteJournalWithAttendance(journal: Journal, actor: ActorInfo): Promise<void> {
  try {
    const scopeUid = actor.role === 'admin' || actor.role === 'kepala_sekolah' ? undefined : actor.uid;
    const att = await fetchAttendanceByJournal(journal.id, scopeUid);
    const batch = writeBatch(db);
    for (const rec of att) {
      batch.delete(doc(db, 'attendance_records', rec.id));
    }
    batch.delete(doc(db, 'journals', journal.id));
    await batch.commit();
    await logAudit(
      actor,
      'delete',
      'journal',
      `Menghapus jurnal ${journal.className} — ${journal.subjectName} (${journal.date})`,
      journal.id
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `journals/${journal.id}`);
  }
}

export async function upsertMasterDoc<T extends Record<string, unknown>>(
  collectionName: 'academic_years' | 'classes' | 'subjects' | 'teachers' | 'students' | 'schedules',
  docId: string | null,
  payload: T,
  actor: ActorInfo,
  summary: string
): Promise<string> {
  const id = docId ? makeSafeId(docId) : generateId(collectionName.slice(0, 3));
  const isNew = !docId;
  try {
    if (isNew) {
      await setDoc(doc(db, collectionName, id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, collectionName, id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
    await logAudit(actor, isNew ? 'create' : 'update', collectionName, summary, id);
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `${collectionName}/${id}`);
  }
}

export async function deleteMasterDoc(
  collectionName: 'academic_years' | 'classes' | 'subjects' | 'teachers' | 'students' | 'schedules',
  docId: string,
  actor: ActorInfo,
  summary: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, docId));
    await logAudit(actor, 'delete', collectionName, summary, docId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

export async function updateUserRole(
  targetUid: string,
  updates: { role: UserRole; active: boolean; nip?: string; subjectSpecialty?: string; homeroomClassId?: string },
  actor: ActorInfo
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role: updates.role,
      active: updates.active,
      nip: (updates.nip || '').slice(0, 40),
      subjectSpecialty: (updates.subjectSpecialty || '').slice(0, 120),
      homeroomClassId: (updates.homeroomClassId || '').slice(0, 128),
      updatedAt: serverTimestamp(),
    });
    if (updates.role === 'admin') {
      await setDoc(doc(db, 'admins', targetUid), {
        uid: targetUid,
        displayName: 'Admin Sekolah',
        createdAt: serverTimestamp(),
      });
    } else if (targetUid !== actor.uid) {
      await deleteDoc(doc(db, 'admins', targetUid)).catch(() => undefined);
    }
    await logAudit(actor, 'update', 'user_role', `Mengubah peran pengguna menjadi ${updates.role}`, targetUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function seedInitialSchoolData(actor: ActorInfo): Promise<{
  classesAdded: number;
  subjectsAdded: number;
  teachersAdded: number;
  studentsAdded: number;
  journalsAdded: number;
}> {
  const now = serverTimestamp();
  const batch = writeBatch(db);

  // 1. Settings
  batch.set(doc(db, 'settings', 'school'), {
    ...DEFAULT_SCHOOL_SETTINGS,
    updatedAt: now,
    updatedByUid: actor.uid,
  });

  // 2. Academic Years
  batch.set(doc(db, 'academic_years', '2025-2026-genap'), {
    name: '2025/2026',
    semester: 'Genap',
    startDate: '2026-01-05',
    endDate: '2026-06-20',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(doc(db, 'academic_years', '2025-2026-ganjil'), {
    name: '2025/2026',
    semester: 'Ganjil',
    startDate: '2025-07-14',
    endDate: '2025-12-20',
    isActive: false,
    createdAt: now,
    updatedAt: now,
  });

  // 3. Classes
  const classDefs = [
    { id: 'kls-x-merdeka-1', name: 'X Merdeka 1', gradeLevel: 'X', major: 'Umum', homeroomTeacherName: 'Nuraini Salasa, S.Pd', homeroomTeacherId: 'guru-nuraini' },
    { id: 'kls-xi-mipa-1', name: 'XI MIPA 1', gradeLevel: 'XI', major: 'MIPA', homeroomTeacherName: 'Drs. Hasanuddin Ibrahim', homeroomTeacherId: 'guru-hasanuddin' },
    { id: 'kls-xii-ips-1', name: 'XII IPS 1', gradeLevel: 'XII', major: 'IPS', homeroomTeacherName: 'Yuliana Pattinasarany, S.Pd', homeroomTeacherId: 'guru-yuliana' },
  ];
  for (const c of classDefs) {
    batch.set(doc(db, 'classes', c.id), {
      name: c.name,
      gradeLevel: c.gradeLevel,
      major: c.major,
      homeroomTeacherId: c.homeroomTeacherId,
      homeroomTeacherName: c.homeroomTeacherName,
      academicYearId: '2025-2026-genap',
      createdAt: now,
      updatedAt: now,
    });
  }

  // 4. Subjects (General + Religion subjects for every faith)
  const subjectDefs: Array<{ id: string; code: string; name: string; category: Subject['category']; religionTarget: '' | Student['religion']; hoursPerWeek: number }> = [
    { id: 'mpl-pai', code: 'PAI', name: 'Pendidikan Agama Islam', category: 'agama', religionTarget: 'Islam', hoursPerWeek: 3 },
    { id: 'mpl-pak', code: 'PAK', name: 'Pendidikan Agama Kristen', category: 'agama', religionTarget: 'Kristen', hoursPerWeek: 3 },
    { id: 'mpl-pakat', code: 'PAKAT', name: 'Pendidikan Agama Katolik', category: 'agama', religionTarget: 'Katolik', hoursPerWeek: 3 },
    { id: 'mpl-pah', code: 'PAH', name: 'Pendidikan Agama Hindu', category: 'agama', religionTarget: 'Hindu', hoursPerWeek: 3 },
    { id: 'mpl-mtk', code: 'MTK', name: 'Matematika', category: 'umum', religionTarget: '', hoursPerWeek: 4 },
    { id: 'mpl-bind', code: 'BIND', name: 'Bahasa Indonesia', category: 'umum', religionTarget: '', hoursPerWeek: 4 },
    { id: 'mpl-bing', code: 'BING', name: 'Bahasa Inggris', category: 'umum', religionTarget: '', hoursPerWeek: 3 },
    { id: 'mpl-bio', code: 'BIO', name: 'Biologi', category: 'peminatan', religionTarget: '', hoursPerWeek: 4 },
    { id: 'mpl-sej', code: 'SEJ', name: 'Sejarah', category: 'umum', religionTarget: '', hoursPerWeek: 2 },
  ];
  for (const s of subjectDefs) {
    batch.set(doc(db, 'subjects', s.id), {
      code: s.code,
      name: s.name,
      category: s.category,
      religionTarget: s.religionTarget,
      hoursPerWeek: s.hoursPerWeek,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 5. Teachers
  const teacherDefs: Array<{ id: string; nip: string; name: string; gender: 'L' | 'P'; roleLabel: UserRole; subjectNames: string; homeroomClassId: string }> = [
    { id: 'guru-karsina', nip: '198105052007012027', name: 'Karsina Mahmud, S.Pd', gender: 'P', roleLabel: 'kepala_sekolah', subjectNames: 'Kepala Sekolah', homeroomClassId: '' },
    { id: 'guru-hasanuddin', nip: '198403122010011005', name: 'Drs. Hasanuddin Ibrahim', gender: 'L', roleLabel: 'wali_kelas', subjectNames: 'Pendidikan Agama Islam', homeroomClassId: 'kls-xi-mipa-1' },
    { id: 'guru-yuliana', nip: '198907182015022003', name: 'Yuliana Pattinasarany, S.Pd', gender: 'P', roleLabel: 'wali_kelas', subjectNames: 'Pendidikan Agama Kristen', homeroomClassId: 'kls-xii-ips-1' },
    { id: 'guru-nuraini', nip: '199104212019032011', name: 'Nuraini Salasa, S.Pd', gender: 'P', roleLabel: 'wali_kelas', subjectNames: 'Matematika', homeroomClassId: 'kls-x-merdeka-1' },
    { id: 'guru-faisal', nip: '198711092014021004', name: 'Faisal Albaar, S.Pd', gender: 'L', roleLabel: 'guru', subjectNames: 'Bahasa Indonesia, Sejarah', homeroomClassId: '' },
  ];
  for (const t of teacherDefs) {
    batch.set(doc(db, 'teachers', t.id), {
      nip: t.nip,
      name: t.name,
      gender: t.gender,
      roleLabel: t.roleLabel,
      subjectNames: t.subjectNames,
      homeroomClassId: t.homeroomClassId,
      linkedUid: '',
      createdAt: now,
      updatedAt: now,
    });
  }

  // 6. Diverse Students (demonstrating multi-religion class composition typical of Tidore / Halmahera)
  const studentDefs: Array<{ id: string; nis: string; nisn: string; fullName: string; gender: 'L' | 'P'; classId: string; className: string; religion: Student['religion'] }> = [
    { id: 'stu-01', nis: '2526001', nisn: '0091000101', fullName: 'Ahmad Fauzi Daud', gender: 'L', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Islam' },
    { id: 'stu-02', nis: '2526002', nisn: '0091000102', fullName: 'Siti Rahmawati Usman', gender: 'P', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Islam' },
    { id: 'stu-03', nis: '2526003', nisn: '0091000103', fullName: 'M. Rizki Abdurrahman', gender: 'L', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Islam' },
    { id: 'stu-04', nis: '2526004', nisn: '0091000104', fullName: 'Nurhaliza Hi. Yusuf', gender: 'P', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Islam' },
    { id: 'stu-05', nis: '2526005', nisn: '0091000105', fullName: 'Firdaus Sangaji', gender: 'L', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Islam' },
    { id: 'stu-06', nis: '2526006', nisn: '0091000106', fullName: 'Maria Kristina Lado', gender: 'P', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Kristen' },
    { id: 'stu-07', nis: '2526007', nisn: '0091000107', fullName: 'Daniel Tutuhatunewa', gender: 'L', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Kristen' },
    { id: 'stu-08', nis: '2526008', nisn: '0091000108', fullName: 'Grace Natalia Sipahelut', gender: 'P', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Kristen' },
    { id: 'stu-09', nis: '2526009', nisn: '0091000109', fullName: 'Yohanes Fransiskus', gender: 'L', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Katolik' },
    { id: 'stu-10', nis: '2526010', nisn: '0091000110', fullName: 'Klara Margaretha', gender: 'P', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Katolik' },
    { id: 'stu-11', nis: '2526011', nisn: '0091000111', fullName: 'I Putu Arya Wibawa', gender: 'L', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Hindu' },
    { id: 'stu-12', nis: '2526012', nisn: '0091000112', fullName: 'Aulia Putri Karim', gender: 'P', classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', religion: 'Islam' },
    { id: 'stu-13', nis: '2425101', nisn: '0082000201', fullName: 'Ramadhan Alting', gender: 'L', classId: 'kls-xi-mipa-1', className: 'XI MIPA 1', religion: 'Islam' },
    { id: 'stu-14', nis: '2425102', nisn: '0082000202', fullName: 'Dewi Anggraini Soleman', gender: 'P', classId: 'kls-xi-mipa-1', className: 'XI MIPA 1', religion: 'Islam' },
    { id: 'stu-15', nis: '2425103', nisn: '0082000203', fullName: 'Hafiz Al-Fathir', gender: 'L', classId: 'kls-xi-mipa-1', className: 'XI MIPA 1', religion: 'Islam' },
    { id: 'stu-16', nis: '2425104', nisn: '0082000204', fullName: 'Elisabeth Naomi Katuuk', gender: 'P', classId: 'kls-xi-mipa-1', className: 'XI MIPA 1', religion: 'Kristen' },
    { id: 'stu-17', nis: '2425105', nisn: '0082000205', fullName: 'Stevanus Wuarlela', gender: 'L', classId: 'kls-xi-mipa-1', className: 'XI MIPA 1', religion: 'Kristen' },
    { id: 'stu-18', nis: '2425106', nisn: '0082000206', fullName: 'Theresia Lusia Ngelo', gender: 'P', classId: 'kls-xi-mipa-1', className: 'XI MIPA 1', religion: 'Katolik' },
  ];
  for (const s of studentDefs) {
    batch.set(doc(db, 'students', s.id), {
      ...s,
      status: 'aktif',
      createdAt: now,
      updatedAt: now,
    });
  }

  // 7. Sample Schedules
  const schedDefs = [
    { id: 'sch-1', day: 'Senin', periodStart: 1, periodEnd: 2, classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', subjectId: 'mpl-mtk', subjectName: 'Matematika', teacherId: 'guru-nuraini', teacherName: 'Nuraini Salasa, S.Pd', room: 'R.101' },
    { id: 'sch-2', day: 'Selasa', periodStart: 3, periodEnd: 5, classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', subjectId: 'mpl-pai', subjectName: 'Pendidikan Agama Islam', teacherId: 'guru-hasanuddin', teacherName: 'Drs. Hasanuddin Ibrahim', room: 'Musholla / R.101' },
    { id: 'sch-3', day: 'Selasa', periodStart: 3, periodEnd: 5, classId: 'kls-x-merdeka-1', className: 'X Merdeka 1', subjectId: 'mpl-pak', subjectName: 'Pendidikan Agama Kristen', teacherId: 'guru-yuliana', teacherName: 'Yuliana Pattinasarany, S.Pd', room: 'R. Agama Kristen' },
    { id: 'sch-4', day: 'Rabu', periodStart: 1, periodEnd: 2, classId: 'kls-xi-mipa-1', className: 'XI MIPA 1', subjectId: 'mpl-bind', subjectName: 'Bahasa Indonesia', teacherId: 'guru-faisal', teacherName: 'Faisal Albaar, S.Pd', room: 'R.201' },
  ];
  for (const sc of schedDefs) {
    batch.set(doc(db, 'schedules', sc.id), {
      ...sc,
      academicYearId: '2025-2026-genap',
      createdAt: now,
      updatedAt: now,
    });
  }

  // 8. Sample Journals + Attendance (showing both General & Religion-filtered sessions!)
  const xm1 = studentDefs.filter((s) => s.classId === 'kls-x-merdeka-1');
  const xm1Islam = xm1.filter((s) => s.religion === 'Islam');
  const xm1Kristen = xm1.filter((s) => s.religion === 'Kristen');

  // Journal 1: PAI X Merdeka 1 (filtered to Islam only!)
  batch.set(doc(db, 'journals', 'jrn-seed-pai-1'), {
    date: '2026-02-10',
    periodStart: 3,
    periodEnd: 5,
    periodLabel: 'Jam ke-3–5',
    classId: 'kls-x-merdeka-1',
    className: 'X Merdeka 1',
    subjectId: 'mpl-pai',
    subjectName: 'Pendidikan Agama Islam',
    isReligionSubject: true,
    religionTarget: 'Islam',
    teacherId: 'guru-hasanuddin',
    teacherName: 'Drs. Hasanuddin Ibrahim',
    teacherNip: '198403122010011005',
    academicYear: '2025/2026',
    semester: 'Genap',
    topic: 'Memahami Makna Q.S. Al-Isra ayat 32 dan Larangan Pergaulan Bebas',
    method: 'Diskusi Kelompok & Tadarus Bersama',
    notes: 'Siswa aktif berdiskusi mengenai dampak sosial. Siswa non-Islam mengikuti kelas agama masing-masing.',
    homework: 'Resume 1 halaman tentang hikmah menjaga kehormatan diri',
    status: 'terlaksana',
    presentCount: xm1Islam.length - 1,
    sickCount: 1,
    permitCount: 0,
    absentCount: 0,
    dispensationCount: 0,
    lateCount: 0,
    eligibleStudentCount: xm1Islam.length,
    excludedStudentCount: xm1.length - xm1Islam.length,
    authorUid: actor.uid,
    createdAt: now,
    updatedAt: now,
  });

  xm1Islam.forEach((s, idx) => {
    const status = idx === 2 ? 'S' : 'H';
    batch.set(doc(db, 'attendance_records', `jrn-seed-pai-1_${s.id}`), {
      journalId: 'jrn-seed-pai-1',
      studentId: s.id,
      nis: s.nis,
      nisn: s.nisn,
      studentName: s.fullName,
      gender: s.gender,
      religion: s.religion,
      status,
      note: idx === 2 ? 'Demam (surat dokter)' : '',
      date: '2026-02-10',
      classId: s.classId,
      className: s.className,
      subjectId: 'mpl-pai',
      subjectName: 'Pendidikan Agama Islam',
      isReligionSubject: true,
      religionTarget: 'Islam',
      academicYear: '2025/2026',
      semester: 'Genap',
      authorUid: actor.uid,
      createdAt: now,
      updatedAt: now,
    });
  });

  // Journal 2: PAK X Merdeka 1 (filtered to Kristen only!)
  batch.set(doc(db, 'journals', 'jrn-seed-pak-1'), {
    date: '2026-02-10',
    periodStart: 3,
    periodEnd: 5,
    periodLabel: 'Jam ke-3–5',
    classId: 'kls-x-merdeka-1',
    className: 'X Merdeka 1',
    subjectId: 'mpl-pak',
    subjectName: 'Pendidikan Agama Kristen',
    isReligionSubject: true,
    religionTarget: 'Kristen',
    teacherId: 'guru-yuliana',
    teacherName: 'Yuliana Pattinasarany, S.Pd',
    teacherNip: '198907182015022003',
    academicYear: '2025/2026',
    semester: 'Genap',
    topic: 'Hidup yang Dipimpin oleh Roh Kudus dalam Pergaulan Remaja',
    method: 'Refleksi & Tanya Jawab',
    notes: 'Seluruh siswa beragama Kristen hadir tepat waktu dan mengikuti pembelajaran dengan baik.',
    homework: 'Menuliskan refleksi pribadi terkait buah-buah Roh',
    status: 'terlaksana',
    presentCount: xm1Kristen.length,
    sickCount: 0,
    permitCount: 0,
    absentCount: 0,
    dispensationCount: 0,
    lateCount: 0,
    eligibleStudentCount: xm1Kristen.length,
    excludedStudentCount: xm1.length - xm1Kristen.length,
    authorUid: actor.uid,
    createdAt: now,
    updatedAt: now,
  });

  xm1Kristen.forEach((s) => {
    batch.set(doc(db, 'attendance_records', `jrn-seed-pak-1_${s.id}`), {
      journalId: 'jrn-seed-pak-1',
      studentId: s.id,
      nis: s.nis,
      nisn: s.nisn,
      studentName: s.fullName,
      gender: s.gender,
      religion: s.religion,
      status: 'H',
      note: '',
      date: '2026-02-10',
      classId: s.classId,
      className: s.className,
      subjectId: 'mpl-pak',
      subjectName: 'Pendidikan Agama Kristen',
      isReligionSubject: true,
      religionTarget: 'Kristen',
      academicYear: '2025/2026',
      semester: 'Genap',
      authorUid: actor.uid,
      createdAt: now,
      updatedAt: now,
    });
  });

  // Journal 3: Matematika X Merdeka 1 (ALL students!)
  batch.set(doc(db, 'journals', 'jrn-seed-mtk-1'), {
    date: '2026-02-09',
    periodStart: 1,
    periodEnd: 2,
    periodLabel: 'Jam ke-1–2',
    classId: 'kls-x-merdeka-1',
    className: 'X Merdeka 1',
    subjectId: 'mpl-mtk',
    subjectName: 'Matematika',
    isReligionSubject: false,
    religionTarget: '',
    teacherId: 'guru-nuraini',
    teacherName: 'Nuraini Salasa, S.Pd',
    teacherNip: '199104212019032011',
    academicYear: '2025/2026',
    semester: 'Genap',
    topic: 'Sistem Persamaan Linear Tiga Variabel (SPLTV) — Metode Eliminasi',
    method: 'Problem Based Learning & Latihan Terbimbing',
    notes: 'Siswa mengerjakan soal kontekstual dengan antusias; 1 siswa belum hadir tanpa keterangan.',
    homework: 'Latihan Buku Paket halaman 48 nomor 1–5',
    status: 'terlaksana',
    presentCount: xm1.length - 2,
    sickCount: 0,
    permitCount: 1,
    absentCount: 1,
    dispensationCount: 0,
    lateCount: 0,
    eligibleStudentCount: xm1.length,
    excludedStudentCount: 0,
    authorUid: actor.uid,
    createdAt: now,
    updatedAt: now,
  });

  xm1.forEach((s, idx) => {
    const status: AttendanceRecord['status'] = idx === 4 ? 'A' : idx === 8 ? 'I' : 'H';
    batch.set(doc(db, 'attendance_records', `jrn-seed-mtk-1_${s.id}`), {
      journalId: 'jrn-seed-mtk-1',
      studentId: s.id,
      nis: s.nis,
      nisn: s.nisn,
      studentName: s.fullName,
      gender: s.gender,
      religion: s.religion,
      status,
      note: idx === 4 ? 'Tanpa keterangan' : idx === 8 ? 'Izin keluarga' : '',
      date: '2026-02-09',
      classId: s.classId,
      className: s.className,
      subjectId: 'mpl-mtk',
      subjectName: 'Matematika',
      isReligionSubject: false,
      religionTarget: '',
      academicYear: '2025/2026',
      semester: 'Genap',
      authorUid: actor.uid,
      createdAt: now,
      updatedAt: now,
    });
  });

  await batch.commit();
  await logAudit(
    actor,
    'import',
    'seed_data',
    'Mengisi data awal contoh SMA NEGERI 14 KOTA TIDORE KEPULAUAN (kelas, mapel agama & umum, guru, 18 siswa multi-agama, 3 jurnal)',
    'seed'
  );

  return {
    classesAdded: classDefs.length,
    subjectsAdded: subjectDefs.length,
    teachersAdded: teacherDefs.length,
    studentsAdded: studentDefs.length,
    journalsAdded: 3,
  };
}

export async function exportFullBackupJson(): Promise<string> {
  const [settings, logos, master, journals, attendance] = await Promise.all([
    loadSchoolSettings(),
    loadSchoolLogos(),
    fetchAllMasterData(),
    fetchJournals(1000),
    fetchAttendanceRecords(3000),
  ]);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      school: settings.schoolName,
      settings,
      logos: { ...logos, leftDataUrl: logos.leftDataUrl ? '[embedded]' : '', rightDataUrl: logos.rightDataUrl ? '[embedded]' : '' },
      academicYears: master.academicYears,
      classes: master.classes,
      subjects: master.subjects,
      teachers: master.teachers,
      students: master.students,
      schedules: master.schedules,
      journals,
      attendanceRecords: attendance,
    },
    null,
    2
  );
}
