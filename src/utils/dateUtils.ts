export const BULAN_LIST = [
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
] as const;

const EN_MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0, januari: 0,
  feb: 1, february: 1, februari: 1,
  mar: 2, march: 2, maret: 2,
  apr: 3, april: 3,
  may: 4, mei: 4,
  jun: 5, june: 5, juni: 5,
  jul: 6, july: 6, juli: 6,
  aug: 7, august: 7, agustus: 7, agt: 7, agu: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, oktober: 9, okt: 9,
  nov: 10, november: 10, nopember: 10,
  dec: 11, december: 11, desember: 11, des: 11,
};

export const HARI_LIST = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Convert any date representation ("11 Agustus 2026", "Senin, 31 Agustus 2026",
 * "2026-08-11", "1-Aug-2025", "11/08/2026", or Date) into "DD/MM/YYYY" (e.g. "11/08/2026").
 * Also converts ranges like "19 Agustus s.d 2 September 2026" -> "19/08/2026 s.d 02/09/2026".
 */
export function formatToSlashDate(input: string | Date): string {
  if (!input) return '';

  if (input instanceof Date) {
    if (isNaN(input.getTime())) return '';
    return `${pad2(input.getDate())}/${pad2(input.getMonth() + 1)}/${input.getFullYear()}`;
  }

  const raw = String(input).trim();
  if (!raw) return '';

  // Handle date range with "s.d" or "s/d"
  if (/\bs\.?d\.?\b|\bs\/d\b/i.test(raw)) {
    const yearMatch = raw.match(/\b(20\d{2})\b/);
    const fallbackYear = yearMatch ? yearMatch[1] : '2026';
    const parts = raw.split(/\s+(?:s\.?d\.?|s\/d)\s+/i);
    if (parts.length === 2) {
      let left = parts[0].trim();
      const right = parts[1].trim();
      // If left doesn't have year, append year or month+year from right
      if (!/\b20\d{2}\b/.test(left)) {
        const rightMonthYear = extractMonthAndYear(right);
        const leftHasMonth = Object.keys(EN_MONTH_MAP).some((m) =>
          new RegExp(`\\b${m}\\b`, 'i').test(left)
        );
        if (leftHasMonth) {
          left = `${left} ${rightMonthYear?.year || fallbackYear}`;
        } else if (rightMonthYear) {
          left = `${left} ${rightMonthYear.month} ${rightMonthYear.year}`;
        }
      }
      return `${formatToSlashDate(left)} s.d ${formatToSlashDate(right)}`;
    }
  }

  // Strip optional day name prefix like "Senin, " or "Sabtu, "
  const cleaned = raw.replace(/^[A-Za-z]+,\s*/, '').trim();

  // 1. Already DD/MM/YYYY or D/M/YYYY
  const slashMatch = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slashMatch) {
    const d = parseInt(slashMatch[1], 10);
    const m = parseInt(slashMatch[2], 10);
    const y = parseInt(slashMatch[3], 10);
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      return `${pad2(d)}/${pad2(m)}/${y}`;
    }
  }

  // 1b. DD/MM/YY or D/M/YY -> assume 20YY
  const shortSlashMatch = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2})$/);
  if (shortSlashMatch) {
    const d = parseInt(shortSlashMatch[1], 10);
    const m = parseInt(shortSlashMatch[2], 10);
    const yy = parseInt(shortSlashMatch[3], 10);
    const y = 2000 + yy;
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      return `${pad2(d)}/${pad2(m)}/${y}`;
    }
  }

  // 2. ISO YYYY-MM-DD
  const isoMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      return `${pad2(d)}/${pad2(m)}/${y}`;
    }
  }

  // 3. "11 Agustus 2026" or "1-Aug-2025" or "11 Agustus"
  const textMatch = cleaned.match(/^(\d{1,2})[\s\-\/]+([A-Za-z]+)[\s\-\/]+(\d{4})$/);
  if (textMatch) {
    const d = parseInt(textMatch[1], 10);
    const mName = textMatch[2].toLowerCase();
    const y = parseInt(textMatch[3], 10);
    const mIdx = EN_MONTH_MAP[mName];
    if (!isNaN(d) && mIdx !== undefined && !isNaN(y)) {
      return `${pad2(d)}/${pad2(mIdx + 1)}/${y}`;
    }
  }

  // 4. Fallback Date constructor
  const dateObj = new Date(cleaned);
  if (!isNaN(dateObj.getTime())) {
    return `${pad2(dateObj.getDate())}/${pad2(dateObj.getMonth() + 1)}/${dateObj.getFullYear()}`;
  }

  return raw;
}

/**
 * Format ISO date string (YYYY-MM-DD) or Date or Indonesian date to "DD/MM/YYYY" (e.g. "11/08/2026")
 */
export function formatToIndonesianDate(input: string | Date): string {
  return formatToSlashDate(input);
}

/**
 * Format any date string into Dinas standard "dd/mm/yy" (e.g. "06/07/26")
 */
export function formatToShortSlashDate(input: string | Date): string {
  const full = formatToSlashDate(input);
  const match = full.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (match) {
    return `${match[1]}/${match[2]}/${match[3].slice(-2)}`;
  }
  return full;
}

/**
 * Format a date string (e.g. "31/07/2026") into "Jumat, tanggal 31 Juli 2026"
 */
export function formatClosingDayAndDate(input: string): {
  hari: string;
  tanggalPanjang: string;
  kalimatLengkap: string;
} {
  const iso = indonesianDateToIso(input);
  if (iso) {
    const [yStr, mStr, dStr] = iso.split('-');
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10) - 1;
    const d = parseInt(dStr, 10);
    const dt = new Date(y, m, d);
    const hari = HARI_LIST[dt.getDay()] || 'Jumat';
    const bulan = BULAN_LIST[m] || 'Juli';
    const tanggalPanjang = `${d} ${bulan} ${y}`;
    return {
      hari,
      tanggalPanjang,
      kalimatLengkap: `${hari}, tanggal ${tanggalPanjang}`,
    };
  }
  return {
    hari: 'Senin',
    tanggalPanjang: input,
    kalimatLengkap: input,
  };
}

/**
 * Convert date string ("11/08/2026", "16 Agustus 2026", or "2026-08-16") to ISO "2026-08-16"
 */
export function indonesianDateToIso(str: string): string {
  if (!str) return '';
  const cleaned = str.trim().replace(/^[A-Za-z]+,\s*/, '').trim();

  // 1. DD/MM/YYYY or D/M/YYYY
  const slashMatch = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slashMatch) {
    const day = parseInt(slashMatch[1], 10);
    const month = parseInt(slashMatch[2], 10);
    const year = parseInt(slashMatch[3], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // 1b. DD/MM/YY or D/M/YY -> assume 20YY
  const shortSlashMatch = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2})$/);
  if (shortSlashMatch) {
    const day = parseInt(shortSlashMatch[1], 10);
    const month = parseInt(shortSlashMatch[2], 10);
    const yy = parseInt(shortSlashMatch[3], 10);
    const year = 2000 + yy;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // 2. Already YYYY-MM-DD
  const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return cleaned;
  }

  // 3. "16 Agustus 2026" or "1-Aug-2025"
  const parts = cleaned.split(/[\s\-]+/);
  if (parts.length >= 3) {
    const day = parseInt(parts[0], 10);
    const monthName = parts[1].toLowerCase();
    const year = parseInt(parts[2], 10);
    const monthIndex = EN_MONTH_MAP[monthName];

    if (!isNaN(day) && monthIndex !== undefined && !isNaN(year)) {
      return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
    }
  }

  return '';
}

/**
 * Get closing date for month in DD/MM/YYYY format (e.g. "31/08/2026")
 */
export function getClosingDateForMonth(monthName: string, yearStr: string | number): string {
  const year = typeof yearStr === 'string' ? parseInt(yearStr, 10) || 2026 : yearStr;
  const monthIdx = BULAN_LIST.findIndex(
    (m) => m.toLowerCase() === monthName.trim().toLowerCase()
  );

  if (monthIdx === -1) {
    return `31/08/${year}`;
  }

  // Day 0 of next month is the last day of this month
  const lastDayObj = new Date(year, monthIdx + 1, 0);
  const lastDate = lastDayObj.getDate();

  return `${pad2(lastDate)}/${pad2(monthIdx + 1)}/${year}`;
}

/**
 * Get first date for month in DD/MM/YYYY format (e.g. "01/08/2026")
 */
export function getFirstDateForMonth(monthName: string, yearStr: string | number): string {
  const year = typeof yearStr === 'string' ? parseInt(yearStr, 10) || 2026 : yearStr;
  const monthIdx = BULAN_LIST.findIndex(
    (m) => m.toLowerCase() === monthName.trim().toLowerCase()
  );
  const m = monthIdx >= 0 ? monthIdx + 1 : 8;
  return `01/${pad2(m)}/${year}`;
}

/**
 * Extract Month and Year from a date string (handles "11/08/2026", "16 Agustus 2026", "2026-08-16", etc.)
 */
export function extractMonthAndYear(tanggal: string): { month: string; year: number } | null {
  if (!tanggal) return null;
  const trimmed = tanggal.trim();

  // 1. Try DD/MM/YYYY or D/M/YYYY
  const slashMatch = trimmed.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})/);
  if (slashMatch) {
    const monthIdx = parseInt(slashMatch[2], 10) - 1;
    const year = parseInt(slashMatch[3], 10);
    if (monthIdx >= 0 && monthIdx < 12) {
      return {
        month: BULAN_LIST[monthIdx],
        year,
      };
    }
  }

  // 1b. Try DD/MM/YY or D/M/YY
  const shortSlashMatch = trimmed.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2})(?!\d)/);
  if (shortSlashMatch) {
    const monthIdx = parseInt(shortSlashMatch[2], 10) - 1;
    const year = 2000 + parseInt(shortSlashMatch[3], 10);
    if (monthIdx >= 0 && monthIdx < 12) {
      return {
        month: BULAN_LIST[monthIdx],
        year,
      };
    }
  }

  // 2. Try "DD [Bulan] YYYY" or "[Bulan] YYYY"
  for (const m of BULAN_LIST) {
    if (new RegExp(`\\b${m}\\b`, 'i').test(trimmed)) {
      const yearMatch = trimmed.match(/\b(20\d{2})\b/);
      return {
        month: m,
        year: yearMatch ? parseInt(yearMatch[1], 10) : 2026,
      };
    }
  }

  // 3. Try English short month like "1-Aug-2025"
  const enMatch = trimmed.match(/(\d{1,2})[\s\-]([A-Za-z]{3,9})[\s\-](20\d{2})/);
  if (enMatch) {
    const mIdx = EN_MONTH_MAP[enMatch[2].toLowerCase()];
    const year = parseInt(enMatch[3], 10);
    if (mIdx !== undefined) {
      return {
        month: BULAN_LIST[mIdx],
        year,
      };
    }
  }

  // 4. Try ISO date YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const monthIdx = parseInt(isoMatch[2], 10) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      return {
        month: BULAN_LIST[monthIdx],
        year,
      };
    }
  }

  return null;
}

/**
 * Extract any inline dates written inside text/uraian
 * (e.g. "tanggal 05/06/2026", "05/06/26", "5 Juni 2026")
 * returned as normalized DD/MM/YYYY strings.
 */
export function extractInlineDatesFromText(text: string): string[] {
  if (!text) return [];
  const results: string[] = [];
  const seen = new Set<string>();

  const addDate = (raw: string) => {
    const formatted = formatToSlashDate(raw);
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(formatted) && !seen.has(formatted)) {
      seen.add(formatted);
      results.push(formatted);
    }
  };

  // Match DD/MM/YYYY or DD-MM-YYYY
  const fullSlashRegex = /\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/g;
  let m: RegExpExecArray | null;
  while ((m = fullSlashRegex.exec(text)) !== null) {
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      addDate(`${m[1]}/${m[2]}/${m[3]}`);
    }
  }

  // Match DD/MM/YY
  const shortSlashRegex = /\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2})\b/g;
  while ((m = shortSlashRegex.exec(text)) !== null) {
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      addDate(`${m[1]}/${m[2]}/${m[3]}`);
    }
  }

  // Match "5 Juni 2026" / "19 Agustus 2026"
  const textDateRegex = /\b(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Nopember|Desember)\s+(20\d{2})\b/gi;
  while ((m = textDateRegex.exec(text)) !== null) {
    addDate(`${m[1]} ${m[2]} ${m[3]}`);
  }

  return results;
}

