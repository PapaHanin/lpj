import { ProjectProfile, Transaction } from '../types';
import {
  BULAN_LIST,
  extractMonthAndYear,
  indonesianDateToIso,
  getClosingDateForMonth,
  getFirstDateForMonth,
  formatToSlashDate,
} from './dateUtils';
import { parseBkuNumber } from './bkuParser';
export { formatRupiah, formatRupiahBulat } from './terbilang';

export interface BkuRow {
  no: number | string;
  tanggal: string;
  uraian: string;
  nomorBukti: string;
  jenisBiaya?: string;
  penerimaan: number;
  pengeluaran: number;
  saldo: number;
  transaction: Transaction;
  isInitialRow?: boolean;
}

export interface BkuTunaiRow {
  no: number | string;
  tanggal: string;
  uraian: string;
  nomorBukti: string;
  penerimaan: number;
  pengeluaran: number;
  saldo: number;
  transaction: Transaction;
  isParent?: boolean;
  isInitialRow?: boolean;
}

export interface BkBankRow {
  no: number | string;
  tanggal: string;
  uraian: string;
  nomorBukti: string;
  debet: number;
  kredit: number;
  saldo: number;
  transaction: Transaction;
  isInitialRow?: boolean;
}

export interface MonthlyBookGroup {
  monthKey: string; // e.g. "2026-08"
  monthName: string; // e.g. "Agustus"
  year: number; // e.g. 2026
  label: string; // e.g. "Agustus 2026"
  tanggalTutupBuku: string; // e.g. "Senin, 31 Agustus 2026"
  isFirstMonth: boolean;
  prevMonthLabel?: string;
  transactions: Transaction[];

  // BKU (Kas Umum)
  bku: {
    initialRow?: BkuRow;
    rows: BkuRow[];
    totalPenerimaan: number;
    totalPengeluaran: number;
    saldoAkhir: number;
    monthPenerimaan: number;
    monthPengeluaran: number;
  };

  // BKU Tunai (Buku Pembantu Kas Tunai)
  bkuTunai: {
    initialRow?: BkuTunaiRow;
    rows: BkuTunaiRow[];
    totalPenerimaan: number;
    totalPengeluaran: number;
    saldoAkhir: number;
    monthPenerimaan: number;
    monthPengeluaran: number;
  };

  // BK Bank (Buku Pembantu Kas Bank)
  bkBank: {
    initialRow?: BkBankRow;
    rows: BkBankRow[];
    totalDebet: number;
    totalKredit: number;
    saldoAkhir: number;
    monthDebet: number;
    monthKredit: number;
  };

  // Posisi Kas saat Tutup Buku
  summary: {
    saldoBank: number;
    saldoTunai: number;
    saldoKumulatif: number;
  };
}

export interface SummaryStats {
  totalPenerimaan: number;
  totalPengeluaran: number;
  saldoKumulatif: number;
  saldoBank: number;
  saldoTunai: number;
  persentaseRealisasi: number;
}

export function getJenisBiaya(tx: Transaction): string {
  if (tx.jenisBiaya && tx.jenisBiaya.trim()) return tx.jenisBiaya.trim();
  const u = (tx.uraian || '').toLowerCase();
  if (/\b(?:honor(?:arium)?|insentif|vakasi)\b/i.test(u)) {
    return 'Operasional';
  }
  if (
    u.includes('upah') ||
    u.includes('tukang') ||
    u.includes('pekerja') ||
    u.includes('ongkos kerja') ||
    u.includes('tenaga')
  ) {
    return 'Upah';
  }
  if (
    u.includes('alat') ||
    u.includes('peralatan') ||
    u.includes('sewa molen') ||
    u.includes('sewa')
  ) {
    return 'Alat';
  }
  if (
    u.includes('operasional') ||
    u.includes('atk') ||
    u.includes('materai') ||
    u.includes('konsumsi') ||
    u.includes('transport') ||
    u.includes('laporan') ||
    u.includes('foto') ||
    u.includes('spanduk') ||
    u.includes('prasasti')
  ) {
    return 'Operasional';
  }
  if (tx.keterangan && tx.keterangan.trim()) {
    return tx.keterangan.trim();
  }
  return 'Bahan';
}

/**
 * Memeriksa apakah suatu transaksi merupakan Penarikan Dana dari Bank ke Kas Tunai.
 * Dana masuk bantuan (SP2D DAK Fisik/Revitalisasi ke Bank) adalah PENERIMAAN BANTUAN murni,
 * BUKAN penarikan dana ke kas tunai.
 */
export function isTarikTunaiOrSp2d(t: Partial<Transaction> | undefined | null): boolean {
  if (!t) return false;
  if (t.metode === 'TARIK_TUNAI') return true;
  const uraian = (t.uraian || '').toLowerCase();
  // Penerimaan bantuan/dana masuk ke rekening bank bukan penarikan tunai
  if (
    t.metode === 'BANK' &&
    t.jenis === 'PENERIMAAN' &&
    (uraian.includes('dana masuk') ||
      uraian.includes('bantuan') ||
      uraian.includes('tahap') ||
      uraian.includes('hibah') ||
      uraian.includes('penerimaan'))
  ) {
    return false;
  }
  if (
    uraian.includes('penarikan') ||
    uraian.includes('tarik tunai') ||
    uraian.includes('ambil tunai') ||
    uraian.includes('tarik dari bank')
  ) {
    return true;
  }
  return false;
}

export const INITIAL_PROFILE: ProjectProfile = {
  namaSekolah: 'SD INPRES 2 PALASA',
  alamat: 'Jl. Trans Sulawesi Desa Palasa Lambori',
  kecamatan: 'KEC. PALASA',
  kabupaten: 'KAB. PARIGI MOUTONG',
  provinsi: 'SULAWESI TENGAH',
  tahunAnggaran: '2026',
  bulanLaporan: 'AGUSTUS 2026',
  tanggalTutupBuku: '31/08/2026',
  judulPekerjaan:
    'REHABILITASI RUANGAN KELAS 1, RUANG KELAS 2, RUANG KELAS 3, RUANG KELAS 4, RUANG KELAS 5, RUANG KELAS 6, RUANG ADMINISTRASI, TOILET SISWA 1, PEMBANGUNAN TOILET SISWA & PENATAAN LINGKUNGAN.',
  namaKepalaSekolah: 'NI KETUT SUKERTI, S.Pd.SD',
  nipKepalaSekolah: '19680505 198803 2 009',
  namaBendahara: 'MOH. RIZAL DAUDO',
  nipBendahara: '-',
  namaPanitia: 'PANITIA PEMBANGUNAN SEKOLAH',
  namaKetuaP2S: 'I MADE SUWITA, S.Pd',
  tempatPelunasan: 'Palasa',
  tampilkanTarikTunaiDiBku: true,
  posisiTarikTunaiDiBku: 'kedua_sisi',
};

export const EMPTY_PROFILE: ProjectProfile = {
  namaSekolah: 'NAMA SEKOLAH',
  alamat: 'Alamat Lengkap Sekolah',
  kecamatan: 'KEC. -',
  kabupaten: 'KAB. -',
  provinsi: 'PROVINSI',
  tahunAnggaran: '2026',
  bulanLaporan: 'AGUSTUS 2026',
  tanggalTutupBuku: '31/08/2026',
  judulPekerjaan: 'PEKERJAAN PEMBANGUNAN / REHABILITASI SARANA SEKOLAH',
  namaKepalaSekolah: 'Nama Kepala Sekolah',
  nipKepalaSekolah: '-',
  namaBendahara: 'Nama Bendahara',
  nipBendahara: '-',
  namaPanitia: 'PANITIA PEMBANGUNAN SATUAN PENDIDIKAN (P2SP)',
  namaKetuaP2S: 'Nama Ketua P2SP',
  namaPelaksana: 'Nama Pelaksana',
  tempatPelunasan: 'Kota/Kabupaten',
  tampilkanTarikTunaiDiBku: true,
  posisiTarikTunaiDiBku: 'kedua_sisi',
};

export const INITIAL_TRANSACTIONS: Transaction[] = [
  {
    id: 'tx-1',
    tanggal: '11/08/2026',
    uraian: 'DANA MASUK DAK FISIK TAHAP 1',
    nomorBukti: '',
    metode: 'BANK',
    jenis: 'PENERIMAAN',
    penerimaan: 692031455,
    pengeluaran: 0,
    penerima: 'KAS DAERAH / KEMENDIKBUD',
  },
  {
    id: 'tx-2',
    tanggal: '15/08/2026',
    uraian: 'PENARIKAN DANA TAHAP 1',
    nomorBukti: '',
    metode: 'TARIK_TUNAI',
    jenis: 'PENERIMAAN',
    penerimaan: 395455000,
    pengeluaran: 395455000,
    penerima: 'BENDAHARA SEKOLAH',
  },
  {
    id: 'tx-3',
    tanggal: '16/08/2026',
    uraian: 'Belanja Spanduk Papan Proyek',
    nomorBukti: 'KW-001',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 50000,
    penerima: 'Percetakan Media Grafika',
  },
  {
    id: 'tx-4',
    tanggal: '16/08/2026',
    uraian: 'Bayar Pemasangan Spanduk',
    nomorBukti: 'KW-002',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 250000,
    penerima: 'Tukang Ilham',
  },
  {
    id: 'tx-5',
    tanggal: '16/08/2026',
    uraian: 'Pembongkaran Dan Pembersihan Rehab Ruang Kelas 6 ruang, ruang administrasi dan Toilet siswa',
    nomorBukti: 'KW-003',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 2500000,
    penerima: 'Kelompok Kerja Pembersihan',
  },
  {
    id: 'tx-6',
    tanggal: '16/08/2026',
    uraian: 'Bayar Perencana & Pengawasan',
    nomorBukti: 'KW-004',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 15550000,
    penerima: 'CV. Cipta Graha Mandiri',
  },
  {
    id: 'tx-7',
    tanggal: '16/08/2026',
    uraian: 'Belanja Material Pasir & Kayu',
    nomorBukti: 'KW-005',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 3900000,
    penerima: 'TB. Sumber Jaya',
    subItems: [
      {
        id: 'sub-7-1',
        nama: 'Pasir Kasar',
        volume: 1.0,
        satuan: 'Ret',
        hargaSatuan: 900000,
        subtotal: 900000,
      },
      {
        id: 'sub-7-2',
        nama: 'Kayu Lata 5x5',
        volume: 1.0,
        satuan: 'Kbk',
        hargaSatuan: 3000000,
        subtotal: 3000000,
      },
    ],
  },
  {
    id: 'tx-8',
    tanggal: '17/08/2026',
    uraian: 'Pembelanjaan Pasir Cor',
    nomorBukti: 'KW-006',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 7500000,
    penerima: 'Depo Pasir Palasa',
    subItems: [
      {
        id: 'sub-8-1',
        nama: 'Pasir Cor',
        volume: 10,
        satuan: 'Ret',
        hargaSatuan: 750000,
        subtotal: 7500000,
      },
    ],
  },
  {
    id: 'tx-9',
    tanggal: '18/08/2026',
    uraian: 'Pembelanjaan batu kali pondasi',
    nomorBukti: 'KW-007',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 7500000,
    penerima: 'UD. Batu Alam',
    subItems: [
      {
        id: 'sub-9-1',
        nama: 'Batu kali pondasi',
        volume: 10,
        satuan: 'Ret',
        hargaSatuan: 750000,
        subtotal: 7500000,
      },
    ],
  },
  {
    id: 'tx-10',
    tanggal: '18/08/2026',
    uraian: 'Belanja Bahan Material Toko',
    nomorBukti: 'KW-008',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 7620000,
    penerima: 'Toko Besi & Semen Lancar',
  },
  {
    id: 'tx-11',
    tanggal: '19/08/2026',
    uraian: 'Belanja Bahan Material Toko',
    nomorBukti: 'KW-009',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 17500000,
    penerima: 'TB. Berkah Bangunan',
  },
  {
    id: 'tx-12',
    tanggal: '19/08/2026',
    uraian: 'Pembelanjaan Batu Bata Merah',
    nomorBukti: 'KW-010',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 10030000,
    penerima: 'Pabrik Bata Lambori',
  },
  {
    id: 'tx-13',
    tanggal: '22/08/2026',
    uraian: 'Bayar Fasilitator Teknik',
    nomorBukti: 'KW-011',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 6668000,
    penerima: 'MOH. RIZAL DAUDO',
  },
  {
    id: 'tx-14',
    tanggal: '29/08/2026',
    uraian: 'Bayar Panjar Upah Tukang Tahap 1',
    nomorBukti: 'KW-012',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 35000000,
    penerima: 'Tukang Ahmad & Tim',
  },
  {
    id: 'tx-15',
    tanggal: '30/08/2026',
    uraian: 'Biaya Fasilitator Manajemen',
    nomorBukti: 'KW-013',
    metode: 'TUNAI',
    jenis: 'PENGELUARAN',
    penerimaan: 0,
    pengeluaran: 8001000,
    penerima: 'Fasilitator DAK Kabupaten',
  },
];

export function calculateBkuRows(transactions: Transaction[]): {
  rows: BkuRow[];
  totalPenerimaan: number;
  totalPengeluaran: number;
  saldoAkhir: number;
} {
  let runningSaldo = 0;
  let totalPenerimaan = 0;
  let totalPengeluaran = 0;

  const rows: BkuRow[] = transactions.map((t, idx) => {
    runningSaldo += t.penerimaan - t.pengeluaran;

    // Pada baris JUMLAH Penerimaan di bawah: hanya mengakumulasi dana riil yang masuk ke rekening sekolah saja.
    // Penarikan dari bank ke kas tunai (mutasi internal kas) tidak dijumlahkan sebagai penerimaan atau pengeluaran kas umum.
    const isPenarikanBankKeTunai = t.metode === 'TARIK_TUNAI';
    if (!isPenarikanBankKeTunai) {
      if (t.jenis === 'PENERIMAAN' || t.penerimaan > 0) {
        totalPenerimaan += t.penerimaan;
      }
      if (t.jenis === 'PENGELUARAN' || t.pengeluaran > 0) {
        totalPengeluaran += t.pengeluaran;
      }
    }

    return {
      no: idx + 1,
      tanggal: formatToSlashDate(t.tanggal),
      uraian: t.uraian,
      nomorBukti: t.nomorBukti,
      penerimaan: t.penerimaan,
      pengeluaran: t.pengeluaran,
      saldo: runningSaldo,
      transaction: t,
    };
  });

  return {
    rows,
    totalPenerimaan,
    totalPengeluaran,
    saldoAkhir: runningSaldo,
  };
}

export function calculateBkuTunaiRows(transactions: Transaction[]): {
  rows: BkuTunaiRow[];
  totalPenerimaan: number;
  totalPengeluaran: number;
  saldoAkhir: number;
} {
  // Hanya transaksi yang melibatkan Kas Tunai (TARIK_TUNAI dan TUNAI)
  const tunaiTransactions = transactions.filter(
    (t) => t.metode === 'TUNAI' || t.metode === 'TARIK_TUNAI'
  );

  let runningSaldo = 0;
  let totalPenerimaan = 0;
  let totalPengeluaran = 0;

  const rows: BkuTunaiRow[] = [];
  let noCounter = 1;

  tunaiTransactions.forEach((t) => {
    // Jika TARIK_TUNAI: uang masuk ke kas fisik tunai
    const penerimaanTunai = t.metode === 'TARIK_TUNAI' ? t.penerimaan : t.jenis === 'PENERIMAAN' ? t.penerimaan : 0;
    // Jika belanja tunai biasa
    const pengeluaranTunai = t.metode === 'TUNAI' && t.jenis === 'PENGELUARAN' ? t.pengeluaran : 0;

    runningSaldo += penerimaanTunai - pengeluaranTunai;
    totalPenerimaan += penerimaanTunai;
    totalPengeluaran += pengeluaranTunai;

    rows.push({
      no: noCounter++,
      tanggal: formatToSlashDate(t.tanggal),
      uraian: t.uraian,
      nomorBukti: t.nomorBukti,
      penerimaan: penerimaanTunai,
      pengeluaran: pengeluaranTunai,
      saldo: runningSaldo,
      transaction: t,
      isParent: Boolean(t.subItems && t.subItems.length > 0),
    });
  });

  return {
    rows,
    totalPenerimaan,
    totalPengeluaran,
    saldoAkhir: runningSaldo,
  };
}

export function calculateBkBankRows(transactions: Transaction[]): {
  rows: BkBankRow[];
  totalDebet: number;
  totalKredit: number;
  saldoAkhir: number;
} {
  // Sesuai aturan: Buku Kas Bank HANYA mencatat:
  // 1. Transaksi dana masuk ke rekening sekolah (Debet)
  // 2. Transaksi dana tarik tunai dari rekening sekolah (Kredit)
  const bankTransactions = transactions.filter(
    (t) =>
      (t.metode === 'BANK' && t.jenis === 'PENERIMAAN') ||
      t.metode === 'TARIK_TUNAI'
  );

  let runningSaldo = 0;
  let totalDebet = 0;
  let totalKredit = 0;

  const rows: BkBankRow[] = [];
  let noCounter = 1;

  bankTransactions.forEach((t) => {
    let debet = 0;
    let kredit = 0;

    if (t.metode === 'BANK' && t.jenis === 'PENERIMAAN') {
      debet = t.penerimaan;
    } else if (t.metode === 'TARIK_TUNAI') {
      // Penarikan tunai dari rekening sekolah (Kredit Bank)
      kredit = t.pengeluaran > 0 ? t.pengeluaran : t.penerimaan;
    }

    runningSaldo += debet - kredit;
    totalDebet += debet;
    totalKredit += kredit;

    rows.push({
      no: noCounter++,
      tanggal: formatToSlashDate(t.tanggal),
      uraian: t.uraian,
      nomorBukti: t.nomorBukti,
      debet,
      kredit,
      saldo: runningSaldo,
      transaction: t,
    });
  });

  return {
    rows,
    totalDebet,
    totalKredit,
    saldoAkhir: runningSaldo,
  };
}

export function calculateSummary(transactions: Transaction[]): SummaryStats {
  const bku = calculateBkuRows(transactions);
  const bank = calculateBkBankRows(transactions);
  const tunai = calculateBkuTunaiRows(transactions);

  // Realisasi belanja = semua pengeluaran real (bukan transfer internal)
  const totalRealisasi = transactions.reduce((acc, t) => {
    if (t.metode === 'TUNAI' && t.jenis === 'PENGELUARAN') {
      return acc + t.pengeluaran;
    }
    if (t.metode === 'BANK' && t.jenis === 'PENGELUARAN') {
      return acc + t.pengeluaran;
    }
    return acc;
  }, 0);

  // Total pagu / penerimaan murni (dana DAK masuk)
  const totalPagu = transactions.reduce((acc, t) => {
    if (t.metode === 'BANK' && t.jenis === 'PENERIMAAN') {
      return acc + t.penerimaan;
    }
    return acc;
  }, 0);

  const persentase = totalPagu > 0 ? (totalRealisasi / totalPagu) * 100 : 0;

  return {
    totalPenerimaan: totalPagu,
    totalPengeluaran: totalRealisasi,
    saldoKumulatif: bku.saldoAkhir,
    saldoBank: bank.saldoAkhir,
    saldoTunai: tunai.saldoAkhir,
    persentaseRealisasi: Math.min(100, Math.max(0, persentase)),
  };
}

/**
 * Compares two transactions chronologically according to "susunan tanggal berjalan":
 * 1. Primary rule: Strict chronological date order (susunan tanggal berjalan).
 *    Transactions with earlier dates ALWAYS precede transactions with later dates.
 *    (e.g. 01/10/2026 comes before 04/10/2026, which comes before 13/10/2026, including for penarikan tunai).
 * 2. Secondary rule (on the exact same date):
 *    Inflow / Tarik Tunai comes before expenditures so that incoming funds are recorded before being disbursed.
 * 3. Tertiary rule (on the same date with same funding status):
 *    Sort by receipt number / BKU number if present.
 * 4. Fallback:
 *    Stable tie-breaker by transaction ID.
 */
export function compareTransactionsByBkuAndDate(a: Transaction, b: Transaction): number {
  const isoA = indonesianDateToIso(a.tanggal) || '9999-99-99';
  const isoB = indonesianDateToIso(b.tanggal) || '9999-99-99';

  // 1. Primary rule: Strict chronological date order (susunan tanggal berjalan)
  if (isoA !== isoB) {
    return isoA.localeCompare(isoB);
  }

  // 2. On the same date: Inflow / Tarik Tunai comes before expenditure
  const isFundingA = a.jenis === 'PENERIMAAN' || a.metode === 'TARIK_TUNAI';
  const isFundingB = b.jenis === 'PENERIMAAN' || b.metode === 'TARIK_TUNAI';
  if (isFundingA && !isFundingB) return -1;
  if (!isFundingA && isFundingB) return 1;

  // 3. On the same date with same funding status:
  // Sort by receipt number (BKU / KW number) if present
  const parsedA = parseBkuNumber(a.nomorBukti || '');
  const parsedB = parseBkuNumber(b.nomorBukti || '');

  if (parsedA && parsedB) {
    if (parsedA.num !== parsedB.num) {
      return parsedA.num - parsedB.num;
    }
  } else if (parsedA && !parsedB) {
    return -1;
  } else if (!parsedA && parsedB) {
    return 1;
  }

  // 4. Stable tie-breaker by transaction ID
  return (a.id || '').localeCompare(b.id || '');
}

export function sortTransactionsChronologically(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort(compareTransactionsByBkuAndDate);
}

export function groupTransactionsByMonthlyBooks(
  transactions: Transaction[],
  profile?: ProjectProfile
): MonthlyBookGroup[] {
  const sorted = sortTransactionsChronologically(transactions);

  // Group transactions by monthKey (YYYY-MM)
  const mapMonth = new Map<string, { monthName: string; year: number; list: Transaction[] }>();

  sorted.forEach((t) => {
    const my = extractMonthAndYear(t.tanggal);
    const monthName = my?.month || 'Agustus';
    const year = my?.year || 2026;
    const monthIdx = BULAN_LIST.findIndex((m) => m.toLowerCase() === monthName.toLowerCase());
    const padMonth = String(monthIdx >= 0 ? monthIdx + 1 : 8).padStart(2, '0');
    const monthKey = `${year}-${padMonth}`;

    if (!mapMonth.has(monthKey)) {
      mapMonth.set(monthKey, {
        monthName,
        year,
        list: [],
      });
    }
    mapMonth.get(monthKey)!.list.push(t);
  });

  if (mapMonth.size === 0) {
    const profMonth = profile?.bulanLaporan || 'AGUSTUS 2026';
    const my = extractMonthAndYear(profMonth);
    const monthName = my?.month || 'Agustus';
    const year = my?.year || 2026;
    const monthIdx = BULAN_LIST.findIndex((m) => m.toLowerCase() === monthName.toLowerCase());
    const padMonth = String(monthIdx >= 0 ? monthIdx + 1 : 8).padStart(2, '0');
    const monthKey = `${year}-${padMonth}`;
    mapMonth.set(monthKey, { monthName, year, list: [] });
  }

  // Sort month keys ascending (e.g. 2026-08, 2026-09)
  const sortedMonthKeys = Array.from(mapMonth.keys()).sort();
  const groups: MonthlyBookGroup[] = [];

  let cumulativePenerimaanBku = 0;
  let cumulativePengeluaranBku = 0;
  let runningSaldoBku = 0;
  let runningSaldoTunai = 0;
  let runningSaldoBank = 0;

  sortedMonthKeys.forEach((key, idx) => {
    const { monthName, year, list } = mapMonth.get(key)!;
    const label = `${monthName} ${year}`;
    const tanggalTutupBuku = getClosingDateForMonth(monthName, year);
    const isFirstMonth = idx === 0;
    const prevGroup = idx > 0 ? groups[idx - 1] : undefined;
    const prevMonthLabel = prevGroup ? prevGroup.label : undefined;
    const prevMonthName = prevGroup ? prevGroup.monthName : '';

    const prevPenerimaanBku = cumulativePenerimaanBku;
    const prevPengeluaranBku = cumulativePengeluaranBku;
    const prevSaldoBku = runningSaldoBku;
    const prevSaldoTunai = runningSaldoTunai;
    const prevSaldoBank = runningSaldoBank;

    // 1. BKU
    const bkuRows: BkuRow[] = [];
    let bkuRowNo = 1;
    let bkuInitialRow: BkuRow | undefined = undefined;
    const firstDateStr = getFirstDateForMonth(monthName, year);

    if (!isFirstMonth) {
      bkuInitialRow = {
        no: bkuRowNo++,
        tanggal: firstDateStr,
        uraian: `Sisa Saldo Bulan ${prevMonthName}`,
        nomorBukti: '',
        penerimaan: prevPenerimaanBku,
        pengeluaran: prevPengeluaranBku,
        saldo: prevSaldoBku,
        isInitialRow: true,
        transaction: {
          id: `initial-bku-${key}`,
          tanggal: firstDateStr,
          uraian: `Sisa Saldo Bulan ${prevMonthName}`,
          nomorBukti: '',
          metode: 'BANK',
          jenis: 'PENERIMAAN',
          penerimaan: prevPenerimaanBku,
          pengeluaran: prevPengeluaranBku,
        },
      };
      bkuRows.push(bkuInitialRow);
    }

    let monthPenerimaanBku = 0;
    let monthPengeluaranBku = 0;
    const showTarikTunaiInBku = Boolean(profile?.tampilkanTarikTunaiDiBku);
    const posisiTarikTunai = profile?.posisiTarikTunaiDiBku || 'penerimaan';

    list.forEach((t) => {
      const isPenarikanBankKeTunai = isTarikTunaiOrSp2d(t);
      const nominalTarik = t.penerimaan > 0 ? t.penerimaan : (t.pengeluaran > 0 ? t.pengeluaran : 0);

      if (!isPenarikanBankKeTunai) {
        runningSaldoBku += t.penerimaan - t.pengeluaran;
        if (t.jenis === 'PENERIMAAN' || t.penerimaan > 0) {
          monthPenerimaanBku += t.penerimaan;
        }
        if (t.jenis === 'PENGELUARAN' || t.pengeluaran > 0) {
          monthPengeluaranBku += t.pengeluaran;
        }

        bkuRows.push({
          no: bkuRowNo++,
          tanggal: formatToSlashDate(t.tanggal),
          uraian: t.uraian,
          nomorBukti: t.nomorBukti,
          jenisBiaya: getJenisBiaya(t),
          penerimaan: t.penerimaan,
          pengeluaran: t.pengeluaran,
          saldo: runningSaldoBku,
          transaction: t,
        });
      } else if (showTarikTunaiInBku) {
        // Mutasi Kas Internal (Penarikan Bank -> Kas Tunai)
        // Menurut standar Bimtek Revitalisasi SD, jika dicatat di BKU Umum:
        // Baris 1: Pengeluaran dari Rekening Bank (BB-...)
        // Baris 2: Penerimaan di Kas Tunai (SP2D-... / BKT-...)
        // Dampak neto saldo = 0, sehingga Saldo BKU = Saldo Bank + Saldo Kas Tunai
        monthPengeluaranBku += nominalTarik;
        const saldoSetelahBankOut = runningSaldoBku - nominalTarik;
        bkuRows.push({
          no: bkuRowNo++,
          tanggal: formatToSlashDate(t.tanggal),
          uraian: `Penarikan tunai dari rekening Bank (untuk Kas Tunai)`,
          nomorBukti: t.nomorBukti || 'BB-001',
          jenisBiaya: undefined,
          penerimaan: 0,
          pengeluaran: nominalTarik,
          saldo: saldoSetelahBankOut,
          transaction: t,
        });

        monthPenerimaanBku += nominalTarik;
        runningSaldoBku = saldoSetelahBankOut + nominalTarik;
        bkuRows.push({
          no: bkuRowNo++,
          tanggal: formatToSlashDate(t.tanggal),
          uraian: `Penerimaan kas tunai dari penarikan Bank`,
          nomorBukti: t.nomorBukti || 'SP2D-001',
          jenisBiaya: undefined,
          penerimaan: nominalTarik,
          pengeluaran: 0,
          saldo: runningSaldoBku,
          transaction: t,
        });
      }
    });

    const totalPenerimaanBku = isFirstMonth
      ? monthPenerimaanBku
      : prevPenerimaanBku + monthPenerimaanBku;
    const totalPengeluaranBku = isFirstMonth
      ? monthPengeluaranBku
      : prevPengeluaranBku + monthPengeluaranBku;

    // 2. BKU Tunai
    const tunaiRows: BkuTunaiRow[] = [];
    let tunaiRowNo = 1;
    let tunaiInitialRow: BkuTunaiRow | undefined = undefined;

    if (!isFirstMonth) {
      tunaiInitialRow = {
        no: tunaiRowNo++,
        tanggal: firstDateStr,
        uraian: `Sisa Saldo Kas Tunai Bulan ${prevMonthName}`,
        nomorBukti: '',
        penerimaan: prevSaldoTunai,
        pengeluaran: 0,
        saldo: prevSaldoTunai,
        isInitialRow: true,
        transaction: {
          id: `initial-tunai-${key}`,
          tanggal: firstDateStr,
          uraian: `Sisa Saldo Kas Tunai Bulan ${prevMonthName}`,
          nomorBukti: '',
          metode: 'TUNAI',
          jenis: 'PENERIMAAN',
          penerimaan: prevSaldoTunai,
          pengeluaran: 0,
        },
      };
      tunaiRows.push(tunaiInitialRow);
    }

    let monthPenerimaanTunai = 0;
    let monthPengeluaranTunai = 0;

    const tunaiList = list.filter(
      (t) => t.metode === 'TUNAI' || t.metode === 'TARIK_TUNAI'
    );

    tunaiList.forEach((t) => {
      const penerimaanTunai =
        t.metode === 'TARIK_TUNAI'
          ? t.penerimaan
          : t.jenis === 'PENERIMAAN'
          ? t.penerimaan
          : 0;
      const pengeluaranTunai =
        t.metode === 'TUNAI' && t.jenis === 'PENGELUARAN' ? t.pengeluaran : 0;

      runningSaldoTunai += penerimaanTunai - pengeluaranTunai;
      monthPenerimaanTunai += penerimaanTunai;
      monthPengeluaranTunai += pengeluaranTunai;

      tunaiRows.push({
        no: tunaiRowNo++,
        tanggal: formatToSlashDate(t.tanggal),
        uraian: t.uraian,
        nomorBukti: t.nomorBukti,
        penerimaan: penerimaanTunai,
        pengeluaran: pengeluaranTunai,
        saldo: runningSaldoTunai,
        transaction: t,
        isParent: Boolean(t.subItems && t.subItems.length > 0),
      });
    });

    const totalPenerimaanTunai = isFirstMonth
      ? monthPenerimaanTunai
      : prevSaldoTunai + monthPenerimaanTunai;
    const totalPengeluaranTunai = monthPengeluaranTunai;

    // 3. BK Bank
    const bankRows: BkBankRow[] = [];
    let bankRowNo = 1;
    let bankInitialRow: BkBankRow | undefined = undefined;

    if (!isFirstMonth) {
      bankInitialRow = {
        no: bankRowNo++,
        tanggal: firstDateStr,
        uraian: `Sisa Saldo Bank Bulan ${prevMonthName}`,
        nomorBukti: '',
        debet: prevSaldoBank,
        kredit: 0,
        saldo: prevSaldoBank,
        isInitialRow: true,
        transaction: {
          id: `initial-bank-${key}`,
          tanggal: firstDateStr,
          uraian: `Sisa Saldo Bank Bulan ${prevMonthName}`,
          nomorBukti: '',
          metode: 'BANK',
          jenis: 'PENERIMAAN',
          penerimaan: prevSaldoBank,
          pengeluaran: 0,
        },
      };
      bankRows.push(bankInitialRow);
    }

    let monthDebetBank = 0;
    let monthKreditBank = 0;

    const bankList = list.filter(
      (t) =>
        (t.metode === 'BANK' && t.jenis === 'PENERIMAAN') ||
        t.metode === 'TARIK_TUNAI'
    );

    bankList.forEach((t) => {
      let debet = 0;
      let kredit = 0;

      if (t.metode === 'BANK' && t.jenis === 'PENERIMAAN') {
        debet = t.penerimaan;
      } else if (t.metode === 'TARIK_TUNAI') {
        kredit = t.pengeluaran > 0 ? t.pengeluaran : t.penerimaan;
      }

      runningSaldoBank += debet - kredit;
      monthDebetBank += debet;
      monthKreditBank += kredit;

      bankRows.push({
        no: bankRowNo++,
        tanggal: formatToSlashDate(t.tanggal),
        uraian: t.uraian,
        nomorBukti: t.nomorBukti,
        debet,
        kredit,
        saldo: runningSaldoBank,
        transaction: t,
      });
    });

    const totalDebetBank = isFirstMonth
      ? monthDebetBank
      : prevSaldoBank + monthDebetBank;
    const totalKreditBank = monthKreditBank;

    // Update cumulative for next month
    cumulativePenerimaanBku = totalPenerimaanBku;
    cumulativePengeluaranBku = totalPengeluaranBku;

    groups.push({
      monthKey: key,
      monthName,
      year,
      label,
      tanggalTutupBuku,
      isFirstMonth,
      prevMonthLabel,
      transactions: list,
      bku: {
        initialRow: bkuInitialRow,
        rows: bkuRows,
        totalPenerimaan: totalPenerimaanBku,
        totalPengeluaran: totalPengeluaranBku,
        saldoAkhir: runningSaldoBku,
        monthPenerimaan: monthPenerimaanBku,
        monthPengeluaran: monthPengeluaranBku,
      },
      bkuTunai: {
        initialRow: tunaiInitialRow,
        rows: tunaiRows,
        totalPenerimaan: totalPenerimaanTunai,
        totalPengeluaran: totalPengeluaranTunai,
        saldoAkhir: runningSaldoTunai,
        monthPenerimaan: monthPenerimaanTunai,
        monthPengeluaran: monthPengeluaranTunai,
      },
      bkBank: {
        initialRow: bankInitialRow,
        rows: bankRows,
        totalDebet: totalDebetBank,
        totalKredit: totalKreditBank,
        saldoAkhir: runningSaldoBank,
        monthDebet: monthDebetBank,
        monthKredit: monthKreditBank,
      },
      summary: {
        saldoBank: runningSaldoBank,
        saldoTunai: runningSaldoTunai,
        saldoKumulatif: runningSaldoBku,
      },
    });
  });

  return groups;
}
