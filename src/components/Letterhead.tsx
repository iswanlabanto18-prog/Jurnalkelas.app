import {
  DEFAULT_PROVINCE_LOGO,
  DEFAULT_SCHOOL_EMBLEM,
  type SchoolLogos,
  type SchoolSettings,
} from '../types';
import { formatDateId, todayIso } from '../utils/format';

interface LetterheadProps {
  settings: SchoolSettings;
  logos: SchoolLogos;
  documentTitle?: string;
  documentSubtitle?: string;
}

export function Letterhead({ settings, logos, documentTitle, documentSubtitle }: LetterheadProps) {
  const leftSrc = logos.leftDataUrl || DEFAULT_PROVINCE_LOGO;
  const rightSrc = logos.rightDataUrl || DEFAULT_SCHOOL_EMBLEM;
  const showLeft = logos.showLeft !== false && Boolean(leftSrc);
  const showRight = logos.showRight !== false && Boolean(rightSrc);

  return (
    <div className="w-full text-black">
      <div className="flex items-center gap-4">
        <div className="w-[74px] shrink-0 flex items-center justify-center">
          {showLeft ? (
            <img
              src={leftSrc}
              alt="Logo Kiri Sekolah"
              referrerPolicy="no-referrer"
              className="w-[68px] h-[68px] object-contain"
            />
          ) : (
            <div className="w-[68px] h-[68px]" />
          )}
        </div>

        <div className="flex-1 text-center leading-tight">
          {settings.governmentHeader && (
            <p className="text-[11.5pt] font-medium tracking-wide uppercase">
              {settings.governmentHeader}
            </p>
          )}
          {settings.departmentHeader && (
            <p className="text-[11.5pt] font-medium tracking-wide uppercase">
              {settings.departmentHeader}
            </p>
          )}
          <h1 className="text-[15.5pt] font-bold tracking-tight uppercase mt-0.5">
            {settings.schoolName}
          </h1>
          <p className="text-[9.5pt] text-slate-800 mt-1">
            {settings.address}
            {settings.postalCode ? `, Kode Pos ${settings.postalCode}` : ''}
            {settings.npsn ? ` · NPSN: ${settings.npsn}` : ''}
          </p>
          {settings.contactInfo && (
            <p className="text-[9pt] text-slate-700">{settings.contactInfo}</p>
          )}
        </div>

        <div className="w-[74px] shrink-0 flex items-center justify-center">
          {showRight ? (
            <img
              src={rightSrc}
              alt="Logo Kanan Sekolah"
              referrerPolicy="no-referrer"
              className="w-[68px] h-[68px] object-contain"
            />
          ) : (
            <div className="w-[68px] h-[68px]" />
          )}
        </div>
      </div>

      <div className="kop-double-line" />

      {documentTitle && (
        <div className="text-center mb-4">
          <h2 className="text-[12.5pt] font-bold uppercase tracking-wide underline underline-offset-4">
            {documentTitle}
          </h2>
          {documentSubtitle && (
            <p className="text-[9.5pt] text-slate-800 mt-1">{documentSubtitle}</p>
          )}
        </div>
      )}
    </div>
  );
}

interface SignatureBlockProps {
  settings: SchoolSettings;
  teacherName?: string;
  teacherNip?: string;
  teacherLabel?: string;
  printDate?: string;
}

export function SignatureBlock({
  settings,
  teacherName = '.................................',
  teacherNip = '',
  teacherLabel = 'Guru Mata Pelajaran',
  printDate,
}: SignatureBlockProps) {
  const dateLabel = formatDateId(printDate || todayIso());
  return (
    <div className="print-avoid-break mt-8 grid grid-cols-2 gap-8 text-[10pt] text-black">
      <div className="text-left pl-4">
        <p>Mengetahui,</p>
        <p>Kepala Sekolah</p>
        <div className="h-[64px]" />
        <p className="font-bold underline underline-offset-2">{settings.principalName}</p>
        <p className="font-mono text-[9pt] tabular-nums">
          NIP. {settings.principalNip || '-'}
        </p>
      </div>
      <div className="text-left pl-10">
        <p>
          {settings.city || 'Tidore Kepulauan'}, {dateLabel}
        </p>
        <p>{teacherLabel}</p>
        <div className="h-[64px]" />
        <p className="font-bold underline underline-offset-2">{teacherName}</p>
        <p className="font-mono text-[9pt] tabular-nums">
          NIP. {teacherNip || '-'}
        </p>
      </div>
    </div>
  );
}
