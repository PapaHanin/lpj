import {
  DinasTemplateKategori,
  PajakRowItem,
  SubItem,
  Transaction,
  TransactionJenis,
  TransactionMetode,
} from '../types';
import {
  BULAN_LIST,
  extractMonthAndYear,
  formatToShortSlashDate,
  formatToSlashDate,
  indonesianDateToIso,
} from './dateUtils';
import { isTarikTunaiOrSp2d, sortTransactionsChronologically } from './calculations';
import {
  canonicalJenisPajak,
  detectHonorP2spTaxProfile,
  detectTaxForTransaction,
  HonorP2spChoice,
  isPasirOrBatuItem,
  resolveHonorP2spChoiceProfile,
} from './pajakUtils';

export type DinasBuktiPrefix = 'TF' | 'CEK' | 'BKT' | 'KW' | 'SPL' | 'BPN' | 'BPD';

export interface DinasTemplateDefinition {
  id: DinasTemplateKategori;
  label: string;
  shortLabel: string;
  prefix: DinasBuktiPrefix | '';
  defaultMetode: TransactionMetode;
  defaultJenis: TransactionJenis;
  badge: string;
  description: string;
}

export const DINAS_TEMPLATES: DinasTemplateDefinition[] = [
  {
    id: 'belanja_material_pajak',
    label: 'Belanja Material / Alat (> Rp2 Jt)',
    shortLabel: 'Material > 2Jt',
    prefix: 'KW',
    defaultMetode: 'BANK',
    defaultJenis: 'PENGELUARAN',
    badge: 'PPN 11% + PPh 22',
    description: 'Otomatis hitung DPP, PPN 11%, PPh 22 (1,5%) & baris setor BPN.',
  },
  {
    id: 'konsumsi_rapat',
    label: 'Konsumsi Rapat (PBJT 10%)',
    shortLabel: 'Konsumsi PBJT',
    prefix: 'KW',
    defaultMetode: 'TUNAI',
    defaultJenis: 'PENGELUARAN',
    badge: 'Pajak Daerah 10%',
    description: 'Otomatis rangkai uraian DPP + PBJT 10%, pungutan & setor BPD.',
  },
  {
    id: 'jasa_perencana',
    label: 'Jasa Perencana / Pengawas',
    shortLabel: 'Jasa Konstruksi',
    prefix: 'KW',
    defaultMetode: 'BANK',
    defaultJenis: 'PENGELUARAN',
    badge: 'PPh 4(2) 3,5%/4%',
    description: 'Otomatis potong PPh Pasal 4 ayat (2) (SKA 3,5% / Non-SKA 4%).',
  },
  {
    id: 'upah_tukang_periode',
    label: 'Upah Tukang / Kepala Tukang (Periode)',
    shortLabel: 'Upah Periode',
    prefix: 'KW',
    defaultMetode: 'TUNAI',
    defaultJenis: 'PENGELUARAN',
    badge: 'PPh 21 (2,5% / 0%)',
    description: 'Otomatis tulis (hari x upah) & opsi potongan PPh 21 (5% x 50%).',
  },
  {
    id: 'upah_harian',
    label: 'Upah Pekerja Harian (≤ Rp450rb)',
    shortLabel: 'Upah Harian 0%',
    prefix: 'KW',
    defaultMetode: 'TUNAI',
    defaultJenis: 'PENGELUARAN',
    badge: 'PPh 21 0% (Nihil)',
    description: 'Otomatis tulis upah harian + opsi catatan nihil 0% di Buku Pajak.',
  },
  {
    id: 'belanja_siplah',
    label: 'Belanja via SIPLah',
    shortLabel: 'SIPLah (SPL)',
    prefix: 'SPL',
    defaultMetode: 'BANK',
    defaultJenis: 'PENGELUARAN',
    badge: 'Bebas Pungut',
    description: 'Kode SPL & akhiran "(tidak dipungut pajak oleh sekolah)".',
  },
  {
    id: 'nota_kecil',
    label: 'Belanja Kecil (< Rp2 Jt) Bebas Pajak',
    shortLabel: 'Belanja < 2Jt (KW)',
    prefix: 'KW',
    defaultMetode: 'TUNAI',
    defaultJenis: 'PENGELUARAN',
    badge: 'Bebas PPN/PPh 22',
    description: 'Kode KW & akhiran "(DPP di bawah Rp2.000.000, tidak dipungut PPN/PPh 22)".',
  },
  {
    id: 'tarik_tunai',
    label: 'Tarik Tunai Bank ke Kas Tunai',
    shortLabel: 'Tarik Tunai (CEK)',
    prefix: 'CEK',
    defaultMetode: 'TARIK_TUNAI',
    defaultJenis: 'PENERIMAAN',
    badge: 'Mutasi 2 Baris',
    description: 'Kode CEK, otomatis keluar dari Bank & masuk ke Kas Tunai.',
  },
  {
    id: 'dana_bantuan',
    label: 'Penerimaan Dana Bantuan (TF)',
    shortLabel: 'Dana Masuk (TF)',
    prefix: 'TF',
    defaultMetode: 'BANK',
    defaultJenis: 'PENERIMAAN',
    badge: 'Penerimaan Bank',
    description: 'Kode TF, otomatis rangkai uraian tahap & persentase pagu.',
  },
  {
    id: 'manual',
    label: 'Mode Manual / Bebas',
    shortLabel: 'Manual Bebas',
    prefix: 'KW',
    defaultMetode: 'TUNAI',
    defaultJenis: 'PENGELUARAN',
    badge: 'Ketik Sendiri',
    description: 'Ketik uraian & nomor bukti secara bebas seperti biasa.',
  },
];

function getMonthTwoDigitAndYearTwoDigit(tanggal: string): { mm: string; yy: string } {
  const my = extractMonthAndYear(tanggal);
  if (my) {
    const idx = BULAN_LIST.findIndex((m) => m.toLowerCase() === my.month.toLowerCase());
    const mm = String(idx >= 0 ? idx + 1 : 7).padStart(2, '0');
    const yy = String(my.year).slice(-2);
    return { mm, yy };
  }
  const now = new Date();
  return {
    mm: String(now.getMonth() + 1).padStart(2, '0'),
    yy: String(now.getFullYear()).slice(-2),
  };
}

/**
 * Menghasilkan nomor bukti otomatis format Dinas: [PREFIX]-[MM]-[NNN]
 * Contoh: KW-07-001, TF-07-001, CEK-07-001, SPL-07-001, BPN-07-001, BPD-07-001
 */
export function getNextDinasBuktiNumber(
  prefix: DinasBuktiPrefix,
  tanggal: string,
  transactions: Transaction[],
  pajakRows: PajakRowItem[] = [],
  offset: number = 0
): string {
  const { mm } = getMonthTwoDigitAndYearTwoDigit(tanggal);
  const regex = new RegExp(`^${prefix}-${mm}-(\\d+)$`, 'i');
  const legacyRegex = new RegExp(`^${prefix}-(\\d+)$`, 'i');

  let maxNum = 0;
  const checkStr = (no?: string, rowDate?: string) => {
    if (!no) return;
    const trimmed = no.trim();
    const m = trimmed.match(regex);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
      return;
    }
    // Juga cek jika bulan cocok tapi format lama (misal KW-008)
    if (rowDate) {
      const { mm: rowMm } = getMonthTwoDigitAndYearTwoDigit(rowDate);
      if (rowMm === mm) {
        const lm = trimmed.match(legacyRegex);
        if (lm) {
          const n = parseInt(lm[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
    }
  };

  transactions.forEach((t) => checkStr(t.nomorBukti, t.tanggal));
  pajakRows.forEach((r) => checkStr(r.nomorBukti, r.tanggal));

  return `${prefix}-${mm}-${String(maxNum + 1 + offset).padStart(3, '0')}`;
}

/**
 * Menghasilkan nomor dokumen pajak otomatis format Dinas:
 * - PBJT-2607-0001
 * - BPU-2607-0001
 * - BP21-2607-0001
 * - 040026000000700001 (Faktur Pajak)
 */
export function getNextTaxDocNumber(
  docType: 'PBJT' | 'BPU' | 'BP21' | 'FAKTUR',
  tanggal: string,
  pajakRows: PajakRowItem[] = [],
  offset: number = 0
): string {
  const { mm, yy } = getMonthTwoDigitAndYearTwoDigit(tanggal);
  const yymm = `${yy}${mm}`;

  if (docType === 'FAKTUR') {
    const monthNum = parseInt(mm, 10);
    const prefix = `0400${yy}000000${monthNum}`;
    let maxSeq = 0;
    pajakRows.forEach((r) => {
      if (r.nomorBuktiPajak && r.nomorBuktiPajak.startsWith(prefix)) {
        const tail = r.nomorBuktiPajak.slice(prefix.length);
        const n = parseInt(tail, 10);
        if (!isNaN(n) && n > maxSeq) maxSeq = n;
      }
    });
    return `${prefix}${String(maxSeq + 1 + offset).padStart(5, '0')}`;
  }

  const regex = new RegExp(`^${docType}-${yymm}-(\\d+)$`, 'i');
  let maxSeq = 0;
  pajakRows.forEach((r) => {
    const m = (r.nomorBuktiPajak || '').trim().match(regex);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  });
  return `${docType}-${yymm}-${String(maxSeq + 1 + offset).padStart(4, '0')}`;
}

export function formatRpDot(n: number): string {
  return `Rp${Math.round(n || 0).toLocaleString('id-ID')}`;
}

/**
 * Menyesuaikan huruf item rincian nota agar natural seperti format Dinas:
 * Singkatan huruf kapital (ATK, PVC, LED, SNI, AC) dipertahankan, kata biasa menjadi huruf kecil.
 */
function formatItemNameForDinasSentence(rawName: string): string {
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      if (/^[A-Z0-9]{2,6}$/.test(word) && /[A-Z]/.test(word)) {
        return word;
      }
      return word.toLowerCase();
    })
    .join(' ');
}

/**
 * Opsi B: Menggabungkan SELURUH nama barang dari rincian nota (subItems) tanpa disingkat "dll".
 * Contoh:
 * - 1 item: "semen"
 * - 2 item: "besi beton dan kawat bendrat"
 * - 3+ item: "semen, pasir, dan batu"
 */
export function formatSubItemsForDinasUraian(subItems?: SubItem[]): string {
  if (!subItems || subItems.length === 0) return '';
  const seen = new Set<string>();
  const names: string[] = [];

  subItems.forEach((item) => {
    const formatted = formatItemNameForDinasSentence(item.nama || '');
    if (!formatted) return;
    const key = formatted.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(formatted);
    }
  });

  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} dan ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, dan ${names[names.length - 1]}`;
}

/**
 * Menggabungkan judul singkat (jika diisi) + rincian nota (Opsi B):
 * - Jika judul singkat kosong & rincian ada -> "semen, pasir, dan batu"
 * - Jika judul singkat diisi (misal "alat kerja") & rincian ada -> "alat kerja (sekop, gerobak, dan ember)"
 * - Jika rincian kosong -> pakai judul singkat apa adanya
 */
export function resolveDinasItemLabel(manualLabel: string, subItems?: SubItem[]): string {
  const manual = (manualLabel || '').trim();
  const subText = formatSubItemsForDinasUraian(subItems);

  if (!manual && subText) return subText;
  if (manual && subText) {
    if (manual.includes('(') || manual.toLowerCase() === subText.toLowerCase()) {
      return manual;
    }
    return `${manual} (${subText})`;
  }
  return manual;
}

/**
 * Menyusun uraian ringkas format Dinas untuk Mode Manual / BKU Tunai
 * dari Rincian Barang Nota (Opsi B) + Nama Toko / Penerima.
 */
export function buildManualDinasUraianFromRincian(params: {
  subItems?: SubItem[];
  penerima?: string;
  nominal?: number;
  jenis?: TransactionJenis;
}): string {
  const itemsText = formatSubItemsForDinasUraian(params.subItems);
  const toko = (params.penerima || '').trim();
  const nominal = Math.round(params.nominal || 0);
  if (!itemsText && !toko) return '';

  const baseBarang = itemsText ? `Pembelian ${itemsText}` : 'Pembelian barang';
  const withToko = toko ? `${baseBarang} - ${toko}` : baseBarang;

  if (params.jenis !== 'PENERIMAAN' && nominal > 0 && nominal < 2000000) {
    return `${withToko} (DPP di bawah Rp2.000.000, tidak dipungut PPN/PPh 22)`;
  }
  return withToko;
}

export interface DinasTemplateFormInput {
  kategori: DinasTemplateKategori;
  tanggal: string; // DD/MM/YYYY
  nomorBukti: string;
  metode: TransactionMetode;
  // Short fields
  barangAtauKegiatan: string; // e.g. "semen, pasir, dan batu" / "rapat sosialisasi dan pembentukan P2SP"
  namaTokoAtauPenerima: string; // e.g. "TB Maju Jaya" / "RM Sederhana" / "Ir. Budi Santoso" / "Slamet"
  nominalTotal: number; // Nilai DPP atau Bruto sesuai nominalInputMode
  nominalInputMode?: 'DPP' | 'BRUTO'; // 'DPP' = harga belum pajak (pajak dihitung langsung % x nominal, total BKU = DPP + pajak); 'BRUTO' = sudah termasuk pajak
  subItems?: SubItem[]; // Rincian barang nota (otomatis masuk ke uraian - Opsi B)
  // Dana bantuan
  tahapBantuan?: string; // e.g. "Tahap I"
  persenTahap?: string; // e.g. "70%"
  paguTotal?: number; // e.g. 600000000
  // Jasa konstruksi
  punyaSka?: boolean; // true = 3.5%, false = 4%
  // Upah
  jabatanPekerja?: 'pekerja harian' | 'tukang' | 'kepala tukang' | string;
  periodeUpah?: string; // e.g. "periode 20-31 Juli 2026"
  jumlahHari?: number;
  upahPerHari?: number;
  potongPph21Upah?: boolean; // untuk tukang periode (2.5%)
  catatNihilDiBukuPajak?: boolean; // untuk pekerja harian (0%)
  // Pajak & Setor
  kenakanPajak?: boolean;
  statusSetor?: 'SUDAH' | 'BELUM';
  tanggalSetor?: string; // DD/MM/YYYY
  nomorNtpn1?: string;
  nomorNtpn2?: string;
  nomorFakturPajak?: string;
}

export interface DinasTemplateOutput {
  uraian: string;
  nomorBukti: string;
  metode: TransactionMetode;
  jenis: TransactionJenis;
  jenisBiaya?: string;
  penerimaan: number;
  pengeluaran: number;
  penerima: string;
  dpp: number;
  taxRows: Omit<PajakRowItem, 'id'>[];
}

export function buildDinasTemplateOutput(
  input: DinasTemplateFormInput,
  transactions: Transaction[],
  pajakRows: PajakRowItem[]
): DinasTemplateOutput {
  const tglFull = formatToSlashDate(input.tanggal);
  const tglShort = formatToShortSlashDate(input.tanggal);
  const tglSetorFull = formatToSlashDate(input.tanggalSetor || input.tanggal);
  const isSudahSetor = input.statusSetor !== 'BELUM';
  const metodeSumber: 'BANK' | 'TUNAI' = input.metode === 'BANK' ? 'BANK' : 'TUNAI';

  const barang = resolveDinasItemLabel(input.barangAtauKegiatan || '', input.subItems);
  const toko = (input.namaTokoAtauPenerima || '').trim();
  const nominal = Math.round(input.nominalTotal || 0);

  switch (input.kategori) {
    case 'dana_bantuan': {
      const tahap = (input.tahapBantuan || 'Tahap I').trim();
      const persen = (input.persenTahap || '70%').trim();
      const pagu = input.paguTotal || 0;
      const paguPart = pagu > 0 ? ` (${persen} x ${formatRpDot(pagu)})` : '';
      return {
        uraian: `Penerimaan dana bantuan pemerintah Revitalisasi SD ${tahap}${paguPart}`,
        nomorBukti:
          input.nomorBukti || getNextDinasBuktiNumber('TF', tglFull, transactions, pajakRows),
        metode: 'BANK',
        jenis: 'PENERIMAAN',
        penerimaan: nominal,
        pengeluaran: 0,
        penerima: toko || 'KAS DAERAH / KEMENDIKBUD',
        dpp: nominal,
        taxRows: [],
      };
    }

    case 'tarik_tunai': {
      return {
        uraian: 'Penarikan tunai dari rekening bank untuk kas tunai',
        nomorBukti:
          input.nomorBukti || getNextDinasBuktiNumber('CEK', tglFull, transactions, pajakRows),
        metode: 'TARIK_TUNAI',
        jenis: 'PENERIMAAN',
        penerimaan: nominal,
        pengeluaran: nominal,
        penerima: toko || 'Bendahara Sekolah',
        dpp: nominal,
        taxRows: [],
      };
    }

    case 'belanja_siplah': {
      const siplahTokoSuffix = toko ? ` - ${toko}` : '';
      return {
        uraian: `Pembelian ${barang || 'barang/ATK'}${siplahTokoSuffix} melalui SIPLAH (tidak dipungut pajak oleh sekolah)`,
        nomorBukti:
          input.nomorBukti || getNextDinasBuktiNumber('SPL', tglFull, transactions, pajakRows),
        metode: input.metode === 'TUNAI' ? 'TUNAI' : 'BANK',
        jenis: 'PENGELUARAN',
        jenisBiaya: 'Operasional',
        penerimaan: 0,
        pengeluaran: nominal,
        penerima: toko || 'Penyedia SIPLah',
        dpp: nominal,
        taxRows: [],
      };
    }

    case 'nota_kecil': {
      const ntTokoSuffix = toko ? ` - ${toko}` : '';
      const ntPrefix = barang
        ? /^pembelian|^penjilidan|^fotokopi|^cetak/i.test(barang)
          ? barang
          : `Pembelian ${barang}`
        : 'Belanja operasional';
      return {
        uraian: `${ntPrefix}${ntTokoSuffix} (DPP di bawah Rp2.000.000, tidak dipungut PPN/PPh 22)`,
        nomorBukti:
          input.nomorBukti || getNextDinasBuktiNumber('KW', tglFull, transactions, pajakRows),
        metode: metodeSumber,
        jenis: 'PENGELUARAN',
        jenisBiaya: 'Operasional',
        penerimaan: 0,
        pengeluaran: nominal,
        penerima: toko || 'Toko / Penyedia',
        dpp: nominal,
        taxRows: [],
      };
    }

    case 'konsumsi_rapat': {
      const isDppMode = input.nominalInputMode !== 'BRUTO';
      const dpp = isDppMode ? nominal : Math.round((nominal * 100) / 110);
      const pbjt = isDppMode ? Math.round(dpp * 0.1) : Math.max(0, nominal - dpp);
      const totalPengeluaran = isDppMode ? dpp + pbjt : nominal;
      const noKw =
        input.nomorBukti || getNextDinasBuktiNumber('KW', tglFull, transactions, pajakRows);
      const rmSuffix = toko ? ` - ${toko}` : '';
      const kegiatan = barang || 'rapat sosialisasi dan pembentukan P2SP';
      const taxRows: Omit<PajakRowItem, 'id'>[] = [];

      if (input.kenakanPajak !== false && pbjt > 0) {
        const pbjtDocNo = getNextTaxDocNumber('PBJT', tglFull, pajakRows);
        taxRows.push({
          tanggal: tglFull,
          nomorBukti: noKw,
          uraian: `Pungutan pajak daerah (PBJT makanan dan minuman 10%) atas konsumsi ${kegiatan}${rmSuffix}`,
          penerimaan: pbjt,
          pengeluaran: 0,
          isTaxRow: true,
          jenisPajak: 'Pajak Daerah',
          jenisBuktiPajak: 'Bukti Pungut',
          nomorBuktiPajak: pbjtDocNo,
          statusSetor: isSudahSetor ? 'SUDAH' : 'BELUM',
          keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
          metodeSumber,
        });

        if (isSudahSetor) {
          const noBpd = getNextDinasBuktiNumber('BPD', tglSetorFull, transactions, pajakRows);
          taxRows.push({
            tanggal: tglSetorFull,
            nomorBukti: noBpd,
            uraian: `Setor pajak daerah (PBJT) atas konsumsi ${kegiatan}${rmSuffix}`,
            penerimaan: 0,
            pengeluaran: pbjt,
            isTaxRow: true,
            jenisPajak: 'Pajak Daerah',
            jenisBuktiPajak: 'NTPD',
            nomorBuktiPajak: input.nomorNtpn1?.trim() || '-',
            statusSetor: 'SUDAH',
            metodeSumber,
          });
        }
      }

      return {
        uraian: `Pembelian konsumsi ${kegiatan}${rmSuffix} (DPP ${formatRpDot(dpp)} + PBJT 10%)`,
        nomorBukti: noKw,
        metode: metodeSumber,
        jenis: 'PENGELUARAN',
        jenisBiaya: 'Operasional',
        penerimaan: 0,
        pengeluaran: totalPengeluaran,
        penerima: toko || 'Rumah Makan',
        dpp,
        taxRows,
      };
    }

    case 'jasa_perencana': {
      const rate = input.punyaSka !== false ? 0.035 : 0.04;
      const rateLabel = input.punyaSka !== false ? '3,5%' : '4%';
      const skaNote = input.punyaSka !== false ? ' (memiliki SKA)' : ' (non-SKA)';
      const pph4 = Math.round(nominal * rate);
      const noKw =
        input.nomorBukti || getNextDinasBuktiNumber('KW', tglFull, transactions, pajakRows);
      const jasa = barang || 'jasa perencana konstruksi';
      const konsultan = toko || 'Konsultan Perencana';
      const taxRows: Omit<PajakRowItem, 'id'>[] = [];

      if (input.kenakanPajak !== false && pph4 > 0) {
        const bpuNo = getNextTaxDocNumber('BPU', tglFull, pajakRows);
        taxRows.push({
          tanggal: tglFull,
          nomorBukti: noKw,
          uraian: `Potongan PPh 4 ayat (2) ${rateLabel} ${jasa} - ${konsultan}${skaNote}`,
          penerimaan: pph4,
          pengeluaran: 0,
          isTaxRow: true,
          jenisPajak: 'PPH 4',
          jenisBuktiPajak: 'Bukti Potong',
          nomorBuktiPajak: bpuNo,
          statusSetor: isSudahSetor ? 'SUDAH' : 'BELUM',
          keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
          metodeSumber,
        });

        if (isSudahSetor) {
          const noBpn = getNextDinasBuktiNumber('BPN', tglSetorFull, transactions, pajakRows);
          taxRows.push({
            tanggal: tglSetorFull,
            nomorBukti: noBpn,
            uraian: `Setor PPh 4 ayat (2) ${jasa} - ${konsultan}`,
            penerimaan: 0,
            pengeluaran: pph4,
            isTaxRow: true,
            jenisPajak: 'PPH 4',
            jenisBuktiPajak: 'NTPN',
            nomorBuktiPajak: input.nomorNtpn1?.trim() || '-',
            statusSetor: 'SUDAH',
            metodeSumber,
          });
        }
      }

      return {
        uraian: `Pembayaran ${jasa} - ${konsultan} (DPP ${formatRpDot(nominal)})`,
        nomorBukti: noKw,
        metode: metodeSumber,
        jenis: 'PENGELUARAN',
        jenisBiaya: 'Operasional',
        penerimaan: 0,
        pengeluaran: nominal,
        penerima: konsultan,
        dpp: nominal,
        taxRows,
      };
    }

    case 'belanja_material_pajak': {
      const isDppMode = input.nominalInputMode !== 'BRUTO';
      let dpp = isDppMode ? nominal : Math.round((nominal * 100) / 111);
      const kenaPajak = input.kenakanPajak !== false && dpp > 2000000;
      let ppn = 0;
      let pph22 = 0;
      let totalPengeluaran = nominal;

      if (kenaPajak) {
        if (isDppMode) {
          ppn = Math.round(dpp * 0.11);
          pph22 = Math.round(dpp * 0.015);
          totalPengeluaran = dpp + ppn;
        } else {
          ppn = Math.max(0, nominal - dpp);
          pph22 = Math.round(dpp * 0.015);
          totalPengeluaran = nominal;
        }
      } else {
        dpp = nominal;
        totalPengeluaran = nominal;
      }

      const noKw =
        input.nomorBukti || getNextDinasBuktiNumber('KW', tglFull, transactions, pajakRows);
      const itemLabel = barang || 'material bangunan';
      const tokoSuffix = toko ? ` - ${toko}` : '';
      const taxRows: Omit<PajakRowItem, 'id'>[] = [];

      if (kenaPajak) {
        const fakturNo =
          input.nomorFakturPajak?.trim() || getNextTaxDocNumber('FAKTUR', tglFull, pajakRows);
        const bpuNo = getNextTaxDocNumber('BPU', tglFull, pajakRows);

        taxRows.push({
          tanggal: tglFull,
          nomorBukti: noKw,
          uraian: `Pungutan PPN 11% atas pembelian ${itemLabel}${tokoSuffix}`,
          penerimaan: ppn,
          pengeluaran: 0,
          isTaxRow: true,
          jenisPajak: 'PPN',
          jenisBuktiPajak: 'Faktur Pajak',
          nomorBuktiPajak: fakturNo,
          statusSetor: isSudahSetor ? 'SUDAH' : 'BELUM',
          keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
          metodeSumber,
        });

        taxRows.push({
          tanggal: tglFull,
          nomorBukti: noKw,
          uraian: `Pungutan PPh 22 (1,5%) atas pembelian ${itemLabel}${tokoSuffix}`,
          penerimaan: pph22,
          pengeluaran: 0,
          isTaxRow: true,
          jenisPajak: 'PPH 22',
          jenisBuktiPajak: 'Bukti Pungut',
          nomorBuktiPajak: bpuNo,
          statusSetor: isSudahSetor ? 'SUDAH' : 'BELUM',
          keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
          metodeSumber,
        });

        if (isSudahSetor) {
          const noBpn1 = getNextDinasBuktiNumber('BPN', tglSetorFull, transactions, pajakRows, 0);
          const noBpn2 = getNextDinasBuktiNumber('BPN', tglSetorFull, transactions, pajakRows, 1);

          taxRows.push({
            tanggal: tglSetorFull,
            nomorBukti: noBpn1,
            uraian: `Setor PPN atas pembelian ${itemLabel}${tokoSuffix}`,
            penerimaan: 0,
            pengeluaran: ppn,
            isTaxRow: true,
            jenisPajak: 'PPN',
            jenisBuktiPajak: 'NTPN',
            nomorBuktiPajak: input.nomorNtpn1?.trim() || '-',
            statusSetor: 'SUDAH',
            metodeSumber,
          });

          taxRows.push({
            tanggal: tglSetorFull,
            nomorBukti: noBpn2,
            uraian: `Setor PPh 22 atas pembelian ${itemLabel}${tokoSuffix}`,
            penerimaan: 0,
            pengeluaran: pph22,
            isTaxRow: true,
            jenisPajak: 'PPH 22',
            jenisBuktiPajak: 'NTPN',
            nomorBuktiPajak: input.nomorNtpn2?.trim() || '-',
            statusSetor: 'SUDAH',
            metodeSumber,
          });
        }
      }

      return {
        uraian: kenaPajak
          ? `Pembelian ${itemLabel}${tokoSuffix} (DPP ${formatRpDot(dpp)} + PPN 11%)`
          : `Pembelian ${itemLabel}${tokoSuffix} (DPP di bawah Rp2.000.000, tidak dipungut PPN/PPh 22)`,
        nomorBukti: noKw,
        metode: metodeSumber,
        jenis: 'PENGELUARAN',
        jenisBiaya: 'Bahan',
        penerimaan: 0,
        pengeluaran: totalPengeluaran,
        penerima: toko || 'Toko Bangunan',
        dpp,
        taxRows,
      };
    }

    case 'upah_harian': {
      const nama = toko || 'Pekerja';
      const hari = Math.max(1, input.jumlahHari || 1);
      const upahHari = input.upahPerHari || Math.round(nominal / hari);
      const totalUpah = input.upahPerHari ? hari * upahHari : nominal;
      const noKw =
        input.nomorBukti || getNextDinasBuktiNumber('KW', tglFull, transactions, pajakRows);
      const taxRows: Omit<PajakRowItem, 'id'>[] = [];

      if (input.catatNihilDiBukuPajak) {
        const bp21No = getNextTaxDocNumber('BP21', tglFull, pajakRows);
        taxRows.push({
          tanggal: tglFull,
          nomorBukti: noKw,
          uraian: `PPh 21 upah harian ${nama} tanggal ${tglShort} (upah harian <= Rp450.000, kumulatif <= Rp4.500.000 dan <= 20 hari/bulan, tarif 0%)`,
          penerimaan: 0,
          pengeluaran: 0,
          isTaxRow: true,
          isNihilTax: true,
          jenisPajak: 'PPH 21',
          jenisBuktiPajak: 'Bukti Potong',
          nomorBuktiPajak: bp21No,
          statusSetor: 'SUDAH',
          keteranganSetor: 'Meskipun nihil, tetap harus dicatat',
          metodeSumber,
        });
      }

      return {
        uraian: `Upah harian ${nama} (pekerja harian) tanggal ${tglShort} (${hari} hari x ${formatRpDot(upahHari)})`,
        nomorBukti: noKw,
        metode: metodeSumber,
        jenis: 'PENGELUARAN',
        jenisBiaya: 'Upah',
        penerimaan: 0,
        pengeluaran: totalUpah,
        penerima: nama,
        dpp: totalUpah,
        taxRows,
      };
    }

    case 'upah_tukang_periode': {
      const nama = toko || 'Tukang';
      const jabatan = (input.jabatanPekerja || 'tukang').trim();
      const periode = (input.periodeUpah || barang || 'bulan berjalan').trim();
      const hari = Math.max(1, input.jumlahHari || 1);
      const upahHari = input.upahPerHari || Math.round(nominal / hari);
      const totalUpah = input.upahPerHari ? hari * upahHari : nominal;
      const noKw =
        input.nomorBukti || getNextDinasBuktiNumber('KW', tglFull, transactions, pajakRows);
      const taxRows: Omit<PajakRowItem, 'id'>[] = [];

      if (input.potongPph21Upah && totalUpah > 0) {
        const pph21 = Math.round(totalUpah * 0.5 * 0.05); // 5% x 50% = 2,5%
        const bp21No = getNextTaxDocNumber('BP21', tglFull, pajakRows);

        taxRows.push({
          tanggal: tglFull,
          nomorBukti: noKw,
          uraian: `Potongan PPh 21 upah ${nama} (${jabatan}) ${periode} (5% x 50% x ${formatRpDot(totalUpah)})`,
          penerimaan: pph21,
          pengeluaran: 0,
          isTaxRow: true,
          jenisPajak: 'PPH 21',
          jenisBuktiPajak: 'Bukti Potong',
          nomorBuktiPajak: bp21No,
          statusSetor: isSudahSetor ? 'SUDAH' : 'BELUM',
          keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
          metodeSumber,
        });

        if (isSudahSetor) {
          const noBpn = getNextDinasBuktiNumber('BPN', tglSetorFull, transactions, pajakRows);
          taxRows.push({
            tanggal: tglSetorFull,
            nomorBukti: noBpn,
            uraian: `Setor PPh 21 upah ${nama} (${jabatan}) ${periode}`,
            penerimaan: 0,
            pengeluaran: pph21,
            isTaxRow: true,
            jenisPajak: 'PPH 21',
            jenisBuktiPajak: 'NTPN',
            nomorBuktiPajak: input.nomorNtpn1?.trim() || '-',
            statusSetor: 'SUDAH',
            metodeSumber,
          });
        }
      }

      return {
        uraian: `Upah ${nama} (${jabatan}) ${periode} (${hari} hari x ${formatRpDot(upahHari)})`,
        nomorBukti: noKw,
        metode: metodeSumber,
        jenis: 'PENGELUARAN',
        jenisBiaya: 'Upah',
        penerimaan: 0,
        pengeluaran: totalUpah,
        penerima: nama,
        dpp: totalUpah,
        taxRows,
      };
    }

    case 'manual':
    default:
      return {
        uraian: barang,
        nomorBukti: input.nomorBukti,
        metode: input.metode,
        jenis: 'PENGELUARAN',
        jenisBiaya: 'Bahan',
        penerimaan: 0,
        pengeluaran: nominal,
        penerima: toko,
        dpp: nominal,
        taxRows: [],
      };
  }
}

/**
 * Menebak metadata Dinas (Jenis Bukti Pajak, Nomor Bukti Pajak, Jenis Pajak)
 * untuk baris pajak lama agar tetap tampil rapi 10 kolom tanpa mengubah data lama user.
 */
export function inferDinasTaxDisplayMeta(
  row: PajakRowItem,
  idx: number = 0
): {
  jenisBuktiPajak: string;
  nomorBuktiPajak: string;
  jenisPajakDisplay: string;
} {
  const u = (row.uraian || '').toLowerCase();
  const isSetor = row.pengeluaran > 0 && row.penerimaan === 0;
  const jpRaw = (row.jenisPajak || '').toUpperCase();

  // 1. Jenis Pajak Display
  let jenisPajakDisplay = row.jenisPajak || '';
  if (!jenisPajakDisplay) {
    if (u.includes('pbjt') || u.includes('pajak daerah')) jenisPajakDisplay = 'Pajak Daerah';
    else if (u.includes('ppn')) jenisPajakDisplay = 'PPN';
    else if (u.includes('pph 22') || u.includes('pph22')) jenisPajakDisplay = 'PPH 22';
    else if (u.includes('pph 21') || u.includes('pph21')) jenisPajakDisplay = 'PPH 21';
    else if (u.includes('pph 23') || u.includes('pph23')) jenisPajakDisplay = 'PPH 23';
    else if (u.includes('pph 4') || u.includes('pasal 4')) jenisPajakDisplay = 'PPH 4';
    else jenisPajakDisplay = 'PPN';
  } else {
    if (jpRaw.includes('DAERAH') || jpRaw.includes('PBJT')) jenisPajakDisplay = 'Pajak Daerah';
    else if (jpRaw === 'PPH 4%' || jpRaw.includes('4(2)') || jpRaw.includes('PASAL 4')) jenisPajakDisplay = 'PPH 4';
    else if (jpRaw === 'PPH 22') jenisPajakDisplay = 'PPH 22';
    else if (jpRaw === 'PPH 21') jenisPajakDisplay = 'PPH 21';
    else if (jpRaw === 'PPH 23') jenisPajakDisplay = 'PPH 23';
    else if (jpRaw === 'PPN') jenisPajakDisplay = 'PPN';
  }

  // 2. Jenis Bukti Pajak
  let jenisBuktiPajak = row.jenisBuktiPajak || '';
  if (!jenisBuktiPajak) {
    if (isSetor) {
      jenisBuktiPajak =
        jenisPajakDisplay === 'Pajak Daerah' || (row.nomorBukti || '').toUpperCase().startsWith('BPD')
          ? 'NTPD'
          : 'NTPN';
    } else if (jenisPajakDisplay === 'PPN') {
      jenisBuktiPajak = 'Faktur Pajak';
    } else if (jenisPajakDisplay === 'PPH 21' || jenisPajakDisplay === 'PPH 4' || jenisPajakDisplay === 'PPH 23') {
      jenisBuktiPajak = 'Bukti Potong';
    } else {
      jenisBuktiPajak = 'Bukti Pungut';
    }
  }

  // 3. Nomor Bukti Pajak
  let nomorBuktiPajak = row.nomorBuktiPajak || '';
  if (!nomorBuktiPajak) {
    const { mm, yy } = getMonthTwoDigitAndYearTwoDigit(row.tanggal);
    const seq = String(idx + 1).padStart(4, '0');
    if (isSetor) {
      nomorBuktiPajak = '-';
    } else if (jenisPajakDisplay === 'Pajak Daerah') {
      nomorBuktiPajak = `PBJT-${yy}${mm}-${seq}`;
    } else if (jenisPajakDisplay === 'PPH 21') {
      nomorBuktiPajak = `BP21-${yy}${mm}-${seq}`;
    } else if (jenisPajakDisplay === 'PPN') {
      nomorBuktiPajak = `0400${yy}000000${parseInt(mm, 10)}${String(idx + 1).padStart(5, '0')}`;
    } else {
      nomorBuktiPajak = `BPU-${yy}${mm}-${seq}`;
    }
  }

  return {
    jenisBuktiPajak,
    nomorBuktiPajak,
    jenisPajakDisplay,
  };
}

export type LegacyDinasCategory =
  | 'SUDAH_DINAS'
  | 'TARIK_TUNAI'
  | 'DANA_BANTUAN'
  | 'SIPLAH'
  | 'KONSUMSI_PBJT'
  | 'JASA_KONSTRUKSI'
  | 'UPAH'
  | 'MATERIAL_PPN'
  | 'NOTA_KECIL'
  | 'BELANJA_UMUM';

export type LegacyNominalMode = 'DPP_TAMBAH_PAJAK' | 'BRUTO_SUDAH_TERMASUK';

export interface LegacyTransactionCleanupProposal {
  txId: string;
  tanggal: string;
  nomorBukti: string;
  metode: TransactionMetode;
  jenis: TransactionJenis;
  nominal: number; // nominal lama di BKU
  proposedNominal: number; // nominal pengeluaran/penerimaan BKU baru (DPP + PPN/PBJT di mode DPP_TAMBAH_PAJAK)
  proposedDpp: number; // nilai DPP yang tercantum di uraian
  taxAddedToPengeluaran: number; // PPN 11% atau PBJT 10% yang ditambahkan ke pengeluaran BKU
  isOldDppShrinkArtifact?: boolean; // true jika sempat terkena konversi 100/111 sebelumnya
  oldUraian: string;
  oldPenerima: string;
  subItemsSummary: string;
  hasSubItems: boolean;
  detectedCategory: LegacyDinasCategory;
  categoryLabel: string;
  needsCleanup: boolean;
  missingToko: boolean;
  proposedPenerima: string;
  proposedUraian: string;
  linkedPajakCount: number;
  hasTaxMismatch: boolean;
  taxMismatchSummary: string;
}

const GENERIC_PENERIMA_PLACEHOLDERS = new Set([
  '-',
  'toko / penyedia',
  'toko bangunan',
  'penyedia siplah',
  'rumah makan',
  'konsultan perencana',
  'pekerja',
  'tukang',
]);

function isGenericLegacyBelanjaLabel(label: string): boolean {
  const s = label.trim().toLowerCase();
  if (!s) return true;
  return /^(?:belanja\s+)?(?:(?:bahan|material|bangunan|toko|barang|perlengkapan|operasional|nota|keperluan\s+proyek|keperluan\s+sekolah|atk\s*&\s*bahan)(?:\s+(?:dan|&|\/))?\s*)+$/i.test(
    s
  );
}

function extractCleanTokoFromTx(tx: Transaction, overrideToko?: string): string {
  if (overrideToko !== undefined) {
    return overrideToko.trim();
  }
  const direct = (tx.penerima || '').trim();
  if (direct && !GENERIC_PENERIMA_PLACEHOLDERS.has(direct.toLowerCase())) {
    return direct;
  }

  // Coba ekstrak dari pola " ... - Nama Toko (DPP ...)" atau " ... - Nama Toko"
  const rawU = (tx.uraian || '').replace(/\s*\((?:DPP|tidak dipungut)[^)]*\)\s*$/i, '').trim();
  const dashIdx = rawU.lastIndexOf(' - ');
  if (dashIdx > 0) {
    const candidate = rawU.slice(dashIdx + 3).trim();
    if (
      candidate &&
      candidate.length <= 60 &&
      !/^Rp\d/i.test(candidate) &&
      !GENERIC_PENERIMA_PLACEHOLDERS.has(candidate.toLowerCase())
    ) {
      return candidate;
    }
  }
  return '';
}

function stripLegacyUraianWrapper(rawUraian: string, extractedToko: string): string {
  let s = (rawUraian || '').trim();
  // Hapus suffix kurung Dinas lama kalau ada agar tidak ganda
  s = s.replace(/\s*\((?:DPP|tidak dipungut pajak oleh sekolah)[^)]*\)\s*$/i, '').trim();
  s = s.replace(/\s*melalui SIPLAH\s*$/i, '').trim();

  // Hapus suffix " - Nama Toko"
  if (extractedToko) {
    const escaped = extractedToko.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`\\s*-\\s*${escaped}\\s*$`, 'i'), '').trim();
  } else {
    const dashIdx = s.lastIndexOf(' - ');
    if (dashIdx > 0) {
      const tail = s.slice(dashIdx + 3).trim();
      if (tail.length > 0 && tail.length <= 60) {
        s = s.slice(0, dashIdx).trim();
      }
    }
  }

  // Hapus awalan kata kerja umum
  s = s
    .replace(/^(?:pembelian|belanja|pengeluaran|pembayaran|biaya|bayar)\s+/i, '')
    .trim();

  return s;
}

function extractInlineDppNumber(uraian?: string): number | null {
  if (!uraian) return null;
  const m = uraian.match(/\(DPP\s+Rp\s*([\d.]+)/i);
  if (!m) return null;
  const num = parseInt(m[1].replace(/\./g, ''), 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Mendeteksi apakah transaksi lama pernah dirapikan dengan rumus lama (DPP = 100/111 atau 100/110 dari nominal),
 * padahal nilai nominal belanja aslinya (atau rincian item nota) merupakan harga DPP.
 */
function isLegacyDppShrinkArtifact(tx: Transaction, nominal: number): boolean {
  if (tx.templateKategori || nominal <= 0) return false;
  const inlineDpp = extractInlineDppNumber(tx.uraian);
  if (!inlineDpp || inlineDpp >= nominal) return false;

  const uLower = (tx.uraian || '').toLowerCase();
  const isPpn = uLower.includes('ppn');
  const isPbjt = uLower.includes('pbjt');
  if (!isPpn && !isPbjt) return false;

  const divisor = isPbjt ? 110 : 111;
  if (Math.round((nominal * 100) / divisor) !== inlineDpp) {
    return false;
  }

  // Sinyal kuat 1: Total rincian nota (subItems) sama persis dengan nominal (bukan inlineDpp)
  if (tx.subItems && tx.subItems.length > 0) {
    const subSum = tx.subItems.reduce((acc, s) => acc + (s.subtotal || 0), 0);
    if (subSum > 0 && Math.abs(subSum - nominal) <= 5 && inlineDpp < subSum - 10) {
      return true;
    }
    if (subSum > 0 && Math.abs(subSum - inlineDpp) <= 5) {
      return false; // Memang DPP-nya = subSum dan nominal sudah ditambah pajak
    }
  }

  // Sinyal kuat 2: Nominal merupakan angka bulat ribuan, sedangkan inlineDpp hasil bagi 100/111 bukan kelipatan 100
  if (nominal % 1000 === 0 && inlineDpp % 100 !== 0) {
    return true;
  }

  return false;
}

function isAlreadyDinasFormat(tx: Transaction): boolean {
  const u = (tx.uraian || '').trim();
  if (!u) return false;
  if (isTarikTunaiOrSp2d(tx)) {
    return u === 'Penarikan tunai dari rekening bank untuk kas tunai';
  }
  if (tx.jenis === 'PENERIMAAN' && tx.metode === 'BANK') {
    return /^Penerimaan dana bantuan/i.test(u);
  }
  if (
    /\(DPP\s+Rp[\d.]+/i.test(u) ||
    /\(DPP di bawah Rp2\.000\.000/i.test(u) ||
    /\(tidak dipungut pajak oleh sekolah\)/i.test(u)
  ) {
    return true;
  }
  if (/^Upah\s+.+\(\d+\s*hari\s*x\s*Rp[\d.]+\)/i.test(u)) {
    return true;
  }
  return false;
}

export function buildProposalForLegacyTransaction(
  tx: Transaction,
  pajakRows: PajakRowItem[],
  overrideToko?: string,
  nominalMode: LegacyNominalMode = 'DPP_TAMBAH_PAJAK'
): LegacyTransactionCleanupProposal {
  const isTarik = isTarikTunaiOrSp2d(tx);
  const nominal =
    tx.jenis === 'PENERIMAAN' || isTarik
      ? tx.penerimaan || tx.pengeluaran || 0
      : tx.pengeluaran || 0;

  const linkedTaxes = pajakRows.filter(
    (p) =>
      p.linkedTxId === tx.id ||
      (p.nomorBukti && tx.nomorBukti && p.nomorBukti.trim() === tx.nomorBukti.trim())
  );

  const subItemsSummary = formatSubItemsForDinasUraian(tx.subItems);
  const hasSubItems = Boolean(tx.subItems && tx.subItems.length > 0 && subItemsSummary);
  const proposedPenerima = isTarik ? tx.penerima || 'Bendahara Sekolah' : extractCleanTokoFromTx(tx, overrideToko);
  const uLower = (tx.uraian || '').toLowerCase();

  // Tentukan label item/kegiatan bersih
  const strippedLabel = stripLegacyUraianWrapper(tx.uraian || '', proposedPenerima);
  const cleanedLabelSentence = formatItemNameForDinasSentence(strippedLabel);

  let resolvedItemText = '';
  if (hasSubItems) {
    const subLowerWords = subItemsSummary
      .split(/,\s*|\s+dan\s+/)
      .map((w) => w.trim().toLowerCase())
      .filter((w) => w.length >= 3);
    const cleanedLower = cleanedLabelSentence.toLowerCase();
    const overlapsWithSubItems =
      !cleanedLower ||
      isGenericLegacyBelanjaLabel(cleanedLower) ||
      subLowerWords.some((w) => cleanedLower.includes(w));

    resolvedItemText = overlapsWithSubItems
      ? subItemsSummary
      : `${cleanedLabelSentence} (${subItemsSummary})`;
  } else {
    resolvedItemText = isGenericLegacyBelanjaLabel(cleanedLabelSentence)
      ? ''
      : cleanedLabelSentence;
  }

  const tokoSuffix = proposedPenerima ? ` - ${proposedPenerima}` : '';
  const isOldDppShrinkArtifact =
    nominalMode === 'DPP_TAMBAH_PAJAK' && isLegacyDppShrinkArtifact(tx, nominal);
  const alreadyDinas = isAlreadyDinasFormat(tx) && !isOldDppShrinkArtifact;

  // Cek apakah transaksi SUDAH dalam format DPP + Pajak yang benar (pengeluaran === dpp + pajak)
  // agar saat dirapikan ulang tidak menambah pajak 2 kali lipat!
  const existingInlineDpp = extractInlineDppNumber(tx.uraian);
  const alreadyIncludesAddedPpn =
    Boolean(existingInlineDpp) &&
    !isOldDppShrinkArtifact &&
    uLower.includes('ppn') &&
    Math.abs((existingInlineDpp || 0) + Math.round((existingInlineDpp || 0) * 0.11) - nominal) <= 5;
  const alreadyIncludesAddedPbjt =
    Boolean(existingInlineDpp) &&
    !isOldDppShrinkArtifact &&
    uLower.includes('pbjt') &&
    Math.abs((existingInlineDpp || 0) + Math.round((existingInlineDpp || 0) * 0.1) - nominal) <= 5;

  let detectedCategory: LegacyDinasCategory = 'BELANJA_UMUM';
  let categoryLabel = 'Belanja Umum';
  let proposedUraian = tx.uraian || '';
  let proposedNominal = nominal;
  let proposedDpp = nominal;
  let taxAddedToPengeluaran = 0;

  if (isTarik) {
    detectedCategory = alreadyDinas ? 'SUDAH_DINAS' : 'TARIK_TUNAI';
    categoryLabel = alreadyDinas ? 'Sudah Format Dinas' : 'Tarik Tunai (CEK)';
    proposedUraian = 'Penarikan tunai dari rekening bank untuk kas tunai';
  } else if (tx.jenis === 'PENERIMAAN' && tx.metode === 'BANK') {
    if (alreadyDinas) {
      detectedCategory = 'SUDAH_DINAS';
      categoryLabel = 'Sudah Format Dinas';
      proposedUraian = tx.uraian;
    } else {
      detectedCategory = 'DANA_BANTUAN';
      categoryLabel = 'Dana Masuk (TF)';
      const extra = strippedLabel ? ` (${strippedLabel})` : '';
      proposedUraian = `Penerimaan dana bantuan pemerintah Revitalisasi Sekolah${extra}`;
    }
  } else if (uLower.includes('siplah') || (tx.nomorBukti || '').toUpperCase().startsWith('SPL')) {
    detectedCategory = 'SIPLAH';
    categoryLabel = 'SIPLah (Bebas Pungut)';
    const itemSiplah =
      resolvedItemText.replace(/\s*(?:melalui|via)\s+siplah/gi, '').trim() || 'barang/ATK';
    proposedUraian = `Pembelian ${itemSiplah}${tokoSuffix} melalui SIPLAH (tidak dipungut pajak oleh sekolah)`;
  } else if (
    uLower.includes('konsumsi') ||
    uLower.includes('snack') ||
    uLower.includes('makan') ||
    uLower.includes('katering') ||
    linkedTaxes.some((p) => (p.jenisPajak || '').toLowerCase().includes('daerah') || (p.uraian || '').toLowerCase().includes('pbjt'))
  ) {
    detectedCategory = 'KONSUMSI_PBJT';
    categoryLabel = 'Konsumsi PBJT 10%';
    let dpp = nominal;
    if (alreadyIncludesAddedPbjt && existingInlineDpp) {
      dpp = existingInlineDpp;
      taxAddedToPengeluaran = 0;
      proposedNominal = nominal;
    } else if (nominalMode === 'DPP_TAMBAH_PAJAK') {
      dpp = nominal;
      const pbjt = Math.round(dpp * 0.1);
      taxAddedToPengeluaran = pbjt;
      proposedNominal = dpp + pbjt;
    } else {
      dpp = Math.round((nominal * 100) / 110);
      taxAddedToPengeluaran = 0;
      proposedNominal = nominal;
    }
    proposedDpp = dpp;
    const kegiatan =
      resolvedItemText.replace(/^konsumsi\s+/i, '').trim() || 'rapat kegiatan';
    proposedUraian = `Pembelian konsumsi ${kegiatan}${tokoSuffix} (DPP ${formatRpDot(dpp)} + PBJT 10%)`;
  } else if (
    /\b(?:perencana|pengawas|konsultan)\b/i.test(uLower) ||
    linkedTaxes.some((p) => (p.jenisPajak || '').includes('4'))
  ) {
    detectedCategory = 'JASA_KONSTRUKSI';
    categoryLabel = 'Jasa Konstruksi PPh 4(2)';
    const jasa = resolvedItemText || 'jasa konstruksi';
    proposedUraian = `Pembayaran ${jasa}${tokoSuffix} (DPP ${formatRpDot(nominal)})`;
  } else if (
    tx.jenisBiaya === 'Upah' ||
    uLower.includes('upah') ||
    uLower.includes('tukang') ||
    uLower.includes('pekerja harian')
  ) {
    if (alreadyDinas && (!overrideToko || overrideToko.trim() === (tx.penerima || '').trim())) {
      detectedCategory = 'SUDAH_DINAS';
      categoryLabel = 'Sudah Format Dinas';
      proposedUraian = tx.uraian;
    } else {
      detectedCategory = 'UPAH';
      categoryLabel = 'Upah Pekerja / Tukang';
      const baseUpah = (tx.uraian || '').replace(/\s*\((?:DPP|tidak dipungut)[^)]*\)\s*$/i, '').trim();
      const normalizedUpah = /^upah/i.test(baseUpah) ? baseUpah : `Upah ${strippedLabel || 'tukang/pekerja'}`;
      if (proposedPenerima && !normalizedUpah.toLowerCase().includes(proposedPenerima.toLowerCase())) {
        proposedUraian = `${normalizedUpah} - ${proposedPenerima}`;
      } else {
        proposedUraian = normalizedUpah;
      }
    }
  } else if (nominal > 0 && nominal < 2_000_000) {
    detectedCategory = 'NOTA_KECIL';
    categoryLabel = 'Nota < 2Jt (Bebas PPN/PPh 22)';
    const itemNt = resolvedItemText || 'keperluan operasional';
    const prefixNt = /^(?:penjilidan|fotokopi|cetak)/i.test(itemNt)
      ? itemNt.charAt(0).toUpperCase() + itemNt.slice(1)
      : `Pembelian ${itemNt}`;
    proposedUraian = `${prefixNt}${tokoSuffix} (DPP di bawah Rp2.000.000, tidak dipungut PPN/PPh 22)`;
  } else {
    const hasPpnTax = linkedTaxes.some(
      (p) =>
        (p.jenisPajak || '').toUpperCase().includes('PPN') ||
        (p.uraian || '').toLowerCase().includes('ppn')
    );
    let taxableSubSum = 0;
    let hasOtherMaterialInSubItems = false;
    if (hasSubItems && tx.subItems) {
      tx.subItems.forEach((sub) => {
        const isExempt = isPasirOrBatuItem(sub.nama || '') || /upah|tukang|ongkos/i.test(sub.nama || '');
        if (!isExempt) {
          hasOtherMaterialInSubItems = true;
          taxableSubSum += sub.subtotal || 0;
        }
      });
    }
    const looksLikeStore = /\b(?:tb|toko|cv|pt|ud|kios|depot)\b/i.test(proposedPenerima);
    const isPurePasirBatuNoPpn =
      !hasPpnTax &&
      !looksLikeStore &&
      (hasSubItems ? !hasOtherMaterialInSubItems : isPasirOrBatuItem(tx.uraian || ''));

    const dppBaseCandidate =
      hasSubItems && taxableSubSum > 0 && taxableSubSum < nominal ? taxableSubSum : nominal;

    if (dppBaseCandidate > 2_000_000 && !isPurePasirBatuNoPpn) {
      detectedCategory = 'MATERIAL_PPN';
      categoryLabel = 'Material > 2Jt (DPP + PPN 11%)';
      let dpp = dppBaseCandidate;
      if (alreadyIncludesAddedPpn && existingInlineDpp) {
        dpp = existingInlineDpp;
        taxAddedToPengeluaran = 0;
        proposedNominal = nominal;
      } else if (nominalMode === 'DPP_TAMBAH_PAJAK') {
        dpp = dppBaseCandidate;
        const ppn = Math.round(dpp * 0.11);
        taxAddedToPengeluaran = ppn;
        proposedNominal = nominal + ppn;
      } else {
        dpp = Math.round((dppBaseCandidate * 100) / 111);
        taxAddedToPengeluaran = 0;
        proposedNominal = nominal;
      }
      proposedDpp = dpp;
      const itemMat = resolvedItemText || 'material bangunan';
      proposedUraian = `Pembelian ${itemMat}${tokoSuffix} (DPP ${formatRpDot(dpp)} + PPN 11%)`;
    } else {
      detectedCategory = 'BELANJA_UMUM';
      categoryLabel = isPurePasirBatuNoPpn ? 'Pasir/Batu Lokal (Tanpa PPN)' : 'Belanja Umum';
      const itemGen = resolvedItemText || 'material';
      proposedUraian = `Pembelian ${itemGen}${tokoSuffix}`;
    }
  }

  const taxAssessment = assessLinkedTaxConsistencyForTx(tx, pajakRows);

  // Jika sebelumnya sudah format Dinas DAN tidak ada perubahan nominal maupun rincian nota/toko baru
  const hasNewRincianToUpgrade =
    hasSubItems && !uLower.includes(subItemsSummary.split(',')[0].split(' dan ')[0].trim().toLowerCase());

  const hasNominalChange = proposedNominal !== nominal;
  let needsCleanup =
    ((proposedUraian.trim() !== (tx.uraian || '').trim() || hasNominalChange) &&
      (!alreadyDinas || hasNewRincianToUpgrade || hasNominalChange || overrideToko !== undefined)) ||
    taxAssessment.hasTaxMismatch;

  if (alreadyDinas && !hasNewRincianToUpgrade && !hasNominalChange && overrideToko === undefined) {
    detectedCategory = 'SUDAH_DINAS';
    categoryLabel = taxAssessment.hasTaxMismatch
      ? 'Format Dinas (Pajak Perlu Diselaraskan)'
      : 'Sudah Format Dinas';
    proposedUraian = tx.uraian;
    needsCleanup = taxAssessment.hasTaxMismatch;
  }

  const missingToko =
    !isTarik &&
    tx.jenis === 'PENGELUARAN' &&
    !proposedPenerima &&
    detectedCategory !== 'SUDAH_DINAS';

  return {
    txId: tx.id,
    tanggal: formatToSlashDate(tx.tanggal),
    nomorBukti: tx.nomorBukti || '',
    metode: tx.metode,
    jenis: tx.jenis,
    nominal,
    proposedNominal,
    proposedDpp,
    taxAddedToPengeluaran,
    isOldDppShrinkArtifact,
    oldUraian: tx.uraian || '',
    oldPenerima: tx.penerima || '',
    subItemsSummary,
    hasSubItems,
    detectedCategory,
    categoryLabel,
    needsCleanup,
    missingToko,
    proposedPenerima,
    proposedUraian,
    linkedPajakCount: linkedTaxes.length,
    hasTaxMismatch: taxAssessment.hasTaxMismatch,
    taxMismatchSummary: taxAssessment.taxMismatchReasons.join(' • '),
  };
}

export function buildBatchDinasCleanupProposals(
  transactions: Transaction[],
  pajakRows: PajakRowItem[],
  nominalMode: LegacyNominalMode = 'DPP_TAMBAH_PAJAK'
): LegacyTransactionCleanupProposal[] {
  return transactions.map((tx) =>
    buildProposalForLegacyTransaction(tx, pajakRows, undefined, nominalMode)
  );
}

/**
 * Memperbarui kalimat uraian baris Buku Pajak yang terhubung agar selaras dengan
 * nama barang & nama toko baru (tanpa mengubah angka pajak, nomor bukti, maupun status setor).
 */
export function buildUpdatedLinkedPajakUraian(
  pajakRow: PajakRowItem,
  newTxUraian: string,
  newPenerima: string
): string {
  const jp = (pajakRow.jenisPajak || '').toUpperCase();
  const uOld = (pajakRow.uraian || '').toLowerCase();
  const isSetor = pajakRow.pengeluaran > 0 && pajakRow.penerimaan === 0;

  // Ekstrak deskripsi bersih barang/jasa + toko dari uraian transaksi induk
  let cleanDesc = (newTxUraian || '')
    .replace(/\s*\((?:DPP|tidak dipungut pajak oleh sekolah)[^)]*\)\s*$/i, '')
    .replace(/^(?:pembelian|pembayaran|belanja)\s+/i, '')
    .trim();

  if (newPenerima && !cleanDesc.toLowerCase().includes(newPenerima.toLowerCase())) {
    cleanDesc = `${cleanDesc} - ${newPenerima}`;
  }

  if (!cleanDesc) return pajakRow.uraian;

  if (jp.includes('DAERAH') || jp.includes('PBJT') || uOld.includes('pbjt') || uOld.includes('pajak daerah')) {
    const cleanKonsumsi = /^konsumsi\s+/i.test(cleanDesc) ? cleanDesc : `konsumsi ${cleanDesc}`;
    return isSetor
      ? `Setor pajak daerah (PBJT) atas ${cleanKonsumsi}`
      : `Pungutan pajak daerah (PBJT makanan dan minuman 10%) atas ${cleanKonsumsi}`;
  }

  if (jp === 'PPN' || uOld.includes('ppn')) {
    return isSetor
      ? `Setor PPN atas pembelian ${cleanDesc}`
      : `Pungutan PPN 11% atas pembelian ${cleanDesc}`;
  }

  if (jp.includes('22') || uOld.includes('pph 22') || uOld.includes('pph22')) {
    return isSetor
      ? `Setor PPh 22 atas pembelian ${cleanDesc}`
      : `Pungutan PPh 22 (1,5%) atas pembelian ${cleanDesc}`;
  }

  if (jp.includes('4') || uOld.includes('pph 4') || uOld.includes('pasal 4')) {
    return isSetor
      ? `Setor PPh 4 ayat (2) ${cleanDesc}`
      : `Potongan PPh 4 ayat (2) ${cleanDesc}`;
  }

  if (jp.includes('23') || uOld.includes('pph 23') || uOld.includes('pasal 23')) {
    return isSetor
      ? `Setor PPh 23 atas ${cleanDesc}`
      : `Potongan PPh 23 (2%) atas ${cleanDesc}`;
  }

  if (jp.includes('21') || uOld.includes('pph 21') || uOld.includes('pasal 21')) {
    const isUpahStyle = /^potongan\s+pph\s*21\s+upah/i.test(uOld) || /^diterima\s+pph\s*21/i.test(uOld);
    if (isUpahStyle && !isTaxUraianMismatchedWithBelanja(pajakRow.uraian, newTxUraian, newPenerima)) {
      if (newPenerima && !uOld.includes(newPenerima.toLowerCase())) {
        return `${pajakRow.uraian} - ${newPenerima}`;
      }
      return pajakRow.uraian;
    }
    return isSetor
      ? `Setor PPh 21 atas ${cleanDesc}`
      : `Potongan PPh 21 atas ${cleanDesc}`;
  }

  // Fallback jenis pajak lainnya: cukup pastikan nama toko/penerima ikut masuk jika belum ada
  if (newPenerima && !uOld.includes(newPenerima.toLowerCase())) {
    return `${pajakRow.uraian} - ${newPenerima}`;
  }
  return pajakRow.uraian;
}

const TAX_URAIAN_STOPWORDS = new Set([
  'pembayaran',
  'pembelian',
  'belanja',
  'bayar',
  'pekerjaan',
  'jasa',
  'biaya',
  'honor',
  'upah',
  'potongan',
  'pungutan',
  'setor',
  'disetor',
  'pajak',
  'pasal',
  'ayat',
  'tarif',
  'diterima',
  'atas',
  'dana',
  'untuk',
  'yang',
  'dari',
  'dengan',
  'atau',
  'pada',
  'bulan',
  'tahap',
  'tahun',
  'nota',
  'kwitansi',
  'kuitansi',
  'faktur',
  'rehab',
  'ruang',
  'kelas',
  'sekolah',
  'kegiatan',
  'keperluan',
  'non-ska',
  'pbjt',
  'pph',
  'ppn',
]);

function extractItemKeywordsFromTxUraian(txUraian: string, txPenerima?: string): string[] {
  let clean = (txUraian || '')
    .replace(/\s*\((?:DPP|Non-SKA|tidak dipungut pajak oleh sekolah)[^)]*\)\s*$/i, '')
    .trim();
  if (txPenerima?.trim()) {
    const escapedToko = txPenerima.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(`\\s*-\\s*${escapedToko}\\s*$`, 'i'), '').trim();
  }
  const tokens = clean
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !TAX_URAIAN_STOPWORDS.has(w) && !/^\d+$/.test(w));
  return Array.from(new Set(tokens));
}

export function isTaxUraianMismatchedWithBelanja(
  pajakUraian: string,
  txUraian: string,
  txPenerima?: string
): boolean {
  const pu = (pajakUraian || '').trim();
  const puLower = pu.toLowerCase();
  if (!pu || !txUraian) return false;

  // Baris setor generik "Disetor ... ke Kas Negara/Daerah via NTPN/NTPD" tidak mencantumkan rincian barang
  if (/^(?:disetor|dibayarkan)\s+.+ke\s+kas\s+(?:negara|daerah)/i.test(pu)) {
    return false;
  }

  const penerimaTrimmed = (txPenerima || '').trim();
  if (
    penerimaTrimmed &&
    !puLower.includes(penerimaTrimmed.toLowerCase()) &&
    !/^diterima\s+/i.test(puLower)
  ) {
    return true;
  }

  const keywords = extractItemKeywordsFromTxUraian(txUraian, txPenerima);
  if (keywords.length > 0) {
    const anyKeywordFound = keywords.some((kw) => puLower.includes(kw));
    if (!anyKeywordFound) {
      return true;
    }
  }

  return false;
}

export function assessLinkedTaxConsistencyForTx(
  tx: Transaction,
  pajakRows: PajakRowItem[]
): { hasTaxMismatch: boolean; taxMismatchReasons: string[] } {
  const linkedTaxRows = pajakRows.filter(
    (p) =>
      p.isTaxRow &&
      !p.isNihilTax &&
      (p.linkedTxId
        ? p.linkedTxId === tx.id
        : Boolean(tx.nomorBukti) &&
          Boolean(p.nomorBukti) &&
          p.nomorBukti?.trim() === tx.nomorBukti?.trim())
  );
  if (linkedTaxRows.length === 0) {
    return { hasTaxMismatch: false, taxMismatchReasons: [] };
  }

  const reasons: string[] = [];
  const detectedTaxes =
    tx.jenis === 'PENGELUARAN' && !isTarikTunaiOrSp2d(tx)
      ? detectTaxForTransaction(tx)
      : [];

  linkedTaxRows.forEach((p) => {
    if (isTaxUraianMismatchedWithBelanja(p.uraian, tx.uraian, tx.penerima)) {
      reasons.push('Uraian pajak tidak sesuai belanja');
    }

    const isPungutan = p.penerimaan > 0 && (p.pengeluaran || 0) === 0;
    if (isPungutan && tx.jenis === 'PENGELUARAN' && !isTarikTunaiOrSp2d(tx)) {
      const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
      const hasPartnerSetor =
        p.statusSetor === 'SUDAH' &&
        pajakRows.some(
          (s) =>
            s.id !== p.id &&
            s.isTaxRow !== false &&
            s.pengeluaran === p.penerimaan &&
            (s.penerimaan || 0) === 0 &&
            (!p.linkedTxId || !s.linkedTxId || p.linkedTxId === s.linkedTxId) &&
            canonicalJenisPajak(s.jenisPajak, s.uraian) === pJp
        );

      if (!hasPartnerSetor) {
        const matched = detectedTaxes.find(
          (d) => canonicalJenisPajak(d.jenisPajak, d.label) === pJp
        );
        if (matched) {
          if (Math.abs(p.penerimaan - matched.nominal) > 2) {
            reasons.push(
              `Nominal ${p.jenisPajak || 'pajak'}: Rp ${p.penerimaan.toLocaleString('id-ID')} → Rp ${matched.nominal.toLocaleString('id-ID')}`
            );
          }
        } else if (detectedTaxes.length === 0) {
          reasons.push('Belanja bebas pajak namun masih ada baris belum setor');
        } else {
          reasons.push(`Jenis pajak (${p.jenisPajak || 'lama'}) berbeda dengan kategori belanja`);
        }
      }
    }
  });

  const uniqueReasons = Array.from(new Set(reasons));
  return {
    hasTaxMismatch: uniqueReasons.length > 0,
    taxMismatchReasons: uniqueReasons,
  };
}

export type SubItemTaxAddonMode =
  | 'NONE'
  | 'PPN_11_ALL'
  | 'PPN_11_TAXABLE'
  | 'PBJT_10'
  | 'FIXED_ADDON';

export function detectSubItemTaxAddon(
  tx: Pick<Transaction, 'uraian' | 'jenis' | 'penerimaan' | 'pengeluaran' | 'subItems'>
): { mode: SubItemTaxAddonMode; fixedDiff: number } {
  if (!tx.subItems || tx.subItems.length === 0 || tx.jenis !== 'PENGELUARAN') {
    return { mode: 'NONE', fixedDiff: 0 };
  }

  const subSum = tx.subItems.reduce((acc, it) => acc + (it.subtotal || 0), 0);
  const nominal = tx.pengeluaran || 0;
  const diff = nominal - subSum;
  if (subSum <= 0 || diff <= 5) {
    return { mode: 'NONE', fixedDiff: 0 };
  }

  const uLower = (tx.uraian || '').toLowerCase();
  let taxableSubSum = 0;
  tx.subItems.forEach((sub) => {
    const isExempt = isPasirOrBatuItem(sub.nama || '') || /upah|tukang|ongkos/i.test(sub.nama || '');
    if (!isExempt) {
      taxableSubSum += sub.subtotal || 0;
    }
  });

  if (uLower.includes('pbjt') && Math.abs(Math.round(subSum * 0.1) - diff) <= 15) {
    return { mode: 'PBJT_10', fixedDiff: diff };
  }
  if (uLower.includes('ppn') && Math.abs(Math.round(subSum * 0.11) - diff) <= 15) {
    return { mode: 'PPN_11_ALL', fixedDiff: diff };
  }
  if (
    uLower.includes('ppn') &&
    taxableSubSum > 0 &&
    Math.abs(Math.round(taxableSubSum * 0.11) - diff) <= 15
  ) {
    return { mode: 'PPN_11_TAXABLE', fixedDiff: diff };
  }
  if (Math.abs(Math.round(subSum * 0.1) - diff) <= 15) {
    return { mode: 'PBJT_10', fixedDiff: diff };
  }
  if (Math.abs(Math.round(subSum * 0.11) - diff) <= 15) {
    return { mode: 'PPN_11_ALL', fixedDiff: diff };
  }

  return { mode: 'FIXED_ADDON', fixedDiff: diff };
}

export function computeSubItemTaxAddonAmount(
  subItems: SubItem[],
  mode: SubItemTaxAddonMode,
  fixedDiff = 0
): {
  subItemsTotal: number;
  taxableDppTotal: number;
  addonAmount: number;
  totalNominal: number;
} {
  const subItemsTotal = subItems.reduce((acc, it) => acc + (it.subtotal || 0), 0);
  let taxableDppTotal = 0;
  subItems.forEach((sub) => {
    const isExempt = isPasirOrBatuItem(sub.nama || '') || /upah|tukang|ongkos/i.test(sub.nama || '');
    if (!isExempt) {
      taxableDppTotal += sub.subtotal || 0;
    }
  });

  let addonAmount = 0;
  if (subItemsTotal > 0) {
    if (mode === 'PBJT_10') {
      addonAmount = Math.round(subItemsTotal * 0.1);
    } else if (mode === 'PPN_11_ALL') {
      addonAmount = Math.round(subItemsTotal * 0.11);
    } else if (mode === 'PPN_11_TAXABLE') {
      addonAmount = Math.round(taxableDppTotal * 0.11);
    } else if (mode === 'FIXED_ADDON') {
      addonAmount = Math.max(0, Math.round(fixedDiff));
    }
  }

  return {
    subItemsTotal,
    taxableDppTotal,
    addonAmount,
    totalNominal: subItemsTotal + addonAmount,
  };
}

export function resolveRecommendedSubItemTaxAddonMode(params: {
  uraian: string;
  subItems: SubItem[];
  linkedPajakRows?: PajakRowItem[];
}): {
  mode: SubItemTaxAddonMode;
  reason: string;
  pajakLabel: string;
} {
  const { uraian, subItems, linkedPajakRows = [] } = params;
  const uLower = (uraian || '').toLowerCase();

  if (
    uLower.includes('siplah') ||
    uLower.includes('tidak dipungut pajak oleh sekolah')
  ) {
    return {
      mode: 'NONE',
      reason: 'Belanja SIPLah bebas pungut pajak',
      pajakLabel: 'Bebas Pajak (0%)',
    };
  }

  const hasLinkedPbjt = linkedPajakRows.some((r) => {
    const jp = canonicalJenisPajak(r.jenisPajak, r.uraian);
    return jp === 'DAERAH' || /pbjt|pajak\s+daerah/i.test(r.uraian || '');
  });

  if (
    hasLinkedPbjt ||
    /\b(?:konsumsi|pbjt|makan\s+dan\s+minum|snack|katering|catering)\b/i.test(uLower)
  ) {
    return {
      mode: 'PBJT_10',
      reason: 'Konsumsi / Rapat — PBJT 10% dihitung ulang dari total rincian saat ini',
      pajakLabel: 'PBJT 10%',
    };
  }

  const honorProfile = detectHonorP2spTaxProfile(uraian || '');
  if (
    honorProfile.matched ||
    /\b(?:perencana|pengawas|konsultan|upah|tukang|pekerja|mandor|sewa|borongan|fasilitator|narasumber)\b/i.test(
      uLower
    )
  ) {
    return {
      mode: 'NONE',
      reason: 'Jasa / Upah / Sewa tidak menambah PPN di atas total rincian nota',
      pajakLabel: 'Total Nota Saja',
    };
  }

  const subItemsTotal = subItems.reduce((acc, it) => acc + (it.subtotal || 0), 0);
  let taxableDppTotal = 0;
  subItems.forEach((sub) => {
    const isExempt =
      isPasirOrBatuItem(sub.nama || '') || /upah|tukang|ongkos/i.test(sub.nama || '');
    if (!isExempt) {
      taxableDppTotal += sub.subtotal || 0;
    }
  });

  if (subItemsTotal <= 0 || taxableDppTotal <= 0) {
    return {
      mode: 'NONE',
      reason: 'Seluruh item adalah pasir / batu / upah yang bebas PPN & PPh 22',
      pajakLabel: 'Bebas Pajak (0%)',
    };
  }

  if (taxableDppTotal <= 2_000_000) {
    return {
      mode: 'NONE',
      reason: 'DPP item kena pajak ≤ Rp2.000.000 — otomatis bebas PPN & PPh 22',
      pajakLabel: 'Bebas Pajak (≤ Rp2 Jt)',
    };
  }

  const mode: SubItemTaxAddonMode =
    taxableDppTotal === subItemsTotal ? 'PPN_11_ALL' : 'PPN_11_TAXABLE';

  return {
    mode,
    reason:
      mode === 'PPN_11_ALL'
        ? 'PPN 11% dihitung ulang dari seluruh rincian nota terbaru'
        : 'PPN 11% dihitung ulang hanya dari item material kena pajak (pasir/batu/upah dikecualikan)',
    pajakLabel: 'PPN 11%',
  };
}

export function syncDppAmountInUraian(uraian: string, newDpp: number): string {
  if (!uraian || newDpp <= 0) return uraian;
  if (!/\(DPP\s+Rp[\d.]+/i.test(uraian)) return uraian;
  return uraian.replace(/(\(DPP\s+)Rp\s*[\d.]+/i, `$1${formatRpDot(newDpp)}`);
}

export type SmartManualCategoryKind =
  | 'MATERIAL_PPN'
  | 'KONSUMSI_PBJT'
  | 'JASA_PPH4'
  | 'BORONGAN_PPH4'
  | 'SEWA_PPH23'
  | 'HONOR_PPH21'
  | 'HONOR_BEBAS'
  | 'UPAH'
  | 'SIPLAH'
  | 'PASIR_BATU_BEBAS'
  | 'NOTA_KECIL'
  | 'NON_PENGELUARAN';

export function inferSmartManualMeta(params: {
  uraian: string;
  penerima?: string;
  nominal: number;
  metode: TransactionMetode;
  jenis: TransactionJenis;
  subItems?: SubItem[];
  honorChoice?: HonorP2spChoice;
}): {
  suggestedJenisBiaya: 'Bahan' | 'Upah' | 'Alat' | 'Operasional';
  categoryKind: SmartManualCategoryKind;
  reasonLabel: string;
  taxableNominal: number;
  suggestedPrefix: 'KW' | 'SPL' | 'TF' | 'SP2D' | 'BKT';
} {
  const { uraian, penerima, nominal, metode, jenis, subItems, honorChoice } = params;
  const uLower = (uraian || '').toLowerCase();
  const honorProfile = detectHonorP2spTaxProfile(uraian, penerima);

  // 1. Jenis Biaya otomatis dari kata kunci uraian / item nota
  const combinedText = `${uLower} ${(subItems || []).map((s) => s.nama || '').join(' ').toLowerCase()}`;
  let suggestedJenisBiaya: 'Bahan' | 'Upah' | 'Alat' | 'Operasional' = 'Bahan';
  if (honorProfile.matched) {
    suggestedJenisBiaya = 'Operasional';
  } else if (/\b(?:upah|tukang|pekerja|mandor|ongkos\s+kerja|panjar\s+upah)\b/i.test(combinedText)) {
    suggestedJenisBiaya = 'Upah';
  } else if (
    /\b(?:peralatan|alat\s+kerja|cangkul|sekop|ember|gerobak|palu|gergaji|tangga|bor|mesin\s+potong|meteran|waterpass|cetok)\b/i.test(
      combinedText
    )
  ) {
    suggestedJenisBiaya = 'Alat';
  } else if (
    /\b(?:konsumsi|rapat|snack|makan|minum|katering|atk|kertas|fotokopi|jilid|penjilidan|cetak|spanduk|perencana|pengawas|konsultan|fasilitator|honor(?:arium)?|p2sp|narasumber|transport|listrik|internet|operasional)\b/i.test(
      combinedText
    )
  ) {
    suggestedJenisBiaya = 'Operasional';
  }

  // 2. Prefix nomor bukti otomatis (semua belanja kecil maupun besar memakai KW kecuali SIPLah/Tarik Tunai/Penerimaan)
  let suggestedPrefix: 'KW' | 'SPL' | 'TF' | 'SP2D' | 'BKT' = 'KW';
  if (metode === 'TARIK_TUNAI') {
    suggestedPrefix = 'SP2D';
  } else if (metode === 'BANK' && jenis === 'PENERIMAAN') {
    suggestedPrefix = 'TF';
  } else if (metode === 'TUNAI' && jenis === 'PENERIMAAN') {
    suggestedPrefix = 'BKT';
  } else if (uLower.includes('siplah')) {
    suggestedPrefix = 'SPL';
  }

  if (jenis !== 'PENGELUARAN' || metode === 'TARIK_TUNAI') {
    return {
      suggestedJenisBiaya,
      categoryKind: 'NON_PENGELUARAN',
      reasonLabel: '',
      taxableNominal: 0,
      suggestedPrefix,
    };
  }

  // 3. Deteksi kategori pajak otomatis
  if (uLower.includes('siplah')) {
    return {
      suggestedJenisBiaya,
      categoryKind: 'SIPLAH',
      reasonLabel: 'Belanja via SIPLah — bebas pungut pajak oleh sekolah',
      taxableNominal: 0,
      suggestedPrefix,
    };
  }

  if (/\b(?:konsumsi|snack|makan|minum|katering|nasi\s+kotak)\b/i.test(uLower)) {
    return {
      suggestedJenisBiaya: 'Operasional',
      categoryKind: 'KONSUMSI_PBJT',
      reasonLabel: 'Konsumsi / Rapat — otomatis dikenakan PBJT 10%',
      taxableNominal: nominal,
      suggestedPrefix: 'KW',
    };
  }

  if (
    !honorProfile.matched &&
    /\b(?:perencana|pengawas|konsultan|gambar\s+kerja|rencana\s+anggaran)\b/i.test(uLower)
  ) {
    return {
      suggestedJenisBiaya: 'Operasional',
      categoryKind: 'JASA_PPH4',
      reasonLabel: 'Jasa Konstruksi — otomatis dikenakan PPh 4 ayat (2) 3,5%',
      taxableNominal: nominal,
      suggestedPrefix,
    };
  }

  if (
    /\b(?:sewa\s+molen|sewa\s+alat|sewa\s+mesin|sewa\s+pick\s*up|sewa\s+truk|sewa\s+kendaraan)\b/i.test(
      uLower
    )
  ) {
    return {
      suggestedJenisBiaya: 'Alat',
      categoryKind: 'SEWA_PPH23',
      reasonLabel: 'Sewa Alat / Molen / Kendaraan — otomatis dikenakan PPh 23 (2%)',
      taxableNominal: nominal,
      suggestedPrefix: 'KW',
    };
  }

  if (/\b(?:borongan|subkon|kontraktor|pihak\s+ketiga)\b/i.test(uLower)) {
    return {
      suggestedJenisBiaya: 'Operasional',
      categoryKind: 'BORONGAN_PPH4',
      reasonLabel: 'Borongan Fisik / Kontraktor — otomatis dikenakan PPh 4 ayat (2) 4%',
      taxableNominal: nominal,
      suggestedPrefix: 'KW',
    };
  }

  if (honorProfile.matched) {
    const effectiveHonorProfile = honorChoice
      ? resolveHonorP2spChoiceProfile(honorChoice)
      : honorProfile.kind === 'NEEDS_GOLONGAN'
      ? resolveHonorP2spChoiceProfile('NON_PNS')
      : honorProfile;

    if (effectiveHonorProfile.persen > 0) {
      return {
        suggestedJenisBiaya: 'Operasional',
        categoryKind: 'HONOR_PPH21',
        reasonLabel: effectiveHonorProfile.label,
        taxableNominal: nominal,
        suggestedPrefix,
      };
    }
    return {
      suggestedJenisBiaya: 'Operasional',
      categoryKind: 'HONOR_BEBAS',
      reasonLabel: effectiveHonorProfile.label,
      taxableNominal: 0,
      suggestedPrefix,
    };
  }

  if (/\b(?:fasilitator|tenaga\s+ahli|tim\s+teknis|narasumber)\b/i.test(uLower)) {
    return {
      suggestedJenisBiaya: 'Operasional',
      categoryKind: 'HONOR_PPH21',
      reasonLabel: 'Fasilitator / Tenaga Ahli Non-PNS — otomatis dikenakan PPh 21 (2,5%)',
      taxableNominal: nominal,
      suggestedPrefix: 'KW',
    };
  }

  if (suggestedJenisBiaya === 'Upah') {
    return {
      suggestedJenisBiaya: 'Upah',
      categoryKind: 'UPAH',
      reasonLabel: 'Upah tukang/pekerja — tidak otomatis kena PPN/PPh 22',
      taxableNominal: 0,
      suggestedPrefix,
    };
  }

  // Cek pengecualian pasir & batu lokal
  let taxableNominal = nominal;
  if (subItems && subItems.length > 0) {
    let taxableSum = 0;
    let hasTaxableItem = false;
    subItems.forEach((sub) => {
      const isExempt = isPasirOrBatuItem(sub.nama || '') || /upah|tukang|ongkos/i.test(sub.nama || '');
      if (!isExempt) {
        hasTaxableItem = true;
        taxableSum += sub.subtotal || 0;
      }
    });
    if (!hasTaxableItem) {
      return {
        suggestedJenisBiaya,
        categoryKind: 'PASIR_BATU_BEBAS',
        reasonLabel: 'Pasir / batu lokal murni — bebas PPN & PPh 22',
        taxableNominal: 0,
        suggestedPrefix,
      };
    }
    taxableNominal = taxableSum;
  } else {
    const hasTaxableKeyword =
      /\b(?:kayu|toko|material\s+toko|semen|besi|cat|seng|keramik|pipa|triplek|spanduk|atk|papan|baut|paku|kabel|lampu|kaca|pintu)\b/i.test(
        uLower
      );
    if (isPasirOrBatuItem(uraian) && !hasTaxableKeyword) {
      return {
        suggestedJenisBiaya,
        categoryKind: 'PASIR_BATU_BEBAS',
        reasonLabel: 'Pasir / batu lokal — bebas PPN & PPh 22',
        taxableNominal: 0,
        suggestedPrefix,
      };
    }
  }

  if (nominal > 0 && taxableNominal <= 2_000_000) {
    return {
      suggestedJenisBiaya,
      categoryKind: 'NOTA_KECIL',
      reasonLabel: 'Belanja s.d. Rp2.000.000 — otomatis bebas PPN & PPh 22',
      taxableNominal: 0,
      suggestedPrefix,
    };
  }

  if (taxableNominal > 2_000_000) {
    return {
      suggestedJenisBiaya,
      categoryKind: 'MATERIAL_PPN',
      reasonLabel: 'Belanja > Rp2.000.000 — otomatis terdeteksi PPN 11% & PPh 22 (1,5%)',
      taxableNominal,
      suggestedPrefix,
    };
  }

  return {
    suggestedJenisBiaya,
    categoryKind: 'NOTA_KECIL',
    reasonLabel: '',
    taxableNominal: 0,
    suggestedPrefix,
  };
}

export interface AutoManualTaxResult {
  eligible: boolean;
  categoryKind: SmartManualCategoryKind;
  reasonLabel: string;
  supportsBrutoVsDpp: boolean;
  finalPengeluaran: number;
  dpp: number;
  ppnOrPbjtAdded: number;
  finalUraian: string;
  taxRows: Omit<PajakRowItem, 'id'>[];
}

export function buildAutoTaxProposalForManualTx(
  params: {
    tanggal: string;
    uraian: string;
    penerima: string;
    nomorBukti: string;
    metode: TransactionMetode;
    jenis: TransactionJenis;
    nominalInput: number;
    taxNominalMode: 'BRUTO' | 'DPP';
    statusSetor?: 'BELUM' | 'SUDAH';
    pph4Persen?: 3.5 | 4;
    honorChoice?: HonorP2spChoice;
    subItems?: SubItem[];
  },
  transactions: Transaction[],
  pajakRows: PajakRowItem[]
): AutoManualTaxResult {
  const {
    tanggal,
    uraian,
    penerima,
    nomorBukti,
    metode,
    jenis,
    nominalInput,
    taxNominalMode,
    statusSetor = 'BELUM',
    pph4Persen,
    honorChoice,
    subItems,
  } = params;

  const tglFull = formatToSlashDate(tanggal || '01/08/2026');
  const meta = inferSmartManualMeta({
    uraian,
    penerima,
    nominal: nominalInput,
    metode,
    jenis,
    subItems,
    honorChoice,
  });

  if (nominalInput <= 0 || jenis !== 'PENGELUARAN' || metode === 'TARIK_TUNAI') {
    return {
      eligible: false,
      categoryKind: meta.categoryKind,
      reasonLabel: meta.reasonLabel,
      supportsBrutoVsDpp: false,
      finalPengeluaran: nominalInput,
      dpp: nominalInput,
      ppnOrPbjtAdded: 0,
      finalUraian: uraian,
      taxRows: [],
    };
  }

  const metodeSumber: 'BANK' | 'TUNAI' = metode === 'BANK' ? 'BANK' : 'TUNAI';
  const isSudahSetor = statusSetor === 'SUDAH';
  const cleanItemDesc = (uraian || 'belanja')
    .replace(/\s*\((?:DPP|tidak dipungut pajak oleh sekolah)[^)]*\)\s*$/i, '')
    .trim();
  const tokoSuffix =
    penerima.trim() && !cleanItemDesc.toLowerCase().includes(penerima.trim().toLowerCase())
      ? ` - ${penerima.trim()}`
      : '';
  const noBuktiClean = nomorBukti || 'KW-001';

  if (meta.categoryKind === 'KONSUMSI_PBJT') {
    const isDpp = taxNominalMode === 'DPP';
    const dpp = isDpp ? nominalInput : Math.round((nominalInput * 100) / 110);
    const pbjt = isDpp ? Math.round(dpp * 0.1) : Math.max(0, nominalInput - dpp);
    const finalPengeluaran = isDpp ? nominalInput + pbjt : nominalInput;
    const taxRows: Omit<PajakRowItem, 'id'>[] = [
      {
        tanggal: tglFull,
        nomorBukti: noBuktiClean,
        uraian: `Pungutan pajak daerah (PBJT makanan dan minuman 10%) atas ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: pbjt,
        pengeluaran: 0,
        isTaxRow: true,
        jenisPajak: 'Pajak Daerah',
        jenisBuktiPajak: 'Bukti Pungut',
        nomorBuktiPajak: getNextTaxDocNumber('PBJT', tglFull, pajakRows),
        statusSetor,
        keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
        metodeSumber,
      },
    ];
    if (isSudahSetor) {
      taxRows.push({
        tanggal: tglFull,
        nomorBukti: getNextDinasBuktiNumber('BPD', tglFull, transactions, pajakRows, 0),
        uraian: `Setor pajak daerah (PBJT) atas ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: 0,
        pengeluaran: pbjt,
        isTaxRow: true,
        jenisPajak: 'Pajak Daerah',
        jenisBuktiPajak: 'NTPD',
        nomorBuktiPajak: '-',
        statusSetor: 'SUDAH',
        metodeSumber,
      });
    }
    const finalUraian = /\(DPP/i.test(uraian)
      ? syncDppAmountInUraian(uraian, dpp)
      : `${cleanItemDesc}${tokoSuffix} (DPP ${formatRpDot(dpp)} + PBJT 10%)`;

    return {
      eligible: true,
      categoryKind: 'KONSUMSI_PBJT',
      reasonLabel: meta.reasonLabel,
      supportsBrutoVsDpp: true,
      finalPengeluaran,
      dpp,
      ppnOrPbjtAdded: isDpp ? pbjt : 0,
      finalUraian,
      taxRows,
    };
  }

  if (meta.categoryKind === 'JASA_PPH4') {
    const dpp = nominalInput;
    const isExplicitNonSkaText = /\b(?:non[\s\-]?ska|tanpa\s+ska|tanpa\s+sertifikat|4\s*%)\b/i.test(
      uraian
    );
    const effectivePersen: 3.5 | 4 = pph4Persen ?? (isExplicitNonSkaText ? 4 : 3.5);
    const pph4 = Math.round(dpp * (effectivePersen / 100));
    const rateNote = effectivePersen === 4 && !isExplicitNonSkaText ? 'Non-SKA, ' : '';
    const taxRows: Omit<PajakRowItem, 'id'>[] = [
      {
        tanggal: tglFull,
        nomorBukti: noBuktiClean,
        uraian: `Potongan PPh 4 ayat (2) ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: pph4,
        pengeluaran: 0,
        isTaxRow: true,
        jenisPajak: 'PPH 4',
        jenisBuktiPajak: 'Bukti Potong',
        nomorBuktiPajak: getNextTaxDocNumber('BPU', tglFull, pajakRows),
        statusSetor,
        keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
        metodeSumber,
      },
    ];
    if (isSudahSetor) {
      taxRows.push({
        tanggal: tglFull,
        nomorBukti: getNextDinasBuktiNumber('BPN', tglFull, transactions, pajakRows, 0),
        uraian: `Setor PPh 4 ayat (2) ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: 0,
        pengeluaran: pph4,
        isTaxRow: true,
        jenisPajak: 'PPH 4',
        jenisBuktiPajak: 'NTPN',
        nomorBuktiPajak: '-',
        statusSetor: 'SUDAH',
        metodeSumber,
      });
    }
    const finalUraian = /\(DPP/i.test(uraian)
      ? syncDppAmountInUraian(uraian, dpp)
      : `${cleanItemDesc}${tokoSuffix} (${rateNote}DPP ${formatRpDot(dpp)})`;

    return {
      eligible: true,
      categoryKind: 'JASA_PPH4',
      reasonLabel:
        effectivePersen === 3.5
          ? 'Jasa Konstruksi (Ber-SKA/SBU) — otomatis PPh 4 ayat (2) 3,5%'
          : 'Jasa Konstruksi (Non-SKA) — PPh 4 ayat (2) 4%',
      supportsBrutoVsDpp: false,
      finalPengeluaran: nominalInput,
      dpp,
      ppnOrPbjtAdded: 0,
      finalUraian,
      taxRows,
    };
  }

  if (meta.categoryKind === 'SEWA_PPH23') {
    const dpp = nominalInput;
    const pph23 = Math.round(dpp * 0.02);
    const taxRows: Omit<PajakRowItem, 'id'>[] = [
      {
        tanggal: tglFull,
        nomorBukti: noBuktiClean,
        uraian: `Potongan PPh 23 (2%) atas ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: pph23,
        pengeluaran: 0,
        isTaxRow: true,
        jenisPajak: 'PPH 23',
        jenisBuktiPajak: 'Bukti Potong',
        nomorBuktiPajak: getNextTaxDocNumber('BPU', tglFull, pajakRows),
        statusSetor,
        keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
        metodeSumber,
      },
    ];
    if (isSudahSetor) {
      taxRows.push({
        tanggal: tglFull,
        nomorBukti: getNextDinasBuktiNumber('BPN', tglFull, transactions, pajakRows, 0),
        uraian: `Setor PPh 23 atas ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: 0,
        pengeluaran: pph23,
        isTaxRow: true,
        jenisPajak: 'PPH 23',
        jenisBuktiPajak: 'NTPN',
        nomorBuktiPajak: '-',
        statusSetor: 'SUDAH',
        metodeSumber,
      });
    }
    const finalUraian = /\(DPP/i.test(uraian)
      ? syncDppAmountInUraian(uraian, dpp)
      : `${cleanItemDesc}${tokoSuffix} (DPP ${formatRpDot(dpp)})`;

    return {
      eligible: true,
      categoryKind: 'SEWA_PPH23',
      reasonLabel: meta.reasonLabel,
      supportsBrutoVsDpp: false,
      finalPengeluaran: nominalInput,
      dpp,
      ppnOrPbjtAdded: 0,
      finalUraian,
      taxRows,
    };
  }

  if (meta.categoryKind === 'BORONGAN_PPH4') {
    const dpp = nominalInput;
    const pph4 = Math.round(dpp * 0.04);
    const taxRows: Omit<PajakRowItem, 'id'>[] = [
      {
        tanggal: tglFull,
        nomorBukti: noBuktiClean,
        uraian: `Potongan PPh 4 ayat (2) ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: pph4,
        pengeluaran: 0,
        isTaxRow: true,
        jenisPajak: 'PPH 4',
        jenisBuktiPajak: 'Bukti Potong',
        nomorBuktiPajak: getNextTaxDocNumber('BPU', tglFull, pajakRows),
        statusSetor,
        keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
        metodeSumber,
      },
    ];
    if (isSudahSetor) {
      taxRows.push({
        tanggal: tglFull,
        nomorBukti: getNextDinasBuktiNumber('BPN', tglFull, transactions, pajakRows, 0),
        uraian: `Setor PPh 4 ayat (2) ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: 0,
        pengeluaran: pph4,
        isTaxRow: true,
        jenisPajak: 'PPH 4',
        jenisBuktiPajak: 'NTPN',
        nomorBuktiPajak: '-',
        statusSetor: 'SUDAH',
        metodeSumber,
      });
    }
    const finalUraian = /\(DPP/i.test(uraian)
      ? syncDppAmountInUraian(uraian, dpp)
      : `${cleanItemDesc}${tokoSuffix} (DPP ${formatRpDot(dpp)})`;

    return {
      eligible: true,
      categoryKind: 'BORONGAN_PPH4',
      reasonLabel: meta.reasonLabel,
      supportsBrutoVsDpp: false,
      finalPengeluaran: nominalInput,
      dpp,
      ppnOrPbjtAdded: 0,
      finalUraian,
      taxRows,
    };
  }

  if (meta.categoryKind === 'HONOR_PPH21') {
    const detectedHonor = detectHonorP2spTaxProfile(uraian, penerima);
    const effectiveHonor = honorChoice
      ? resolveHonorP2spChoiceProfile(honorChoice)
      : detectedHonor.kind === 'NEEDS_GOLONGAN'
      ? resolveHonorP2spChoiceProfile('NON_PNS')
      : detectedHonor.matched
      ? detectedHonor
      : resolveHonorP2spChoiceProfile('NON_PNS');
    const persen = effectiveHonor.persen > 0 ? effectiveHonor.persen : 2.5;
    const persenLabel = String(persen).replace('.', ',');
    const golInfo = effectiveHonor.shortGol ? ` (${effectiveHonor.shortGol})` : ' (Non-PNS)';
    const dpp = nominalInput;
    const pph21 = Math.round(dpp * (persen / 100));
    const hasExplicitGolTagInUraian =
      detectedHonor.matched && detectedHonor.kind !== 'NEEDS_GOLONGAN';
    const uraianGolSuffix = hasExplicitGolTagInUraian ? '' : golInfo;

    const taxRows: Omit<PajakRowItem, 'id'>[] = [
      {
        tanggal: tglFull,
        nomorBukti: noBuktiClean,
        uraian: `Potongan PPh 21 ${persenLabel}%${golInfo} atas ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: pph21,
        pengeluaran: 0,
        isTaxRow: true,
        jenisPajak: 'PPH 21',
        jenisBuktiPajak: 'Bukti Potong',
        nomorBuktiPajak: getNextTaxDocNumber('BP21', tglFull, pajakRows),
        statusSetor,
        keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
        metodeSumber,
      },
    ];
    if (isSudahSetor) {
      taxRows.push({
        tanggal: tglFull,
        nomorBukti: getNextDinasBuktiNumber('BPN', tglFull, transactions, pajakRows, 0),
        uraian: `Setor PPh 21 ${persenLabel}%${golInfo} atas ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: 0,
        pengeluaran: pph21,
        isTaxRow: true,
        jenisPajak: 'PPH 21',
        jenisBuktiPajak: 'NTPN',
        nomorBuktiPajak: '-',
        statusSetor: 'SUDAH',
        metodeSumber,
      });
    }
    const finalUraian = `${cleanItemDesc}${tokoSuffix}${uraianGolSuffix}`;

    return {
      eligible: true,
      categoryKind: 'HONOR_PPH21',
      reasonLabel: meta.reasonLabel,
      supportsBrutoVsDpp: false,
      finalPengeluaran: nominalInput,
      dpp,
      ppnOrPbjtAdded: 0,
      finalUraian,
      taxRows,
    };
  }

  if (meta.categoryKind === 'MATERIAL_PPN' && meta.taxableNominal > 2_000_000) {
    const isDpp = taxNominalMode === 'DPP';
    const baseTaxable = meta.taxableNominal;
    const dpp = isDpp ? baseTaxable : Math.round((baseTaxable * 100) / 111);
    const kenaPajak = dpp > 2_000_000;

    if (!kenaPajak) {
      return {
        eligible: false,
        categoryKind: 'NOTA_KECIL',
        reasonLabel: `DPP ${formatRpDot(dpp)} ≤ Rp2.000.000 — otomatis bebas PPN & PPh 22`,
        supportsBrutoVsDpp: true,
        finalPengeluaran: nominalInput,
        dpp,
        ppnOrPbjtAdded: 0,
        finalUraian: uraian,
        taxRows: [],
      };
    }

    const ppn = isDpp ? Math.round(dpp * 0.11) : Math.max(0, baseTaxable - dpp);
    const pph22 = Math.round(dpp * 0.015);
    const finalPengeluaran = isDpp ? nominalInput + ppn : nominalInput;
    const fakturNo = getNextTaxDocNumber('FAKTUR', tglFull, pajakRows);
    const bpuNo = getNextTaxDocNumber('BPU', tglFull, pajakRows);

    const taxRows: Omit<PajakRowItem, 'id'>[] = [
      {
        tanggal: tglFull,
        nomorBukti: noBuktiClean,
        uraian: `Pungutan PPN 11% atas ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: ppn,
        pengeluaran: 0,
        isTaxRow: true,
        jenisPajak: 'PPN',
        jenisBuktiPajak: 'Faktur Pajak',
        nomorBuktiPajak: fakturNo,
        statusSetor,
        keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
        metodeSumber,
      },
      {
        tanggal: tglFull,
        nomorBukti: noBuktiClean,
        uraian: `Pungutan PPh 22 (1,5%) atas ${cleanItemDesc}${tokoSuffix}`,
        penerimaan: pph22,
        pengeluaran: 0,
        isTaxRow: true,
        jenisPajak: 'PPH 22',
        jenisBuktiPajak: 'Bukti Pungut',
        nomorBuktiPajak: bpuNo,
        statusSetor,
        keteranganSetor: isSudahSetor ? undefined : 'Belum setor',
        metodeSumber,
      },
    ];

    if (isSudahSetor) {
      taxRows.push(
        {
          tanggal: tglFull,
          nomorBukti: getNextDinasBuktiNumber('BPN', tglFull, transactions, pajakRows, 0),
          uraian: `Setor PPN atas ${cleanItemDesc}${tokoSuffix}`,
          penerimaan: 0,
          pengeluaran: ppn,
          isTaxRow: true,
          jenisPajak: 'PPN',
          jenisBuktiPajak: 'NTPN',
          nomorBuktiPajak: '-',
          statusSetor: 'SUDAH',
          metodeSumber,
        },
        {
          tanggal: tglFull,
          nomorBukti: getNextDinasBuktiNumber('BPN', tglFull, transactions, pajakRows, 1),
          uraian: `Setor PPh 22 atas ${cleanItemDesc}${tokoSuffix}`,
          penerimaan: 0,
          pengeluaran: pph22,
          isTaxRow: true,
          jenisPajak: 'PPH 22',
          jenisBuktiPajak: 'NTPN',
          nomorBuktiPajak: '-',
          statusSetor: 'SUDAH',
          metodeSumber,
        }
      );
    }

    const finalUraian = /\(DPP/i.test(uraian)
      ? syncDppAmountInUraian(uraian, dpp)
      : `${cleanItemDesc}${tokoSuffix} (DPP ${formatRpDot(dpp)} + PPN 11%)`;

    return {
      eligible: true,
      categoryKind: 'MATERIAL_PPN',
      reasonLabel: meta.reasonLabel,
      supportsBrutoVsDpp: true,
      finalPengeluaran,
      dpp,
      ppnOrPbjtAdded: isDpp ? ppn : 0,
      finalUraian,
      taxRows,
    };
  }

  return {
    eligible: false,
    categoryKind: meta.categoryKind,
    reasonLabel: meta.reasonLabel,
    supportsBrutoVsDpp: false,
    finalPengeluaran: nominalInput,
    dpp: nominalInput,
    ppnOrPbjtAdded: 0,
    finalUraian: uraian,
    taxRows: [],
  };
}

export interface UraianPresetOption {
  label: string;
  kategori: string;
  source: 'template' | 'riwayat';
}

export const STANDARD_URAIAN_PRESETS: UraianPresetOption[] = [
  // Pilihan Utama (Paling Sering Dipakai)
  { label: 'Pembelian Bahan Bangunan', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Kayu', kategori: 'Material Kayu', source: 'template' },
  { label: 'Pembelian Batu', kategori: 'Batu & Pondasi', source: 'template' },
  { label: 'Pembelian Pasir', kategori: 'Pasir & Timbunan', source: 'template' },
  { label: 'Upah Tukang', kategori: 'Upah Pekerja', source: 'template' },

  // Material Bangunan & Konstruksi
  { label: 'Pembelian Semen', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Besi & Kawat', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Baja Ringan / Rangka Atap', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Batu Pondasi', kategori: 'Batu & Pondasi', source: 'template' },
  { label: 'Pembelian Batu Bata Merah', kategori: 'Batu & Pondasi', source: 'template' },
  { label: 'Pembelian Batako', kategori: 'Batu & Pondasi', source: 'template' },
  { label: 'Pembelian Paving Block', kategori: 'Batu & Pondasi', source: 'template' },
  { label: 'Pembelian Pasir Cor', kategori: 'Pasir & Timbunan', source: 'template' },
  { label: 'Pembelian Pasir Halus', kategori: 'Pasir & Timbunan', source: 'template' },
  { label: 'Pembelian Tanah Timbunan / Sirtu', kategori: 'Pasir & Timbunan', source: 'template' },
  { label: 'Pembelian Seng & Atap', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Cat & Finishing', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Keramik & Tegel', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Pipa & Sanitasi', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Perlengkapan Listrik & Kunci', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Kusen, Pintu & Jendela', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Kaca & Aluminium', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Kalsibor & Plafon', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Paku, Baut & Lem', kategori: 'Material Toko', source: 'template' },
  { label: 'Pembelian Perabot / Meubelair Sekolah', kategori: 'Perabot', source: 'template' },

  // Alat Kerja & Sewa Peralatan
  { label: 'Pembelian Alat Kerja & APD', kategori: 'Alat Kerja', source: 'template' },
  { label: 'Sewa Peralatan / Molen / Scaffolding', kategori: 'Alat Kerja', source: 'template' },

  // Upah Tukang & Tenaga Kerja
  { label: 'Upah Kepala Tukang', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Upah Tukang Harian', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Pembayaran Panjar Upah Tukang', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Pelunasan Upah Tukang', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Pembayaran Upah Borongan', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Upah Tukang Cat', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Upah Tukang Listrik', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Upah Tukang Plafon & Atap', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Upah Pemasangan Keramik', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Upah Pemasangan Instalasi', kategori: 'Upah Pekerja', source: 'template' },
  { label: 'Upah Pekerja Bongkar & Pembersihan', kategori: 'Upah Pekerja', source: 'template' },

  // Honorarium & Jasa Teknis
  { label: 'Honorarium Panitia Pembangunan (P2SP)', kategori: 'Honor & Jasa', source: 'template' },
  { label: 'Pembayaran Jasa Perencana & Pengawasan', kategori: 'Honor & Jasa', source: 'template' },
  { label: 'Pembayaran Fasilitator Teknik', kategori: 'Honor & Jasa', source: 'template' },

  // Operasional, Pengiriman & Administrasi
  { label: 'Biaya Ongkos Angkut / Pengiriman Material', kategori: 'Operasional', source: 'template' },
  { label: 'Pembelian Spanduk / Papan Nama Proyek', kategori: 'Operasional', source: 'template' },
  { label: 'Pembelian Konsumsi / Nasi Dos', kategori: 'Operasional', source: 'template' },
  { label: 'Pembelian ATK & Administrasi LPJ', kategori: 'Operasional', source: 'template' },
  { label: 'Biaya Cetak, Dokumentasi & Penjilidan LPJ', kategori: 'Operasional', source: 'template' },
  { label: 'Biaya Transportasi / Operasional', kategori: 'Operasional', source: 'template' },
  { label: 'Iuran BPJS Ketenagakerjaan', kategori: 'Operasional', source: 'template' },

  // Mutasi Bank & Penerimaan
  { label: 'Penarikan Dana dari Bank ke Kas Tunai', kategori: 'Mutasi Bank', source: 'template' },
  { label: 'Biaya Administrasi Bank', kategori: 'Operasional Bank', source: 'template' },
  { label: 'Penerimaan Dana Bantuan DAK Fisik', kategori: 'Penerimaan', source: 'template' },
  { label: 'Pengembalian Sisa Dana ke Kas Negara / Daerah', kategori: 'Pengembalian', source: 'template' },
];

export type JuknisTxPrefix = 'TF' | 'CEK' | 'BKT' | 'SPL' | 'KW';

export function getMonthKeyFromTanggal(tanggal?: string): string {
  const my = extractMonthAndYear(tanggal || '');
  const monthName = my?.month || 'Agustus';
  const year = my?.year || 2026;
  const monthIdx = BULAN_LIST.findIndex((m) => m.toLowerCase() === monthName.toLowerCase());
  const padMonth = String(monthIdx >= 0 ? monthIdx + 1 : 8).padStart(2, '0');
  return `${year}-${padMonth}`;
}

/**
 * Menentukan kode awalan nomor bukti resmi Juknis Dinas untuk satu transaksi:
 * - CEK : Tarik Tunai dari Bank ke Kas Tunai
 * - TF  : Penerimaan Dana Bantuan via Bank
 * - BKT : Penerimaan Kas Tunai
 * - SPL : Belanja via SIPLah
 * - KW  : Semua Belanja/Pengeluaran (kecil maupun besar, material, konsumsi, jasa, sewa, honor, upah)
 */
export function resolveJuknisBuktiPrefixForTx(
  tx: Transaction,
  _hasLinkedTax: boolean = false
): JuknisTxPrefix {
  if (isTarikTunaiOrSp2d(tx) || tx.templateKategori === 'tarik_tunai') {
    return 'CEK';
  }

  const isInflow =
    tx.jenis === 'PENERIMAAN' || ((tx.penerimaan || 0) > 0 && (tx.pengeluaran || 0) === 0);
  if (isInflow) {
    return tx.metode === 'BANK' ? 'TF' : 'BKT';
  }

  const uLower = (tx.uraian || '').toLowerCase();
  if (tx.templateKategori === 'belanja_siplah' || uLower.includes('siplah')) {
    return 'SPL';
  }

  return 'KW';
}

export interface JuknisRenumberTxItem {
  id: string;
  tanggal: string;
  uraian: string;
  prefix: JuknisTxPrefix;
  nomorLama: string;
  nomorBaru: string;
  willChange: boolean;
}

export interface JuknisRenumberTaxItem {
  id: string;
  tanggal: string;
  uraian: string;
  prefix: 'BPN' | 'BPD';
  nomorLama: string;
  nomorBaru: string;
  willChange: boolean;
}

export interface JuknisRenumberPlan {
  txItems: JuknisRenumberTxItem[];
  taxSetorItems: JuknisRenumberTaxItem[];
  txMap: Map<string, string>;
  taxSetorMap: Map<string, string>;
  linkedPungutanCount: number;
}

export interface BuildJuknisRenumberOptions {
  monthKey?: string;
  includeNonExpenses?: boolean;
  includeTaxSetor?: boolean;
}

/**
 * Menyusun rencana penomoran ulang kronologis sesuai Format Juknis Dinas:
 * [PREFIX]-[MM]-[NNN] per jenis bukti & bulan (TF, CEK, BKT, SPL, KW, NT, BPN, BPD).
 */
export function buildJuknisRenumberPlan(
  transactions: Transaction[],
  pajakRows: PajakRowItem[] = [],
  options: BuildJuknisRenumberOptions = {}
): JuknisRenumberPlan {
  const monthKey = options.monthKey || 'ALL';
  const includeNonExpenses = options.includeNonExpenses !== false;
  const includeTaxSetor = options.includeTaxSetor !== false;

  // Kumpulkan transaksi mana yang memiliki baris pungutan/potongan pajak
  const txIdsWithTax = new Set<string>();
  const txNoWithTax = new Set<string>();
  (pajakRows || []).forEach((p) => {
    const isPungutanOrNihil =
      Boolean(p.isTaxRow) && ((p.penerimaan || 0) > 0 || Boolean(p.isNihilTax));
    if (!isPungutanOrNihil) return;
    if (p.linkedTxId) txIdsWithTax.add(p.linkedTxId);
    if (p.nomorBukti && p.nomorBukti.trim()) txNoWithTax.add(p.nomorBukti.trim());
  });

  const sortedTxs = sortTransactionsChronologically(transactions || []);
  const txCounters = new Map<string, number>();
  const txItems: JuknisRenumberTxItem[] = [];
  const txMap = new Map<string, string>();
  const txOrderIndex = new Map<string, number>();

  sortedTxs.forEach((tx, idx) => {
    txOrderIndex.set(tx.id, idx);

    if (monthKey !== 'ALL' && getMonthKeyFromTanggal(tx.tanggal) !== monthKey) {
      return;
    }

    const isExpense = (tx.pengeluaran || 0) > 0 && !isTarikTunaiOrSp2d(tx);
    if (!includeNonExpenses && !isExpense) {
      return;
    }

    const hasLinkedTax =
      txIdsWithTax.has(tx.id) ||
      Boolean(tx.nomorBukti && txNoWithTax.has(tx.nomorBukti.trim()));
    const prefix = resolveJuknisBuktiPrefixForTx(tx, hasLinkedTax);
    const { mm } = getMonthTwoDigitAndYearTwoDigit(tx.tanggal);
    const counterKey = `${prefix}-${mm}`;
    const nextSeq = (txCounters.get(counterKey) || 0) + 1;
    txCounters.set(counterKey, nextSeq);

    const newNo = `${prefix}-${mm}-${String(nextSeq).padStart(3, '0')}`;
    const oldNo = tx.nomorBukti || '';

    txItems.push({
      id: tx.id,
      tanggal: tx.tanggal,
      uraian: tx.uraian,
      prefix,
      nomorLama: oldNo || '(Kosong)',
      nomorBaru: newNo,
      willChange: oldNo.trim() !== newNo,
    });
    txMap.set(tx.id, newNo);
  });

  // Hitung berapa baris pungutan/potongan pajak yang ikut terbarui mengikuti nomor induk KW/NT
  const linkedPungutanCount = (pajakRows || []).filter((p) => {
    const isPungutanOrNihil =
      Boolean(p.isTaxRow) && ((p.penerimaan || 0) > 0 || Boolean(p.isNihilTax));
    if (!isPungutanOrNihil) return false;
    if (p.linkedTxId && txMap.has(p.linkedTxId)) return true;
    return false;
  }).length;

  // Susun rencana penomoran ulang Setor Pajak (BPN / BPD)
  const taxSetorItems: JuknisRenumberTaxItem[] = [];
  const taxSetorMap = new Map<string, string>();

  if (includeTaxSetor && Array.isArray(pajakRows) && pajakRows.length > 0) {
    const setorRows = pajakRows
      .map((p, origIdx) => ({ p, origIdx }))
      .filter(({ p }) => Boolean(p.isTaxRow) && (p.pengeluaran || 0) > 0 && (p.penerimaan || 0) === 0);

    setorRows.sort((a, b) => {
      const isoA = indonesianDateToIso(a.p.tanggal) || '9999-99-99';
      const isoB = indonesianDateToIso(b.p.tanggal) || '9999-99-99';
      if (isoA !== isoB) return isoA.localeCompare(isoB);

      const parentRankA = a.p.linkedTxId ? (txOrderIndex.get(a.p.linkedTxId) ?? 999999) : 999999;
      const parentRankB = b.p.linkedTxId ? (txOrderIndex.get(b.p.linkedTxId) ?? 999999) : 999999;
      if (parentRankA !== parentRankB) return parentRankA - parentRankB;

      const seqMatchA = (a.p.nomorBukti || '').match(/(\d+)$/);
      const seqMatchB = (b.p.nomorBukti || '').match(/(\d+)$/);
      const seqA = seqMatchA ? parseInt(seqMatchA[1], 10) : 999999;
      const seqB = seqMatchB ? parseInt(seqMatchB[1], 10) : 999999;
      if (seqA !== seqB) return seqA - seqB;

      return a.origIdx - b.origIdx;
    });

    const setorCounters = new Map<string, number>();
    setorRows.forEach(({ p }) => {
      if (monthKey !== 'ALL' && getMonthKeyFromTanggal(p.tanggal) !== monthKey) {
        return;
      }

      const jp = canonicalJenisPajak(p.jenisPajak, p.uraian);
      const isDaerah =
        jp === 'DAERAH' || /pbjt|pajak\s+daerah/i.test(p.uraian || '');
      const prefix: 'BPN' | 'BPD' = isDaerah ? 'BPD' : 'BPN';
      const { mm } = getMonthTwoDigitAndYearTwoDigit(p.tanggal);
      const counterKey = `${prefix}-${mm}`;
      const nextSeq = (setorCounters.get(counterKey) || 0) + 1;
      setorCounters.set(counterKey, nextSeq);

      const newNo = `${prefix}-${mm}-${String(nextSeq).padStart(3, '0')}`;
      const oldNo = p.nomorBukti || '';

      taxSetorItems.push({
        id: p.id,
        tanggal: p.tanggal,
        uraian: p.uraian,
        prefix,
        nomorLama: oldNo || '(Kosong)',
        nomorBaru: newNo,
        willChange: oldNo.trim() !== newNo,
      });
      taxSetorMap.set(p.id, newNo);
    });
  }

  return {
    txItems,
    taxSetorItems,
    txMap,
    taxSetorMap,
    linkedPungutanCount,
  };
}

