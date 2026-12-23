import type { AttendanceStatus, JournalExecutionStatus, UserRole } from '../types';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin / Kurikulum',
  guru: 'Guru Mata Pelajaran',
  wali_kelas: 'Wali Kelas',
  kepala_sekolah: 'Kepala Sekolah',
};

export const STATUS_LABELS: Record<AttendanceStatus, string> = {
  H: 'Hadir',
  S: 'Sakit',
  I: 'Izin',
  A: 'Alpha',
  D: 'Dispensasi',
  T: 'Terlambat',
};

export const STATUS_SHORT_CLASSES: Record<AttendanceStatus, string> = {
  H: 'bg-emerald-600 text-white border-emerald-600',
  S: 'bg-sky-600 text-white border-sky-600',
  I: 'bg-amber-600 text-white border-amber-600',
  A: 'bg-rose-600 text-white border-rose-600',
  D: 'bg-indigo-600 text-white border-indigo-600',
  T: 'bg-orange-600 text-white border-orange-600',
};

export const JOURNAL_STATUS_LABELS: Record<JournalExecutionStatus, string> = {
  terlaksana: 'Terlaksana',
  sebagian: 'Sebagian Terlaksana',
  tidak_terlaksana: 'Tidak Terlaksana',
};

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateId(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  if (month < 0 || month > 11 || Number.isNaN(day) || Number.isNaN(year)) {
    return isoDate;
  }
  return `${day} ${months[month]} ${year}`;
}

export function formatPeriodLabel(start: number, end: number): string {
  return start === end ? `Jam ke-${start}` : `Jam ke-${start}–${end}`;
}

export function calcAttendancePercentage(present: number, late: number, dispensation: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round(((present + late + dispensation) / total) * 1000) / 10;
}

export async function compressImageToDataUrl(file: File, maxDim = 220, quality = 0.85): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Format logo harus PNG, JPG, atau WebP.');
  }
  const readerUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gambar tidak valid atau rusak.'));
    el.src = readerUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pemrosesan gambar.');
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let out = canvas.toDataURL('image/png');
  if (out.length > 130000) {
    out = canvas.toDataURL('image/webp', quality);
  }
  if (out.length > 130000) {
    out = canvas.toDataURL('image/jpeg', 0.72);
  }
  if (out.length > 135000) {
    throw new Error('Ukuran file logo terlalu besar setelah dikompresi. Gunakan logo yang lebih sederhana.');
  }
  return out;
}

export function sanitizeText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}
