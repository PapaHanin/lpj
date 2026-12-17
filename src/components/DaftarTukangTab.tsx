import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLpjStore } from '../store/lpjStore';
import {
  calculateTotalHari,
  calculateTotalHariForWeek,
  calculateUpahJumlahForWeek,
  formatDayCell,
  formatDecimal,
  calculateUpahJumlah,
  HARI_KERJA_2_MINGGU,
  getDayValue,
  DEFAULT_ABSEN_MINGGU_4,
  DAK_FISIK_PERIODS_2026,
  LEGACY_SHIFTED_PERIOD_DATES_2026,
  ALL_WEEKS_2026,
  createDefaultWeeksForBangunan,
  extractPeriodStartIsoDate,
  generateCustomPeriodSchedules,
  splitPeriodRangeIntoSubWeeks,
  getKodeMtp,
  getRoleRank,
  sortWorkersByRoleHierarchy,
} from '../utils/bahanTukangUtils';
import { formatToSlashDate } from '../utils/dateUtils';
import { terbilangRupiah } from '../utils/terbilang';
import { triggerPrint } from '../utils/printHelper';
import {
  Users,
  Plus,
  Printer,
  Calendar,
  CalendarDays,
  CalendarCheck,
  Trash2,
  Edit2,
  Pencil,
  CheckSquare,
  Square,
  AlertTriangle,
  FileSpreadsheet,
  Info,
  ChevronDown,
  Check,
  RotateCcw,
  Building2,
  Building,
  SlidersHorizontal,
  FolderPlus,
  CheckCheck,
  Settings,
  Search,
  X,
  FileText,
  Filter,
  CheckCircle2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { HariKerjaRecord, PekerjaTukang, BangunanProyek } from '../types';
import { RabPdfAcuanPanel } from './RabPdfAcuanPanel';

export const DaftarTukangTab: React.FC = () => {
  const {
    profile,
    setProfile,
    openProfileModal,
    bangunanList,
    selectedBangunanId,
    setSelectedBangunanId,
    addBangunan,
    updateBangunan,
    deleteBangunan,
    absenTukangList,
    selectedAbsenWeekId,
    setSelectedAbsenWeekId,
    formatRekapTukang,
    setFormatRekapTukang,
    selectedSubWeek,
    setSelectedSubWeek,
    toggleHariLibur,
    setAllWorkersDayAttendance,
    updateAbsenMingguanHeader,
    updatePekerjaAttendance,
    setWorkerTotalHariKerja,
    addPekerjaToAbsen,
    updatePekerjaInfo,
    deletePekerjaFromAbsen,
    updateWorkerGlobally,
    deleteWorkersGlobally,
    batchUpdateWorkersWage,
    batchUpdateWorkersProperties,
    reorderAllWorkersByRole,
    addNewAbsenWeek,
    syncDakFisikSchedule,
    regeneratePeriodsFromStartDate,
    showToast,
  } = useLpjStore();

  // Active building object
  const currentBangunan: BangunanProyek = useMemo(() => {
    return (
      bangunanList.find((b) => b.id === selectedBangunanId) ||
      bangunanList[0] || {
        id: 'bangunan-1',
        nama: 'Pembangunan Laboratorium Komputer dan UKS',
        kode: 'BG-01',
        lokasi: profile.alamat ? `${profile.alamat}, ${profile.kabupaten}` : '',
        keterangan: 'Pekerjaan Laboratorium Komputer dan UKS',
      }
    );
  }, [bangunanList, selectedBangunanId, profile]);

  // Current building sequential index (e.g. Bangunan 1, Bangunan 2, dst.)
  const currentBangunanIndex = useMemo(() => {
    const idx = bangunanList.findIndex((b) => b.id === currentBangunan.id);
    return idx >= 0 ? idx + 1 : 1;
  }, [bangunanList, currentBangunan.id]);

  const bangunanLabel = useMemo(() => {
    return `Bangunan ${currentBangunanIndex}`;
  }, [currentBangunanIndex]);

  // Format angka ke teks terbilang minggu: 1 (Satu), 2 (Dua), dll.
  const getAngkaTerbilangMinggu = (n: number): string => {
    const kata = [
      '',
      'Satu',
      'Dua',
      'Tiga',
      'Empat',
      'Lima',
      'Enam',
      'Tujuh',
      'Delapan',
      'Sembilan',
      'Sepuluh',
      'Sebelas',
      'Dua Belas',
      'Tiga Belas',
      'Empat Belas',
      'Lima Belas',
      'Enam Belas',
      'Tujuh Belas',
      'Delapan Belas',
      'Sembilan Belas',
      'Dua Puluh',
    ];
    if (n >= 1 && n <= 20) {
      return `${n} (${kata[n]})`;
    }
    return `${n}`;
  };

  // Ensure strictly unique weeks list by ID
  const uniqueAbsenTukangList = useMemo(() => {
    const seen = new Set<string>();
    const result: typeof absenTukangList = [];
    for (const week of absenTukangList) {
      if (week && week.id && !seen.has(week.id)) {
        seen.add(week.id);
        result.push(week);
      }
    }
    return result;
  }, [absenTukangList]);

  // Weeks belonging strictly to the currently selected building
  const weeksForCurrentBangunan = useMemo(() => {
    const list = uniqueAbsenTukangList.filter(
      (w) => (w.bangunanId || 'bangunan-1') === currentBangunan.id
    );
    if (list.length > 0) {
      return list.slice().sort((a, b) => (a.periodeKe || a.mingguKe || 0) - (b.periodeKe || b.mingguKe || 0));
    }
    return createDefaultWeeksForBangunan(currentBangunan.id, currentBangunan.nama);
  }, [uniqueAbsenTukangList, currentBangunan.id, currentBangunan.nama]);

  // Auto-sync selected week to be one belonging to this building
  useEffect(() => {
    if (weeksForCurrentBangunan.length > 0) {
      const exists = weeksForCurrentBangunan.some(
        (w) => w.id === selectedAbsenWeekId
      );
      if (!exists) {
        setSelectedAbsenWeekId(weeksForCurrentBangunan[0].id);
      }
    }
  }, [weeksForCurrentBangunan, selectedAbsenWeekId, setSelectedAbsenWeekId]);

  // Clean any duplicated IDs from store if present in browser localStorage
  useEffect(() => {
    const seen = new Set<string>();
    let hasDup = false;
    for (const w of absenTukangList) {
      if (seen.has(w.id)) {
        hasDup = true;
        break;
      }
      seen.add(w.id);
    }
    if (hasDup) {
      useLpjStore.setState((state) => {
        const s = new Set<string>();
        return {
          absenTukangList: state.absenTukangList.filter((w) => {
            if (!w || !w.id || s.has(w.id)) return false;
            s.add(w.id);
            return true;
          }),
        };
      });
    }
  }, [absenTukangList]);

  // Auto-clean any numeric paraf ('1', '2', etc.) so the paraf column stays an empty space for manual signatures
  useEffect(() => {
    let hasNumericParaf = false;
    for (const w of absenTukangList) {
      if (w.pekerja.some((p) => p.paraf && /^\d+$/.test(p.paraf.trim()))) {
        hasNumericParaf = true;
        break;
      }
    }
    if (hasNumericParaf) {
      useLpjStore.setState((state) => ({
        absenTukangList: state.absenTukangList.map((w) => ({
          ...w,
          pekerja: w.pekerja.map((p) => ({
            ...p,
            paraf: p.paraf && /^\d+$/.test(p.paraf.trim()) ? '' : p.paraf || '',
          })),
        })),
      }));
    }
  }, [absenTukangList]);

  // Auto-sort workers across all weeks according to official role hierarchy (Kepala Tukang K -> Tukang T -> Pekerja P)
  // This automatically cleans up any pre-existing out-of-order workers (from screenshot or older sessions)
  useEffect(() => {
    let needsSort = false;
    for (const w of absenTukangList) {
      if (!Array.isArray(w.pekerja)) continue;
      for (let i = 0; i < w.pekerja.length - 1; i++) {
        const rankA = getRoleRank(w.pekerja[i]);
        const rankB = getRoleRank(w.pekerja[i + 1]);
        if (rankA > rankB) {
          needsSort = true;
          break;
        }
      }
      if (needsSort) break;
    }
    if (needsSort) {
      reorderAllWorkersByRole();
    }
  }, [absenTukangList, reorderAllWorkersByRole]);

  useEffect(() => {
    if (!selectedAbsenWeekId || selectedAbsenWeekId === 'absen-minggu-2') {
      setSelectedAbsenWeekId('absen-minggu-4');
    }
  }, [selectedAbsenWeekId, setSelectedAbsenWeekId]);

  const [isEditHeaderOpen, setIsEditHeaderOpen] = useState(false);
  const [isAddWorkerOpen, setIsAddWorkerOpen] = useState(false);
  const [newWorkerNama, setNewWorkerNama] = useState('');
  const [newWorkerTenagaKerja, setNewWorkerTenagaKerja] = useState('Pekerja');
  const [newWorkerKodeMtp, setNewWorkerKodeMtp] = useState<'K' | 'T' | 'P'>('P');
  const [newWorkerTempatTinggal, setNewWorkerTempatTinggal] = useState<'dalam_desa' | 'luar_desa'>('dalam_desa');
  const [newWorkerUpah, setNewWorkerUpah] = useState<number>(100000);
  const [showJumlahUpahCol, setShowJumlahUpahCol] = useState<boolean>(false);
  const [showKopIdentitas, setShowKopIdentitas] = useState<boolean>(true);

  // Rekapan Nama Tukang Modal State & Selection
  const [isRekapTukangModalOpen, setIsRekapTukangModalOpen] = useState(false);
  const [rekapSearch, setRekapSearch] = useState('');
  const [rekapBangunanFilter, setRekapBangunanFilter] = useState<string>('ALL');
  const [rekapJabatanFilter, setRekapJabatanFilter] = useState<string>('ALL');
  const [rekapAsalFilter, setRekapAsalFilter] = useState<string>('ALL');
  const [selectedRekapWorkers, setSelectedRekapWorkers] = useState<string[]>([]);
  const [editingRekapWorker, setEditingRekapWorker] = useState<{
    originalName: string;
    nama: string;
    tenagaKerja: string;
    kodeMtp: 'K' | 'T' | 'P';
    tempatTinggal: 'dalam_desa' | 'luar_desa';
    upahHarian: number;
  } | null>(null);
  const [isBatchWageOpen, setIsBatchWageOpen] = useState(false);
  const [batchWageInput, setBatchWageInput] = useState<number>(150000);

  // Modal Bangunan Baru State
  const [isAddBangunanOpen, setIsAddBangunanOpen] = useState(false);
  const [newBangunanNama, setNewBangunanNama] = useState('');
  const [newBangunanLokasi, setNewBangunanLokasi] = useState('');
  const [newBangunanKeterangan, setNewBangunanKeterangan] = useState('');
  const [newBangunanDonorId, setNewBangunanDonorId] = useState('');

  // Modal Kelola Bangunan State
  const [isManageBangunanOpen, setIsManageBangunanOpen] = useState(false);
  const [editingBangunanId, setEditingBangunanId] = useState<string | null>(null);
  const [editBangunanNama, setEditBangunanNama] = useState('');
  const [editBangunanLokasi, setEditBangunanLokasi] = useState('');
  const [editBangunanKeterangan, setEditBangunanKeterangan] = useState('');

  // Modal Atur Ulang Tanggal Periode (untuk sekolah yang mulai kerja di bulan berbeda, misal November)
  const [isPeriodDateModalOpen, setIsPeriodDateModalOpen] = useState(false);
  const [periodStartInput, setPeriodStartInput] = useState('2026-11-02');
  const [periodEndMode, setPeriodEndMode] = useState<'endDate' | 'count'>('endDate');
  const [periodEndInput, setPeriodEndInput] = useState('2026-12-31');
  const [periodCountInput, setPeriodCountInput] = useState<number>(4);
  const [periodScope, setPeriodScope] = useState<'current' | 'all'>('current');

  // Editing Worker State
  const [editingWorker, setEditingWorker] = useState<{
    id: string;
    nama: string;
    tenagaKerja: string;
    kodeMtp: 'K' | 'T' | 'P';
    tempatTinggal: 'dalam_desa' | 'luar_desa';
    upahHarian: number;
    paraf?: string;
  } | null>(null);

  // Currently selected week data, guaranteed sorted K -> T -> P
  const currentAbsen = useMemo(() => {
    const found = weeksForCurrentBangunan.find((w) => w.id === selectedAbsenWeekId);
    const raw = found || weeksForCurrentBangunan[0] || DEFAULT_ABSEN_MINGGU_4;
    return {
      ...raw,
      pekerja: sortWorkersByRoleHierarchy(raw.pekerja || []),
    };
  }, [weeksForCurrentBangunan, selectedAbsenWeekId]);

  // Derived metadata for 2-week period - STRICTLY prioritize data entered in Pengaturan (profile)
  const pekerjaan = currentBangunan.nama || profile.judulPekerjaan || currentAbsen.proyek || 'Pekerjaan Bangunan';
  const namaSekolah = profile.namaSekolah || currentAbsen.namaSekolah || 'NAMA SEKOLAH';
  const alamat = profile.alamat
    ? `${profile.alamat}${profile.kecamatan ? `, ${profile.kecamatan}` : ''}${profile.kabupaten ? `, ${profile.kabupaten}` : ''}`
    : (currentBangunan.lokasi || currentAbsen.lokasi || '-');
  const periodeKe = currentAbsen.periodeKe || currentAbsen.mingguKe || 1;
  const mggStart = (periodeKe - 1) * 2 + 1;
  const mggEnd = periodeKe * 2;

  // Jadwal otomatis DAK Fisik 2026 (19 Agustus - 31 Desember 2026)
  const currentSchedule = useMemo(() => {
    return (
      DAK_FISIK_PERIODS_2026.find((s) => s.periodeKe === periodeKe) ||
      DAK_FISIK_PERIODS_2026[0]
    );
  }, [periodeKe]);

  const pertanggal = useMemo(() => {
    const formatted = currentAbsen.hariTanggal
      ? formatToSlashDate(currentAbsen.hariTanggal)
      : '';
    if (
      formatted &&
      !formatted.includes('2023') &&
      !LEGACY_SHIFTED_PERIOD_DATES_2026.has(formatted)
    ) {
      return formatted;
    }
    return currentSchedule ? formatToSlashDate(currentSchedule.hariTanggal) : `Periode ${periodeKe} (Minggu ${mggStart} s.d ${mggEnd})`;
  }, [currentAbsen.hariTanggal, currentSchedule, periodeKe, mggStart, mggEnd]);

  const namaKepalaSekolah = profile.namaKepalaSekolah || currentAbsen.namaKepalaSekolah || 'Nama Kepala Sekolah';
  const nipKepalaSekolah = profile.nipKepalaSekolah || currentAbsen.nipKepalaSekolah || '-';
  const namaBendahara = profile.namaBendahara || currentAbsen.namaBendahara || 'Nama Bendahara';
  const nipBendahara = profile.nipBendahara || currentAbsen.nipBendahara || '-';
  const namaKetuaP2SP = profile.namaKetuaP2S || profile.namaPanitia || 'Ketua P2SP';
  const namaPelaksana = currentAbsen.namaPelaksana || profile.namaPelaksana || 'Pelaksana';

  // Grand Total of Wages for the 2-week period
  const grandTotalUpah = useMemo(() => {
    if (!currentAbsen) return 0;
    return currentAbsen.pekerja.reduce((sum, p) => sum + calculateUpahJumlah(p), 0);
  }, [currentAbsen]);

  // 1-Week vs 2-Week calculations & state
  const is1Week = formatRekapTukang === '1_minggu';
  const currentSubWeek = (selectedSubWeek as 1 | 2) || 1;
  const activeWeekNum = currentSubWeek === 1 ? mggStart : mggEnd;
  const activeWeekCols = useMemo(() => {
    return HARI_KERJA_2_MINGGU.filter((h) => h.weekGroup === currentSubWeek);
  }, [currentSubWeek]);

  // Grand Total for 1-Week format
  const grandTotalUpah1Minggu = useMemo(() => {
    if (!currentAbsen) return 0;
    return currentAbsen.pekerja.reduce(
      (sum, p) => sum + calculateUpahJumlahForWeek(p, currentSubWeek),
      0
    );
  }, [currentAbsen, currentSubWeek]);

  const totalHari1MingguAll = useMemo(() => {
    if (!currentAbsen) return 0;
    return currentAbsen.pekerja.reduce(
      (sum, p) => sum + calculateTotalHariForWeek(p.hariKerja, currentSubWeek),
      0
    );
  }, [currentAbsen, currentSubWeek]);

  // Active Grand Total depending on format
  const activeGrandTotal = is1Week ? grandTotalUpah1Minggu : grandTotalUpah;

  const pertanggal1Week = useMemo(() => {
    const split = splitPeriodRangeIntoSubWeeks(pertanggal, periodeKe);
    return formatToSlashDate(
      currentSubWeek === 1 ? split.subWeek1.hariTanggal : split.subWeek2.hariTanggal
    );
  }, [pertanggal, periodeKe, currentSubWeek]);

  // Daftar semua periode & sub-minggu dinamis milik bangunan aktif (mengikuti tanggal mulai masing-masing bangunan)
  const dynamicPeriodsForCurrentBangunan = useMemo(() => {
    return weeksForCurrentBangunan.map((w) => {
      const pNum = w.periodeKe || w.mingguKe || 1;
      const ms = (pNum - 1) * 2 + 1;
      const me = pNum * 2;
      const formattedRaw = w.hariTanggal ? formatToSlashDate(w.hariTanggal) : '';
      const resolvedRange =
        formattedRaw &&
        !formattedRaw.includes('2023') &&
        !LEGACY_SHIFTED_PERIOD_DATES_2026.has(formattedRaw)
          ? formattedRaw
          : DAK_FISIK_PERIODS_2026.find((s) => s.periodeKe === pNum)?.hariTanggal ||
            `Periode ${pNum}`;
      const subWeeks = splitPeriodRangeIntoSubWeeks(resolvedRange, pNum);
      return {
        weekId: w.id,
        periodeKe: pNum,
        mingguStart: ms,
        mingguEnd: me,
        hariTanggal: resolvedRange,
        subWeek1: subWeeks.subWeek1,
        subWeek2: subWeeks.subWeek2,
      };
    });
  }, [weeksForCurrentBangunan]);

  const realizedUpahBangunanIni = useMemo(() => {
    return weeksForCurrentBangunan.reduce((accWeek, week) => {
      const weekTotal = (week.pekerja || []).reduce(
        (accW, p) => accW + calculateUpahJumlah(p),
        0
      );
      return accWeek + weekTotal;
    }, 0);
  }, [weeksForCurrentBangunan]);

  const dynamicWeeksForCurrentBangunan = useMemo(() => {
    return dynamicPeriodsForCurrentBangunan.flatMap((p) => [
      {
        weekId: p.weekId,
        weekNum: p.subWeek1.mingguKe,
        periodeKe: p.periodeKe,
        subWeek: 1 as const,
        hariTanggal: p.subWeek1.hariTanggal,
        label: `Minggu ke-${p.subWeek1.mingguKe} (${p.subWeek1.hariTanggal})`,
      },
      {
        weekId: p.weekId,
        weekNum: p.subWeek2.mingguKe,
        periodeKe: p.periodeKe,
        subWeek: 2 as const,
        hariTanggal: p.subWeek2.hariTanggal,
        label: `Minggu ke-${p.subWeek2.mingguKe} (${p.subWeek2.hariTanggal})`,
      },
    ]);
  }, [dynamicPeriodsForCurrentBangunan]);

  const customPeriodPreview = useMemo(() => {
    return generateCustomPeriodSchedules({
      startDate: periodStartInput,
      endDate: periodEndMode === 'endDate' ? periodEndInput : undefined,
      jumlahPeriode: periodEndMode === 'count' ? periodCountInput : undefined,
    });
  }, [periodStartInput, periodEndMode, periodEndInput, periodCountInput]);

  const handleOpenPeriodDateModal = () => {
    const firstRange =
      dynamicPeriodsForCurrentBangunan[0]?.hariTanggal ||
      currentAbsen.hariTanggal ||
      '19/08/2026 s.d 01/09/2026';
    setPeriodStartInput(extractPeriodStartIsoDate(firstRange, '2026-11-02'));
    setPeriodEndMode('endDate');
    setPeriodEndInput('2026-12-31');
    setPeriodScope('current');
    setIsPeriodDateModalOpen(true);
  };

  const handleApplyCustomPeriodDates = (e: React.FormEvent) => {
    e.preventDefault();
    if (customPeriodPreview.length === 0) {
      showToast({
        type: 'warning',
        title: 'Tanggal Tidak Valid',
        message: 'Pastikan tanggal mulai (dan tanggal selesai) sudah diisi dengan benar.',
      });
      return;
    }
    const createdCount = regeneratePeriodsFromStartDate({
      startDate: periodStartInput,
      endDate: periodEndMode === 'endDate' ? periodEndInput : undefined,
      jumlahPeriode: periodEndMode === 'count' ? periodCountInput : undefined,
      scope: periodScope,
      targetBangunanId: currentBangunan.id,
    });
    setIsPeriodDateModalOpen(false);
    showToast({
      type: 'success',
      title: 'Tanggal Periode Diperbarui',
      message: `${createdCount} periode (14 hari/periode) berhasil diatur mulai ${customPeriodPreview[0].hariTanggal.split(' s.d ')[0]} untuk ${
        periodScope === 'all' ? 'semua bangunan' : currentBangunan.nama
      }.`,
    });
  };

  // Extract end date in DD/MM/YYYY for "Tanggal ....." at bottom right
  const tanggalTtdMingguan = useMemo(() => {
    const parts = pertanggal1Week.split(/s\.d|s\/d|-/i).map((s) => s.trim());
    const lastPart = parts[parts.length - 1] || pertanggal1Week;
    return formatToSlashDate(lastPart);
  }, [pertanggal1Week]);

  // --- REKAPAN SEMUA NAMA TUKANG & PEKERJA PROYEK ---
  const rekapSemuaTukang = useMemo(() => {
    const workerMap = new Map<
      string,
      {
        nama: string;
        tenagaKerja: string;
        kodeMtp: 'K' | 'T' | 'P';
        tempatTinggal: 'dalam_desa' | 'luar_desa';
        upahHarian: number;
        bangunanMap: Map<string, { id: string; nama: string; kode?: string; days: number; upah: number }>;
        totalHariKerja: number;
        totalUpahNominal: number;
        activePeriodsCount: number;
      }
    >();

    for (const week of uniqueAbsenTukangList) {
      const bId = week.bangunanId || 'bangunan-1';
      const bObj = bangunanList.find((b) => b.id === bId) || {
        id: bId,
        nama: week.proyek || 'Bangunan 1',
        kode: 'BG',
      };

      for (const p of week.pekerja || []) {
        const key = p.nama.trim().toUpperCase();
        if (!key) continue;

        let role = p.tenagaKerja || p.kategori || 'Pekerja';
        if (role.toLowerCase().includes('mandor')) role = 'Kepala Tukang';
        const kode = getKodeMtp(p);
        const daysInWeek = calculateTotalHari(p.hariKerja);
        const upahInWeek = daysInWeek * (p.upahHarian || 0);

        if (!workerMap.has(key)) {
          workerMap.set(key, {
            nama: key,
            tenagaKerja: role,
            kodeMtp: kode,
            tempatTinggal: p.tempatTinggal || 'dalam_desa',
            upahHarian: p.upahHarian || 100000,
            bangunanMap: new Map(),
            totalHariKerja: 0,
            totalUpahNominal: 0,
            activePeriodsCount: 0,
          });
        }

        const workerEntry = workerMap.get(key)!;
        if (p.upahHarian && p.upahHarian > workerEntry.upahHarian) {
          workerEntry.upahHarian = p.upahHarian;
        }
        if (kode === 'K' || (kode === 'T' && workerEntry.kodeMtp === 'P')) {
          workerEntry.kodeMtp = kode;
          workerEntry.tenagaKerja = role;
        }
        if (p.tempatTinggal) {
          workerEntry.tempatTinggal = p.tempatTinggal;
        }

        if (!workerEntry.bangunanMap.has(bId)) {
          workerEntry.bangunanMap.set(bId, {
            id: bId,
            nama: bObj.nama,
            kode: bObj.kode,
            days: 0,
            upah: 0,
          });
        }
        const bEntry = workerEntry.bangunanMap.get(bId)!;
        bEntry.days += daysInWeek;
        bEntry.upah += upahInWeek;

        workerEntry.totalHariKerja += daysInWeek;
        workerEntry.totalUpahNominal += upahInWeek;
        if (daysInWeek > 0) {
          workerEntry.activePeriodsCount += 1;
        }
      }
    }

    return Array.from(workerMap.values())
      .map((w) => ({
        ...w,
        bangunanList: Array.from(w.bangunanMap.values()),
      }))
      .sort((a, b) => {
        const rankMap: Record<'K' | 'T' | 'P', number> = { K: 1, T: 2, P: 3 };
        const diff = (rankMap[a.kodeMtp] || 3) - (rankMap[b.kodeMtp] || 3);
        if (diff !== 0) return diff;
        return a.nama.localeCompare(b.nama);
      });
  }, [uniqueAbsenTukangList, bangunanList]);

  // Filtered workers for the modal
  const filteredRekapTukang = useMemo(() => {
    return rekapSemuaTukang.filter((worker) => {
      // Search
      if (rekapSearch.trim()) {
        const query = rekapSearch.toLowerCase();
        const matchesName = worker.nama.toLowerCase().includes(query);
        const matchesRole = worker.tenagaKerja.toLowerCase().includes(query);
        const matchesBuilding = worker.bangunanList.some((b) => b.nama.toLowerCase().includes(query));
        if (!matchesName && !matchesRole && !matchesBuilding) return false;
      }
      // Building filter
      if (rekapBangunanFilter !== 'ALL') {
        const worksInSelected = worker.bangunanList.some((b) => b.id === rekapBangunanFilter);
        if (!worksInSelected) return false;
      }
      // Jabatan filter
      if (rekapJabatanFilter !== 'ALL') {
        if (worker.kodeMtp !== rekapJabatanFilter) return false;
      }
      // Asal filter
      if (rekapAsalFilter !== 'ALL') {
        if (worker.tempatTinggal !== rekapAsalFilter) return false;
      }
      return true;
    });
  }, [rekapSemuaTukang, rekapSearch, rekapBangunanFilter, rekapJabatanFilter, rekapAsalFilter]);

  // Statistics for Rekapan
  const rekapStats = useMemo(() => {
    const totalWorkers = rekapSemuaTukang.length;
    const totalKepalaTukang = rekapSemuaTukang.filter((w) => w.kodeMtp === 'K').length;
    const totalTukang = rekapSemuaTukang.filter((w) => w.kodeMtp === 'T').length;
    const totalPekerja = rekapSemuaTukang.filter((w) => w.kodeMtp === 'P').length;
    const totalDalamDesa = rekapSemuaTukang.filter((w) => w.tempatTinggal === 'dalam_desa').length;
    const totalLuarDesa = rekapSemuaTukang.filter((w) => w.tempatTinggal === 'luar_desa').length;
    const grandTotalDays = rekapSemuaTukang.reduce((sum, w) => sum + w.totalHariKerja, 0);
    const grandTotalWages = rekapSemuaTukang.reduce((sum, w) => sum + w.totalUpahNominal, 0);

    return {
      totalWorkers,
      totalKepalaTukang,
      totalTukang,
      totalPekerja,
      totalDalamDesa,
      totalLuarDesa,
      grandTotalDays,
      grandTotalWages,
    };
  }, [rekapSemuaTukang]);

  const handleExportExcelRekapTukang = () => {
    const rowsToExport = filteredRekapTukang.length > 0 ? filteredRekapTukang : rekapSemuaTukang;
    const todayStr = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const dataRows: (string | number)[][] = [
      ['REKAPITULASI DAFTAR NAMA TUKANG & TENAGA KERJA'],
      ['KEGIATAN PEMBANGUNAN / REHABILITASI GEDUNG SEKOLAH'],
      [],
      ['NAMA SEKOLAH', `:\t${namaSekolah}`],
      ['ALAMAT', `:\t${alamat}`],
      ['JUMLAH BANGUNAN', `:\t${bangunanList.length} Bangunan Proyek`],
      ['PERIODE DATA', `:\tAgustus - Desember 2026 (DAK Fisik)`],
      [],
      [
        'NO.',
        'NAMA TUKANG / PEKERJA',
        'JABATAN',
        'KODE',
        'TEMPAT TINGGAL',
        'PENUGASAN BANGUNAN',
        'UPAH / HARI',
        'TOTAL HARI KERJA',
        'TOTAL UPAH DITERIMA',
        'STATUS',
      ],
      ...rowsToExport.map((w, idx) => {
        const buildingsStr = w.bangunanList.map((b) => b.nama).join('; ');
        const roleLabel = w.kodeMtp === 'K' ? 'Kepala Tukang' : w.kodeMtp === 'T' ? 'Tukang' : 'Pekerja';
        const asalLabel = w.tempatTinggal === 'dalam_desa' ? 'Dalam Desa' : 'Luar Desa';
        return [
          idx + 1,
          w.nama,
          roleLabel,
          w.kodeMtp,
          asalLabel,
          buildingsStr,
          `Rp ${w.upahHarian.toLocaleString('id-ID')}`,
          formatDecimal(w.totalHariKerja),
          `Rp ${w.totalUpahNominal.toLocaleString('id-ID')}`,
          w.totalHariKerja > 0 ? 'Aktif Bekerja' : 'Terdaftar',
        ];
      }),
      [
        'TOTAL',
        `${rowsToExport.length} Orang Tenaga Kerja`,
        '',
        '',
        '',
        '',
        '',
        formatDecimal(rowsToExport.reduce((s, w) => s + w.totalHariKerja, 0)),
        `Rp ${rowsToExport.reduce((s, w) => s + w.totalUpahNominal, 0).toLocaleString('id-ID')}`,
        '',
      ],
      [],
      ['Catatan: K = Kepala Tukang, T = Tukang, P = Pekerja'],
      [],
      ['', '', '', '', 'Mengetahui;', '', '', '', 'Tanggal : ' + todayStr],
      ['Ketua P2SP', '', '', '', 'Pelaksana Proyek', '', '', '', 'Bendahara'],
      [],
      [],
      [],
      [namaKetuaP2SP, '', '', '', namaPelaksana, '', '', '', namaBendahara],
    ];

    const ws = XLSX.utils.aoa_to_sheet(dataRows);
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 9 } },
      { s: { r: 8 + rowsToExport.length + 1, c: 0 }, e: { r: 8 + rowsToExport.length + 1, c: 0 } },
    ];
    ws['!cols'] = [
      { wch: 6 },  // NO.
      { wch: 24 }, // NAMA
      { wch: 16 }, // JABATAN
      { wch: 8 },  // KODE
      { wch: 14 }, // ASAL
      { wch: 38 }, // BANGUNAN
      { wch: 16 }, // UPAH/HARI
      { wch: 16 }, // TOTAL HARI
      { wch: 20 }, // TOTAL UPAH
      { wch: 14 }, // STATUS
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Semua Tukang');
    XLSX.writeFile(wb, 'REKAPITULASI_DAFTAR_TUKANG_PROYEK.xlsx');
  };

  // Checkbox Selection & Handlers for Rekapan Tukang
  const isAllFilteredSelected = useMemo(() => {
    if (filteredRekapTukang.length === 0) return false;
    return filteredRekapTukang.every((w) => selectedRekapWorkers.includes(w.nama));
  }, [filteredRekapTukang, selectedRekapWorkers]);

  const handleToggleSelectWorker = (name: string) => {
    setSelectedRekapWorkers((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const handleToggleSelectAllRekap = () => {
    if (isAllFilteredSelected) {
      const visibleNames = new Set(filteredRekapTukang.map((w) => w.nama));
      setSelectedRekapWorkers((prev) => prev.filter((n) => !visibleNames.has(n)));
    } else {
      const visibleNames = filteredRekapTukang.map((w) => w.nama);
      setSelectedRekapWorkers((prev) => Array.from(new Set([...prev, ...visibleNames])));
    }
  };

  const handleDeleteSelectedRekap = () => {
    if (selectedRekapWorkers.length === 0) return;
    if (
      !confirm(
        `Apakah Anda yakin ingin menghapus ${selectedRekapWorkers.length} pekerja terpilih dari seluruh jadwal periode dan bangunan proyek?`
      )
    ) {
      return;
    }
    const count = selectedRekapWorkers.length;
    deleteWorkersGlobally(selectedRekapWorkers);
    setSelectedRekapWorkers([]);
    showToast({
      type: 'success',
      title: 'Pekerja Berhasil Dihapus',
      message: `${count} pekerja terpilih telah dihapus dari seluruh proyek.`,
    });
  };

  const handleDeleteSingleRekapWorker = (workerName: string) => {
    if (
      !confirm(
        `Apakah Anda yakin ingin menghapus pekerja "${workerName}" dari seluruh jadwal dan bangunan proyek?`
      )
    ) {
      return;
    }
    deleteWorkersGlobally([workerName]);
    setSelectedRekapWorkers((prev) => prev.filter((n) => n !== workerName));
    showToast({
      type: 'success',
      title: 'Pekerja Dihapus',
      message: `Pekerja "${workerName}" telah dihapus dari seluruh proyek.`,
    });
  };

  const handleOpenEditRekapWorker = (w: (typeof filteredRekapTukang)[0]) => {
    const roleLabel = w.kodeMtp === 'K' ? 'Kepala Tukang' : w.kodeMtp === 'T' ? 'Tukang' : 'Pekerja';
    setEditingRekapWorker({
      originalName: w.nama,
      nama: w.nama,
      tenagaKerja: roleLabel,
      kodeMtp: w.kodeMtp,
      tempatTinggal: w.tempatTinggal || 'dalam_desa',
      upahHarian: w.upahHarian || 100000,
    });
  };

  const handleSaveEditRekapWorker = () => {
    if (!editingRekapWorker) return;
    const cleanName = editingRekapWorker.nama.trim().toUpperCase();
    if (!cleanName) {
      alert('Nama tukang / pekerja tidak boleh kosong.');
      return;
    }
    if (editingRekapWorker.upahHarian <= 0) {
      alert('Upah harian harus lebih besar dari 0.');
      return;
    }

    updateWorkerGlobally(editingRekapWorker.originalName, {
      nama: cleanName,
      upahHarian: editingRekapWorker.upahHarian,
      tenagaKerja: editingRekapWorker.tenagaKerja,
      kodeMtp: editingRekapWorker.kodeMtp,
      tempatTinggal: editingRekapWorker.tempatTinggal,
    });

    if (editingRekapWorker.originalName !== cleanName) {
      setSelectedRekapWorkers((prev) =>
        prev.map((n) => (n === editingRekapWorker.originalName ? cleanName : n))
      );
    }

    setEditingRekapWorker(null);
    showToast({
      type: 'success',
      title: 'Data Pekerja Diperbarui',
      message: `Perubahan pada "${cleanName}" telah disimpan ke seluruh jadwal dan bangunan.`,
    });
  };

  const handleApplyBatchWage = () => {
    if (selectedRekapWorkers.length === 0) return;
    if (batchWageInput <= 0) {
      alert('Masukkan nominal upah yang valid.');
      return;
    }
    batchUpdateWorkersWage(selectedRekapWorkers, batchWageInput);
    setIsBatchWageOpen(false);
    showToast({
      type: 'success',
      title: 'Upah Massal Diperbarui',
      message: `Upah untuk ${selectedRekapWorkers.length} pekerja terpilih diset ke Rp ${batchWageInput.toLocaleString('id-ID')}/hari di seluruh jadwal.`,
    });
  };

  const handleBatchChangeDomisili = (domisili: 'dalam_desa' | 'luar_desa') => {
    if (selectedRekapWorkers.length === 0) return;
    batchUpdateWorkersProperties(selectedRekapWorkers, { tempatTinggal: domisili });
    showToast({
      type: 'success',
      title: 'Domisili Diperbarui',
      message: `${selectedRekapWorkers.length} pekerja terpilih diset ke ${domisili === 'dalam_desa' ? 'Dalam Desa' : 'Luar Desa'}.`,
    });
  };

  // Cycle Attendance: 1,00 -> 0,50 -> 0 (-) -> 1,00
  const handleToggleAttendance = (
    pekerjaId: string,
    day: keyof HariKerjaRecord,
    currentVal: number
  ) => {
    if (!currentAbsen) return;
    let nextVal = 1;
    if (currentVal === 1) nextVal = 0.5;
    else if (currentVal === 0.5) nextVal = 0;
    else nextVal = 1;

    updatePekerjaAttendance(currentAbsen.id, pekerjaId, day, nextVal);
  };

  // Pilih Minggu spesifik secara tersinkronisasi mengikuti jadwal bangunan aktif
  const handleSelectWeekNumber = (targetWeekNum: number) => {
    const dynamicItem = dynamicWeeksForCurrentBangunan.find(
      (s) => s.weekNum === targetWeekNum
    );
    if (dynamicItem) {
      setFormatRekapTukang('1_minggu');
      setSelectedSubWeek(dynamicItem.subWeek);
      setSelectedAbsenWeekId(dynamicItem.weekId);
      showToast({
        type: 'info',
        title: `Minggu Ke-${dynamicItem.weekNum}`,
        message: `Menampilkan rekapitulasi upah Minggu Ke-${dynamicItem.weekNum} (${dynamicItem.hariTanggal})`,
      });
      return;
    }

    const sched = ALL_WEEKS_2026.find((s) => s.weekNum === targetWeekNum);
    if (sched) {
      setFormatRekapTukang('1_minggu');
      setSelectedSubWeek(sched.subWeek);
      const matchedWeek = weeksForCurrentBangunan.find(
        (w) => (w.periodeKe || w.mingguKe || 1) === sched.periodeKe
      );
      if (matchedWeek) {
        setSelectedAbsenWeekId(matchedWeek.id);
      } else {
        const periodSched = DAK_FISIK_PERIODS_2026.find(
          (p) => p.periodeKe === sched.periodeKe
        );
        const newId = `absen-${currentBangunan.id}-p${sched.periodeKe}`;
        const baseWorkers = (weeksForCurrentBangunan[0]?.pekerja || currentAbsen.pekerja || []).map((p) => ({
          ...p,
          id: `${p.id}-p${sched.periodeKe}`,
          hariKerja: { ...p.hariKerja },
        }));
        useLpjStore.setState((state) => ({
          absenTukangList: [
            ...state.absenTukangList,
            {
              id: newId,
              bangunanId: currentBangunan.id,
              proyek: currentBangunan.nama,
              lokasi: currentBangunan.lokasi || '',
              periodeKe: sched.periodeKe,
              mingguKe: sched.periodeKe,
              hariTanggal: periodSched?.hariTanggal || sched.hariTanggal,
              pekerja: baseWorkers,
              hariLibur: ['m1_7', 'm2_7'],
            },
          ],
          selectedAbsenWeekId: newId,
        }));
      }
      showToast({
        type: 'info',
        title: `Minggu Ke-${sched.weekNum}`,
        message: `Menampilkan rekapitulasi upah Minggu Ke-${sched.weekNum} (${sched.hariTanggal})`,
      });
    }
  };

  const handleAddWorkerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAbsen || !newWorkerNama.trim()) return;

    addPekerjaToAbsen(
      currentAbsen.id,
      newWorkerTenagaKerja,
      newWorkerNama.trim(),
      newWorkerUpah,
      newWorkerTenagaKerja,
      newWorkerKodeMtp,
      newWorkerTempatTinggal
    );

    setNewWorkerNama('');
    setIsAddWorkerOpen(false);
  };

  const handleSaveEditWorker = () => {
    if (!currentAbsen || !editingWorker) return;
    updatePekerjaInfo(currentAbsen.id, editingWorker.id, {
      nama: editingWorker.nama.toUpperCase(),
      upahHarian: editingWorker.upahHarian,
      kategori: editingWorker.tenagaKerja,
      tenagaKerja: editingWorker.tenagaKerja,
      kodeMtp: editingWorker.kodeMtp,
      tempatTinggal: editingWorker.tempatTinggal,
      paraf: editingWorker.paraf,
    });
    setEditingWorker(null);
  };

  const handleAddBangunanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBangunanNama.trim()) return;
    addBangunan(
      newBangunanNama.trim(),
      newBangunanKeterangan.trim(),
      newBangunanLokasi.trim(),
      newBangunanDonorId || undefined
    );
    showToast({
      type: 'success',
      title: 'Bangunan Disimpan',
      message: `Bangunan "${newBangunanNama.trim()}" berhasil dibuat dan siap diisi daftar upah tukang.`,
    });
    setNewBangunanNama('');
    setNewBangunanLokasi('');
    setNewBangunanKeterangan('');
    setIsAddBangunanOpen(false);
  };

  const handleStartEditBangunan = (b: BangunanProyek) => {
    setEditingBangunanId(b.id);
    setEditBangunanNama(b.nama);
    setEditBangunanLokasi(b.lokasi || '');
    setEditBangunanKeterangan(b.keterangan || '');
  };

  const handleSaveEditBangunan = () => {
    if (!editingBangunanId || !editBangunanNama.trim()) return;
    updateBangunan(editingBangunanId, {
      nama: editBangunanNama.trim(),
      lokasi: editBangunanLokasi.trim(),
      keterangan: editBangunanKeterangan.trim(),
    });
    showToast({
      type: 'success',
      title: 'Bangunan Diperbarui',
      message: `Data bangunan "${editBangunanNama.trim()}" telah disimpan.`,
    });
    setEditingBangunanId(null);
  };

  const handleDeleteBangunan = (id: string, nama: string) => {
    if (bangunanList.length <= 1) {
      alert('Tidak dapat menghapus. Minimal harus ada 1 bangunan dalam sistem.');
      return;
    }
    if (
      !confirm(
        `Apakah Anda yakin ingin menghapus bangunan "${nama}" beserta seluruh daftar upah tukang di dalamnya?`
      )
    ) {
      return;
    }
    deleteBangunan(id);
    showToast({
      type: 'info',
      title: 'Bangunan Dihapus',
      message: `Bangunan "${nama}" telah dihapus.`,
    });
  };

  const handleCreateNewWeek = () => {
    const maxPeriodeNum = weeksForCurrentBangunan.reduce(
      (max, w) => Math.max(max, w.periodeKe || w.mingguKe || 0),
      0
    );
    const nextPeriodeNum = maxPeriodeNum + 1;
    addNewAbsenWeek(nextPeriodeNum, undefined, currentBangunan.id);
    showToast({
      type: 'success',
      title: 'Periode 2 Minggu Dibuat',
      message: `Periode ke-${nextPeriodeNum} (Minggu ${(nextPeriodeNum - 1) * 2 + 1} & ${nextPeriodeNum * 2}) untuk ${currentBangunan.nama} berhasil ditambahkan.`,
    });
  };

  const handleFillFullAttendance = () => {
    if (!currentAbsen) return;

    if (is1Week) {
      if (
        !confirm(
          `Isi semua pekerja dengan kehadiran penuh 6 hari kerja untuk Minggu ke-${activeWeekNum} (Hari I s.d VI = 1,00, Hari VII = -)?`
        )
      )
        return;

      const weekLiburKey = currentSubWeek === 1 ? 'm1_7' : 'm2_7';
      useLpjStore.setState((state) => ({
        absenTukangList: state.absenTukangList.map((w) => {
          if (w.id !== currentAbsen.id) return w;
          const currentLibur = w.hariLibur || [];
          const updatedLibur = currentLibur.includes(weekLiburKey as any)
            ? currentLibur
            : [...currentLibur, weekLiburKey as any];
          return {
            ...w,
            hariLibur: updatedLibur,
            pekerja: w.pekerja.map((p) => {
              const updatedHari = { ...p.hariKerja };
              if (currentSubWeek === 1) {
                updatedHari.m1_1 = 1;
                updatedHari.m1_2 = 1;
                updatedHari.m1_3 = 1;
                updatedHari.m1_4 = 1;
                updatedHari.m1_5 = 1;
                updatedHari.m1_6 = 1;
                updatedHari.m1_7 = 0;
              } else {
                updatedHari.m2_1 = 1;
                updatedHari.m2_2 = 1;
                updatedHari.m2_3 = 1;
                updatedHari.m2_4 = 1;
                updatedHari.m2_5 = 1;
                updatedHari.m2_6 = 1;
                updatedHari.m2_7 = 0;
              }
              return { ...p, hariKerja: updatedHari };
            }),
          };
        }),
      }));
      showToast({
        type: 'success',
        title: 'Kehadiran Diisi Penuh',
        message: `Seluruh pekerja diset hadir penuh 6 hari kerja untuk Minggu ke-${activeWeekNum}.`,
      });
      return;
    }

    if (
      !confirm(
        'Isi semua pekerja dengan kehadiran penuh 12 hari (Minggu I & II Hari I s.d VI = 1,00, Hari VII = -)?'
      )
    )
      return;
    useLpjStore.setState((state) => ({
      absenTukangList: state.absenTukangList.map((w) => {
        if (w.id !== currentAbsen.id) return w;
        return {
          ...w,
          hariLibur: ['m1_7', 'm2_7'],
          pekerja: w.pekerja.map((p) => ({
            ...p,
            hariKerja: {
              m1_1: 1,
              m1_2: 1,
              m1_3: 1,
              m1_4: 1,
              m1_5: 1,
              m1_6: 1,
              m1_7: 0,
              m2_1: 1,
              m2_2: 1,
              m2_3: 1,
              m2_4: 1,
              m2_5: 1,
              m2_6: 1,
              m2_7: 0,
              senin: 1,
              selasa: 1,
              rabu: 1,
              kamis: 1,
              jumat: 1,
              sabtu: 1,
              minggu: 0,
            },
          })),
        };
      }),
    }));
    showToast({
      type: 'success',
      title: 'Kehadiran Diisi Penuh',
      message: 'Seluruh pekerja diset hadir penuh 12 hari kerja (2 minggu).',
    });
  };

  const handleResetToScreenshotDefault = () => {
    if (
      !confirm(
        'Sinkronkan jadwal periode DAK Fisik 2026 (19 Agustus s.d 31 Desember 2026) untuk semua bangunan proyek? Nama pekerja yang sudah Anda input per-bangunan akan tetap dipertahankan.'
      )
    )
      return;
    syncDakFisikSchedule();
    showToast({
      type: 'success',
      title: 'Jadwal 2026 Disinkronkan',
      message:
        'Semua 10 periode (19 Agustus s.d 31 Desember 2026) telah terisi otomatis dan siap dipilih untuk setiap bangunan.',
    });
  };

  // Export to Excel: Supports 1-Week (New UPAH MINGGUAN format) or 2-Week formats
  const handleExportExcelAbsen = () => {
    if (!currentAbsen) return;

    if (is1Week) {
      const dataRows: (string | number)[][] = [
        ['REKAPITULASI UPAH KERJA MINGGUAN'],
        [],
        ['BANGUNAN', `:\t${bangunanLabel} - ${currentBangunan.nama}`],
        ['PEKERJAAN', `:\t${currentBangunan.keterangan || currentBangunan.nama || pekerjaan}`],
        ['NAMA SEKOLAH', `:\t${namaSekolah}`],
        ['ALAMAT', `:\t${alamat}`],
        ['MINGGU KE', `:\t${getAngkaTerbilangMinggu(activeWeekNum)}`],
        ['PERTANGGAL', `:\t${pertanggal1Week}`],
        [],
        ['', '', 'Tempat Tinggal', '', '', '', '', ''],
        [
          'No',
          'Nama',
          'Dalam Desa',
          'Luar Desa',
          'K/T/P',
          'Hari Kerja',
          'Upah Perhari',
          'Tanda Tangan/Cap jempol',
        ],
        ...currentAbsen.pekerja.map((p, idx) => {
          const totalHari = calculateTotalHariForWeek(p.hariKerja, currentSubWeek);
          const mtp = p.kodeMtp || getKodeMtp(p);
          const isLuarDesa = p.tempatTinggal === 'luar_desa';
          return [
            idx + 1,
            p.nama,
            isLuarDesa ? '' : '✓',
            isLuarDesa ? '✓' : '',
            mtp,
            totalHari,
            `Rp ${p.upahHarian.toLocaleString('id-ID')}`,
            p.paraf && !/^\d+$/.test(p.paraf.trim()) ? p.paraf : '',
          ];
        }),
        [
          'Jumlah',
          '',
          '',
          '',
          '',
          totalHari1MingguAll,
          `Rp ${grandTotalUpah1Minggu.toLocaleString('id-ID')}`,
          '',
        ],
        [],
        ['Catatan', ''],
        ['K', 'Kepala Tukang'],
        ['T', 'Tukang'],
        ['P', 'Pekerja', '', '', '', '', `Tanggal : ${tanggalTtdMingguan}`, ''],
        [],
        ['', '', '', 'Mengetahui', '', '', '', ''],
        ['Ketua P2SP', '', '', 'Pelaksana', '', '', 'Bendahara', ''],
        [],
        [],
        [],
        [namaKetuaP2SP, '', '', namaPelaksana, '', '', namaBendahara, ''],
      ];

      const ws = XLSX.utils.aoa_to_sheet(dataRows);
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
        // Tempat Tinggal merge over Dalam Desa & Luar Desa (baris index 9)
        { s: { r: 9, c: 2 }, e: { r: 9, c: 3 } },
        // Jumlah row merge cols 0..4 (baris index 11 + jumlah pekerja)
        {
          s: { r: 11 + currentAbsen.pekerja.length, c: 0 },
          e: { r: 11 + currentAbsen.pekerja.length, c: 4 },
        },
        // Catatan header merge
        {
          s: { r: 13 + currentAbsen.pekerja.length, c: 0 },
          e: { r: 13 + currentAbsen.pekerja.length, c: 1 },
        },
      ];
      ws['!cols'] = [
        { wch: 6 },  // No
        { wch: 24 }, // Nama
        { wch: 13 }, // Dalam Desa
        { wch: 13 }, // Luar Desa
        { wch: 9 },  // K/T/P
        { wch: 12 }, // Hari Kerja
        { wch: 18 }, // Upah Perhari
        { wch: 26 }, // Tanda Tangan/Cap jempol
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `Upah Mgg ${activeWeekNum}`);
      const safeBangunanName = (currentBangunan.nama || 'BANGUNAN')
        .replace(/[^a-zA-Z0-9]/g, '_')
        .substring(0, 25);
      XLSX.writeFile(
        wb,
        `UPAH_MINGGUAN_${safeBangunanName}_Mgg${activeWeekNum}.xlsx`
      );
      return;
    }

    const dataRows: (string | number)[][] = [
      ['REKAPITULASI UPAH KERJA DUA MINGGUAN'],
      [],
      ['BANGUNAN', `:\t${bangunanLabel} - ${currentBangunan.nama}`],
      ['PEKERJAAN', `:\t${currentBangunan.keterangan || currentBangunan.nama || pekerjaan}`],
      ['NAMA SEKOLAH', `:\t${namaSekolah}`],
      ['ALAMAT', `:\t${alamat}`],
      ['PERIODE (2 MINGGU) KE', `:\t${periodeKe} (Minggu ke-${mggStart} s.d ${mggEnd})`],
      ['PERTANGGAL', `:\t${pertanggal}`],
      [],
      [
        'NO.',
        'NAMA TUKANG',
        'TENAGA KERJA',
        'MINGGU I (HARI 1 - 7)',
        '',
        '',
        '',
        '',
        '',
        '',
        'MINGGU II (HARI 8 - 14)',
        '',
        '',
        '',
        '',
        '',
        '',
        'JUMLAH',
        '',
        '',
        'PARAF',
      ],
      [
        '',
        '',
        '',
        'I',
        'II',
        'III',
        'IV',
        'V',
        'VI',
        'VII',
        'I',
        'II',
        'III',
        'IV',
        'V',
        'VI',
        'VII',
        'TENAGA',
        'UPAH/HARI',
        'UPAH 2 MGG',
        '',
      ],
      [
        '',
        '',
        '',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'O/H',
        'Org/2Mgg',
        '(Rp.)',
        '(Rp.)',
        '',
      ],
      ...currentAbsen.pekerja.map((p, idx) => {
        const totalHari = calculateTotalHari(p.hariKerja);
        const upah2Minggu = calculateUpahJumlah(p);
        return [
          idx + 1,
          p.nama,
          p.tenagaKerja || p.kategori,
          ...HARI_KERJA_2_MINGGU.map((col) =>
            formatDayCell(getDayValue(p.hariKerja, col.key))
          ),
          formatDecimal(totalHari),
          formatDecimal(p.upahHarian),
          formatDecimal(upah2Minggu),
          p.paraf && !/^\d+$/.test(p.paraf.trim()) ? p.paraf : '',
        ];
      }),
      [
        'JUMLAH UPAH DUA MINGGU (Rp.)',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        formatDecimal(grandTotalUpah),
        '',
      ],
      [],
      ['Mengetahui;', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'Lunas Bayar,'],
      ['Kepala Sekolah,', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'Bendahara,'],
      [],
      [],
      [],
      [namaKepalaSekolah, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', namaBendahara],
      [`NIP.${nipKepalaSekolah.replace(/\s+/g, '')}`, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', `NIP.${nipBendahara.replace(/\s+/g, '')}`],
    ];

    const ws = XLSX.utils.aoa_to_sheet(dataRows);

    // Merge ranges matching the 2-week period format
    ws['!merges'] = [
      // Title
      { s: { r: 0, c: 0 }, e: { r: 0, c: 20 } },
      // Header Table Merges:
      // NO.
      { s: { r: 8, c: 0 }, e: { r: 10, c: 0 } },
      // NAMA TUKANG
      { s: { r: 8, c: 1 }, e: { r: 10, c: 1 } },
      // TENAGA KERJA
      { s: { r: 8, c: 2 }, e: { r: 10, c: 2 } },
      // MINGGU I (Cols 3..9)
      { s: { r: 8, c: 3 }, e: { r: 8, c: 9 } },
      // MINGGU II (Cols 10..16)
      { s: { r: 8, c: 10 }, e: { r: 8, c: 16 } },
      // JUMLAH (Cols 17..19)
      { s: { r: 8, c: 17 }, e: { r: 8, c: 19 } },
      // PARAF
      { s: { r: 8, c: 20 }, e: { r: 10, c: 20 } },
      // Total Row: JUMLAH UPAH DUA MINGGU (Cols 0..18)
      {
        s: { r: 11 + currentAbsen.pekerja.length, c: 0 },
        e: { r: 11 + currentAbsen.pekerja.length, c: 18 },
      },
    ];

    ws['!cols'] = [
      { wch: 6 },  // NO.
      { wch: 20 }, // NAMA TUKANG
      { wch: 16 }, // TENAGA KERJA
      // MINGGU I
      { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 },
      // MINGGU II
      { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 },
      // JUMLAH
      { wch: 12 }, // TENAGA Org/2Mgg
      { wch: 16 }, // UPAH/HARI (Rp.)
      { wch: 18 }, // UPAH 2 MGG (Rp.)
      { wch: 14 }, // PARAF (Ruang Tanda Tangan)
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Upah P${periodeKe}`);
    const safeBangunanName = (currentBangunan.nama || 'BANGUNAN')
      .replace(/[^a-zA-Z0-9]/g, '_')
      .substring(0, 25);
    XLSX.writeFile(wb, `REKAPITULASI_UPAH_2_MINGGU_${safeBangunanName}_P${periodeKe}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Bangunan Proyek Selection & Management (Non-Printable) */}
      <div className="bg-gradient-to-r from-[#2c0944] via-[#210633] to-[#1a0429] border border-amber-400/40 rounded-2xl p-4 sm:p-5 shadow-2xl print:hidden space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center space-x-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0 shadow-inner">
              <Building2 className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center space-x-2.5 flex-wrap">
                <h2 className="text-sm font-extrabold text-white tracking-wide uppercase">
                  Daftar Upah Tukang per Bangunan
                </h2>
                <span className="px-2.5 py-0.5 text-[11px] font-extrabold rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  {bangunanList.length} Bangunan Tersimpan
                </span>
              </div>
              <p className="text-xs text-purple-200 mt-0.5">
                Setiap bangunan memiliki daftar upah dan absen pekerja mingguan tersendiri yang tersimpan otomatis.
              </p>
            </div>
          </div>

          {/* Action buttons: Tambah Bangunan & Kelola */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => {
                setNewBangunanNama('');
                setNewBangunanLokasi(profile.alamat ? `${profile.alamat}, ${profile.kabupaten || ''}` : '');
                setNewBangunanKeterangan('');
                setNewBangunanDonorId(currentBangunan.id);
                setIsAddBangunanOpen(true);
              }}
              className="flex items-center space-x-1.5 px-3.5 py-2 text-xs bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-purple-950 font-extrabold rounded-xl shadow-md transition transform active:scale-95 cursor-pointer"
              title="Buat daftar upah untuk bangunan baru"
            >
              <Plus className="w-4 h-4" />
              <span>+ Tambah Bangunan Baru</span>
            </button>

            <button
              onClick={() => setIsManageBangunanOpen(true)}
              className="flex items-center space-x-1.5 px-3 py-2 text-xs bg-purple-900/60 hover:bg-purple-800 text-purple-200 border border-purple-700/60 rounded-xl transition font-medium cursor-pointer"
              title="Kelola nama bangunan, lokasi, atau hapus"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-purple-300" />
              <span>Kelola Bangunan ({bangunanList.length})</span>
            </button>

            <button
              onClick={() => setIsRekapTukangModalOpen(true)}
              className="flex items-center space-x-2 px-3.5 py-2 text-xs bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-extrabold rounded-xl shadow-md transition transform active:scale-95 cursor-pointer border border-indigo-400/40"
              title="Rekapan seluruh nama tukang & pekerja yang digunakan di semua bangunan proyek"
            >
              <Users className="w-4 h-4 text-amber-300" />
              <span>📋 Rekapan Nama Tukang ({rekapSemuaTukang.length})</span>
            </button>
          </div>
        </div>

        {/* Building Selector Pills / Quick Switcher */}
        <div className="pt-2 border-t border-purple-800/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center space-x-2 shrink-0">
            <span className="text-xs text-purple-300 font-semibold flex items-center space-x-1">
              <Building className="w-3.5 h-3.5 text-amber-400" />
              <span>Bangunan Aktif:</span>
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 w-full">
            {bangunanList.map((b) => {
              const isSelected = b.id === currentBangunan.id;
              const weekCount = uniqueAbsenTukangList.filter(
                (w) => (w.bangunanId || 'bangunan-1') === b.id
              ).length;

              return (
                <button
                  key={b.id}
                  onClick={() => setSelectedBangunanId(b.id)}
                  className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer border ${
                    isSelected
                      ? 'bg-amber-400 text-purple-950 border-amber-300 shadow-lg font-bold'
                      : 'bg-purple-950/70 hover:bg-purple-900/80 text-purple-200 border-purple-800/80'
                  }`}
                >
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      isSelected ? 'bg-purple-950/20 text-purple-950 font-bold' : 'bg-purple-800/60 text-amber-300'
                    }`}
                  >
                    {b.kode || 'BG'}
                  </span>
                  <span className="truncate max-w-[240px]">{b.nama}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                      isSelected ? 'bg-purple-950/25 text-purple-950 font-bold' : 'bg-purple-800/40 text-purple-300'
                    }`}
                  >
                    {weekCount} Periode
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 1B: Upload & Acuan RAB PDF per Bangunan (Non-Printable, Referensi Saja) */}
      <RabPdfAcuanPanel
        currentBangunan={currentBangunan}
        realizedUpahBangunanIni={realizedUpahBangunanIni}
      />

      {/* Section 2: Week Toolbar for the selected building (Non-Printable) */}
      <div className="bg-[#240838]/90 border border-purple-800/60 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl print:hidden">
        {/* Left: Week Selector & Week Add for Current Building */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-purple-300 font-bold flex items-center space-x-1.5">
            <Calendar className="w-4 h-4 text-amber-400" />
            <span>{is1Week ? 'Menu Pilih Minggu:' : 'Pilih Periode (2 Minggu):'}</span>
          </label>

          <div className="relative">
            {!is1Week ? (
              <select
                value={currentAbsen.id}
                onChange={(e) => setSelectedAbsenWeekId(e.target.value)}
                className="appearance-none bg-[#160424] border border-purple-700/80 rounded-lg px-3 py-1.5 pr-8 text-xs font-semibold text-white focus:outline-none focus:border-amber-400 shadow-sm cursor-pointer"
              >
                {dynamicPeriodsForCurrentBangunan.map((p) => (
                  <option key={p.weekId} value={p.weekId}>
                    Periode {p.periodeKe} (Minggu {p.mingguStart} & {p.mingguEnd}) - {p.hariTanggal}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={activeWeekNum}
                onChange={(e) => handleSelectWeekNumber(Number(e.target.value))}
                className="appearance-none bg-[#160424] border border-cyan-500/80 rounded-lg px-3 py-1.5 pr-8 text-xs font-semibold text-white focus:outline-none focus:border-amber-400 shadow-sm cursor-pointer"
              >
                {dynamicWeeksForCurrentBangunan.map((item) => (
                  <option key={`mgg-${item.weekNum}-${item.weekId}`} value={item.weekNum}>
                    {item.label}
                  </option>
                ))}
              </select>
            )}
            <ChevronDown className="w-3.5 h-3.5 text-purple-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <button
            type="button"
            onClick={handleOpenPeriodDateModal}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-amber-400 hover:bg-amber-300 text-purple-950 rounded-lg transition border border-amber-500 cursor-pointer font-extrabold shadow-sm"
            title="Atur ulang tanggal mulai pembangunan (misal mulai November, Oktober, atau tanggal khusus sekolah ini)"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-purple-950" />
            <span>Atur Tanggal Periode</span>
          </button>

          <button
            onClick={handleCreateNewWeek}
            className="flex items-center space-x-1 px-3 py-1.5 text-xs bg-purple-800/70 hover:bg-purple-700 text-purple-200 rounded-lg transition border border-purple-600/50 cursor-pointer font-semibold"
            title={`Tambah Periode 2 Minggu Baru untuk ${currentBangunan.nama}`}
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>+ Periode (2 Minggu)</span>
          </button>

          <button
            onClick={handleFillFullAttendance}
            className="flex items-center space-x-1 px-2.5 py-1.5 text-xs bg-purple-900/60 hover:bg-purple-800 text-amber-300 rounded-lg transition border border-purple-700/50 cursor-pointer"
            title={
              is1Week
                ? `Set semua tukang hadir penuh 6 hari kerja untuk Minggu ke-${activeWeekNum}`
                : 'Set semua tukang hadir penuh 12 hari kerja (Hari 1 s/d 6 tiap minggu)'
            }
          >
            <CheckCheck className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {is1Week
                ? `Isi Hadir (Mgg ${activeWeekNum})`
                : 'Isi Hadir Penuh (12 Hari)'}
            </span>
          </button>

          <button
            onClick={handleResetToScreenshotDefault}
            className="flex items-center space-x-1 px-2.5 py-1.5 text-xs bg-purple-900/60 hover:bg-purple-800 text-amber-300 rounded-lg transition border border-amber-400/40 cursor-pointer font-semibold"
            title="Kembalikan seluruh jadwal 10 periode default (19 Agustus - 31 Desember 2026) untuk semua bangunan"
          >
            <RotateCcw className="w-3 h-3 text-amber-400" />
            <span>Default 19 Agt 2026</span>
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openProfileModal}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-purple-900/80 hover:bg-purple-800 text-amber-300 rounded-lg transition border border-amber-400/40 cursor-pointer font-bold shadow-xs"
            title="Buka Pengaturan Sekolah, Kepala Sekolah & Bendahara"
          >
            <Settings className="w-3.5 h-3.5 text-amber-400" />
            <span>Pengaturan</span>
          </button>

          <button
            onClick={() => setIsEditHeaderOpen(true)}
            className="flex items-center space-x-1 px-3 py-1.5 text-xs bg-purple-900/60 hover:bg-purple-800 text-purple-200 rounded-lg transition border border-purple-700/60 cursor-pointer"
            title="Edit Data Pekerjaan, Sekolah, Alamat & Penandatangan"
          >
            <Edit2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Edit Header & TTD</span>
          </button>

          <button
            onClick={() => setIsRekapTukangModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition font-bold shadow-sm cursor-pointer"
            title="Buka Rekapan Nama Tukang & Pekerja Proyek"
          >
            <Users className="w-3.5 h-3.5 text-indigo-200" />
            <span>📋 Rekapan Tukang ({rekapSemuaTukang.length})</span>
          </button>

          <button
            onClick={() => setIsAddWorkerOpen(true)}
            className="flex items-center space-x-1 px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition font-bold shadow-sm cursor-pointer"
            title="Tambah Pekerja ke Rekapitulasi"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Tambah Pekerja</span>
          </button>

          <button
            onClick={() => {
              reorderAllWorkersByRole();
              showToast({
                type: 'success',
                title: 'Urutan Otomatis K / T / P Aktif',
                message: 'Daftar tenaga kerja berhasil diurutkan rapi: Kepala Tukang (K) → Tukang (T) → Pekerja (P).',
              });
            }}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-amber-500 hover:bg-amber-400 text-purple-950 font-bold rounded-lg transition shadow-sm cursor-pointer"
            title="Urutkan otomatis urutan daftar tukang: Kepala Tukang (K) → Tukang (T) → Pekerja (P)"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Urutkan K / T / P</span>
          </button>

          <button
            onClick={handleExportExcelAbsen}
            className="flex items-center space-x-1 px-3 py-1.5 text-xs bg-emerald-800/80 hover:bg-emerald-700 text-emerald-100 rounded-lg transition border border-emerald-600/50 cursor-pointer"
            title={
              is1Week
                ? `Export Excel Rekapitulasi Upah 1 Minggu (Minggu ${activeWeekNum})`
                : 'Export Excel Rekapitulasi Upah 2 Mingguan'
            }
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={() =>
              triggerPrint(
                is1Week
                  ? `Rekapitulasi Upah Kerja 1 Minggu - ${currentBangunan.nama} - Minggu ${activeWeekNum}`
                  : `Rekapitulasi Upah Kerja 2 Minggu - ${currentBangunan.nama} - Periode ${periodeKe}`
              )
            }
            className="flex items-center space-x-1.5 px-3.5 py-1.5 text-xs bg-amber-400 hover:bg-amber-300 text-purple-950 rounded-lg transition font-extrabold shadow-sm cursor-pointer active:scale-95"
            title={
              is1Week
                ? 'Cetak format A4 / Simpan PDF Rekapitulasi Upah 1 Minggu'
                : 'Cetak format A4 / Simpan PDF Rekapitulasi Upah 2 Mingguan'
            }
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak / PDF</span>
          </button>
        </div>
      </div>

      {/* Section 2B: Format Selector Bar (Pilihan Format 1 Minggu / 2 Minggu) */}
      <div className="bg-gradient-to-r from-[#1b0328] via-[#28063b] to-[#1b0328] border-2 border-amber-400/70 rounded-xl p-3 sm:p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xl print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase tracking-wide">
            <SlidersHorizontal className="w-4 h-4 text-amber-400 shrink-0" />
            <span>PILIH FORMAT REKAPITULASI:</span>
          </span>

          {/* Toggle 1 Minggu vs 2 Minggu */}
          <div className="inline-flex rounded-lg p-1 bg-purple-950/90 border border-purple-700/70 shadow-inner">
            <button
              type="button"
              onClick={() => setFormatRekapTukang('1_minggu')}
              className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                formatRekapTukang === '1_minggu'
                  ? 'bg-amber-400 text-purple-950 shadow-md ring-1 ring-amber-300 font-extrabold'
                  : 'text-purple-300 hover:text-white hover:bg-purple-900/60'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Format 1 Mingguan (7 Hari)</span>
            </button>

            <button
              type="button"
              onClick={() => setFormatRekapTukang('2_minggu')}
              className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                formatRekapTukang === '2_minggu'
                  ? 'bg-amber-400 text-purple-950 shadow-md ring-1 ring-amber-300 font-extrabold'
                  : 'text-purple-300 hover:text-white hover:bg-purple-900/60'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Format 2 Mingguan (14 Hari)</span>
            </button>
          </div>
        </div>

        {/* Menu Tampilkan Minggu: Mengikuti persis minggu yang dipilih di menu Pilih Minggu */}
        {is1Week ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="text-xs text-amber-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
              <CalendarCheck className="w-4 h-4 text-cyan-300" />
              <span>Menu Tampilkan Minggu:</span>
            </label>
            <div className="relative">
              <select
                value={activeWeekNum}
                onChange={(e) => handleSelectWeekNumber(Number(e.target.value))}
                className="appearance-none bg-cyan-950/90 border border-cyan-400 text-cyan-200 font-bold text-xs rounded-lg px-3 py-1.5 pr-8 shadow-sm focus:outline-none focus:ring-1 focus:ring-cyan-300 cursor-pointer"
              >
                <option value={activeWeekNum}>
                  Minggu Ke-{activeWeekNum} Saja ({pertanggal1Week})
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-cyan-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <span className="text-[11px] text-cyan-300 font-medium bg-cyan-950/60 border border-cyan-800/60 px-2.5 py-1 rounded-md shadow-inner">
              ✓ Hanya Minggu Ke-{activeWeekNum} yang tampil di Rekap Upah Tukang
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="text-xs text-amber-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
              <CalendarCheck className="w-4 h-4 text-cyan-300" />
              <span>Menu Tampilkan Minggu:</span>
            </label>
            <div className="relative">
              <select
                value={activeWeekNum}
                onChange={(e) => handleSelectWeekNumber(Number(e.target.value))}
                className="appearance-none bg-[#160424] border border-purple-700/80 rounded-lg px-3 py-1.5 pr-8 text-xs font-semibold text-white focus:outline-none focus:border-amber-400 shadow-sm cursor-pointer"
              >
                <option value={mggStart}>
                  Minggu Ke-{mggStart} Saja
                </option>
                <option value={mggEnd}>
                  Minggu Ke-{mggEnd} Saja
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-purple-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <span className="text-xs text-purple-300 flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span>
                Format Aktif: <strong className="text-amber-300">14 Hari Kerja</strong> (Minggu {mggStart} & {mggEnd})
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Information Tip & Holiday Setting Bar */}
      <div className="bg-[#1f0630] border border-purple-700/40 rounded-xl p-3 text-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-md print:hidden">
        <div className="flex items-center space-x-2 text-purple-200">
          <Info className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {is1Week ? (
              <>
                <strong>Format 1 Minggu (7 Hari Kerja - Minggu Ke-{activeWeekNum}):</strong> Klik langsung sel kehadiran untuk mengubah: <span className="text-amber-300 font-bold">1,00</span> → <span className="text-cyan-300 font-bold">0,50</span> → <span className="text-red-400 font-bold">-</span>.
              </>
            ) : (
              <>
                <strong>Periode 2 Minggu (14 Hari):</strong> Terbagi atas <strong>Minggu I (Hari 1-7)</strong> dan <strong>Minggu II (Hari 8-14)</strong>. Klik langsung sel kehadiran untuk mengubah: <span className="text-amber-300 font-bold">1,00</span> → <span className="text-cyan-300 font-bold">0,50</span> → <span className="text-red-400 font-bold">-</span>.
              </>
            )}
          </span>
        </div>

        {/* Holiday toggling */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-[11px] text-purple-300 font-semibold">Tandai Libur:</span>
          
          {is1Week ? (
            <div className="flex items-center space-x-1 bg-purple-950/60 px-2 py-1 rounded-lg border border-purple-800/40">
              <span className="text-[10px] text-cyan-300 font-bold mr-1">Mgg {activeWeekNum}:</span>
              {activeWeekCols.map((h) => {
                const isLibur = (currentAbsen.hariLibur || []).includes(h.key);
                return (
                  <button
                    key={h.key}
                    onClick={() => toggleHariLibur(currentAbsen.id, h.key)}
                    className={`w-5 h-5 rounded text-[9px] font-bold transition flex items-center justify-center cursor-pointer ${
                      isLibur
                        ? 'bg-red-600 text-white ring-1 ring-red-400'
                        : 'bg-purple-900/80 text-purple-200 hover:bg-purple-800'
                    }`}
                    title={`Minggu ${activeWeekNum} Hari ${h.roman} (${h.dayName}): Klik untuk tandai libur`}
                  >
                    {h.roman}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="flex items-center space-x-1 bg-purple-950/60 px-2 py-1 rounded-lg border border-purple-800/40">
                <span className="text-[10px] text-amber-300 font-bold mr-1">M-I:</span>
                {HARI_KERJA_2_MINGGU.filter((h) => h.weekGroup === 1).map((h) => {
                  const isLibur = (currentAbsen.hariLibur || []).includes(h.key);
                  return (
                    <button
                      key={h.key}
                      onClick={() => toggleHariLibur(currentAbsen.id, h.key)}
                      className={`w-5 h-5 rounded text-[9px] font-bold transition flex items-center justify-center cursor-pointer ${
                        isLibur
                          ? 'bg-red-600 text-white ring-1 ring-red-400'
                          : 'bg-purple-900/80 text-purple-200 hover:bg-purple-800'
                      }`}
                      title={`Minggu I Hari ${h.roman} (${h.dayName}): Klik untuk tandai libur`}
                    >
                      {h.roman}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center space-x-1 bg-purple-950/60 px-2 py-1 rounded-lg border border-purple-800/40">
                <span className="text-[10px] text-cyan-300 font-bold mr-1">M-II:</span>
                {HARI_KERJA_2_MINGGU.filter((h) => h.weekGroup === 2).map((h) => {
                  const isLibur = (currentAbsen.hariLibur || []).includes(h.key);
                  return (
                    <button
                      key={h.key}
                      onClick={() => toggleHariLibur(currentAbsen.id, h.key)}
                      className={`w-5 h-5 rounded text-[9px] font-bold transition flex items-center justify-center cursor-pointer ${
                        isLibur
                          ? 'bg-red-600 text-white ring-1 ring-red-400'
                          : 'bg-purple-900/80 text-purple-200 hover:bg-purple-800'
                      }`}
                      title={`Minggu II Hari ${h.roman} (${h.dayName}): Klik untuk tandai libur`}
                    >
                      {h.roman}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Profile Synchronization Notice Bar */}
      <div className="bg-[#1a0428] border border-purple-800/60 rounded-xl px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2.5 shadow-sm print:hidden">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-purple-200">
          <div className="flex items-center space-x-1.5 font-bold text-amber-300">
            <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="uppercase">{namaSekolah}</span>
          </div>
          <div className="text-purple-300 text-[11px] flex items-center gap-1">
            <span className="text-purple-400">Kepala Sekolah:</span>
            <strong className="text-white">{namaKepalaSekolah}</strong>
            {nipKepalaSekolah && nipKepalaSekolah !== '-' && (
              <span className="font-mono text-purple-300">({nipKepalaSekolah})</span>
            )}
          </div>
          <div className="text-purple-300 text-[11px] flex items-center gap-1">
            <span className="text-purple-400">Bendahara:</span>
            <strong className="text-white">{namaBendahara}</strong>
            {nipBendahara && nipBendahara !== '-' && (
              <span className="font-mono text-purple-300">({nipBendahara})</span>
            )}
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <span className="text-[10px] text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-700/50 flex items-center gap-1">
            <Check className="w-3 h-3 text-emerald-400" />
            <span>Sesuai Pengaturan</span>
          </span>
          <button
            onClick={openProfileModal}
            className="inline-flex items-center space-x-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 bg-amber-400/15 hover:bg-amber-400/25 px-2.5 py-1 rounded-lg border border-amber-400/40 transition cursor-pointer"
          >
            <Settings className="w-3 h-3 text-amber-400" />
            <span>Ubah di Pengaturan</span>
          </button>
        </div>
      </div>

      {/* Quick Toggles for 1-Week Format */}
      {is1Week && (
        <div className="bg-[#1b052c]/90 border border-amber-500/40 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center space-x-2 text-xs text-amber-200">
            <span className="px-2 py-0.5 rounded bg-amber-400 text-purple-950 font-extrabold uppercase tracking-wider text-[10px]">
              Format Baru Upah Mingguan
            </span>
            <span>
              Klik langsung pada sel <strong>Dalam Desa / Luar Desa</strong>, <strong>K/T/P</strong>, atau <strong>Hari Kerja</strong> di tabel untuk mengubah cepat.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowKopIdentitas((v) => !v)}
              className={`px-3 py-1 rounded-lg font-semibold border transition cursor-pointer ${
                showKopIdentitas
                  ? 'bg-purple-800/80 text-amber-300 border-amber-400/50'
                  : 'bg-purple-950/60 text-purple-300 border-purple-800'
              }`}
            >
              {showKopIdentitas ? '✓ Info Sekolah & Periode: Tampil' : '+ Tampilkan Info Sekolah'}
            </button>
            <button
              type="button"
              onClick={() => setShowJumlahUpahCol((v) => !v)}
              className={`px-3 py-1 rounded-lg font-semibold border transition cursor-pointer ${
                showJumlahUpahCol
                  ? 'bg-emerald-800/80 text-emerald-200 border-emerald-400/50'
                  : 'bg-purple-950/60 text-purple-300 border-purple-800'
              }`}
            >
              {showJumlahUpahCol ? '✓ Kolom Total Upah: Tampil' : '+ Tampilkan Kolom Total Upah'}
            </button>
          </div>
        </div>
      )}

      {/* Printable Sheet: 1-Week (NEW UPAH MINGGUAN FORMAT) or 2-Week Format */}
      {is1Week ? (
        <div className="sheet-paper bg-white text-black font-sans rounded-xl shadow-2xl p-6 sm:p-8 border border-slate-300 print:shadow-none print:border-none print:m-0 print:p-0">
          {/* Title matching Screenshot_2026-10-31_210819_5601634e.png */}
          <div className="text-center mb-3.5 print:mb-2">
            <h2 className="text-base sm:text-lg md:text-xl print:text-sm font-bold uppercase tracking-wider text-black underline underline-offset-4 decoration-2 inline-block">
              REKAPITULASI UPAH KERJA MINGGUAN
            </h2>
          </div>

          {/* Project Metadata Section matching user screenshot */}
          {showKopIdentitas && (
            <div className="text-xs sm:text-[13px] print:text-[11px] leading-snug print:leading-tight mb-3.5 print:mb-2 font-sans text-black">
              <table className="border-none text-left">
                <tbody>
                  <tr>
                    <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black w-36">
                      BANGUNAN
                    </td>
                    <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                    <td className="py-0.5 print:py-0 text-black font-bold uppercase">
                      {bangunanLabel} {currentBangunan.kode ? `(${currentBangunan.kode})` : ''} - {currentBangunan.nama}
                    </td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                      PEKERJAAN
                    </td>
                    <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                    <td className="py-0.5 print:py-0 text-black font-normal">
                      {currentBangunan.keterangan || currentBangunan.nama || pekerjaan}
                    </td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                      NAMA SEKOLAH
                    </td>
                    <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                    <td className="py-0.5 print:py-0 text-black font-bold uppercase">
                      {namaSekolah}
                    </td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                      ALAMAT
                    </td>
                    <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                    <td className="py-0.5 print:py-0 text-black font-normal">
                      {alamat}
                    </td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                      MINGGU KE
                    </td>
                    <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                    <td className="py-0.5 print:py-0 text-black font-bold">
                      {getAngkaTerbilangMinggu(activeWeekNum)}
                    </td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                      PERTANGGAL
                    </td>
                    <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                    <td className="py-0.5 print:py-0 text-black font-normal">
                      {pertanggal1Week}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Table matching format_upah_tukang_e7129d51.png */}
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-xs sm:text-[13px] print:text-[11px] text-black font-sans">
              <thead>
                {/* Top Group Row: Only "Tempat Tinggal" above Dalam Desa & Luar Desa */}
                <tr>
                  <th className="border-none bg-transparent p-0" colSpan={2}></th>
                  <th
                    colSpan={2}
                    className="border border-black bg-[#cfe2f3] text-black font-bold py-1.5 px-2 text-center"
                  >
                    Tempat Tinggal
                  </th>
                  <th
                    className="border-none bg-transparent p-0"
                    colSpan={showJumlahUpahCol ? 6 : 5}
                  ></th>
                </tr>

                {/* Main Blue Header Row */}
                <tr className="bg-[#16537e] text-white font-bold text-center">
                  <th className="border border-black py-2 px-2 w-10 align-middle">No</th>
                  <th className="border border-black py-2 px-3 min-w-[160px] align-middle">
                    Nama
                  </th>
                  <th className="border border-black py-2 px-2 w-28 align-middle">
                    Dalam Desa
                  </th>
                  <th className="border border-black py-2 px-2 w-28 align-middle">
                    Luar Desa
                  </th>
                  <th
                    className="border border-black py-2 px-2 w-20 align-middle"
                    title="K = Kepala Tukang, T = Tukang, P = Pekerja"
                  >
                    K/T/P
                  </th>
                  <th className="border border-black py-2 px-2 w-24 align-middle">
                    Hari Kerja
                  </th>
                  <th className="border border-black py-2 px-3 w-36 align-middle">
                    Upah Perhari
                  </th>
                  {showJumlahUpahCol && (
                    <th className="border border-black py-2 px-3 w-36 align-middle">
                      Jumlah Upah
                    </th>
                  )}
                  <th className="border border-black py-2 px-3 min-w-[150px] w-44 align-middle">
                    Tanda Tangan/Cap jempol
                  </th>
                  <th className="border border-black py-2 px-2 w-16 align-middle print:hidden bg-slate-800 text-amber-300">
                    Aksi
                  </th>
                </tr>
              </thead>

              <tbody>
                {currentAbsen.pekerja.map((worker, idx) => {
                  const totalHari1Minggu = calculateTotalHariForWeek(
                    worker.hariKerja,
                    currentSubWeek
                  );
                  const upah1Minggu = calculateUpahJumlahForWeek(
                    worker,
                    currentSubWeek
                  );
                  const kodeMtp = getKodeMtp(worker);
                  const isLuarDesa = worker.tempatTinggal === 'luar_desa';
                  const isEvenRow = idx % 2 === 1;
                  const blueCellBg = isEvenRow ? 'bg-white' : 'bg-[#cfe2f3]';
                  const greenCellBg = 'bg-[#d9ead3]';

                  return (
                    <tr
                      key={`${worker.id}-${idx}`}
                      className="border-b border-black transition-colors"
                    >
                      {/* No */}
                      <td
                        className={`border border-black py-1.5 px-2 text-center font-medium ${blueCellBg}`}
                      >
                        {idx + 1}
                      </td>

                      {/* Nama */}
                      <td
                        className={`border border-black py-1.5 px-3 text-left font-medium uppercase whitespace-nowrap ${blueCellBg}`}
                      >
                        {worker.nama}
                      </td>

                      {/* Dalam Desa */}
                      <td
                        onClick={() =>
                          updatePekerjaInfo(currentAbsen.id, worker.id, {
                            tempatTinggal: 'dalam_desa',
                          })
                        }
                        className={`border border-black py-1.5 px-2 text-center font-bold cursor-pointer select-none hover:opacity-80 ${blueCellBg}`}
                        title="Klik untuk pilih Tempat Tinggal: Dalam Desa"
                      >
                        {!isLuarDesa ? '✓' : ''}
                      </td>

                      {/* Luar Desa */}
                      <td
                        onClick={() =>
                          updatePekerjaInfo(currentAbsen.id, worker.id, {
                            tempatTinggal: 'luar_desa',
                          })
                        }
                        className={`border border-black py-1.5 px-2 text-center font-bold cursor-pointer select-none hover:opacity-80 ${blueCellBg}`}
                        title="Klik untuk pilih Tempat Tinggal: Luar Desa"
                      >
                        {isLuarDesa ? '✓' : ''}
                      </td>

                      {/* K/T/P */}
                      <td
                        onClick={() => {
                          const nextCode: 'K' | 'T' | 'P' =
                            kodeMtp === 'K' ? 'T' : kodeMtp === 'T' ? 'P' : 'K';
                          const nextRole =
                            nextCode === 'K'
                              ? 'Kepala Tukang'
                              : nextCode === 'T'
                              ? 'Tukang'
                              : 'Pekerja';
                          const nextKategori =
                            nextCode === 'K'
                              ? 'Kepala Tukang'
                              : nextCode === 'T'
                              ? 'Tukang'
                              : 'Pekerja';
                          updatePekerjaInfo(currentAbsen.id, worker.id, {
                            kodeMtp: nextCode,
                            tenagaKerja: nextRole,
                            kategori: nextKategori,
                          });
                        }}
                        className={`border border-black py-1.5 px-2 text-center font-bold cursor-pointer select-none hover:opacity-80 ${blueCellBg}`}
                        title="Klik untuk mengganti kode K (Kepala Tukang) / T (Tukang) / P (Pekerja)"
                      >
                        {kodeMtp}
                      </td>

                      {/* Hari Kerja */}
                      <td
                        className={`border border-black py-1 px-2 text-center font-semibold ${blueCellBg}`}
                      >
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            type="button"
                            onClick={() =>
                              setWorkerTotalHariKerja(
                                currentAbsen.id,
                                worker.id,
                                Math.max(0, totalHari1Minggu - 1),
                                currentSubWeek
                              )
                            }
                            className="w-4 h-4 rounded bg-black/10 hover:bg-black/20 text-black text-[10px] font-bold flex items-center justify-center print:hidden cursor-pointer"
                            title="Kurangi 1 hari kerja"
                          >
                            -
                          </button>
                          <span className="min-w-[20px] text-center">
                            {formatDecimal(totalHari1Minggu)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setWorkerTotalHariKerja(
                                currentAbsen.id,
                                worker.id,
                                Math.min(7, totalHari1Minggu + 1),
                                currentSubWeek
                              )
                            }
                            className="w-4 h-4 rounded bg-black/10 hover:bg-black/20 text-black text-[10px] font-bold flex items-center justify-center print:hidden cursor-pointer"
                            title="Tambah 1 hari kerja"
                          >
                            +
                          </button>
                        </div>
                      </td>

                      {/* Upah Perhari (Green column matching image) */}
                      <td
                        className={`border border-black py-1.5 px-2.5 text-right font-medium tabular-nums whitespace-nowrap ${greenCellBg}`}
                      >
                        <div className="flex items-center justify-between">
                          <span>Rp</span>
                          <span>{formatDecimal(worker.upahHarian)}</span>
                        </div>
                      </td>

                      {/* Optional Jumlah Upah 1 Minggu */}
                      {showJumlahUpahCol && (
                        <td
                          className={`border border-black py-1.5 px-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${greenCellBg}`}
                        >
                          <div className="flex items-center justify-between">
                            <span>Rp</span>
                            <span>{formatDecimal(upah1Minggu)}</span>
                          </div>
                        </td>
                      )}

                      {/* Tanda Tangan / Cap jempol (Green column matching image) */}
                      <td
                        className={`border border-black py-2 px-2 text-center font-normal h-8 sm:h-9 print:h-7 ${greenCellBg}`}
                      >
                        {worker.paraf && !/^\d+$/.test(worker.paraf.trim())
                          ? worker.paraf
                          : ''}
                      </td>

                      {/* Aksi (print:hidden) */}
                      <td className="border border-black py-1 px-1 text-center print:hidden bg-slate-50">
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingWorker({
                                id: worker.id,
                                nama: worker.nama,
                                tenagaKerja: worker.tenagaKerja || worker.kategori,
                                kodeMtp: getKodeMtp(worker),
                                tempatTinggal: worker.tempatTinggal || 'dalam_desa',
                                upahHarian: worker.upahHarian,
                                paraf: worker.paraf,
                              })
                            }
                            className="p-1 text-blue-600 hover:bg-blue-100 rounded transition cursor-pointer"
                            title="Edit pekerja"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                confirm(
                                  `Hapus pekerja ${worker.nama} dari daftar periode ini?`
                                )
                              ) {
                                deletePekerjaFromAbsen(currentAbsen.id, worker.id);
                              }
                            }}
                            className="p-1 text-red-600 hover:bg-red-100 rounded transition cursor-pointer"
                            title="Hapus pekerja"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {/* Footer Row: Jumlah */}
                <tr className="font-bold text-black">
                  <td
                    colSpan={5}
                    className="border border-black bg-[#cfe2f3] py-2 px-3 text-center font-bold"
                  >
                    Jumlah
                  </td>
                  <td className="border border-black bg-[#cfe2f3] py-2 px-2 text-center font-bold tabular-nums">
                    {formatDecimal(totalHari1MingguAll)}
                  </td>
                  <td className="border border-black bg-[#d9ead3] py-2 px-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                    <div className="flex items-center justify-between">
                      <span>Rp</span>
                      <span>
                        {formatDecimal(
                          showJumlahUpahCol
                            ? currentAbsen.pekerja.reduce(
                                (acc, w) => acc + (w.upahHarian || 0),
                                0
                              )
                            : grandTotalUpah1Minggu
                        )}
                      </span>
                    </div>
                  </td>
                  {showJumlahUpahCol && (
                    <td className="border border-black bg-[#d9ead3] py-2 px-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                      <div className="flex items-center justify-between">
                        <span>Rp</span>
                        <span>{formatDecimal(grandTotalUpah1Minggu)}</span>
                      </div>
                    </td>
                  )}
                  <td className="border border-black bg-[#d9ead3] py-2 px-2 text-center"></td>
                  <td className="border border-black bg-slate-50 py-2 px-1 print:hidden"></td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Bottom Section matching format_upah_tukang_e7129d51.png: Catatan M/T/P & Tanggal */}
          <div className="mt-4 print:mt-3 flex flex-col sm:flex-row sm:items-start justify-between gap-4 text-xs sm:text-[13px] print:text-[11px] text-black font-sans break-inside-avoid">
            {/* Left: Catatan K/T/P */}
            <div>
              <p className="font-bold mb-0.5">Catatan:</p>
              <table className="border-none text-left">
                <tbody>
                  <tr>
                    <td className="font-semibold pr-3 py-0">K</td>
                    <td className="py-0">Kepala Tukang</td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-3 py-0">T</td>
                    <td className="py-0">Tukang</td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-3 py-0">P</td>
                    <td className="py-0">Pekerja</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Right: Tanggal DD/MM/YYYY */}
            <div className="sm:pr-12 print:pr-8 pt-1">
              <p className="font-medium">
                Tanggal : <span className="font-semibold">{tanggalTtdMingguan}</span>
              </p>
            </div>
          </div>

          {/* Mengetahui & 3 Signatures: Ketua P2SP, Pelaksana, Bendahara */}
          <div className="mt-4 print:mt-3 text-xs sm:text-[13px] print:text-[11px] text-black font-sans break-inside-avoid page-break-inside-avoid">
            <p className="text-center font-medium mb-2">Mengetahui</p>
            <div className="grid grid-cols-3 gap-4 text-center">
              {/* Ketua P2SP */}
              <div>
                <p className="font-medium">Ketua P2SP</p>
                <div className="h-14 sm:h-16 print:h-12" />
                <p className="font-bold underline uppercase">{namaKetuaP2SP}</p>
              </div>

              {/* Pelaksana */}
              <div>
                <p className="font-medium">Pelaksana</p>
                <div className="h-14 sm:h-16 print:h-12" />
                <p className="font-bold underline uppercase">{namaPelaksana}</p>
              </div>

              {/* Bendahara */}
              <div>
                <p className="font-medium">Bendahara</p>
                <div className="h-14 sm:h-16 print:h-12" />
                <p className="font-bold underline uppercase">{namaBendahara}</p>
                {nipBendahara && nipBendahara !== '-' && (
                  <p className="text-[11px] print:text-[10px] tabular-nums">
                    NIP. {nipBendahara}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="sheet-paper bg-white text-black font-sans rounded-xl shadow-2xl p-6 sm:p-8 border border-slate-300 print:shadow-none print:border-none print:m-0 print:p-0">
          {/* Document Title */}
          <div className="text-center mb-3 print:mb-1.5">
            <h2 className="text-sm sm:text-base md:text-lg print:text-sm font-bold uppercase tracking-wider text-black border-b-2 border-black pb-0.5 inline-block">
              REKAPITULASI UPAH KERJA DUA MINGGUAN
            </h2>
            <p className="text-xs print:text-[11px] text-slate-700 mt-0.5 font-semibold">
              {`(PERIODE DUA MINGGU: MINGGU KE-${mggStart} S.D. KE-${mggEnd})`}
            </p>
          </div>

          {/* Project Metadata Section */}
          <div className="text-xs sm:text-[13px] print:text-[11px] leading-snug print:leading-tight mb-3 print:mb-1.5 font-sans text-black">
            <table className="border-none text-left">
              <tbody>
                <tr>
                  <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black w-36">
                    BANGUNAN
                  </td>
                  <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                  <td className="py-0.5 print:py-0 text-black font-bold uppercase">
                    {bangunanLabel} {currentBangunan.kode ? `(${currentBangunan.kode})` : ''} - {currentBangunan.nama}
                  </td>
                </tr>
                <tr>
                  <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                    PEKERJAAN
                  </td>
                  <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                  <td className="py-0.5 print:py-0 text-black font-normal">{currentBangunan.keterangan || currentBangunan.nama || pekerjaan}</td>
                </tr>
                <tr>
                  <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                    NAMA SEKOLAH
                  </td>
                  <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                  <td className="py-0.5 print:py-0 text-black font-bold uppercase">
                    {namaSekolah}
                  </td>
                </tr>
                <tr>
                  <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                    ALAMAT
                  </td>
                  <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                  <td className="py-0.5 print:py-0 text-black font-normal">{alamat}</td>
                </tr>
                <tr>
                  <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                    PERIODE (2 MINGGU) KE
                  </td>
                  <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                  <td className="py-0.5 print:py-0 text-black font-bold">
                    {periodeKe}{' '}
                    <span className="font-normal text-slate-700">
                      (Minggu ke-{mggStart} s.d {mggEnd})
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="font-semibold pr-2.5 py-0.5 print:py-0 whitespace-nowrap text-black">
                    PERTANGGAL
                  </td>
                  <td className="pr-2 py-0.5 print:py-0 text-black">:</td>
                  <td className="py-0.5 print:py-0 text-black font-normal">
                    {pertanggal}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* 2-Week Table (14 Days) */}
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse border border-black text-xs sm:text-[13px] print:text-[10px] text-black font-sans">
              <thead>
                <tr className="border-b border-black font-bold bg-white text-black text-center">
                  <th
                    rowSpan={3}
                    className="border border-black px-1.5 py-1 print:py-0.5 text-center w-7 align-middle"
                  >
                    NO.
                  </th>
                  <th
                    rowSpan={3}
                    className="border border-black px-2 py-1 print:py-0.5 text-center min-w-[130px] align-middle"
                  >
                    NAMA TUKANG
                  </th>
                  <th
                    rowSpan={3}
                    className="border border-black px-1.5 py-1 print:py-0.5 text-center min-w-[95px] align-middle"
                  >
                    TENAGA KERJA
                  </th>
                  <th
                    colSpan={7}
                    className="border border-black py-1 print:py-0.5 px-1 text-center font-bold tracking-wide bg-slate-100/80"
                  >
                    MINGGU I (HARI 1 - 7)
                  </th>
                  <th
                    colSpan={7}
                    className="border border-black py-1 print:py-0.5 px-1 text-center font-bold tracking-wide bg-slate-200/70"
                  >
                    MINGGU II (HARI 8 - 14)
                  </th>
                  <th
                    colSpan={3}
                    className="border border-black py-1 print:py-0.5 px-1 text-center font-bold tracking-wide bg-slate-100/80"
                  >
                    JUMLAH
                  </th>
                  <th
                    rowSpan={3}
                    className="border border-black px-1.5 py-1 print:py-0.5 text-center min-w-[65px] sm:min-w-[80px] w-16 sm:w-20 print:w-16 align-middle font-bold tracking-wide"
                  >
                    PARAF
                  </th>
                  <th
                    rowSpan={3}
                    className="border border-black px-1.5 py-1 text-center w-10 align-middle print:hidden bg-slate-50"
                  >
                    AKSI
                  </th>
                </tr>

                <tr className="border-b border-black font-bold bg-white text-black text-center">
                  {HARI_KERJA_2_MINGGU.filter((h) => h.weekGroup === 1).map((h) => {
                    const isLibur = (currentAbsen.hariLibur || []).includes(h.key);
                    return (
                      <th
                        key={h.key}
                        onClick={() => toggleHariLibur(currentAbsen.id, h.key)}
                        className={`border border-black py-1 print:py-0.5 px-0.5 w-7 text-center cursor-pointer transition select-none ${
                          isLibur
                            ? 'bg-red-50 text-red-700'
                            : 'hover:bg-slate-100 bg-slate-100/50'
                        }`}
                        title={`Minggu I Hari ${h.roman} (${h.dayName}): Klik untuk tandai libur`}
                      >
                        {h.roman}
                      </th>
                    );
                  })}
                  {HARI_KERJA_2_MINGGU.filter((h) => h.weekGroup === 2).map((h) => {
                    const isLibur = (currentAbsen.hariLibur || []).includes(h.key);
                    return (
                      <th
                        key={h.key}
                        onClick={() => toggleHariLibur(currentAbsen.id, h.key)}
                        className={`border border-black py-1 print:py-0.5 px-0.5 w-7 text-center cursor-pointer transition select-none ${
                          isLibur
                            ? 'bg-red-50 text-red-700'
                            : 'hover:bg-slate-100 bg-slate-200/50'
                        }`}
                        title={`Minggu II Hari ${h.roman} (${h.dayName}): Klik untuk tandai libur`}
                      >
                        {h.roman}
                      </th>
                    );
                  })}
                  <th className="border border-black py-1 print:py-0.5 px-1 text-center min-w-[65px]">
                    TENAGA
                  </th>
                  <th className="border border-black py-1 print:py-0.5 px-1.5 text-center min-w-[90px]">
                    UPAH/HARI
                  </th>
                  <th className="border border-black py-1 print:py-0.5 px-1.5 text-center min-w-[105px]">
                    UPAH 2 MGG
                  </th>
                </tr>

                <tr className="border-b border-black font-semibold bg-white text-black text-center text-[10px] print:text-[8.5px]">
                  {HARI_KERJA_2_MINGGU.map((h) => (
                    <th
                      key={`unit-${h.key}`}
                      className="border border-black py-0.5 print:py-0 px-0.5 text-center font-normal"
                    >
                      O/H
                    </th>
                  ))}
                  <th className="border border-black py-0.5 print:py-0 px-1 text-center font-normal">
                    Org/2Mgg
                  </th>
                  <th className="border border-black py-0.5 print:py-0 px-1 text-center font-normal">
                    (Rp.)
                  </th>
                  <th className="border border-black py-0.5 print:py-0 px-1 text-center font-normal">
                    (Rp.)
                  </th>
                </tr>
              </thead>

              <tbody>
                {currentAbsen.pekerja.map((worker, idx) => {
                  const totalHari2Minggu = calculateTotalHari(worker.hariKerja);
                  const upah2Minggu = calculateUpahJumlah(worker);
                  const rowNum = idx + 1;

                  return (
                    <tr
                      key={`${worker.id}-${idx}`}
                      className="border-b border-black hover:bg-amber-50/30 transition-colors"
                    >
                      <td className="border border-black py-1 print:py-0.5 px-1 text-center font-normal">
                        {rowNum}
                      </td>
                      <td className="border border-black py-1 print:py-0.5 px-2 text-left font-normal uppercase whitespace-nowrap">
                        {worker.nama}
                      </td>
                      <td className="border border-black py-1 print:py-0.5 px-1.5 text-left whitespace-nowrap">
                        {worker.tenagaKerja || worker.kategori}
                      </td>
                      {HARI_KERJA_2_MINGGU.map((h) => {
                        const dayVal = getDayValue(worker.hariKerja, h.key);
                        const isLibur = (currentAbsen.hariLibur || []).includes(
                          h.key
                        );

                        return (
                          <td
                            key={h.key}
                            onClick={() =>
                              handleToggleAttendance(worker.id, h.key, dayVal)
                            }
                            className={`border border-black py-1 print:py-0.5 px-0.5 text-center font-normal cursor-pointer select-none transition ${
                              isLibur
                                ? 'bg-red-50/60 text-red-700 hover:bg-red-100'
                                : h.weekGroup === 2
                                ? 'bg-slate-50/60 hover:bg-amber-100/70'
                                : 'hover:bg-amber-100/70'
                            }`}
                            title={`Klik untuk ubah kehadiran ${worker.nama} (${h.label}): ${formatDayCell(dayVal)}`}
                          >
                            {formatDayCell(dayVal)}
                          </td>
                        );
                      })}
                      <td className="border border-black py-1 print:py-0.5 px-1 text-center font-normal">
                        {formatDecimal(totalHari2Minggu)}
                      </td>
                      <td className="border border-black py-1 print:py-0.5 px-1.5 text-right font-normal tabular-nums whitespace-nowrap">
                        {formatDecimal(worker.upahHarian)}
                      </td>
                      <td className="border border-black py-1 print:py-0.5 px-2 text-right font-normal tabular-nums whitespace-nowrap">
                        {formatDecimal(upah2Minggu)}
                      </td>
                      <td className="border border-black py-1.5 sm:py-2 print:py-0.5 px-1.5 text-center font-normal min-w-[65px] sm:min-w-[80px] w-16 sm:w-20 print:w-16 h-8 sm:h-9 print:h-7">
                        {worker.paraf && !/^\d+$/.test(worker.paraf.trim()) ? worker.paraf : ''}
                      </td>
                      <td className="border border-black py-1 px-1 text-center print:hidden bg-slate-50/70">
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingWorker({
                                id: worker.id,
                                nama: worker.nama,
                                tenagaKerja: worker.tenagaKerja || worker.kategori,
                                kodeMtp: getKodeMtp(worker),
                                tempatTinggal: worker.tempatTinggal || 'dalam_desa',
                                upahHarian: worker.upahHarian,
                                paraf: worker.paraf,
                              })
                            }
                            className="p-1 text-blue-600 hover:bg-blue-100 rounded transition cursor-pointer"
                            title="Edit nama, jabatan, upah"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                confirm(
                                  `Hapus pekerja ${worker.nama} dari daftar periode ini?`
                                )
                              ) {
                                deletePekerjaFromAbsen(currentAbsen.id, worker.id);
                              }
                            }}
                            className="p-1 text-red-600 hover:bg-red-100 rounded transition cursor-pointer"
                            title="Hapus pekerja"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                <tr className="border-t-2 border-black font-bold bg-white text-black">
                  <td
                    colSpan={19}
                    className="border border-black py-1.5 print:py-0.5 px-3 text-center uppercase tracking-wider font-bold"
                  >
                    JUMLAH UPAH DUA MINGGU (Rp.)
                  </td>
                  <td className="border border-black py-1.5 print:py-0.5 px-2 text-right font-bold tabular-nums whitespace-nowrap">
                    {formatDecimal(activeGrandTotal)}
                  </td>
                  <td className="border border-black py-1.5 print:py-0.5 px-1 text-center"></td>
                  <td className="border border-black py-1.5 print:py-0.5 px-1 print:hidden bg-slate-50"></td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Terbilang Box below table */}
          <div className="mt-2.5 print:mt-1.5 p-2 print:py-1 print:px-2 border border-black/50 bg-slate-50 print:bg-white text-xs sm:text-[13px] print:text-[10px] text-black">
            <span className="font-bold">Terbilang: </span>
            <span className="italic font-medium">
              {terbilangRupiah(activeGrandTotal)}
            </span>
          </div>

          {/* Signatures Section: 2 Columns */}
          <div className="mt-5 print:mt-3 grid grid-cols-2 gap-6 print:gap-4 text-xs sm:text-[13px] print:text-[11px] text-black font-sans break-inside-avoid page-break-inside-avoid">
            <div className="text-left pl-2">
              <p className="leading-tight">Mengetahui;</p>
              <p className="leading-tight">Kepala Sekolah,</p>
              <div className="h-12 sm:h-14 print:h-10" />
              <p className="font-bold underline uppercase leading-tight">{namaKepalaSekolah}</p>
              <p className="tabular-nums leading-tight">NIP.{nipKepalaSekolah.replace(/\s+/g, '')}</p>
            </div>

            <div className="text-left pl-8 sm:pl-16 print:pl-8">
              <p className="leading-tight">Lunas Bayar,</p>
              <p className="leading-tight">Bendahara,</p>
              <div className="h-12 sm:h-14 print:h-10" />
              <p className="font-bold underline uppercase leading-tight">{namaBendahara}</p>
              <p className="tabular-nums leading-tight">NIP.{nipBendahara.replace(/\s+/g, '')}</p>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Header & Signatures */}
      {isEditHeaderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#210633] border border-amber-400/40 rounded-2xl w-full max-w-lg p-6 text-white shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-amber-300 flex items-center space-x-2 mb-4">
              <Edit2 className="w-5 h-5 text-amber-400" />
              <span>Edit Data Rekapitulasi & Penandatangan</span>
            </h3>

            {/* Sync notice inside modal */}
            <div className="bg-purple-950/80 border border-purple-700/60 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs mb-3">
              <div className="flex items-center space-x-2 text-purple-200">
                <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Nama Sekolah, Kepala Sekolah, Ketua P2SP, Pelaksana & Bendahara terhubung ke <strong>Pengaturan Profil</strong>.</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsEditHeaderOpen(false);
                  openProfileModal();
                }}
                className="inline-flex items-center space-x-1 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-purple-950 font-bold rounded-lg text-xs shrink-0 cursor-pointer shadow-sm transition"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Buka Pengaturan</span>
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Pekerjaan
                </label>
                <input
                  type="text"
                  value={currentAbsen.proyek || currentBangunan.nama}
                  onChange={(e) =>
                    updateAbsenMingguanHeader(currentAbsen.id, { proyek: e.target.value })
                  }
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Nama Sekolah (Terhubung ke Pengaturan)
                </label>
                <input
                  type="text"
                  value={profile.namaSekolah || currentAbsen.namaSekolah || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateAbsenMingguanHeader(currentAbsen.id, { namaSekolah: val });
                    setProfile({ namaSekolah: val });
                  }}
                  placeholder="Nama Sekolah dari Pengaturan"
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400 font-bold"
                />
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Alamat Proyek / Sekolah
                </label>
                <input
                  type="text"
                  value={currentAbsen.lokasi || profile.alamat || ''}
                  onChange={(e) =>
                    updateAbsenMingguanHeader(currentAbsen.id, { lokasi: e.target.value })
                  }
                  placeholder="Alamat Proyek"
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-purple-200 font-medium mb-1">
                    Periode (2 Minggu) Ke
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={currentAbsen.periodeKe || currentAbsen.mingguKe || 1}
                    onChange={(e) => {
                      const pVal = parseInt(e.target.value) || 1;
                      updateAbsenMingguanHeader(currentAbsen.id, {
                        periodeKe: pVal,
                        mingguKe: pVal,
                      });
                    }}
                    className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400 font-mono"
                  />
                  <p className="text-[10px] text-purple-400 mt-0.5">
                    Mencakup Minggu ke-{((currentAbsen.periodeKe || currentAbsen.mingguKe || 1) - 1) * 2 + 1} s.d {(currentAbsen.periodeKe || currentAbsen.mingguKe || 1) * 2}
                  </p>
                </div>
                <div>
                  <label className="block text-purple-200 font-medium mb-1">
                    Pertanggal (Format DD/MM/YYYY)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: 14/08/2026 s.d 27/08/2026"
                    value={currentAbsen.hariTanggal}
                    onChange={(e) =>
                      updateAbsenMingguanHeader(currentAbsen.id, {
                        hariTanggal: e.target.value,
                      })
                    }
                    className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="border-t border-purple-800/60 pt-3">
                <h4 className="text-amber-300 font-bold mb-2">Penandatangan Laporan (Terhubung ke Pengaturan):</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <p className="text-[11px] text-purple-300 font-semibold">Ketua P2SP:</p>
                    <input
                      type="text"
                      placeholder="Nama Ketua P2SP"
                      value={profile.namaKetuaP2S || profile.namaPanitia || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProfile({ namaKetuaP2S: val, namaPanitia: val });
                      }}
                      className="w-full bg-[#160424] border border-purple-800 rounded px-2.5 py-1.5 text-white"
                    />
                    <p className="text-[11px] text-purple-300 font-semibold pt-1">Pelaksana:</p>
                    <input
                      type="text"
                      placeholder="Nama Pelaksana"
                      value={profile.namaPelaksana || currentAbsen.namaPelaksana || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateAbsenMingguanHeader(currentAbsen.id, { namaPelaksana: val });
                        setProfile({ namaPelaksana: val });
                      }}
                      className="w-full bg-[#160424] border border-purple-800 rounded px-2.5 py-1.5 text-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] text-purple-300 font-semibold">Bendahara:</p>
                    <input
                      type="text"
                      placeholder="Nama Bendahara"
                      value={profile.namaBendahara || currentAbsen.namaBendahara || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateAbsenMingguanHeader(currentAbsen.id, { namaBendahara: val });
                        setProfile({ namaBendahara: val });
                      }}
                      className="w-full bg-[#160424] border border-purple-800 rounded px-2.5 py-1.5 text-white"
                    />
                    <input
                      type="text"
                      placeholder="NIP Bendahara"
                      value={profile.nipBendahara || currentAbsen.nipBendahara || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateAbsenMingguanHeader(currentAbsen.id, { nipBendahara: val });
                        setProfile({ nipBendahara: val });
                      }}
                      className="w-full bg-[#160424] border border-purple-800 rounded px-2.5 py-1.5 text-white font-mono"
                    />
                    <p className="text-[11px] text-purple-300 font-semibold pt-1">Kepala Sekolah (Format 2 Minggu):</p>
                    <input
                      type="text"
                      placeholder="Nama Kepala Sekolah"
                      value={profile.namaKepalaSekolah || currentAbsen.namaKepalaSekolah || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateAbsenMingguanHeader(currentAbsen.id, { namaKepalaSekolah: val });
                        setProfile({ namaKepalaSekolah: val });
                      }}
                      className="w-full bg-[#160424] border border-purple-800 rounded px-2.5 py-1.5 text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end pt-3">
                <button
                  type="button"
                  onClick={() => setIsEditHeaderOpen(false)}
                  className="px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-purple-950 font-bold text-xs shadow-md cursor-pointer"
                >
                  Selesai Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Atur Ulang Tanggal Periode Kerja */}
      {isPeriodDateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#210633] border border-amber-400/50 rounded-2xl w-full max-w-lg p-6 text-white shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-amber-300 flex items-center space-x-2">
                <CalendarCheck className="w-5 h-5 text-amber-400" />
                <span>Atur Tanggal Mulai Periode (14 Hari)</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsPeriodDateModalOpen(false)}
                className="text-purple-300 hover:text-white p-1 rounded-lg cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleApplyCustomPeriodDates} className="space-y-4 text-xs">
              <div>
                <label className="block text-purple-200 font-bold mb-1.5">
                  Tanggal Mulai Pekerjaan (Hari 1 Periode 1)
                </label>
                <input
                  type="date"
                  required
                  value={periodStartInput}
                  onChange={(e) => setPeriodStartInput(e.target.value)}
                  className="w-full bg-[#160424] border border-purple-700 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-400"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    { label: '19 Agt 2026', val: '2026-08-19' },
                    { label: '1 Sep 2026', val: '2026-09-01' },
                    { label: '1 Okt 2026', val: '2026-10-01' },
                    { label: '1 Nov 2026', val: '2026-11-01' },
                    { label: '2 Nov 2026', val: '2026-11-02' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setPeriodStartInput(preset.val)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                        periodStartInput === preset.val
                          ? 'bg-amber-400 text-purple-950 border-amber-400'
                          : 'bg-[#160424] text-purple-200 border-purple-800 hover:border-amber-400/60'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#160424]/70 border border-purple-800/80 rounded-xl p-3 space-y-2.5">
                <span className="block text-purple-200 font-bold">Batas Akhir Periode</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPeriodEndMode('endDate')}
                    className={`py-2 px-3 rounded-lg font-bold border text-xs transition cursor-pointer ${
                      periodEndMode === 'endDate'
                        ? 'bg-amber-400 text-purple-950 border-amber-400'
                        : 'bg-[#1b052b] text-purple-300 border-purple-800'
                    }`}
                  >
                    Sampai Tanggal Selesai
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeriodEndMode('count')}
                    className={`py-2 px-3 rounded-lg font-bold border text-xs transition cursor-pointer ${
                      periodEndMode === 'count'
                        ? 'bg-amber-400 text-purple-950 border-amber-400'
                        : 'bg-[#1b052b] text-purple-300 border-purple-800'
                    }`}
                  >
                    Jumlah Periode (x14 Hari)
                  </button>
                </div>

                {periodEndMode === 'endDate' ? (
                  <div>
                    <label className="block text-[11px] text-purple-300 mb-1">
                      Tanggal Selesai Pekerjaan / Tutup Tahun
                    </label>
                    <input
                      type="date"
                      required
                      value={periodEndInput}
                      onChange={(e) => setPeriodEndInput(e.target.value)}
                      className="w-full bg-[#1b052b] border border-purple-700 rounded-lg px-3 py-1.5 text-white font-mono focus:outline-none focus:border-amber-400"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] text-purple-300 mb-1">
                      Jumlah Periode (1 Periode = 2 Minggu / 14 Hari)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={26}
                      required
                      value={periodCountInput}
                      onChange={(e) => setPeriodCountInput(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full bg-[#1b052b] border border-purple-700 rounded-lg px-3 py-1.5 text-white font-mono focus:outline-none focus:border-amber-400"
                    />
                  </div>
                )}
              </div>

              <div className="bg-[#160424]/70 border border-purple-800/80 rounded-xl p-3 space-y-2">
                <span className="block text-purple-200 font-bold">Terapkan Ke Bangunan</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPeriodScope('current')}
                    className={`py-2 px-2.5 rounded-lg font-bold border text-xs transition cursor-pointer truncate ${
                      periodScope === 'current'
                        ? 'bg-amber-400 text-purple-950 border-amber-400'
                        : 'bg-[#1b052b] text-purple-300 border-purple-800'
                    }`}
                    title={currentBangunan.nama}
                  >
                    Bangunan Ini Saja
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeriodScope('all')}
                    className={`py-2 px-2.5 rounded-lg font-bold border text-xs transition cursor-pointer ${
                      periodScope === 'all'
                        ? 'bg-amber-400 text-purple-950 border-amber-400'
                        : 'bg-[#1b052b] text-purple-300 border-purple-800'
                    }`}
                  >
                    Semua Bangunan ({bangunanList.length})
                  </button>
                </div>
                <p className="text-[11px] text-purple-300/90 leading-snug">
                  Nama tukang, upah harian, dan isian absensi pada periode yang sudah ada tetap dipertahankan.
                </p>
              </div>

              {/* Preview hasil tanggal */}
              <div className="bg-[#160424] border border-purple-800 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-amber-300">
                    Pratinjau Jadwal ({customPeriodPreview.length} Periode)
                  </span>
                  <span className="text-[10px] text-purple-300">14 Hari / Periode</span>
                </div>
                {customPeriodPreview.length > 0 ? (
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1 font-mono text-[11px]">
                    {customPeriodPreview.map((p) => (
                      <div
                        key={`prev-p-${p.periodeKe}`}
                        className="flex items-center justify-between bg-[#210633]/80 px-2.5 py-1 rounded border border-purple-900/60"
                      >
                        <span className="text-amber-300 font-bold">
                          P{p.periodeKe} (Mgg {p.mingguStart}–{p.mingguEnd})
                        </span>
                        <span className="text-white">{p.hariTanggal}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-rose-300">
                    Tanggal tidak valid. Pastikan tanggal selesai ≥ tanggal mulai.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPeriodDateModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-purple-900/80 hover:bg-purple-800 text-purple-200 font-semibold text-xs cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-purple-950 font-extrabold text-xs shadow-md cursor-pointer"
                >
                  Terapkan Tanggal Periode
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Pekerja Baru */}
      {isAddWorkerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#210633] border border-amber-400/40 rounded-2xl w-full max-w-md p-6 text-white shadow-2xl relative">
            <h3 className="text-base font-bold text-amber-300 flex items-center space-x-2 mb-4">
              <Users className="w-5 h-5 text-amber-400" />
              <span>Tambah Pekerja ke Rekapitulasi</span>
            </h3>

            <form onSubmit={handleAddWorkerSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Nama Pekerja (Nama Tukang)
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: JONI, RISKIATUL, ARTON K."
                  value={newWorkerNama}
                  onChange={(e) => setNewWorkerNama(e.target.value)}
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400 uppercase"
                />
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Tempat Tinggal
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewWorkerTempatTinggal('dalam_desa')}
                    className={`py-2 rounded-lg font-bold border text-xs transition cursor-pointer ${
                      newWorkerTempatTinggal === 'dalam_desa'
                        ? 'bg-amber-400 text-purple-950 border-amber-400 shadow-md'
                        : 'bg-[#160424] text-purple-300 border-purple-800'
                    }`}
                  >
                    ✓ Dalam Desa
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewWorkerTempatTinggal('luar_desa')}
                    className={`py-2 rounded-lg font-bold border text-xs transition cursor-pointer ${
                      newWorkerTempatTinggal === 'luar_desa'
                        ? 'bg-amber-400 text-purple-950 border-amber-400 shadow-md'
                        : 'bg-[#160424] text-purple-300 border-purple-800'
                    }`}
                  >
                    ✓ Luar Desa
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Jabatan & Kode K/T/P (K = Kepala Tukang, T = Tukang, P = Pekerja)
                </label>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  {[
                    { role: 'Kepala Tukang', code: 'K' as const, label: 'K - Kepala Tukang', wage: 150000 },
                    { role: 'Tukang', code: 'T' as const, label: 'T - Tukang', wage: 140000 },
                    { role: 'Pekerja', code: 'P' as const, label: 'P - Pekerja', wage: 100000 },
                  ].map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        setNewWorkerTenagaKerja(item.role);
                        setNewWorkerKodeMtp(item.code);
                        setNewWorkerUpah(item.wage);
                      }}
                      className={`py-2 px-1.5 rounded-lg font-bold border text-xs transition cursor-pointer ${
                        newWorkerKodeMtp === item.code
                          ? 'bg-amber-400 text-purple-950 border-amber-400 shadow-md'
                          : 'bg-[#160424] text-purple-300 border-purple-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Upah / Hari (Rp.)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  required
                  value={newWorkerUpah}
                  onChange={(e) => setNewWorkerUpah(parseInt(e.target.value) || 0)}
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400 font-mono"
                />
                <p className="text-[11px] text-purple-300 mt-1">
                  Standar: Kepala Tukang (K) Rp 150.000, Tukang (T) Rp 140.000, Pekerja (P) Rp 100.000.
                </p>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddWorkerOpen(false)}
                  className="px-4 py-2 rounded-lg bg-purple-900/40 hover:bg-purple-800/50 text-purple-300 text-xs font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-purple-950 font-bold text-xs shadow-md cursor-pointer"
                >
                  Tambahkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Data Pekerja */}
      {editingWorker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#210633] border border-amber-400/40 rounded-2xl w-full max-w-md p-6 text-white shadow-2xl relative">
            <h3 className="text-base font-bold text-amber-300 flex items-center space-x-2 mb-4">
              <Edit2 className="w-5 h-5 text-amber-400" />
              <span>Edit Data Pekerja: {editingWorker.nama}</span>
            </h3>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Nama Tukang
                </label>
                <input
                  type="text"
                  value={editingWorker.nama}
                  onChange={(e) =>
                    setEditingWorker({ ...editingWorker, nama: e.target.value })
                  }
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400 uppercase"
                />
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Tempat Tinggal
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingWorker({
                        ...editingWorker,
                        tempatTinggal: 'dalam_desa',
                      })
                    }
                    className={`py-2 rounded-lg font-bold border text-xs transition cursor-pointer ${
                      editingWorker.tempatTinggal === 'dalam_desa'
                        ? 'bg-amber-400 text-purple-950 border-amber-400 shadow-md'
                        : 'bg-[#160424] text-purple-300 border-purple-800'
                    }`}
                  >
                    ✓ Dalam Desa
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingWorker({
                        ...editingWorker,
                        tempatTinggal: 'luar_desa',
                      })
                    }
                    className={`py-2 rounded-lg font-bold border text-xs transition cursor-pointer ${
                      editingWorker.tempatTinggal === 'luar_desa'
                        ? 'bg-amber-400 text-purple-950 border-amber-400 shadow-md'
                        : 'bg-[#160424] text-purple-300 border-purple-800'
                    }`}
                  >
                    ✓ Luar Desa
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Kode K/T/P & Jabatan
                </label>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  {[
                    { code: 'K' as const, role: 'Kepala Tukang', label: 'K - Kepala Tukang' },
                    { code: 'T' as const, role: 'Tukang', label: 'T - Tukang' },
                    { code: 'P' as const, role: 'Pekerja', label: 'P - Pekerja' },
                  ].map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() =>
                        setEditingWorker({
                          ...editingWorker,
                          kodeMtp: item.code,
                          tenagaKerja: item.role,
                        })
                      }
                      className={`py-1.5 rounded-lg font-bold border text-xs transition cursor-pointer ${
                        editingWorker.kodeMtp === item.code
                          ? 'bg-amber-400 text-purple-950 border-amber-400 shadow-md'
                          : 'bg-[#160424] text-purple-300 border-purple-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={editingWorker.tenagaKerja}
                  onChange={(e) =>
                    setEditingWorker({ ...editingWorker, tenagaKerja: e.target.value })
                  }
                  placeholder="Kepala Tukang / Tukang / Pekerja"
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Upah / Hari (Rp.)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={editingWorker.upahHarian}
                  onChange={(e) =>
                    setEditingWorker({
                      ...editingWorker,
                      upahHarian: parseInt(e.target.value) || 0,
                    })
                  }
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400 font-mono"
                />
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Catatan / Paraf (Opsional)
                </label>
                <input
                  type="text"
                  value={editingWorker.paraf || ''}
                  onChange={(e) =>
                    setEditingWorker({ ...editingWorker, paraf: e.target.value })
                  }
                  placeholder="Kosongkan untuk ruang tanda tangan tukang"
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white font-mono"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingWorker(null)}
                  className="px-4 py-2 rounded-lg bg-purple-900/40 hover:bg-purple-800/50 text-purple-300 text-xs font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveEditWorker}
                  className="px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-purple-950 font-bold text-xs shadow-md cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Bangunan Baru */}
      {isAddBangunanOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#210633] border border-amber-400/50 rounded-2xl w-full max-w-lg p-6 text-white shadow-2xl relative">
            <div className="flex items-center space-x-3 mb-4 pb-3 border-b border-purple-800/60">
              <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  Tambah Bangunan / Gedung Baru
                </h3>
                <p className="text-xs text-purple-300">
                  Daftar upah tukang akan tersimpan terpisah untuk bangunan ini.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddBangunanSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-purple-200 font-semibold mb-1">
                  Nama Bangunan / Gedung Pekerjaan <span className="text-amber-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Pembangunan Ruang Kelas Baru (RKB)"
                  value={newBangunanNama}
                  onChange={(e) => setNewBangunanNama(e.target.value)}
                  className="w-full bg-[#160424] border border-purple-700/80 rounded-lg px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400 font-medium"
                />
              </div>

              <div>
                <label className="block text-purple-200 font-semibold mb-1">
                  Lokasi / Alamat Pengerjaan
                </label>
                <input
                  type="text"
                  placeholder="Contoh: JL. NELAYAN DUSUN 1 BAMBANIPA, DESA PALASA"
                  value={newBangunanLokasi}
                  onChange={(e) => setNewBangunanLokasi(e.target.value)}
                  className="w-full bg-[#160424] border border-purple-700/80 rounded-lg px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-purple-200 font-semibold mb-1">
                  Keterangan Pekerjaan (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Pekerjaan Pembangunan Gedung 2 Ruang"
                  value={newBangunanKeterangan}
                  onChange={(e) => setNewBangunanKeterangan(e.target.value)}
                  className="w-full bg-[#160424] border border-purple-700/80 rounded-lg px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="bg-[#180327] border border-purple-800/80 rounded-xl p-3 space-y-2">
                <label className="block text-purple-200 font-semibold">
                  Opsi Cepat: Salin Daftar Tukang & Upah Awal
                </label>
                <p className="text-[11px] text-purple-300">
                  Secara otomatis menyalin nama kepala tukang, tukang, pekerja, dan upah harian dari bangunan yang sudah ada:
                </p>
                <div className="relative">
                  <select
                    value={newBangunanDonorId}
                    onChange={(e) => setNewBangunanDonorId(e.target.value)}
                    className="w-full appearance-none bg-[#240838] border border-purple-700 rounded-lg px-3 py-2 pr-8 text-xs font-medium text-white focus:outline-none focus:border-amber-400"
                  >
                    {bangunanList.map((b) => (
                      <option key={b.id} value={b.id}>
                        Salin dari: {b.nama} ({b.kode || 'BG'})
                      </option>
                    ))}
                    <option value="">Gunakan template umum tukang standar</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-purple-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2.5 pt-2 border-t border-purple-800/60">
                <button
                  type="button"
                  onClick={() => setIsAddBangunanOpen(false)}
                  className="px-4 py-2 rounded-xl bg-purple-900/40 hover:bg-purple-800/50 text-purple-300 font-medium cursor-pointer transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-purple-950 font-bold shadow-md cursor-pointer transition"
                >
                  Simpan & Mulai Buat Upah
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Kelola Bangunan */}
      {isManageBangunanOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#210633] border border-purple-700/80 rounded-2xl w-full max-w-2xl p-6 text-white shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-purple-800/60 mb-4">
              <div className="flex items-center space-x-2.5">
                <SlidersHorizontal className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-base font-bold text-white">
                    Kelola Daftar Bangunan / Proyek
                  </h3>
                  <p className="text-xs text-purple-300">
                    Total {bangunanList.length} bangunan tersimpan di aplikasi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsManageBangunanOpen(false)}
                className="text-purple-300 hover:text-white text-xs px-2.5 py-1 rounded-lg bg-purple-900/50"
              >
                Tutup
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {bangunanList.map((b) => {
                const isCurrentActive = b.id === currentBangunan.id;
                const isEditingThis = editingBangunanId === b.id;
                const weeksCount = uniqueAbsenTukangList.filter(
                  (w) => (w.bangunanId || 'bangunan-1') === b.id
                ).length;

                return (
                  <div
                    key={b.id}
                    className={`p-4 rounded-xl border transition ${
                      isCurrentActive
                        ? 'bg-amber-400/10 border-amber-400/50'
                        : 'bg-[#180327] border-purple-800/70'
                    }`}
                  >
                    {isEditingThis ? (
                      <div className="space-y-3">
                        <div className="font-bold text-amber-300">Edit Data Bangunan:</div>
                        <div>
                          <label className="block text-purple-300 mb-1">Nama Bangunan:</label>
                          <input
                            type="text"
                            value={editBangunanNama}
                            onChange={(e) => setEditBangunanNama(e.target.value)}
                            className="w-full bg-[#120220] border border-purple-700 rounded px-3 py-1.5 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-purple-300 mb-1">Lokasi:</label>
                          <input
                            type="text"
                            value={editBangunanLokasi}
                            onChange={(e) => setEditBangunanLokasi(e.target.value)}
                            className="w-full bg-[#120220] border border-purple-700 rounded px-3 py-1.5 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-purple-300 mb-1">Keterangan:</label>
                          <input
                            type="text"
                            value={editBangunanKeterangan}
                            onChange={(e) => setEditBangunanKeterangan(e.target.value)}
                            className="w-full bg-[#120220] border border-purple-700 rounded px-3 py-1.5 text-white"
                          />
                        </div>
                        <div className="flex justify-end space-x-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setEditingBangunanId(null)}
                            className="px-3 py-1.5 bg-purple-900/50 hover:bg-purple-800 text-purple-300 rounded-lg"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveEditBangunan}
                            className="px-4 py-1.5 bg-amber-400 text-purple-950 font-bold rounded-lg"
                          >
                            Simpan
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center space-x-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded bg-purple-800 text-amber-300 font-mono text-[11px] font-bold">
                              {b.kode || 'BG'}
                            </span>
                            <span className="font-bold text-white text-sm">
                              {b.nama}
                            </span>
                            {isCurrentActive && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/40">
                                Aktif Saat Ini
                              </span>
                            )}
                          </div>
                          <p className="text-purple-300 text-[11px] mt-1">
                            Lokasi: {b.lokasi || '-'}
                          </p>
                          <div className="flex items-center space-x-2 mt-1 text-[11px] text-purple-300">
                            <span className="text-amber-300 font-semibold">
                              {weeksCount} minggu upah tersimpan
                            </span>
                            {b.keterangan && <span>• {b.keterangan}</span>}
                          </div>
                        </div>

                        <div className="flex items-center space-x-2 shrink-0">
                          {!isCurrentActive && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBangunanId(b.id);
                                setIsManageBangunanOpen(false);
                              }}
                              className="px-3 py-1.5 bg-purple-800 hover:bg-purple-700 text-purple-100 rounded-lg font-medium"
                            >
                              Pilih
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStartEditBangunan(b)}
                            className="p-1.5 bg-purple-900/60 hover:bg-purple-800 text-purple-200 rounded-lg"
                            title="Edit nama / lokasi"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {bangunanList.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteBangunan(b.id, b.nama)}
                              className="p-1.5 bg-red-950/60 hover:bg-red-900 text-red-300 rounded-lg"
                              title="Hapus bangunan ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-purple-800/60 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setIsManageBangunanOpen(false);
                  setNewBangunanNama('');
                  setNewBangunanLokasi(profile.alamat ? `${profile.alamat}, ${profile.kabupaten || ''}` : '');
                  setNewBangunanKeterangan('');
                  setNewBangunanDonorId(currentBangunan.id);
                  setIsAddBangunanOpen(true);
                }}
                className="flex items-center space-x-1.5 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-purple-950 font-bold rounded-xl text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Bangunan Baru</span>
              </button>

              <button
                type="button"
                onClick={() => setIsManageBangunanOpen(false)}
                className="px-4 py-2 bg-purple-900/60 hover:bg-purple-800 text-purple-200 rounded-xl text-xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Rekapan Semua Tukang & Pekerja Proyek (Rendered via Portal to escape any sidebar/stacking context) */}
      {isRekapTukangModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setIsRekapTukangModalOpen(false)}
          className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/85 backdrop-blur-sm print:hidden animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#1e042b] border-2 border-indigo-400/60 rounded-2xl w-full max-w-6xl text-white shadow-2xl relative max-h-[94vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-purple-800/80 bg-gradient-to-r from-[#2c0842] via-[#210532] to-[#1a0328] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center shrink-0 shadow-inner">
                  <Users className="w-6 h-6 text-indigo-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center space-x-2.5 flex-wrap">
                    <h3 className="text-base sm:text-lg font-extrabold text-white tracking-wide truncate">
                      Rekapan Nama Tukang & Pekerja Proyek
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/25 text-indigo-300 text-[11px] font-bold border border-indigo-400/40 shrink-0">
                      {rekapSemuaTukang.length} Tenaga Kerja Terdaftar
                    </span>
                  </div>
                  <p className="text-xs text-purple-300 mt-0.5 truncate">
                    Daftar rekapitulasi seluruh tukang & pekerja yang Anda gunakan, peran jabatan (K/T/P), domisili, dan total upah.
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportExcelRekapTukang}
                  className="hidden sm:flex items-center space-x-1.5 px-3.5 py-1.5 bg-emerald-700/90 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl border border-emerald-500/50 transition cursor-pointer shadow-sm active:scale-95"
                  title="Export file Excel rekapan semua nama tukang"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsRekapTukangModalOpen(false)}
                  className="w-9 h-9 rounded-xl bg-purple-900/60 hover:bg-purple-800 text-purple-200 hover:text-white flex items-center justify-center transition cursor-pointer shadow-sm active:scale-95"
                  title="Tutup (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 overscroll-contain">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="bg-[#140220] border border-purple-800/80 rounded-xl p-3 shadow-inner">
                  <span className="text-[11px] text-purple-300 block">Total Tukang</span>
                  <div className="text-lg font-black text-white mt-0.5">
                    {rekapStats.totalWorkers} <span className="text-xs font-normal text-purple-400">Orang</span>
                  </div>
                </div>

                <div className="bg-[#140220] border border-amber-500/30 rounded-xl p-3 shadow-inner">
                  <span className="text-[11px] text-amber-300 block font-semibold">Kepala Tukang (K)</span>
                  <div className="text-lg font-black text-amber-400 mt-0.5">
                    {rekapStats.totalKepalaTukang} <span className="text-xs font-normal text-amber-200/70">Orang</span>
                  </div>
                </div>

                <div className="bg-[#140220] border border-blue-500/30 rounded-xl p-3 shadow-inner">
                  <span className="text-[11px] text-blue-300 block font-semibold">Tukang (T)</span>
                  <div className="text-lg font-black text-blue-400 mt-0.5">
                    {rekapStats.totalTukang} <span className="text-xs font-normal text-blue-200/70">Orang</span>
                  </div>
                </div>

                <div className="bg-[#140220] border border-emerald-500/30 rounded-xl p-3 shadow-inner">
                  <span className="text-[11px] text-emerald-300 block font-semibold">Pekerja (P)</span>
                  <div className="text-lg font-black text-emerald-400 mt-0.5">
                    {rekapStats.totalPekerja} <span className="text-xs font-normal text-emerald-200/70">Orang</span>
                  </div>
                </div>

                <div className="bg-[#140220] border border-cyan-500/30 rounded-xl p-3 shadow-inner">
                  <span className="text-[11px] text-cyan-300 block font-semibold">Tempat Tinggal</span>
                  <div className="text-sm font-bold text-white mt-1">
                    <span className="text-cyan-400">{rekapStats.totalDalamDesa}</span> Dlm /{' '}
                    <span className="text-purple-300">{rekapStats.totalLuarDesa}</span> Luar
                  </div>
                </div>

                <div className="bg-[#140220] border border-indigo-500/30 rounded-xl p-3 shadow-inner">
                  <span className="text-[11px] text-indigo-300 block font-semibold">Total Upah Terserap</span>
                  <div className="text-sm font-bold text-emerald-400 mt-1 truncate" title={`Rp ${rekapStats.grandTotalWages.toLocaleString('id-ID')}`}>
                    Rp {rekapStats.grandTotalWages.toLocaleString('id-ID')}
                  </div>
                </div>
              </div>

              {/* Filters & Search Toolbar */}
              <div className="bg-[#170324] border border-purple-800/80 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                {/* Search */}
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-purple-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={rekapSearch}
                    onChange={(e) => setRekapSearch(e.target.value)}
                    placeholder="Cari nama tukang, jabatan, atau nama bangunan..."
                    className="w-full bg-[#10011c] border border-purple-700/80 rounded-lg pl-9 pr-8 py-2 text-white placeholder-purple-400/60 focus:outline-none focus:border-indigo-400 font-medium"
                  />
                  {rekapSearch && (
                    <button
                      type="button"
                      onClick={() => setRekapSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-400 hover:text-white"
                      title="Hapus pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Filters */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Filter Bangunan */}
                  <div className="relative">
                    <select
                      value={rekapBangunanFilter}
                      onChange={(e) => setRekapBangunanFilter(e.target.value)}
                      className="appearance-none bg-[#10011c] border border-purple-700/80 rounded-lg px-3 py-2 pr-8 text-xs font-medium text-white focus:outline-none focus:border-indigo-400 cursor-pointer"
                    >
                      <option value="ALL">Semua Bangunan ({bangunanList.length})</option>
                      {bangunanList.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.nama}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-purple-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {/* Filter Jabatan */}
                  <div className="relative">
                    <select
                      value={rekapJabatanFilter}
                      onChange={(e) => setRekapJabatanFilter(e.target.value)}
                      className="appearance-none bg-[#10011c] border border-purple-700/80 rounded-lg px-3 py-2 pr-8 text-xs font-medium text-white focus:outline-none focus:border-indigo-400 cursor-pointer"
                    >
                      <option value="ALL">Semua Jabatan</option>
                      <option value="K">Kepala Tukang (K)</option>
                      <option value="T">Tukang (T)</option>
                      <option value="P">Pekerja (P)</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-purple-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {/* Filter Tempat Tinggal */}
                  <div className="relative">
                    <select
                      value={rekapAsalFilter}
                      onChange={(e) => setRekapAsalFilter(e.target.value)}
                      className="appearance-none bg-[#10011c] border border-purple-700/80 rounded-lg px-3 py-2 pr-8 text-xs font-medium text-white focus:outline-none focus:border-indigo-400 cursor-pointer"
                    >
                      <option value="ALL">Semua Tempat Tinggal</option>
                      <option value="dalam_desa">Dalam Desa</option>
                      <option value="luar_desa">Luar Desa</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-purple-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Toolbar Aksi Massal saat ada Pekerja yang Dicentang */}
              {selectedRekapWorkers.length > 0 && (
                <div className="bg-gradient-to-r from-purple-950 via-indigo-950 to-purple-950 border-2 border-amber-400/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-lg animate-in fade-in duration-200">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-7 h-7 rounded-lg bg-amber-400 text-purple-950 font-black text-xs flex items-center justify-center shadow">
                      {selectedRekapWorkers.length}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white flex items-center space-x-1.5">
                        <span>{selectedRekapWorkers.length} Pekerja Dicentang</span>
                        <span className="text-[10px] px-1.5 py-0.2 bg-amber-400/20 text-amber-300 rounded border border-amber-400/30">
                          Pilihan Aktif
                        </span>
                      </p>
                      <p className="text-[11px] text-purple-300">
                        Terapkan perubahan serentak atau hapus pekerja terpilih dari seluruh jadwal
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Ubah Upah Massal */}
                    <button
                      type="button"
                      onClick={() => {
                        setBatchWageInput(150000);
                        setIsBatchWageOpen(true);
                      }}
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold shadow transition cursor-pointer active:scale-95"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Ubah Upah Massal</span>
                    </button>

                    {/* Ubah Domisili Massal */}
                    <div className="flex items-center space-x-1 bg-purple-900/60 p-0.5 rounded-lg border border-purple-700/60 text-xs">
                      <button
                        type="button"
                        onClick={() => handleBatchChangeDomisili('dalam_desa')}
                        className="px-2.5 py-1 text-cyan-300 hover:bg-purple-800/80 rounded transition font-medium cursor-pointer"
                        title="Set Domisili Dalam Desa untuk pekerja terpilih"
                      >
                        Set Dalam Desa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBatchChangeDomisili('luar_desa')}
                        className="px-2.5 py-1 text-purple-300 hover:bg-purple-800/80 rounded transition font-medium cursor-pointer"
                        title="Set Domisili Luar Desa untuk pekerja terpilih"
                      >
                        Set Luar Desa
                      </button>
                    </div>

                    {/* Hapus Terpilih */}
                    <button
                      type="button"
                      onClick={handleDeleteSelectedRekap}
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow transition cursor-pointer active:scale-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus ({selectedRekapWorkers.length}) Terpilih</span>
                    </button>

                    {/* Batal Pilihan */}
                    <button
                      type="button"
                      onClick={() => setSelectedRekapWorkers([])}
                      className="p-1.5 text-purple-400 hover:text-white hover:bg-purple-800/60 rounded-lg transition cursor-pointer"
                      title="Batal Pilihan"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Table of Workers with Independent Scroll and Sticky Headers & Left Columns */}
              <div className="border border-purple-800/80 rounded-xl overflow-auto max-h-[52vh] shadow-inner bg-[#12011f] relative">
                <table className="w-full border-collapse text-xs text-left min-w-[1080px]">
                  <thead className="sticky top-0 z-20 bg-[#1b0329] shadow-sm">
                    <tr className="border-b-2 border-purple-700 text-purple-300 uppercase tracking-wider font-bold">
                      {/* Kolom Master Checkbox */}
                      <th className="py-2.5 px-2 w-10 text-center sticky left-0 z-30 bg-[#1b0329]">
                        <input
                          type="checkbox"
                          checked={isAllFilteredSelected}
                          onChange={handleToggleSelectAllRekap}
                          className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 bg-[#12011f] border-purple-600 cursor-pointer accent-amber-400"
                          title={isAllFilteredSelected ? 'Batal Pilih Semua' : 'Pilih Semua'}
                        />
                      </th>
                      <th className="py-2.5 px-2 w-12 text-center sticky left-10 z-30 bg-[#1b0329]">No</th>
                      <th className="py-2.5 px-3 min-w-[170px] sticky left-[88px] z-30 bg-[#1b0329] border-r border-purple-800/70">
                        Nama Tukang / Pekerja
                      </th>
                      <th className="py-2.5 px-3 w-36">Jabatan / Peran</th>
                      <th className="py-2.5 px-2 w-16 text-center">Kode</th>
                      <th className="py-2.5 px-3 w-28">Tempat Tinggal</th>
                      <th className="py-2.5 px-3 min-w-[220px]">Penugasan Bangunan</th>
                      <th className="py-2.5 px-3 w-28 text-right">Upah / Hari</th>
                      <th className="py-2.5 px-3 w-24 text-center">Hari Kerja</th>
                      <th className="py-2.5 px-3 w-36 text-right">Total Upah</th>
                      <th className="py-2.5 px-2 w-24 text-center sticky right-0 z-30 bg-[#1b0329] border-l border-purple-800/70">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-900/40 text-purple-100">
                    {filteredRekapTukang.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-12 text-center text-purple-400">
                          Tidak ditemukan pekerja dengan kata kunci atau filter yang dipilih.
                        </td>
                      </tr>
                    ) : (
                      filteredRekapTukang.map((w, idx) => {
                        const isK = w.kodeMtp === 'K';
                        const isT = w.kodeMtp === 'T';
                        const isEven = idx % 2 === 1;
                        const isSelected = selectedRekapWorkers.includes(w.nama);
                        const rowBg = isSelected
                          ? 'bg-purple-900/40'
                          : isEven
                          ? 'bg-[#150223]'
                          : 'bg-[#12011f]';

                        return (
                          <tr
                            key={w.nama}
                            className={`${rowBg} hover:bg-purple-900/30 transition-colors`}
                          >
                            {/* Checkbox per-baris (Sticky left-0) */}
                            <td className={`py-2.5 px-2 text-center sticky left-0 z-10 ${rowBg}`}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectWorker(w.nama)}
                                className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 bg-[#12011f] border-purple-600 cursor-pointer accent-amber-400"
                              />
                            </td>

                            {/* No (Sticky left-10) */}
                            <td className={`py-2.5 px-2 text-center text-purple-400 font-medium sticky left-10 z-10 ${rowBg}`}>
                              {idx + 1}
                            </td>

                            {/* Nama (Sticky left-[88px]) */}
                            <td className={`py-2.5 px-3 font-bold text-white uppercase tracking-wide sticky left-[88px] z-10 ${rowBg} border-r border-purple-800/60`}>
                              {w.nama}
                            </td>

                            {/* Jabatan */}
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                  isK
                                    ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                                    : isT
                                    ? 'bg-blue-400/20 text-blue-300 border-blue-400/40'
                                    : 'bg-emerald-400/20 text-emerald-300 border-emerald-400/40'
                                }`}
                              >
                                {isK ? 'Kepala Tukang' : isT ? 'Tukang' : 'Pekerja'}
                              </span>
                            </td>

                            {/* Kode K / T / P */}
                            <td className="py-2.5 px-2 text-center font-mono font-extrabold">
                              <span
                                className={`px-2 py-0.5 rounded ${
                                  isK
                                    ? 'bg-amber-400 text-purple-950'
                                    : isT
                                    ? 'bg-blue-500 text-white'
                                    : 'bg-emerald-600 text-white'
                                }`}
                              >
                                {w.kodeMtp}
                              </span>
                            </td>

                            {/* Tempat Tinggal */}
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                  w.tempatTinggal === 'dalam_desa'
                                    ? 'bg-cyan-950 text-cyan-300 border border-cyan-800/60'
                                    : 'bg-purple-950 text-purple-300 border border-purple-800/60'
                                }`}
                              >
                                {w.tempatTinggal === 'dalam_desa' ? 'Dalam Desa' : 'Luar Desa'}
                              </span>
                            </td>

                            {/* Bangunan */}
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                {w.bangunanList.map((b) => (
                                  <span
                                    key={b.id}
                                    className="px-2 py-0.5 rounded bg-purple-900/60 text-purple-200 border border-purple-800 text-[11px] truncate max-w-[220px]"
                                    title={b.nama}
                                  >
                                    {b.nama}
                                  </span>
                                ))}
                              </div>
                            </td>

                            {/* Upah Perhari */}
                            <td className="py-2.5 px-3 text-right font-mono font-semibold text-white whitespace-nowrap">
                              Rp {w.upahHarian.toLocaleString('id-ID')}
                            </td>

                            {/* Hari Kerja Kumulatif */}
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-amber-300">
                              {formatDecimal(w.totalHariKerja)}
                            </td>

                            {/* Total Upah Nominal */}
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-400 whitespace-nowrap">
                              Rp {w.totalUpahNominal.toLocaleString('id-ID')}
                            </td>

                            {/* Kolom Aksi Edit & Hapus (Sticky Right-0) */}
                            <td className={`py-2 px-2 text-center sticky right-0 z-10 ${rowBg} border-l border-purple-800/60`}>
                              <div className="flex items-center justify-center space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditRekapWorker(w)}
                                  className="p-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400 text-amber-300 hover:text-purple-950 transition cursor-pointer"
                                  title={`Edit data ${w.nama} (Nama, Upah, Jabatan, Domisili)`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleRekapWorker(w.nama)}
                                  className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white transition cursor-pointer"
                                  title={`Hapus ${w.nama} dari seluruh proyek`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                  {filteredRekapTukang.length > 0 && (
                    <tfoot className="sticky bottom-0 z-20 bg-[#1b0329] shadow-md border-t-2 border-purple-700">
                      <tr className="font-bold text-white">
                        <td colSpan={3} className="py-2.5 px-3 text-left uppercase tracking-wide text-purple-300 sticky left-0 z-30 bg-[#1b0329] border-r border-purple-800/70">
                          Total ({filteredRekapTukang.length} Orang)
                        </td>
                        <td colSpan={5} className="py-2.5 px-3 text-right text-purple-400">
                          Akumulasi Terfilter:
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-amber-300">
                          {formatDecimal(
                            filteredRekapTukang.reduce((s, w) => s + w.totalHariKerja, 0)
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-300 whitespace-nowrap">
                          Rp{' '}
                          {filteredRekapTukang
                            .reduce((s, w) => s + w.totalUpahNominal, 0)
                            .toLocaleString('id-ID')}
                        </td>
                        <td className="sticky right-0 z-30 bg-[#1b0329] border-l border-purple-800/70"></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Note / Info at bottom */}
              <div className="bg-[#160224] border border-purple-800/60 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-purple-300">
                <div className="flex items-center space-x-2">
                  <Info className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Centang baris pekerja untuk hapus/ubah upah serentak, atau klik tombol <strong>Pensil</strong> untuk mengedit data individual.
                  </span>
                </div>
                <div className="text-[11px] text-purple-400">
                  Data otomatis teragregasi dari seluruh jadwal periode pengerjaan DAK Fisik 2026.
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-purple-800/80 bg-[#160222] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="text-xs text-purple-300">
                Menampilkan <strong>{filteredRekapTukang.length}</strong> dari{' '}
                <strong>{rekapSemuaTukang.length}</strong> tukang & pekerja terdaftar.
                {selectedRekapWorkers.length > 0 && (
                  <span className="ml-2 font-bold text-amber-400">
                    ({selectedRekapWorkers.length} dipilih)
                  </span>
                )}
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleExportExcelRekapTukang}
                  className="flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer active:scale-95"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export Excel (.xlsx)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsRekapTukangModalOpen(false)}
                  className="px-5 py-2 bg-purple-900/60 hover:bg-purple-800 text-purple-200 font-medium text-xs rounded-xl transition cursor-pointer active:scale-95"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL EDIT DATA TUKANG DARI REKAPAN */}
      {editingRekapWorker &&
        createPortal(
          <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#1e032e] border-2 border-amber-400/90 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="p-4 border-b border-purple-800/80 bg-[#170224] flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 rounded-lg bg-amber-400/20 text-amber-300 border border-amber-400/30">
                    <Pencil className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Edit Data Tukang / Pekerja</h3>
                    <p className="text-[11px] text-purple-300">
                      Otomatis tersinkronisasi ke semua periode & bangunan
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingRekapWorker(null)}
                  className="p-1.5 text-purple-400 hover:text-white rounded-lg hover:bg-purple-900/50 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                {/* Input Nama */}
                <div>
                  <label className="block text-purple-300 font-bold mb-1 uppercase tracking-wider text-[11px]">
                    Nama Lengkap Tukang / Pekerja
                  </label>
                  <input
                    type="text"
                    value={editingRekapWorker.nama}
                    onChange={(e) =>
                      setEditingRekapWorker({ ...editingRekapWorker, nama: e.target.value.toUpperCase() })
                    }
                    placeholder="Contoh: JOKO SUPRIYANTO"
                    className="w-full bg-[#12011f] border border-purple-700 rounded-xl px-3.5 py-2.5 text-white font-bold text-sm focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 uppercase"
                  />
                </div>

                {/* Jabatan & Kode */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-purple-300 font-bold mb-1 text-[11px]">
                      Jabatan / Peran
                    </label>
                    <select
                      value={editingRekapWorker.kodeMtp}
                      onChange={(e) => {
                        const kode = e.target.value as 'K' | 'T' | 'P';
                        const role = kode === 'K' ? 'Kepala Tukang' : kode === 'T' ? 'Tukang' : 'Pekerja';
                        const suggestedWage = kode === 'K' ? 200000 : kode === 'T' ? 150000 : 100000;
                        setEditingRekapWorker({
                          ...editingRekapWorker,
                          kodeMtp: kode,
                          tenagaKerja: role,
                          upahHarian: suggestedWage,
                        });
                      }}
                      className="w-full bg-[#12011f] border border-purple-700 rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-amber-400"
                    >
                      <option value="K">Kepala Tukang (K)</option>
                      <option value="T">Tukang (T)</option>
                      <option value="P">Pekerja (P)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-purple-300 font-bold mb-1 text-[11px]">
                      Domisili / Tempat Tinggal
                    </label>
                    <select
                      value={editingRekapWorker.tempatTinggal}
                      onChange={(e) =>
                        setEditingRekapWorker({
                          ...editingRekapWorker,
                          tempatTinggal: e.target.value as 'dalam_desa' | 'luar_desa',
                        })
                      }
                      className="w-full bg-[#12011f] border border-purple-700 rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-amber-400"
                    >
                      <option value="dalam_desa">Dalam Desa</option>
                      <option value="luar_desa">Luar Desa</option>
                    </select>
                  </div>
                </div>

                {/* Upah Harian */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-purple-300 font-bold text-[11px]">
                      Upah Harian (Rp / Hari)
                    </label>
                    <span className="text-amber-400 font-mono font-bold">
                      Rp {editingRekapWorker.upahHarian.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-purple-400 font-bold font-mono">
                      Rp
                    </span>
                    <input
                      type="number"
                      step={5000}
                      value={editingRekapWorker.upahHarian || ''}
                      onChange={(e) =>
                        setEditingRekapWorker({
                          ...editingRekapWorker,
                          upahHarian: Math.max(0, parseInt(e.target.value, 10) || 0),
                        })
                      }
                      className="w-full bg-[#12011f] border border-purple-700 rounded-xl pl-10 pr-3.5 py-2.5 text-white font-mono font-bold text-sm focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  {/* Quick Preset Buttons */}
                  <div className="flex items-center gap-1.5 mt-2">
                    {[100000, 140000, 150000, 200000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setEditingRekapWorker({
                            ...editingRekapWorker,
                            upahHarian: preset,
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition cursor-pointer ${
                          editingRekapWorker.upahHarian === preset
                            ? 'bg-amber-400 text-purple-950 shadow'
                            : 'bg-purple-900/60 text-purple-300 hover:bg-purple-800'
                        }`}
                      >
                        {preset / 1000}rb
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 bg-purple-950/60 border border-purple-800/80 rounded-xl text-[11px] text-purple-300 flex items-start space-x-2">
                  <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Menyimpan perubahan ini akan mengupdate nama, jabatan, domisili, dan tarif upah pekerja ini di seluruh daftar absen dan bangunan proyek.
                  </span>
                </div>
              </div>

              <div className="p-4 border-t border-purple-800/80 bg-[#160222] flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingRekapWorker(null)}
                  className="px-4 py-2 bg-purple-900/60 hover:bg-purple-800 text-purple-200 font-medium rounded-xl text-xs transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveEditRekapWorker}
                  className="px-5 py-2 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-purple-950 font-black rounded-xl text-xs shadow-lg transition cursor-pointer active:scale-95"
                >
                  Simpan Perubahan
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL UBAH UPAH MASSAL UNTUK PEKERJA YANG DICENTANG */}
      {isBatchWageOpen &&
        createPortal(
          <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#1e032e] border-2 border-indigo-400/90 rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="p-4 border-b border-purple-800/80 bg-[#170224] flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                    <Edit2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Ubah Upah Massal</h3>
                    <p className="text-[11px] text-purple-300">
                      {selectedRekapWorkers.length} pekerja terpilih
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBatchWageOpen(false)}
                  className="p-1.5 text-purple-400 hover:text-white rounded-lg hover:bg-purple-900/50 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-purple-300 font-bold text-[11px]">
                      Nominal Upah Baru (Rp / Hari)
                    </label>
                    <span className="text-amber-400 font-mono font-bold">
                      Rp {batchWageInput.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-purple-400 font-bold font-mono">
                      Rp
                    </span>
                    <input
                      type="number"
                      step={5000}
                      value={batchWageInput || ''}
                      onChange={(e) =>
                        setBatchWageInput(Math.max(0, parseInt(e.target.value, 10) || 0))
                      }
                      className="w-full bg-[#12011f] border border-purple-700 rounded-xl pl-10 pr-3.5 py-2.5 text-white font-mono font-bold text-sm focus:outline-none focus:border-indigo-400"
                    />
                  </div>

                  {/* Preset chips */}
                  <div className="flex items-center gap-1.5 mt-2">
                    {[100000, 140000, 150000, 200000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBatchWageInput(preset)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition cursor-pointer ${
                          batchWageInput === preset
                            ? 'bg-indigo-500 text-white shadow'
                            : 'bg-purple-900/60 text-purple-300 hover:bg-purple-800'
                        }`}
                      >
                        {preset / 1000}rb
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 bg-purple-950/60 border border-purple-800/80 rounded-xl text-[11px] text-purple-300">
                  Upah baru akan diterapkan ke <strong>{selectedRekapWorkers.length}</strong> pekerja terpilih di semua jadwal periode dan bangunan proyek.
                </div>
              </div>

              <div className="p-4 border-t border-purple-800/80 bg-[#160222] flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsBatchWageOpen(false)}
                  className="px-4 py-2 bg-purple-900/60 hover:bg-purple-800 text-purple-200 font-medium rounded-xl text-xs transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleApplyBatchWage}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs shadow-lg transition cursor-pointer active:scale-95"
                >
                  Terapkan Upah Baru
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
