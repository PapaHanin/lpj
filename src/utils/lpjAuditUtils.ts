import { PajakRowItem, ProjectProfile, Transaction } from '../types';
import {
  extractInlineDatesFromText,
  formatToSlashDate,
  indonesianDateToIso,
} from './dateUtils';
import {
  SAMPLE_IMAGE_PAJAK_ROWS,
  canonicalJenisPajak,
  detectTaxForTransaction,
  groupPajakRowsByMonthlyBooks,
} from './pajakUtils';
import { formatRupiah } from './terbilang';

export type LpjAuditCategory =
  | 'tax_mismatch'
  | 'tax_missing'
  | 'tax_date_logic'
  | 'orphan_tax'
  | 'kw_order_reversed'
  | 'kw_gap'
  | 'out_of_period_date';

export type LpjAuditSeverity = 'error' | 'warning';

export interface LpjAuditFinding {
  id: string;
  pointNumber: 3 | 4 | 5 | 6;
  category: LpjAuditCategory;
  severity: LpjAuditSeverity;
  title: string;
  detail: string;
  nomorBukti?: string;
  tanggal?: string;
  monthKey?: string;
  diffAmount?: number;
  txId?: string;
  pajakRowIds?: string[];
  recommendedAction: 'buka_pajak' | 'urutkan_kw' | 'bersihkan_pajak_yatim' | 'edit_tx';
}

export interface LpjAuditReport {
  findings: LpjAuditFinding[];
  totalErrorCount: number;
  totalWarningCount: number;
  totalTaxShortfall: number;
  earliestDanaMasukDate: string | null;
  orphanTaxRowIds: string[];
  countsByPoint: Record<3 | 4 | 5 | 6, number>;
}

const SAMPLE_TAX_ID_SET = new Set(SAMPLE_IMAGE_PAJAK_ROWS.map((r) => r.id));

function extractNumberedBukti(
  noBukti?: string
): { prefix: string; num: number; raw: string } | null {
  if (!noBukti) return null;
  const trimmed = noBukti.trim();
  const match = trimmed.match(/^(KW|BKU|NT)[-\s]*0*(\d+)$/i);
  if (!match) return null;
  const num = parseInt(match[2], 10);
  if (isNaN(num) || num <= 0) return null;
  return {
    prefix: match[1].toUpperCase(),
    num,
    raw: trimmed,
  };
}

/**
 * Mencari tanggal paling awal dana masuk (BANK + PENERIMAAN) sebagai awal periode proyek.
 */
export function getEarliestDanaMasukDate(transactions: Transaction[]): string | null {
  let earliestIso = '';
  let earliestDate: string | null = null;

  (transactions || []).forEach((tx) => {
    if (tx.metode === 'BANK' && (tx.jenis === 'PENERIMAAN' || tx.penerimaan > 0)) {
      const iso = indonesianDateToIso(tx.tanggal);
      if (iso && (!earliestIso || iso < earliestIso)) {
        earliestIso = iso;
        earliestDate = formatToSlashDate(tx.tanggal);
      }
    }
  });

  return earliestDate;
}

/**
 * Pemeriksa LPJ Otomatis (Anti-Koreksi Dinas):
 * Mendeteksi potensi koreksi Poin 3, 4, 5, dan 6 sebelum LPJ dicetak / diserahkan.
 */
export function auditLpjBooks(
  transactions: Transaction[],
  pajakRows: PajakRowItem[],
  profile?: ProjectProfile
): LpjAuditReport {
  const findings: LpjAuditFinding[] = [];
  const safeTxs = Array.isArray(transactions) ? transactions : [];
  const safePajak = Array.isArray(pajakRows) ? pajakRows : [];
  const orphanTaxRowIds: string[] = [];

  // Kumpulkan seluruh baris pajak efektif (termasuk bulan otomatis jika belum dimaterialisasi)
  const effectivePajakRows: PajakRowItem[] = [];
  if (profile) {
    const groups = groupPajakRowsByMonthlyBooks(safePajak, safeTxs, profile, true);
    groups.forEach((g) => {
      g.rows.forEach((r) => {
        if (!r.isInitialRow) effectivePajakRows.push(r);
      });
    });
  } else {
    effectivePajakRows.push(...safePajak);
  }

  const isPureSampleMode =
    safePajak.length === SAMPLE_IMAGE_PAJAK_ROWS.length &&
    safePajak.every((r) => SAMPLE_TAX_ID_SET.has(r.id));

  const txById = new Map<string, Transaction>();
  const txByBukti = new Map<string, Transaction[]>();
  safeTxs.forEach((tx) => {
    txById.set(tx.id, tx);
    if (tx.nomorBukti?.trim()) {
      const key = tx.nomorBukti.trim().toUpperCase();
      const arr = txByBukti.get(key) || [];
      arr.push(tx);
      txByBukti.set(key, arr);
    }
  });

  const pungutanRows = effectivePajakRows.filter(
    (r) =>
      r.isTaxRow !== false &&
      !r.isNihilTax &&
      (r.penerimaan || 0) > 0 &&
      (r.pengeluaran || 0) === 0
  );
  const setorRows = effectivePajakRows.filter(
    (r) =>
      r.isTaxRow !== false &&
      !r.isNihilTax &&
      (r.pengeluaran || 0) > 0 &&
      (r.penerimaan || 0) === 0
  );

  // =========================================================================
  // POIN 3: Cek akurasi hitungan pajak vs nilai belanja aktual di BKU
  // =========================================================================
  const expenseTxs = safeTxs.filter(
    (tx) =>
      tx.metode !== 'TARIK_TUNAI' &&
      (tx.jenis === 'PENGELUARAN' || tx.pengeluaran > 0) &&
      tx.pengeluaran > 0
  );

  let totalTaxShortfall = 0;

  expenseTxs.forEach((tx) => {
    const expectedTaxes = detectTaxForTransaction(tx);
    const linkedPungutans = pungutanRows.filter((p) => {
      if (p.linkedTxId) return p.linkedTxId === tx.id;
      return Boolean(
        tx.nomorBukti &&
          p.nomorBukti &&
          p.nomorBukti.trim().toUpperCase() === tx.nomorBukti.trim().toUpperCase()
      );
    });

    // Skip tx-5 contoh awal ("Pembongkaran Dan Pembersihan... Rp2.500.000") jika masih dalam state contoh awal
    const isInitialUntouchedSampleTx5 =
      isPureSampleMode && tx.id === 'tx-5' && tx.pengeluaran === 2500000;

    if (expectedTaxes.length > 0 && linkedPungutans.length === 0 && !isInitialUntouchedSampleTx5) {
      const expectedTotal = expectedTaxes.reduce((sum, d) => sum + d.nominal, 0);
      totalTaxShortfall += expectedTotal;
      findings.push({
        id: `audit-p3-missing-${tx.id}`,
        pointNumber: 3,
        category: 'tax_missing',
        severity: 'error',
        title: `Pajak belum tercatat untuk ${tx.nomorBukti || tx.uraian.slice(0, 24)}`,
        detail: `Belanja "${tx.uraian}" (${formatRupiah(tx.pengeluaran)}) seharusnya dikenai ${expectedTaxes
          .map((d) => `${d.label} = ${formatRupiah(d.nominal)}`)
          .join(' + ')}, namun belum ada di BKU Pajak.`,
        nomorBukti: tx.nomorBukti,
        tanggal: formatToSlashDate(tx.tanggal),
        diffAmount: expectedTotal,
        txId: tx.id,
        recommendedAction: 'buka_pajak',
      });
      return;
    }

    expectedTaxes.forEach((exp) => {
      const expJp = canonicalJenisPajak(exp.jenisPajak, exp.label);
      const matchingPungutans = linkedPungutans.filter(
        (p) => canonicalJenisPajak(p.jenisPajak, p.uraian) === expJp
      );

      if (matchingPungutans.length === 0) {
        if (!isInitialUntouchedSampleTx5 && linkedPungutans.length > 0) {
          totalTaxShortfall += exp.nominal;
          findings.push({
            id: `audit-p3-missing-jp-${tx.id}-${expJp}`,
            pointNumber: 3,
            category: 'tax_missing',
            severity: 'error',
            title: `${exp.jenisPajak} belum tercatat (${tx.nomorBukti || '-'})`,
            detail: `Pada ${tx.nomorBukti || tx.uraian}, pajak ${exp.label} (${formatRupiah(
              exp.nominal
            )}) belum masuk ke BKU Pajak.`,
            nomorBukti: tx.nomorBukti,
            tanggal: formatToSlashDate(tx.tanggal),
            diffAmount: exp.nominal,
            txId: tx.id,
            recommendedAction: 'buka_pajak',
          });
        }
        return;
      }

      const actualSum = matchingPungutans.reduce((sum, p) => sum + (p.penerimaan || 0), 0);

      // Khusus PPh 4(2): dukung tarif eksplisit 4% (Non-SKA) atau 1,75% bila tertulis di uraian pajak
      let expectedNominal = exp.nominal;
      if (expJp === 'PPH4') {
        const anyFourPercent = matchingPungutans.some((p) => /\b4\s*%/.test(p.uraian || ''));
        const anySmallQual = matchingPungutans.some((p) => /1[,.]75\s*%/.test(p.uraian || ''));
        if (anyFourPercent) {
          expectedNominal = Math.round(tx.pengeluaran * 0.04);
        } else if (anySmallQual) {
          expectedNominal = Math.round(tx.pengeluaran * 0.0175);
        }
      }

      const diff = expectedNominal - actualSum;
      if (Math.abs(diff) > 5) {
        if (diff > 0) totalTaxShortfall += diff;
        const alreadySetor = matchingPungutans.some((p) => p.statusSetor === 'SUDAH');
        findings.push({
          id: `audit-p3-mismatch-${tx.id}-${expJp}`,
          pointNumber: 3,
          category: 'tax_mismatch',
          severity: 'error',
          title: `Selisih ${exp.jenisPajak} pada ${tx.nomorBukti || tx.uraian.slice(0, 20)}`,
          detail: `${exp.jenisPajak} tercatat ${formatRupiah(actualSum)}, seharusnya ${formatRupiah(
            expectedNominal
          )} (${diff > 0 ? 'Kurang' : 'Lebih'} ${formatRupiah(Math.abs(diff))})${
            alreadySetor ? ' — status Sudah Setor.' : '.'
          }`,
          nomorBukti: tx.nomorBukti,
          tanggal: formatToSlashDate(tx.tanggal),
          diffAmount: Math.abs(diff),
          txId: tx.id,
          pajakRowIds: matchingPungutans.map((p) => p.id),
          recommendedAction: 'buka_pajak',
        });
      }
    });
  });

  // =========================================================================
  // POIN 4: Tanggal Setor mendahului Pungutan & Tanggal tidak berurutan vs No. KW
  // =========================================================================
  const usedSetorMatchIds = new Set<string>();
  pungutanRows.forEach((p) => {
    const pIso = indonesianDateToIso(p.tanggal);
    const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
    const parentTx = p.linkedTxId ? txById.get(p.linkedTxId) : undefined;
    const parentIso = parentTx ? indonesianDateToIso(parentTx.tanggal) : pIso;

    if (parentTx && pIso && parentIso && pIso !== parentIso) {
      findings.push({
        id: `audit-p4-pungut-tx-${p.id}`,
        pointNumber: 4,
        category: 'tax_date_logic',
        severity: 'warning',
        title: `Tanggal pungutan pajak berbeda dengan belanja (${p.nomorBukti || '-'})`,
        detail: `Pajak "${p.uraian}" bertanggal ${formatToSlashDate(
          p.tanggal
        )}, sedangkan transaksi induk bertanggal ${formatToSlashDate(parentTx.tanggal)}.`,
        nomorBukti: p.nomorBukti,
        tanggal: formatToSlashDate(p.tanggal),
        txId: parentTx.id,
        pajakRowIds: [p.id],
        recommendedAction: 'buka_pajak',
      });
    }

    const matchingSetor = setorRows.find((s) => {
      if (usedSetorMatchIds.has(s.id)) return false;
      const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
      if (pJp && sJp && pJp !== sJp) return false;
      if (p.linkedTxId && s.linkedTxId) {
        return p.linkedTxId === s.linkedTxId && s.pengeluaran === p.penerimaan;
      }
      return (
        !p.linkedTxId &&
        !s.linkedTxId &&
        p.nomorBukti &&
        s.nomorBukti &&
        p.nomorBukti.trim() === s.nomorBukti.trim() &&
        s.pengeluaran === p.penerimaan
      );
    });

    if (matchingSetor) {
      usedSetorMatchIds.add(matchingSetor.id);
      const sIso = indonesianDateToIso(matchingSetor.tanggal);
      if (pIso && sIso && sIso < pIso) {
        findings.push({
          id: `audit-p4-setor-early-${p.id}`,
          pointNumber: 4,
          category: 'tax_date_logic',
          severity: 'error',
          title: `Tanggal Setor lebih awal dari Pungutan (${p.nomorBukti || '-'})`,
          detail: `Pajak "${p.uraian}" dipungut/diterima tanggal ${formatToSlashDate(
            p.tanggal
          )}, namun tercatat disetor lebih awal pada ${formatToSlashDate(matchingSetor.tanggal)}.`,
          nomorBukti: p.nomorBukti,
          tanggal: formatToSlashDate(matchingSetor.tanggal),
          txId: parentTx?.id,
          pajakRowIds: [p.id, matchingSetor.id],
          recommendedAction: 'buka_pajak',
        });
      }
    }
  });

  // =========================================================================
  // POIN 5: Nomor bukti hilang/loncat, terbalik, atau baris pajak tanpa belanja induk
  // =========================================================================
  effectivePajakRows.forEach((p) => {
    if (p.linkedTxId && txById.has(p.linkedTxId)) return;
    const buktiKey = (p.nomorBukti || '').trim().toUpperCase();
    const isKwBukti = /^(KW|BKU|NT)[-\s]*\d+/i.test(buktiKey);
    if (!isKwBukti) return;

    const matchedByBukti = txByBukti.get(buktiKey);
    const hasValidParent =
      (p.linkedTxId && txById.has(p.linkedTxId)) ||
      (!p.linkedTxId && matchedByBukti && matchedByBukti.length > 0);

    if (!hasValidParent) {
      orphanTaxRowIds.push(p.id);
      findings.push({
        id: `audit-p5-orphan-${p.id}`,
        pointNumber: 5,
        category: 'orphan_tax',
        severity: 'error',
        title: `Baris pajak ${p.nomorBukti} tidak punya belanja induk`,
        detail: `Baris pajak "${p.uraian}" (${formatRupiah(
          p.penerimaan || p.pengeluaran
        )}) mengacu ke ${p.nomorBukti}, tetapi transaksi belanjanya tidak ditemukan di BKU.`,
        nomorBukti: p.nomorBukti,
        tanggal: formatToSlashDate(p.tanggal),
        pajakRowIds: [p.id],
        recommendedAction: 'bersihkan_pajak_yatim',
      });
    }
  });

  // Cek urutan KW dan nomor loncat per prefix
  const numberedExpenses = expenseTxs
    .map((tx) => ({
      tx,
      iso: indonesianDateToIso(tx.tanggal) || '9999-99-99',
      parsed: extractNumberedBukti(tx.nomorBukti),
    }))
    .filter((item): item is { tx: Transaction; iso: string; parsed: NonNullable<ReturnType<typeof extractNumberedBukti>> } => Boolean(item.parsed));

  const byPrefix = new Map<string, typeof numberedExpenses>();
  numberedExpenses.forEach((item) => {
    const arr = byPrefix.get(item.parsed.prefix) || [];
    arr.push(item);
    byPrefix.set(item.parsed.prefix, arr);
  });

  byPrefix.forEach((items, prefix) => {
    // 5a. Cek nomor loncat/hilang antara min dan max
    const nums = Array.from(new Set(items.map((i) => i.parsed.num))).sort((a, b) => a - b);
    if (nums.length > 1) {
      const missingNums: number[] = [];
      for (let n = nums[0]; n <= nums[nums.length - 1]; n++) {
        if (!nums.includes(n)) {
          missingNums.push(n);
        }
      }
      if (missingNums.length > 0) {
        const sampleMissing = missingNums
          .slice(0, 6)
          .map((n) => `${prefix}-${String(n).padStart(3, '0')}`)
          .join(', ');
        findings.push({
          id: `audit-p5-gap-${prefix}`,
          pointNumber: 5,
          category: 'kw_gap',
          severity: 'warning',
          title: `${missingNums.length} nomor ${prefix} terlewat / hilang`,
          detail: `Terdapat nomor bukti ${prefix} yang terlewat di antara ${prefix}-${String(
            nums[0]
          ).padStart(3, '0')} s.d. ${prefix}-${String(nums[nums.length - 1]).padStart(
            3,
            '0'
          )}: ${sampleMissing}${missingNums.length > 6 ? ', ...' : ''}.`,
          recommendedAction: 'urutkan_kw',
        });
      }
    }

    // 5b. Cek nomor terbalik terhadap urutan tanggal kronologis
    const byDateAsc = [...items].sort((a, b) => {
      if (a.iso !== b.iso) return a.iso.localeCompare(b.iso);
      return a.parsed.num - b.parsed.num;
    });

    for (let i = 1; i < byDateAsc.length; i++) {
      const prev = byDateAsc[i - 1];
      const curr = byDateAsc[i];
      if (curr.iso > prev.iso && curr.parsed.num < prev.parsed.num) {
        findings.push({
          id: `audit-p5-order-${curr.tx.id}`,
          pointNumber: 5,
          category: 'kw_order_reversed',
          severity: 'warning',
          title: `Urutan ${curr.parsed.raw} mendahului tanggalnya`,
          detail: `${curr.parsed.raw} bertanggal ${formatToSlashDate(
            curr.tx.tanggal
          )}, namun nomornya lebih kecil dari ${prev.parsed.raw} yang bertanggal ${formatToSlashDate(
            prev.tx.tanggal
          )}.`,
          nomorBukti: curr.parsed.raw,
          tanggal: formatToSlashDate(curr.tx.tanggal),
          txId: curr.tx.id,
          recommendedAction: 'urutkan_kw',
        });
      }
    }
  });

  // =========================================================================
  // POIN 6: Tanggal transaksi atau tanggal nota di uraian lebih awal dari Dana Masuk pertama
  // =========================================================================
  const earliestDanaMasukDate = getEarliestDanaMasukDate(safeTxs);
  const earliestIso = earliestDanaMasukDate ? indonesianDateToIso(earliestDanaMasukDate) : '';

  if (earliestIso && earliestDanaMasukDate) {
    safeTxs.forEach((tx) => {
      if (tx.metode === 'BANK' && (tx.jenis === 'PENERIMAAN' || tx.penerimaan > 0)) return;
      const txIso = indonesianDateToIso(tx.tanggal);
      if (txIso && txIso < earliestIso) {
        findings.push({
          id: `audit-p6-txdate-${tx.id}`,
          pointNumber: 6,
          category: 'out_of_period_date',
          severity: 'error',
          title: `Tanggal transaksi di luar periode dana (${tx.nomorBukti || '-'})`,
          detail: `Transaksi "${tx.uraian}" bertanggal ${formatToSlashDate(
            tx.tanggal
          )}, lebih awal dari Dana Masuk pertama (${earliestDanaMasukDate}).`,
          nomorBukti: tx.nomorBukti,
          tanggal: formatToSlashDate(tx.tanggal),
          txId: tx.id,
          recommendedAction: 'edit_tx',
        });
      }

      const inlineDates = extractInlineDatesFromText(tx.uraian || '');
      inlineDates.forEach((inlineDate) => {
        const inlineIso = indonesianDateToIso(inlineDate);
        if (inlineIso && inlineIso < earliestIso) {
          findings.push({
            id: `audit-p6-inline-${tx.id}-${inlineIso}`,
            pointNumber: 6,
            category: 'out_of_period_date',
            severity: 'warning',
            title: `Tanggal nota di uraian sebelum Dana Masuk (${tx.nomorBukti || '-'})`,
            detail: `Uraian "${tx.uraian}" mencantumkan tanggal ${inlineDate}, yang berada sebelum Dana Masuk pertama (${earliestDanaMasukDate}).`,
            nomorBukti: tx.nomorBukti,
            tanggal: inlineDate,
            txId: tx.id,
            recommendedAction: 'edit_tx',
          });
        }
      });
    });
  }

  const countsByPoint: Record<3 | 4 | 5 | 6, number> = { 3: 0, 4: 0, 5: 0, 6: 0 };
  let totalErrorCount = 0;
  let totalWarningCount = 0;

  findings.forEach((f) => {
    countsByPoint[f.pointNumber]++;
    if (f.severity === 'error') totalErrorCount++;
    else totalWarningCount++;
  });

  return {
    findings,
    totalErrorCount,
    totalWarningCount,
    totalTaxShortfall,
    earliestDanaMasukDate,
    orphanTaxRowIds,
    countsByPoint,
  };
}
