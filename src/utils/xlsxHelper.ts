import * as XLSX from 'xlsx';

export function downloadWorkbook(
  sheets: Array<{ name: string; rows: Array<Record<string, string | number>> }>,
  fileName: string,
  format: 'xlsx' | 'csv' = 'xlsx'
): void {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.json_to_sheet(sheet.rows);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  if (format === 'csv') {
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const csv = XLSX.utils.sheet_to_csv(firstSheet);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export async function parseSpreadsheetFile(file: File): Promise<Array<Record<string, string>>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Berkas tidak memiliki lembar kerja (sheet).');
  }
  const ws = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: '',
    raw: false,
  });
  return rawRows.map((row) => {
    const normalized: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      normalized[k.trim()] = String(v ?? '').trim();
    }
    return normalized;
  });
}

export function getColumnValue(row: Record<string, string>, candidates: string[]): string {
  const lowerMap = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    lowerMap.set(k.toLowerCase().replace(/[^a-z0-9]/g, ''), v);
  }
  for (const c of candidates) {
    const norm = c.toLowerCase().replace(/[^a-z0-9]/g, '');
    const found = lowerMap.get(norm);
    if (found !== undefined && found !== '') return found.trim();
  }
  return '';
}

export function downloadStudentTemplate(format: 'xlsx' | 'csv'): void {
  const rows = [
    {
      NIS: '2526001',
      NISN: '0091234501',
      'Nama Lengkap': 'Ahmad Fauzi Tidore',
      'Jenis Kelamin': 'L',
      Kelas: 'X Merdeka 1',
      Agama: 'Islam',
      Status: 'aktif',
    },
    {
      NIS: '2526002',
      NISN: '0091234502',
      'Nama Lengkap': 'Maria Kristina Lado',
      'Jenis Kelamin': 'P',
      Kelas: 'X Merdeka 1',
      Agama: 'Kristen',
      Status: 'aktif',
    },
    {
      NIS: '2526003',
      NISN: '0091234503',
      'Nama Lengkap': 'Yohanes Fransiskus',
      'Jenis Kelamin': 'L',
      Kelas: 'X Merdeka 1',
      Agama: 'Katolik',
      Status: 'aktif',
    },
  ];
  downloadWorkbook([{ name: 'Template_Siswa', rows }], `template_impor_siswa.${format}`, format);
}

export function downloadTeacherTemplate(format: 'xlsx' | 'csv'): void {
  const rows = [
    {
      NIP: '198603122010011005',
      'Nama Lengkap': 'Drs. Hasanuddin Ibrahim',
      'Jenis Kelamin': 'L',
      Peran: 'guru',
      'Mata Pelajaran': 'Pendidikan Agama Islam',
      'Wali Kelas': '',
    },
    {
      NIP: '199007182015022003',
      'Nama Lengkap': 'Nuraini Salasa, S.Pd',
      'Jenis Kelamin': 'P',
      Peran: 'wali_kelas',
      'Mata Pelajaran': 'Matematika',
      'Wali Kelas': 'X Merdeka 1',
    },
  ];
  downloadWorkbook([{ name: 'Template_Guru', rows }], `template_impor_guru.${format}`, format);
}

export function downloadSubjectTemplate(format: 'xlsx' | 'csv'): void {
  const rows = [
    {
      Kode: 'PAI',
      'Nama Mata Pelajaran': 'Pendidikan Agama Islam',
      Kategori: 'agama',
      'Target Agama': 'Islam',
      'Jam Per Minggu': 3,
    },
    {
      Kode: 'PAK',
      'Nama Mata Pelajaran': 'Pendidikan Agama Kristen',
      Kategori: 'agama',
      'Target Agama': 'Kristen',
      'Jam Per Minggu': 3,
    },
    {
      Kode: 'MTK',
      'Nama Mata Pelajaran': 'Matematika',
      Kategori: 'umum',
      'Target Agama': '',
      'Jam Per Minggu': 4,
    },
  ];
  downloadWorkbook([{ name: 'Template_Mapel', rows }], `template_impor_mapel.${format}`, format);
}

export function downloadScheduleTemplate(format: 'xlsx' | 'csv'): void {
  const rows = [
    {
      Hari: 'Senin',
      'Jam Mulai': 1,
      'Jam Selesai': 2,
      Kelas: 'X Merdeka 1',
      'Mata Pelajaran': 'Matematika',
      Guru: 'Nuraini Salasa, S.Pd',
      Ruang: 'R.101',
    },
    {
      Hari: 'Selasa',
      'Jam Mulai': 3,
      'Jam Selesai': 5,
      Kelas: 'X Merdeka 1',
      'Mata Pelajaran': 'Pendidikan Agama Islam',
      Guru: 'Drs. Hasanuddin Ibrahim',
      Ruang: 'R.101 / Musholla',
    },
  ];
  downloadWorkbook([{ name: 'Template_Jadwal', rows }], `template_impor_jadwal.${format}`, format);
}
