import {
  Transaction,
  CustomBahanItem,
  MasterBahanItem,
  AbsenMingguanTukang,
  HariKerjaRecord,
  PekerjaTukang,
  BangunanProyek,
} from '../types';

export const INITIAL_BANGUNAN_LIST: BangunanProyek[] = [
  {
    id: 'bangunan-1',
    nama: 'Pembangunan Laboratorium Komputer dan UKS',
    kode: 'BG-01',
    lokasi: '',
    keterangan: 'Pembangunan Laboratorium Komputer beserta UKS',
  },
  {
    id: 'bangunan-2',
    nama: 'Pembangunan Ruang Perpustakaan',
    kode: 'BG-02',
    lokasi: '',
    keterangan: 'Pembangunan Ruang Perpustakaan Sekolah Beserta Perabotnya',
  },
  {
    id: 'bangunan-3',
    nama: 'Rehabilitasi Ruang Kelas',
    kode: 'BG-03',
    lokasi: '',
    keterangan: 'Rehabilitasi Ruang Kelas Belajar (RKB)',
  },
];

export const EMPTY_BANGUNAN_LIST: BangunanProyek[] = [
  {
    id: 'bangunan-1',
    nama: 'Pekerjaan Pembangunan / Rehabilitasi Sekolah',
    kode: 'BG-01',
    lokasi: '',
    keterangan: 'Pekerjaan Utama',
  },
];

export interface HariKerjaColDef {
  key: keyof HariKerjaRecord;
  weekGroup: 1 | 2;
  dayIndex: number;
  roman: string;
  label: string;
  short: string;
  dayName: string;
}

export const HARI_KERJA_2_MINGGU: HariKerjaColDef[] = [
  // MINGGU I
  { key: 'm1_1', weekGroup: 1, dayIndex: 1, roman: 'I', label: 'Hari I (Mgg 1)', short: 'I', dayName: 'Senin' },
  { key: 'm1_2', weekGroup: 1, dayIndex: 2, roman: 'II', label: 'Hari II (Mgg 1)', short: 'II', dayName: 'Selasa' },
  { key: 'm1_3', weekGroup: 1, dayIndex: 3, roman: 'III', label: 'Hari III (Mgg 1)', short: 'III', dayName: 'Rabu' },
  { key: 'm1_4', weekGroup: 1, dayIndex: 4, roman: 'IV', label: 'Hari IV (Mgg 1)', short: 'IV', dayName: 'Kamis' },
  { key: 'm1_5', weekGroup: 1, dayIndex: 5, roman: 'V', label: 'Hari V (Mgg 1)', short: 'V', dayName: 'Jumat' },
  { key: 'm1_6', weekGroup: 1, dayIndex: 6, roman: 'VI', label: 'Hari VI (Mgg 1)', short: 'VI', dayName: 'Sabtu' },
  { key: 'm1_7', weekGroup: 1, dayIndex: 7, roman: 'VII', label: 'Hari VII (Mgg 1)', short: 'VII', dayName: 'Minggu' },

  // MINGGU II
  { key: 'm2_1', weekGroup: 2, dayIndex: 8, roman: 'I', label: 'Hari I (Mgg 2)', short: 'I', dayName: 'Senin' },
  { key: 'm2_2', weekGroup: 2, dayIndex: 9, roman: 'II', label: 'Hari II (Mgg 2)', short: 'II', dayName: 'Selasa' },
  { key: 'm2_3', weekGroup: 2, dayIndex: 10, roman: 'III', label: 'Hari III (Mgg 2)', short: 'III', dayName: 'Rabu' },
  { key: 'm2_4', weekGroup: 2, dayIndex: 11, roman: 'IV', label: 'Hari IV (Mgg 2)', short: 'IV', dayName: 'Kamis' },
  { key: 'm2_5', weekGroup: 2, dayIndex: 12, roman: 'V', label: 'Hari V (Mgg 2)', short: 'V', dayName: 'Jumat' },
  { key: 'm2_6', weekGroup: 2, dayIndex: 13, roman: 'VI', label: 'Hari VI (Mgg 2)', short: 'VI', dayName: 'Sabtu' },
  { key: 'm2_7', weekGroup: 2, dayIndex: 14, roman: 'VII', label: 'Hari VII (Mgg 2)', short: 'VII', dayName: 'Minggu' },
];

export const HARI_KERJA_KEYS = HARI_KERJA_2_MINGGU;

/**
 * Helper to get day value safely from 2-week record or legacy record
 */
export function getDayValue(h: HariKerjaRecord | undefined, colKey: keyof HariKerjaRecord): number {
  if (!h) return 0;
  if (h[colKey] !== undefined) {
    return Number(h[colKey]) || 0;
  }
  // Migration fallback from 1-week format:
  const legacyMap: Record<string, keyof HariKerjaRecord> = {
    m1_1: 'senin',
    m1_2: 'selasa',
    m1_3: 'rabu',
    m1_4: 'kamis',
    m1_5: 'jumat',
    m1_6: 'sabtu',
    m1_7: 'minggu',
    m2_1: 'senin',
    m2_2: 'selasa',
    m2_3: 'rabu',
    m2_4: 'kamis',
    m2_5: 'jumat',
    m2_6: 'sabtu',
    m2_7: 'minggu',
  };
  const leg = legacyMap[colKey as string];
  if (leg && h[leg] !== undefined) {
    return Number(h[leg]) || 0;
  }
  return 0;
}

/**
 * Jadwal Periode Rekapitulasi Upah Tukang DAK Fisik 2026
 * Mulai dari 19 Agustus 2026 (Minggu 1) berurutan sampai 31 Desember 2026
 */
export interface DakPeriodSchedule {
  periodeKe: number;
  mingguStart: number;
  mingguEnd: number;
  hariTanggal: string;
  tanggalTutup: string;
  subWeek1: {
    mingguKe: number;
    hariTanggal: string;
    tanggalTutup: string;
  };
  subWeek2: {
    mingguKe: number;
    hariTanggal: string;
    tanggalTutup: string;
  };
}

export const LEGACY_SHIFTED_PERIOD_DATES_2026 = new Set<string>([
  '19/08/2026 s.d 02/09/2026',
  '19/08/2026 s.d 26/08/2026',
  '27/08/2026 s.d 02/09/2026',
  '03/09/2026 s.d 16/09/2026',
  '03/09/2026 s.d 09/09/2026',
  '10/09/2026 s.d 16/09/2026',
  '17/09/2026 s.d 30/09/2026',
  '17/09/2026 s.d 23/09/2026',
  '24/09/2026 s.d 30/09/2026',
  '01/10/2026 s.d 14/10/2026',
  '01/10/2026 s.d 07/10/2026',
  '08/10/2026 s.d 14/10/2026',
  '15/10/2026 s.d 28/10/2026',
  '15/10/2026 s.d 21/10/2026',
  '22/10/2026 s.d 28/10/2026',
  '29/10/2026 s.d 11/11/2026',
  '29/10/2026 s.d 04/11/2026',
  '05/11/2026 s.d 11/11/2026',
  '12/11/2026 s.d 25/11/2026',
  '12/11/2026 s.d 18/11/2026',
  '19/11/2026 s.d 25/11/2026',
  '26/11/2026 s.d 09/12/2026',
  '26/11/2026 s.d 02/12/2026',
  '03/12/2026 s.d 09/12/2026',
  '10/12/2026 s.d 23/12/2026',
  '10/12/2026 s.d 16/12/2026',
  '17/12/2026 s.d 23/12/2026',
  '24/12/2026 s.d 31/12/2026',
  '24/12/2026 s.d 30/12/2026',
  '31/12/2026',
]);

export const DAK_FISIK_PERIODS_2026: DakPeriodSchedule[] = [
  {
    periodeKe: 1,
    mingguStart: 1,
    mingguEnd: 2,
    hariTanggal: '19/08/2026 s.d 01/09/2026',
    tanggalTutup: '01/09/2026',
    subWeek1: {
      mingguKe: 1,
      hariTanggal: '19/08/2026 s.d 25/08/2026',
      tanggalTutup: '25/08/2026',
    },
    subWeek2: {
      mingguKe: 2,
      hariTanggal: '26/08/2026 s.d 01/09/2026',
      tanggalTutup: '01/09/2026',
    },
  },
  {
    periodeKe: 2,
    mingguStart: 3,
    mingguEnd: 4,
    hariTanggal: '02/09/2026 s.d 15/09/2026',
    tanggalTutup: '15/09/2026',
    subWeek1: {
      mingguKe: 3,
      hariTanggal: '02/09/2026 s.d 08/09/2026',
      tanggalTutup: '08/09/2026',
    },
    subWeek2: {
      mingguKe: 4,
      hariTanggal: '09/09/2026 s.d 15/09/2026',
      tanggalTutup: '15/09/2026',
    },
  },
  {
    periodeKe: 3,
    mingguStart: 5,
    mingguEnd: 6,
    hariTanggal: '16/09/2026 s.d 29/09/2026',
    tanggalTutup: '29/09/2026',
    subWeek1: {
      mingguKe: 5,
      hariTanggal: '16/09/2026 s.d 22/09/2026',
      tanggalTutup: '22/09/2026',
    },
    subWeek2: {
      mingguKe: 6,
      hariTanggal: '23/09/2026 s.d 29/09/2026',
      tanggalTutup: '29/09/2026',
    },
  },
  {
    periodeKe: 4,
    mingguStart: 7,
    mingguEnd: 8,
    hariTanggal: '30/09/2026 s.d 13/10/2026',
    tanggalTutup: '13/10/2026',
    subWeek1: {
      mingguKe: 7,
      hariTanggal: '30/09/2026 s.d 06/10/2026',
      tanggalTutup: '06/10/2026',
    },
    subWeek2: {
      mingguKe: 8,
      hariTanggal: '07/10/2026 s.d 13/10/2026',
      tanggalTutup: '13/10/2026',
    },
  },
  {
    periodeKe: 5,
    mingguStart: 9,
    mingguEnd: 10,
    hariTanggal: '14/10/2026 s.d 27/10/2026',
    tanggalTutup: '27/10/2026',
    subWeek1: {
      mingguKe: 9,
      hariTanggal: '14/10/2026 s.d 20/10/2026',
      tanggalTutup: '20/10/2026',
    },
    subWeek2: {
      mingguKe: 10,
      hariTanggal: '21/10/2026 s.d 27/10/2026',
      tanggalTutup: '27/10/2026',
    },
  },
  {
    periodeKe: 6,
    mingguStart: 11,
    mingguEnd: 12,
    hariTanggal: '28/10/2026 s.d 10/11/2026',
    tanggalTutup: '10/11/2026',
    subWeek1: {
      mingguKe: 11,
      hariTanggal: '28/10/2026 s.d 03/11/2026',
      tanggalTutup: '03/11/2026',
    },
    subWeek2: {
      mingguKe: 12,
      hariTanggal: '04/11/2026 s.d 10/11/2026',
      tanggalTutup: '10/11/2026',
    },
  },
  {
    periodeKe: 7,
    mingguStart: 13,
    mingguEnd: 14,
    hariTanggal: '11/11/2026 s.d 24/11/2026',
    tanggalTutup: '24/11/2026',
    subWeek1: {
      mingguKe: 13,
      hariTanggal: '11/11/2026 s.d 17/11/2026',
      tanggalTutup: '17/11/2026',
    },
    subWeek2: {
      mingguKe: 14,
      hariTanggal: '18/11/2026 s.d 24/11/2026',
      tanggalTutup: '24/11/2026',
    },
  },
  {
    periodeKe: 8,
    mingguStart: 15,
    mingguEnd: 16,
    hariTanggal: '25/11/2026 s.d 08/12/2026',
    tanggalTutup: '08/12/2026',
    subWeek1: {
      mingguKe: 15,
      hariTanggal: '25/11/2026 s.d 01/12/2026',
      tanggalTutup: '01/12/2026',
    },
    subWeek2: {
      mingguKe: 16,
      hariTanggal: '02/12/2026 s.d 08/12/2026',
      tanggalTutup: '08/12/2026',
    },
  },
  {
    periodeKe: 9,
    mingguStart: 17,
    mingguEnd: 18,
    hariTanggal: '09/12/2026 s.d 22/12/2026',
    tanggalTutup: '22/12/2026',
    subWeek1: {
      mingguKe: 17,
      hariTanggal: '09/12/2026 s.d 15/12/2026',
      tanggalTutup: '15/12/2026',
    },
    subWeek2: {
      mingguKe: 18,
      hariTanggal: '16/12/2026 s.d 22/12/2026',
      tanggalTutup: '22/12/2026',
    },
  },
  {
    periodeKe: 10,
    mingguStart: 19,
    mingguEnd: 20,
    hariTanggal: '23/12/2026 s.d 31/12/2026',
    tanggalTutup: '31/12/2026',
    subWeek1: {
      mingguKe: 19,
      hariTanggal: '23/12/2026 s.d 29/12/2026',
      tanggalTutup: '29/12/2026',
    },
    subWeek2: {
      mingguKe: 20,
      hariTanggal: '30/12/2026 s.d 31/12/2026',
      tanggalTutup: '31/12/2026',
    },
  },
];

export interface IndividualWeekSchedule {
  weekNum: number;
  periodeKe: number;
  subWeek: 1 | 2;
  label: string;
  hariTanggal: string;
  tanggalTutup: string;
}

export const ALL_WEEKS_2026: IndividualWeekSchedule[] = DAK_FISIK_PERIODS_2026.flatMap((sched) => [
  {
    weekNum: sched.subWeek1.mingguKe,
    periodeKe: sched.periodeKe,
    subWeek: 1 as const,
    label: `Minggu ke-${sched.subWeek1.mingguKe} (${sched.subWeek1.hariTanggal})`,
    hariTanggal: sched.subWeek1.hariTanggal,
    tanggalTutup: sched.subWeek1.tanggalTutup,
  },
  {
    weekNum: sched.subWeek2.mingguKe,
    periodeKe: sched.periodeKe,
    subWeek: 2 as const,
    label: `Minggu ke-${sched.subWeek2.mingguKe} (${sched.subWeek2.hariTanggal})`,
    hariTanggal: sched.subWeek2.hariTanggal,
    tanggalTutup: sched.subWeek2.tanggalTutup,
  },
]);

export function getScheduleForWeekNum(weekNum: number): IndividualWeekSchedule | undefined {
  return ALL_WEEKS_2026.find((w) => w.weekNum === weekNum);
}

function pad2Utc(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function parseFlexibleDateToUtc(input: string): Date | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  // YYYY-MM-DD (from <input type="date">)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    ) {
      return dt;
    }
    return null;
  }

  // DD/MM/YYYY or D/M/YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    const y = parseInt(dmyMatch[3], 10);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    ) {
      return dt;
    }
  }

  return null;
}

export function formatUtcToSlashDate(dt: Date): string {
  return `${pad2Utc(dt.getUTCDate())}/${pad2Utc(dt.getUTCMonth() + 1)}/${dt.getUTCFullYear()}`;
}

export function formatUtcToIsoDate(dt: Date): string {
  return `${dt.getUTCFullYear()}-${pad2Utc(dt.getUTCMonth() + 1)}-${pad2Utc(dt.getUTCDate())}`;
}

function addUtcDays(dt: Date, days: number): Date {
  return new Date(dt.getTime() + days * 86_400_000);
}

export function parsePeriodDateBounds(
  hariTanggal: string
): { start: Date; end: Date } | null {
  const raw = (hariTanggal || '').trim();
  if (!raw) return null;
  const parts = raw.split(/\s+(?:s\.?d\.?|s\/d)\s+/i);
  if (parts.length === 2) {
    const start = parseFlexibleDateToUtc(parts[0]);
    const end = parseFlexibleDateToUtc(parts[1]);
    if (start && end && end.getTime() >= start.getTime()) {
      return { start, end };
    }
  } else {
    const single = parseFlexibleDateToUtc(raw);
    if (single) {
      return { start: single, end: single };
    }
  }
  return null;
}

export function extractPeriodStartIsoDate(hariTanggal: string, fallbackIso = '2026-08-19'): string {
  const bounds = parsePeriodDateBounds(hariTanggal);
  return bounds ? formatUtcToIsoDate(bounds.start) : fallbackIso;
}

export function splitPeriodRangeIntoSubWeeks(
  hariTanggal: string,
  periodeKe = 1
): {
  subWeek1: { mingguKe: number; hariTanggal: string; tanggalTutup: string };
  subWeek2: { mingguKe: number; hariTanggal: string; tanggalTutup: string };
} {
  const mggStart = (periodeKe - 1) * 2 + 1;
  const mggEnd = periodeKe * 2;
  const bounds = parsePeriodDateBounds(hariTanggal);

  if (!bounds) {
    const fallbackSched = DAK_FISIK_PERIODS_2026.find((s) => s.periodeKe === periodeKe);
    if (fallbackSched) {
      return {
        subWeek1: { ...fallbackSched.subWeek1, mingguKe: mggStart },
        subWeek2: { ...fallbackSched.subWeek2, mingguKe: mggEnd },
      };
    }
    return {
      subWeek1: {
        mingguKe: mggStart,
        hariTanggal: `Minggu ke-${mggStart}`,
        tanggalTutup: '-',
      },
      subWeek2: {
        mingguKe: mggEnd,
        hariTanggal: `Minggu ke-${mggEnd}`,
        tanggalTutup: '-',
      },
    };
  }

  const w1Start = bounds.start;
  const w1IdealEnd = addUtcDays(w1Start, 6); // 7 hari inklusif (Hari 1 s.d 7)
  const w1End = w1IdealEnd.getTime() <= bounds.end.getTime() ? w1IdealEnd : bounds.end;
  const w1Range =
    w1Start.getTime() === w1End.getTime()
      ? formatUtcToSlashDate(w1Start)
      : `${formatUtcToSlashDate(w1Start)} s.d ${formatUtcToSlashDate(w1End)}`;

  const w2Start = addUtcDays(w1Start, 7);
  let w2Range = '';
  let w2Close = formatUtcToSlashDate(bounds.end);
  if (w2Start.getTime() > bounds.end.getTime()) {
    w2Range = formatUtcToSlashDate(bounds.end);
  } else if (w2Start.getTime() === bounds.end.getTime()) {
    w2Range = formatUtcToSlashDate(bounds.end);
  } else {
    w2Range = `${formatUtcToSlashDate(w2Start)} s.d ${formatUtcToSlashDate(bounds.end)}`;
  }

  return {
    subWeek1: {
      mingguKe: mggStart,
      hariTanggal: w1Range,
      tanggalTutup: formatUtcToSlashDate(w1End),
    },
    subWeek2: {
      mingguKe: mggEnd,
      hariTanggal: w2Range,
      tanggalTutup: w2Close,
    },
  };
}

export function generateCustomPeriodSchedules(params: {
  startDate: string;
  endDate?: string;
  jumlahPeriode?: number;
}): DakPeriodSchedule[] {
  const start = parseFlexibleDateToUtc(params.startDate);
  if (!start) return [];

  const schedules: DakPeriodSchedule[] = [];

  if (params.jumlahPeriode && params.jumlahPeriode > 0) {
    const count = Math.min(26, Math.max(1, Math.round(params.jumlahPeriode)));
    for (let i = 0; i < count; i++) {
      const pStart = addUtcDays(start, i * 14);
      const pEnd = addUtcDays(pStart, 13); // tepat 14 hari inklusif
      const periodeKe = i + 1;
      const hariTanggal = `${formatUtcToSlashDate(pStart)} s.d ${formatUtcToSlashDate(pEnd)}`;
      const { subWeek1, subWeek2 } = splitPeriodRangeIntoSubWeeks(hariTanggal, periodeKe);
      schedules.push({
        periodeKe,
        mingguStart: subWeek1.mingguKe,
        mingguEnd: subWeek2.mingguKe,
        hariTanggal,
        tanggalTutup: formatUtcToSlashDate(pEnd),
        subWeek1,
        subWeek2,
      });
    }
    return schedules;
  }

  const parsedEnd = params.endDate ? parseFlexibleDateToUtc(params.endDate) : null;
  const fallbackEnd = new Date(Date.UTC(start.getUTCFullYear(), 11, 31));
  const finalEnd =
    parsedEnd && parsedEnd.getTime() >= start.getTime()
      ? parsedEnd
      : fallbackEnd.getTime() >= start.getTime()
      ? fallbackEnd
      : addUtcDays(start, 13);

  let cursor = start;
  let idx = 0;
  while (cursor.getTime() <= finalEnd.getTime() && idx < 26) {
    const idealEnd = addUtcDays(cursor, 13);
    const pEnd = idealEnd.getTime() <= finalEnd.getTime() ? idealEnd : finalEnd;
    const periodeKe = idx + 1;
    const hariTanggal =
      cursor.getTime() === pEnd.getTime()
        ? formatUtcToSlashDate(cursor)
        : `${formatUtcToSlashDate(cursor)} s.d ${formatUtcToSlashDate(pEnd)}`;
    const { subWeek1, subWeek2 } = splitPeriodRangeIntoSubWeeks(hariTanggal, periodeKe);
    schedules.push({
      periodeKe,
      mingguStart: subWeek1.mingguKe,
      mingguEnd: subWeek2.mingguKe,
      hariTanggal,
      tanggalTutup: formatUtcToSlashDate(pEnd),
      subWeek1,
      subWeek2,
    });
    cursor = addUtcDays(pEnd, 1);
    idx++;
  }

  return schedules;
}

export function computeNextPeriodRangeAfter(prevHariTanggal: string): string | null {
  const bounds = parsePeriodDateBounds(prevHariTanggal);
  if (!bounds) return null;
  const nextStart = addUtcDays(bounds.end, 1);
  const nextEnd = addUtcDays(nextStart, 13); // 14 hari inklusif
  return `${formatUtcToSlashDate(nextStart)} s.d ${formatUtcToSlashDate(nextEnd)}`;
}

/**
 * Helper to derive K / T / P code (K = Kepala Tukang, T = Tukang, P = Pekerja)
 */
export function getKodeMtp(worker: Partial<PekerjaTukang>): 'K' | 'T' | 'P' {
  if (worker.kodeMtp === 'K' || worker.kodeMtp === 'T' || worker.kodeMtp === 'P') {
    return worker.kodeMtp;
  }
  if ((worker.kodeMtp as any) === 'M') {
    return 'K';
  }
  const role = (worker.tenagaKerja || worker.kategori || '').toLowerCase();
  if (role.includes('kepala') || role.includes('mandor') || role === 'k' || role === 'm') {
    return 'K';
  }
  if (role.includes('tukang') || role === 't') {
    return 'T';
  }
  return 'P';
}

/**
 * Nilai hirarki peran tenaga kerja konstruksi:
 * 1 = Kepala Tukang (K) - Posisi paling atas
 * 2 = Tukang (T) - Posisi kedua
 * 3 = Pekerja (P) - Posisi ketiga
 */
export function getRoleRank(worker: Partial<PekerjaTukang>): number {
  const code = getKodeMtp(worker);
  if (code === 'K') return 1;
  if (code === 'T') return 2;
  return 3;
}

/**
 * Mengurutkan daftar pekerja sesuai tata tertib hierarki:
 * Kepala Tukang (K) -> Tukang (T) -> Pekerja (P)
 * Menggunakan stable sort agar urutan pekerja sesama peran tetap rapi.
 */
export function sortWorkersByRoleHierarchy<T extends Partial<PekerjaTukang>>(workers: T[]): T[] {
  if (!Array.isArray(workers)) return [];
  return [...workers].sort((a, b) => {
    const rankA = getRoleRank(a);
    const rankB = getRoleRank(b);
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    return 0; // pertahankan urutan pendaftaran pekerja sesama role
  });
}


/**
 * Daftar Pekerja Bawaan Masing-Masing Bangunan
 */
export const DEFAULT_WORKERS_BANGUNAN_1: PekerjaTukang[] = [
  {
    id: 'tk-b1-1',
    kategori: 'Kepala Tukang',
    tenagaKerja: 'Kepala Tukang',
    kodeMtp: 'K',
    tempatTinggal: 'dalam_desa',
    nama: 'JONI',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 150000,
    paraf: '',
  },
  {
    id: 'tk-b1-2',
    kategori: 'Tukang',
    tenagaKerja: 'Tukang',
    kodeMtp: 'T',
    tempatTinggal: 'dalam_desa',
    nama: 'RISKIATUL',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 140000,
    paraf: '',
  },
  {
    id: 'tk-b1-3',
    kategori: 'Pekerja',
    tenagaKerja: 'Pekerja',
    kodeMtp: 'P',
    tempatTinggal: 'dalam_desa',
    nama: 'ARTON K.',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 100000,
    paraf: '',
  },
  {
    id: 'tk-b1-4',
    kategori: 'Pekerja',
    tenagaKerja: 'Pekerja',
    kodeMtp: 'P',
    tempatTinggal: 'luar_desa',
    nama: 'SUBHAN',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 100000,
    paraf: '',
  },
];

export const DEFAULT_WORKERS_BANGUNAN_2: PekerjaTukang[] = [
  {
    id: 'tk-b2-1',
    kategori: 'Kepala Tukang',
    tenagaKerja: 'Kepala Tukang',
    kodeMtp: 'K',
    tempatTinggal: 'dalam_desa',
    nama: 'BAHARUDDIN',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 150000,
    paraf: '',
  },
  {
    id: 'tk-b2-2',
    kategori: 'Tukang',
    tenagaKerja: 'Tukang',
    kodeMtp: 'T',
    tempatTinggal: 'dalam_desa',
    nama: 'MANSYUR',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 140000,
    paraf: '',
  },
  {
    id: 'tk-b2-3',
    kategori: 'Pekerja',
    tenagaKerja: 'Pekerja',
    kodeMtp: 'P',
    tempatTinggal: 'dalam_desa',
    nama: 'IMRAN',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 100000,
    paraf: '',
  },
  {
    id: 'tk-b2-4',
    kategori: 'Pekerja',
    tenagaKerja: 'Pekerja',
    kodeMtp: 'P',
    tempatTinggal: 'luar_desa',
    nama: 'ANTO',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 100000,
    paraf: '',
  },
];

export const DEFAULT_WORKERS_BANGUNAN_3: PekerjaTukang[] = [
  {
    id: 'tk-b3-1',
    kategori: 'Kepala Tukang',
    tenagaKerja: 'Kepala Tukang',
    kodeMtp: 'K',
    tempatTinggal: 'dalam_desa',
    nama: 'WAHYUDI',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 150000,
    paraf: '',
  },
  {
    id: 'tk-b3-2',
    kategori: 'Tukang',
    tenagaKerja: 'Tukang',
    kodeMtp: 'T',
    tempatTinggal: 'dalam_desa',
    nama: 'SUDIRMAN',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 140000,
    paraf: '',
  },
  {
    id: 'tk-b3-3',
    kategori: 'Pekerja',
    tenagaKerja: 'Pekerja',
    kodeMtp: 'P',
    tempatTinggal: 'dalam_desa',
    nama: 'HASAN',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 100000,
    paraf: '',
  },
  {
    id: 'tk-b3-4',
    kategori: 'Pekerja',
    tenagaKerja: 'Pekerja',
    kodeMtp: 'P',
    tempatTinggal: 'luar_desa',
    nama: 'NURDIN',
    hariKerja: {
      m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
      m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
    },
    upahHarian: 100000,
    paraf: '',
  },
];

export function createDefaultWeeksForBangunan(
  bangunanId: string,
  bangunanNama: string,
  initialWorkers?: PekerjaTukang[]
): AbsenMingguanTukang[] {
  const baseWorkers = sortWorkersByRoleHierarchy(
    initialWorkers !== undefined
      ? initialWorkers
      : bangunanId === 'bangunan-2'
      ? DEFAULT_WORKERS_BANGUNAN_2
      : bangunanId === 'bangunan-3'
      ? DEFAULT_WORKERS_BANGUNAN_3
      : DEFAULT_WORKERS_BANGUNAN_1
  );

  return DAK_FISIK_PERIODS_2026.map((sched) => {
    let id = `absen-${bangunanId}-p${sched.periodeKe}`;
    if (bangunanId === 'bangunan-1' && sched.periodeKe === 1) {
      id = 'absen-minggu-4';
    } else if (bangunanId === 'bangunan-1' && sched.periodeKe === 2) {
      id = 'absen-minggu-2';
    }

    return {
      id,
      bangunanId,
      proyek: bangunanNama,
      namaSekolah: '',
      lokasi: '',
      periodeKe: sched.periodeKe,
      mingguKe: sched.periodeKe,
      hariTanggal: sched.hariTanggal,
      hariLibur: ['m1_7', 'm2_7'],
      pekerja: baseWorkers.map((p) => ({
        ...p,
        id: `${p.id}-p${sched.periodeKe}`,
        hariKerja: { ...p.hariKerja },
      })),
    };
  });
}

/**
 * Default Absen Periode 1 (2 Minggu Pertama: Minggu 1 & 2)
 */
export const DEFAULT_ABSEN_MINGGU_4: AbsenMingguanTukang = {
  id: 'absen-minggu-4',
  bangunanId: 'bangunan-1',
  proyek: 'Pembangunan Laboratorium Komputer dan UKS',
  namaSekolah: '',
  lokasi: '',
  periodeKe: 1,
  mingguKe: 1,
  hariTanggal: '19/08/2026 s.d 01/09/2026',
  namaKepalaSekolah: '',
  nipKepalaSekolah: '',
  namaBendahara: '',
  nipBendahara: '',
  hariLibur: ['m1_7', 'm2_7'],
  pekerja: DEFAULT_WORKERS_BANGUNAN_1,
};

export const DEFAULT_ABSEN_MINGGU_2: AbsenMingguanTukang = {
  id: 'absen-minggu-2',
  bangunanId: 'bangunan-1',
  proyek: 'Pembangunan Laboratorium Komputer dan UKS',
  namaSekolah: '',
  lokasi: '',
  periodeKe: 2,
  mingguKe: 2,
  hariTanggal: '02/09/2026 s.d 15/09/2026',
  hariLibur: ['m1_7', 'm2_7'],
  pekerja: DEFAULT_WORKERS_BANGUNAN_1.map((p) => ({
    ...p,
    id: `${p.id}-p2`,
    hariKerja: { ...p.hariKerja },
  })),
};

export const INITIAL_ABSEN_DATA: AbsenMingguanTukang[] = [
  ...createDefaultWeeksForBangunan('bangunan-1', 'Pembangunan Laboratorium Komputer dan UKS', DEFAULT_WORKERS_BANGUNAN_1),
  ...createDefaultWeeksForBangunan('bangunan-2', 'Pembangunan Ruang Perpustakaan', DEFAULT_WORKERS_BANGUNAN_2),
  ...createDefaultWeeksForBangunan('bangunan-3', 'Rehabilitasi Ruang Kelas', DEFAULT_WORKERS_BANGUNAN_3),
];

export function createEmptyAbsenData(
  namaSekolah = '',
  lokasi = ''
): AbsenMingguanTukang[] {
  return createDefaultWeeksForBangunan(
    'bangunan-1',
    'Pekerjaan Pembangunan / Rehabilitasi Sekolah',
    []
  ).map((w) => ({
    ...w,
    namaSekolah,
    lokasi,
  }));
}

/**
 * Menghitung total hari kerja (angka) dari record 2 minggu (14 hari)
 */
export function calculateTotalHari(h: HariKerjaRecord | undefined): number {
  if (!h) return 0;
  let total = 0;
  for (const col of HARI_KERJA_2_MINGGU) {
    total += getDayValue(h, col.key);
  }
  return total;
}

/**
 * Menghitung total hari kerja Minggu I saja
 */
export function calculateTotalHariM1(h: HariKerjaRecord | undefined): number {
  if (!h) return 0;
  let total = 0;
  for (const col of HARI_KERJA_2_MINGGU.filter((c) => c.weekGroup === 1)) {
    total += getDayValue(h, col.key);
  }
  return total;
}

/**
 * Menghitung total hari kerja Minggu II saja
 */
export function calculateTotalHariM2(h: HariKerjaRecord | undefined): number {
  if (!h) return 0;
  let total = 0;
  for (const col of HARI_KERJA_2_MINGGU.filter((c) => c.weekGroup === 2)) {
    total += getDayValue(h, col.key);
  }
  return total;
}

/**
 * Format tampilan angka hari kerja untuk tabel absen O/H:
 * 1 -> "1,00"
 * 0.5 -> "0,50"
 * 0 -> "-"
 */
export function formatDayCell(val: number): string {
  if (val === 1) return '1,00';
  if (val === 0.5) return '0,50';
  if (val === 0) return '-';
  return val.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Format desimal dengan koma dan 2 angka di belakang koma (contoh: 7,00 atau 150.000,00)
 */
export function formatDecimal(val: number): string {
  return val.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Format total hari kerja Org/Mgg
 */
export function formatTotalHari(total: number): string {
  if (total === 0) return '-';
  return total.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Menghitung upah jumlah per pekerja (2 minggu)
 */
export function calculateUpahJumlah(pekerja: PekerjaTukang): number {
  const totalHari = calculateTotalHari(pekerja.hariKerja);
  return Math.round(totalHari * pekerja.upahHarian);
}

/**
 * Menghitung upah jumlah per pekerja untuk Minggu I (1 minggu)
 */
export function calculateUpahJumlahM1(pekerja: PekerjaTukang): number {
  const totalHari = calculateTotalHariM1(pekerja.hariKerja);
  return Math.round(totalHari * pekerja.upahHarian);
}

/**
 * Menghitung upah jumlah per pekerja untuk Minggu II (1 minggu)
 */
export function calculateUpahJumlahM2(pekerja: PekerjaTukang): number {
  const totalHari = calculateTotalHariM2(pekerja.hariKerja);
  return Math.round(totalHari * pekerja.upahHarian);
}

/**
 * Menghitung upah jumlah per pekerja berdasarkan sub-minggu (1 atau 2)
 */
export function calculateUpahJumlahForWeek(pekerja: PekerjaTukang, weekSub: 1 | 2): number {
  return weekSub === 1 ? calculateUpahJumlahM1(pekerja) : calculateUpahJumlahM2(pekerja);
}

/**
 * Menghitung total hari berdasarkan sub-minggu (1 atau 2)
 */
export function calculateTotalHariForWeek(h: HariKerjaRecord | undefined, weekSub: 1 | 2): number {
  return weekSub === 1 ? calculateTotalHariM1(h) : calculateTotalHariM2(h);
}

/**
 * Helper to clean and format material names cleanly
 */
export function cleanMaterialName(str: string): string {
  let cleaned = str
    .replace(/^(?:belanja|beli|pembelian|pengadaan|material|biaya|ongkos)\s+/i, '')
    .replace(/\b(?:lagi|tambahan|tahap\s*\d+|tahap\s*satu|tahap\s*dua)\b/gi, '')
    .replace(/^[-\s:.,]+|[-\s:.,]+$/g, '')
    .trim();

  if (!cleaned) return str.trim();
  // Capitalize each word
  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function normalizeUnit(unitStr: string): string {
  const u = unitStr.toLowerCase().trim();
  if (['trek', 'truk', 'truck'].includes(u)) return 'Trek';
  if (['ret', 'rit'].includes(u)) return 'Ret';
  if (['sak', 'zak'].includes(u)) return 'Sak';
  if (['kbk', 'kubik', 'm3'].includes(u)) return 'Kbk';
  if (['btg', 'batang'].includes(u)) return 'Batang';
  if (['lbr', 'lembar'].includes(u)) return 'Lembar';
  if (['dos', 'dus'].includes(u)) return 'Dus';
  if (['kg', 'kilo', 'kilogram'].includes(u)) return 'Kg';
  if (['bh', 'buah'].includes(u)) return 'Buah';
  if (['klg', 'kaleng'].includes(u)) return 'Kaleng';
  if (['rol', 'roll'].includes(u)) return 'Roll';
  if (['m', 'meter'].includes(u)) return 'Meter';
  return unitStr ? unitStr.charAt(0).toUpperCase() + unitStr.slice(1) : 'Unit';
}

export function normalizeMaterialKey(name: string): string {
  return cleanMaterialName(name || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pencocokan nama bahan EKSKLUSIF / PERSIS (exact match) beserta satuan jika diketahui.
 * Mencegah bahan pendek seperti "T" atau "L" ikut terbaca pada bahan lain seperti "Lata 5x5".
 */
export function isExactMaterialMatch(
  itemName: string,
  targetName: string,
  itemUnit?: string,
  targetUnit?: string
): boolean {
  const normItem = normalizeMaterialKey(itemName);
  const normTarget = normalizeMaterialKey(targetName);
  if (!normItem || !normTarget || normItem !== normTarget) return false;

  if (targetUnit && targetUnit.trim() && itemUnit && itemUnit.trim()) {
    return (
      normalizeUnit(itemUnit).toLowerCase() === normalizeUnit(targetUnit).toLowerCase()
    );
  }
  return true;
}

export function isNonMaterialTransactionUraian(uraian: string): boolean {
  const uraianLower = (uraian || '').toLowerCase();
  return (
    uraianLower.includes('panjar') ||
    uraianLower.includes('fasilitator') ||
    uraianLower.includes('perencana') ||
    uraianLower.includes('pengawasan') ||
    uraianLower.includes('upah tukang') ||
    uraianLower.includes('bayar tukang') ||
    uraianLower.includes('pembersihan') ||
    uraianLower.includes('pemasangan spanduk')
  );
}

export function extractSingleTxMaterialInfo(tx: Transaction): {
  namaBarang: string;
  volume: number;
  namaSatuan: string;
  harga: number;
  total: number;
} {
  const cleanSource = (tx.uraian || '').replace(/\s*\(DPP\s+Rp[^)]*\)/gi, ' ').trim();
  const qtyUnitRegex =
    /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(trek|truk|truck|ret|rit|sak|zak|m3|meter|m|kubik|kbk|batang|btg|lembar|lbr|dus|dos|kg|kilo|buah|bh|unit|roll|rol|kaleng|klg|paket|pkt|lonjor)\b/i;
  const match = cleanSource.match(qtyUnitRegex);

  if (match) {
    const parsedVol = parseFloat(match[1].replace(',', '.'));
    const vol = isNaN(parsedVol) || parsedVol <= 0 ? 1 : parsedVol;
    const satuan = normalizeUnit(match[2]);
    const uraianWithoutQty = cleanSource.replace(match[0], ' ');
    const cleanName = cleanMaterialName(uraianWithoutQty);
    const total = tx.pengeluaran;
    const harga = Math.round(total / vol);
    return {
      namaBarang: cleanName || 'Material Belanja',
      volume: vol,
      namaSatuan: satuan,
      harga,
      total,
    };
  }

  const cleanName = cleanMaterialName(cleanSource);
  return {
    namaBarang: cleanName || cleanSource || tx.uraian.trim(),
    volume: 1,
    namaSatuan: 'Paket',
    harga: tx.pengeluaran,
    total: tx.pengeluaran,
  };
}

/**
 * Ekstraksi & Agregasi Daftar Bahan Otomatis dari Buku Kas Tunai
 * Sesuai permintaan user:
 * "untuk daftar bahan, saya ingin diambil dari buku kas tunai seperti belanja pasir 3 trek tanggal 9
 * kemudian tanggal 15 ada belanjja pasir lagi 10 trek otomatis bahan pasir yang ada di daftar bahan
 * jadi 13 trek dengan jumlah total harga 13 trek juga seperti itu."
 */
export function extractDaftarBahan(
  transactions: Transaction[],
  aggregateByName: boolean = true
): CustomBahanItem[] {
  const rawItems: {
    namaBarang: string;
    volume: number;
    namaSatuan: string;
    harga: number;
    total: number;
  }[] = [];

  // Filter transaksi BUKU KAS TUNAI saja (pengeluaran tunai)
  const bkuTunaiExpenses = transactions.filter(
    (tx) => tx.metode === 'TUNAI' && tx.jenis === 'PENGELUARAN' && tx.pengeluaran > 0
  );

  bkuTunaiExpenses.forEach((tx) => {
    // Abaikan pengeluaran non-material seperti panjar, honor, administrasi, dll.
    if (isNonMaterialTransactionUraian(tx.uraian)) {
      return;
    }

    // Kasus 1: Transaksi memiliki rincian sub-items barang/material
    if (tx.subItems && tx.subItems.length > 0) {
      tx.subItems.forEach((sub) => {
        const cleanName = cleanMaterialName(sub.nama);
        const vol = Number(sub.volume) || 1;
        const satuan = normalizeUnit(sub.satuan.trim() || 'Unit');
        const harga = Number(sub.hargaSatuan) || 0;
        const total = Number(sub.subtotal) || vol * harga;

        rawItems.push({
          namaBarang: cleanName,
          volume: vol,
          namaSatuan: satuan,
          harga,
          total,
        });
      });
    } else {
      // Kasus 2: Transaksi tanpa subItems, deteksi volume, satuan, dan nama dari uraian
      rawItems.push(extractSingleTxMaterialInfo(tx));
    }
  });

  if (!aggregateByName) {
    return rawItems.map((item, idx) => ({
      id: `raw-${idx + 1}`,
      namaBarang: item.namaBarang,
      volume: item.volume,
      namaSatuan: item.namaSatuan,
      satuanDisplay: `${item.volume.toLocaleString('id-ID')} ${item.namaSatuan}`,
      harga: item.harga,
      total: item.total,
    }));
  }

  // Agregasi barang berdasarkan nama barang & satuan yang sama
  // e.g., Pasir 3 trek + Pasir 10 trek => Pasir 13 Trek
  const map = new Map<
    string,
    {
      namaBarang: string;
      totalVolume: number;
      namaSatuan: string;
      totalBiaya: number;
      hargaSatuanTerakhir: number;
    }
  >();

  rawItems.forEach((item) => {
    // Normalisasi kunci pencocokan (contoh: "pasir__trek")
    const key = `${item.namaBarang.toLowerCase()}__${item.namaSatuan.toLowerCase()}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        namaBarang: item.namaBarang,
        totalVolume: item.volume,
        namaSatuan: item.namaSatuan,
        totalBiaya: item.total,
        hargaSatuanTerakhir: item.harga,
      });
    } else {
      existing.totalVolume += item.volume;
      existing.totalBiaya += item.total;
      existing.hargaSatuanTerakhir = item.harga || existing.hargaSatuanTerakhir;
    }
  });

  return Array.from(map.values()).map((v, idx) => {
    // Sesuai instruksi: di kolom "Satuan", diisi jumlah total volume + satuannya
    // Contoh: "13 Trek", "50 Sak", "1 Kbk", dll.
    const satuanDisplay = `${v.totalVolume.toLocaleString('id-ID')} ${v.namaSatuan}`;
    const harga =
      v.totalVolume > 0 ? Math.round(v.totalBiaya / v.totalVolume) : v.hargaSatuanTerakhir;

    return {
      id: `agg-${idx + 1}`,
      namaBarang: v.namaBarang,
      volume: v.totalVolume,
      namaSatuan: v.namaSatuan,
      satuanDisplay,
      harga,
      total: v.totalBiaya,
    };
  });
}

export const STANDARD_SATUAN_LIST: string[] = [
  'Sak',
  'Ret',
  'Kbk',
  'Trek',
  'Batang',
  'Lembar',
  'Kg',
  'Kaleng',
  'Buah',
  'Biji',
  'Meter',
  'Dus',
  'Roll',
  'Bungkus',
  'Rim',
  'Botol',
  'Unit',
  'Paket',
  'Set',
  'Ls',
];

export const MASTER_BAHAN_KATEGORI_LIST: string[] = [
  'Material Alam',
  'Semen & Perekat',
  'Besi & Kawat',
  'Kayu & Atap',
  'Cat & Finishing',
  'Keramik & Pipa',
  'Listrik & Kunci',
  'Alat Kerja',
  'Konsumsi & ATK',
  'Lainnya',
];

export const INITIAL_MASTER_BAHAN_LIST: MasterBahanItem[] = [
  // Material Alam
  { id: 'mb-1', namaBarang: 'Pasir Kasar', namaSatuan: 'Ret', harga: 900000, kategori: 'Material Alam' },
  { id: 'mb-2', namaBarang: 'Pasir Cor', namaSatuan: 'Ret', harga: 900000, kategori: 'Material Alam' },
  { id: 'mb-3', namaBarang: 'Pasir Halus', namaSatuan: 'Ret', harga: 850000, kategori: 'Material Alam' },
  { id: 'mb-4', namaBarang: 'Pasir Pasang', namaSatuan: 'Ret', harga: 800000, kategori: 'Material Alam' },
  { id: 'mb-5', namaBarang: 'Pasir Timbunan', namaSatuan: 'Ret', harga: 250000, kategori: 'Material Alam' },
  { id: 'mb-6', namaBarang: 'Batu Pondasi', namaSatuan: 'Ret', harga: 800000, kategori: 'Material Alam' },
  { id: 'mb-7', namaBarang: 'Batu Kali Pondasi', namaSatuan: 'Ret', harga: 950000, kategori: 'Material Alam' },
  { id: 'mb-8', namaBarang: 'Kerikil / Split Cor', namaSatuan: 'Ret', harga: 1100000, kategori: 'Material Alam' },
  { id: 'mb-9', namaBarang: 'Sirtu / Timbunan', namaSatuan: 'Ret', harga: 650000, kategori: 'Material Alam' },
  { id: 'mb-10', namaBarang: 'Bata Merah', namaSatuan: 'Biji', harga: 900, kategori: 'Material Alam' },
  { id: 'mb-11', namaBarang: 'Batu Bata', namaSatuan: 'Biji', harga: 2900, kategori: 'Material Alam' },
  { id: 'mb-12', namaBarang: 'Batako', namaSatuan: 'Biji', harga: 2900, kategori: 'Material Alam' },
  { id: 'mb-13', namaBarang: 'Paving', namaSatuan: 'Buah', harga: 2000, kategori: 'Material Alam' },
  { id: 'mb-14', namaBarang: 'Angin-Angin', namaSatuan: 'Buah', harga: 40000, kategori: 'Material Alam' },

  // Semen & Perekat
  { id: 'mb-15', namaBarang: 'Semen', namaSatuan: 'Sak', harga: 87000, kategori: 'Semen & Perekat' },
  { id: 'mb-16', namaBarang: 'A Plus', namaSatuan: 'Sak', harga: 90000, kategori: 'Semen & Perekat' },
  { id: 'mb-17', namaBarang: 'Kapur Mil', namaSatuan: 'Sak', harga: 50000, kategori: 'Semen & Perekat' },
  { id: 'mb-18', namaBarang: 'Semen Tonasa 50kg', namaSatuan: 'Sak', harga: 78000, kategori: 'Semen & Perekat' },
  { id: 'mb-19', namaBarang: 'Semen Tiga Roda 50kg', namaSatuan: 'Sak', harga: 80000, kategori: 'Semen & Perekat' },
  { id: 'mb-20', namaBarang: 'Semen Putih', namaSatuan: 'Sak', harga: 120000, kategori: 'Semen & Perekat' },
  { id: 'mb-21', namaBarang: 'Lem Fox', namaSatuan: 'Buah', harga: 20000, kategori: 'Semen & Perekat' },
  { id: 'mb-22', namaBarang: 'Lem Fox Bungkus', namaSatuan: 'Bungkus', harga: 35000, kategori: 'Semen & Perekat' },
  { id: 'mb-23', namaBarang: 'Lem Fox Besar', namaSatuan: 'Bungkus', harga: 60000, kategori: 'Semen & Perekat' },
  { id: 'mb-24', namaBarang: 'Lem Lilin', namaSatuan: 'Buah', harga: 2000, kategori: 'Semen & Perekat' },

  // Besi & Kawat
  { id: 'mb-25', namaBarang: 'Besi 6', namaSatuan: 'Batang', harga: 45000, kategori: 'Besi & Kawat' },
  { id: 'mb-26', namaBarang: 'Besi 8', namaSatuan: 'Batang', harga: 65000, kategori: 'Besi & Kawat' },
  { id: 'mb-27', namaBarang: 'Besi 10', namaSatuan: 'Batang', harga: 95000, kategori: 'Besi & Kawat' },
  { id: 'mb-28', namaBarang: 'Besi 12', namaSatuan: 'Batang', harga: 125000, kategori: 'Besi & Kawat' },
  { id: 'mb-29', namaBarang: 'Bendrat', namaSatuan: 'Kg', harga: 25000, kategori: 'Besi & Kawat' },
  { id: 'mb-30', namaBarang: 'Paku Campur', namaSatuan: 'Kg', harga: 30000, kategori: 'Besi & Kawat' },
  { id: 'mb-31', namaBarang: 'Paku Tembok', namaSatuan: 'Kg', harga: 30000, kategori: 'Besi & Kawat' },
  { id: 'mb-32', namaBarang: 'Baut Baja Ringan', namaSatuan: 'Dus', harga: 200000, kategori: 'Besi & Kawat' },
  { id: 'mb-33', namaBarang: 'Baut Kalsibor', namaSatuan: 'Dus', harga: 45000, kategori: 'Besi & Kawat' },
  { id: 'mb-34', namaBarang: 'Paku Seng / Payung', namaSatuan: 'Kg', harga: 30000, kategori: 'Besi & Kawat' },

  // Kayu & Atap
  { id: 'mb-35', namaBarang: 'Lata 5x5', namaSatuan: 'Kbk', harga: 4000000, kategori: 'Kayu & Atap' },
  { id: 'mb-36', namaBarang: 'Lata 5x7', namaSatuan: 'Kbk', harga: 3500000, kategori: 'Kayu & Atap' },
  { id: 'mb-37', namaBarang: 'Lata 6x16', namaSatuan: 'Kbk', harga: 3500000, kategori: 'Kayu & Atap' },
  { id: 'mb-38', namaBarang: 'Kayu 5x10', namaSatuan: 'Kbk', harga: 4000000, kategori: 'Kayu & Atap' },
  { id: 'mb-39', namaBarang: 'Papan Cor', namaSatuan: 'Kbk', harga: 3000000, kategori: 'Kayu & Atap' },
  { id: 'mb-40', namaBarang: 'Papan 3 Inci', namaSatuan: 'Kbk', harga: 3000000, kategori: 'Kayu & Atap' },
  { id: 'mb-41', namaBarang: 'Profil', namaSatuan: 'Buah', harga: 25000, kategori: 'Kayu & Atap' },
  { id: 'mb-42', namaBarang: 'Kanal Kaso', namaSatuan: 'Batang', harga: 125000, kategori: 'Kayu & Atap' },
  { id: 'mb-43', namaBarang: 'Ring Kaso', namaSatuan: 'Batang', harga: 65000, kategori: 'Kayu & Atap' },
  { id: 'mb-44', namaBarang: 'Kalsibor', namaSatuan: 'Lembar', harga: 75000, kategori: 'Kayu & Atap' },
  { id: 'mb-45', namaBarang: 'Lesplank', namaSatuan: 'Lembar', harga: 140000, kategori: 'Kayu & Atap' },
  { id: 'mb-46', namaBarang: 'Seng Spandek Bangunan A', namaSatuan: 'Lembar', harga: 345750, kategori: 'Kayu & Atap' },
  { id: 'mb-47', namaBarang: 'Seng Spandek Bangunan B', namaSatuan: 'Lembar', harga: 357500, kategori: 'Kayu & Atap' },
  { id: 'mb-48', namaBarang: 'Karet Paku Seng', namaSatuan: 'Buah', harga: 3000, kategori: 'Kayu & Atap' },
  { id: 'mb-49', namaBarang: 'Daun Pintu Kelas', namaSatuan: 'Buah', harga: 2000000, kategori: 'Kayu & Atap' },
  { id: 'mb-50', namaBarang: 'Daun Pintu', namaSatuan: 'Buah', harga: 1000000, kategori: 'Kayu & Atap' },
  { id: 'mb-51', namaBarang: 'Daun Jendela + Kaca', namaSatuan: 'Buah', harga: 200000, kategori: 'Kayu & Atap' },
  { id: 'mb-52', namaBarang: 'Kaca Mati', namaSatuan: 'Buah', harga: 125000, kategori: 'Kayu & Atap' },
  { id: 'mb-53', namaBarang: 'Pelunasan Pembelian Kusen Jendela + Pintu', namaSatuan: 'Paket', harga: 5550000, kategori: 'Kayu & Atap' },
  { id: 'mb-54', namaBarang: 'Tripleks 9mm', namaSatuan: 'Lembar', harga: 135000, kategori: 'Kayu & Atap' },
  { id: 'mb-55', namaBarang: 'Tripleks 4mm (Plafon)', namaSatuan: 'Lembar', harga: 75000, kategori: 'Kayu & Atap' },
  { id: 'mb-56', namaBarang: 'Seng Gelombang 0.25mm', namaSatuan: 'Lembar', harga: 68000, kategori: 'Kayu & Atap' },

  // Cat & Finishing
  { id: 'mb-57', namaBarang: 'Cat Altex', namaSatuan: 'Buah', harga: 100000, kategori: 'Cat & Finishing' },
  { id: 'mb-58', namaBarang: 'Cat Kayu Avian', namaSatuan: 'Kaleng', harga: 100000, kategori: 'Cat & Finishing' },
  { id: 'mb-59', namaBarang: 'Cat Kayu', namaSatuan: 'Kaleng', harga: 170000, kategori: 'Cat & Finishing' },
  { id: 'mb-60', namaBarang: 'Cat Avitex 5 Kg', namaSatuan: 'Kaleng', harga: 185000, kategori: 'Cat & Finishing' },
  { id: 'mb-61', namaBarang: 'Cat Avitex 25 Kg', namaSatuan: 'Buah', harga: 865000, kategori: 'Cat & Finishing' },
  { id: 'mb-62', namaBarang: 'Teer 10 Kg', namaSatuan: 'Kg', harga: 500000, kategori: 'Cat & Finishing' },
  { id: 'mb-63', namaBarang: 'Gemu', namaSatuan: 'Kg', harga: 70000, kategori: 'Cat & Finishing' },
  { id: 'mb-64', namaBarang: 'Kertas Amplas', namaSatuan: 'Meter', harga: 10000, kategori: 'Cat & Finishing' },
  { id: 'mb-65', namaBarang: 'Solasi Gibsun', namaSatuan: 'Buah', harga: 10000, kategori: 'Cat & Finishing' },
  { id: 'mb-66', namaBarang: 'Lakban Kasa', namaSatuan: 'Buah', harga: 15000, kategori: 'Cat & Finishing' },
  { id: 'mb-67', namaBarang: 'Kuas Rol', namaSatuan: 'Buah', harga: 20000, kategori: 'Cat & Finishing' },
  { id: 'mb-68', namaBarang: 'Kuas', namaSatuan: 'Buah', harga: 20000, kategori: 'Cat & Finishing' },
  { id: 'mb-69', namaBarang: 'Thinner', namaSatuan: 'Kaleng', harga: 35000, kategori: 'Cat & Finishing' },

  // Keramik & Pipa
  { id: 'mb-70', namaBarang: 'Tegel 40x40', namaSatuan: 'Dus', harga: 82000, kategori: 'Keramik & Pipa' },
  { id: 'mb-71', namaBarang: 'Tegel 20x40', namaSatuan: 'Dus', harga: 40000, kategori: 'Keramik & Pipa' },
  { id: 'mb-72', namaBarang: 'Tegel 25x25', namaSatuan: 'Dus', harga: 40000, kategori: 'Keramik & Pipa' },
  { id: 'mb-73', namaBarang: 'Pipa 4 Inc', namaSatuan: 'Batang', harga: 125000, kategori: 'Keramik & Pipa' },
  { id: 'mb-74', namaBarang: 'Pipa 1,5 Inci', namaSatuan: 'Batang', harga: 55000, kategori: 'Keramik & Pipa' },
  { id: 'mb-75', namaBarang: 'Pipa 5/8', namaSatuan: 'Batang', harga: 13000, kategori: 'Keramik & Pipa' },
  { id: 'mb-76', namaBarang: 'Pipa Besi', namaSatuan: 'Buah', harga: 750000, kategori: 'Keramik & Pipa' },
  { id: 'mb-77', namaBarang: 'Pipa Plastik', namaSatuan: 'Buah', harga: 150000, kategori: 'Keramik & Pipa' },
  { id: 'mb-78', namaBarang: 'Lem Pipa', namaSatuan: 'Buah', harga: 24375, kategori: 'Keramik & Pipa' },
  { id: 'mb-79', namaBarang: 'T', namaSatuan: 'Buah', harga: 15000, kategori: 'Keramik & Pipa' },
  { id: 'mb-80', namaBarang: 'T 4 Inc', namaSatuan: 'Buah', harga: 40000, kategori: 'Keramik & Pipa' },
  { id: 'mb-81', namaBarang: 'L 1,5 Inci', namaSatuan: 'Buah', harga: 10000, kategori: 'Keramik & Pipa' },
  { id: 'mb-82', namaBarang: 'L', namaSatuan: 'Buah', harga: 20000, kategori: 'Keramik & Pipa' },
  { id: 'mb-83', namaBarang: 'Sambungan Pipa', namaSatuan: 'Buah', harga: 5000, kategori: 'Keramik & Pipa' },
  { id: 'mb-84', namaBarang: 'Kran', namaSatuan: 'Buah', harga: 36250, kategori: 'Keramik & Pipa' },
  { id: 'mb-85', namaBarang: 'Kloset Jongkok', namaSatuan: 'Buah', harga: 300000, kategori: 'Keramik & Pipa' },
  { id: 'mb-86', namaBarang: 'Kloset Duduk', namaSatuan: 'Buah', harga: 1000000, kategori: 'Keramik & Pipa' },
  { id: 'mb-87', namaBarang: 'Pintu Wc Kecil', namaSatuan: 'Buah', harga: 1500000, kategori: 'Keramik & Pipa' },
  { id: 'mb-88', namaBarang: 'Pintu Wc Besar', namaSatuan: 'Buah', harga: 1750000, kategori: 'Keramik & Pipa' },
  { id: 'mb-89', namaBarang: 'Wastafel Kelas', namaSatuan: 'Buah', harga: 350000, kategori: 'Keramik & Pipa' },
  { id: 'mb-90', namaBarang: 'Wastafel Wc', namaSatuan: 'Buah', harga: 350000, kategori: 'Keramik & Pipa' },
  { id: 'mb-91', namaBarang: 'Tandon', namaSatuan: 'Buah', harga: 1400000, kategori: 'Keramik & Pipa' },
  { id: 'mb-92', namaBarang: 'Dap Air', namaSatuan: 'Buah', harga: 1500000, kategori: 'Keramik & Pipa' },

  // Listrik & Kunci
  { id: 'mb-93', namaBarang: 'Kabel', namaSatuan: 'Roll', harga: 275000, kategori: 'Listrik & Kunci' },
  { id: 'mb-94', namaBarang: 'Kabel DYM 2,5', namaSatuan: 'Roll', harga: 2500000, kategori: 'Listrik & Kunci' },
  { id: 'mb-95', namaBarang: 'Kabel DYM 1,5', namaSatuan: 'Roll', harga: 400000, kategori: 'Listrik & Kunci' },
  { id: 'mb-96', namaBarang: 'Kabel Putih Hitam', namaSatuan: 'Roll', harga: 275000, kategori: 'Listrik & Kunci' },
  { id: 'mb-97', namaBarang: 'Stop Kontak', namaSatuan: 'Buah', harga: 12000, kategori: 'Listrik & Kunci' },
  { id: 'mb-98', namaBarang: 'Saklar Tunggal', namaSatuan: 'Buah', harga: 12000, kategori: 'Listrik & Kunci' },
  { id: 'mb-99', namaBarang: 'Saklar Seri', namaSatuan: 'Buah', harga: 15000, kategori: 'Listrik & Kunci' },
  { id: 'mb-100', namaBarang: 'Saklar Tembok', namaSatuan: 'Buah', harga: 12000, kategori: 'Listrik & Kunci' },
  { id: 'mb-101', namaBarang: 'Piting Plapon', namaSatuan: 'Buah', harga: 12000, kategori: 'Listrik & Kunci' },
  { id: 'mb-102', namaBarang: 'Lampu', namaSatuan: 'Buah', harga: 45000, kategori: 'Listrik & Kunci' },
  { id: 'mb-103', namaBarang: 'Solasi', namaSatuan: 'Buah', harga: 15000, kategori: 'Listrik & Kunci' },
  { id: 'mb-104', namaBarang: 'Engsel', namaSatuan: 'Buah', harga: 20000, kategori: 'Listrik & Kunci' },
  { id: 'mb-105', namaBarang: 'Grendel', namaSatuan: 'Buah', harga: 5000, kategori: 'Listrik & Kunci' },
  { id: 'mb-106', namaBarang: 'Penongkat', namaSatuan: 'Buah', harga: 5000, kategori: 'Listrik & Kunci' },
  { id: 'mb-107', namaBarang: 'Gagang Kunci', namaSatuan: 'Buah', harga: 150000, kategori: 'Listrik & Kunci' },
  { id: 'mb-108', namaBarang: 'Tarik-Tarik Jendela', namaSatuan: 'Buah', harga: 9999, kategori: 'Listrik & Kunci' },

  // Alat Kerja
  { id: 'mb-109', namaBarang: 'Tali Pondasi', namaSatuan: 'Roll', harga: 5000, kategori: 'Alat Kerja' },
  { id: 'mb-110', namaBarang: 'Ember Cor', namaSatuan: 'Buah', harga: 10000, kategori: 'Alat Kerja' },
  { id: 'mb-111', namaBarang: 'Ayakan Pasir', namaSatuan: 'Buah', harga: 35000, kategori: 'Alat Kerja' },
  { id: 'mb-112', namaBarang: 'Artco', namaSatuan: 'Buah', harga: 750000, kategori: 'Alat Kerja' },
  { id: 'mb-113', namaBarang: 'Selang Air', namaSatuan: 'Roll', harga: 180000, kategori: 'Alat Kerja' },
  { id: 'mb-114', namaBarang: 'Benang', namaSatuan: 'Kg', harga: 50000, kategori: 'Alat Kerja' },
  { id: 'mb-115', namaBarang: 'Mata Gurinda Potong', namaSatuan: 'Buah', harga: 8000, kategori: 'Alat Kerja' },
  { id: 'mb-116', namaBarang: 'Mata Gurinda Amplas', namaSatuan: 'Buah', harga: 2000, kategori: 'Alat Kerja' },
  { id: 'mb-117', namaBarang: 'Dudukan Amplas Gurinda', namaSatuan: 'Buah', harga: 10000, kategori: 'Alat Kerja' },
  { id: 'mb-118', namaBarang: 'Adaptor Mata Bor', namaSatuan: 'Buah', harga: 8000, kategori: 'Alat Kerja' },
  { id: 'mb-119', namaBarang: 'Drum Air', namaSatuan: 'Buah', harga: 200000, kategori: 'Alat Kerja' },
  { id: 'mb-120', namaBarang: 'APD Keselamatan Kerja', namaSatuan: 'Paket', harga: 4440000, kategori: 'Alat Kerja' },
  { id: 'mb-121', namaBarang: 'Sekop / Cangkul', namaSatuan: 'Buah', harga: 85000, kategori: 'Alat Kerja' },

  // Konsumsi & ATK & Lainnya
  { id: 'mb-122', namaBarang: 'Nasi Dos', namaSatuan: 'Dus', harga: 35000, kategori: 'Konsumsi & ATK' },
  { id: 'mb-123', namaBarang: 'Kertas', namaSatuan: 'Rim', harga: 75000, kategori: 'Konsumsi & ATK' },
  { id: 'mb-124', namaBarang: 'Tinta Prin', namaSatuan: 'Botol', harga: 135000, kategori: 'Konsumsi & ATK' },
  { id: 'mb-125', namaBarang: 'Album', namaSatuan: 'Buah', harga: 25000, kategori: 'Konsumsi & ATK' },
  { id: 'mb-126', namaBarang: 'Polpen', namaSatuan: 'Dus', harga: 40000, kategori: 'Konsumsi & ATK' },
  { id: 'mb-127', namaBarang: 'Kaca Blok', namaSatuan: 'Dus', harga: 190000, kategori: 'Lainnya' },
];

export interface CatalogMaterialOption {
  key: string;
  namaBarang: string;
  namaSatuan: string;
  hargaSatuan: number;
  kategori?: string;
  source: 'katalog' | 'daftar_bahan' | 'riwayat';
}

/**
 * Menggabungkan Katalog Master Daftar Barang, Daftar Bahan Manual, dan Riwayat Nota Belanja
 * dengan prioritas: Master Katalog > Daftar Bahan Manual > Riwayat Transaksi.
 */
export function buildMergedMaterialCatalog(
  masterBahanList: MasterBahanItem[] = [],
  customBahanList: CustomBahanItem[] = [],
  transactions: Transaction[] = [],
  excludeTxId?: string
): {
  items: CatalogMaterialOption[];
  mapByNameKey: Map<string, CatalogMaterialOption>;
  uniqueUnits: string[];
} {
  const mapByNameKey = new Map<string, CatalogMaterialOption>();
  const unitSet = new Set<string>(STANDARD_SATUAN_LIST);

  // 1. Lowest priority: Riwayat Transaksi (latest wins)
  transactions.forEach((tx) => {
    if (excludeTxId && tx.id === excludeTxId) return;
    if (tx.jenis !== 'PENGELUARAN' || tx.metode === 'TARIK_TUNAI') return;

    if (tx.subItems && tx.subItems.length > 0) {
      tx.subItems.forEach((sub) => {
        const cleanNama = (sub.nama || '').trim();
        if (!cleanNama) return;
        const unit = sub.satuan?.trim() ? normalizeUnit(sub.satuan.trim()) : 'Unit';
        const price = Number(sub.hargaSatuan) || 0;
        unitSet.add(unit);
        const key = normalizeMaterialKey(cleanNama);
        if (!key) return;
        mapByNameKey.set(key, {
          key,
          namaBarang: cleanNama,
          namaSatuan: unit,
          hargaSatuan: price,
          source: 'riwayat',
        });
      });
    } else if (!isNonMaterialTransactionUraian(tx.uraian) && tx.pengeluaran > 0) {
      const info = extractSingleTxMaterialInfo(tx);
      const cleanNama = (info.namaBarang || '').trim();
      if (!cleanNama) return;
      const unit = info.namaSatuan?.trim() ? normalizeUnit(info.namaSatuan.trim()) : 'Paket';
      unitSet.add(unit);
      const key = normalizeMaterialKey(cleanNama);
      if (!key) return;
      mapByNameKey.set(key, {
        key,
        namaBarang: cleanNama,
        namaSatuan: unit,
        hargaSatuan: Number(info.harga) || 0,
        source: 'riwayat',
      });
    }
  });

  // 2. Medium priority: Custom Bahan di Daftar Bahan
  customBahanList.forEach((cb) => {
    const cleanNama = (cb.namaBarang || '').trim();
    if (!cleanNama) return;
    const unit = cb.namaSatuan?.trim() ? normalizeUnit(cb.namaSatuan.trim()) : 'Unit';
    unitSet.add(unit);
    const key = normalizeMaterialKey(cleanNama);
    if (!key) return;
    mapByNameKey.set(key, {
      key,
      namaBarang: cleanNama,
      namaSatuan: unit,
      hargaSatuan: Number(cb.harga) || 0,
      source: 'daftar_bahan',
    });
  });

  // 3. Highest priority: Master Katalog Daftar Barang
  masterBahanList.forEach((mb) => {
    const cleanNama = (mb.namaBarang || '').trim();
    if (!cleanNama) return;
    const unit = mb.namaSatuan?.trim() ? normalizeUnit(mb.namaSatuan.trim()) : 'Unit';
    unitSet.add(unit);
    const key = normalizeMaterialKey(cleanNama);
    if (!key) return;
    mapByNameKey.set(key, {
      key,
      namaBarang: cleanNama,
      namaSatuan: unit,
      hargaSatuan: Number(mb.harga) || 0,
      kategori: mb.kategori,
      source: 'katalog',
    });
  });

  // Also register direct lowercase raw name lookups if normalized differs slightly
  const items = Array.from(mapByNameKey.values()).sort((a, b) => {
    if (a.source !== b.source) {
      const rank = { katalog: 0, daftar_bahan: 1, riwayat: 2 };
      return rank[a.source] - rank[b.source];
    }
    return a.namaBarang.localeCompare(b.namaBarang, 'id-ID');
  });

  return {
    items,
    mapByNameKey,
    uniqueUnits: Array.from(unitSet),
  };
}

