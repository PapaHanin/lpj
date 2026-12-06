import { PajakRowItem, ProjectProfile, Transaction } from '../types';
import {
  groupTransactionsByMonthlyBooks,
  isTarikTunaiOrSp2d,
} from './calculations';
import {
  formatClosingDayAndDate,
  formatToShortSlashDate,
  formatToSlashDate,
  getFirstDateForMonth,
  indonesianDateToIso,
} from './dateUtils';
import {
  groupPajakRowsByMonthlyBooks,
  ComputedPajakRow,
  canonicalJenisPajak,
} from './pajakUtils';
import { inferDinasTaxDisplayMeta } from './dinasTemplateUtils';

export interface UnifiedDinasRow {
  id: string;
  no: number;
  tanggal: string; // dd/mm/yy
  tanggalFull: string; // dd/mm/yyyy
  sortDate: string; // YYYY-MM-DD
  uraian: string;
  nomorBukti: string;
  penerimaan: number;
  pengeluaran: number;
  saldo: number;
  source: 'INITIAL' | 'BANK' | 'TUNAI' | 'PAJAK' | 'TARIK_TUNAI';
  isInitial?: boolean;
  isTaxRow?: boolean;
  isTarikTunai?: boolean;
  statusBelumSetor?: boolean;
  transaction?: Transaction;
  pajakRow?: PajakRowItem;
}

export interface DinasPajakDisplayRow extends ComputedPajakRow {
  tanggalShort: string; // dd/mm/yy
  jenisBuktiPajakDisplay: string;
  nomorBuktiPajakDisplay: string;
  jenisPajakDisplay: string;
  isBelumSetor: boolean;
}

export interface MonthlyDinasBook {
  monthKey: string;
  monthName: string;
  year: number;
  label: string; // e.g. "Agustus 2026"
  tanggalTutupBuku: string; // DD/MM/YYYY
  closingDaySentence: string; // e.g. "Jumat, tanggal 31 Juli 2026"

  // 1. BKU Umum (Bank + Tunai + Tarik Tunai 2 baris + Semua Pajak Non-Nihil)
  bkuRows: UnifiedDinasRow[];
  totalPenerimaanBku: number;
  totalPengeluaranBku: number;
  saldoAkhirBku: number;

  // 2. Buku Bank (Transaksi Bank + Tarik Tunai Keluar + Pajak Transaksi Bank)
  bankRows: UnifiedDinasRow[];
  totalPenerimaanBank: number;
  totalPengeluaranBank: number;
  saldoAkhirBank: number;

  // 3. Buku Pembantu Kas Tunai (Tarik Tunai Masuk + Transaksi Tunai + Pajak Transaksi Tunai)
  tunaiRows: UnifiedDinasRow[];
  totalPenerimaanTunai: number;
  totalPengeluaranTunai: number;
  saldoAkhirTunai: number;

  // 4. Buku Pembantu Pajak (10 Kolom Format Dinas)
  pajakRows: DinasPajakDisplayRow[];
  totalPenerimaanPajak: number; // termasuk saldo awal pajak
  totalPengeluaranPajak: number;
  saldoAwalPajak: number;
  saldoAkhirPajak: number; // Pajak belum disetor (termasuk dalam saldo BKU)

  // Rekonsiliasi Tutup Buku (Dijamin 0!)
  perbedaan: number;
}

function extractBuktiSeq(noBukti: string | undefined | null): number {
  if (!noBukti) return 999999;
  const parts = noBukti.match(/(\d+)$/);
  if (parts) return parseInt(parts[1], 10);
  const first = noBukti.match(/\d+/);
  return first ? parseInt(first[0], 10) : 999999;
}

/**
 * Menentukan apakah sebuah baris pajak berasal dari transaksi BANK atau TUNAI.
 */
function resolveTaxSourceMethod(
  pRow: PajakRowItem,
  allTransactions: Transaction[]
): 'BANK' | 'TUNAI' {
  if (pRow.metodeSumber === 'BANK' || pRow.metodeSumber === 'TUNAI') {
    return pRow.metodeSumber;
  }

  // Cari transaksi induk dari linkedTxId
  if (pRow.linkedTxId) {
    const parentTx = allTransactions.find((t) => t.id === pRow.linkedTxId);
    if (parentTx) {
      return parentTx.metode === 'BANK' ? 'BANK' : 'TUNAI';
    }
  }

  // Cari transaksi induk dari nomorBukti (misal KW-07-003)
  if (pRow.nomorBukti) {
    const trimmed = pRow.nomorBukti.trim();
    const matchedTx = allTransactions.find(
      (t) => t.nomorBukti && t.nomorBukti.trim() === trimmed
    );
    if (matchedTx) {
      return matchedTx.metode === 'BANK' ? 'BANK' : 'TUNAI';
    }
  }

  // Default aman: kas tunai (sesuai data transaksi tunai standar sekolah)
  return 'TUNAI';
}

/**
 * Menyusun baris terurut kronologis untuk suatu buku (BKU Umum / Buku Bank / Buku Kas Tunai),
 * dengan aturan:
 * 1. Transaksi pada tanggal yang sama diurutkan: Dana Masuk -> Tarik Tunai -> No. Bukti (KW-006, 007, 008).
 * 2. Pungutan/Potongan pajak langsung ditempatkan tepat di bawah kwitansi belanjanya.
 * 3. Setor pajak (BPN/BPD):
 *    - Jika tanggal setor == tanggal belanja, langsung ditempatkan tepat di bawah pungutannya.
 *    - Jika tanggal setor berbeda (hari lain), ditempatkan secara kronologis pada tanggal setornya.
 */
function buildSortedLedgerRows(
  bookType: 'BKU' | 'BANK' | 'TUNAI',
  monthTransactions: Transaction[],
  monthTaxRows: ComputedPajakRow[],
  allTransactions: Transaction[],
  showTarikTunaiInBku: boolean,
  initialRow: UnifiedDinasRow | null,
  unpaidTaxRowIds: Set<string>
): UnifiedDinasRow[] {
  // Filter transaksi yang masuk buku ini
  const relevantTxs = monthTransactions.filter((t) => {
    const isTarik = isTarikTunaiOrSp2d(t);
    if (bookType === 'BKU') return true;
    if (bookType === 'BANK') return isTarik || t.metode === 'BANK';
    return isTarik || t.metode === 'TUNAI';
  });

  // Filter baris pajak non-nihil yang masuk buku ini
  const relevantTaxes = monthTaxRows.filter((p) => {
    if (!p.isTax || p.isInitialRow) return false;
    if (p.isNihilTax || (p.penerimaan === 0 && p.pengeluaran === 0)) return false;
    if (bookType === 'BKU') return true;
    const src = resolveTaxSourceMethod(p, allTransactions);
    return src === bookType;
  });

  // Peta ID seluruh transaksi agar baris pajak yang sudah tertaut ke transaksi tertentu
  // tidak pernah "dibajak" oleh transaksi lain hanya karena nomor bukti sempat sama/tergeser.
  const allTxIdSet = new Set(allTransactions.map((tx) => tx.id));

  // Kelompokkan event berdasarkan sortDate agar setor pajak di tanggal berbeda muncul kronologis
  type DatedBlock = {
    sortDate: string;
    orderRank: number; // 0=funding, 1=tarik, 2=setor_pajak_lain_hari, 3=belanja+pajak, 4=pungutan_tanpa_induk
    seqNum: number;
    tieBreak: string;
    rows: UnifiedDinasRow[];
  };

  const blocks: DatedBlock[] = [];
  const usedTaxIds = new Set<string>();

  const sortedTxs = [...relevantTxs].sort((a, b) => {
    const da = indonesianDateToIso(a.tanggal) || '9999-99-99';
    const db = indonesianDateToIso(b.tanggal) || '9999-99-99';
    if (da !== db) return da.localeCompare(db);
    const numA = extractBuktiSeq(a.nomorBukti);
    const numB = extractBuktiSeq(b.nomorBukti);
    if (numA !== numB) return numA - numB;
    return a.id.localeCompare(b.id);
  });

  sortedTxs.forEach((t) => {
    const isTarik = isTarikTunaiOrSp2d(t);
    const tDateFull = formatToSlashDate(t.tanggal);
    const tDateShort = formatToShortSlashDate(t.tanggal);
    const sortDate = indonesianDateToIso(t.tanggal) || '9999-99-99';
    const blockRows: UnifiedDinasRow[] = [];

    let orderRank = 3;
    if (isTarik) {
      orderRank = 1;
      const nominal = t.penerimaan > 0 ? t.penerimaan : t.pengeluaran > 0 ? t.pengeluaran : 0;
      const noCek = t.nomorBukti || 'CEK-001';
      if (bookType === 'BKU') {
        if (showTarikTunaiInBku) {
          blockRows.push({
            id: `${t.id}-tarik-bank`,
            no: 0,
            tanggal: tDateShort,
            tanggalFull: tDateFull,
            sortDate,
            uraian: 'Penarikan tunai dari rekening bank untuk kas tunai (keluar dari bank)',
            nomorBukti: noCek,
            penerimaan: 0,
            pengeluaran: nominal,
            saldo: 0,
            source: 'TARIK_TUNAI',
            isTarikTunai: true,
            transaction: t,
          });
          blockRows.push({
            id: `${t.id}-masuk-tunai`,
            no: 0,
            tanggal: tDateShort,
            tanggalFull: tDateFull,
            sortDate,
            uraian: 'Penarikan tunai dari rekening bank untuk kas tunai (masuk ke kas tunai)',
            nomorBukti: noCek,
            penerimaan: nominal,
            pengeluaran: 0,
            saldo: 0,
            source: 'TARIK_TUNAI',
            isTarikTunai: true,
            transaction: t,
          });
        }
      } else if (bookType === 'BANK') {
        blockRows.push({
          id: `${t.id}-bank-out`,
          no: 0,
          tanggal: tDateShort,
          tanggalFull: tDateFull,
          sortDate,
          uraian: t.uraian || 'Penarikan tunai dari rekening bank untuk kas tunai',
          nomorBukti: noCek,
          penerimaan: 0,
          pengeluaran: nominal,
          saldo: 0,
          source: 'TARIK_TUNAI',
          isTarikTunai: true,
          transaction: t,
        });
      } else {
        blockRows.push({
          id: `${t.id}-tunai-in`,
          no: 0,
          tanggal: tDateShort,
          tanggalFull: tDateFull,
          sortDate,
          uraian: 'Penerimaan kas tunai dari penarikan rekening bank',
          nomorBukti: noCek,
          penerimaan: nominal,
          pengeluaran: 0,
          saldo: 0,
          source: 'TARIK_TUNAI',
          isTarikTunai: true,
          transaction: t,
        });
      }
    } else if (t.metode === 'BANK' && (t.jenis === 'PENERIMAAN' || t.penerimaan > 0)) {
      orderRank = 0;
      blockRows.push({
        id: t.id,
        no: 0,
        tanggal: tDateShort,
        tanggalFull: tDateFull,
        sortDate,
        uraian: t.uraian,
        nomorBukti: t.nomorBukti || 'TF-001',
        penerimaan: t.penerimaan,
        pengeluaran: 0,
        saldo: 0,
        source: 'BANK',
        transaction: t,
      });
    } else if (t.metode === 'BANK' && (t.jenis === 'PENGELUARAN' || t.pengeluaran > 0)) {
      blockRows.push({
        id: t.id,
        no: 0,
        tanggal: tDateShort,
        tanggalFull: tDateFull,
        sortDate,
        uraian: t.uraian,
        nomorBukti: t.nomorBukti || 'KW-001',
        penerimaan: 0,
        pengeluaran: t.pengeluaran,
        saldo: 0,
        source: 'BANK',
        transaction: t,
      });
    } else if (t.metode === 'TUNAI' && (t.jenis === 'PENGELUARAN' || t.pengeluaran > 0)) {
      blockRows.push({
        id: t.id,
        no: 0,
        tanggal: tDateShort,
        tanggalFull: tDateFull,
        sortDate,
        uraian: t.uraian,
        nomorBukti: t.nomorBukti || 'KW-001',
        penerimaan: 0,
        pengeluaran: t.pengeluaran,
        saldo: 0,
        source: 'TUNAI',
        transaction: t,
      });
    } else if (t.metode === 'TUNAI' && (t.jenis === 'PENERIMAAN' || t.penerimaan > 0)) {
      orderRank = 0;
      blockRows.push({
        id: t.id,
        no: 0,
        tanggal: tDateShort,
        tanggalFull: tDateFull,
        sortDate,
        uraian: t.uraian,
        nomorBukti: t.nomorBukti || 'BKT-001',
        penerimaan: t.penerimaan,
        pengeluaran: 0,
        saldo: 0,
        source: 'TUNAI',
        transaction: t,
      });
    }

    // Tempelkan baris pajak milik transaksi ini tepat di bawah kwitansi belanjanya:
    // Urutan wajib: Belanja -> Pungutan/Potongan -> Setor (jika sudah setor di tanggal yang sama).
    const linkedTaxesForTx = relevantTaxes.filter((p) => {
      if (usedTaxIds.has(p.id)) return false;
      const hasValidLinkedTx = Boolean(p.linkedTxId && allTxIdSet.has(p.linkedTxId));
      const isLinked = hasValidLinkedTx
        ? p.linkedTxId === t.id
        : Boolean(t.nomorBukti && p.nomorBukti && p.nomorBukti.trim() === t.nomorBukti.trim());
      if (!isLinked) return false;

      const pSortDate = indonesianDateToIso(p.tanggal) || sortDate;
      if (p.penerimaan > 0) {
        // Pungutan pajak yang sudah tertaut ke kwitansi belanja selalu mengikuti tepat di bawah belanjanya
        return hasValidLinkedTx ? true : pSortDate === sortDate;
      }
      // Setor pajak yang tanggal setornya sama (atau lebih awal akibat pergeseran tanggal) ditempel di bawah pungutannya.
      // Jika disetor di tanggal berikutnya (pSortDate > sortDate), muncul kronologis pada tanggal setornya.
      return hasValidLinkedTx ? pSortDate <= sortDate : pSortDate === sortDate;
    });

    if (linkedTaxesForTx.length > 0) {
      // Pungutan/Potongan dulu, baru Setor (jika disetor di hari yang sama)
      const pungutan = linkedTaxesForTx.filter((p) => p.penerimaan > 0);
      const setoran = linkedTaxesForTx
        .filter((p) => p.pengeluaran > 0)
        .sort((a, b) => extractBuktiSeq(a.nomorBukti) - extractBuktiSeq(b.nomorBukti));

      pungutan.forEach((pRow) => {
        usedTaxIds.add(pRow.id);
        blockRows.push({
          id: `pjk-in-${pRow.id}`,
          no: 0,
          tanggal: tDateShort,
          tanggalFull: tDateFull,
          sortDate,
          uraian: pRow.uraian,
          nomorBukti: t.nomorBukti || pRow.nomorBukti || '-',
          penerimaan: pRow.penerimaan,
          pengeluaran: 0,
          saldo: 0,
          source: 'PAJAK',
          isTaxRow: true,
          statusBelumSetor: unpaidTaxRowIds.has(pRow.id),
          pajakRow: pRow,
        });
      });

      setoran.forEach((pRow) => {
        usedTaxIds.add(pRow.id);
        const pSortDate = indonesianDateToIso(pRow.tanggal) || sortDate;
        const useTxDate = pSortDate < sortDate;
        blockRows.push({
          id: `pjk-out-${pRow.id}`,
          no: 0,
          tanggal: useTxDate ? tDateShort : formatToShortSlashDate(pRow.tanggal),
          tanggalFull: useTxDate ? tDateFull : formatToSlashDate(pRow.tanggal),
          sortDate,
          uraian: pRow.uraian,
          nomorBukti: pRow.nomorBukti || 'BPN-001',
          penerimaan: 0,
          pengeluaran: pRow.pengeluaran,
          saldo: 0,
          source: 'PAJAK',
          isTaxRow: true,
          pajakRow: pRow,
        });
      });
    }

    if (blockRows.length > 0) {
      blocks.push({
        sortDate,
        orderRank,
        seqNum: extractBuktiSeq(t.nomorBukti),
        tieBreak: t.id,
        rows: blockRows,
      });
    }
  });

  // Baris pajak yang tanggalnya berbeda (misal Setor BPN/BPD di hari berikutnya) atau tidak tertaut
  relevantTaxes
    .filter((p) => !usedTaxIds.has(p.id))
    .forEach((pRow) => {
      const pSortDate = indonesianDateToIso(pRow.tanggal) || '9999-99-99';
      const pDateShort = formatToShortSlashDate(pRow.tanggal);
      const pDateFull = formatToSlashDate(pRow.tanggal);
      const rowsForTax: UnifiedDinasRow[] = [];

      if (pRow.penerimaan > 0) {
        rowsForTax.push({
          id: `pjk-in-${pRow.id}`,
          no: 0,
          tanggal: pDateShort,
          tanggalFull: pDateFull,
          sortDate: pSortDate,
          uraian: pRow.uraian,
          nomorBukti: pRow.nomorBukti || '-',
          penerimaan: pRow.penerimaan,
          pengeluaran: 0,
          saldo: 0,
          source: 'PAJAK',
          isTaxRow: true,
          statusBelumSetor: unpaidTaxRowIds.has(pRow.id),
          pajakRow: pRow,
        });
      }
      if (pRow.pengeluaran > 0) {
        rowsForTax.push({
          id: `pjk-out-${pRow.id}`,
          no: 0,
          tanggal: pDateShort,
          tanggalFull: pDateFull,
          sortDate: pSortDate,
          uraian: pRow.uraian,
          nomorBukti: pRow.nomorBukti || 'BPN-001',
          penerimaan: 0,
          pengeluaran: pRow.pengeluaran,
          saldo: 0,
          source: 'PAJAK',
          isTaxRow: true,
          pajakRow: pRow,
        });
      }

      if (rowsForTax.length > 0) {
        blocks.push({
          sortDate: pSortDate,
          orderRank: pRow.pengeluaran > 0 ? 2 : 4,
          seqNum: extractBuktiSeq(pRow.nomorBukti),
          tieBreak: pRow.id,
          rows: rowsForTax,
        });
      }
    });

  // Urutkan semua blok berdasarkan tanggal, prioritas, lalu nomor bukti
  blocks.sort((a, b) => {
    if (a.sortDate !== b.sortDate) return a.sortDate.localeCompare(b.sortDate);
    if (a.orderRank !== b.orderRank) return a.orderRank - b.orderRank;
    if (a.seqNum !== b.seqNum) return a.seqNum - b.seqNum;
    return a.tieBreak.localeCompare(b.tieBreak);
  });

  const result: UnifiedDinasRow[] = [];
  if (initialRow) result.push(initialRow);
  blocks.forEach((b) => result.push(...b.rows));

  return result;
}

/**
 * Menghitung saldo berjalan dan total baris untuk suatu buku bulanan.
 */
function finalizeLedgerRows(rows: UnifiedDinasRow[]): {
  rows: UnifiedDinasRow[];
  totalPenerimaan: number;
  totalPengeluaran: number;
  saldoAkhir: number;
} {
  let runningSaldo = 0;
  let totalPenerimaan = 0;
  let totalPengeluaran = 0;

  rows.forEach((r, idx) => {
    r.no = idx + 1;
    if (r.isInitial) {
      runningSaldo = r.penerimaan;
      totalPenerimaan += r.penerimaan;
    } else {
      runningSaldo += r.penerimaan - r.pengeluaran;
      totalPenerimaan += r.penerimaan;
      totalPengeluaran += r.pengeluaran;
    }
    r.saldo = runningSaldo;
  });

  return {
    rows,
    totalPenerimaan,
    totalPengeluaran,
    saldoAkhir: runningSaldo,
  };
}

/**
 * Mesin Akuntansi Terpadu Format Dinas 2026:
 * Menghasilkan BKU Umum, Buku Bank, Buku Pembantu Kas Tunai, dan Buku Pembantu Pajak
 * yang 100% sinkron dan dijamin Perbedaan = Rp 0 pada setiap bulan!
 */
export function buildMonthlyDinasBooks(
  transactions: Transaction[],
  pajakRows: PajakRowItem[],
  profile: ProjectProfile
): MonthlyDinasBook[] {
  const baseMonthlyGroups = groupTransactionsByMonthlyBooks(transactions, profile);
  const monthlyPajakGroups = groupPajakRowsByMonthlyBooks(pajakRows, transactions, profile, true);
  const showTarikTunaiInBku = profile.tampilkanTarikTunaiDiBku !== false;

  // Identifikasi seluruh baris pungutan pajak yang belum disetor lintas semua bulan
  // (mendukung setoran di bulan yang sama maupun setoran lintas bulan berikutnya, misal pungutan akhir Nov disetor awal Des).
  type IndexedTaxEntry = {
    monthKey: string;
    row: ComputedPajakRow;
  };
  const allPungutanEntries: IndexedTaxEntry[] = [];
  const allSetoranEntries: IndexedTaxEntry[] = [];

  monthlyPajakGroups.forEach((pg) => {
    pg.rows.forEach((r) => {
      if (!r.isTax || r.isInitialRow) return;
      if (r.penerimaan > 0 && !r.isNihilTax) {
        allPungutanEntries.push({ monthKey: pg.monthKey, row: r });
      } else if (r.pengeluaran > 0 && (r.penerimaan || 0) === 0) {
        allSetoranEntries.push({ monthKey: pg.monthKey, row: r });
      }
    });
  });

  const globalUnpaidTaxRowIds = new Set<string>();
  const matchedPungutanIds = new Set<string>();
  const matchedSetorIds = new Set<string>();

  const jpMatch = (p: ComputedPajakRow, s: ComputedPajakRow) => {
    const jp1 = canonicalJenisPajak(p.jenisPajak, p.uraian);
    const jp2 = canonicalJenisPajak(s.jenisPajak, s.uraian);
    return !jp1 || !jp2 || jp1 === jp2;
  };

  // Tandai baris yang eksplisit berstatus 'BELUM' sebagai Belum Setor terlebih dahulu
  // agar tidak pernah mengklaim baris setoran milik transaksi lain.
  const activePungutanForMatch: IndexedTaxEntry[] = [];
  allPungutanEntries.forEach((entry) => {
    if (entry.row.statusSetor === 'BELUM') {
      globalUnpaidTaxRowIds.add(entry.row.id);
    } else {
      activePungutanForMatch.push(entry);
    }
  });

  const runMatchPass = (
    predicate: (pEntry: IndexedTaxEntry, sEntry: IndexedTaxEntry) => boolean
  ) => {
    activePungutanForMatch.forEach((pEntry) => {
      if (matchedPungutanIds.has(pEntry.row.id)) return;
      const found = allSetoranEntries.find((sEntry) => {
        if (matchedSetorIds.has(sEntry.row.id)) return false;
        return predicate(pEntry, sEntry);
      });
      if (found) {
        matchedPungutanIds.add(pEntry.row.id);
        matchedSetorIds.add(found.row.id);
      }
    });
  };

  // Pass 1: Bulan sama + linkedTxId cocok persis + nominal sama + jenis pajak cocok
  runMatchPass(
    (p, s) =>
      p.monthKey === s.monthKey &&
      Boolean(p.row.linkedTxId && s.row.linkedTxId && p.row.linkedTxId === s.row.linkedTxId) &&
      s.row.pengeluaran === p.row.penerimaan &&
      jpMatch(p.row, s.row)
  );
  // Pass 2: Lintas bulan + linkedTxId cocok persis + nominal sama + jenis pajak cocok
  runMatchPass(
    (p, s) =>
      Boolean(p.row.linkedTxId && s.row.linkedTxId && p.row.linkedTxId === s.row.linkedTxId) &&
      s.row.pengeluaran === p.row.penerimaan &&
      jpMatch(p.row, s.row)
  );
  // Pass 3: Bulan sama + belum tertaut (data lama/manual) + nominal sama + jenis pajak cocok
  runMatchPass(
    (p, s) =>
      p.monthKey === s.monthKey &&
      (!p.row.linkedTxId || !s.row.linkedTxId) &&
      s.row.pengeluaran === p.row.penerimaan &&
      jpMatch(p.row, s.row)
  );
  // Pass 4: Lintas bulan + belum tertaut + nominal sama + jenis pajak cocok
  runMatchPass(
    (p, s) =>
      (!p.row.linkedTxId || !s.row.linkedTxId) &&
      s.row.pengeluaran === p.row.penerimaan &&
      jpMatch(p.row, s.row)
  );
  // Pass 5: Jika user menandai SUDAH dan ada setoran tertaut dengan linkedTxId + jenis pajak cocok (meski nominal setoran diedit manual)
  runMatchPass(
    (p, s) =>
      p.row.statusSetor === 'SUDAH' &&
      Boolean(p.row.linkedTxId && s.row.linkedTxId && p.row.linkedTxId === s.row.linkedTxId) &&
      s.row.pengeluaran > 0 &&
      jpMatch(p.row, s.row)
  );

  activePungutanForMatch.forEach((pEntry) => {
    if (!matchedPungutanIds.has(pEntry.row.id)) {
      globalUnpaidTaxRowIds.add(pEntry.row.id);
    }
  });

  let prevSaldoBku = 0;
  let prevSaldoBank = 0;
  let prevSaldoTunai = 0;

  return baseMonthlyGroups.map((group, idx) => {
    const isFirstMonth = idx === 0;
    const prevMonthName = idx > 0 ? baseMonthlyGroups[idx - 1].monthName : '';
    const firstDateFull = getFirstDateForMonth(group.monthName, group.year);
    const firstDateShort = formatToShortSlashDate(firstDateFull);
    const firstSortDate = indonesianDateToIso(firstDateFull) || `${group.year}-01-01`;

    const matchingPajak = monthlyPajakGroups.find((pg) => pg.monthKey === group.monthKey);
    const rawPajakRows = matchingPajak?.rows || [];

    const unpaidTaxRowIds = new Set<string>();
    rawPajakRows.forEach((pRow) => {
      if (globalUnpaidTaxRowIds.has(pRow.id)) {
        unpaidTaxRowIds.add(pRow.id);
      }
    });

    // Baris Saldo Awal bulan berjalan (untuk bulan ke-2 dst)
    const initialBku: UnifiedDinasRow | null =
      !isFirstMonth && prevSaldoBku !== 0
        ? {
            id: `init-bku-${group.monthKey}`,
            no: 1,
            tanggal: firstDateShort,
            tanggalFull: firstDateFull,
            sortDate: firstSortDate,
            uraian: `Saldo Awal Bulan ${group.monthName} (Sisa Saldo Bulan ${prevMonthName})`,
            nomorBukti: '-',
            penerimaan: prevSaldoBku,
            pengeluaran: 0,
            saldo: prevSaldoBku,
            source: 'INITIAL',
            isInitial: true,
          }
        : null;

    const initialBank: UnifiedDinasRow | null =
      !isFirstMonth && prevSaldoBank !== 0
        ? {
            id: `init-bank-${group.monthKey}`,
            no: 1,
            tanggal: firstDateShort,
            tanggalFull: firstDateFull,
            sortDate: firstSortDate,
            uraian: `Saldo Awal Bank Bulan ${group.monthName} (Sisa Saldo Bulan ${prevMonthName})`,
            nomorBukti: '-',
            penerimaan: prevSaldoBank,
            pengeluaran: 0,
            saldo: prevSaldoBank,
            source: 'INITIAL',
            isInitial: true,
          }
        : null;

    const initialTunai: UnifiedDinasRow | null =
      !isFirstMonth && prevSaldoTunai !== 0
        ? {
            id: `init-tunai-${group.monthKey}`,
            no: 1,
            tanggal: firstDateShort,
            tanggalFull: firstDateFull,
            sortDate: firstSortDate,
            uraian: `Saldo Awal Kas Tunai Bulan ${group.monthName} (Sisa Saldo Bulan ${prevMonthName})`,
            nomorBukti: '-',
            penerimaan: prevSaldoTunai,
            pengeluaran: 0,
            saldo: prevSaldoTunai,
            source: 'INITIAL',
            isInitial: true,
          }
        : null;

    const bkuFinal = finalizeLedgerRows(
      buildSortedLedgerRows(
        'BKU',
        group.transactions,
        rawPajakRows,
        transactions,
        showTarikTunaiInBku,
        initialBku,
        unpaidTaxRowIds
      )
    );

    const bankFinal = finalizeLedgerRows(
      buildSortedLedgerRows(
        'BANK',
        group.transactions,
        rawPajakRows,
        transactions,
        true,
        initialBank,
        unpaidTaxRowIds
      )
    );

    const tunaiFinal = finalizeLedgerRows(
      buildSortedLedgerRows(
        'TUNAI',
        group.transactions,
        rawPajakRows,
        transactions,
        true,
        initialTunai,
        unpaidTaxRowIds
      )
    );

    prevSaldoBku = bkuFinal.saldoAkhir;
    prevSaldoBank = bankFinal.saldoAkhir;
    prevSaldoTunai = tunaiFinal.saldoAkhir;

    // Buku Pembantu Pajak (10 Kolom Format Dinas)
    // Hanya tampilkan baris saldo awal (jika ada) + baris pajak (pungutan, potongan, setoran, dan nihil 0%)
    const pajakDisplayRows: DinasPajakDisplayRow[] = [];
    let pajakRunningSaldo = matchingPajak?.saldoAwalPajak || 0;
    let pajakTotalIn = 0;
    let pajakTotalOut = 0;
    let pNo = 1;

    rawPajakRows.forEach((r, rIdx) => {
      if (!r.isTax && !r.isInitialRow) return;
      const meta = inferDinasTaxDisplayMeta(r, rIdx);

      if (r.isInitialRow) {
        pajakTotalIn += r.penerimaan;
        pajakRunningSaldo = r.penerimaan;
      } else {
        pajakRunningSaldo += (r.penerimaan || 0) - (r.pengeluaran || 0);
        pajakTotalIn += r.penerimaan || 0;
        pajakTotalOut += r.pengeluaran || 0;
      }

      pajakDisplayRows.push({
        ...r,
        noUrut: pNo++,
        tanggalShort: formatToShortSlashDate(r.tanggal),
        jenisBuktiPajakDisplay: r.isInitialRow ? '-' : meta.jenisBuktiPajak,
        nomorBuktiPajakDisplay: r.isInitialRow ? '-' : meta.nomorBuktiPajak,
        jenisPajakDisplay: r.isInitialRow ? 'Saldo Awal' : meta.jenisPajakDisplay,
        saldo: pajakRunningSaldo,
        isBelumSetor: unpaidTaxRowIds.has(r.id),
      });
    });

    const closingInfo = formatClosingDayAndDate(group.tanggalTutupBuku);
    const perbedaan = bkuFinal.saldoAkhir - (bankFinal.saldoAkhir + tunaiFinal.saldoAkhir);

    return {
      monthKey: group.monthKey,
      monthName: group.monthName,
      year: group.year,
      label: group.label,
      tanggalTutupBuku: group.tanggalTutupBuku,
      closingDaySentence: closingInfo.kalimatLengkap,
      bkuRows: bkuFinal.rows,
      totalPenerimaanBku: bkuFinal.totalPenerimaan,
      totalPengeluaranBku: bkuFinal.totalPengeluaran,
      saldoAkhirBku: bkuFinal.saldoAkhir,
      bankRows: bankFinal.rows,
      totalPenerimaanBank: bankFinal.totalPenerimaan,
      totalPengeluaranBank: bankFinal.totalPengeluaran,
      saldoAkhirBank: bankFinal.saldoAkhir,
      tunaiRows: tunaiFinal.rows,
      totalPenerimaanTunai: tunaiFinal.totalPenerimaan,
      totalPengeluaranTunai: tunaiFinal.totalPengeluaran,
      saldoAkhirTunai: tunaiFinal.saldoAkhir,
      pajakRows: pajakDisplayRows,
      totalPenerimaanPajak: pajakTotalIn,
      totalPengeluaranPajak: pajakTotalOut,
      saldoAwalPajak: matchingPajak?.saldoAwalPajak || 0,
      saldoAkhirPajak: pajakRunningSaldo,
      perbedaan,
    };
  });
}
