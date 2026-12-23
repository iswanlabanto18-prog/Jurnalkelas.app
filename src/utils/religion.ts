import type { Religion, Student, Subject } from '../types';

export const RELIGIONS: Religion[] = [
  'Islam',
  'Kristen',
  'Katolik',
  'Hindu',
  'Buddha',
  'Konghucu',
  'Lainnya',
];

export const RELIGION_BADGE_STYLES: Record<Religion, string> = {
  Islam: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  Kristen: 'text-sky-800 bg-sky-50 border-sky-200',
  Katolik: 'text-indigo-800 bg-indigo-50 border-indigo-200',
  Hindu: 'text-amber-800 bg-amber-50 border-amber-200',
  Buddha: 'text-yellow-800 bg-yellow-50 border-yellow-200',
  Konghucu: 'text-rose-800 bg-rose-50 border-rose-200',
  Lainnya: 'text-slate-700 bg-slate-100 border-slate-200',
};

export function normalizeReligion(raw: string | undefined | null): Religion | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s === 'islam' || s === 'muslim') return 'Islam';
  if (s.includes('protestan') || s === 'kristen' || s.includes('kristen protestan')) return 'Kristen';
  if (s.includes('katolik') || s.includes('katholik')) return 'Katolik';
  if (s.includes('hindu')) return 'Hindu';
  if (s.includes('buddha') || s.includes('budha')) return 'Buddha';
  if (s.includes('konghucu') || s.includes('khonghucu') || s.includes('konfusius')) return 'Konghucu';
  if (s === 'lainnya' || s === 'kepercayaan') return 'Lainnya';
  return null;
}

export function detectReligionSubjectFromName(name: string): Religion | '' {
  const n = name.toLowerCase();
  const isReligionHint =
    n.includes('agama') ||
    n.includes('pai') ||
    n.includes('pak') ||
    n.includes('budi pekerti') ||
    n.includes('pend. agama');
  if (!isReligionHint) return '';
  if (n.includes('islam') || /\bpai\b/.test(n)) return 'Islam';
  if (n.includes('katolik') || n.includes('katholik')) return 'Katolik';
  if (n.includes('kristen') || n.includes('protestan') || /\bpak\b/.test(n)) return 'Kristen';
  if (n.includes('hindu')) return 'Hindu';
  if (n.includes('buddha') || n.includes('budha')) return 'Buddha';
  if (n.includes('konghucu') || n.includes('khonghucu')) return 'Konghucu';
  return '';
}

export function getSubjectReligionRule(subject: Subject | undefined | null): {
  isReligionSubject: boolean;
  religionTarget: '' | Religion;
} {
  if (!subject) return { isReligionSubject: false, religionTarget: '' };
  if (subject.category === 'agama' && subject.religionTarget) {
    return { isReligionSubject: true, religionTarget: subject.religionTarget };
  }
  const detected = detectReligionSubjectFromName(subject.name);
  if (detected) {
    return { isReligionSubject: true, religionTarget: detected };
  }
  return { isReligionSubject: false, religionTarget: '' };
}

export interface ReligionFilterResult {
  eligible: Student[];
  excluded: Student[];
  excludedBreakdown: Array<{ religion: Religion; count: number }>;
  isReligionSubject: boolean;
  religionTarget: '' | Religion;
}

export function filterStudentsForSubject(
  studentsInClass: Student[],
  subject: Subject | undefined | null
): ReligionFilterResult {
  const activeStudents = studentsInClass
    .filter((s) => s.status === 'aktif')
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));

  const rule = getSubjectReligionRule(subject);
  if (!rule.isReligionSubject || !rule.religionTarget) {
    return {
      eligible: activeStudents,
      excluded: [],
      excludedBreakdown: [],
      isReligionSubject: false,
      religionTarget: '',
    };
  }

  const eligible: Student[] = [];
  const excluded: Student[] = [];
  const counts = new Map<Religion, number>();

  for (const s of activeStudents) {
    if (s.religion === rule.religionTarget) {
      eligible.push(s);
    } else {
      excluded.push(s);
      counts.set(s.religion, (counts.get(s.religion) ?? 0) + 1);
    }
  }

  const excludedBreakdown = Array.from(counts.entries())
    .map(([religion, count]) => ({ religion, count }))
    .sort((a, b) => b.count - a.count);

  return {
    eligible,
    excluded,
    excludedBreakdown,
    isReligionSubject: true,
    religionTarget: rule.religionTarget,
  };
}
