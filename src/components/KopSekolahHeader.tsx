import React from 'react';
import { ProjectProfile } from '../types';

export function resolveKopBaris1(profile: ProjectProfile): string {
  const custom = (profile.kopBaris1 || '').trim();
  if (custom) return custom.toUpperCase();
  const kab = (profile.kabupaten || '').trim().toUpperCase();
  if (!kab) return 'PEMERINTAH KABUPATEN';
  if (kab.startsWith('PEMERINTAH')) return kab;
  if (kab.startsWith('KAB.')) return `PEMERINTAH KABUPATEN ${kab.slice(4).trim()}`;
  if (kab.startsWith('KABUPATEN')) return `PEMERINTAH ${kab}`;
  if (kab.startsWith('KOTA')) return `PEMERINTAH ${kab}`;
  return `PEMERINTAH KABUPATEN ${kab}`;
}

export function resolveKopBaris2(profile: ProjectProfile): string {
  const custom = (profile.kopBaris2 || '').trim();
  if (custom) return custom.toUpperCase();
  return 'KOORDINATOR UPT DINAS PENDIDIKAN DAN KEBUDAYAAN';
}

export function resolveKopBaris3(profile: ProjectProfile): string {
  const custom = (profile.kopBaris3 || '').trim();
  if (custom) return custom.toUpperCase();
  const kec = (profile.kecamatan || '').trim().toUpperCase();
  if (!kec) return 'KECAMATAN';
  if (kec.startsWith('KEC.')) return `KECAMATAN ${kec.slice(4).trim()}`;
  if (kec.startsWith('KECAMATAN')) return kec;
  return `KECAMATAN ${kec}`;
}

export function resolveKopAlamatDisplay(profile: ProjectProfile): string {
  const rawAlamat = (profile.alamat || '').trim();
  const kecRaw = (profile.kecamatan || '').trim();
  const kodePos = (profile.kopKodePos || '').trim();

  let line = rawAlamat;
  if (line && !/^alamat\b/i.test(line)) {
    line = `Alamat ${line}`;
  } else if (!line) {
    line = 'Alamat Sekolah';
  }

  if (kecRaw) {
    const kecShort = kecRaw.replace(/^kecamatan\s+/i, 'Kec. ').replace(/^kec\.?\s*/i, 'Kec. ');
    const kecPlain = kecRaw.replace(/^(?:kecamatan|kec\.?)\s*/i, '').trim();
    if (kecPlain && !line.toLowerCase().includes(kecPlain.toLowerCase())) {
      line = `${line} ${kecShort}`;
    }
  }

  if (kodePos && !line.toLowerCase().includes(kodePos.toLowerCase())) {
    line = `${line} Kode POS ${kodePos}`;
  }

  return line;
}

const DEFAULT_LOGO_PEMDA_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 132">
    <path d="M12 14 L60 4 L108 14 L106 72 C104 102 82 120 60 128 C38 120 16 102 14 72 Z" fill="#1e3a8a" stroke="#eab308" stroke-width="5"/>
    <path d="M20 21 L60 12 L100 21 L98 70 C96 95 78 111 60 118 C42 111 24 95 22 70 Z" fill="#065f46" stroke="#fbbf24" stroke-width="2.5"/>
    <path d="M60 12 L100 21 L98 70 C96 95 78 111 60 118 Z" fill="#ca8a04" opacity="0.88"/>
    <circle cx="60" cy="54" r="21" fill="#0284c7" stroke="#fef08a" stroke-width="2.5"/>
    <path d="M40 58 Q60 48 80 58 L77 68 Q60 62 43 68 Z" fill="#064e3b"/>
    <polygon points="60,21 63,29 72,29 65,34 67,42 60,37 53,42 55,34 48,29 57,29" fill="#fef08a"/>
    <path d="M27 38 Q22 65 38 92" fill="none" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>
    <path d="M93 38 Q98 65 82 92" fill="none" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/>
    <path d="M32 98 Q60 110 88 98 L84 108 Q60 119 36 108 Z" fill="#ffffff" stroke="#1e293b" stroke-width="1.5"/>
  </svg>`
)}`;

const DEFAULT_LOGO_TUTWURI_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <polygon points="60,6 112,42 94,108 26,108 8,42" fill="#1d4ed8" stroke="#0f172a" stroke-width="3.5"/>
    <polygon points="60,13 105,45 89,102 31,102 15,45" fill="#1e40af" stroke="#93c5fd" stroke-width="1.5"/>
    <path d="M31 37 Q60 22 89 37" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.9"/>
    <text x="60" y="34" text-anchor="middle" font-family="Arial, sans-serif" font-size="8.2" font-weight="bold" fill="#ffffff" letter-spacing="0.4">TUT WURI HANDAYANI</text>
    <path d="M60 40 C55 48 53 56 54 67 L66 67 C67 56 65 48 60 40 Z" fill="#facc15" stroke="#ffffff" stroke-width="1.5"/>
    <path d="M60 44 C57 50 56 57 58 64 L62 64 C64 57 63 50 60 44 Z" fill="#fef08a"/>
    <path d="M52 54 C39 50 28 56 26 68 C34 65 43 66 51 71 Z" fill="#ffffff"/>
    <path d="M68 54 C81 50 92 56 94 68 C86 65 77 66 69 71 Z" fill="#ffffff"/>
    <path d="M46 68 C35 67 27 72 28 82 C36 78 44 79 51 82 Z" fill="#e2e8f0"/>
    <path d="M74 68 C85 67 93 72 92 82 C84 78 76 79 69 82 Z" fill="#e2e8f0"/>
    <path d="M38 83 L60 90 L82 83 L80 94 L60 99 L40 94 Z" fill="#ffffff" stroke="#1e293b" stroke-width="1.2"/>
    <line x1="60" y1="89" x2="60" y2="99" stroke="#1e3a8a" stroke-width="1.5"/>
  </svg>`
)}`;

interface KopSekolahHeaderProps {
  profile: ProjectProfile;
  className?: string;
}

export const KopSekolahHeader: React.FC<KopSekolahHeaderProps> = ({
  profile,
  className = '',
}) => {
  const showLeftLogo = profile.kopShowLogoKiri !== false;
  const showRightLogo = profile.kopShowLogoKanan !== false;

  const leftLogoSrc = profile.kopLogoKiri || DEFAULT_LOGO_PEMDA_SVG;
  const rightLogoSrc = profile.kopLogoKanan || DEFAULT_LOGO_TUTWURI_SVG;

  const line1 = resolveKopBaris1(profile);
  const line2 = resolveKopBaris2(profile);
  const line3 = resolveKopBaris3(profile);
  const schoolName = (profile.namaSekolah || 'NAMA SEKOLAH').trim().toUpperCase();
  const addressLine = resolveKopAlamatDisplay(profile);

  return (
    <div className={`w-full text-black ${className}`}>
      <div className="flex items-center justify-between gap-3 sm:gap-5 px-1">
        {/* Logo Kiri (Daerah / Kabupaten) */}
        <div className="w-14 h-16 sm:w-20 sm:h-20 shrink-0 flex items-center justify-center">
          {showLeftLogo && (
            <img
              src={leftLogoSrc}
              alt="Logo Pemerintah Daerah"
              className="w-14 h-16 sm:w-[74px] sm:h-[78px] object-contain"
            />
          )}
        </div>

        {/* Teks Kop Tengah */}
        <div className="flex-1 text-center leading-tight min-w-0">
          {line1 && (
            <p className="text-[12px] sm:text-[15px] font-bold uppercase tracking-wide text-black">
              {line1}
            </p>
          )}
          {line2 && (
            <p className="text-[11.5px] sm:text-[14px] font-bold uppercase tracking-wide text-black">
              {line2}
            </p>
          )}
          {line3 && (
            <p className="text-[11.5px] sm:text-[14px] font-bold uppercase tracking-wide text-black">
              {line3}
            </p>
          )}
          <p className="text-[15px] sm:text-[19px] font-black uppercase tracking-wider text-black mt-0.5">
            {schoolName}
          </p>
          <p className="text-[10.5px] sm:text-[12.5px] italic font-normal text-black mt-0.5">
            {addressLine}
          </p>
        </div>

        {/* Logo Kanan (Tut Wuri Handayani / Sekolah) */}
        <div className="w-14 h-16 sm:w-20 sm:h-20 shrink-0 flex items-center justify-center">
          {showRightLogo && (
            <img
              src={rightLogoSrc}
              alt="Logo Tut Wuri Handayani"
              className="w-14 h-16 sm:w-[74px] sm:h-[78px] object-contain"
            />
          )}
        </div>
      </div>

      {/* Garis Ganda Resmi Kop Surat */}
      <div className="mt-2.5 border-t-[3px] border-b border-black h-[5px] w-full" />
    </div>
  );
};
