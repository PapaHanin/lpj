import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  ActiveTab,
  ProjectProfile,
  Transaction,
  TransactionJenis,
  TransactionMetode,
  SubTabDaftarBarang,
  AbsenMingguanTukang,
  CustomBahanItem,
  HariKerjaRecord,
  PekerjaTukang,
  KategoriPekerja,
  BangunanProyek,
  PajakRowItem,
  DataSnapshot,
  MasterBahanItem,
  SubItem,
  RabPdfAcuanSummary,
  RabBuildingAcuan,
} from '../types';
import {
  INITIAL_PROFILE,
  EMPTY_PROFILE,
  INITIAL_TRANSACTIONS,
  sortTransactionsChronologically,
  isTarikTunaiOrSp2d,
} from '../utils/calculations';
import {
  getClosingDateForMonth,
  extractMonthAndYear,
  BULAN_LIST,
  indonesianDateToIso,
  formatToSlashDate,
} from '../utils/dateUtils';
import { parseBkuNumber, formatBkuNumber, getHarmonizedDateForBku } from '../utils/bkuUtils';
import {
  INITIAL_ABSEN_DATA,
  DEFAULT_ABSEN_MINGGU_2,
  DEFAULT_ABSEN_MINGGU_4,
  INITIAL_BANGUNAN_LIST,
  EMPTY_BANGUNAN_LIST,
  createEmptyAbsenData,
  createDefaultWeeksForBangunan,
  DAK_FISIK_PERIODS_2026,
  LEGACY_SHIFTED_PERIOD_DATES_2026,
  generateCustomPeriodSchedules,
  computeNextPeriodRangeAfter,
  DEFAULT_WORKERS_BANGUNAN_1,
  DEFAULT_WORKERS_BANGUNAN_2,
  DEFAULT_WORKERS_BANGUNAN_3,
  getKodeMtp,
  isExactMaterialMatch,
  isNonMaterialTransactionUraian,
  extractSingleTxMaterialInfo,
  cleanMaterialName,
  normalizeUnit,
  normalizeMaterialKey,
  INITIAL_MASTER_BAHAN_LIST,
  extractDaftarBahan,
  getRoleRank,
  sortWorkersByRoleHierarchy,
} from '../utils/bahanTukangUtils';
import {
  SAMPLE_IMAGE_PAJAK_ROWS,
  generatePajakRowsFromTransactions,
  filterOnlyTaxableRows,
  detectTaxForTransaction,
  isPasirOrBatuItem,
  canonicalJenisPajak,
} from '../utils/pajakUtils';
import {
  buildJuknisRenumberPlan,
  buildUpdatedLinkedPajakUraian,
  formatSubItemsForDinasUraian,
  getNextDinasBuktiNumber,
  getNextTaxDocNumber,
  isTaxUraianMismatchedWithBelanja,
  syncDppAmountInUraian,
} from '../utils/dinasTemplateUtils';

export interface ModalPreset {
  metode?: TransactionMetode;
  jenis?: TransactionJenis;
  withSubItems?: boolean;
  uraian?: string;
  tanggal?: string;
  nomorBukti?: string;
}

export interface ToastNotification {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message: string;
  actionUrl?: string;
  actionLabel?: string;
  actionDownloadName?: string;
}

interface LpjState {
  profile: ProjectProfile;
  transactions: Transaction[];
  pajakRows: PajakRowItem[];
  activeTab: ActiveTab;
  selectedTransactionIdForKwitansi: string | null;
  selectedMonthFilter: string; // 'ALL' or e.g. 'Agustus 2026', 'September 2026'
  isTransactionModalOpen: boolean;
  isProfileModalOpen: boolean;
  transactionToEdit: Transaction | null;
  modalPreset: ModalPreset | null;

  // Modal Tukar & Urutkan Ulang Nomor BKU
  isSwapRenumberModalOpen: boolean;
  swapRenumberInitialTxIds: [string, string] | null;
  swapRenumberDefaultTab?: 'shift' | 'swap' | 'renumber' | null;

  // Modal Detail Item Nota Belanja
  isNotaDetailModalOpen: boolean;
  selectedTransactionForNotaModal: Transaction | null;
  openNotaModal: (tx: Transaction) => void;
  closeNotaModal: () => void;

  // Bangunan Proyek & Daftar Barang/Belanja State
  bangunanList: BangunanProyek[];
  selectedBangunanId: string;
  activeSubTabDaftarBarang: SubTabDaftarBarang;
  hideDaftarBarang: boolean;
  hideDaftarTukang: boolean;
  absenTukangList: AbsenMingguanTukang[];
  selectedAbsenWeekId: string;
  formatRekapTukang: '1_minggu' | '2_minggu';
  selectedSubWeek: 1 | 2;
  customBahanList: CustomBahanItem[];
  masterBahanList: MasterBahanItem[];

  // Acuan RAB PDF per Bangunan (Referensi % Upah & Daftar Bahan - Tidak Mengubah BKU)
  rabPdfAcuan: RabPdfAcuanSummary | null;
  rabBangunanMapping: Record<string, string>;
  setRabPdfAcuan: (
    summary: RabPdfAcuanSummary,
    options?: { mode?: 'replace' | 'append'; targetBangunanId?: string }
  ) => void;
  mapBangunanToRab: (bangunanId: string, rabBangunanId: string) => void;
  removeRabBuildingAcuan: (rabBangunanId: string) => void;
  clearRabPdfAcuan: () => void;

  // Print & Toast States
  isPrintModalOpen: boolean;
  printModalDocTitle: string;
  toast: ToastNotification | null;

  // Backup & Storage Modal State + Titik Pulih Otomatis (Undo / Redo Stack)
  isBackupModalOpen: boolean;
  backupModalInitialTab: 'backup' | 'restore' | 'guide';
  undoSnapshots: DataSnapshot[];
  redoSnapshots: DataSnapshot[];
  openBackupModal: () => void;
  openRestoreModal: () => void;
  closeBackupModal: () => void;
  saveManualSnapshot: (label?: string) => void;
  restoreSnapshot: (snapshotId?: string) => boolean;
  undoLastStep: () => boolean;
  redoLastStep: () => boolean;
  deleteUndoSnapshot: (snapshotId: string) => void;
  restoreBackupData: (payload: any) => boolean;

  // Flag agar mode Reset Total Kosong tidak ditimpa contoh data saat refresh
  isBlankReset: boolean;

  // Buku Panduan Modal State
  isGuideModalOpen: boolean;
  openGuideModal: () => void;
  closeGuideModal: () => void;

  // Rapikan Transaksi Lama ke Format Dinas Modal
  isRapikanModalOpen: boolean;
  openRapikanModal: () => void;
  closeRapikanModal: () => void;
  applyBatchDinasCleanup: (
    updates: { id: string; uraian: string; penerima: string; pengeluaran?: number }[],
    options?: { updateLinkedTaxRows?: boolean }
  ) => void;

  // Actions
  setProfile: (profile: Partial<ProjectProfile>) => void;
  setSelectedMonthFilter: (filter: string) => void;
  setReportingMonth: (bulan: string, tahun: string) => void;
  setPajakRows: (rows: PajakRowItem[]) => void;
  addPajakRow: (row: Omit<PajakRowItem, 'id'>) => void;
  updatePajakRow: (id: string, updated: Partial<PajakRowItem>) => void;
  deletePajakRow: (id: string) => void;
  movePajakRow: (id: string, direction: 'up' | 'down') => void;
  syncPajakFromTransactions: () => void;
  cleanUntaxedPajakRows: () => void;
  loadSamplePajakRows: () => void;
  addTransaction: (
    tx: Omit<Transaction, 'id' | 'createdAt'>,
    options?: { shiftSubsequentBku?: boolean }
  ) => void;
  addTransactionWithTaxes: (
    tx: Omit<Transaction, 'id' | 'createdAt'>,
    taxRows: Omit<PajakRowItem, 'id'>[],
    options?: { shiftSubsequentBku?: boolean }
  ) => void;
  markTaxRowAsPaid: (
    pajakRowId: string,
    params: {
      tanggalSetor: string;
      nomorBuktiSetor: string;
      nomorNtpn: string;
    }
  ) => void;
  markTaxRowAsUnpaid: (pajakRowId: string) => void;
  markMultipleTaxRowsStatus: (
    pajakRowIds: string[],
    targetStatus: 'BELUM' | 'SUDAH',
    options?: { tanggalSetor?: string }
  ) => void;
  updateTransaction: (
    id: string,
    tx: Partial<Transaction>,
    options?: { shiftSubsequentBku?: boolean }
  ) => void;
  deleteTransaction: (id: string) => void;
  deleteMultipleTransactions: (ids: string[]) => void;
  moveTransaction: (id: string, direction: 'up' | 'down', swapNomorBukti?: boolean) => void;
  swapTransactionNomorBukti: (
    idA: string,
    idB: string,
    options?: { swapDates?: boolean; swapPositions?: boolean }
  ) => void;
  insertAndShiftBku: (params: {
    targetTxId: string;
    newNomorBukti: string;
    shiftSubsequent?: boolean;
    sortChronologically?: boolean;
    autoHarmonizeDate?: boolean;
  }) => void;
  harmonizeAllBkuDates: () => void;
  renumberBku: (params?: {
    mode?: 'juknis' | 'custom';
    prefix?: string;
    startNumber?: number;
    padDigits?: number;
    monthKey?: string;
    onlyExpenses?: boolean;
    includeNonExpenses?: boolean;
    includeTaxSetor?: boolean;
  }) => void;
  openSwapRenumberModal: (
    txIdA?: string,
    txIdB?: string,
    defaultTab?: 'shift' | 'swap' | 'renumber'
  ) => void;
  closeSwapRenumberModal: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  setSelectedTransactionForKwitansi: (id: string) => void;
  openTransactionModal: (tx?: Transaction, preset?: ModalPreset) => void;
  closeTransactionModal: () => void;
  openProfileModal: () => void;
  closeProfileModal: () => void;
  openPrintModal: (docTitle?: string) => void;
  closePrintModal: () => void;
  showToast: (toast: Omit<ToastNotification, 'id'>) => void;
  clearToast: () => void;
  toggleTampilkanTarikTunaiDiBku: () => void;
  resetToInitialData: () => void;

  // Actions untuk Bangunan Proyek
  setSelectedBangunanId: (id: string) => void;
  addBangunan: (
    nama: string,
    keterangan?: string,
    lokasi?: string,
    copyWorkersFromBangunanId?: string
  ) => string;
  updateBangunan: (id: string, updates: Partial<BangunanProyek>) => void;
  deleteBangunan: (id: string) => void;

  // Actions untuk Daftar Barang & Absen Tukang
  setActiveSubTabDaftarBarang: (subTab: SubTabDaftarBarang) => void;
  setHideDaftarBarang: (hidden: boolean) => void;
  setHideDaftarTukang: (hidden: boolean) => void;
  toggleHideDaftarBarang: () => void;
  toggleHideDaftarTukang: () => void;
  setSelectedAbsenWeekId: (id: string) => void;
  setFormatRekapTukang: (fmt: '1_minggu' | '2_minggu') => void;
  setSelectedSubWeek: (subWeek: 1 | 2) => void;
  toggleHariLibur: (absenId: string, day: keyof HariKerjaRecord) => void;
  setAllWorkersDayAttendance: (
    absenId: string,
    day: keyof HariKerjaRecord,
    val: number
  ) => void;
  updateAbsenMingguanHeader: (
    id: string,
    updated: Partial<Omit<AbsenMingguanTukang, 'pekerja'>>
  ) => void;
  updatePekerjaAttendance: (
    absenId: string,
    pekerjaId: string,
    day: keyof HariKerjaRecord,
    val: number
  ) => void;
  addPekerjaToAbsen: (
    absenId: string,
    kategori: KategoriPekerja,
    nama: string,
    upahHarian: number,
    tenagaKerja?: string,
    kodeMtp?: 'K' | 'T' | 'P' | 'M',
    tempatTinggal?: 'dalam_desa' | 'luar_desa'
  ) => void;
  setWorkerTotalHariKerja: (
    absenId: string,
    pekerjaId: string,
    totalDays: number,
    subWeek?: 1 | 2
  ) => void;
  updatePekerjaInfo: (
    absenId: string,
    pekerjaId: string,
    updated: Partial<PekerjaTukang>
  ) => void;
  deletePekerjaFromAbsen: (absenId: string, pekerjaId: string) => void;
  updateWorkerGlobally: (
    oldName: string,
    updated: {
      nama: string;
      upahHarian: number;
      tenagaKerja: string;
      kodeMtp: 'K' | 'T' | 'P' | 'M';
      tempatTinggal: 'dalam_desa' | 'luar_desa';
    }
  ) => void;
  deleteWorkersGlobally: (workerNames: string[]) => void;
  batchUpdateWorkersWage: (workerNames: string[], newWage: number) => void;
  batchUpdateWorkersProperties: (
    workerNames: string[],
    updates: {
      upahHarian?: number;
      kodeMtp?: 'K' | 'T' | 'P' | 'M';
      tenagaKerja?: string;
      tempatTinggal?: 'dalam_desa' | 'luar_desa';
    }
  ) => void;
  reorderAllWorkersByRole: () => void;
  addNewAbsenWeek: (weekNum: number, tanggal?: string, targetBangunanId?: string) => void;
  syncDakFisikSchedule: () => void;
  regeneratePeriodsFromStartDate: (params: {
    startDate: string;
    endDate?: string;
    jumlahPeriode?: number;
    scope: 'current' | 'all';
    targetBangunanId?: string;
  }) => number;
  addCustomBahan: (item: Omit<CustomBahanItem, 'id'>) => void;
  deleteCustomBahan: (id: string) => void;
  addMasterBahan: (item: Omit<MasterBahanItem, 'id' | 'updatedAt'>) => void;
  updateMasterBahan: (id: string, updates: Partial<Omit<MasterBahanItem, 'id'>>) => void;
  deleteMasterBahan: (id: string) => void;
  upsertMasterBahanFromSubItems: (subItems: SubItem[]) => number;
  syncMasterBahanFromTransactions: () => number;
  loadDefaultMasterBahanCatalog: () => number;
  clearMasterBahanCatalog: () => void;
  batchUpdateMaterialPrice: (params: {
    namaBarang: string;
    namaSatuan?: string;
    newHarga: number;
    scope: 'all' | 'specific_month';
    monthKey?: string;
  }) => number;
  batchUpdateMaterialName: (params: {
    oldNamaBarang: string;
    namaSatuan?: string;
    newNamaBarang: string;
    newNamaSatuan?: string;
    scope: 'all' | 'specific_month';
    monthKey?: string;
  }) => number;
}

function getMonthKeyFromTanggal(tanggal: string): string | null {
  const my = extractMonthAndYear(tanggal);
  if (!my) return null;
  const idx = BULAN_LIST.findIndex((m) => m.toLowerCase() === my.month.toLowerCase());
  const pad = String(idx >= 0 ? idx + 1 : 8).padStart(2, '0');
  return `${my.year}-${pad}`;
}

/**
 * Jika salah satu baris pajak yang diklik berasal dari auto-generate bulanan
 * (karena bulan tersebut belum memiliki baris tersimpan di state.pajakRows),
 * materialisasikan seluruh baris pajak bulan tersebut agar transaksi lain di bulan
 * yang sama tidak hilang saat groupPajakRowsByMonthlyBooks beralih membaca state.pajakRows.
 */
function materializeAutoMonthsForTaxIds(
  existingRows: PajakRowItem[],
  transactions: Transaction[],
  targetIds: string[]
): PajakRowItem[] {
  const existingIdSet = new Set(existingRows.map((r) => r.id));
  const missingIds = targetIds.filter((id) => !existingIdSet.has(id));
  if (missingIds.length === 0 || transactions.length === 0) {
    return existingRows;
  }

  const taxableExistingRows = filterOnlyTaxableRows(existingRows);
  const storedMonthKeys = new Set<string>();
  taxableExistingRows.forEach((r) => {
    const mk = getMonthKeyFromTanggal(r.tanggal);
    if (mk) storedMonthKeys.add(mk);
  });

  const txsByMonth = new Map<string, Transaction[]>();
  transactions.forEach((t) => {
    const mk = getMonthKeyFromTanggal(t.tanggal);
    if (!mk) return;
    const arr = txsByMonth.get(mk) || [];
    arr.push(t);
    txsByMonth.set(mk, arr);
  });

  const workingRows = [...existingRows];
  const missingSet = new Set(missingIds);

  txsByMonth.forEach((txsInMonth, mk) => {
    if (storedMonthKeys.has(mk)) return;
    const autoRows = generatePajakRowsFromTransactions(txsInMonth);
    if (autoRows.some((r) => missingSet.has(r.id))) {
      autoRows.forEach((r) => {
        if (!existingIdSet.has(r.id)) {
          workingRows.push(r);
          existingIdSet.add(r.id);
        }
      });
    }
  });

  return workingRows;
}

const MAX_UNDO_SNAPSHOTS = 10;

function cloneForSnapshot<T>(val: T): T {
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return val;
  }
}

function buildSnapshotFromState(
  state: Pick<
    LpjState,
    | 'profile'
    | 'transactions'
    | 'pajakRows'
    | 'bangunanList'
    | 'absenTukangList'
    | 'customBahanList'
    | 'masterBahanList'
    | 'rabPdfAcuan'
    | 'rabBangunanMapping'
  >,
  label: string
): DataSnapshot {
  return {
    id: `snap-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    savedAt: new Date().toISOString(),
    label,
    profile: cloneForSnapshot(state.profile),
    transactions: cloneForSnapshot(state.transactions),
    pajakRows: cloneForSnapshot(state.pajakRows),
    bangunanList: cloneForSnapshot(state.bangunanList),
    absenTukangList: cloneForSnapshot(state.absenTukangList),
    customBahanList: cloneForSnapshot(state.customBahanList),
    masterBahanList: cloneForSnapshot(state.masterBahanList),
    rabPdfAcuan: state.rabPdfAcuan ? cloneForSnapshot(state.rabPdfAcuan) : null,
    rabBangunanMapping: state.rabBangunanMapping
      ? cloneForSnapshot(state.rabBangunanMapping)
      : {},
  };
}

function pushUndoSnapshot(
  state: Pick<
    LpjState,
    | 'undoSnapshots'
    | 'profile'
    | 'transactions'
    | 'pajakRows'
    | 'bangunanList'
    | 'absenTukangList'
    | 'customBahanList'
    | 'masterBahanList'
    | 'rabPdfAcuan'
    | 'rabBangunanMapping'
  >,
  label: string
): DataSnapshot[] {
  const snap = buildSnapshotFromState(state, label);
  return [snap, ...(state.undoSnapshots || [])].slice(0, MAX_UNDO_SNAPSHOTS);
}

const RAB_STOP_WORDS = new Set([
  'pembangunan',
  'rehabilitasi',
  'rehab',
  'ruang',
  'gedung',
  'bangunan',
  'sekolah',
  'dan',
  'atau',
  'dengan',
  'pekerjaan',
  'unit',
  'sd',
  'smp',
  'sma',
  'smk',
]);

function tokenizeRabBuildingName(name: string): string[] {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !RAB_STOP_WORDS.has(w));
}

function autoMatchRabBuildings(
  bangunanList: BangunanProyek[],
  rabBuildings: RabBuildingAcuan[],
  existingMapping: Record<string, string> = {}
): Record<string, string> {
  const nextMap: Record<string, string> = {};
  if (!rabBuildings || rabBuildings.length === 0) return nextMap;

  const validRabIdSet = new Set(rabBuildings.map((r) => r.id));

  bangunanList.forEach((b, idx) => {
    const prevId = existingMapping[b.id];
    if (prevId && validRabIdSet.has(prevId)) {
      nextMap[b.id] = prevId;
      return;
    }

    const bTokens = tokenizeRabBuildingName(b.nama);
    let bestId = '';
    let bestScore = 0;

    rabBuildings.forEach((rab) => {
      const rLower = (rab.bangunanNama || '').toLowerCase();
      const bLower = (b.nama || '').toLowerCase();
      if (rLower && bLower && (rLower === bLower || rLower.includes(bLower) || bLower.includes(rLower))) {
        bestId = rab.id;
        bestScore = 999;
        return;
      }
      const rTokens = tokenizeRabBuildingName(rab.bangunanNama);
      const overlap = bTokens.filter((t) => rTokens.includes(t)).length;
      if (overlap > bestScore) {
        bestScore = overlap;
        bestId = rab.id;
      }
    });

    if (bestId && bestScore > 0) {
      nextMap[b.id] = bestId;
    } else if (rabBuildings.length === 1) {
      nextMap[b.id] = rabBuildings[0].id;
    } else if (idx < rabBuildings.length) {
      nextMap[b.id] = rabBuildings[idx].id;
    } else {
      nextMap[b.id] = rabBuildings[0].id;
    }
  });

  return nextMap;
}

function matchDetectedTaxNominal(
  pajakRow: PajakRowItem,
  detectedTaxes: ReturnType<typeof detectTaxForTransaction>
): number | null {
  if (!detectedTaxes || detectedTaxes.length === 0) return null;
  const jp = (pajakRow.jenisPajak || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const uLower = (pajakRow.uraian || '').toLowerCase();

  let matched = null as (typeof detectedTaxes)[number] | null;
  if (jp === 'PPN' || (!jp && uLower.includes('ppn'))) {
    matched = detectedTaxes.find((t) => t.jenisPajak.toUpperCase() === 'PPN') || null;
  } else if (jp === 'PPH22' || (!jp && (uLower.includes('pph 22') || uLower.includes('pph22')))) {
    matched =
      detectedTaxes.find((t) => t.jenisPajak.toUpperCase().replace(/[^A-Z0-9]/g, '') === 'PPH22') ||
      null;
  } else if (jp.includes('DAERAH') || jp.includes('PBJT') || uLower.includes('pbjt') || uLower.includes('pajak daerah')) {
    matched =
      detectedTaxes.find((t) => t.jenisPajak.toLowerCase().includes('daerah')) || null;
  } else if (jp.includes('4') || uLower.includes('pph 4') || uLower.includes('pasal 4')) {
    matched = detectedTaxes.find((t) => t.jenisPajak.includes('4')) || null;
  } else if (jp.includes('23') || uLower.includes('pph 23')) {
    matched = detectedTaxes.find((t) => t.jenisPajak.includes('23')) || null;
  } else if (jp.includes('21') || uLower.includes('pph 21')) {
    matched = detectedTaxes.find((t) => t.jenisPajak.includes('21')) || null;
  }

  return matched ? matched.nominal : null;
}

function hasActiveSetorPartnerForPungutan(
  pungutanRow: PajakRowItem,
  allRows: PajakRowItem[]
): boolean {
  const pJp = canonicalJenisPajak(pungutanRow.jenisPajak, pungutanRow.uraian);

  return allRows.some((s) => {
    if (s.id === pungutanRow.id) return false;
    if (s.pengeluaran !== pungutanRow.penerimaan || (s.penerimaan || 0) !== 0) return false;
    const isSetorLike =
      s.isTaxRow !== false &&
      (Boolean(s.isTaxRow) || /^(disetor|dibayarkan|setor)/i.test((s.uraian || '').trim()));
    if (!isSetorLike) return false;
    if (pungutanRow.linkedTxId && s.linkedTxId && pungutanRow.linkedTxId !== s.linkedTxId) {
      return false;
    }
    const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
    if (pJp && sJp && pJp !== sJp) return false;
    return true;
  });
}

const SAMPLE_TAX_ID_SET = new Set(SAMPLE_IMAGE_PAJAK_ROWS.map((r) => r.id));

function isCompatibleTaxForTx(p: PajakRowItem, tx: Transaction): boolean {
  if (!p.isTaxRow || p.isNihilTax) return true;
  const detected = detectTaxForTransaction(tx);
  if (!detected || detected.length === 0) return false;
  const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
  if (!pJp) return true;
  return detected.some((d) => canonicalJenisPajak(d.jenisPajak, d.label) === pJp);
}

/**
 * Membersihkan baris pajak yatim (linkedTxId mengarah ke transaksi yang sudah dihapus)
 * atau baris pajak nyasar (mis. PPh 21 Fasilitator bawaan template yang ikut tertaut
 * ke kuitansi belanja material toko karena nomor bukti sempat sama).
 */
function repairOrphanedAndHijackedTaxRows(
  transactions: Transaction[],
  pajakRows: PajakRowItem[]
): PajakRowItem[] {
  if (!Array.isArray(pajakRows) || pajakRows.length === 0) return pajakRows;
  const safeTransactions = Array.isArray(transactions) ? transactions : [];

  const txById = new Map<string, Transaction>();
  safeTransactions.forEach((tx) => txById.set(tx.id, tx));

  // Pertahankan penuh bila seluruh baris pajak persis merupakan mode "Contoh Resmi"
  const isPureSampleMode =
    pajakRows.length === SAMPLE_IMAGE_PAJAK_ROWS.length &&
    pajakRows.every((r) => SAMPLE_TAX_ID_SET.has(r.id));
  if (isPureSampleMode) return pajakRows;

  const droppedPungutanKeys: { linkedTxId?: string; jp: string; nominal: number }[] = [];
  const dropIds = new Set<string>();

  // Pass A: Bersihkan baris yatim (linkedTxId hilang) & baris Pungutan yang tertukar/nyasar
  pajakRows.forEach((p) => {
    const uLower = (p.uraian || '').toLowerCase();
    if (!p.linkedTxId) return;

    const parentTx = txById.get(p.linkedTxId);

    // Kasus 1: linkedTxId mengarah ke transaksi yang sudah tidak ada (yatim akibat hapus/migrasi lama)
    if (!parentTx) {
      dropIds.add(p.id);
      return;
    }

    // Kasus 2: Baris pungutan tertaut ke transaksi yang jenis pajaknya jelas bertolak belakang
    // (contoh: PPh 21 Bayar Fasilitator Teknik nyangkut di kuitansi Pembelian Material Toko)
    if (p.isTaxRow && !p.isNihilTax && p.penerimaan > 0 && (p.pengeluaran || 0) === 0) {
      const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
      const isStaleSampleFasilitator =
        (uLower.includes('bayar fasilitator teknik') ||
          uLower.includes('biaya fasilitator manajemen')) &&
        !parentTx.uraian.toLowerCase().includes('fasilitator');

      const detected = detectTaxForTransaction(parentTx);
      const hasCompatibleDetected =
        detected.length > 0 &&
        detected.some((d) => canonicalJenisPajak(d.jenisPajak, d.label) === pJp);
      const parentAlreadyHasOwnTax =
        detected.length > 0 &&
        pajakRows.some(
          (other) =>
            other.id !== p.id &&
            other.linkedTxId === parentTx.id &&
            other.isTaxRow &&
            other.penerimaan > 0 &&
            detected.some(
              (d) =>
                canonicalJenisPajak(d.jenisPajak, d.label) ===
                canonicalJenisPajak(other.jenisPajak, other.uraian)
            )
        );

      if (
        isStaleSampleFasilitator ||
        (detected.length > 0 && !hasCompatibleDetected && parentAlreadyHasOwnTax)
      ) {
        dropIds.add(p.id);
        droppedPungutanKeys.push({
          linkedTxId: p.linkedTxId,
          jp: pJp,
          nominal: p.penerimaan,
        });
      }
    }
  });

  // Pass B: Bersihkan baris Setor (BPN/BPD) yang yatim, salah bulan (lebih awal dari transaksi induknya),
  // atau sisa template Agustus yang tertinggal saat transaksi sudah pindah ke bulan lain / Belum Setor
  pajakRows.forEach((s) => {
    if (dropIds.has(s.id) || !s.isTaxRow || (s.pengeluaran || 0) <= 0 || (s.penerimaan || 0) !== 0) {
      return;
    }

    const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
    const sMk = getMonthKeyFromTanggal(s.tanggal);

    // B1: Setor yang berpasangan dengan Pungutan nyasar yang dibuang di Pass A
    if (
      droppedPungutanKeys.some(
        (d) =>
          d.linkedTxId === s.linkedTxId &&
          d.nominal === s.pengeluaran &&
          (!d.jp || !sJp || d.jp === sJp)
      )
    ) {
      dropIds.add(s.id);
      return;
    }

    const parentTx = s.linkedTxId ? txById.get(s.linkedTxId) : undefined;
    if (parentTx) {
      const txMk = getMonthKeyFromTanggal(parentTx.tanggal);
      // B2: Tidak mungkin setor pajak terjadi pada bulan SEBELUM transaksi belanjanya dilakukan
      // (mis. sisa BPN Agustus 2026 padahal transaksi sudah dipindah/diinput di November 2026)
      if (sMk && txMk && sMk < txMk) {
        dropIds.add(s.id);
        return;
      }

      const activeMatchingPungutan = pajakRows.filter((p) => {
        if (dropIds.has(p.id) || p.linkedTxId !== s.linkedTxId) return false;
        if (!p.isTaxRow || p.isNihilTax || p.penerimaan !== s.pengeluaran) return false;
        const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
        return !sJp || !pJp || sJp === pJp;
      });

      const hasActivePaidPartner = activeMatchingPungutan.some((p) => p.statusSetor !== 'BELUM');
      const hasOnlyBelumPartner =
        activeMatchingPungutan.length > 0 && activeMatchingPungutan.every((p) => p.statusSetor === 'BELUM');

      // B3: Baris setor sampel template hanya dipertahankan jika pasangan pungutannya masih aktif & SUDAH setor
      if (SAMPLE_TAX_ID_SET.has(s.id) && !hasActivePaidPartner) {
        dropIds.add(s.id);
        return;
      }

      // B4: Jika semua pungutan pasangannya berstatus BELUM setor, bersihkan sisa setor usang
      if (hasOnlyBelumPartner) {
        dropIds.add(s.id);
        return;
      }
    } else if (!s.linkedTxId && SAMPLE_TAX_ID_SET.has(s.id)) {
      // B5: Baris setor sampel yang kehilangan linkedTxId pada migrasi lama
      const hasAnyActivePartnerInSameMonth = pajakRows.some((p) => {
        if (dropIds.has(p.id) || !p.isTaxRow || p.isNihilTax) return false;
        if (p.penerimaan !== s.pengeluaran || p.statusSetor === 'BELUM') return false;
        const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
        if (sJp && pJp && sJp !== pJp) return false;
        const pMk = getMonthKeyFromTanggal(p.tanggal);
        return !sMk || !pMk || sMk === pMk;
      });
      if (!hasAnyActivePartnerInSameMonth) {
        dropIds.add(s.id);
      }
    }
  });

  return dropIds.size > 0 ? pajakRows.filter((r) => !dropIds.has(r.id)) : pajakRows;
}

/**
 * Menjaga metadata baris pajak yang tertaut (terutama Pungutan/Potongan & Nihil)
 * agar tanggal, nomorBukti (KW-xxx), dan metodeSumber (BANK/TUNAI) selalu sinkron
 * dengan transaksi belanjanya saat terjadi geser nomor, tukar nomor, sisip BKU, atau edit.
 * Baris Setoran (BPN/BPD) tetap mempertahankan nomor bukti & tanggal setornya sendiri.
 */
function syncLinkedTaxMetadataWithTransactions(
  transactions: Transaction[],
  pajakRows: PajakRowItem[]
): PajakRowItem[] {
  if (!Array.isArray(pajakRows) || pajakRows.length === 0) return pajakRows;
  const cleanedRows = repairOrphanedAndHijackedTaxRows(transactions, pajakRows);
  const wasRepaired = cleanedRows !== pajakRows;
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return wasRepaired ? cleanedRows : pajakRows;
  }

  const txById = new Map<string, Transaction>();
  const txByBukti = new Map<string, Transaction[]>();
  transactions.forEach((tx) => {
    txById.set(tx.id, tx);
    const no = (tx.nomorBukti || '').trim();
    if (no) {
      const arr = txByBukti.get(no) || [];
      arr.push(tx);
      txByBukti.set(no, arr);
    }
  });

  let changed = false;
  const synced = cleanedRows.map((p) => {
    const uLower = (p.uraian || '').toLowerCase();
    if (!p.linkedTxId && uLower.includes('saldo awal')) {
      return p;
    }

    let parentTx = p.linkedTxId ? txById.get(p.linkedTxId) : undefined;
    let resolvedLinkedTxId = p.linkedTxId;

    // Hanya pulihkan tautan untuk baris lama yang MEMANG belum punya linkedTxId,
    // DAN jenis pajaknya cocok dengan transaksi target (tidak boleh membajak transaksi jenis lain).
    if (!p.linkedTxId && !parentTx && p.nomorBukti) {
      const trimmedNo = p.nomorBukti.trim();
      const candidates = txByBukti.get(trimmedNo);
      const isNonSetor =
        p.penerimaan > 0 || Boolean(p.isNihilTax) || !p.isTaxRow;
      if (
        isNonSetor &&
        candidates &&
        candidates.length === 1 &&
        isCompatibleTaxForTx(p, candidates[0])
      ) {
        parentTx = candidates[0];
        resolvedLinkedTxId = parentTx.id;
      }
    }

    if (!parentTx) return p;

    const isPureSampleState =
      cleanedRows.length === SAMPLE_IMAGE_PAJAK_ROWS.length &&
      cleanedRows.every((r) => SAMPLE_TAX_ID_SET.has(r.id));

    const nextMetode: 'BANK' | 'TUNAI' =
      parentTx.metode === 'BANK' ? 'BANK' : 'TUNAI';
    const isSetorRow =
      Boolean(p.isTaxRow) && p.pengeluaran > 0 && (p.penerimaan || 0) === 0;

    if (isSetorRow) {
      let nextSetorUraian = p.uraian;
      if (
        !isPureSampleState &&
        !p.isNihilTax &&
        isTaxUraianMismatchedWithBelanja(p.uraian, parentTx.uraian, parentTx.penerima)
      ) {
        const rebuiltSetor = buildUpdatedLinkedPajakUraian(
          p,
          parentTx.uraian,
          parentTx.penerima || ''
        );
        if (rebuiltSetor && rebuiltSetor !== nextSetorUraian) {
          nextSetorUraian = rebuiltSetor;
        }
      }

      const parentIso = indonesianDateToIso(parentTx.tanggal || '');
      const setorIso = indonesianDateToIso(p.tanggal || '');
      const nextSetorTanggal =
        parentIso && setorIso && setorIso < parentIso
          ? formatToSlashDate(parentTx.tanggal)
          : p.tanggal;

      if (
        p.metodeSumber === nextMetode &&
        p.linkedTxId === resolvedLinkedTxId &&
        p.uraian === nextSetorUraian &&
        p.tanggal === nextSetorTanggal
      ) {
        return p;
      }
      changed = true;
      return {
        ...p,
        linkedTxId: resolvedLinkedTxId,
        metodeSumber: nextMetode,
        uraian: nextSetorUraian,
        tanggal: nextSetorTanggal,
      };
    }

    const nextTanggal = formatToSlashDate(parentTx.tanggal || p.tanggal || '');
    const nextNoBukti =
      parentTx.nomorBukti && parentTx.nomorBukti.trim().length > 0
        ? parentTx.nomorBukti
        : p.nomorBukti;

    let nextPenerimaan = p.penerimaan;
    let nextUraian = p.uraian;

    if (
      !isPureSampleState &&
      p.isTaxRow &&
      !p.isNihilTax &&
      p.penerimaan > 0 &&
      (p.pengeluaran || 0) === 0
    ) {
      const hasSetor =
        p.statusSetor === 'SUDAH' && hasActiveSetorPartnerForPungutan(p, cleanedRows);
      const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
      const parentUraianLower = (parentTx.uraian || '').toLowerCase();
      const parentPenerimaTrimmed = (parentTx.penerima || '').trim();

      // Selaraskan kembali uraian baris pajak jika penerima atau kata kunci belanja tertinggal/berbeda dari transaksi induk
      if (
        isTaxUraianMismatchedWithBelanja(p.uraian, parentTx.uraian, parentPenerimaTrimmed) &&
        !/^diterima\s+/i.test(uLower)
      ) {
        const rebuilt = buildUpdatedLinkedPajakUraian(
          p,
          parentTx.uraian,
          parentPenerimaTrimmed
        );
        if (rebuilt && rebuilt !== nextUraian) {
          nextUraian = rebuilt;
        }
      }

      // Perbaiki tarif Perencana/Pengawas/Konsultan yang sebelumnya masih terhitung 4% menjadi 3,5% (jika Belum Setor & bukan Non-SKA)
      if (!hasSetor && pJp === 'PPH4') {
        const detected = detectTaxForTransaction(parentTx);
        const detectedPph4 = detected.find(
          (d) => canonicalJenisPajak(d.jenisPajak, d.label) === 'PPH4'
        );
        if (
          detectedPph4 &&
          detectedPph4.persen === 3.5 &&
          detectedPph4.nominal > 0 &&
          (parentUraianLower.includes('perencana') ||
            parentUraianLower.includes('pengawas') ||
            parentUraianLower.includes('konsultan') ||
            parentUraianLower.includes('gambar kerja') ||
            parentUraianLower.includes('rencana anggaran'))
        ) {
          const oldFourPercent = Math.round((parentTx.pengeluaran || 0) * 0.04);
          if (Math.abs(p.penerimaan - oldFourPercent) <= 2) {
            nextPenerimaan = detectedPph4.nominal;
          }
        }
      }
    }

    if (
      p.linkedTxId === resolvedLinkedTxId &&
      p.metodeSumber === nextMetode &&
      p.tanggal === nextTanggal &&
      p.nomorBukti === nextNoBukti &&
      p.penerimaan === nextPenerimaan &&
      p.uraian === nextUraian
    ) {
      return p;
    }

    changed = true;
    return {
      ...p,
      linkedTxId: resolvedLinkedTxId,
      metodeSumber: nextMetode,
      tanggal: nextTanggal,
      nomorBukti: nextNoBukti,
      penerimaan: nextPenerimaan,
      uraian: nextUraian,
    };
  });

  return changed || wasRepaired ? synced : pajakRows;
}

export const useLpjStore = create<LpjState>()(
  persist(
    (set) => ({
      profile: INITIAL_PROFILE,
      transactions: INITIAL_TRANSACTIONS,
      pajakRows: SAMPLE_IMAGE_PAJAK_ROWS,
      activeTab: 'dashboard',
      selectedTransactionIdForKwitansi: 'tx-15', // Defaults to BKU 38
      selectedMonthFilter: 'ALL',
      isTransactionModalOpen: false,
      isProfileModalOpen: false,
      transactionToEdit: null,
      modalPreset: null,
      isSwapRenumberModalOpen: false,
      swapRenumberInitialTxIds: null,
      swapRenumberDefaultTab: 'shift',

      // State Modal Detail Item Nota Belanja
      isNotaDetailModalOpen: false,
      selectedTransactionForNotaModal: null,

      // State Bangunan & Daftar Barang/Belanja
      bangunanList: INITIAL_BANGUNAN_LIST,
      selectedBangunanId: 'bangunan-1',
      activeSubTabDaftarBarang: 'bahan',
      hideDaftarBarang: false,
      hideDaftarTukang: false,
      absenTukangList: INITIAL_ABSEN_DATA,
      selectedAbsenWeekId: 'absen-minggu-4',
      formatRekapTukang: '1_minggu',
      selectedSubWeek: 1,
      customBahanList: [],
      masterBahanList: INITIAL_MASTER_BAHAN_LIST,
      rabPdfAcuan: null,
      rabBangunanMapping: {},

      isPrintModalOpen: false,
      printModalDocTitle: 'Buku Kas Umum (BKU)',
      toast: null,

      isBlankReset: false,
      isGuideModalOpen: false,
      openGuideModal: () => set({ isGuideModalOpen: true }),
      closeGuideModal: () => set({ isGuideModalOpen: false }),

      // Backup & Storage Modal State + Undo / Redo Stack
      isBackupModalOpen: false,
      backupModalInitialTab: 'backup',
      undoSnapshots: [],
      redoSnapshots: [],
      openBackupModal: () => set({ isBackupModalOpen: true, backupModalInitialTab: 'backup' }),
      openRestoreModal: () => set({ isBackupModalOpen: true, backupModalInitialTab: 'restore' }),
      closeBackupModal: () => set({ isBackupModalOpen: false }),
      saveManualSnapshot: (label) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(
            state,
            label || `Titik Pulih Manual (${state.transactions.length} transaksi)`
          ),
          redoSnapshots: [],
        })),
      restoreSnapshot: (snapshotId) => {
        let restored = false;
        set((state) => {
          const list = state.undoSnapshots || [];
          const targetIdx = snapshotId ? list.findIndex((s) => s.id === snapshotId) : 0;
          if (targetIdx < 0 || targetIdx >= list.length) return state;
          const target = list[targetIdx];

          // Model Undo / Go-Back sejati (LIFO):
          // Kondisi saat ini dipindahkan ke redoSnapshots agar langkah Undo terus mundur
          // (N -> N-1 -> N-2), tidak pernah bolak-balik ke titik yang baru ditinggalkan.
          const currentSnap = buildSnapshotFromState(state, target.label);
          const nextRedo = [currentSnap, ...(state.redoSnapshots || [])].slice(
            0,
            MAX_UNDO_SNAPSHOTS
          );
          const nextUndo = list.slice(targetIdx + 1);

          restored = true;
          return {
            profile: cloneForSnapshot(target.profile),
            transactions: cloneForSnapshot(target.transactions),
            pajakRows: cloneForSnapshot(target.pajakRows),
            bangunanList: cloneForSnapshot(target.bangunanList),
            absenTukangList: cloneForSnapshot(target.absenTukangList),
            customBahanList: cloneForSnapshot(target.customBahanList),
            masterBahanList: target.masterBahanList
              ? cloneForSnapshot(target.masterBahanList)
              : state.masterBahanList,
            rabPdfAcuan:
              target.rabPdfAcuan !== undefined
                ? cloneForSnapshot(target.rabPdfAcuan)
                : state.rabPdfAcuan,
            rabBangunanMapping:
              target.rabBangunanMapping !== undefined
                ? cloneForSnapshot(target.rabBangunanMapping)
                : state.rabBangunanMapping,
            undoSnapshots: nextUndo,
            redoSnapshots: nextRedo,
          };
        });
        return restored;
      },
      undoLastStep: () => {
        let restoredLabel = '';
        let remainingUndo = 0;
        let ok = false;
        set((state) => {
          const list = state.undoSnapshots || [];
          if (list.length === 0) {
            return {
              toast: {
                id: `toast-${Date.now()}`,
                type: 'info',
                title: 'Belum Ada Riwayat Sebelumnya',
                message:
                  'Belum ada kegiatan sebelumnya yang bisa dikembalikan (Undo). Untuk file .json, gunakan menu Cadangkan & Pulihkan.',
              },
            };
          }

          const target = list[0];
          const currentSnap = buildSnapshotFromState(state, target.label);
          const nextRedo = [currentSnap, ...(state.redoSnapshots || [])].slice(
            0,
            MAX_UNDO_SNAPSHOTS
          );
          const nextUndo = list.slice(1);

          ok = true;
          restoredLabel = target.label;
          remainingUndo = nextUndo.length;

          return {
            profile: cloneForSnapshot(target.profile),
            transactions: cloneForSnapshot(target.transactions),
            pajakRows: cloneForSnapshot(target.pajakRows),
            bangunanList: cloneForSnapshot(target.bangunanList),
            absenTukangList: cloneForSnapshot(target.absenTukangList),
            customBahanList: cloneForSnapshot(target.customBahanList),
            masterBahanList: target.masterBahanList
              ? cloneForSnapshot(target.masterBahanList)
              : state.masterBahanList,
            rabPdfAcuan:
              target.rabPdfAcuan !== undefined
                ? cloneForSnapshot(target.rabPdfAcuan)
                : state.rabPdfAcuan,
            rabBangunanMapping:
              target.rabBangunanMapping !== undefined
                ? cloneForSnapshot(target.rabBangunanMapping)
                : state.rabBangunanMapping,
            undoSnapshots: nextUndo,
            redoSnapshots: nextRedo,
            toast: {
              id: `toast-${Date.now()}`,
              type: 'success',
              title: 'Berhasil Kembali (Undo / Restore)',
              message: `Dikembalikan ke kondisi "${restoredLabel}".${
                remainingUndo > 0
                  ? ` Masih ada ${remainingUndo} langkah sebelumnya.`
                  : ' Sudah berada di langkah paling awal.'
              }`,
            },
          };
        });
        return ok;
      },
      redoLastStep: () => {
        let ok = false;
        set((state) => {
          const list = state.redoSnapshots || [];
          if (list.length === 0) {
            return {
              toast: {
                id: `toast-${Date.now()}`,
                type: 'info',
                title: 'Sudah di Kondisi Terbaru',
                message: 'Tidak ada langkah maju (Redo) yang tersedia.',
              },
            };
          }

          const target = list[0];
          const currentSnap = buildSnapshotFromState(state, target.label);
          const nextUndo = [currentSnap, ...(state.undoSnapshots || [])].slice(
            0,
            MAX_UNDO_SNAPSHOTS
          );
          const nextRedo = list.slice(1);

          ok = true;
          return {
            profile: cloneForSnapshot(target.profile),
            transactions: cloneForSnapshot(target.transactions),
            pajakRows: cloneForSnapshot(target.pajakRows),
            bangunanList: cloneForSnapshot(target.bangunanList),
            absenTukangList: cloneForSnapshot(target.absenTukangList),
            customBahanList: cloneForSnapshot(target.customBahanList),
            masterBahanList: target.masterBahanList
              ? cloneForSnapshot(target.masterBahanList)
              : state.masterBahanList,
            rabPdfAcuan:
              target.rabPdfAcuan !== undefined
                ? cloneForSnapshot(target.rabPdfAcuan)
                : state.rabPdfAcuan,
            rabBangunanMapping:
              target.rabBangunanMapping !== undefined
                ? cloneForSnapshot(target.rabBangunanMapping)
                : state.rabBangunanMapping,
            undoSnapshots: nextUndo,
            redoSnapshots: nextRedo,
            toast: {
              id: `toast-${Date.now()}`,
              type: 'success',
              title: 'Berhasil Maju (Redo)',
              message: `Dikembalikan ke langkah sesudah "${target.label}".`,
            },
          };
        });
        return ok;
      },
      deleteUndoSnapshot: (snapshotId) =>
        set((state) => ({
          undoSnapshots: (state.undoSnapshots || []).filter((s) => s.id !== snapshotId),
        })),

      // Rapikan Transaksi Lama ke Format Dinas Modal
      isRapikanModalOpen: false,
      openRapikanModal: () => set({ isRapikanModalOpen: true }),
      closeRapikanModal: () => set({ isRapikanModalOpen: false }),
      applyBatchDinasCleanup: (updates, options) =>
        set((state) => {
          if (!updates || updates.length === 0) return state;
          const undoSnapshots = pushUndoSnapshot(
            state,
            `Sebelum Rapikan Format Dinas (${updates.length} transaksi)`
          );
          const updateMap = new Map(updates.map((u) => [u.id, u]));

          const nextTransactions = state.transactions.map((tx) => {
            const patch = updateMap.get(tx.id);
            if (!patch) return tx;
            const shouldUpdateNominal =
              patch.pengeluaran !== undefined &&
              patch.pengeluaran > 0 &&
              tx.jenis === 'PENGELUARAN' &&
              !isTarikTunaiOrSp2d(tx);

            return {
              ...tx,
              uraian: patch.uraian,
              penerima: patch.penerima,
              pengeluaran: shouldUpdateNominal ? patch.pengeluaran! : tx.pengeluaran,
            };
          });

          let nextPajakRows = state.pajakRows;
          if (options?.updateLinkedTaxRows !== false && state.pajakRows.length > 0) {
            const updatedTxById = new Map<string, Transaction>();
            const updatedTxByBukti = new Map<string, Transaction>();
            nextTransactions.forEach((tx) => {
              if (updateMap.has(tx.id)) {
                updatedTxById.set(tx.id, tx);
                if (tx.nomorBukti) {
                  updatedTxByBukti.set(tx.nomorBukti.trim(), tx);
                }
              }
            });

            const rowsToDropIds = new Set<string>();
            const txIdsNeedingTaxRebuild = new Set<string>();

            nextPajakRows = state.pajakRows
              .map((p) => {
                const matchedTx = p.linkedTxId
                  ? updatedTxById.get(p.linkedTxId)
                  : p.nomorBukti
                  ? updatedTxByBukti.get(p.nomorBukti.trim())
                  : undefined;
                if (!matchedTx) return p;

                const updatedUraian = /^(?:disetor|dibayarkan)\s+.+ke\s+kas\s+(?:negara|daerah)/i.test(
                  (p.uraian || '').trim()
                )
                  ? p.uraian
                  : buildUpdatedLinkedPajakUraian(
                      p,
                      matchedTx.uraian,
                      matchedTx.penerima || ''
                    );

                const isUnpaidPungutan =
                  Boolean(p.isTaxRow) &&
                  !p.isNihilTax &&
                  p.penerimaan > 0 &&
                  (p.pengeluaran || 0) === 0 &&
                  !(p.statusSetor === 'SUDAH' && hasActiveSetorPartnerForPungutan(p, state.pajakRows));

                const patch = updateMap.get(matchedTx.id);
                const nominalChanged =
                  patch?.pengeluaran !== undefined &&
                  state.transactions.find((orig) => orig.id === matchedTx.id)?.pengeluaran !==
                    matchedTx.pengeluaran;

                if ((nominalChanged || isUnpaidPungutan) && !p.isNihilTax && p.isTaxRow) {
                  const detectedTaxes = detectTaxForTransaction(matchedTx);
                  const newTaxNominal = matchDetectedTaxNominal(p, detectedTaxes);
                  if (newTaxNominal !== null && newTaxNominal > 0) {
                    return {
                      ...p,
                      linkedTxId: matchedTx.id,
                      uraian: updatedUraian,
                      penerimaan: p.penerimaan > 0 ? newTaxNominal : 0,
                      pengeluaran:
                        p.pengeluaran > 0 && p.penerimaan === 0 ? newTaxNominal : p.pengeluaran,
                    };
                  }
                  if (isUnpaidPungutan) {
                    rowsToDropIds.add(p.id);
                    if (detectedTaxes.length > 0) {
                      txIdsNeedingTaxRebuild.add(matchedTx.id);
                    }
                    return p;
                  }
                }

                return {
                  ...p,
                  linkedTxId: p.linkedTxId || matchedTx.id,
                  uraian: updatedUraian,
                };
              })
              .filter((p) => !rowsToDropIds.has(p.id));

            // Bangun ulang baris pajak belum setor bila seluruh jenis pajak lamanya diganti kategori belanja baru
            txIdsNeedingTaxRebuild.forEach((txId) => {
              const matchedTx = updatedTxById.get(txId);
              if (!matchedTx || matchedTx.jenis !== 'PENGELUARAN' || isTarikTunaiOrSp2d(matchedTx)) {
                return;
              }
              const detectedTaxes = detectTaxForTransaction(matchedTx);
              const tglFull = formatToSlashDate(matchedTx.tanggal || '01/08/2026');
              const metodeSumber: 'BANK' | 'TUNAI' =
                matchedTx.metode === 'BANK' ? 'BANK' : 'TUNAI';

              detectedTaxes.forEach((tax, idx) => {
                const detJp = canonicalJenisPajak(tax.jenisPajak, tax.label);
                const alreadyExists = nextPajakRows.some(
                  (r) =>
                    (r.linkedTxId === txId ||
                      (matchedTx.nomorBukti &&
                        r.nomorBukti?.trim() === matchedTx.nomorBukti.trim())) &&
                    r.isTaxRow &&
                    r.penerimaan > 0 &&
                    canonicalJenisPajak(r.jenisPajak, r.uraian) === detJp
                );
                if (alreadyExists || tax.nominal <= 0) return;

                const dummyRow = { jenisPajak: tax.jenisPajak, uraian: '', penerimaan: tax.nominal, pengeluaran: 0 } as PajakRowItem;
                const rebuiltUraian = buildUpdatedLinkedPajakUraian(
                  dummyRow,
                  matchedTx.uraian,
                  matchedTx.penerima || ''
                );
                const isDaerah = detJp === 'PBJT';
                const isPpn = detJp === 'PPN';
                const docKind = isPpn
                  ? 'FAKTUR'
                  : isDaerah
                  ? 'PBJT'
                  : detJp === 'PPH21'
                  ? 'BP21'
                  : 'BPU';

                nextPajakRows = [
                  ...nextPajakRows,
                  {
                    id: `pjk-sync-${txId}-${idx}-${Date.now()}`,
                    linkedTxId: txId,
                    tanggal: tglFull,
                    nomorBukti: matchedTx.nomorBukti || '-',
                    uraian: rebuiltUraian || `Potongan ${tax.label} - ${matchedTx.uraian}`,
                    penerimaan: tax.nominal,
                    pengeluaran: 0,
                    isTaxRow: true,
                    jenisPajak:
                      detJp === 'PPH4'
                        ? 'PPH 4'
                        : detJp === 'PPH22'
                        ? 'PPH 22'
                        : detJp === 'PPH21'
                        ? 'PPH 21'
                        : detJp === 'PPH23'
                        ? 'PPH 23'
                        : isDaerah
                        ? 'Pajak Daerah'
                        : 'PPN',
                    jenisBuktiPajak: isPpn
                      ? 'Faktur Pajak'
                      : isDaerah
                      ? 'Bukti Pungut'
                      : 'Bukti Potong',
                    nomorBuktiPajak: getNextTaxDocNumber(docKind, tglFull, nextPajakRows),
                    statusSetor: 'BELUM',
                    keteranganSetor: 'Belum setor',
                    metodeSumber,
                  },
                ];
              });
            });
          }

          return {
            transactions: nextTransactions,
            pajakRows: syncLinkedTaxMetadataWithTransactions(
              nextTransactions,
              nextPajakRows
            ),
            undoSnapshots,
            redoSnapshots: [],
            isRapikanModalOpen: false,
          };
        }),
      restoreBackupData: (payload: any) => {
        try {
          const data = payload?.data || payload;
          if (!data || !data.profile || !Array.isArray(data.transactions)) {
            return false;
          }
          set((state) => {
            const restoredTxs = data.transactions.map((tx: any) => ({
              ...tx,
              tanggal: formatToSlashDate(tx.tanggal || ''),
            }));
            const rawRestoredPajak =
              Array.isArray(data.pajakRows) && data.pajakRows.length > 0
                ? data.pajakRows.map((r: any) => ({
                    ...r,
                    tanggal: formatToSlashDate(r.tanggal || ''),
                  }))
                : data.transactions.length > 0
                ? generatePajakRowsFromTransactions(restoredTxs)
                : [];
            return {
              undoSnapshots: pushUndoSnapshot(
                state,
                `Sebelum Restore JSON (${data.profile.namaSekolah || 'Backup'})`
              ),
              redoSnapshots: [],
              profile: {
                ...INITIAL_PROFILE,
                ...data.profile,
                tanggalTutupBuku: formatToSlashDate(
                  data.profile.tanggalTutupBuku || INITIAL_PROFILE.tanggalTutupBuku
                ),
              },
              transactions: restoredTxs,
              pajakRows: syncLinkedTaxMetadataWithTransactions(
                restoredTxs,
                rawRestoredPajak
              ),
              bangunanList:
                Array.isArray(data.bangunanList) && data.bangunanList.length > 0
                  ? data.bangunanList
                  : EMPTY_BANGUNAN_LIST,
              selectedBangunanId: data.bangunanList?.[0]?.id || 'bangunan-1',
              absenTukangList:
                Array.isArray(data.absenTukangList) && data.absenTukangList.length > 0
                  ? data.absenTukangList
                  : createEmptyAbsenData(data.profile.namaSekolah || '', ''),
              selectedAbsenWeekId: data.absenTukangList?.[0]?.id || 'absen-minggu-4',
              customBahanList: Array.isArray(data.customBahanList) ? data.customBahanList : [],
              masterBahanList: Array.isArray(data.masterBahanList)
                ? data.masterBahanList
                : INITIAL_MASTER_BAHAN_LIST,
              rabPdfAcuan: data.rabPdfAcuan || null,
              rabBangunanMapping: data.rabBangunanMapping || {},
              hideDaftarBarang: Boolean(data.hideDaftarBarang),
              hideDaftarTukang: Boolean(data.hideDaftarTukang),
              isBlankReset: false,
              isBackupModalOpen: false,
            };
          });
          return true;
        } catch {
          return false;
        }
      },

      setProfile: (updatedProfile) =>
        set((state) => {
          const nextProfile = { ...state.profile, ...updatedProfile };
          if (updatedProfile.tanggalTutupBuku) {
            nextProfile.tanggalTutupBuku = formatToSlashDate(updatedProfile.tanggalTutupBuku);
          }
          return {
            undoSnapshots: pushUndoSnapshot(state, 'Ubah Profil / Kop Laporan'),
            redoSnapshots: [],
            profile: nextProfile,
            // Sync school and signatories to all absen periods
            absenTukangList: state.absenTukangList.map((week) => ({
              ...week,
              namaSekolah: nextProfile.namaSekolah,
              namaKepalaSekolah: nextProfile.namaKepalaSekolah,
              nipKepalaSekolah: nextProfile.nipKepalaSekolah,
              namaBendahara: nextProfile.namaBendahara,
              nipBendahara: nextProfile.nipBendahara,
              namaPelaksana: nextProfile.namaPelaksana || week.namaPelaksana,
            })),
          };
        }),

      setSelectedMonthFilter: (filter) =>
        set({ selectedMonthFilter: filter }),

      setReportingMonth: (bulan, tahun) =>
        set((state) => {
          const bulanUpper = bulan.toUpperCase();
          const bulanLaporan = `${bulanUpper} ${tahun}`;
          const tanggalTutupBuku = getClosingDateForMonth(bulan, tahun);
          return {
            undoSnapshots: pushUndoSnapshot(state, `Ubah Bulan Laporan (${bulan} ${tahun})`),
            redoSnapshots: [],
            profile: {
              ...state.profile,
              bulanLaporan,
              tahunAnggaran: tahun,
              tanggalTutupBuku,
            },
            selectedMonthFilter: bulanLaporan,
          };
        }),

      setPajakRows: (rows) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Ubah Daftar BKU Pajak'),
          redoSnapshots: [],
          pajakRows: rows,
        })),

      addPajakRow: (row) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(
            state,
            `Tambah Baris Pajak (${row.nomorBukti || row.jenisPajak || 'Baru'})`
          ),
          redoSnapshots: [],
          pajakRows: [
            ...state.pajakRows,
            {
              ...row,
              id: `pjk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              tanggal: formatToSlashDate(row.tanggal),
            },
          ],
        })),

      updatePajakRow: (id, updated) =>
        set((state) => {
          const oldRow = state.pajakRows.find((r) => r.id === id);
          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Edit Baris Pajak (${oldRow?.nomorBukti || oldRow?.jenisPajak || id})`
            ),
            redoSnapshots: [],
            pajakRows: state.pajakRows.map((r) =>
              r.id === id
                ? {
                    ...r,
                    ...updated,
                    tanggal:
                      updated.tanggal !== undefined
                        ? formatToSlashDate(updated.tanggal)
                        : r.tanggal,
                  }
                : r
            ),
          };
        }),

      deletePajakRow: (id) =>
        set((state) => {
          const oldRow = state.pajakRows.find((r) => r.id === id);
          let nextRows = state.pajakRows.filter((r) => r.id !== id);

          // Jika user menghapus baris Setor Pajak, kembalikan baris Pungutan pasangannya ke BELUM SETOR
          // agar bisa dihitung ulang otomatis saat transaksi belanjanya diedit.
          if (oldRow && oldRow.pengeluaran > 0 && (oldRow.penerimaan || 0) === 0) {
            const oldJp = canonicalJenisPajak(oldRow.jenisPajak, oldRow.uraian);
            const partnerIdx = nextRows.findIndex((p) => {
              if (p.penerimaan !== oldRow.pengeluaran || (p.pengeluaran || 0) !== 0) return false;
              if (p.isNihilTax) return false;
              if (oldRow.linkedTxId && p.linkedTxId && oldRow.linkedTxId !== p.linkedTxId) {
                return false;
              }
              const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
              if (oldJp && pJp && oldJp !== pJp) return false;
              return true;
            });
            if (partnerIdx >= 0) {
              nextRows = nextRows.map((r, idx) =>
                idx === partnerIdx
                  ? { ...r, statusSetor: 'BELUM' as const, keteranganSetor: 'Belum setor' }
                  : r
              );
            }
          }

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Hapus Baris Pajak (${oldRow?.nomorBukti || oldRow?.jenisPajak || id})`
            ),
            redoSnapshots: [],
            pajakRows: nextRows,
          };
        }),

      movePajakRow: (id, direction) =>
        set((state) => {
          const idx = state.pajakRows.findIndex((r) => r.id === id);
          if (idx === -1) return state;
          const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= state.pajakRows.length) return state;
          const next = [...state.pajakRows];
          const temp = next[idx];
          next[idx] = next[targetIdx];
          next[targetIdx] = temp;
          return {
            undoSnapshots: pushUndoSnapshot(state, 'Geser Urutan Baris Pajak'),
            redoSnapshots: [],
            pajakRows: next,
          };
        }),

      syncPajakFromTransactions: () =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Sinkronisasi Ulang BKU Pajak'),
          redoSnapshots: [],
          pajakRows: generatePajakRowsFromTransactions(state.transactions),
        })),

      cleanUntaxedPajakRows: () =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Bersihkan Baris Non-Pajak'),
          redoSnapshots: [],
          pajakRows: syncLinkedTaxMetadataWithTransactions(
            state.transactions,
            filterOnlyTaxableRows(state.pajakRows)
          ),
        })),

      loadSamplePajakRows: () =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Muat Contoh Resmi Pajak'),
          redoSnapshots: [],
          pajakRows: SAMPLE_IMAGE_PAJAK_ROWS,
        })),

      addTransaction: (newTxData, options) =>
        set((state) => {
          const isSp2d = isTarikTunaiOrSp2d(newTxData);
          const nominal =
            newTxData.penerimaan > 0
              ? newTxData.penerimaan
              : newTxData.pengeluaran > 0
              ? newTxData.pengeluaran
              : 0;

          const normalizedTxData = isSp2d
            ? {
                ...newTxData,
                metode: 'TARIK_TUNAI' as const,
                jenis: 'PENERIMAAN' as const,
                jenisBiaya: undefined,
                penerimaan: nominal,
                pengeluaran: nominal,
              }
            : newTxData;

          const newTx: Transaction = {
            ...normalizedTxData,
            id: `tx-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            createdAt: new Date().toISOString(),
          };

          let currentTxs = [...state.transactions];

          if (options?.shiftSubsequentBku && newTx.nomorBukti) {
            const parsed = parseBkuNumber(newTx.nomorBukti);
            if (parsed) {
              const targetNum = parsed.num;
              const prefix = parsed.prefix || 'KW-';
              const padLength = Math.max(parsed.padLength, 3);

              currentTxs = currentTxs.map((t) => {
                const p = parseBkuNumber(t.nomorBukti || '');
                if (p && p.num >= targetNum) {
                  const nextNum = p.num + 1;
                  const newNo = formatBkuNumber(
                    nextNum,
                    p.prefix || prefix,
                    Math.max(p.padLength, padLength),
                    p.suffix
                  );
                  return { ...t, nomorBukti: newNo };
                }
                return t;
              });
            }
          }

          const allTxs = sortTransactionsChronologically([...currentTxs, newTx]);

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Tambah Transaksi (${newTx.nomorBukti || newTx.uraian.slice(0, 28)})`
            ),
            redoSnapshots: [],
            transactions: allTxs,
            pajakRows: syncLinkedTaxMetadataWithTransactions(allTxs, state.pajakRows),
            isTransactionModalOpen: false,
            transactionToEdit: null,
          };
        }),

      addTransactionWithTaxes: (newTxData, taxRowsToAdd, options) =>
        set((state) => {
          const isSp2d = isTarikTunaiOrSp2d(newTxData);
          const nominal =
            newTxData.penerimaan > 0
              ? newTxData.penerimaan
              : newTxData.pengeluaran > 0
              ? newTxData.pengeluaran
              : 0;

          const normalizedTxData = isSp2d
            ? {
                ...newTxData,
                metode: 'TARIK_TUNAI' as const,
                jenis: 'PENERIMAAN' as const,
                jenisBiaya: undefined,
                penerimaan: nominal,
                pengeluaran: nominal,
              }
            : newTxData;

          const newTxId = `tx-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
          const newTx: Transaction = {
            ...normalizedTxData,
            id: newTxId,
            createdAt: new Date().toISOString(),
          };

          let currentTxs = [...state.transactions];

          if (options?.shiftSubsequentBku && newTx.nomorBukti) {
            const parsed = parseBkuNumber(newTx.nomorBukti);
            if (parsed) {
              const targetNum = parsed.num;
              const prefix = parsed.prefix || 'KW-';
              const padLength = Math.max(parsed.padLength, 3);

              currentTxs = currentTxs.map((t) => {
                const p = parseBkuNumber(t.nomorBukti || '');
                if (p && p.num >= targetNum) {
                  const nextNum = p.num + 1;
                  const newNo = formatBkuNumber(
                    nextNum,
                    p.prefix || prefix,
                    Math.max(p.padLength, padLength),
                    p.suffix
                  );
                  return { ...t, nomorBukti: newNo };
                }
                return t;
              });
            }
          }

          const allTxs = sortTransactionsChronologically([...currentTxs, newTx]);

          const appendedTaxRows: PajakRowItem[] = (taxRowsToAdd || []).map((tr, i) => ({
            ...tr,
            id: `pjk-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`,
            tanggal: formatToSlashDate(tr.tanggal),
            linkedTxId: tr.linkedTxId || newTxId,
            metodeSumber:
              tr.metodeSumber || (normalizedTxData.metode === 'BANK' ? 'BANK' : 'TUNAI'),
          }));

          const mergedPajakRows =
            appendedTaxRows.length > 0
              ? [...state.pajakRows, ...appendedTaxRows]
              : state.pajakRows;

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Tambah Transaksi (${newTx.nomorBukti || newTx.uraian.slice(0, 28)})`
            ),
            redoSnapshots: [],
            transactions: allTxs,
            pajakRows: syncLinkedTaxMetadataWithTransactions(allTxs, mergedPajakRows),
            isTransactionModalOpen: false,
            transactionToEdit: null,
          };
        }),

      markTaxRowAsPaid: (pajakRowId, { tanggalSetor, nomorBuktiSetor, nomorNtpn }) =>
        set((state) => {
          const workingRows = materializeAutoMonthsForTaxIds(
            state.pajakRows,
            state.transactions,
            [pajakRowId]
          );
          const sourceRow = workingRows.find((r) => r.id === pajakRowId);

          if (!sourceRow || sourceRow.penerimaan <= 0) return state;

          const rawCleanDate = formatToSlashDate(tanggalSetor);
          const sourceIso = indonesianDateToIso(sourceRow.tanggal || '');
          const setorIso = indonesianDateToIso(rawCleanDate);
          const cleanDate =
            sourceIso && setorIso && setorIso < sourceIso
              ? formatToSlashDate(sourceRow.tanggal)
              : rawCleanDate;
          const jpCanonical = canonicalJenisPajak(sourceRow.jenisPajak, sourceRow.uraian);
          const isDaerah =
            jpCanonical === 'PBJT' ||
            sourceRow.uraian.toLowerCase().includes('pbjt') ||
            sourceRow.uraian.toLowerCase().includes('pajak daerah') ||
            nomorBuktiSetor.toUpperCase().startsWith('BPD');

          // Susun uraian setor format Dinas dari uraian pungutan/potongan
          let setorUraian = sourceRow.uraian
            .replace(/^pungutan\s+/i, 'Setor ')
            .replace(/^potongan\s+/i, 'Setor ')
            .replace(/^diterima\s+/i, 'Setor ')
            .replace(/\s*\(memiliki SKA\)/i, '')
            .replace(/\s*\(non-SKA\)/i, '')
            .replace(/\s*\(5%\s*x\s*50%[^)]*\)/i, '')
            .replace(/\s*11%\s*(?:x\s*Rp[\d.]+\s*)?/i, ' ')
            .replace(/\s*\(1,5%\)\s*/i, ' ')
            .replace(/\s*1,5%\s*(?:x\s*Rp[\d.]+\s*)?/i, ' ')
            .replace(/\s*3,5%\s*(?:x\s*Rp[\d.]+\s*)?/i, ' ')
            .replace(/\s*4%\s*(?:x\s*Rp[\d.]+\s*)?/i, ' ')
            .replace(/\s{2,}/g, ' ')
            .trim();

          if (!/^setor\s/i.test(setorUraian)) {
            setorUraian = `Setor ${setorUraian}`;
          }

          const isSetorCandidate = (s: PajakRowItem) =>
            s.pengeluaran > 0 &&
            (s.penerimaan || 0) === 0 &&
            (s.isTaxRow !== false || /^(disetor|dibayarkan|setor)/i.test((s.uraian || '').trim()));

          const consumedSetorIds = new Set<string>();
          workingRows.forEach((p) => {
            if (p.id === pajakRowId || p.penerimaan <= 0 || p.isNihilTax || p.statusSetor === 'BELUM') {
              return;
            }
            const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
            const pMk = getMonthKeyFromTanggal(p.tanggal);
            const pair =
              workingRows.find((s) => {
                if (s.id === p.id || consumedSetorIds.has(s.id) || !isSetorCandidate(s)) return false;
                if (s.pengeluaran !== p.penerimaan) return false;
                const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
                if (pJp && sJp && pJp !== sJp) return false;
                return Boolean(p.linkedTxId && s.linkedTxId && p.linkedTxId === s.linkedTxId);
              }) ||
              workingRows.find((s) => {
                if (s.id === p.id || consumedSetorIds.has(s.id) || !isSetorCandidate(s)) return false;
                if (s.pengeluaran !== p.penerimaan) return false;
                const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
                if (pJp && sJp && pJp !== sJp) return false;
                const sMk = getMonthKeyFromTanggal(s.tanggal);
                if (pMk && sMk && pMk !== sMk) return false;
                return !p.linkedTxId || !s.linkedTxId;
              });
            if (pair) consumedSetorIds.add(pair.id);
          });

          const sourceMk = getMonthKeyFromTanggal(sourceRow.tanggal);
          const cleanDateMk = getMonthKeyFromTanggal(cleanDate);
          const existingSetorPair = workingRows.find((s) => {
            if (s.id === pajakRowId || consumedSetorIds.has(s.id) || !isSetorCandidate(s)) return false;
            if (s.pengeluaran !== sourceRow.penerimaan) return false;
            const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
            if (jpCanonical && sJp && jpCanonical !== sJp) return false;
            if (sourceRow.linkedTxId && s.linkedTxId) {
              return sourceRow.linkedTxId === s.linkedTxId;
            }
            if (sourceRow.statusSetor === 'BELUM') return false;
            const sMk = getMonthKeyFromTanggal(s.tanggal);
            if (sourceMk && sMk && sourceMk !== sMk) return false;
            return !sourceRow.linkedTxId || !s.linkedTxId;
          });

          const resolvedNoBukti = nomorBuktiSetor.trim() || (isDaerah ? 'BPD-001' : 'BPN-001');
          const resolvedJenisBukti = isDaerah ? ('NTPD' as const) : ('NTPN' as const);
          const resolvedNtpn = nomorNtpn.trim() || '-';

          if (existingSetorPair) {
            const nextRows = workingRows.map((r) => {
              if (r.id === pajakRowId) {
                return {
                  ...r,
                  statusSetor: 'SUDAH' as const,
                  keteranganSetor: undefined,
                };
              }
              if (r.id === existingSetorPair.id) {
                return {
                  ...r,
                  tanggal: cleanDate || r.tanggal,
                  nomorBukti: resolvedNoBukti,
                  jenisBuktiPajak: resolvedJenisBukti,
                  nomorBuktiPajak: resolvedNtpn,
                  statusSetor: 'SUDAH' as const,
                  isTaxRow: true,
                };
              }
              return r;
            });
            return {
              undoSnapshots: pushUndoSnapshot(
                state,
                `Setor Pajak (${sourceRow.nomorBukti || sourceRow.jenisPajak || 'Pajak'})`
              ),
              redoSnapshots: [],
              pajakRows: nextRows,
            };
          }

          const setorRow: PajakRowItem = {
            id: `pjk-setor-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            tanggal: cleanDate,
            nomorBukti: resolvedNoBukti,
            uraian: setorUraian,
            penerimaan: 0,
            pengeluaran: sourceRow.penerimaan,
            isTaxRow: true,
            jenisPajak: sourceRow.jenisPajak,
            jenisBuktiPajak: resolvedJenisBukti,
            nomorBuktiPajak: resolvedNtpn,
            statusSetor: 'SUDAH',
            linkedTxId: sourceRow.linkedTxId,
            metodeSumber: sourceRow.metodeSumber,
          };

          const isSameMonth = !sourceMk || !cleanDateMk || sourceMk === cleanDateMk;
          const nextRows: PajakRowItem[] = [];
          workingRows.forEach((r) => {
            if (r.id === pajakRowId) {
              nextRows.push({
                ...r,
                statusSetor: 'SUDAH' as const,
                keteranganSetor: undefined,
              });
              if (isSameMonth) {
                nextRows.push(setorRow);
              }
            } else {
              nextRows.push(r);
            }
          });
          if (!isSameMonth) {
            nextRows.push(setorRow);
          }

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Setor Pajak (${sourceRow.nomorBukti || sourceRow.jenisPajak || 'Pajak'})`
            ),
            redoSnapshots: [],
            pajakRows: nextRows,
          };
        }),

      markTaxRowAsUnpaid: (pajakRowId) =>
        set((state) => {
          const workingRows = materializeAutoMonthsForTaxIds(
            state.pajakRows,
            state.transactions,
            [pajakRowId]
          );
          const targetRow = workingRows.find((r) => r.id === pajakRowId);

          if (!targetRow) return state;

          // Jika user klik baris Setor/Pengeluaran, cari baris Pungutan pasangannya lalu hapus baris setornya
          if (targetRow.pengeluaran > 0 && targetRow.penerimaan === 0) {
            const jp1 = canonicalJenisPajak(targetRow.jenisPajak, targetRow.uraian);
            const partnerIdx = workingRows.findIndex((r) => {
              if (r.id === targetRow!.id || r.penerimaan !== targetRow!.pengeluaran) return false;
              if (targetRow!.linkedTxId && r.linkedTxId && targetRow!.linkedTxId !== r.linkedTxId) return false;
              const jp2 = canonicalJenisPajak(r.jenisPajak, r.uraian);
              if (jp1 && jp2 && jp1 !== jp2) return false;
              return true;
            });

            const nextRows = workingRows
              .filter((r) => r.id !== targetRow!.id)
              .map((r) =>
                partnerIdx >= 0 && r.id === workingRows[partnerIdx].id
                  ? {
                      ...r,
                      statusSetor: 'BELUM' as const,
                      keteranganSetor: 'Belum setor',
                    }
                  : r
              );
            return {
              undoSnapshots: pushUndoSnapshot(
                state,
                `Batalkan Setor Pajak (${targetRow.nomorBukti || targetRow.jenisPajak || 'Pajak'})`
              ),
              redoSnapshots: [],
              pajakRows: nextRows,
            };
          }

          // User klik baris Pungutan/Penerimaan -> tandai BELUM dan hapus 1 baris setor pasangannya (jika ada)
          if (targetRow.penerimaan > 0 && !targetRow.isNihilTax) {
            const targetIdx = workingRows.findIndex((r) => r.id === targetRow!.id);
            const targetJp = canonicalJenisPajak(targetRow.jenisPajak, targetRow.uraian);

            // Cari kandidat baris setor setelah/di mana saja dalam list
            const matchSetorIdx = (startFrom: number) =>
              workingRows.findIndex((s, idx) => {
                if (idx < startFrom) return false;
                if (s.id === targetRow!.id) return false;
                if (s.pengeluaran !== targetRow!.penerimaan || s.penerimaan !== 0) return false;
                const isSetorLike =
                  s.isTaxRow !== false &&
                  (s.isTaxRow || /^(disetor|dibayarkan|setor)/i.test((s.uraian || '').trim()));
                if (!isSetorLike) return false;
                if (targetRow!.linkedTxId && s.linkedTxId && targetRow!.linkedTxId !== s.linkedTxId) {
                  return false;
                }
                const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
                if (targetJp && sJp && targetJp !== sJp) return false;
                return true;
              });

            let setorIdx = matchSetorIdx(targetIdx + 1);
            if (setorIdx === -1) {
              setorIdx = matchSetorIdx(0);
            }

            const nextRows = workingRows
              .filter((_, idx) => idx !== setorIdx)
              .map((r) =>
                r.id === targetRow!.id
                  ? {
                      ...r,
                      statusSetor: 'BELUM' as const,
                      keteranganSetor: 'Belum setor',
                    }
                  : r
              );

            return {
              undoSnapshots: pushUndoSnapshot(
                state,
                `Batalkan Setor Pajak (${targetRow.nomorBukti || targetRow.jenisPajak || 'Pajak'})`
              ),
              redoSnapshots: [],
              pajakRows: nextRows,
            };
          }

          return state;
        }),

      markMultipleTaxRowsStatus: (pajakRowIds, targetStatus, options) =>
        set((state) => {
          if (!pajakRowIds || pajakRowIds.length === 0) return state;
          const workingRows = materializeAutoMonthsForTaxIds(
            state.pajakRows,
            state.transactions,
            pajakRowIds
          );

          if (targetStatus === 'BELUM') {
            const idSet = new Set(pajakRowIds);
            const rowsToRemoveIds = new Set<string>();
            const rowsToMarkBelumIds = new Set<string>();

            workingRows.forEach((r, idx) => {
              if (!idSet.has(r.id)) return;
              if (r.pengeluaran > 0 && r.penerimaan === 0) {
                rowsToRemoveIds.add(r.id);
                const jp1 = canonicalJenisPajak(r.jenisPajak, r.uraian);
                const partner = workingRows.find((p) => {
                  if (p.penerimaan !== r.pengeluaran) return false;
                  if (r.linkedTxId && p.linkedTxId && r.linkedTxId !== p.linkedTxId) return false;
                  const jp2 = canonicalJenisPajak(p.jenisPajak, p.uraian);
                  if (jp1 && jp2 && jp1 !== jp2) return false;
                  return true;
                });
                if (partner) rowsToMarkBelumIds.add(partner.id);
              } else if (r.penerimaan > 0 && !r.isNihilTax) {
                rowsToMarkBelumIds.add(r.id);
                const rJp = canonicalJenisPajak(r.jenisPajak, r.uraian);
                const findPair = (startFrom: number) =>
                  workingRows.find((s, sIdx) => {
                    if (sIdx < startFrom || rowsToRemoveIds.has(s.id) || s.id === r.id) return false;
                    if (s.pengeluaran !== r.penerimaan || s.penerimaan !== 0) return false;
                    if (r.linkedTxId && s.linkedTxId && r.linkedTxId !== s.linkedTxId) return false;
                    const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
                    if (rJp && sJp && rJp !== sJp) return false;
                    return (
                      s.isTaxRow !== false &&
                      (s.isTaxRow || /^(disetor|dibayarkan|setor)/i.test((s.uraian || '').trim()))
                    );
                  });
                const pair = findPair(idx + 1) || findPair(0);
                if (pair) rowsToRemoveIds.add(pair.id);
              }
            });

            return {
              undoSnapshots: pushUndoSnapshot(
                state,
                `Tandai Belum Setor (${pajakRowIds.length} pajak)`
              ),
              redoSnapshots: [],
              pajakRows: workingRows
                .filter((r) => !rowsToRemoveIds.has(r.id))
                .map((r) =>
                  rowsToMarkBelumIds.has(r.id)
                    ? { ...r, statusSetor: 'BELUM' as const, keteranganSetor: 'Belum setor' }
                    : r
                ),
            };
          }

          // targetStatus === 'SUDAH'
          const idSet = new Set(pajakRowIds);
          const cleanDateOverride = options?.tanggalSetor
            ? formatToSlashDate(options.tanggalSetor)
            : undefined;
          let bpnOffset = 0;
          let bpdOffset = 0;
          const allCreatedSetorRows: PajakRowItem[] = [];
          const crossMonthAppendedSetorRows: PajakRowItem[] = [];
          const consumedSetorIds = new Set<string>();

          const isSetorCandidate = (s: PajakRowItem) =>
            s.pengeluaran > 0 &&
            (s.penerimaan || 0) === 0 &&
            (s.isTaxRow !== false || /^(disetor|dibayarkan|setor)/i.test((s.uraian || '').trim()));

          const matchExistingSetor = (
            p: PajakRowItem,
            requireSameMonthIfUnlinked: boolean
          ): PajakRowItem | undefined => {
            const pJp = canonicalJenisPajak(p.jenisPajak, p.uraian);
            const pMk = getMonthKeyFromTanggal(p.tanggal);

            // Prioritas 1: linkedTxId cocok persis (sama bulan atau lintas bulan)
            if (p.linkedTxId) {
              const linkedMatch = workingRows.find((s) => {
                if (s.id === p.id || consumedSetorIds.has(s.id) || !isSetorCandidate(s)) return false;
                if (s.pengeluaran !== p.penerimaan) return false;
                const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
                if (pJp && sJp && pJp !== sJp) return false;
                return s.linkedTxId === p.linkedTxId;
              });
              if (linkedMatch) return linkedMatch;
            }

            // Prioritas 2: data lama/manual tanpa linkedTxId di salah satu sisi (hanya untuk yang tidak berstatus BELUM)
            if (p.statusSetor !== 'BELUM') {
              return workingRows.find((s) => {
                if (s.id === p.id || consumedSetorIds.has(s.id) || !isSetorCandidate(s)) return false;
                if (s.pengeluaran !== p.penerimaan) return false;
                const sJp = canonicalJenisPajak(s.jenisPajak, s.uraian);
                if (pJp && sJp && pJp !== sJp) return false;
                if (p.linkedTxId && s.linkedTxId && p.linkedTxId !== s.linkedTxId) return false;
                if (requireSameMonthIfUnlinked) {
                  const sMk = getMonthKeyFromTanggal(s.tanggal);
                  if (pMk && sMk && pMk !== sMk) return false;
                }
                return !p.linkedTxId || !s.linkedTxId;
              });
            }

            return undefined;
          };

          // 1. Reservasi pasangan Setor milik Pungutan SUDAH yang tidak ikut dipilih
          // agar tidak terjadi salah klaim 1 baris Setor untuk 2 baris Pungutan berbeda.
          workingRows.forEach((p) => {
            if (idSet.has(p.id) || p.penerimaan <= 0 || p.isNihilTax || p.statusSetor === 'BELUM') {
              return;
            }
            const existing = matchExistingSetor(p, true);
            if (existing) consumedSetorIds.add(existing.id);
          });

          const nextRows: PajakRowItem[] = [];
          workingRows.forEach((r) => {
            if (!idSet.has(r.id) || r.penerimaan <= 0 || r.isNihilTax) {
              nextRows.push(r);
              return;
            }

            const existingPair = matchExistingSetor(r, true);
            const updatedPungutan: PajakRowItem = {
              ...r,
              statusSetor: 'SUDAH' as const,
              keteranganSetor: undefined,
            };
            nextRows.push(updatedPungutan);

            if (existingPair) {
              consumedSetorIds.add(existingPair.id);
              return;
            }

            const sourceSlash = formatToSlashDate(r.tanggal);
            const sourceIso = indonesianDateToIso(sourceSlash);
            const overrideIso = cleanDateOverride ? indonesianDateToIso(cleanDateOverride) : '';
            const tglSetor =
              cleanDateOverride && overrideIso && (!sourceIso || overrideIso >= sourceIso)
                ? cleanDateOverride
                : sourceSlash;
            const rJp = canonicalJenisPajak(r.jenisPajak, r.uraian);
            const isDaerah =
              rJp === 'PBJT' ||
              r.uraian.toLowerCase().includes('pbjt') ||
              r.uraian.toLowerCase().includes('pajak daerah');
            const noBukti = isDaerah
              ? getNextDinasBuktiNumber(
                  'BPD',
                  tglSetor,
                  state.transactions,
                  [...workingRows, ...allCreatedSetorRows],
                  bpdOffset++
                )
              : getNextDinasBuktiNumber(
                  'BPN',
                  tglSetor,
                  state.transactions,
                  [...workingRows, ...allCreatedSetorRows],
                  bpnOffset++
                );

            let setorUraian = r.uraian
              .replace(/^pungutan\s+/i, 'Setor ')
              .replace(/^potongan\s+/i, 'Setor ')
              .replace(/^diterima\s+/i, 'Setor ')
              .replace(/\s*\(memiliki SKA\)/i, '')
              .replace(/\s*\(non-SKA\)/i, '')
              .replace(/\s*\(5%\s*x\s*50%[^)]*\)/i, '')
              .replace(/\s{2,}/g, ' ')
              .trim();
            if (!/^setor\s/i.test(setorUraian)) {
              setorUraian = `Setor ${setorUraian}`;
            }

            const newSetorRow: PajakRowItem = {
              id: `pjk-setor-${Date.now()}-${allCreatedSetorRows.length}-${Math.random().toString(36).substring(2, 6)}`,
              tanggal: tglSetor,
              nomorBukti: noBukti,
              uraian: setorUraian,
              penerimaan: 0,
              pengeluaran: r.penerimaan,
              isTaxRow: true,
              jenisPajak: r.jenisPajak,
              jenisBuktiPajak: isDaerah ? 'NTPD' : 'NTPN',
              nomorBuktiPajak: '-',
              statusSetor: 'SUDAH',
              linkedTxId: r.linkedTxId,
              metodeSumber: r.metodeSumber,
            };

            allCreatedSetorRows.push(newSetorRow);
            consumedSetorIds.add(newSetorRow.id);

            const rMk = getMonthKeyFromTanggal(r.tanggal);
            const setorMk = getMonthKeyFromTanggal(tglSetor);
            if (!rMk || !setorMk || rMk === setorMk) {
              // Sisipkan tepat di bawah Pungutan pasangannya pada bulan yang sama
              nextRows.push(newSetorRow);
            } else {
              crossMonthAppendedSetorRows.push(newSetorRow);
            }
          });

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Tandai Sudah Setor (${pajakRowIds.length} pajak)`
            ),
            redoSnapshots: [],
            pajakRows: [...nextRows, ...crossMonthAppendedSetorRows],
          };
        }),

      updateTransaction: (id, updatedData, options) =>
        set((state) => {
          const isSp2d = isTarikTunaiOrSp2d(updatedData);
          const nominal =
            (updatedData.penerimaan !== undefined ? updatedData.penerimaan : 0) > 0
              ? updatedData.penerimaan!
              : (updatedData.pengeluaran !== undefined ? updatedData.pengeluaran! : 0);

          const normalizedUpdate = isSp2d
            ? {
                ...updatedData,
                metode: 'TARIK_TUNAI' as const,
                jenis: 'PENERIMAAN' as const,
                jenisBiaya: undefined,
                penerimaan: nominal,
                pengeluaran: nominal,
              }
            : updatedData;

          let currentTxs = [...state.transactions];

          if (options?.shiftSubsequentBku && updatedData.nomorBukti) {
            const parsed = parseBkuNumber(updatedData.nomorBukti);
            if (parsed) {
              const targetNum = parsed.num;
              const prefix = parsed.prefix || 'KW-';
              const padLength = Math.max(parsed.padLength, 3);

              currentTxs = currentTxs.map((t) => {
                if (t.id === id) return t;
                const p = parseBkuNumber(t.nomorBukti || '');
                if (p && p.num >= targetNum) {
                  const nextNum = p.num + 1;
                  const newNo = formatBkuNumber(
                    nextNum,
                    p.prefix || prefix,
                    Math.max(p.padLength, padLength),
                    p.suffix
                  );
                  return { ...t, nomorBukti: newNo };
                }
                return t;
              });
            }
          }

          const updatedList = currentTxs.map((tx) =>
            tx.id === id ? { ...tx, ...normalizedUpdate } : tx
          );

          const allTxs = sortTransactionsChronologically(updatedList);
          const targetOld = state.transactions.find((tx) => tx.id === id);
          const targetNew = allTxs.find((tx) => tx.id === id);

          let nextPajakRows = state.pajakRows;
          let hasPaidTaxNominalWarning = false;
          if (targetNew && state.pajakRows.length > 0) {
            const newSourceMethod: 'BANK' | 'TUNAI' =
              targetNew.metode === 'BANK' ? 'BANK' : 'TUNAI';
            const nominalChanged =
              (targetOld?.pengeluaran || 0) !== (targetNew.pengeluaran || 0);
            const uraianOrTokoChanged =
              (targetOld?.uraian || '') !== (targetNew.uraian || '') ||
              (targetOld?.penerima || '') !== (targetNew.penerima || '');
            const subItemsChanged =
              JSON.stringify(targetOld?.subItems || []) !==
              JSON.stringify(targetNew.subItems || []);
            const detectedTaxes =
              nominalChanged || uraianOrTokoChanged || subItemsChanged
                ? detectTaxForTransaction(targetNew)
                : [];

            const rowsToDropIds = new Set<string>();
            nextPajakRows = state.pajakRows
              .map((p) => {
                const isLinked = p.linkedTxId
                  ? p.linkedTxId === id
                  : Boolean(targetOld?.nomorBukti) &&
                    Boolean(p.nomorBukti) &&
                    p.nomorBukti?.trim() === targetOld?.nomorBukti?.trim();
                if (!isLinked) return p;

                let updatedP: PajakRowItem = {
                  ...p,
                  metodeSumber: newSourceMethod,
                };

                // Untuk pungutan pajak yang masih BELUM disetor (atau baris setornya sudah dihapus/dibatalkan),
                // ikut sesuaikan/hapus pajaknya jika nominal, rincian item, atau jenis transaksi induk berubah.
                const hasSetor =
                  p.statusSetor === 'SUDAH' && hasActiveSetorPartnerForPungutan(p, state.pajakRows);
                if (
                  nominalChanged &&
                  !p.isNihilTax &&
                  p.penerimaan > 0 &&
                  p.pengeluaran === 0 &&
                  hasSetor
                ) {
                  hasPaidTaxNominalWarning = true;
                }
                if (
                  (nominalChanged || uraianOrTokoChanged || subItemsChanged) &&
                  !p.isNihilTax &&
                  p.penerimaan > 0 &&
                  p.pengeluaran === 0 &&
                  !hasSetor
                ) {
                  const newTaxNominal = matchDetectedTaxNominal(updatedP, detectedTaxes);
                  if (newTaxNominal !== null && newTaxNominal > 0) {
                    const penerimaOutOfSync =
                      Boolean(targetNew.penerima?.trim()) &&
                      !updatedP.uraian.toLowerCase().includes(targetNew.penerima!.trim().toLowerCase());
                    if (uraianOrTokoChanged || penerimaOutOfSync) {
                      updatedP = {
                        ...updatedP,
                        uraian: buildUpdatedLinkedPajakUraian(
                          updatedP,
                          targetNew.uraian,
                          targetNew.penerima || ''
                        ),
                      };
                    }
                    updatedP = {
                      ...updatedP,
                      penerimaan: newTaxNominal,
                      statusSetor: 'BELUM',
                      keteranganSetor: 'Belum setor',
                    };
                    return updatedP;
                  } else {
                    rowsToDropIds.add(p.id);
                    return updatedP;
                  }
                }

                if (uraianOrTokoChanged && !p.isNihilTax) {
                  updatedP = {
                    ...updatedP,
                    uraian: buildUpdatedLinkedPajakUraian(
                      updatedP,
                      targetNew.uraian,
                      targetNew.penerima || ''
                    ),
                  };
                }

                return updatedP;
              })
              .filter((p) => !rowsToDropIds.has(p.id));

            // Jika setelah edit (nominal / item bertambah) transaksi jadi wajib pajak tapi belum punya baris pungutan di BKU Pajak, tambahkan otomatis
            if (
              (nominalChanged || subItemsChanged) &&
              targetNew.jenis === 'PENGELUARAN' &&
              targetNew.metode !== 'TARIK_TUNAI' &&
              detectedTaxes.length > 0
            ) {
              const existingLinkedTaxKeys = new Set(
                nextPajakRows
                  .filter(
                    (p) =>
                      p.linkedTxId === id &&
                      p.isTaxRow &&
                      !p.isNihilTax &&
                      p.penerimaan > 0 &&
                      p.pengeluaran === 0
                  )
                  .map((p) => canonicalJenisPajak(p.jenisPajak, p.uraian))
              );
              const tglSlash = formatToSlashDate(targetNew.tanggal || '');
              const missingRows: PajakRowItem[] = [];
              detectedTaxes.forEach((tax, idx) => {
                const jpKey = canonicalJenisPajak(tax.jenisPajak, tax.label);
                if (!existingLinkedTaxKeys.has(jpKey) && tax.nominal > 0) {
                  const isDaerah = tax.jenisPajak.toLowerCase().includes('daerah');
                  const tokoPart = targetNew.penerima?.trim()
                    ? ` - ${targetNew.penerima.trim()}`
                    : '';
                  missingRows.push({
                    id: `pjk-tax-in-${targetNew.id}-${Date.now()}-${idx}`,
                    tanggal: tglSlash,
                    nomorBukti: targetNew.nomorBukti || '-',
                    uraian: `Pungutan ${tax.label} atas ${targetNew.uraian}${tokoPart}`,
                    penerimaan: tax.nominal,
                    pengeluaran: 0,
                    isTaxRow: true,
                    jenisPajak: tax.jenisPajak,
                    jenisBuktiPajak:
                      tax.jenisPajak === 'PPN'
                        ? 'Faktur Pajak'
                        : isDaerah
                        ? 'Bukti Pungut'
                        : 'Bukti Potong',
                    statusSetor: 'BELUM',
                    keteranganSetor: 'Belum setor',
                    linkedTxId: targetNew.id,
                    metodeSumber: newSourceMethod,
                  });
                }
              });
              if (missingRows.length > 0) {
                nextPajakRows = [...nextPajakRows, ...missingRows];
              }
            }
          }

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Edit Transaksi (${targetOld?.nomorBukti || id})`
            ),
            redoSnapshots: [],
            transactions: allTxs,
            pajakRows: syncLinkedTaxMetadataWithTransactions(allTxs, nextPajakRows),
            isTransactionModalOpen: false,
            transactionToEdit: null,
            toast: hasPaidTaxNominalWarning
              ? {
                  id: `toast-${Date.now()}`,
                  type: 'warning',
                  title: 'Nominal Berubah, Cek Pajak Sudah Setor',
                  message:
                    'Pajak pada transaksi ini berstatus Sudah Setor sehingga nilainya dikunci agar NTPN tetap valid. Buka Pemeriksa LPJ / BKU Pajak bila perlu menghitung ulang selisih setor.',
                }
              : state.toast,
          };
        }),

      deleteTransaction: (id) =>
        set((state) => {
          const target = state.transactions.find((tx) => tx.id === id);
          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Hapus Transaksi (${target?.nomorBukti || id})`
            ),
            redoSnapshots: [],
            transactions: state.transactions.filter((tx) => tx.id !== id),
            pajakRows: state.pajakRows.filter((r) => r.linkedTxId !== id),
            selectedTransactionIdForKwitansi:
              state.selectedTransactionIdForKwitansi === id
                ? state.transactions.find((tx) => tx.id !== id)?.id || null
                : state.selectedTransactionIdForKwitansi,
          };
        }),

      deleteMultipleTransactions: (ids) =>
        set((state) => {
          const idSet = new Set(ids);
          const remaining = state.transactions.filter((tx) => !idSet.has(tx.id));
          const nextSelectedKwitansi = idSet.has(state.selectedTransactionIdForKwitansi || '')
            ? remaining.find((tx) => tx.pengeluaran > 0)?.id || null
            : state.selectedTransactionIdForKwitansi;

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Hapus Massal (${ids.length} transaksi)`
            ),
            redoSnapshots: [],
            transactions: remaining,
            pajakRows: state.pajakRows.filter((r) => !r.linkedTxId || !idSet.has(r.linkedTxId)),
            selectedTransactionIdForKwitansi: nextSelectedKwitansi,
          };
        }),

      moveTransaction: (id, direction, swapNomorBukti = true) =>
        set((state) => {
          const currentIndex = state.transactions.findIndex((t) => t.id === id);
          if (currentIndex === -1) return state;

          const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
          if (targetIndex < 0 || targetIndex >= state.transactions.length) {
            return state;
          }

          const currentTx = state.transactions[currentIndex];
          const targetTx = state.transactions[targetIndex];
          const newTransactions = [...state.transactions];

          if (swapNomorBukti) {
            const tempNo = currentTx.nomorBukti;
            const targetNo = targetTx.nomorBukti;
            const tempTanggal = currentTx.tanggal;
            const targetTanggal = targetTx.tanggal;
            const shouldSwapDate = tempTanggal !== targetTanggal;

            newTransactions[currentIndex] = {
              ...targetTx,
              nomorBukti: tempNo,
              tanggal: shouldSwapDate ? tempTanggal : targetTx.tanggal,
            };
            newTransactions[targetIndex] = {
              ...currentTx,
              nomorBukti: targetNo,
              tanggal: shouldSwapDate ? targetTanggal : currentTx.tanggal,
            };
          } else {
            newTransactions[currentIndex] = targetTx;
            newTransactions[targetIndex] = currentTx;
          }

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Geser Urutan (${currentTx.nomorBukti || id})`
            ),
            redoSnapshots: [],
            transactions: newTransactions,
            pajakRows: syncLinkedTaxMetadataWithTransactions(
              newTransactions,
              state.pajakRows
            ),
          };
        }),

      swapTransactionNomorBukti: (idA, idB, options) =>
        set((state) => {
          const idxA = state.transactions.findIndex((t) => t.id === idA);
          const idxB = state.transactions.findIndex((t) => t.id === idB);
          if (idxA === -1 || idxB === -1) return state;

          const txA = state.transactions[idxA];
          const txB = state.transactions[idxB];
          const swapDates = options?.swapDates ?? false;
          const swapPositions = options?.swapPositions ?? true;

          const newTxA = {
            ...txA,
            nomorBukti: txB.nomorBukti,
            tanggal: swapDates ? txB.tanggal : txA.tanggal,
          };
          const newTxB = {
            ...txB,
            nomorBukti: txA.nomorBukti,
            tanggal: swapDates ? txA.tanggal : txB.tanggal,
          };

          const newTransactions = [...state.transactions];

          if (swapPositions) {
            newTransactions[idxA] = newTxB;
            newTransactions[idxB] = newTxA;
          } else {
            newTransactions[idxA] = newTxA;
            newTransactions[idxB] = newTxB;
          }

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Tukar No. Bukti (${txA.nomorBukti || idA} ↔ ${txB.nomorBukti || idB})`
            ),
            redoSnapshots: [],
            transactions: newTransactions,
            pajakRows: syncLinkedTaxMetadataWithTransactions(
              newTransactions,
              state.pajakRows
            ),
          };
        }),

      insertAndShiftBku: ({
        targetTxId,
        newNomorBukti,
        shiftSubsequent = true,
        sortChronologically = true,
        autoHarmonizeDate = false,
      }) =>
        set((state) => {
          const targetTx = state.transactions.find((t) => t.id === targetTxId);
          if (!targetTx) return state;

          const parsed = parseBkuNumber(newNomorBukti);
          if (!parsed) {
            const updated = state.transactions.map((t) =>
              t.id === targetTxId ? { ...t, nomorBukti: newNomorBukti } : t
            );
            const finalTxs = sortChronologically
              ? sortTransactionsChronologically(updated)
              : updated;
            return {
              undoSnapshots: pushUndoSnapshot(
                state,
                `Sisipkan / Ubah No. Bukti (${newNomorBukti})`
              ),
              redoSnapshots: [],
              transactions: finalTxs,
              pajakRows: syncLinkedTaxMetadataWithTransactions(
                finalTxs,
                state.pajakRows
              ),
            };
          }

          const targetNum = parsed.num;
          const prefix = parsed.prefix || 'KW-';
          const padLength = Math.max(parsed.padLength, 2);
          const suffix = parsed.suffix || '';
          const formattedTargetNo = formatBkuNumber(targetNum, prefix, padLength, suffix);
          const isJuknisPrefix = /^[A-Za-z0-9]+-\d{2}-$/.test(prefix);

          let updatedList = state.transactions.map((t) => {
            if (t.id === targetTxId) {
              return { ...t, nomorBukti: formattedTargetNo };
            }
            if (shiftSubsequent) {
              const p = parseBkuNumber(t.nomorBukti || '');
              if (
                p &&
                p.num >= targetNum &&
                (!isJuknisPrefix || (p.prefix || '').toUpperCase() === prefix.toUpperCase())
              ) {
                const nextNum = p.num + 1;
                const nextNo = formatBkuNumber(
                  nextNum,
                  p.prefix || prefix,
                  Math.max(p.padLength, padLength),
                  p.suffix
                );
                return { ...t, nomorBukti: nextNo };
              }
            }
            return t;
          });

          if (autoHarmonizeDate) {
            const harmonizedDate = getHarmonizedDateForBku(
              state.transactions.filter((t) => t.id !== targetTxId),
              targetNum,
              targetTx.tanggal
            );
            updatedList = updatedList.map((t) =>
              t.id === targetTxId ? { ...t, tanggal: harmonizedDate } : t
            );
          }

          if (sortChronologically) {
            updatedList = sortTransactionsChronologically(updatedList);
          }

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Sisipkan & Geser BKU (${formattedTargetNo})`
            ),
            redoSnapshots: [],
            transactions: updatedList,
            pajakRows: syncLinkedTaxMetadataWithTransactions(
              updatedList,
              state.pajakRows
            ),
          };
        }),

      harmonizeAllBkuDates: () =>
        set((state) => {
          // Sort by BKU sequence
          const sorted = sortTransactionsChronologically(state.transactions);
          let lastIso = '0000-00-00';
          let lastDateStr = '';

          const harmonized = sorted.map((tx) => {
            const parsed = parseBkuNumber(tx.nomorBukti || '');
            if (!parsed) {
              const currentIso = indonesianDateToIso(tx.tanggal) || '9999-99-99';
              if (currentIso > lastIso) {
                lastIso = currentIso;
                lastDateStr = tx.tanggal;
              }
              return tx;
            }

            const currentIso = indonesianDateToIso(tx.tanggal) || '9999-99-99';
            // If current date is backwards compared to preceding BKU in the sequence,
            // harmonize forward so dates never regress!
            if (currentIso < lastIso && lastDateStr) {
              return { ...tx, tanggal: lastDateStr };
            }

            lastIso = currentIso;
            lastDateStr = tx.tanggal;
            return tx;
          });

          const nextTxs = sortTransactionsChronologically(harmonized);

          return {
            undoSnapshots: pushUndoSnapshot(state, 'Selaraskan Tanggal BKU'),
            redoSnapshots: [],
            transactions: nextTxs,
            pajakRows: syncLinkedTaxMetadataWithTransactions(
              nextTxs,
              state.pajakRows
            ),
          };
        }),

      renumberBku: (params) =>
        set((state) => {
          const mode = params?.mode || 'juknis';
          const monthKey = params?.monthKey || 'ALL';
          // Pastikan linkedTxId baris pajak lama sudah tertaut sebelum nomor bukti transaksi diubah
          const preSyncedPajak = syncLinkedTaxMetadataWithTransactions(
            state.transactions,
            state.pajakRows
          );

          if (mode === 'juknis') {
            const includeNonExpenses =
              params?.includeNonExpenses !== undefined
                ? params.includeNonExpenses
                : params?.onlyExpenses !== undefined
                  ? !params.onlyExpenses
                  : true;
            const includeTaxSetor = params?.includeTaxSetor !== false;

            const plan = buildJuknisRenumberPlan(state.transactions, preSyncedPajak, {
              monthKey,
              includeNonExpenses,
              includeTaxSetor,
            });

            const newTransactions = sortTransactionsChronologically(
              state.transactions.map((tx) => {
                const mapped = plan.txMap.get(tx.id);
                return mapped ? { ...tx, nomorBukti: mapped } : tx;
              })
            );

            const updatedPajakBase = preSyncedPajak.map((p) => {
              const mappedSetor = plan.taxSetorMap.get(p.id);
              return mappedSetor ? { ...p, nomorBukti: mappedSetor } : p;
            });

            return {
              undoSnapshots: pushUndoSnapshot(
                state,
                'Urutkan Ulang Nomor Bukti (Format Juknis)'
              ),
              redoSnapshots: [],
              transactions: newTransactions,
              pajakRows: syncLinkedTaxMetadataWithTransactions(
                newTransactions,
                updatedPajakBase
              ),
            };
          }

          const prefix = params?.prefix !== undefined ? params.prefix : 'KW-';
          const startNumber = params?.startNumber !== undefined ? params.startNumber : 1;
          const padDigits = params?.padDigits !== undefined ? params.padDigits : 3;
          const onlyExpenses = params?.onlyExpenses !== false;

          let counter = startNumber;
          const sorted = sortTransactionsChronologically(state.transactions);
          const updatedMap = new Map<string, string>();

          sorted.forEach((tx) => {
            if (monthKey && monthKey !== 'ALL') {
              const my = extractMonthAndYear(tx.tanggal);
              const monthName = my?.month || 'Agustus';
              const year = my?.year || 2026;
              const monthIdx = BULAN_LIST.findIndex((m) => m.toLowerCase() === monthName.toLowerCase());
              const padMonth = String(monthIdx >= 0 ? monthIdx + 1 : 8).padStart(2, '0');
              const txMonthKey = `${year}-${padMonth}`;
              if (txMonthKey !== monthKey) return;
            }

            const isExpense = tx.pengeluaran > 0 && tx.metode !== 'TARIK_TUNAI';
            const hasExistingNo = Boolean(tx.nomorBukti && tx.nomorBukti.trim().length > 0);

            if ((onlyExpenses && isExpense) || (!onlyExpenses && hasExistingNo)) {
              const numStr = String(counter).padStart(padDigits, '0');
              const newNo = `${prefix}${numStr}`;
              updatedMap.set(tx.id, newNo);
              counter++;
            }
          });

          const newTransactions = sortTransactionsChronologically(
            state.transactions.map((tx) => {
              if (updatedMap.has(tx.id)) {
                return { ...tx, nomorBukti: updatedMap.get(tx.id)! };
              }
              return tx;
            })
          );

          return {
            undoSnapshots: pushUndoSnapshot(state, 'Urutkan Ulang Nomor Bukti'),
            redoSnapshots: [],
            transactions: newTransactions,
            pajakRows: syncLinkedTaxMetadataWithTransactions(
              newTransactions,
              preSyncedPajak
            ),
          };
        }),

      openSwapRenumberModal: (txIdA, txIdB, defaultTab) =>
        set({
          isSwapRenumberModalOpen: true,
          swapRenumberInitialTxIds:
            txIdA && txIdB ? [txIdA, txIdB] : txIdA ? [txIdA, ''] : null,
          swapRenumberDefaultTab: defaultTab || (txIdA && !txIdB ? 'shift' : txIdA && txIdB ? 'swap' : 'shift'),
        }),

      closeSwapRenumberModal: () =>
        set({
          isSwapRenumberModalOpen: false,
          swapRenumberInitialTxIds: null,
        }),

      setActiveTab: (tab) =>
        set((state) => {
          if (tab === 'daftar-barang') {
            return {
              activeTab: 'daftar-barang',
              activeSubTabDaftarBarang: 'bahan',
              hideDaftarBarang: false,
            };
          }
          if (tab === 'daftar-tukang') {
            return {
              activeTab: 'daftar-tukang',
              activeSubTabDaftarBarang: 'tukang',
              hideDaftarTukang: false,
            };
          }
          return { activeTab: tab };
        }),

      setSelectedTransactionForKwitansi: (id) =>
        set({ selectedTransactionIdForKwitansi: id }),

      openTransactionModal: (tx, preset) =>
        set({
          isTransactionModalOpen: true,
          transactionToEdit: tx || null,
          modalPreset: preset || null,
        }),

      closeTransactionModal: () =>
        set({
          isTransactionModalOpen: false,
          transactionToEdit: null,
          modalPreset: null,
        }),

      openNotaModal: (tx) =>
        set({
          isNotaDetailModalOpen: true,
          selectedTransactionForNotaModal: tx,
        }),

      closeNotaModal: () =>
        set({
          isNotaDetailModalOpen: false,
          selectedTransactionForNotaModal: null,
        }),

      openProfileModal: () => set({ isProfileModalOpen: true }),
      closeProfileModal: () => set({ isProfileModalOpen: false }),

      openPrintModal: (docTitle) =>
        set((state) => ({
          isPrintModalOpen: true,
          printModalDocTitle:
            docTitle ||
            (state.activeTab === 'bku'
              ? 'Buku Kas Umum (BKU)'
              : state.activeTab === 'bku-tunai'
              ? 'Buku Kas Tunai (BKU Tunai)'
              : state.activeTab === 'bk-bank'
              ? 'Buku Kas Bank (BK Bank)'
              : state.activeTab === 'bku-pajak'
              ? 'Buku Pembantu Pajak (BKU Pajak)'
              : state.activeTab === 'kwitansi'
              ? 'Kwitansi Pengeluaran'
              : state.activeTab === 'daftar-tukang'
              ? 'Absen Harian Tukang'
              : state.activeTab === 'daftar-barang'
              ? state.activeSubTabDaftarBarang === 'bahan'
                ? 'Daftar Bahan Material'
                : 'Absen Harian Tukang'
              : 'Laporan Pertanggungjawaban DAK Fisik'),
        })),

      closePrintModal: () => set({ isPrintModalOpen: false }),

      showToast: (toastData) =>
        set({
          toast: {
            ...toastData,
            id: `toast-${Date.now()}`,
          },
        }),

      clearToast: () => set({ toast: null }),

      toggleTampilkanTarikTunaiDiBku: () =>
        set((state) => {
          const nextVal = !state.profile.tampilkanTarikTunaiDiBku;
          return {
            undoSnapshots: pushUndoSnapshot(state, 'Ubah Tampilan Tarik Tunai BKU'),
            redoSnapshots: [],
            profile: {
              ...state.profile,
              tampilkanTarikTunaiDiBku: nextVal,
            },
            toast: {
              id: `toast-${Date.now()}`,
              type: 'info',
              title: nextVal ? 'Tarik Tunai Ditampilkan di BKU' : 'Tarik Tunai Disembunyikan',
              message: nextVal
                ? 'Transaksi Tarik Tunai kini DITAMPILKAN di Buku Kas Umum (BKU).'
                : 'Transaksi Tarik Tunai dinonaktifkan dari BKU Umum (Standar Resmi LPJ).',
            },
          };
        }),

      resetToInitialData: () => {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.removeItem('lpj_custom_jenis_pajak_v1');
          }
        } catch {
          // ignore storage access errors
        }
        set(() => ({
          isBlankReset: true,
          undoSnapshots: [],
          redoSnapshots: [],
          profile: { ...EMPTY_PROFILE },
          transactions: [],
          pajakRows: [],
          activeTab: 'dashboard',
          selectedTransactionIdForKwitansi: null,
          selectedMonthFilter: 'ALL',
          bangunanList: EMPTY_BANGUNAN_LIST.map((b) => ({ ...b })),
          selectedBangunanId: 'bangunan-1',
          absenTukangList: createEmptyAbsenData(EMPTY_PROFILE.namaSekolah, ''),
          selectedAbsenWeekId: 'absen-minggu-4',
          customBahanList: [],
          masterBahanList: [],
          rabPdfAcuan: null,
          rabBangunanMapping: {},
          hideDaftarBarang: false,
          hideDaftarTukang: false,
          toast: {
            id: `toast-${Date.now()}`,
            type: 'success',
            title: 'Semua Data Berhasil Dihapus',
            message:
              'Seluruh transaksi, BKU pajak, daftar tukang, riwayat undo, dan identitas sekolah telah dikosongkan total. Aplikasi siap digunakan dari awal atau dibagikan.',
          },
        }));
      },

      // Reducer Bangunan Proyek
      setSelectedBangunanId: (id) =>
        set((state) => {
          let updatedAbsenList = [...state.absenTukangList];
          let weeksForBangunan = updatedAbsenList.filter(
            (w) => (w.bangunanId || 'bangunan-1') === id
          );
          if (weeksForBangunan.length === 0) {
            const b = state.bangunanList.find((item) => item.id === id);
            let defaultWorkers: PekerjaTukang[] = state.isBlankReset
              ? []
              : DEFAULT_WORKERS_BANGUNAN_1;
            if (!state.isBlankReset) {
              if (id === 'bangunan-2') defaultWorkers = DEFAULT_WORKERS_BANGUNAN_2;
              else if (id === 'bangunan-3') defaultWorkers = DEFAULT_WORKERS_BANGUNAN_3;
            }
            const generated = createDefaultWeeksForBangunan(id, b?.nama || 'Pekerjaan Bangunan', defaultWorkers);
            updatedAbsenList = [...updatedAbsenList, ...generated];
            weeksForBangunan = generated;
          }

          // Pertahankan nomor periode yang sedang dibuka saat berpindah bangunan
          const currentWeek = state.absenTukangList.find((w) => w.id === state.selectedAbsenWeekId);
          const currentPeriodNum = currentWeek?.periodeKe || currentWeek?.mingguKe || 1;
          const matchingPeriodWeek = weeksForBangunan.find(
            (w) => (w.periodeKe || w.mingguKe || 1) === currentPeriodNum
          );

          return {
            selectedBangunanId: id,
            absenTukangList: updatedAbsenList,
            selectedAbsenWeekId: matchingPeriodWeek?.id || weeksForBangunan[0]?.id || state.selectedAbsenWeekId,
          };
        }),

      addBangunan: (nama, keterangan, lokasi, copyWorkersFromBangunanId) => {
        let newId = '';
        set((state) => {
          const count = state.bangunanList.length + 1;
          newId = `bangunan-${Date.now()}`;
          const newBangunan: BangunanProyek = {
            id: newId,
            nama: nama.trim(),
            kode: `BG-${String(count).padStart(2, '0')}`,
            keterangan: keterangan?.trim() || `Pekerjaan ${nama.trim()}`,
            lokasi:
              lokasi?.trim() ||
              `${state.profile.alamat || ''}, ${state.profile.kabupaten || ''}`,
            createdAt: new Date().toISOString(),
          };

          // Ambil daftar pekerja tukang dari donor atau default (kecuali dalam mode blank reset)
          let donorWorkers: PekerjaTukang[] = [];
          if (copyWorkersFromBangunanId) {
            const donorWeek = state.absenTukangList.find(
              (w) => (w.bangunanId || 'bangunan-1') === copyWorkersFromBangunanId
            );
            if (donorWeek && donorWeek.pekerja && donorWeek.pekerja.length > 0) {
              donorWorkers = donorWeek.pekerja;
            }
          }
          if (donorWorkers.length === 0 && !state.isBlankReset) {
            donorWorkers = DEFAULT_WORKERS_BANGUNAN_2;
          }

          const clonedPekerja: PekerjaTukang[] = donorWorkers.map((p, idx) => ({
            ...p,
            id: `pkr-${newId}-${idx + 1}-${Date.now()}`,
            hariKerja: {
              m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
              m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
            },
            paraf: `${idx + 1}`,
          }));

          const allWeeks = createDefaultWeeksForBangunan(newId, newBangunan.nama, clonedPekerja);

          return {
            undoSnapshots: pushUndoSnapshot(state, `Tambah Bangunan (${newBangunan.nama})`),
            redoSnapshots: [],
            bangunanList: [...state.bangunanList, newBangunan],
            selectedBangunanId: newId,
            absenTukangList: [...state.absenTukangList, ...allWeeks],
            selectedAbsenWeekId: allWeeks[0]?.id || `absen-${newId}-p1`,
          };
        });
        return newId;
      },

      updateBangunan: (id, updates) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Ubah Data Bangunan'),
          redoSnapshots: [],
          bangunanList: state.bangunanList.map((b) =>
            b.id === id ? { ...b, ...updates } : b
          ),
          absenTukangList: state.absenTukangList.map((w) => {
            if ((w.bangunanId || 'bangunan-1') !== id) return w;
            return {
              ...w,
              proyek: updates.nama !== undefined ? updates.nama : w.proyek,
              lokasi:
                updates.lokasi !== undefined
                  ? updates.lokasi || w.lokasi
                  : w.lokasi,
            };
          }),
        })),

      deleteBangunan: (id) =>
        set((state) => {
          if (state.bangunanList.length <= 1) {
            return state;
          }
          const remaining = state.bangunanList.filter((b) => b.id !== id);
          const nextSelectedId = remaining[0].id;
          const nextWeeks = state.absenTukangList.filter(
            (w) => (w.bangunanId || 'bangunan-1') === nextSelectedId
          );
          return {
            undoSnapshots: pushUndoSnapshot(state, 'Hapus Bangunan'),
            redoSnapshots: [],
            bangunanList: remaining,
            selectedBangunanId: nextSelectedId,
            absenTukangList: state.absenTukangList.filter(
              (w) => (w.bangunanId || 'bangunan-1') !== id
            ),
            selectedAbsenWeekId: nextWeeks[0]?.id || state.selectedAbsenWeekId,
          };
        }),

      // Reducers Daftar Barang / Belanja & Absen Tukang
      setActiveSubTabDaftarBarang: (subTab) =>
        set({
          activeSubTabDaftarBarang: subTab,
          activeTab: subTab === 'tukang' ? 'daftar-tukang' : 'daftar-barang',
          ...(subTab === 'tukang' ? { hideDaftarTukang: false } : { hideDaftarBarang: false }),
        }),

      setHideDaftarBarang: (hidden) =>
        set((state) => {
          const isViewingBarang =
            state.activeTab === 'daftar-barang' && state.activeSubTabDaftarBarang === 'bahan';
          return {
            hideDaftarBarang: hidden,
            activeTab: hidden && (state.activeTab === 'daftar-barang' || isViewingBarang)
              ? 'dashboard'
              : state.activeTab,
            toast: hidden
              ? {
                  id: `toast-${Date.now()}`,
                  type: 'info',
                  title: 'Daftar Barang Disembunyikan',
                  message:
                    'Menu Daftar Barang/Belanja disembunyikan dari daftar utama. Klik "Tampilkan" pada bagian Menu Tersembunyi di sidebar kiri untuk memunculkannya kembali.',
                }
              : {
                  id: `toast-${Date.now()}`,
                  type: 'success',
                  title: 'Daftar Barang Ditampilkan',
                  message: 'Menu Daftar Barang/Belanja telah ditampilkan kembali di sidebar kiri.',
                },
          };
        }),

      setHideDaftarTukang: (hidden) =>
        set((state) => {
          const isViewingTukang =
            state.activeTab === 'daftar-tukang' ||
            (state.activeTab === 'daftar-barang' && state.activeSubTabDaftarBarang === 'tukang');
          return {
            hideDaftarTukang: hidden,
            activeTab: hidden && isViewingTukang ? 'dashboard' : state.activeTab,
            toast: hidden
              ? {
                  id: `toast-${Date.now()}`,
                  type: 'info',
                  title: 'Daftar Tukang Disembunyikan',
                  message:
                    'Menu Daftar Tukang disembunyikan dari daftar utama. Klik "Tampilkan" pada bagian Menu Tersembunyi di sidebar kiri untuk memunculkannya kembali.',
                }
              : {
                  id: `toast-${Date.now()}`,
                  type: 'success',
                  title: 'Daftar Tukang Ditampilkan',
                  message: 'Menu Daftar Tukang telah ditampilkan kembali di sidebar kiri.',
                },
          };
        }),

      toggleHideDaftarBarang: () => {
        const nextHidden = !useLpjStore.getState().hideDaftarBarang;
        useLpjStore.getState().setHideDaftarBarang(nextHidden);
      },

      toggleHideDaftarTukang: () => {
        const nextHidden = !useLpjStore.getState().hideDaftarTukang;
        useLpjStore.getState().setHideDaftarTukang(nextHidden);
      },

      setSelectedAbsenWeekId: (id) =>
        set({ selectedAbsenWeekId: id }),

      setFormatRekapTukang: (fmt) =>
        set({ formatRekapTukang: fmt }),

      setSelectedSubWeek: (subWeek) =>
        set({ selectedSubWeek: subWeek }),

      toggleHariLibur: (absenId, day) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Ubah Hari Libur Tukang'),
          redoSnapshots: [],
          absenTukangList: state.absenTukangList.map((week) => {
            if (week.id !== absenId) return week;
            const currentLibur = week.hariLibur || [];
            const isLibur = currentLibur.includes(day);
            const nextLibur = isLibur
              ? currentLibur.filter((d) => d !== day)
              : [...currentLibur, day];
            return {
              ...week,
              hariLibur: nextLibur,
            };
          }),
        })),

      setAllWorkersDayAttendance: (absenId, day, val) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Ubah Absensi Massal Tukang'),
          redoSnapshots: [],
          absenTukangList: state.absenTukangList.map((week) => {
            if (week.id !== absenId) return week;
            return {
              ...week,
              pekerja: week.pekerja.map((p) => ({
                ...p,
                hariKerja: {
                  ...p.hariKerja,
                  [day]: val,
                },
              })),
            };
          }),
        })),

      updateAbsenMingguanHeader: (id, updated) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Ubah Header Absen Tukang'),
          redoSnapshots: [],
          absenTukangList: state.absenTukangList.map((week) =>
            week.id === id ? { ...week, ...updated } : week
          ),
        })),

      updatePekerjaAttendance: (absenId, pekerjaId, day, val) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Ubah Absen Harian Tukang'),
          redoSnapshots: [],
          absenTukangList: state.absenTukangList.map((week) => {
            if (week.id !== absenId) return week;
            return {
              ...week,
              pekerja: week.pekerja.map((p) => {
                if (p.id !== pekerjaId) return p;
                return {
                  ...p,
                  hariKerja: {
                    ...p.hariKerja,
                    [day]: val,
                  },
                };
              }),
            };
          }),
        })),

      setWorkerTotalHariKerja: (absenId, pekerjaId, totalDays, subWeek = 1) =>
        set((state) => {
          const clamped = Math.max(0, Math.min(7, totalDays));
          return {
            undoSnapshots: pushUndoSnapshot(state, 'Ubah Total Hari Kerja Tukang'),
            redoSnapshots: [],
            absenTukangList: state.absenTukangList.map((week) => {
              if (week.id !== absenId) return week;
              return {
                ...week,
                pekerja: week.pekerja.map((p) => {
                  if (p.id !== pekerjaId) return p;
                  const nextHariKerja = { ...p.hariKerja };
                  const prefix = subWeek === 2 ? 'm2_' : 'm1_';
                  let rem = clamped;
                  for (let i = 1; i <= 7; i++) {
                    const key = `${prefix}${i}` as keyof HariKerjaRecord;
                    if (rem >= 1) {
                      nextHariKerja[key] = 1;
                      rem -= 1;
                    } else if (rem >= 0.5) {
                      nextHariKerja[key] = 0.5;
                      rem = 0;
                    } else {
                      nextHariKerja[key] = 0;
                    }
                  }
                  if (subWeek === 1) {
                    nextHariKerja.senin = nextHariKerja.m1_1 || 0;
                    nextHariKerja.selasa = nextHariKerja.m1_2 || 0;
                    nextHariKerja.rabu = nextHariKerja.m1_3 || 0;
                    nextHariKerja.kamis = nextHariKerja.m1_4 || 0;
                    nextHariKerja.jumat = nextHariKerja.m1_5 || 0;
                    nextHariKerja.sabtu = nextHariKerja.m1_6 || 0;
                    nextHariKerja.minggu = nextHariKerja.m1_7 || 0;
                  }
                  return {
                    ...p,
                    hariKerja: nextHariKerja,
                  };
                }),
              };
            }),
          };
        }),

      addPekerjaToAbsen: (
        absenId,
        kategori,
        nama,
        upahHarian,
        tenagaKerja,
        kodeMtp,
        tempatTinggal
      ) =>
        set((state) => {
          const currentWeek = state.absenTukangList.find((w) => w.id === absenId);
          const targetBangunanId = currentWeek?.bangunanId || state.selectedBangunanId || 'bangunan-1';
          const nextIndex = (currentWeek?.pekerja.length || 0) + 1;
          const cleanName = (nama.trim() || `Pekerja ${nextIndex}`).toUpperCase();
          const baseId = `pkr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          let resolvedTenagaKerja = tenagaKerja || kategori;
          let resolvedKategori = kategori;
          let resolvedMtp: 'K' | 'T' | 'P' = (kodeMtp as any) === 'M' ? 'K' : (kodeMtp as any) || getKodeMtp({ kategori, tenagaKerja: resolvedTenagaKerja });
          if ((resolvedTenagaKerja || '').toLowerCase().includes('mandor') || (resolvedKategori || '').toLowerCase().includes('mandor')) {
            resolvedTenagaKerja = 'Kepala Tukang';
            resolvedKategori = 'Kepala Tukang';
            resolvedMtp = 'K';
          }

          // Tambahkan ke SEMUA periode pada bangunan yang sama agar seragam
          return {
            undoSnapshots: pushUndoSnapshot(state, `Tambah Tukang (${cleanName})`),
            redoSnapshots: [],
            absenTukangList: state.absenTukangList.map((week) => {
              if ((week.bangunanId || 'bangunan-1') !== targetBangunanId) return week;

              const existingWorker = week.pekerja.find(
                (p) => p.nama.toUpperCase() === cleanName
              );
              if (existingWorker) return week;

              const newPekerja: PekerjaTukang = {
                id: `${baseId}-p${week.periodeKe || week.mingguKe || 1}`,
                kategori: resolvedKategori,
                tenagaKerja: resolvedTenagaKerja,
                kodeMtp: resolvedMtp,
                tempatTinggal: tempatTinggal || 'dalam_desa',
                nama: cleanName,
                hariKerja: {
                  m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
                  m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
                  senin: 1, selasa: 1, rabu: 1, kamis: 1, jumat: 1, sabtu: 1, minggu: 0,
                },
                upahHarian,
                paraf: '',
              };

              return {
                ...week,
                pekerja: sortWorkersByRoleHierarchy([...week.pekerja, newPekerja]),
              };
            }),
          };
        }),

      updatePekerjaInfo: (absenId, pekerjaId, updated) =>
        set((state) => {
          const currentWeek = state.absenTukangList.find((w) => w.id === absenId);
          const targetBangunanId = currentWeek?.bangunanId || state.selectedBangunanId || 'bangunan-1';
          const targetWorker = currentWeek?.pekerja.find((p) => p.id === pekerjaId);
          const oldName = targetWorker?.nama.toUpperCase();

          return {
            undoSnapshots: pushUndoSnapshot(state, `Ubah Info Tukang (${targetWorker?.nama || pekerjaId})`),
            redoSnapshots: [],
            absenTukangList: state.absenTukangList.map((week) => {
              if ((week.bangunanId || 'bangunan-1') !== targetBangunanId) return week;
              return {
                ...week,
                pekerja: sortWorkersByRoleHierarchy(
                  week.pekerja.map((p) => {
                    if (p.id === pekerjaId || (oldName && p.nama.toUpperCase() === oldName)) {
                      return { ...p, ...updated };
                    }
                    return p;
                  })
                ),
              };
            }),
          };
        }),

      deletePekerjaFromAbsen: (absenId, pekerjaId) =>
        set((state) => {
          const currentWeek = state.absenTukangList.find((w) => w.id === absenId);
          const targetBangunanId = currentWeek?.bangunanId || state.selectedBangunanId || 'bangunan-1';
          const targetWorker = currentWeek?.pekerja.find((p) => p.id === pekerjaId);
          const oldName = targetWorker?.nama.toUpperCase();

          return {
            undoSnapshots: pushUndoSnapshot(state, `Hapus Tukang (${targetWorker?.nama || pekerjaId})`),
            redoSnapshots: [],
            absenTukangList: state.absenTukangList.map((week) => {
              if ((week.bangunanId || 'bangunan-1') !== targetBangunanId) return week;
              return {
                ...week,
                pekerja: week.pekerja.filter(
                  (p) => p.id !== pekerjaId && (!oldName || p.nama.toUpperCase() !== oldName)
                ),
              };
            }),
          };
        }),

      updateWorkerGlobally: (oldName, updated) =>
        set((state) => {
          const oldUpper = oldName.trim().toUpperCase();
          const newNameClean = updated.nama.trim().toUpperCase();
          return {
            undoSnapshots: pushUndoSnapshot(state, `Ubah Data Tukang (${oldUpper})`),
            redoSnapshots: [],
            absenTukangList: state.absenTukangList.map((week) => ({
              ...week,
              pekerja: sortWorkersByRoleHierarchy(
                week.pekerja.map((p) => {
                  if (p.nama.trim().toUpperCase() === oldUpper) {
                    return {
                      ...p,
                      nama: newNameClean,
                      upahHarian: updated.upahHarian,
                      tenagaKerja: updated.tenagaKerja,
                      kategori: updated.tenagaKerja,
                      kodeMtp: updated.kodeMtp,
                      tempatTinggal: updated.tempatTinggal,
                    };
                  }
                  return p;
                })
              ),
            })),
          };
        }),

      deleteWorkersGlobally: (workerNames) =>
        set((state) => {
          const targets = new Set(workerNames.map((n) => n.trim().toUpperCase()));
          return {
            undoSnapshots: pushUndoSnapshot(state, `Hapus ${workerNames.length} Tukang`),
            redoSnapshots: [],
            absenTukangList: state.absenTukangList.map((week) => ({
              ...week,
              pekerja: week.pekerja.filter(
                (p) => !targets.has(p.nama.trim().toUpperCase())
              ),
            })),
          };
        }),

      batchUpdateWorkersWage: (workerNames, newWage) =>
        set((state) => {
          const targets = new Set(workerNames.map((n) => n.trim().toUpperCase()));
          return {
            undoSnapshots: pushUndoSnapshot(state, `Ubah Upah ${workerNames.length} Tukang`),
            redoSnapshots: [],
            absenTukangList: state.absenTukangList.map((week) => ({
              ...week,
              pekerja: week.pekerja.map((p) => {
                if (targets.has(p.nama.trim().toUpperCase())) {
                  return { ...p, upahHarian: newWage };
                }
                return p;
              }),
            })),
          };
        }),

      batchUpdateWorkersProperties: (workerNames, updates) =>
        set((state) => {
          const targets = new Set(workerNames.map((n) => n.trim().toUpperCase()));
          return {
            undoSnapshots: pushUndoSnapshot(state, `Ubah Data ${workerNames.length} Tukang`),
            redoSnapshots: [],
            absenTukangList: state.absenTukangList.map((week) => ({
              ...week,
              pekerja: sortWorkersByRoleHierarchy(
                week.pekerja.map((p) => {
                  if (targets.has(p.nama.trim().toUpperCase())) {
                    return {
                      ...p,
                      ...(updates.upahHarian !== undefined ? { upahHarian: updates.upahHarian } : {}),
                      ...(updates.kodeMtp !== undefined ? { kodeMtp: updates.kodeMtp } : {}),
                      ...(updates.tenagaKerja !== undefined ? { tenagaKerja: updates.tenagaKerja, kategori: updates.tenagaKerja } : {}),
                      ...(updates.tempatTinggal !== undefined ? { tempatTinggal: updates.tempatTinggal } : {}),
                    };
                  }
                  return p;
                })
              ),
            })),
          };
        }),

      reorderAllWorkersByRole: () =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Urutkan Posisi Tukang'),
          redoSnapshots: [],
          absenTukangList: state.absenTukangList.map((week) => ({
            ...week,
            pekerja: sortWorkersByRoleHierarchy(week.pekerja || []),
          })),
        })),

      syncDakFisikSchedule: () =>
        set((state) => {
          let updatedList: AbsenMingguanTukang[] = [];

          for (const b of state.bangunanList) {
            const existingWeeks = state.absenTukangList.filter(
              (w) => (w.bangunanId || 'bangunan-1') === b.id
            );
            // Ambil daftar pekerja terakhir dari bangunan ini jika ada
            const latestWeek = existingWeeks[0];
            const baseWorkers =
              latestWeek?.pekerja && latestWeek.pekerja.length > 0
                ? latestWeek.pekerja
                : b.id === 'bangunan-2'
                ? DEFAULT_WORKERS_BANGUNAN_2
                : b.id === 'bangunan-3'
                ? DEFAULT_WORKERS_BANGUNAN_3
                : DEFAULT_WORKERS_BANGUNAN_1;

            const all10 = createDefaultWeeksForBangunan(b.id, b.nama, baseWorkers);

            // Pertahankan absensi/kehadiran yang mungkin sudah diisi oleh pengguna
            const merged = all10.map((schedWeek) => {
              const matched = existingWeeks.find(
                (w) => (w.periodeKe || w.mingguKe || 1) === (schedWeek.periodeKe || 1)
              );
              if (matched) {
                return {
                  ...matched,
                  bangunanId: b.id,
                  proyek: b.nama,
                  periodeKe: schedWeek.periodeKe,
                  mingguKe: schedWeek.periodeKe,
                  hariTanggal: schedWeek.hariTanggal, // Update ke tanggal 2026 yang benar!
                  pekerja: sortWorkersByRoleHierarchy(
                    baseWorkers.map((bw) => {
                      const foundInMatched = matched.pekerja.find(
                        (p) => p.nama.toUpperCase() === bw.nama.toUpperCase()
                      );
                      return foundInMatched || bw;
                    })
                  ),
                };
              }
              return schedWeek;
            });

            updatedList.push(...merged);
          }

          return {
            undoSnapshots: pushUndoSnapshot(state, 'Sinkron Jadwal DAK Fisik'),
            redoSnapshots: [],
            absenTukangList: updatedList,
          };
        }),

      regeneratePeriodsFromStartDate: (params) => {
        const schedules = generateCustomPeriodSchedules({
          startDate: params.startDate,
          endDate: params.endDate,
          jumlahPeriode: params.jumlahPeriode,
        });
        if (schedules.length === 0) return 0;

        set((state) => {
          const targetIds = new Set(
            params.scope === 'all'
              ? state.bangunanList.map((b) => b.id)
              : [params.targetBangunanId || state.selectedBangunanId || 'bangunan-1']
          );

          const untouchedWeeks = state.absenTukangList.filter(
            (w) => !targetIds.has(w.bangunanId || 'bangunan-1')
          );

          const regeneratedWeeks: AbsenMingguanTukang[] = [];
          const keptIds = new Set<string>(untouchedWeeks.map((w) => w.id));
          let firstTargetPeriodeId: string | null = null;

          for (const b of state.bangunanList) {
            if (!targetIds.has(b.id)) continue;

            const existingWeeks = state.absenTukangList
              .filter((w) => (w.bangunanId || 'bangunan-1') === b.id)
              .slice()
              .sort(
                (a, b2) =>
                  (a.periodeKe || a.mingguKe || 0) - (b2.periodeKe || b2.mingguKe || 0)
              );

            const latestWeek = existingWeeks[0];
            const baseWorkers: PekerjaTukang[] =
              latestWeek?.pekerja && latestWeek.pekerja.length > 0
                ? latestWeek.pekerja
                : state.isBlankReset
                ? []
                : b.id === 'bangunan-2'
                ? DEFAULT_WORKERS_BANGUNAN_2
                : b.id === 'bangunan-3'
                ? DEFAULT_WORKERS_BANGUNAN_3
                : DEFAULT_WORKERS_BANGUNAN_1;

            for (const sched of schedules) {
              const matched = existingWeeks.find(
                (w) => (w.periodeKe || w.mingguKe || 1) === sched.periodeKe
              );
              let id =
                matched?.id ||
                (b.id === 'bangunan-1' && sched.periodeKe === 1
                  ? 'absen-minggu-4'
                  : b.id === 'bangunan-1' && sched.periodeKe === 2
                  ? 'absen-minggu-2'
                  : `absen-${b.id}-p${sched.periodeKe}`);

              if (keptIds.has(id)) {
                id = `absen-${b.id}-p${sched.periodeKe}-${Date.now()}`;
              }
              keptIds.add(id);

              if (!firstTargetPeriodeId && b.id === (params.targetBangunanId || state.selectedBangunanId || b.id)) {
                firstTargetPeriodeId = id;
              }

              if (matched) {
                regeneratedWeeks.push({
                  ...matched,
                  id,
                  bangunanId: b.id,
                  proyek: b.nama,
                  lokasi: b.lokasi || matched.lokasi || '',
                  periodeKe: sched.periodeKe,
                  mingguKe: sched.periodeKe,
                  hariTanggal: sched.hariTanggal,
                  pekerja: sortWorkersByRoleHierarchy(matched.pekerja || baseWorkers),
                });
              } else {
                regeneratedWeeks.push({
                  id,
                  bangunanId: b.id,
                  proyek: b.nama,
                  namaSekolah: state.profile.namaSekolah || '',
                  lokasi: b.lokasi || '',
                  periodeKe: sched.periodeKe,
                  mingguKe: sched.periodeKe,
                  hariTanggal: sched.hariTanggal,
                  hariLibur: ['m1_7', 'm2_7'],
                  pekerja: sortWorkersByRoleHierarchy(
                    baseWorkers.map((p, idx) => ({
                      ...p,
                      id: `${p.id}-p${sched.periodeKe}-${idx + 1}`,
                      hariKerja: { ...p.hariKerja },
                    }))
                  ),
                });
              }
            }
          }

          const finalAbsenList = [...untouchedWeeks, ...regeneratedWeeks];
          const selectedStillExists = finalAbsenList.some(
            (w) => w.id === state.selectedAbsenWeekId
          );

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Atur Tanggal Periode (${params.startDate})`
            ),
            redoSnapshots: [],
            absenTukangList: finalAbsenList,
            selectedAbsenWeekId: selectedStillExists
              ? state.selectedAbsenWeekId
              : firstTargetPeriodeId || finalAbsenList[0]?.id || state.selectedAbsenWeekId,
          };
        });

        return schedules.length;
      },

      addNewAbsenWeek: (weekNum, tanggal, targetBangunanId) =>
        set((state) => {
          const activeBangunanId =
            targetBangunanId || state.selectedBangunanId || 'bangunan-1';
          const activeBangunan =
            state.bangunanList.find((b) => b.id === activeBangunanId) ||
            state.bangunanList[0];
          const newId = `absen-${activeBangunanId}-p${weekNum}-${Date.now()}`;

          // Ambil pekerja dari periode sebelumnya di bangunan yang sama, atau fallback
          const weeksInBangunan = state.absenTukangList
            .filter((w) => (w.bangunanId || 'bangunan-1') === activeBangunanId)
            .slice()
            .sort(
              (a, b) =>
                (a.periodeKe || a.mingguKe || 0) - (b.periodeKe || b.mingguKe || 0)
            );
          const lastWeek =
            weeksInBangunan[weeksInBangunan.length - 1] || weeksInBangunan[0];
          const basePekerja =
            lastWeek?.pekerja || DEFAULT_ABSEN_MINGGU_4.pekerja;

          const clonedPekerja: PekerjaTukang[] = sortWorkersByRoleHierarchy(
            basePekerja.map((p, idx) => ({
              ...p,
              id: `pkr-p${weekNum}-${idx + 1}-${Date.now()}`,
              hariKerja: {
                m1_1: 1, m1_2: 1, m1_3: 1, m1_4: 1, m1_5: 1, m1_6: 1, m1_7: 0,
                m2_1: 1, m2_2: 1, m2_3: 1, m2_4: 1, m2_5: 1, m2_6: 1, m2_7: 0,
                senin: 1, selasa: 1, rabu: 1, kamis: 1, jumat: 1, sabtu: 1, minggu: 0,
              },
              paraf: '',
            }))
          );

          const mggStart = (weekNum - 1) * 2 + 1;
          const mggEnd = weekNum * 2;
          const nextRangeFromPrev = lastWeek?.hariTanggal
            ? computeNextPeriodRangeAfter(lastWeek.hariTanggal)
            : null;
          const matchedSched = DAK_FISIK_PERIODS_2026.find(
            (s) => s.periodeKe === weekNum
          );

          const newWeek: AbsenMingguanTukang = {
            id: newId,
            bangunanId: activeBangunanId,
            proyek:
              activeBangunan?.nama ||
              state.profile.judulPekerjaan ||
              'Pekerjaan Bangunan',
            lokasi:
              activeBangunan?.lokasi ||
              `${state.profile.alamat}, ${state.profile.kabupaten}`,
            periodeKe: weekNum,
            mingguKe: weekNum,
            hariTanggal:
              tanggal ||
              nextRangeFromPrev ||
              matchedSched?.hariTanggal ||
              `Periode ${weekNum} (Minggu ${mggStart} s.d ${mggEnd})`,
            pekerja: clonedPekerja,
            namaSekolah: state.profile.namaSekolah,
            namaKepalaSekolah: state.profile.namaKepalaSekolah,
            nipKepalaSekolah: state.profile.nipKepalaSekolah,
            namaBendahara: state.profile.namaBendahara,
            nipBendahara: state.profile.nipBendahara,
            namaPelaksana: state.profile.namaPelaksana,
            hariLibur: ['m1_7', 'm2_7'],
          };

          return {
            undoSnapshots: pushUndoSnapshot(state, `Tambah Periode Absen ${weekNum}`),
            redoSnapshots: [],
            absenTukangList: [...state.absenTukangList, newWeek],
            selectedAbsenWeekId: newId,
          };
        }),

      addCustomBahan: (item) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, `Tambah Bahan (${item.namaBarang})`),
          redoSnapshots: [],
          customBahanList: [
            ...state.customBahanList,
            {
              ...item,
              id: `custom-bhn-${Date.now()}`,
            },
          ],
        })),

      deleteCustomBahan: (id) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Hapus Bahan Custom'),
          redoSnapshots: [],
          customBahanList: state.customBahanList.filter((b) => b.id !== id),
        })),

      setRabPdfAcuan: (summary, options) =>
        set((state) => {
          const mode = options?.mode || 'replace';
          const prevAcuan = state.rabPdfAcuan;
          const nextBangunanList =
            mode === 'append' && prevAcuan
              ? [...prevAcuan.bangunan, ...summary.bangunan]
              : summary.bangunan;

          const nextFileNames =
            mode === 'append' && prevAcuan
              ? Array.from(
                  new Set([
                    ...prevAcuan.fileName.split(' + ').filter(Boolean),
                    summary.fileName,
                  ])
                ).join(' + ')
              : summary.fileName;

          const nextAcuan: RabPdfAcuanSummary = {
            fileName: nextFileNames,
            uploadedAt: summary.uploadedAt,
            tahunAnggaran: summary.tahunAnggaran || prevAcuan?.tahunAnggaran,
            catatanUmum: summary.catatanUmum || prevAcuan?.catatanUmum,
            bangunan: nextBangunanList,
          };

          const baseMapping =
            mode === 'append' ? { ...(state.rabBangunanMapping || {}) } : {};

          if (options?.targetBangunanId && summary.bangunan.length > 0) {
            baseMapping[options.targetBangunanId] = summary.bangunan[0].id;
          }

          const nextMapping = autoMatchRabBuildings(
            state.bangunanList,
            nextBangunanList,
            baseMapping
          );

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Simpan Acuan RAB PDF (${summary.fileName})`
            ),
            redoSnapshots: [],
            rabPdfAcuan: nextAcuan,
            rabBangunanMapping: nextMapping,
          };
        }),

      mapBangunanToRab: (bangunanId, rabBangunanId) =>
        set((state) => ({
          rabBangunanMapping: {
            ...(state.rabBangunanMapping || {}),
            [bangunanId]: rabBangunanId,
          },
        })),

      removeRabBuildingAcuan: (rabBangunanId) =>
        set((state) => {
          if (!state.rabPdfAcuan) return state;
          const remaining = state.rabPdfAcuan.bangunan.filter(
            (b) => b.id !== rabBangunanId
          );
          if (remaining.length === 0) {
            return {
              undoSnapshots: pushUndoSnapshot(state, 'Hapus Acuan RAB PDF'),
              redoSnapshots: [],
              rabPdfAcuan: null,
              rabBangunanMapping: {},
            };
          }
          const remainingIds = new Set(remaining.map((r) => r.id));
          const cleanedMapping: Record<string, string> = {};
          Object.entries(state.rabBangunanMapping || {}).forEach(([bId, rId]) => {
            if (remainingIds.has(rId)) {
              cleanedMapping[bId] = rId;
            }
          });
          return {
            undoSnapshots: pushUndoSnapshot(state, 'Hapus 1 Bangunan Acuan RAB'),
            redoSnapshots: [],
            rabPdfAcuan: {
              ...state.rabPdfAcuan,
              bangunan: remaining,
            },
            rabBangunanMapping: autoMatchRabBuildings(
              state.bangunanList,
              remaining,
              cleanedMapping
            ),
          };
        }),

      clearRabPdfAcuan: () =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Hapus Semua Acuan RAB PDF'),
          redoSnapshots: [],
          rabPdfAcuan: null,
          rabBangunanMapping: {},
        })),

      addMasterBahan: (item) =>
        set((state) => {
          const cleanName = (item.namaBarang || '').trim();
          if (!cleanName) return state;
          const cleanUnit = item.namaSatuan?.trim() ? normalizeUnit(item.namaSatuan.trim()) : 'Unit';
          const price = Number(item.harga) || 0;
          const key = normalizeMaterialKey(cleanName);
          const now = new Date().toISOString();

          const existingIdx = (state.masterBahanList || []).findIndex(
            (m) => normalizeMaterialKey(m.namaBarang) === key
          );

          if (existingIdx >= 0) {
            const nextList = [...state.masterBahanList];
            nextList[existingIdx] = {
              ...nextList[existingIdx],
              namaBarang: cleanName,
              namaSatuan: cleanUnit,
              harga: price,
              kategori: item.kategori || nextList[existingIdx].kategori || 'Lainnya',
              updatedAt: now,
            };
            return {
              undoSnapshots: pushUndoSnapshot(state, `Perbarui Katalog (${cleanName})`),
              redoSnapshots: [],
              masterBahanList: nextList,
            };
          }

          return {
            undoSnapshots: pushUndoSnapshot(state, `Tambah Katalog Barang (${cleanName})`),
            redoSnapshots: [],
            masterBahanList: [
              {
                id: `mb-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                namaBarang: cleanName,
                namaSatuan: cleanUnit,
                harga: price,
                kategori: item.kategori || 'Lainnya',
                updatedAt: now,
              },
              ...(state.masterBahanList || []),
            ],
          };
        }),

      updateMasterBahan: (id, updates) =>
        set((state) => ({
          undoSnapshots: pushUndoSnapshot(state, 'Edit Katalog Barang'),
          redoSnapshots: [],
          masterBahanList: (state.masterBahanList || []).map((m) =>
            m.id === id
              ? {
                  ...m,
                  ...updates,
                  namaBarang:
                    updates.namaBarang !== undefined ? updates.namaBarang.trim() : m.namaBarang,
                  namaSatuan:
                    updates.namaSatuan !== undefined && updates.namaSatuan.trim()
                      ? normalizeUnit(updates.namaSatuan.trim())
                      : m.namaSatuan,
                  harga: updates.harga !== undefined ? Number(updates.harga) || 0 : m.harga,
                  updatedAt: new Date().toISOString(),
                }
              : m
          ),
        })),

      deleteMasterBahan: (id) =>
        set((state) => {
          const target = (state.masterBahanList || []).find((m) => m.id === id);
          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Hapus Katalog Barang (${target?.namaBarang || id})`
            ),
            redoSnapshots: [],
            masterBahanList: (state.masterBahanList || []).filter((m) => m.id !== id),
          };
        }),

      upsertMasterBahanFromSubItems: (subItems) => {
        if (!Array.isArray(subItems) || subItems.length === 0) return 0;
        let addedCount = 0;

        set((state) => {
          const existingKeys = new Set(
            (state.masterBahanList || []).map((m) => normalizeMaterialKey(m.namaBarang))
          );
          const toAdd: MasterBahanItem[] = [];
          const now = new Date().toISOString();

          subItems.forEach((sub, idx) => {
            const cleanName = (sub.nama || '').trim();
            if (!cleanName) return;
            const key = normalizeMaterialKey(cleanName);
            if (!key || existingKeys.has(key)) return;
            existingKeys.add(key);
            toAdd.push({
              id: `mb-sub-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 5)}`,
              namaBarang: cleanName,
              namaSatuan: sub.satuan?.trim() ? normalizeUnit(sub.satuan.trim()) : 'Unit',
              harga: Number(sub.hargaSatuan) || 0,
              kategori: 'Lainnya',
              updatedAt: now,
            });
          });

          if (toAdd.length === 0) return state;
          addedCount = toAdd.length;
          return {
            masterBahanList: [...toAdd, ...(state.masterBahanList || [])],
          };
        });

        return addedCount;
      },

      syncMasterBahanFromTransactions: () => {
        let addedCount = 0;
        set((state) => {
          const realized = extractDaftarBahan(state.transactions, true);
          const combinedSource = [...realized, ...(state.customBahanList || [])];
          const existingKeys = new Set(
            (state.masterBahanList || []).map((m) => normalizeMaterialKey(m.namaBarang))
          );
          const newItems: MasterBahanItem[] = [];
          const now = new Date().toISOString();

          combinedSource.forEach((item, idx) => {
            const cleanName = (item.namaBarang || '').trim();
            if (!cleanName) return;
            const key = normalizeMaterialKey(cleanName);
            if (!key || existingKeys.has(key)) return;
            existingKeys.add(key);
            newItems.push({
              id: `mb-sync-${Date.now()}-${idx}`,
              namaBarang: cleanName,
              namaSatuan: item.namaSatuan?.trim() ? normalizeUnit(item.namaSatuan.trim()) : 'Unit',
              harga: Number(item.harga) || 0,
              kategori: 'Lainnya',
              updatedAt: now,
            });
          });

          if (newItems.length === 0) return state;
          addedCount = newItems.length;
          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Tarik ${newItems.length} Barang dari Nota Belanja ke Katalog`
            ),
            redoSnapshots: [],
            masterBahanList: [...newItems, ...(state.masterBahanList || [])],
          };
        });
        return addedCount;
      },

      loadDefaultMasterBahanCatalog: () => {
        let addedCount = 0;
        set((state) => {
          const existingKeys = new Set(
            (state.masterBahanList || []).map((m) => normalizeMaterialKey(m.namaBarang))
          );
          const missing = INITIAL_MASTER_BAHAN_LIST.filter(
            (m) => !existingKeys.has(normalizeMaterialKey(m.namaBarang))
          ).map((m) => ({
            ...m,
            id: `mb-std-${m.id}-${Date.now()}`,
            updatedAt: new Date().toISOString(),
          }));

          if (missing.length === 0) return state;
          addedCount = missing.length;
          return {
            undoSnapshots: pushUndoSnapshot(state, `Muat ${missing.length} Katalog Standar DAK`),
            redoSnapshots: [],
            masterBahanList: [...(state.masterBahanList || []), ...missing],
          };
        });
        return addedCount;
      },

      clearMasterBahanCatalog: () =>
        set((state) => {
          if (!state.masterBahanList || state.masterBahanList.length === 0) return state;
          return {
            undoSnapshots: pushUndoSnapshot(state, 'Kosongkan Katalog Harga & Satuan'),
            redoSnapshots: [],
            masterBahanList: [],
          };
        }),

      batchUpdateMaterialPrice: ({ namaBarang, namaSatuan, newHarga, scope, monthKey }) => {
        let updatedCount = 0;

        set((state) => {
          const updatedTransactions = state.transactions.map((tx) => {
            if (tx.jenis !== 'PENGELUARAN' || tx.pengeluaran <= 0 || tx.metode === 'TARIK_TUNAI') {
              return tx;
            }

            if (scope === 'specific_month' && monthKey && monthKey !== 'ALL') {
              const my = extractMonthAndYear(tx.tanggal);
              const mName = my?.month || 'Agustus';
              const yr = my?.year || 2026;
              const mIdx = BULAN_LIST.findIndex((m) => m.toLowerCase() === mName.toLowerCase());
              const padM = String(mIdx >= 0 ? mIdx + 1 : 8).padStart(2, '0');
              const txKey = `${yr}-${padM}`;
              if (txKey !== monthKey) return tx;
            }

            let txModified = false;
            let updatedSubItems = tx.subItems ? [...tx.subItems] : undefined;

            if (updatedSubItems && updatedSubItems.length > 0) {
              updatedSubItems = updatedSubItems.map((si) => {
                if (isExactMaterialMatch(si.nama, namaBarang, si.satuan, namaSatuan)) {
                  txModified = true;
                  const vol = typeof si.volume === 'number' ? si.volume : parseFloat(String(si.volume)) || 1;
                  return {
                    ...si,
                    hargaSatuan: newHarga,
                    subtotal: Math.round(vol * newHarga),
                  };
                }
                return si;
              });

              if (txModified) {
                const newTotal = updatedSubItems.reduce((acc, i) => acc + (i.subtotal || 0), 0);
                updatedCount++;
                let nextUraian = tx.uraian;
                if (/\(DPP\s+Rp[\d.]+/i.test(nextUraian) && newTotal > 0) {
                  let newDpp = newTotal;
                  if (/\+\s*PPN\s*11%/i.test(nextUraian)) {
                    const taxableBruto = updatedSubItems.reduce(
                      (sum, s) =>
                        isPasirOrBatuItem(s.nama || '') || /upah|tukang|ongkos/i.test(s.nama || '')
                          ? sum
                          : sum + (s.subtotal || 0),
                      0
                    );
                    newDpp = Math.round((taxableBruto * 100) / 111);
                  } else if (/\+\s*PBJT\s*10%/i.test(nextUraian)) {
                    newDpp = Math.round((newTotal * 100) / 110);
                  }
                  nextUraian = syncDppAmountInUraian(nextUraian, newDpp);
                }
                return {
                  ...tx,
                  uraian: nextUraian,
                  subItems: updatedSubItems,
                  pengeluaran: tx.pengeluaran > 0 ? newTotal : 0,
                  penerimaan: tx.penerimaan,
                };
              }
            } else if (!isNonMaterialTransactionUraian(tx.uraian)) {
              const info = extractSingleTxMaterialInfo(tx);
              if (isExactMaterialMatch(info.namaBarang, namaBarang, info.namaSatuan, namaSatuan)) {
                const vol = info.volume || 1;
                const newTotal = Math.round(vol * newHarga);
                if (tx.pengeluaran > 0 && newTotal > 0) {
                  updatedCount++;
                  let nextUraian = tx.uraian;
                  if (/\(DPP\s+Rp[\d.]+/i.test(nextUraian)) {
                    let newDpp = newTotal;
                    if (/\+\s*PPN\s*11%/i.test(nextUraian)) {
                      newDpp = Math.round((newTotal * 100) / 111);
                    } else if (/\+\s*PBJT\s*10%/i.test(nextUraian)) {
                      newDpp = Math.round((newTotal * 100) / 110);
                    }
                    nextUraian = syncDppAmountInUraian(nextUraian, newDpp);
                  }
                  return {
                    ...tx,
                    uraian: nextUraian,
                    pengeluaran: newTotal,
                    penerimaan: tx.penerimaan,
                  };
                }
              }
            }

            return tx;
          });

          const updatedCustomBahan = state.customBahanList.map((cb) => {
            if (isExactMaterialMatch(cb.namaBarang, namaBarang, cb.namaSatuan, namaSatuan)) {
              const newTotal = Math.round((cb.volume || 1) * newHarga);
              return {
                ...cb,
                harga: newHarga,
                total: newTotal,
              };
            }
            return cb;
          });

          // Sinkronkan juga pajak terkait pada transaksi yang nominalnya berubah (untuk pajak Belum Setor)
          let nextPajakRows = state.pajakRows;
          let hasPaidTaxWarning = false;
          if (updatedCount > 0 && state.pajakRows.length > 0) {
            const changedTxById = new Map<string, Transaction>();
            const changedTxByBukti = new Map<string, Transaction>();
            updatedTransactions.forEach((tx, idx) => {
              const oldTx = state.transactions[idx];
              if (oldTx && oldTx.pengeluaran !== tx.pengeluaran) {
                changedTxById.set(tx.id, tx);
                if (tx.nomorBukti) changedTxByBukti.set(tx.nomorBukti.trim(), tx);
              }
            });

            if (changedTxById.size > 0) {
              const rowsToDropIds = new Set<string>();
              nextPajakRows = state.pajakRows
                .map((p) => {
                  const matchedTx = p.linkedTxId
                    ? changedTxById.get(p.linkedTxId)
                    : p.nomorBukti
                    ? changedTxByBukti.get(p.nomorBukti.trim())
                    : undefined;
                  if (!matchedTx) return p;

                  let updatedP: PajakRowItem = {
                    ...p,
                    uraian: p.isNihilTax
                      ? p.uraian
                      : buildUpdatedLinkedPajakUraian(p, matchedTx.uraian, matchedTx.penerima || ''),
                  };

                  const hasSetor =
                    p.statusSetor === 'SUDAH' && hasActiveSetorPartnerForPungutan(p, state.pajakRows);
                  if (!p.isNihilTax && p.penerimaan > 0 && p.pengeluaran === 0 && hasSetor) {
                    hasPaidTaxWarning = true;
                  }
                  if (!p.isNihilTax && p.penerimaan > 0 && p.pengeluaran === 0 && !hasSetor) {
                    const detectedTaxes = detectTaxForTransaction(matchedTx);
                    const newTaxNominal = matchDetectedTaxNominal(updatedP, detectedTaxes);
                    if (newTaxNominal !== null && newTaxNominal > 0) {
                      updatedP = {
                        ...updatedP,
                        penerimaan: newTaxNominal,
                        statusSetor: 'BELUM',
                        keteranganSetor: 'Belum setor',
                      };
                    } else {
                      rowsToDropIds.add(p.id);
                    }
                  }
                  return updatedP;
                })
                .filter((p) => !rowsToDropIds.has(p.id));
            }
          }

          const updatedMasterBahan =
            scope === 'all'
              ? (state.masterBahanList || []).map((mb) =>
                  isExactMaterialMatch(mb.namaBarang, namaBarang, mb.namaSatuan, namaSatuan)
                    ? { ...mb, harga: newHarga, updatedAt: new Date().toISOString() }
                    : mb
                )
              : state.masterBahanList;

          return {
            undoSnapshots: pushUndoSnapshot(state, `Ubah Harga Bahan (${namaBarang})`),
            redoSnapshots: [],
            transactions: updatedTransactions,
            pajakRows: syncLinkedTaxMetadataWithTransactions(updatedTransactions, nextPajakRows),
            customBahanList: updatedCustomBahan,
            masterBahanList: updatedMasterBahan,
            toast: hasPaidTaxWarning
              ? {
                  id: `toast-${Date.now()}`,
                  type: 'warning',
                  title: 'Harga Diubah, Cek Pajak Sudah Setor',
                  message:
                    'Sebagian transaksi berstatus Sudah Setor sehingga nilai pajaknya dikunci. Cek selisih pajak di Pemeriksa LPJ atau BKU Pajak.',
                }
              : state.toast,
          };
        });

        return updatedCount;
      },

      batchUpdateMaterialName: ({
        oldNamaBarang,
        namaSatuan,
        newNamaBarang,
        newNamaSatuan,
        scope,
        monthKey,
      }) => {
        const trimmedNewName = (newNamaBarang || '').trim();
        const trimmedNewUnit = (newNamaSatuan || '').trim();
        if (!trimmedNewName) return 0;

        let updatedCount = 0;
        let updatedCustomCount = 0;

        const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const replaceBoundedToken = (text: string, token: string, replacement: string): string => {
          const t = token.trim();
          if (!t) return text;
          const regex = new RegExp(
            `(^|[\\s,;:/(\\[\\-])${escapeRegex(t)}(?=$|[\\s,;:/\\)\\].-])`,
            'gi'
          );
          return text.replace(regex, `$1${replacement}`);
        };

        const renameSingleTxUraian = (
          tx: Transaction,
          oldInfo: ReturnType<typeof extractSingleTxMaterialInfo>
        ): string => {
          const raw = tx.uraian || '';
          const suffixMatch = raw.match(/(\s*\((?:DPP|tidak dipungut)[^)]*\)\s*)$/i);
          const suffix = suffixMatch ? suffixMatch[1] : '';
          const head = suffixMatch ? raw.slice(0, raw.length - suffix.length) : raw;

          const qtyUnitRegex =
            /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(trek|truk|truck|ret|rit|sak|zak|m3|meter|m|kubik|kbk|batang|btg|lembar|lbr|dus|dos|kg|kilo|buah|bh|unit|roll|rol|kaleng|klg|paket|pkt|lonjor)\b/i;
          const qtyMatch = head.match(qtyUnitRegex);

          let candidateHead = replaceBoundedToken(head, oldInfo.namaBarang, trimmedNewName);
          if (candidateHead === head && oldNamaBarang.trim() !== oldInfo.namaBarang.trim()) {
            candidateHead = replaceBoundedToken(head, oldNamaBarang, trimmedNewName);
          }

          if (trimmedNewUnit && qtyMatch && candidateHead.match(qtyUnitRegex)) {
            candidateHead = candidateHead.replace(qtyUnitRegex, (m, qtyStr) => {
              const leadingSpace = m.startsWith(' ') ? ' ' : '';
              return `${leadingSpace}${qtyStr} ${trimmedNewUnit}`;
            });
          }

          const candidateFull = `${candidateHead.trim()}${suffix}`.trim();
          const verified = extractSingleTxMaterialInfo({ ...tx, uraian: candidateFull });
          if (isExactMaterialMatch(verified.namaBarang, cleanMaterialName(trimmedNewName))) {
            return candidateFull;
          }

          const prefixMatch = head.match(
            /^((?:belanja|beli|pembelian|pengadaan|material|biaya|ongkos)\s+)/i
          );
          const prefix = prefixMatch ? prefixMatch[1] : 'Pembelian ';
          const unitToUse = trimmedNewUnit || (qtyMatch ? qtyMatch[2] : '');
          const qtyPart = qtyMatch ? ` ${qtyMatch[1]} ${unitToUse}` : '';
          return `${prefix}${trimmedNewName}${qtyPart}${suffix}`.trim();
        };

        set((state) => {
          const changedTxIds = new Set<string>();
          const changedTxByBukti = new Set<string>();

          const updatedTransactions = state.transactions.map((tx) => {
            if (tx.jenis !== 'PENGELUARAN' || tx.pengeluaran <= 0 || tx.metode === 'TARIK_TUNAI') {
              return tx;
            }

            if (scope === 'specific_month' && monthKey && monthKey !== 'ALL') {
              const my = extractMonthAndYear(tx.tanggal);
              const mName = my?.month || 'Agustus';
              const yr = my?.year || 2026;
              const mIdx = BULAN_LIST.findIndex((m) => m.toLowerCase() === mName.toLowerCase());
              const padM = String(mIdx >= 0 ? mIdx + 1 : 8).padStart(2, '0');
              const txKey = `${yr}-${padM}`;
              if (txKey !== monthKey) return tx;
            }

            let txModified = false;

            if (tx.subItems && tx.subItems.length > 0) {
              const oldSubItems = tx.subItems;
              const matchedRawTokens: string[] = [];
              const updatedSubItems = oldSubItems.map((si) => {
                if (isExactMaterialMatch(si.nama, oldNamaBarang, si.satuan, namaSatuan)) {
                  txModified = true;
                  matchedRawTokens.push(si.nama);
                  return {
                    ...si,
                    nama: trimmedNewName,
                    satuan: trimmedNewUnit || si.satuan,
                  };
                }
                return si;
              });

              if (txModified) {
                updatedCount++;
                changedTxIds.add(tx.id);
                if (tx.nomorBukti) changedTxByBukti.add(tx.nomorBukti.trim());

                let nextUraian = tx.uraian;
                const oldSummary = formatSubItemsForDinasUraian(oldSubItems);
                const newSummary = formatSubItemsForDinasUraian(updatedSubItems);
                if (oldSummary && newSummary && nextUraian.toLowerCase().includes(oldSummary.toLowerCase())) {
                  const idx = nextUraian.toLowerCase().indexOf(oldSummary.toLowerCase());
                  nextUraian =
                    nextUraian.slice(0, idx) +
                    newSummary +
                    nextUraian.slice(idx + oldSummary.length);
                } else {
                  const suffixMatch = nextUraian.match(/(\s*\((?:DPP|tidak dipungut)[^)]*\)\s*)$/i);
                  const suffix = suffixMatch ? suffixMatch[1] : '';
                  let head = suffixMatch
                    ? nextUraian.slice(0, nextUraian.length - suffix.length)
                    : nextUraian;
                  const tokens = Array.from(new Set([...matchedRawTokens, oldNamaBarang]));
                  tokens.forEach((tok) => {
                    head = replaceBoundedToken(head, tok, trimmedNewName);
                  });
                  nextUraian = `${head.trim()}${suffix}`.trim();
                }

                return {
                  ...tx,
                  uraian: nextUraian,
                  subItems: updatedSubItems,
                };
              }
            } else if (!isNonMaterialTransactionUraian(tx.uraian)) {
              const info = extractSingleTxMaterialInfo(tx);
              if (isExactMaterialMatch(info.namaBarang, oldNamaBarang, info.namaSatuan, namaSatuan)) {
                updatedCount++;
                changedTxIds.add(tx.id);
                if (tx.nomorBukti) changedTxByBukti.add(tx.nomorBukti.trim());
                return {
                  ...tx,
                  uraian: renameSingleTxUraian(tx, info),
                };
              }
            }

            return tx;
          });

          const updatedCustomBahan = state.customBahanList.map((cb) => {
            if (isExactMaterialMatch(cb.namaBarang, oldNamaBarang, cb.namaSatuan, namaSatuan)) {
              updatedCustomCount++;
              const nextUnit = trimmedNewUnit ? normalizeUnit(trimmedNewUnit) : cb.namaSatuan;
              return {
                ...cb,
                namaBarang: trimmedNewName,
                namaSatuan: nextUnit,
                satuanDisplay: `${(cb.volume || 1).toLocaleString('id-ID')} ${nextUnit}`,
              };
            }
            return cb;
          });

          let nextPajakRows = state.pajakRows;
          if (changedTxIds.size > 0 && state.pajakRows.length > 0) {
            const changedTxMap = new Map<string, Transaction>();
            const changedBuktiMap = new Map<string, Transaction>();
            updatedTransactions.forEach((tx) => {
              if (changedTxIds.has(tx.id)) {
                changedTxMap.set(tx.id, tx);
                if (tx.nomorBukti) changedBuktiMap.set(tx.nomorBukti.trim(), tx);
              }
            });

            nextPajakRows = state.pajakRows.map((p) => {
              const matchedTx = p.linkedTxId
                ? changedTxMap.get(p.linkedTxId)
                : p.nomorBukti
                ? changedBuktiMap.get(p.nomorBukti.trim())
                : undefined;
              if (!matchedTx || p.isNihilTax) return p;
              return {
                ...p,
                uraian: buildUpdatedLinkedPajakUraian(
                  p,
                  matchedTx.uraian,
                  matchedTx.penerima || ''
                ),
              };
            });
          }

          let updatedMasterCount = 0;
          const updatedMasterBahan =
            scope === 'all'
              ? (state.masterBahanList || []).map((mb) => {
                  if (isExactMaterialMatch(mb.namaBarang, oldNamaBarang, mb.namaSatuan, namaSatuan)) {
                    updatedMasterCount++;
                    const nextUnit = trimmedNewUnit ? normalizeUnit(trimmedNewUnit) : mb.namaSatuan;
                    return {
                      ...mb,
                      namaBarang: trimmedNewName,
                      namaSatuan: nextUnit,
                      updatedAt: new Date().toISOString(),
                    };
                  }
                  return mb;
                })
              : state.masterBahanList;

          const totalUpdated = updatedCount + updatedCustomCount + updatedMasterCount;
          if (totalUpdated === 0) {
            return state;
          }

          return {
            undoSnapshots: pushUndoSnapshot(
              state,
              `Ubah Nama Bahan (${oldNamaBarang} → ${trimmedNewName})`
            ),
            redoSnapshots: [],
            transactions: updatedTransactions,
            pajakRows: syncLinkedTaxMetadataWithTransactions(updatedTransactions, nextPajakRows),
            customBahanList: updatedCustomBahan,
            masterBahanList: updatedMasterBahan,
          };
        });

        return updatedCount + updatedCustomCount;
      },
    }),
    {
      name: 'ah-beres-lpj-storage-v2',
      version: 8,
      migrate: (persistedState: any, version: number) => {
        if (version < 2 && persistedState && persistedState.transactions) {
          persistedState.transactions = persistedState.transactions.map((tx: any) => {
            if (tx.id === 'tx-2' && (tx.penerimaan === 160848000 || tx.pengeluaran === 160848000)) {
              return { ...tx, penerimaan: 395455000, pengeluaran: 395455000 };
            }
            return tx;
          });
        }
        if (persistedState) {
          const isBlankReset = Boolean(persistedState.isBlankReset);
          persistedState.hideDaftarBarang = false;
          persistedState.hideDaftarTukang = false;
          if (!Array.isArray(persistedState.masterBahanList)) {
            persistedState.masterBahanList = isBlankReset ? [] : INITIAL_MASTER_BAHAN_LIST;
          } else if (!isBlankReset && version < 8) {
            const existingMap = new Map<string, any>();
            persistedState.masterBahanList.forEach((item: any) => {
              const key = normalizeMaterialKey(item?.namaBarang || '');
              if (key) existingMap.set(key, item);
            });
            INITIAL_MASTER_BAHAN_LIST.forEach((defItem) => {
              const key = normalizeMaterialKey(defItem.namaBarang);
              if (!key) return;
              const prev = existingMap.get(key);
              if (!prev) {
                existingMap.set(key, defItem);
              } else if (typeof prev.id === 'string' && prev.id.startsWith('mb-')) {
                existingMap.set(key, defItem);
              }
            });
            persistedState.masterBahanList = Array.from(existingMap.values());
          }
          if (persistedState.profile) {
            persistedState.profile.tanggalTutupBuku = formatToSlashDate(
              persistedState.profile.tanggalTutupBuku ||
                (isBlankReset ? EMPTY_PROFILE.tanggalTutupBuku : INITIAL_PROFILE.tanggalTutupBuku)
            );
            if (!persistedState.profile.namaPelaksana && !isBlankReset) {
              persistedState.profile.namaPelaksana = INITIAL_PROFILE.namaPelaksana;
            }
            if (version < 6) {
              persistedState.profile.tampilkanTarikTunaiDiBku = false;
            }
          }
          if (Array.isArray(persistedState.transactions)) {
            persistedState.transactions = persistedState.transactions.map((tx: any) => ({
              ...tx,
              tanggal: formatToSlashDate(tx.tanggal || ''),
            }));
          }
          if (!isBlankReset) {
            const needsBimtekTaxUpgrade =
              !Array.isArray(persistedState.pajakRows) ||
              persistedState.pajakRows.length === 0 ||
              persistedState.pajakRows.some(
                (r: any) =>
                  (r.id && r.id.startsWith('pjk-img-')) ||
                  (r.id && r.id.startsWith('pjk-tax-out-') && !r.nomorBukti) ||
                  (r.id && r.id.startsWith('pjk-tax-in-tx-10-') && r.penerimaan === 838200)
              );
            if (needsBimtekTaxUpgrade) {
              persistedState.pajakRows = generatePajakRowsFromTransactions(
                persistedState.transactions || INITIAL_TRANSACTIONS
              );
            } else {
              persistedState.pajakRows = persistedState.pajakRows.map((r: any) => ({
                ...r,
                tanggal: formatToSlashDate(r.tanggal || ''),
              }));
            }
          } else {
            persistedState.pajakRows = Array.isArray(persistedState.pajakRows)
              ? persistedState.pajakRows.map((r: any) => ({
                  ...r,
                  tanggal: formatToSlashDate(r.tanggal || ''),
                }))
              : [];
          }
          if (Array.isArray(persistedState.transactions) && Array.isArray(persistedState.pajakRows)) {
            persistedState.pajakRows = syncLinkedTaxMetadataWithTransactions(
              persistedState.transactions,
              persistedState.pajakRows
            );
          }
          if (!Array.isArray(persistedState.bangunanList) || persistedState.bangunanList.length === 0) {
            persistedState.bangunanList = isBlankReset ? EMPTY_BANGUNAN_LIST : INITIAL_BANGUNAN_LIST;
          }
          if (!persistedState.selectedBangunanId) {
            persistedState.selectedBangunanId = 'bangunan-1';
          }
          if (Array.isArray(persistedState.absenTukangList)) {
            const seen = new Set<string>();
            const deduplicated: AbsenMingguanTukang[] = [];
            for (const week of persistedState.absenTukangList) {
              if (week && week.id && !seen.has(week.id)) {
                seen.add(week.id);
                if (!week.bangunanId) {
                  week.bangunanId = 'bangunan-1';
                }
                deduplicated.push({
                  ...week,
                  hariTanggal: formatToSlashDate(week.hariTanggal || ''),
                  pekerja: Array.isArray(week.pekerja)
                    ? sortWorkersByRoleHierarchy(
                        week.pekerja.map((p: PekerjaTukang) => {
                          let role = p.tenagaKerja || p.kategori || '';
                          let kat = p.kategori;
                          let kode = p.kodeMtp;
                          if (role.toLowerCase().includes('mandor') || (kode as any) === 'M' || kat === 'Mandor') {
                            role = 'Kepala Tukang';
                            kat = 'Kepala Tukang';
                            kode = 'K';
                          }
                          return {
                            ...p,
                            kategori: kat,
                            tenagaKerja: role,
                            kodeMtp: kode || getKodeMtp(p),
                            tempatTinggal: p.tempatTinggal || 'dalam_desa',
                          };
                        })
                      )
                    : [],
                });
              }
            }
            if (!seen.has('absen-minggu-4') && !isBlankReset) {
              deduplicated.unshift(DEFAULT_ABSEN_MINGGU_4);
            }
            persistedState.absenTukangList = deduplicated;
            if (!persistedState.selectedAbsenWeekId || persistedState.selectedAbsenWeekId === 'absen-minggu-2') {
              persistedState.selectedAbsenWeekId = 'absen-minggu-4';
            }
          }
        }
        return persistedState;
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          const isBlankReset = Boolean(state.isBlankReset);
          state.hideDaftarBarang = false;
          state.hideDaftarTukang = false;
          if (!Array.isArray(state.masterBahanList)) {
            state.masterBahanList = isBlankReset ? [] : INITIAL_MASTER_BAHAN_LIST;
          }
          if (state.profile) {
            state.profile.tanggalTutupBuku = formatToSlashDate(
              state.profile.tanggalTutupBuku ||
                (isBlankReset ? EMPTY_PROFILE.tanggalTutupBuku : INITIAL_PROFILE.tanggalTutupBuku)
            );
            if (!state.profile.namaPelaksana && !isBlankReset) {
              state.profile.namaPelaksana = INITIAL_PROFILE.namaPelaksana;
            }
          }
          if (Array.isArray(state.transactions)) {
            state.transactions = sortTransactionsChronologically(
              state.transactions.map((tx) => {
                let updatedNo = tx.nomorBukti;
                if (updatedNo && /^BKU\s*(\d+)$/i.test(updatedNo.trim())) {
                  const match = updatedNo.trim().match(/^BKU\s*(\d+)$/i);
                  if (match) {
                    updatedNo = `KW-${String(parseInt(match[1], 10)).padStart(3, '0')}`;
                  }
                }

                // Sesuai permintaan user: Penarikan uang (SP2D) transaksinya masuk di PENERIMAAN, bukan di pengeluaran
                const isSp2d = isTarikTunaiOrSp2d(tx);
                if (isSp2d) {
                  const nominal =
                    tx.penerimaan > 0
                      ? tx.penerimaan
                      : tx.pengeluaran > 0
                      ? tx.pengeluaran
                      : 0;
                  return {
                    ...tx,
                    metode: 'TARIK_TUNAI',
                    jenis: 'PENERIMAAN',
                    jenisBiaya: undefined,
                    penerimaan: nominal,
                    pengeluaran: nominal,
                    tanggal: formatToSlashDate(tx.tanggal || ''),
                    nomorBukti: updatedNo,
                  };
                }

                return {
                  ...tx,
                  tanggal: formatToSlashDate(tx.tanggal || ''),
                  nomorBukti: updatedNo,
                };
              })
            );
          }
          if (!isBlankReset) {
            const needsBimtekTaxUpgrade =
              !Array.isArray(state.pajakRows) ||
              state.pajakRows.length === 0 ||
              state.pajakRows.some(
                (r) =>
                  (r.id && r.id.startsWith('pjk-img-')) ||
                  (r.id && r.id.startsWith('pjk-tax-out-') && !r.nomorBukti) ||
                  (r.id && r.id.startsWith('pjk-tax-in-tx-10-') && r.penerimaan === 838200)
              );
            if (needsBimtekTaxUpgrade) {
              state.pajakRows = generatePajakRowsFromTransactions(state.transactions || INITIAL_TRANSACTIONS);
            } else {
              state.pajakRows = state.pajakRows.map((r) => ({
                ...r,
                tanggal: formatToSlashDate(r.tanggal || ''),
              }));
            }
          } else {
            state.pajakRows = Array.isArray(state.pajakRows)
              ? state.pajakRows.map((r) => ({
                  ...r,
                  tanggal: formatToSlashDate(r.tanggal || ''),
                }))
              : [];
          }
          if (Array.isArray(state.transactions) && Array.isArray(state.pajakRows)) {
            state.pajakRows = syncLinkedTaxMetadataWithTransactions(
              state.transactions,
              state.pajakRows
            );
          }
          if (!Array.isArray(state.bangunanList) || state.bangunanList.length === 0) {
            state.bangunanList = isBlankReset ? EMPTY_BANGUNAN_LIST : INITIAL_BANGUNAN_LIST;
          }
          if (!state.selectedBangunanId) {
            state.selectedBangunanId = 'bangunan-1';
          }
          if (Array.isArray(state.absenTukangList)) {
            const seen = new Set<string>();
            let hasDuplicates = false;
            const deduplicated: AbsenMingguanTukang[] = [];
            for (const week of state.absenTukangList) {
              if (week && week.id) {
                if (seen.has(week.id)) {
                  hasDuplicates = true;
                } else {
                  seen.add(week.id);
                  if (!week.bangunanId) {
                    week.bangunanId = 'bangunan-1';
                    hasDuplicates = true;
                  }
                  let harmonizedTanggal = formatToSlashDate(week.hariTanggal || '');
                  if (
                    harmonizedTanggal &&
                    (harmonizedTanggal.includes('2023') ||
                      LEGACY_SHIFTED_PERIOD_DATES_2026.has(harmonizedTanggal))
                  ) {
                    const pNum = week.periodeKe || week.mingguKe || 1;
                    const sched = DAK_FISIK_PERIODS_2026.find((s) => s.periodeKe === pNum);
                    if (sched) {
                      harmonizedTanggal = sched.hariTanggal;
                      hasDuplicates = true;
                    }
                  }
                  if (harmonizedTanggal !== week.hariTanggal) {
                    hasDuplicates = true;
                  }
                  deduplicated.push({
                    ...week,
                    hariTanggal: harmonizedTanggal,
                    pekerja: Array.isArray(week.pekerja)
                      ? sortWorkersByRoleHierarchy(
                          week.pekerja.map((p) => {
                            let role = p.tenagaKerja || p.kategori || '';
                            let kat = p.kategori;
                            let kode = p.kodeMtp;
                            if (role.toLowerCase().includes('mandor') || (kode as any) === 'M' || kat === 'Mandor') {
                              role = 'Kepala Tukang';
                              kat = 'Kepala Tukang';
                              kode = 'K';
                            }
                            return {
                              ...p,
                              kategori: kat,
                              tenagaKerja: role,
                              kodeMtp: kode || getKodeMtp(p),
                              tempatTinggal: p.tempatTinggal || 'dalam_desa',
                            };
                          })
                        )
                      : [],
                  });
                }
              }
            }

            // Pastikan setiap bangunan di bangunanList memiliki periode lengkap (1 s.d 10)
            for (const b of state.bangunanList) {
              const bWeeks = deduplicated.filter((w) => (w.bangunanId || 'bangunan-1') === b.id);
              if (bWeeks.length === 0) {
                let defaultWorkers: PekerjaTukang[] = isBlankReset ? [] : DEFAULT_WORKERS_BANGUNAN_1;
                if (!isBlankReset) {
                  if (b.id === 'bangunan-2') defaultWorkers = DEFAULT_WORKERS_BANGUNAN_2;
                  else if (b.id === 'bangunan-3') defaultWorkers = DEFAULT_WORKERS_BANGUNAN_3;
                }
                const generated = createDefaultWeeksForBangunan(b.id, b.nama, defaultWorkers);
                deduplicated.push(...generated);
                hasDuplicates = true;
              }
            }

            if (!seen.has('absen-minggu-4') && !isBlankReset) {
              deduplicated.unshift(DEFAULT_ABSEN_MINGGU_4);
              hasDuplicates = true;
            }
            state.absenTukangList = deduplicated;
            if (!state.selectedAbsenWeekId || state.selectedAbsenWeekId === 'absen-minggu-2') {
              state.selectedAbsenWeekId = 'absen-minggu-4';
            }
          }
          state.rabPdfAcuan = null;
          state.rabBangunanMapping = {};
        }
      },
    }
  )
);
