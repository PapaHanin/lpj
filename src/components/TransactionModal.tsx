import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Plus,
  Trash2,
  Calculator,
  Calendar,
  Check,
  Sparkles,
  Receipt,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { useLpjStore } from '../store/lpjStore';
import {
  SubItem,
  TransactionJenis,
  TransactionMetode,
} from '../types';
import { formatRupiah, terbilangRupiah } from '../utils/terbilang';
import { getJenisBiaya, isTarikTunaiOrSp2d } from '../utils/calculations';
import {
  formatToIndonesianDate,
  indonesianDateToIso,
  extractMonthAndYear,
  extractInlineDatesFromText,
  BULAN_LIST,
} from '../utils/dateUtils';
import { getEarliestDanaMasukDate } from '../utils/lpjAuditUtils';
import { extractTransactionHistory } from '../utils/transactionHistory';
import { suggestBkuForDate, getHarmonizedDateForBku, parseBkuNumber } from '../utils/bkuUtils';
import {
  STANDARD_URAIAN_PRESETS,
  SubItemTaxAddonMode,
  UraianPresetOption,
  buildAutoTaxProposalForManualTx,
  buildManualDinasUraianFromRincian,
  computeSubItemTaxAddonAmount,
  detectSubItemTaxAddon,
  formatSubItemsForDinasUraian,
  getNextDinasBuktiNumber,
  inferSmartManualMeta,
  resolveRecommendedSubItemTaxAddonMode,
  syncDppAmountInUraian,
} from '../utils/dinasTemplateUtils';
import {
  detectHonorP2spTaxProfile,
  HonorP2spChoice,
  isPasirOrBatuItem,
} from '../utils/pajakUtils';
import {
  buildMergedMaterialCatalog,
  CatalogMaterialOption,
  normalizeMaterialKey,
  STANDARD_SATUAN_LIST,
} from '../utils/bahanTukangUtils';

export const TransactionModal: React.FC = () => {
  const {
    isTransactionModalOpen,
    closeTransactionModal,
    addTransaction,
    addTransactionWithTaxes,
    updateTransaction,
    transactionToEdit,
    modalPreset,
    transactions,
    pajakRows,
    profile,
    masterBahanList,
    customBahanList,
    upsertMasterBahanFromSubItems,
    showToast,
  } = useLpjStore();

  const [tanggal, setTanggal] = useState('');
  const [isoDate, setIsoDate] = useState('');
  const [uraian, setUraian] = useState('');
  const [nomorBukti, setNomorBukti] = useState('');
  const [metode, setMetode] = useState<TransactionMetode>('TUNAI');
  const [jenis, setJenis] = useState<TransactionJenis>('PENGELUARAN');
  const [jenisBiaya, setJenisBiaya] = useState<string>('Bahan');
  const [manualNominal, setManualNominal] = useState<number>(0);
  const [penerima, setPenerima] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [hasSubItems, setHasSubItems] = useState(false);
  const [subItems, setSubItems] = useState<SubItem[]>([]);
  const [shiftSubsequentBku, setShiftSubsequentBku] = useState(false);
  const [bkuSuggestionNotice, setBkuSuggestionNotice] = useState<string | null>(null);
  const [editTaxAddonMode, setEditTaxAddonMode] = useState<SubItemTaxAddonMode>('NONE');
  const [initialDetectedTaxAddon, setInitialDetectedTaxAddon] = useState<{
    mode: SubItemTaxAddonMode;
    fixedDiff: number;
  }>({ mode: 'NONE', fixedDiff: 0 });
  const [fixedTaxAddonAmount, setFixedTaxAddonAmount] = useState<number>(0);
  const [hasUserToggledTaxOff, setHasUserToggledTaxOff] = useState<boolean>(false);

  // Mode Input 3 Langkah + Pajak Otomatis 1-Klik & Deteksi Cerdas
  const [showAdvancedDetails, setShowAdvancedDetails] = useState<boolean>(false);
  const [userTouchedJenisBiaya, setUserTouchedJenisBiaya] = useState<boolean>(false);
  const [userTouchedNomorBukti, setUserTouchedNomorBukti] = useState<boolean>(false);
  const [manualAutoTaxEnabled, setManualAutoTaxEnabled] = useState<boolean>(true);
  const [manualAutoTaxMode, setManualAutoTaxMode] = useState<'BRUTO' | 'DPP'>('BRUTO');
  const [manualAutoTaxStatus, setManualAutoTaxStatus] = useState<'BELUM' | 'SUDAH'>('BELUM');
  const [manualPph4Rate, setManualPph4Rate] = useState<3.5 | 4>(3.5);
  const [manualHonorChoice, setManualHonorChoice] = useState<HonorP2spChoice>('NON_PNS');
  const [saveNewSubItemsToMaster, setSaveNewSubItemsToMaster] = useState<boolean>(true);
  const [openUraianDropdown, setOpenUraianDropdown] = useState<boolean>(false);
  const [uraianShowAllOptions, setUraianShowAllOptions] = useState<boolean>(false);
  const [highlightedUraianIdx, setHighlightedUraianIdx] = useState<number>(0);
  const uraianInputRef = useRef<HTMLInputElement | null>(null);
  const suppressNextUraianFocusOpenRef = useRef<boolean>(false);
  const lastSelectedUraianRef = useRef<string>('');
  const [openSubItemDropdownIdx, setOpenSubItemDropdownIdx] = useState<number | null>(null);
  const [highlightedCatalogIdx, setHighlightedCatalogIdx] = useState<number>(0);
  const volumeInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Recommend Kwitansi number based on transaction date
  const handleRecommendKwFromDate = () => {
    if (!tanggal) return;
    const sugg = suggestBkuForDate(transactions, tanggal, transactionToEdit?.id);
    const kwNumStr = `KW-${String(sugg.suggestedNum).padStart(3, '0')}`;
    setNomorBukti(kwNumStr);
    setUserTouchedNomorBukti(true);
    if (sugg.conflictsWithExisting) {
      setShiftSubsequentBku(true);
    }
    setBkuSuggestionNotice(
      `Nomor kwitansi disesuaikan mengikuti urutan tanggal: ${kwNumStr}`
    );
  };

  // Harmonize transaction date to match KW sequence
  const handleRecommendDateFromKw = () => {
    if (!nomorBukti.trim()) {
      setBkuSuggestionNotice('Ketikkan nomor bukti/kwitansi terlebih dahulu (contoh: KW-001).');
      return;
    }
    const parsed = parseBkuNumber(nomorBukti);
    if (!parsed) {
      setBkuSuggestionNotice(`Format ${nomorBukti} tidak valid. Gunakan format seperti KW-001.`);
      return;
    }
    const harmonizedDate = getHarmonizedDateForBku(
      transactions.filter((t) => t.id !== transactionToEdit?.id),
      parsed.num,
      tanggal
    );
    setTanggal(harmonizedDate);
    setIsoDate(indonesianDateToIso(harmonizedDate));
    setUserTouchedNomorBukti(true);
    setBkuSuggestionNotice(
      `Tanggal transaksi berhasil diselaraskan menjadi ${harmonizedDate} mengikuti urutan kwitansi ${nomorBukti}.`
    );
  };

  // Extract history of transactions previously created by the user
  const history = useMemo(
    () => extractTransactionHistory(transactions, transactionToEdit?.id),
    [transactions, transactionToEdit?.id]
  );

  // Gabungan Katalog Master Daftar Barang + custom + riwayat nota
  const mergedCatalog = useMemo(
    () =>
      buildMergedMaterialCatalog(
        masterBahanList,
        customBahanList,
        transactions,
        transactionToEdit?.id
      ),
    [masterBahanList, customBahanList, transactions, transactionToEdit?.id]
  );

  const combinedUnits = useMemo(() => {
    const unitMap = new Map<string, string>();
    [...mergedCatalog.uniqueUnits, ...STANDARD_SATUAN_LIST].forEach((u) => {
      const trimmed = u.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!unitMap.has(key)) unitMap.set(key, trimmed);
    });
    return Array.from(unitMap.values());
  }, [mergedCatalog.uniqueUnits]);

  // Daftar pilihan Uraian Transaksi (Template standar DAK + riwayat transaksi unik, tanpa duplikat)
  const mergedUraianOptions = useMemo<UraianPresetOption[]>(() => {
    const seen = new Set<string>();
    const combined: UraianPresetOption[] = [];

    STANDARD_URAIAN_PRESETS.forEach((preset) => {
      const key = preset.label.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(preset);
      }
    });

    history.uniqueUraian.forEach((past) => {
      const trimmed = past.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push({
          label: trimmed,
          kategori: 'Riwayat',
          source: 'riwayat',
        });
      }
    });

    return combined;
  }, [history.uniqueUraian]);

  const filteredUraianOptions = useMemo<UraianPresetOption[]>(() => {
    if (!openUraianDropdown) return [];
    if (uraianShowAllOptions) {
      return mergedUraianOptions;
    }
    const trimmed = uraian.trim().toLowerCase();
    if (!trimmed) {
      return mergedUraianOptions;
    }
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const matched = mergedUraianOptions.filter((opt) => {
      const haystack = `${opt.label} ${opt.kategori}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
    return matched.sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(trimmed) ? 0 : 1;
      const bStarts = b.label.toLowerCase().startsWith(trimmed) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      if (a.source !== b.source) return a.source === 'template' ? -1 : 1;
      return a.label.localeCompare(b.label, 'id-ID');
    });
  }, [openUraianDropdown, uraianShowAllOptions, uraian, mergedUraianOptions]);

  // Suggest next Kwitansi number (KW-001, KW-002, etc.) matching running kwitansi
  const getNextKwSuggestion = () => {
    const kwNumbers = transactions
      .map((t) => {
        const match = (t.nomorBukti || '').match(/(?:KW|BKU)[-\s]*(\d+)/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n) && n > 0);

    const maxKw = kwNumbers.length > 0 ? Math.max(...kwNumbers) : 0;
    const nextNum = maxKw + 1;
    return `KW-${String(nextNum).padStart(3, '0')}`;
  };

  // Tanggal otomatis mengikuti tanggal bulan berjalan
  const getDefaultDateForRunningMonth = () => {
    const now = new Date();
    const todayDay = now.getDate();
    const todayMonth = now.getMonth() + 1;
    const todayYear = now.getFullYear();

    const fromProfile = extractMonthAndYear(profile.bulanLaporan);
    if (!fromProfile) {
      const padDay = String(todayDay).padStart(2, '0');
      const padMonth = String(todayMonth).padStart(2, '0');
      return {
        slashDate: `${padDay}/${padMonth}/${todayYear}`,
        isoDate: `${todayYear}-${padMonth}-${padDay}`,
      };
    }

    const monthIdx = BULAN_LIST.findIndex(
      (m) => m.toLowerCase() === fromProfile.month.toLowerCase()
    );
    const targetMonthNum = monthIdx >= 0 ? monthIdx + 1 : todayMonth;
    const targetYear = fromProfile.year || todayYear;

    const daysInMonth = new Date(targetYear, targetMonthNum, 0).getDate();
    const safeDay = Math.min(todayDay, daysInMonth);

    const padDay = String(safeDay).padStart(2, '0');
    const padMonth = String(targetMonthNum).padStart(2, '0');

    return {
      slashDate: `${padDay}/${padMonth}/${targetYear}`,
      isoDate: `${targetYear}-${padMonth}-${padDay}`,
    };
  };

  // Derive active month & year for quick date suggestions
  const activeMonthInfo = () => {
    const fromProfile = extractMonthAndYear(profile.bulanLaporan);
    if (fromProfile) return fromProfile;
    const now = new Date();
    return {
      month: BULAN_LIST[now.getMonth()],
      year: now.getFullYear(),
    };
  };

  useEffect(() => {
    if (transactionToEdit) {
      const isSp2d = isTarikTunaiOrSp2d(transactionToEdit);
      const formattedEditDate = formatToIndonesianDate(transactionToEdit.tanggal);
      setTanggal(formattedEditDate);
      setIsoDate(indonesianDateToIso(formattedEditDate));
      setUraian(transactionToEdit.uraian);
      setNomorBukti(transactionToEdit.nomorBukti || '');
      setMetode(isSp2d ? 'TARIK_TUNAI' : transactionToEdit.metode);
      setJenis(isSp2d ? 'PENERIMAAN' : transactionToEdit.jenis);
      setJenisBiaya(isSp2d ? '' : (transactionToEdit.jenisBiaya || getJenisBiaya(transactionToEdit)));
      setPenerima(transactionToEdit.penerima || '');
      setKeterangan(transactionToEdit.keterangan || '');

      const isSub = Boolean(transactionToEdit.subItems && transactionToEdit.subItems.length > 0);
      setHasSubItems(isSub);
      setSubItems(transactionToEdit.subItems || []);

      const nominalVal =
        transactionToEdit.penerimaan > 0
          ? transactionToEdit.penerimaan
          : transactionToEdit.pengeluaran;
      setManualNominal(nominalVal);
      setShiftSubsequentBku(false);
      setBkuSuggestionNotice(null);
      const detectedAddon = detectSubItemTaxAddon(transactionToEdit);
      setInitialDetectedTaxAddon(detectedAddon);
      setEditTaxAddonMode(detectedAddon.mode);
      setFixedTaxAddonAmount(detectedAddon.fixedDiff);
      setHasUserToggledTaxOff(false);
      setShowAdvancedDetails(true);
      setUserTouchedJenisBiaya(true);
      setUserTouchedNomorBukti(true);
      setManualAutoTaxEnabled(false);
      setOpenUraianDropdown(false);
      setUraianShowAllOptions(false);
      setHighlightedUraianIdx(0);
      lastSelectedUraianRef.current = '';
      setOpenSubItemDropdownIdx(null);
      setHighlightedCatalogIdx(0);
      setSaveNewSubItemsToMaster(true);
    } else {
      // Default new transaction: tanggal otomatis mengikuti tanggal bulan berjalan, nomor bukti KW-xxx berjalan
      const { slashDate, isoDate: defaultIso } = getDefaultDateForRunningMonth();
      const defaultDateStr = modalPreset?.tanggal
        ? formatToIndonesianDate(modalPreset.tanggal)
        : slashDate;
      setTanggal(defaultDateStr);
      setIsoDate(modalPreset?.tanggal ? indonesianDateToIso(modalPreset.tanggal) : defaultIso);
      setUraian(modalPreset?.uraian || '');
      setNomorBukti(modalPreset?.nomorBukti || getNextKwSuggestion());
      setMetode(modalPreset?.metode || 'TUNAI');
      setJenis(modalPreset?.jenis || 'PENGELUARAN');
      setJenisBiaya('Bahan');
      setManualNominal(0);
      setPenerima('');
      setKeterangan('');
      setShiftSubsequentBku(false);
      setBkuSuggestionNotice(null);
      setInitialDetectedTaxAddon({ mode: 'NONE', fixedDiff: 0 });
      setEditTaxAddonMode('NONE');
      setFixedTaxAddonAmount(0);
      setShowAdvancedDetails(false);
      setUserTouchedJenisBiaya(false);
      setUserTouchedNomorBukti(Boolean(modalPreset?.nomorBukti));
      setOpenUraianDropdown(false);
      setUraianShowAllOptions(false);
      setHighlightedUraianIdx(0);
      lastSelectedUraianRef.current = '';
      setManualAutoTaxEnabled(true);
      setManualAutoTaxMode('BRUTO');
      setManualAutoTaxStatus('BELUM');
      setManualPph4Rate(3.5);
      setManualHonorChoice('NON_PNS');

      if (modalPreset?.metode === 'TARIK_TUNAI') {
        setNomorBukti(
          modalPreset?.nomorBukti ||
            getNextDinasBuktiNumber('CEK', defaultDateStr, transactions, pajakRows)
        );
      } else if (modalPreset?.metode === 'BANK' && modalPreset?.jenis === 'PENERIMAAN') {
        setNomorBukti(
          modalPreset?.nomorBukti ||
            getNextDinasBuktiNumber('TF', defaultDateStr, transactions, pajakRows)
        );
      }

      const wantsSub = Boolean(modalPreset?.withSubItems);
      setHasSubItems(wantsSub);
      setOpenSubItemDropdownIdx(null);
      setHighlightedCatalogIdx(0);
      setSaveNewSubItemsToMaster(true);
      if (wantsSub) {
        setSubItems([
          {
            id: `sub-${Date.now()}-1`,
            nama: '',
            volume: 1,
            satuan: '',
            hargaSatuan: 0,
            subtotal: 0,
          },
        ]);
      } else {
        setSubItems([]);
      }
    }
  }, [transactionToEdit, isTransactionModalOpen, modalPreset]);

  // Otomatis sinkronisasi nomor bukti dengan tanggal
  const syncKwWithDate = (dateStr: string) => {
    if (!dateStr || transactionToEdit) return;
    if (metode === 'TARIK_TUNAI') return;
    const sugg = suggestBkuForDate(transactions, dateStr);
    setNomorBukti(sugg.suggestedNo);
    if (sugg.conflictsWithExisting) {
      setShiftSubsequentBku(true);
      setBkuSuggestionNotice(
        `💡 Tanggal ${dateStr} disisipkan sebagai ${sugg.suggestedNo}. Kuitansi setelahnya (yang tadinya bernomor ${sugg.suggestedNo}, dst) otomatis digeser maju (+1) menjadi kuitansi berikutnya saat disimpan.`
      );
    } else {
      setShiftSubsequentBku(false);
      setBkuSuggestionNotice(null);
    }
  };

  // Handle native HTML date picker change
  const handleIsoDateChange = (isoVal: string) => {
    setIsoDate(isoVal);
    if (isoVal) {
      const formatted = formatToIndonesianDate(isoVal);
      setTanggal(formatted);
      syncKwWithDate(formatted);
    }
  };

  // Handle manual text date change
  const handleTextDateChange = (textVal: string) => {
    setTanggal(textVal);
    const convertedIso = indonesianDateToIso(textVal);
    if (convertedIso) {
      setIsoDate(convertedIso);
      syncKwWithDate(textVal);
    }
  };

  // Ketik manual uraian (tanpa autofill penerima/nominal/rincian)
  const handleUraianChange = (val: string) => {
    setUraian(val);
    setUraianShowAllOptions(false);
    setHighlightedUraianIdx(0);

    const selectedBase = lastSelectedUraianRef.current;
    if (
      selectedBase &&
      val.trim().toLowerCase().startsWith(selectedBase.toLowerCase()) &&
      val.length >= selectedBase.length
    ) {
      // User sedang mengedit/menambah kata di akhir uraian yang baru dipilih -> biarkan mengetik bebas
      setOpenUraianDropdown(false);
      return;
    }

    lastSelectedUraianRef.current = '';
    setOpenUraianDropdown(true);
  };

  // Pilih uraian dari daftar lalu arahkan kursor ke akhir teks agar langsung bisa edit/tambah kata
  const handleSelectUraianOption = (label: string) => {
    setUraian(label);
    lastSelectedUraianRef.current = label;
    setOpenUraianDropdown(false);
    setUraianShowAllOptions(false);
    setHighlightedUraianIdx(0);
    suppressNextUraianFocusOpenRef.current = true;

    requestAnimationFrame(() => {
      const el = uraianInputRef.current;
      if (el) {
        el.focus();
        const len = label.length;
        el.setSelectionRange(len, len);
      }
      setTimeout(() => {
        suppressNextUraianFocusOpenRef.current = false;
      }, 60);
    });
  };

  const handleToggleUraianDropdown = () => {
    if (openUraianDropdown) {
      setOpenUraianDropdown(false);
      setUraianShowAllOptions(false);
      return;
    }
    setUraianShowAllOptions(Boolean(uraian.trim()));
    setOpenUraianDropdown(true);
    setHighlightedUraianIdx(0);
    suppressNextUraianFocusOpenRef.current = true;
    requestAnimationFrame(() => {
      uraianInputRef.current?.focus();
      setTimeout(() => {
        suppressNextUraianFocusOpenRef.current = false;
      }, 60);
    });
  };

  // Linked BKU Pajak rows & recommended tax rule during Edit mode
  const linkedEditPajakRows = useMemo(() => {
    if (!transactionToEdit) return [];
    const oldBukti = (transactionToEdit.nomorBukti || '').trim();
    return pajakRows.filter((p) => {
      if (!p.isTaxRow) return false;
      if (p.linkedTxId) return p.linkedTxId === transactionToEdit.id;
      return Boolean(oldBukti && p.nomorBukti && p.nomorBukti.trim() === oldBukti);
    });
  }, [transactionToEdit, pajakRows]);

  const hasLockedPaidTax = useMemo(
    () =>
      linkedEditPajakRows.some(
        (r) => r.penerimaan > 0 && r.pengeluaran === 0 && r.statusSetor === 'SUDAH'
      ),
    [linkedEditPajakRows]
  );

  const recommendedTaxRule = useMemo(
    () =>
      resolveRecommendedSubItemTaxAddonMode({
        uraian,
        subItems,
        linkedPajakRows: linkedEditPajakRows,
      }),
    [uraian, subItems, linkedEditPajakRows]
  );

  const recommendedTaxCalc = useMemo(
    () => computeSubItemTaxAddonAmount(subItems, recommendedTaxRule.mode, 0),
    [subItems, recommendedTaxRule.mode]
  );

  // Sub-items calculation (preserving or recalculating detected PPN/PBJT tax add-on during Edit mode)
  const activeTaxAddonMode = transactionToEdit ? editTaxAddonMode : 'NONE';
  const subItemCalc = useMemo(
    () => computeSubItemTaxAddonAmount(subItems, activeTaxAddonMode, fixedTaxAddonAmount),
    [subItems, activeTaxAddonMode, fixedTaxAddonAmount]
  );
  const subItemsTotal = subItemCalc.subItemsTotal;
  const editTaxAddonAmount = hasSubItems ? subItemCalc.addonAmount : 0;
  const totalNominal = hasSubItems ? subItemCalc.totalNominal : manualNominal;
  const subItemsSummaryText = useMemo(
    () => (hasSubItems ? formatSubItemsForDinasUraian(subItems) : ''),
    [hasSubItems, subItems]
  );

  const isTaxAddonOutOfSync = Boolean(
    transactionToEdit &&
      hasSubItems &&
      (editTaxAddonMode === 'FIXED_ADDON' ||
        (!hasUserToggledTaxOff &&
          (editTaxAddonMode !== 'NONE' || initialDetectedTaxAddon.mode !== 'NONE') &&
          editTaxAddonAmount !== recommendedTaxCalc.addonAmount))
  );

  const syncEditTaxAddonOnSubItemsChange = (nextSubItems: SubItem[]) => {
    if (!transactionToEdit) return;
    if (editTaxAddonMode !== 'FIXED_ADDON' && (hasUserToggledTaxOff || editTaxAddonMode === 'NONE')) {
      return;
    }
    const nextRec = resolveRecommendedSubItemTaxAddonMode({
      uraian,
      subItems: nextSubItems,
      linkedPajakRows: linkedEditPajakRows,
    });
    if (nextRec.mode !== editTaxAddonMode || fixedTaxAddonAmount !== 0) {
      setEditTaxAddonMode(nextRec.mode);
      setFixedTaxAddonAmount(0);
    }
  };

  const handleRecalculateEditTax = () => {
    if (!transactionToEdit) return;
    setHasUserToggledTaxOff(false);
    setEditTaxAddonMode(recommendedTaxRule.mode);
    setFixedTaxAddonAmount(0);
    showToast({
      type: 'success',
      title: 'Pajak Nota Dihitung Ulang',
      message:
        recommendedTaxCalc.addonAmount > 0
          ? `${recommendedTaxRule.pajakLabel} diperbarui menjadi ${formatRupiah(
              recommendedTaxCalc.addonAmount
            )} (Total BKU: ${formatRupiah(recommendedTaxCalc.totalNominal)}).`
          : `${recommendedTaxRule.reason}. Total BKU disesuaikan ke ${formatRupiah(
              recommendedTaxCalc.totalNominal
            )}.`,
    });
  };

  const handleAddSubItem = () => {
    const newItem: SubItem = {
      id: `sub-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      nama: '',
      volume: 1,
      satuan: '',
      hargaSatuan: 0,
      subtotal: 0,
    };
    const nextItems = [...subItems, newItem];
    const nextIdx = subItems.length;
    setSubItems(nextItems);
    setHasSubItems(true);
    setOpenSubItemDropdownIdx(nextIdx);
    setHighlightedCatalogIdx(0);
    syncEditTaxAddonOnSubItemsChange(nextItems);
  };

  // Pilih item dari dropdown Katalog Daftar Barang / Riwayat -> isi Satuan & Harga lalu fokus ke Volume
  const handleSelectCatalogOption = (index: number, option: CatalogMaterialOption) => {
    const updated = [...subItems];
    const target = updated[index];
    if (!target) return;

    const vol =
      typeof target.volume === 'number'
        ? target.volume
        : parseFloat(String(target.volume)) || 0;

    updated[index] = {
      ...target,
      nama: option.namaBarang,
      satuan: option.namaSatuan,
      hargaSatuan: option.hargaSatuan,
      subtotal: vol * option.hargaSatuan,
    };
    setSubItems(updated);
    setOpenSubItemDropdownIdx(null);
    setHighlightedCatalogIdx(0);
    syncEditTaxAddonOnSubItemsChange(updated);

    requestAnimationFrame(() => {
      const volEl = volumeInputRefs.current[target.id];
      if (volEl) {
        volEl.focus();
        volEl.select();
      }
    });
  };

  const getFilteredCatalogOptions = (query: string): CatalogMaterialOption[] => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return mergedCatalog.items.slice(0, 14);
    }
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const matched = mergedCatalog.items.filter((opt) => {
      const haystack = `${opt.namaBarang} ${opt.kategori || ''} ${opt.namaSatuan}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
    return matched
      .sort((a, b) => {
        const aStarts = a.namaBarang.toLowerCase().startsWith(trimmed) ? 0 : 1;
        const bStarts = b.namaBarang.toLowerCase().startsWith(trimmed) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.namaBarang.localeCompare(b.namaBarang, 'id-ID');
      })
      .slice(0, 14);
  };

  // Handle item name change with automatic autofill for Satuan and Harga from Catalog/History
  const handleSubItemNameChange = (index: number, newNama: string) => {
    const updated = [...subItems];
    const current = { ...updated[index], nama: newNama };

    const key = normalizeMaterialKey(newNama);
    if (key) {
      const catalogItem = mergedCatalog.mapByNameKey.get(key);
      if (catalogItem) {
        current.satuan = catalogItem.namaSatuan;
        current.hargaSatuan = catalogItem.hargaSatuan;
        const vol =
          typeof current.volume === 'number'
            ? current.volume
            : parseFloat(String(current.volume)) || 0;
        current.subtotal = vol * catalogItem.hargaSatuan;
      }
    }

    updated[index] = current;
    setSubItems(updated);
    setOpenSubItemDropdownIdx(index);
    setHighlightedCatalogIdx(0);
    syncEditTaxAddonOnSubItemsChange(updated);
  };

  const handleUpdateSubItem = (
    index: number,
    field: keyof SubItem,
    value: string | number
  ) => {
    if (field === 'nama') {
      handleSubItemNameChange(index, String(value));
      return;
    }

    const updated = [...subItems];
    const current = { ...updated[index], [field]: value };

    if (field === 'volume' || field === 'hargaSatuan') {
      const vol = typeof current.volume === 'number' ? current.volume : parseFloat(String(current.volume)) || 0;
      const harga = typeof current.hargaSatuan === 'number' ? current.hargaSatuan : parseFloat(String(current.hargaSatuan)) || 0;
      current.subtotal = vol * harga;
    }

    updated[index] = current;
    setSubItems(updated);
    if (field === 'volume' || field === 'hargaSatuan') {
      syncEditTaxAddonOnSubItemsChange(updated);
    }
  };

  const handleRemoveSubItem = (index: number) => {
    const updated = subItems.filter((_, i) => i !== index);
    setSubItems(updated);
    if (updated.length === 0) {
      setHasSubItems(false);
    }
    syncEditTaxAddonOnSubItemsChange(updated);
  };

  const detectedHonorProfile = useMemo(
    () => detectHonorP2spTaxProfile(uraian, penerima),
    [uraian, penerima]
  );

  useEffect(() => {
    if (
      detectedHonorProfile.matched &&
      detectedHonorProfile.kind !== 'NEEDS_GOLONGAN' &&
      detectedHonorProfile.kind !== 'NONE'
    ) {
      setManualHonorChoice(detectedHonorProfile.kind);
    }
  }, [detectedHonorProfile]);

  const handleSelectHonorChoice = (choice: HonorP2spChoice) => {
    setManualHonorChoice(choice);
    if (!transactionToEdit) {
      setUraian((prev) => {
        const stripped = prev
          .replace(/\s*\((?:ASN\/PNS\s+Gol\.?\s*(?:IV|III|I\/II)|Non-PNS)\)\s*$/i, '')
          .trim();
        if (
          detectedHonorProfile.matched &&
          detectedHonorProfile.kind !== 'NEEDS_GOLONGAN' &&
          choice !== detectedHonorProfile.kind
        ) {
          const cleaned = stripped
            .replace(
              /\b(?:gol(?:ongan)?\.?\s*(?:iv|iii|ii|i|4|3|2|1)(?:\s*[\/\-]?\s*[a-e])?|non[\s\-]?pns|non[\s\-]?asn|honorer|gtt|ptt|asn|pns)\b/gi,
              ''
            )
            .replace(/\s{2,}/g, ' ')
            .trim();
          return cleaned || stripped;
        }
        return stripped;
      });
    }
  };

  const smartManualMeta = useMemo(() => {
    if (transactionToEdit) return null;
    return inferSmartManualMeta({
      uraian,
      penerima,
      nominal: totalNominal,
      metode,
      jenis,
      subItems: hasSubItems ? subItems : undefined,
      honorChoice: detectedHonorProfile.matched ? manualHonorChoice : undefined,
    });
  }, [
    transactionToEdit,
    uraian,
    penerima,
    totalNominal,
    metode,
    jenis,
    hasSubItems,
    subItems,
    detectedHonorProfile.matched,
    manualHonorChoice,
  ]);

  // Deteksi Cerdas di Belakang Layar: Jenis Biaya & Prefix Nomor Bukti otomatis saat belum diedit manual
  useEffect(() => {
    if (!isTransactionModalOpen || transactionToEdit || !smartManualMeta) {
      return;
    }
    if (!userTouchedJenisBiaya && jenis === 'PENGELUARAN') {
      if (smartManualMeta.suggestedJenisBiaya !== jenisBiaya) {
        setJenisBiaya(smartManualMeta.suggestedJenisBiaya);
      }
    }
    if (!userTouchedNomorBukti && !modalPreset?.nomorBukti && !shiftSubsequentBku) {
      const refDate = tanggal || '01/08/2026';
      let nextAutoNo = '';
      if (smartManualMeta.suggestedPrefix === 'SP2D') {
        nextAutoNo = 'SP2D-001';
      } else if (smartManualMeta.suggestedPrefix === 'BKT') {
        nextAutoNo = 'BKT-001';
      } else if (
        smartManualMeta.suggestedPrefix === 'TF' ||
        smartManualMeta.suggestedPrefix === 'SPL'
      ) {
        nextAutoNo = getNextDinasBuktiNumber(
          smartManualMeta.suggestedPrefix,
          refDate,
          transactions,
          pajakRows
        );
      } else {
        nextAutoNo = suggestBkuForDate(transactions, refDate).suggestedNo;
      }
      if (nextAutoNo && nextAutoNo !== nomorBukti) {
        setNomorBukti(nextAutoNo);
      }
    }
  }, [
    isTransactionModalOpen,
    transactionToEdit,
    smartManualMeta,
    userTouchedJenisBiaya,
    userTouchedNomorBukti,
    modalPreset?.nomorBukti,
    shiftSubsequentBku,
    jenis,
    jenisBiaya,
    tanggal,
    transactions,
    pajakRows,
    nomorBukti,
  ]);

  const autoManualTaxPreview = useMemo(() => {
    if (
      transactionToEdit ||
      jenis !== 'PENGELUARAN' ||
      metode === 'TARIK_TUNAI' ||
      totalNominal <= 0
    ) {
      return null;
    }
    return buildAutoTaxProposalForManualTx(
      {
        tanggal: tanggal || '01/08/2026',
        uraian,
        penerima,
        nomorBukti,
        metode,
        jenis,
        nominalInput: totalNominal,
        taxNominalMode: manualAutoTaxMode,
        statusSetor: manualAutoTaxStatus,
        pph4Persen: manualPph4Rate,
        honorChoice: detectedHonorProfile.matched ? manualHonorChoice : undefined,
        subItems: hasSubItems ? subItems : undefined,
      },
      transactions,
      pajakRows
    );
  }, [
    transactionToEdit,
    jenis,
    metode,
    totalNominal,
    tanggal,
    uraian,
    penerima,
    nomorBukti,
    manualAutoTaxMode,
    manualAutoTaxStatus,
    manualPph4Rate,
    detectedHonorProfile.matched,
    manualHonorChoice,
    hasSubItems,
    subItems,
    transactions,
    pajakRows,
  ]);

  const effectiveTotalNominal =
    !transactionToEdit && manualAutoTaxEnabled && autoManualTaxPreview?.eligible
      ? autoManualTaxPreview.finalPengeluaran
      : totalNominal;

  const isRingkasMode = !transactionToEdit;

  const prePeriodDateWarning = useMemo(() => {
    if (metode === 'BANK' && jenis === 'PENERIMAAN') return null;
    const earliest = getEarliestDanaMasukDate(transactions);
    if (!earliest) return null;
    const earliestIso = indonesianDateToIso(earliest);
    if (!earliestIso) return null;

    if (isoDate && isoDate < earliestIso) {
      return `Tanggal transaksi (${tanggal}) lebih awal dari tanggal Dana Masuk pertama (${earliest}). Pastikan bukti dan keterangan tersedia jika dicatat sebelum dana cair.`;
    }
    const inlineDates = extractInlineDatesFromText(uraian || '');
    const earlyInline = inlineDates.find((d) => {
      const dIso = indonesianDateToIso(d);
      return Boolean(dIso && dIso < earliestIso);
    });
    if (earlyInline) {
      return `Tanggal nota di uraian (${earlyInline}) berada sebelum Dana Masuk pertama (${earliest}). Pemeriksa Dinas akan meminta penjelasan jika belanja dilakukan sebelum dana cair.`;
    }
    return null;
  }, [metode, jenis, transactions, isoDate, tanggal, uraian]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Jalur 2: Mode Manual / Ringkas / Edit Transaksi Lama
    if (!uraian.trim()) {
      showToast({
        type: 'warning',
        title: 'Uraian Masih Kosong',
        message: 'Mohon isi uraian transaksi terlebih dahulu.',
      });
      return;
    }

    if (totalNominal <= 0) {
      showToast({
        type: 'warning',
        title: 'Nominal Belum Diisi',
        message: 'Nominal transaksi harus lebih dari Rp 0.',
      });
      return;
    }

    const isSp2dOrPenarikan =
      metode === 'TARIK_TUNAI' ||
      /sp2d/i.test(nomorBukti || '') ||
      /penarikan/i.test(uraian || '') ||
      /tarik tunai/i.test(uraian || '');

    const resolvedMetode = isSp2dOrPenarikan ? 'TARIK_TUNAI' : metode;
    const resolvedJenis = isSp2dOrPenarikan ? 'PENERIMAAN' : jenis;

    const shouldApplyManualAutoTax =
      !transactionToEdit &&
      !isSp2dOrPenarikan &&
      resolvedJenis === 'PENGELUARAN' &&
      manualAutoTaxEnabled &&
      Boolean(autoManualTaxPreview?.eligible && autoManualTaxPreview.taxRows.length > 0);

    let penerimaan = 0;
    let pengeluaran = 0;

    if (resolvedMetode === 'TARIK_TUNAI' || isSp2dOrPenarikan) {
      penerimaan = totalNominal;
      pengeluaran = totalNominal; // BK Bank kredit mutasi, tapi di BKU dan Kas Tunai tercatat di PENERIMAAN
    } else if (resolvedJenis === 'PENERIMAAN') {
      penerimaan = totalNominal;
      pengeluaran = 0;
    } else {
      penerimaan = 0;
      pengeluaran =
        shouldApplyManualAutoTax && autoManualTaxPreview
          ? autoManualTaxPreview.finalPengeluaran
          : totalNominal;
    }

    const syncedDppValue =
      activeTaxAddonMode === 'PPN_11_TAXABLE' ? subItemCalc.taxableDppTotal : subItemsTotal;

    let finalUraian = uraian;
    if (shouldApplyManualAutoTax && autoManualTaxPreview) {
      finalUraian = autoManualTaxPreview.finalUraian;
    } else if (
      !transactionToEdit &&
      detectedHonorProfile.matched &&
      detectedHonorProfile.kind === 'NEEDS_GOLONGAN' &&
      manualHonorChoice === 'PNS_GOL_1_2' &&
      !/ASN\/PNS\s+Gol\.?\s*I\/II/i.test(uraian)
    ) {
      finalUraian = `${uraian.trim()} (ASN/PNS Gol. I/II)`;
    } else if (
      transactionToEdit &&
      hasSubItems &&
      activeTaxAddonMode !== 'NONE' &&
      activeTaxAddonMode !== 'FIXED_ADDON'
    ) {
      const taxTagLabel = activeTaxAddonMode === 'PBJT_10' ? 'PBJT 10%' : 'PPN 11%';
      if (/\(DPP\s+Rp[\d.]+/i.test(uraian)) {
        finalUraian = syncDppAmountInUraian(uraian, syncedDppValue);
      } else if (/\(DPP di bawah Rp2\.000\.000[^)]*\)/i.test(uraian)) {
        finalUraian = uraian.replace(
          /\s*\(DPP di bawah Rp2\.000\.000[^)]*\)/i,
          ` (DPP Rp${syncedDppValue.toLocaleString('id-ID')} + ${taxTagLabel})`
        );
      } else if (syncedDppValue > 0 && editTaxAddonAmount > 0) {
        finalUraian = `${uraian.trim()} (DPP Rp${syncedDppValue.toLocaleString('id-ID')} + ${taxTagLabel})`;
      }
    } else if (
      transactionToEdit &&
      hasSubItems &&
      activeTaxAddonMode === 'NONE' &&
      recommendedTaxRule.mode === 'NONE'
    ) {
      if (/\(DPP\s+Rp[\d.]+\s*\+\s*(?:PPN\s*11%|PBJT\s*10%)\)/i.test(uraian)) {
        if (subItemCalc.taxableDppTotal > 0 && subItemCalc.taxableDppTotal <= 2_000_000) {
          finalUraian = uraian.replace(
            /\s*\(DPP\s+Rp[\d.]+\s*\+\s*(?:PPN\s*11%|PBJT\s*10%)\)/i,
            ' (DPP di bawah Rp2.000.000, tidak dipungut PPN/PPh 22)'
          );
        } else {
          finalUraian = uraian
            .replace(/\s*\(DPP\s+Rp[\d.]+\s*\+\s*(?:PPN\s*11%|PBJT\s*10%)\)/i, '')
            .trim();
        }
      }
    } else if (
      transactionToEdit &&
      totalNominal > 0 &&
      (totalNominal !== (transactionToEdit.pengeluaran || 0) || /\(DPP/i.test(uraian))
    ) {
      if (/\(DPP\s+Rp[\d.]+/i.test(uraian)) {
        let computedNewDpp = totalNominal;
        if (/\+\s*PPN\s*11%/i.test(uraian)) {
          const taxableBruto = hasSubItems
            ? subItems.reduce(
                (sum, s) =>
                  isPasirOrBatuItem(s.nama || '') || /upah|tukang|ongkos/i.test(s.nama || '')
                    ? sum
                    : sum + (s.subtotal || 0),
                0
              )
            : totalNominal;
          computedNewDpp = Math.round((taxableBruto * 100) / 111);
          if (computedNewDpp <= 2_000_000) {
            finalUraian = uraian.replace(
              /\s*\(DPP\s+Rp[\d.]+\s*\+\s*PPN\s*11%\)/i,
              ' (DPP di bawah Rp2.000.000, tidak dipungut PPN/PPh 22)'
            );
          } else {
            finalUraian = syncDppAmountInUraian(uraian, computedNewDpp);
          }
        } else if (/\+\s*PBJT\s*10%/i.test(uraian)) {
          computedNewDpp = Math.round((totalNominal * 100) / 110);
          finalUraian = syncDppAmountInUraian(uraian, computedNewDpp);
        } else {
          finalUraian = syncDppAmountInUraian(uraian, computedNewDpp);
        }
      } else if (/\(DPP di bawah Rp2\.000\.000[^)]*\)/i.test(uraian)) {
        const taxableBruto = hasSubItems
          ? subItems.reduce(
              (sum, s) =>
                isPasirOrBatuItem(s.nama || '') || /upah|tukang|ongkos/i.test(s.nama || '')
                  ? sum
                  : sum + (s.subtotal || 0),
              0
            )
          : totalNominal;
        const computedNewDpp = Math.round((taxableBruto * 100) / 111);
        if (computedNewDpp > 2_000_000) {
          finalUraian = uraian.replace(
            /\s*\(DPP di bawah Rp2\.000\.000[^)]*\)/i,
            ` (DPP Rp${computedNewDpp.toLocaleString('id-ID')} + PPN 11%)`
          );
        }
      }
    }

    const payload = {
      tanggal,
      uraian: finalUraian,
      nomorBukti,
      metode: resolvedMetode,
      jenis: resolvedJenis,
      jenisBiaya: resolvedJenis === 'PENGELUARAN' && !isSp2dOrPenarikan ? (jenisBiaya || 'Bahan') : undefined,
      penerimaan,
      pengeluaran,
      penerima,
      keterangan,
      subItems: hasSubItems ? subItems : undefined,
    };

    if (transactionToEdit) {
      updateTransaction(transactionToEdit.id, payload, { shiftSubsequentBku });
    } else if (shouldApplyManualAutoTax && autoManualTaxPreview) {
      addTransactionWithTaxes(payload, autoManualTaxPreview.taxRows, { shiftSubsequentBku });
      showToast({
        type: 'success',
        title: 'Transaksi + Pajak Otomatis Tersimpan',
        message: `${nomorBukti || 'Transaksi'} + ${autoManualTaxPreview.taxRows.length} baris pajak otomatis tercatat ke Buku Pajak (${manualAutoTaxStatus === 'BELUM' ? 'Belum Setor' : 'Sudah Setor'}).`,
      });
    } else {
      addTransaction(payload, { shiftSubsequentBku });
    }

    if (
      hasSubItems &&
      saveNewSubItemsToMaster &&
      subItems.length > 0 &&
      resolvedJenis === 'PENGELUARAN' &&
      !isSp2dOrPenarikan
    ) {
      upsertMasterBahanFromSubItems(subItems);
    }
  };

  if (!isTransactionModalOpen) return null;

  const currentMonthInfo = activeMonthInfo();

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border-2 border-amber-400">
        {/* Header (Purple + Yellow) */}
        <div className="flex items-center justify-between p-5 sm:p-6 bg-gradient-to-r from-[#1b052b] via-[#28083e] to-[#1b052b] text-white border-b-2 border-amber-400 sticky top-0 z-20">
          <div>
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-amber-400 animate-pulse"></span>
              <h2 className="text-lg sm:text-xl font-black text-white tracking-wide">
                {transactionToEdit
                  ? 'Edit Transaksi Pembukuan'
                  : hasSubItems && metode === 'TUNAI'
                  ? 'Input Belanja Kas Tunai (+ Rincian Barang)'
                  : 'Input Transaksi Cepat'}
              </h2>
            </div>
            <p className="text-xs text-purple-200/95 mt-1 font-medium">
              {hasSubItems && metode === 'TUNAI'
                ? 'Rincian disimpan di Kas Tunai. Nilai total belanja otomatis masuk ke Buku Kas Umum (BKU).'
                : 'Otomatis masuk ke BKU Umum, BKU Tunai / Bank, dan lembar Kwitansi resmi.'}
            </p>
          </div>
          <button
            onClick={closeTransactionModal}
            className="p-2 text-purple-200 hover:text-white hover:bg-purple-800/60 rounded-xl transition cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5 bg-white text-slate-950">
          {/* Banner Sinkronisasi Otomatis Kas Tunai ke Kas Umum (Mode Edit) */}
          {!isRingkasMode && metode === 'TUNAI' && jenis === 'PENGELUARAN' && (
            <div className="bg-emerald-50 border-2 border-emerald-400/80 rounded-2xl p-4 flex items-start gap-3 shadow-xs">
              <div className="p-2 bg-emerald-600 text-white rounded-xl font-bold shrink-0 mt-0.5 shadow-xs">
                <Check className="w-4 h-4 text-white" />
              </div>
              <div className="text-xs flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-black text-emerald-950 text-sm">
                    Sinkronisasi Otomatis ke Kas Umum (BKU)
                  </span>
                  <span className="bg-emerald-700 text-white text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wide">
                    Otomatis Aktif
                  </span>
                </div>
                <p className="text-emerald-900 font-medium mt-1 leading-relaxed">
                  {hasSubItems
                    ? `Rincian barang (volume, satuan, harga) akan dicatat lengkap di Kas Tunai. Sedangkan di Buku Kas Umum (BKU), sistem otomatis mencatat nama belanja dan JUMLAH TOTALNYA SAJA (${formatRupiah(totalNominal)}) tanpa rincian.`
                    : `Transaksi tunai ini otomatis tercatat di Kas Tunai dan Buku Kas Umum (BKU) sebesar nominal transaksi.`}
                </p>
              </div>
            </div>
          )}

          {/* FORM INPUT TRANSAKSI 3 LANGKAH */}
          {isRingkasMode && (
            <div className="space-y-4">
              {/* Langkah 1: Pilih Jenis Transaksi Cepat */}
              <div className="bg-purple-950/5 p-3.5 rounded-2xl border border-purple-200">
                <label className="block text-xs font-black text-purple-950 uppercase tracking-wide mb-2">
                  1. Pilih Jenis Transaksi
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMetode('TUNAI');
                      setJenis('PENGELUARAN');
                      setUserTouchedNomorBukti(false);
                      setUserTouchedJenisBiaya(false);
                      if (uraian === 'PENARIKAN DANA DARI BANK KE KAS TUNAI') setUraian('');
                    }}
                    className={`py-2.5 px-2.5 text-xs font-black rounded-xl border-2 transition text-center cursor-pointer ${
                      metode === 'TUNAI' && jenis === 'PENGELUARAN'
                        ? 'bg-amber-400 text-purple-950 border-amber-500 shadow-sm ring-2 ring-amber-300'
                        : 'bg-white border-purple-200 text-purple-950 hover:bg-purple-50 font-bold'
                    }`}
                  >
                    Belanja Tunai
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMetode('BANK');
                      setJenis('PENGELUARAN');
                      setUserTouchedNomorBukti(false);
                      setUserTouchedJenisBiaya(false);
                      if (uraian === 'PENARIKAN DANA DARI BANK KE KAS TUNAI') setUraian('');
                    }}
                    className={`py-2.5 px-2.5 text-xs font-black rounded-xl border-2 transition text-center cursor-pointer ${
                      metode === 'BANK' && jenis === 'PENGELUARAN'
                        ? 'bg-purple-900 text-amber-300 border-purple-700 shadow-sm ring-2 ring-purple-400'
                        : 'bg-white border-purple-200 text-purple-950 hover:bg-purple-50 font-bold'
                    }`}
                  >
                    Belanja Bank
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMetode('TARIK_TUNAI');
                      setJenis('PENERIMAAN');
                      setJenisBiaya('');
                      setHasSubItems(false);
                      setUraian('PENARIKAN DANA DARI BANK KE KAS TUNAI');
                      setUserTouchedNomorBukti(false);
                    }}
                    className={`py-2.5 px-2.5 text-xs font-black rounded-xl border-2 transition text-center cursor-pointer ${
                      metode === 'TARIK_TUNAI'
                        ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-purple-950 border-amber-500 shadow-sm ring-2 ring-amber-300'
                        : 'bg-white border-purple-200 text-purple-950 hover:bg-purple-50 font-bold'
                    }`}
                  >
                    Tarik Tunai (SP2D)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMetode('BANK');
                      setJenis('PENERIMAAN');
                      setJenisBiaya('');
                      setHasSubItems(false);
                      setUserTouchedNomorBukti(false);
                      if (uraian === 'PENARIKAN DANA DARI BANK KE KAS TUNAI') setUraian('');
                    }}
                    className={`py-2.5 px-2.5 text-xs font-black rounded-xl border-2 transition text-center cursor-pointer ${
                      metode === 'BANK' && jenis === 'PENERIMAAN'
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm ring-2 ring-emerald-300'
                        : 'bg-white border-purple-200 text-purple-950 hover:bg-purple-50 font-bold'
                    }`}
                  >
                    Dana Masuk Bank
                  </button>
                </div>
              </div>

              {/* Langkah 2: Tanggal, Toko/Penerima, & Uraian */}
              <div className="space-y-3 bg-white p-4 rounded-2xl border border-purple-200 shadow-2xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-black text-purple-950 uppercase tracking-wide mb-1.5">
                      2. Tanggal Transaksi
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="date"
                        value={isoDate}
                        onChange={(e) => handleIsoDateChange(e.target.value)}
                        className="w-11 px-1 py-2 bg-purple-50 border-2 border-purple-900/30 rounded-xl cursor-pointer text-purple-950 font-bold hover:bg-purple-100 transition"
                        title="Pilih tanggal dari kalender"
                      />
                      <input
                        type="text"
                        value={tanggal}
                        onChange={(e) => handleTextDateChange(e.target.value)}
                        placeholder={`Contoh: 15/08/${currentMonthInfo.year}`}
                        className="w-full text-sm font-black text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl px-3 py-2 focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden font-mono placeholder:text-slate-400"
                        required
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const d = formatToIndonesianDate(`01 ${currentMonthInfo.month} ${currentMonthInfo.year}`);
                          setTanggal(d);
                          setIsoDate(indonesianDateToIso(d));
                          syncKwWithDate(d);
                        }}
                        className="text-[10.5px] font-bold text-purple-900 bg-purple-100 hover:bg-amber-300 px-2 py-0.5 rounded-md cursor-pointer"
                      >
                        Awal Bulan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = formatToIndonesianDate(`15 ${currentMonthInfo.month} ${currentMonthInfo.year}`);
                          setTanggal(d);
                          setIsoDate(indonesianDateToIso(d));
                          syncKwWithDate(d);
                        }}
                        className="text-[10.5px] font-bold text-purple-900 bg-purple-100 hover:bg-amber-300 px-2 py-0.5 rounded-md cursor-pointer"
                      >
                        Tengah Bulan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const { slashDate, isoDate: defaultIso } = getDefaultDateForRunningMonth();
                          setTanggal(slashDate);
                          setIsoDate(defaultIso);
                          syncKwWithDate(slashDate);
                        }}
                        className="text-[10.5px] font-black text-purple-950 bg-amber-300 hover:bg-amber-400 px-2 py-0.5 rounded-md cursor-pointer"
                      >
                        Hari Ini
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-purple-950 uppercase tracking-wide mb-1.5">
                      Nama Toko / Penerima (Opsional)
                    </label>
                    <input
                      type="text"
                      list="historical-penerima-list"
                      value={penerima}
                      onChange={(e) => setPenerima(e.target.value)}
                      placeholder="Contoh: Toko Sinar Jaya / Tukang Ahmad"
                      className="w-full text-sm font-bold text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl px-3.5 py-2 focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden placeholder:text-slate-400"
                    />
                    {history.uniquePenerima.length > 0 && !penerima && (
                      <div className="flex flex-wrap items-center gap-1 mt-1.5">
                        {history.uniquePenerima.slice(0, 3).map((pastPenerima, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setPenerima(pastPenerima)}
                            className="text-[10.5px] font-bold text-purple-900 bg-purple-100 hover:bg-amber-300 px-2 py-0.5 rounded-md border border-purple-200 cursor-pointer truncate max-w-[140px]"
                          >
                            {pastPenerima}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-black text-purple-950 uppercase tracking-wide">
                      Uraian Transaksi
                    </label>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Pilih / ketik, lalu bebas edit kata
                    </span>
                  </div>

                  <div className="relative">
                    <input
                      ref={uraianInputRef}
                      type="text"
                      autoComplete="off"
                      value={uraian}
                      onFocus={() => {
                        if (suppressNextUraianFocusOpenRef.current) {
                          suppressNextUraianFocusOpenRef.current = false;
                          return;
                        }
                        if (!uraian.trim()) {
                          setUraianShowAllOptions(false);
                          setOpenUraianDropdown(true);
                          setHighlightedUraianIdx(0);
                        }
                      }}
                      onBlur={() => {
                        setTimeout(() => {
                          setOpenUraianDropdown(false);
                          setUraianShowAllOptions(false);
                        }, 150);
                      }}
                      onKeyDown={(e) => {
                        if (!openUraianDropdown || filteredUraianOptions.length === 0) {
                          return;
                        }
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setHighlightedUraianIdx((prev) =>
                            prev + 1 < filteredUraianOptions.length ? prev + 1 : 0
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedUraianIdx((prev) =>
                            prev - 1 >= 0 ? prev - 1 : filteredUraianOptions.length - 1
                          );
                        } else if (e.key === 'Enter') {
                          const selected =
                            filteredUraianOptions[highlightedUraianIdx] ||
                            filteredUraianOptions[0];
                          if (selected) {
                            e.preventDefault();
                            handleSelectUraianOption(selected.label);
                          }
                        } else if (e.key === 'Escape') {
                          setOpenUraianDropdown(false);
                          setUraianShowAllOptions(false);
                        }
                      }}
                      onChange={(e) => handleUraianChange(e.target.value)}
                      placeholder="Pilih atau ketik (mis: Pembelian Bahan Bangunan, Kayu, Batu, Pasir, Upah Tukang)..."
                      className="w-full text-sm font-bold text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl pl-3.5 pr-16 py-2.5 focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden placeholder:text-slate-400"
                      required
                    />
                    <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
                      {uraian && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setUraian('');
                            lastSelectedUraianRef.current = '';
                            setUraianShowAllOptions(false);
                            setOpenUraianDropdown(true);
                            setHighlightedUraianIdx(0);
                            requestAnimationFrame(() => uraianInputRef.current?.focus());
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Kosongkan uraian"
                          aria-label="Kosongkan uraian"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleToggleUraianDropdown();
                        }}
                        className="p-1.5 text-purple-700 hover:text-purple-950 hover:bg-purple-100 rounded-lg transition cursor-pointer"
                        title="Tampilkan daftar pilihan uraian"
                        aria-label="Tampilkan daftar pilihan uraian"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${
                            openUraianDropdown ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {openUraianDropdown && filteredUraianOptions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white rounded-xl border-2 border-purple-400 shadow-2xl overflow-hidden">
                        <div className="px-3 py-1.5 bg-[#220738] text-[10.5px] font-bold text-amber-300 flex items-center justify-between gap-2">
                          <span>Pilih Uraian Transaksi (Bisa Diedit / Ditambah Kata)</span>
                          <span className="text-purple-200 font-medium">↑↓ / Enter</span>
                        </div>
                        <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                          {filteredUraianOptions.map((opt, optIdx) => {
                            const isHighlighted = optIdx === highlightedUraianIdx;
                            return (
                              <button
                                key={`${opt.source}-${opt.label}-${optIdx}`}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleSelectUraianOption(opt.label);
                                }}
                                onMouseEnter={() => setHighlightedUraianIdx(optIdx)}
                                className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                                  isHighlighted
                                    ? 'bg-amber-50 border-l-4 border-l-amber-500'
                                    : 'hover:bg-purple-50/70'
                                }`}
                              >
                                <span className="text-xs sm:text-sm font-bold text-slate-950 truncate">
                                  {opt.label}
                                </span>
                                <span
                                  className={`text-[10px] font-black px-2 py-0.5 rounded shrink-0 ${
                                    opt.source === 'template'
                                      ? 'bg-purple-100 text-purple-900'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {opt.kategori}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {!uraian ? (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {STANDARD_URAIAN_PRESETS.slice(0, 5).map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSelectUraianOption(preset.label)}
                          className="text-[11px] font-bold text-purple-950 bg-amber-100 hover:bg-amber-300 px-2.5 py-0.5 rounded-lg border border-amber-300 cursor-pointer transition"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Anda dapat langsung mengetik atau menambah kata pada uraian di atas (mis. nama barang, ukuran, atau keterangan nota).
                    </p>
                  )}
                </div>

                {/* Deteksi Cerdas di Belakang Layar (1-baris ringkas) */}
                {smartManualMeta && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-purple-50 border border-purple-200 text-[11px]">
                    <div className="flex items-center gap-1.5 text-purple-950 font-semibold">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>
                        Deteksi Otomatis: No. Bukti <strong className="font-mono">{nomorBukti}</strong>
                        {jenis === 'PENGELUARAN' && metode !== 'TARIK_TUNAI' && (
                          <> • Jenis Biaya <strong>{jenisBiaya}</strong></>
                        )}
                      </span>
                    </div>
                    {smartManualMeta.reasonLabel && !autoManualTaxPreview?.eligible && (
                      <span className="font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-300">
                        {smartManualMeta.reasonLabel}
                      </span>
                    )}
                  </div>
                )}

                {prePeriodDateWarning && (
                  <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-xl text-xs font-bold text-rose-900">
                    Peringatan Periode Dana: {prePeriodDateWarning}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODE EDIT: Baris 1 Metode & Jenis */}
          {!isRingkasMode && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-purple-950/5 p-4 rounded-2xl border border-purple-200">
            <div>
              <label className="block text-xs font-black text-purple-950 uppercase tracking-wide mb-2">
                Metode Pembukuan
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setMetode('TUNAI')}
                  className={`py-2.5 px-2 text-xs font-black rounded-xl border-2 transition text-center cursor-pointer ${
                    metode === 'TUNAI'
                      ? 'bg-amber-400 text-purple-950 border-amber-500 shadow-md ring-2 ring-amber-300'
                      : 'bg-white border-purple-200 text-purple-950 hover:bg-purple-50 font-bold'
                  }`}
                >
                  Kas Tunai
                </button>
                <button
                  type="button"
                  onClick={() => setMetode('BANK')}
                  className={`py-2.5 px-2 text-xs font-black rounded-xl border-2 transition text-center cursor-pointer ${
                    metode === 'BANK'
                      ? 'bg-purple-900 text-amber-300 border-purple-700 shadow-md ring-2 ring-purple-500'
                      : 'bg-white border-purple-200 text-purple-950 hover:bg-purple-50 font-bold'
                  }`}
                >
                  Bank
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMetode('TARIK_TUNAI');
                    setJenis('PENERIMAAN');
                    setJenisBiaya('');
                    setUraian('PENARIKAN DANA DARI BANK KE KAS TUNAI');
                    if (!nomorBukti || /^KW/i.test(nomorBukti)) {
                      setNomorBukti('SP2D-001');
                    }
                  }}
                  className={`py-2.5 px-2 text-xs font-black rounded-xl border-2 transition text-center cursor-pointer ${
                    metode === 'TARIK_TUNAI'
                      ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-purple-950 border-amber-500 shadow-md ring-2 ring-amber-300'
                      : 'bg-white border-purple-200 text-purple-950 hover:bg-purple-50 font-bold'
                  }`}
                >
                  Tarik Tunai (SP2D)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-black text-purple-950 uppercase tracking-wide mb-2">
                Jenis Transaksi
              </label>
              {metode === 'TARIK_TUNAI' ? (
                <div className="bg-emerald-50 border-2 border-emerald-500 text-emerald-950 font-black py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs">
                  <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Penerimaan (Debet) — Dana SP2D Masuk ke Kas Tunai</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setJenis('PENGELUARAN')}
                    className={`py-2.5 px-3 text-xs font-black rounded-xl border-2 transition text-center cursor-pointer ${
                      jenis === 'PENGELUARAN'
                        ? 'bg-rose-600 text-white border-rose-700 shadow-md ring-2 ring-rose-300'
                        : 'bg-white border-purple-200 text-purple-950 hover:bg-purple-50 font-bold'
                    }`}
                  >
                    Pengeluaran (Kredit)
                  </button>
                  <button
                    type="button"
                    onClick={() => setJenis('PENERIMAAN')}
                    className={`py-2.5 px-3 text-xs font-black rounded-xl border-2 transition text-center cursor-pointer ${
                      jenis === 'PENERIMAAN'
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-300'
                        : 'bg-white border-purple-200 text-purple-950 hover:bg-purple-50 font-bold'
                    }`}
                  >
                    Penerimaan (Debet)
                  </button>
                </div>
              )}
            </div>
          </div>
          )}

          {/* MODE LENGKAP / EDIT / TEMPLATE DINAS: Baris 2 Tanggal & No Bukti */}
          {!isRingkasMode && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-black text-purple-950 uppercase tracking-wide mb-1.5 flex items-center justify-between">
                <span>Tanggal Transaksi</span>
                <span className="text-[11px] font-bold text-purple-700">Semua Bulan Didukung</span>
              </label>
              <div className="flex gap-2">
                {/* HTML5 Date picker to choose any month & day easily */}
                <input
                  type="date"
                  value={isoDate}
                  onChange={(e) => handleIsoDateChange(e.target.value)}
                  className="w-11 px-1 py-2.5 bg-purple-50 border-2 border-purple-900/30 rounded-xl cursor-pointer text-purple-950 font-bold hover:bg-purple-100 transition"
                  title="Pilih tanggal dari kalender"
                />
                {/* Text format "11/08/2026" */}
                <input
                  type="text"
                  value={tanggal}
                  onChange={(e) => handleTextDateChange(e.target.value)}
                  placeholder={`Contoh: 15/08/${currentMonthInfo.year}`}
                  className="w-full text-sm font-black text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl px-3.5 py-2.5 focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden font-mono placeholder:text-slate-400"
                  required
                />
              </div>

              {/* Dynamic quick date buttons based on active month */}
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[11px] font-bold text-slate-500">Cepat:</span>
                <button
                  type="button"
                  onClick={() => {
                    const d = formatToIndonesianDate(`01 ${currentMonthInfo.month} ${currentMonthInfo.year}`);
                    setTanggal(d);
                    setIsoDate(indonesianDateToIso(d));
                    syncKwWithDate(d);
                  }}
                  className="text-[11px] font-bold text-purple-900 bg-purple-100 hover:bg-amber-300 hover:text-purple-950 px-2 py-0.5 rounded-md transition cursor-pointer"
                >
                  Awal Bulan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = formatToIndonesianDate(`15 ${currentMonthInfo.month} ${currentMonthInfo.year}`);
                    setTanggal(d);
                    setIsoDate(indonesianDateToIso(d));
                    syncKwWithDate(d);
                  }}
                  className="text-[11px] font-bold text-purple-900 bg-purple-100 hover:bg-amber-300 hover:text-purple-950 px-2 py-0.5 rounded-md transition cursor-pointer"
                >
                  Tengah Bulan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const { slashDate, isoDate: defaultIso } = getDefaultDateForRunningMonth();
                    setTanggal(slashDate);
                    setIsoDate(defaultIso);
                    syncKwWithDate(slashDate);
                  }}
                  className="text-[11px] font-black text-purple-950 bg-amber-300 hover:bg-amber-400 px-2 py-0.5 rounded-md transition cursor-pointer"
                  title="Otomatis mengikuti tanggal hari ini pada bulan berjalan"
                >
                  Hari Ini ({getDefaultDateForRunningMonth().slashDate})
                </button>
              </div>
              {prePeriodDateWarning && (
                <div className="mt-2 p-2 bg-rose-50 border border-rose-300 rounded-xl text-[11px] font-bold text-rose-900">
                  Peringatan Periode Dana: {prePeriodDateWarning}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-black text-purple-950 uppercase tracking-wide">
                  Nomor Bukti (KWITANSI / SP2D / BB)
                </label>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRecommendKwFromDate}
                    className="text-[11px] font-bold text-purple-800 hover:text-purple-950 hover:underline flex items-center gap-1 cursor-pointer"
                    title="Hitung nomor urut kwitansi berdasarkan urutan tanggal transaksi"
                  >
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    <span>KW dr Tanggal</span>
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={handleRecommendDateFromKw}
                    className="text-[11px] font-bold text-amber-700 hover:text-amber-900 hover:underline flex items-center gap-1 cursor-pointer"
                    title="Sesuaikan tanggal nota mengikuti posisi nomor kwitansi"
                  >
                    <Calendar className="w-3 h-3 text-amber-600" />
                    <span>Tanggal dr KW</span>
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={nomorBukti}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNomorBukti(val);
                    setUserTouchedNomorBukti(true);
                    const parsed = parseBkuNumber(val);
                    if (parsed) {
                      const isUsed = transactions.some(
                        (t) =>
                          t.id !== transactionToEdit?.id &&
                          parseBkuNumber(t.nomorBukti || '')?.num === parsed.num
                      );
                      if (isUsed) {
                        setShiftSubsequentBku(true);
                        setBkuSuggestionNotice(
                          `💡 Nomor ${val} sudah dipakai oleh transaksi lain. Auto-Geser aktif: nomor ${val} dan kuitansi setelahnya otomatis digeser naik (+1) saat disimpan.`
                        );
                      } else {
                        setBkuSuggestionNotice(null);
                      }
                    } else {
                      setBkuSuggestionNotice(null);
                    }
                  }}
                  placeholder="Contoh: KW-001, KW-002, SP2D-001, BB-001"
                  className="w-full text-sm font-black text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl px-3.5 py-2.5 focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden font-mono placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    setNomorBukti(getNextKwSuggestion());
                    setUserTouchedNomorBukti(true);
                  }}
                  className="shrink-0 text-xs font-black text-purple-950 bg-amber-400 hover:bg-amber-300 border border-amber-500 px-3.5 py-2.5 rounded-xl transition shadow-xs cursor-pointer flex items-center gap-1"
                  title="Gunakan nomor urut kwitansi berjalan terakhir + 1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto KW</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span className="text-[10px] font-bold text-slate-500">Format Bukti:</span>
                {['KW-001', 'KW-002', 'SP2D-001', 'BB-001'].map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setNomorBukti(fmt);
                      setUserTouchedNomorBukti(true);
                    }}
                    className="text-[10px] font-mono font-bold text-purple-900 bg-purple-100 hover:bg-amber-300 hover:text-purple-950 px-2 py-0.5 rounded border border-purple-200 transition cursor-pointer"
                  >
                    {fmt}
                  </button>
                ))}
              </div>

              {/* Helper Notice from Date Suggestion */}
              {bkuSuggestionNotice && (
                <div className="mt-1.5 p-1.5 bg-purple-50 border border-purple-200 rounded-lg text-[11px] text-purple-900">
                  {bkuSuggestionNotice}
                </div>
              )}

              {/* Missed / Backdated Transaction Helper */}
              <div className="mt-2 p-2 bg-amber-50/90 border border-amber-300 rounded-xl">
                <label className="flex items-start gap-2 cursor-pointer select-none text-xs">
                  <input
                    type="checkbox"
                    checked={shiftSubsequentBku}
                    onChange={(e) => setShiftSubsequentBku(e.target.checked)}
                    className="w-4 h-4 mt-0.5 text-purple-900 border-slate-400 rounded focus:ring-amber-500"
                  />
                  <div>
                    <span className="font-bold text-purple-950">
                      Sisipkan nomor KW ini & otomatis geser nomor setelahnya (+1)
                    </span>
                    <p className="text-[11px] text-slate-600 leading-tight mt-0.5">
                      Sangat berguna jika ada kuitansi bulan lalu yang terlewat setelah Anda menginput kuitansi berikutnya. Nomor kwitansi berikutnya akan otomatis dimajukan +1 secara rapi.
                    </p>
                  </div>
                </label>
              </div>
            </div>
          </div>
          )}

          {/* MODE EDIT: Baris 3 Uraian Transaksi & Penerima */}
          {!isRingkasMode && (
          <>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-black text-purple-950 uppercase tracking-wide">
                Uraian Transaksi
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {jenis === 'PENGELUARAN' && hasSubItems && subItemsSummaryText && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = buildManualDinasUraianFromRincian({
                        subItems,
                        penerima,
                        nominal: totalNominal,
                        jenis,
                      });
                      if (next) {
                        setUraian(next);
                        lastSelectedUraianRef.current = '';
                      }
                    }}
                    className="text-[11px] font-black px-2.5 py-0.5 rounded-lg border transition cursor-pointer flex items-center gap-1 bg-amber-300 text-purple-950 border-amber-500 hover:bg-amber-400"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Susun Uraian Format Dinas (Rincian + Toko)</span>
                  </button>
                )}
                <span className="text-[11px] font-semibold text-slate-500">
                  Pilih / ketik, lalu bebas edit kata
                </span>
              </div>
            </div>

            <div className="relative">
              <input
                ref={uraianInputRef}
                type="text"
                autoComplete="off"
                value={uraian}
                onFocus={() => {
                  if (suppressNextUraianFocusOpenRef.current) {
                    suppressNextUraianFocusOpenRef.current = false;
                    return;
                  }
                  if (!uraian.trim()) {
                    setUraianShowAllOptions(false);
                    setOpenUraianDropdown(true);
                    setHighlightedUraianIdx(0);
                  }
                }}
                onBlur={() => {
                  setTimeout(() => {
                    setOpenUraianDropdown(false);
                    setUraianShowAllOptions(false);
                  }, 150);
                }}
                onKeyDown={(e) => {
                  if (!openUraianDropdown || filteredUraianOptions.length === 0) {
                    return;
                  }
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setHighlightedUraianIdx((prev) =>
                      prev + 1 < filteredUraianOptions.length ? prev + 1 : 0
                    );
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setHighlightedUraianIdx((prev) =>
                      prev - 1 >= 0 ? prev - 1 : filteredUraianOptions.length - 1
                    );
                  } else if (e.key === 'Enter') {
                    const selected =
                      filteredUraianOptions[highlightedUraianIdx] ||
                      filteredUraianOptions[0];
                    if (selected) {
                      e.preventDefault();
                      handleSelectUraianOption(selected.label);
                    }
                  } else if (e.key === 'Escape') {
                    setOpenUraianDropdown(false);
                    setUraianShowAllOptions(false);
                  }
                }}
                onChange={(e) => handleUraianChange(e.target.value)}
                placeholder="Pilih atau ketik (mis: Pembelian Bahan Bangunan, Kayu, Batu, Pasir, Upah Tukang)..."
                className="w-full text-sm font-bold text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl pl-3.5 pr-16 py-2.5 focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden placeholder:text-slate-400"
                required
              />
              <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
                {uraian && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setUraian('');
                      lastSelectedUraianRef.current = '';
                      setUraianShowAllOptions(false);
                      setOpenUraianDropdown(true);
                      setHighlightedUraianIdx(0);
                      requestAnimationFrame(() => uraianInputRef.current?.focus());
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                    title="Kosongkan uraian"
                    aria-label="Kosongkan uraian"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleToggleUraianDropdown();
                  }}
                  className="p-1.5 text-purple-700 hover:text-purple-950 hover:bg-purple-100 rounded-lg transition cursor-pointer"
                  title="Tampilkan daftar pilihan uraian"
                  aria-label="Tampilkan daftar pilihan uraian"
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      openUraianDropdown ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {openUraianDropdown && filteredUraianOptions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white rounded-xl border-2 border-purple-400 shadow-2xl overflow-hidden">
                  <div className="px-3 py-1.5 bg-[#220738] text-[10.5px] font-bold text-amber-300 flex items-center justify-between gap-2">
                    <span>Pilih Uraian Transaksi (Bisa Diedit / Ditambah Kata)</span>
                    <span className="text-purple-200 font-medium">↑↓ / Enter</span>
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {filteredUraianOptions.map((opt, optIdx) => {
                      const isHighlighted = optIdx === highlightedUraianIdx;
                      return (
                        <button
                          key={`${opt.source}-${opt.label}-${optIdx}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectUraianOption(opt.label);
                          }}
                          onMouseEnter={() => setHighlightedUraianIdx(optIdx)}
                          className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                            isHighlighted
                              ? 'bg-amber-50 border-l-4 border-l-amber-500'
                              : 'hover:bg-purple-50/70'
                          }`}
                        >
                          <span className="text-xs sm:text-sm font-bold text-slate-950 truncate">
                            {opt.label}
                          </span>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded shrink-0 ${
                              opt.source === 'template'
                                ? 'bg-purple-100 text-purple-900'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {opt.kategori}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {!uraian ? (
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {STANDARD_URAIAN_PRESETS.slice(0, 5).map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectUraianOption(preset.label)}
                    className="text-[11px] font-bold text-purple-950 bg-amber-100 hover:bg-amber-300 px-2.5 py-1 rounded-lg transition border border-amber-300 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 mt-1">
                Anda dapat langsung mengetik atau menambah kata pada uraian di atas (mis. nama barang, ukuran, atau keterangan nota).
              </p>
            )}

            {/* Pilihan Jenis Biaya untuk Kolom 8 BKU */}
            {jenis === 'PENGELUARAN' && (
              <div className="mt-3 bg-purple-50/60 p-3 rounded-2xl border border-purple-200">
                <label className="block text-xs font-black text-purple-950 uppercase tracking-wide mb-1.5 flex items-center justify-between">
                  <span>Jenis Biaya (Kolom 8 Buku Kas Umum)</span>
                  <span className="text-[11px] font-bold text-purple-700">Format Resmi BKU</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {['Bahan', 'Upah', 'Alat', 'Operasional'].map((kat) => (
                    <button
                      key={kat}
                      type="button"
                      onClick={() => {
                        setJenisBiaya(kat);
                        setUserTouchedJenisBiaya(true);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                        jenisBiaya === kat
                          ? 'bg-amber-400 text-purple-950 border-amber-500 shadow-xs font-black ring-1 ring-amber-400'
                          : 'bg-white text-purple-900 border-purple-200 hover:bg-purple-100'
                      }`}
                    >
                      {kat}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={jenisBiaya}
                    onChange={(e) => {
                      setJenisBiaya(e.target.value);
                      setUserTouchedJenisBiaya(true);
                    }}
                    placeholder="Atau ketik jenis biaya..."
                    className="flex-1 min-w-[140px] text-xs font-bold text-slate-950 bg-white border border-purple-300 rounded-xl px-3 py-1.5 focus:border-amber-500 focus:outline-hidden"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Baris 4: Penerima / Fasilitator */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-black text-purple-950 uppercase tracking-wide">
                Penerima / Pihak Ketiga (Toko / Tukang / Fasilitator)
              </label>
              {history.uniquePenerima.length > 0 && (
                <span className="text-[11px] font-bold text-purple-700">
                  {history.uniquePenerima.length} penerima dari riwayat
                </span>
              )}
            </div>
            <input
              type="text"
              list="historical-penerima-list"
              value={penerima}
              onChange={(e) => setPenerima(e.target.value)}
              placeholder="Contoh: Toko Bangunan Berkah / Moh. Rizal Daudo / Tukang Ahmad"
              className="w-full text-sm font-bold text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl px-3.5 py-2.5 focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden placeholder:text-slate-400"
            />

            {/* Quick chips penerima dari riwayat */}
            {history.uniquePenerima.length > 0 && !penerima && (
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  Penerima sebelumnya:
                </span>
                {history.uniquePenerima.slice(0, 4).map((pastPenerima, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPenerima(pastPenerima)}
                    className="text-[11px] font-bold text-purple-900 bg-purple-100/90 hover:bg-amber-300 hover:text-purple-950 px-2.5 py-1 rounded-lg transition border border-purple-200 cursor-pointer"
                  >
                    {pastPenerima}
                  </button>
                ))}
              </div>
            )}
          </div>
          </>
          )}

          {/* Pilihan Format Belanja: Format Nota (Rincian) vs Nominal Langsung */}
          <div className="space-y-3">
            {!isRingkasMode ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-black text-purple-950 uppercase tracking-wide">
                Format Input Belanja
              </label>
              <div className="flex rounded-xl p-1 bg-purple-950/10 border border-purple-200 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setHasSubItems(true);
                    if (subItems.length === 0) {
                      handleAddSubItem();
                    }
                  }}
                  className={`py-1.5 px-3 text-xs font-black rounded-lg transition text-center cursor-pointer flex items-center gap-1.5 ${
                    hasSubItems
                      ? 'bg-amber-400 text-purple-950 shadow-xs border border-amber-500'
                      : 'text-purple-900 hover:bg-white/60 font-bold'
                  }`}
                >
                  <Calculator className="w-3.5 h-3.5 text-purple-950" />
                  <span>Format Nota (Rincian Barang)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHasSubItems(false)}
                  className={`py-1.5 px-3 text-xs font-black rounded-lg transition text-center cursor-pointer flex items-center gap-1.5 ${
                    !hasSubItems
                      ? 'bg-purple-900 text-amber-300 shadow-xs border border-purple-800'
                      : 'text-purple-900 hover:bg-white/60 font-bold'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5 text-amber-300" />
                  <span>Nominal Langsung (Satu Total)</span>
                </button>
              </div>
            </div>
            ) : (
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-black text-purple-950 uppercase tracking-wide">
                3. Nominal Transaksi
              </label>
              {metode !== 'TARIK_TUNAI' && jenis === 'PENGELUARAN' && (
                <button
                  type="button"
                  onClick={() => {
                    if (hasSubItems) {
                      setHasSubItems(false);
                    } else {
                      setHasSubItems(true);
                      if (subItems.length === 0) handleAddSubItem();
                    }
                  }}
                  className="text-[11px] font-bold text-purple-800 hover:text-purple-950 bg-purple-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg border border-purple-200 cursor-pointer flex items-center gap-1"
                >
                  <Calculator className="w-3 h-3" />
                  <span>
                    {hasSubItems
                      ? 'Kembali ke Nominal Langsung'
                      : '+ Rincian Barang (Auto Satuan & Harga)'}
                  </span>
                </button>
              )}
            </div>
            )}

            {hasSubItems ? (
              <div className="bg-purple-950/5 p-4 sm:p-5 rounded-2xl border-2 border-purple-300/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-black text-purple-950 flex items-center gap-1.5 uppercase tracking-wide">
                      <Calculator className="w-4 h-4 text-amber-500" />
                      Rincian Barang Belanja (Auto Satuan & Harga)
                    </span>
                    <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                      Ketik nama barang dari Katalog Daftar Barang — <strong>Satuan & Harga Satuan langsung terisi otomatis</strong>, Anda sisa mengisi <strong>Volume</strong>-nya saja.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddSubItem}
                    className="inline-flex items-center space-x-1.5 text-xs font-black text-purple-950 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 px-3.5 py-2 rounded-xl border border-amber-400 shadow-xs transition active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Tambah Baris Barang</span>
                  </button>
                </div>

                {mergedCatalog.items.length > 0 && (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-900 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-300 font-medium">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      <strong>{mergedCatalog.items.length} barang/jasa siap pakai</strong> dari Katalog Daftar Barang & Riwayat. Pilih nama barang untuk isi satuan & harga otomatis.
                    </span>
                  </div>
                )}

                {subItems.length > 0 ? (
                  <div className="space-y-2 mt-3">
                    {/* Table Header */}
                    <div className="grid grid-cols-12 gap-2 text-[11px] font-black text-amber-300 bg-[#220738] p-2.5 rounded-xl uppercase tracking-wider">
                      <div className="col-span-5 sm:col-span-5">Nama Barang / Pekerjaan</div>
                      <div className="col-span-2 text-center">Volume</div>
                      <div className="col-span-2 text-center">Satuan</div>
                      <div className="col-span-2 text-right">Harga Satuan (Rp)</div>
                      <div className="col-span-1 text-center">Hapus</div>
                    </div>

                    {/* Sub-item rows */}
                    {subItems.map((item, idx) => {
                      const matchedCatalogItem = mergedCatalog.mapByNameKey.get(
                        normalizeMaterialKey(item.nama)
                      );
                      const filteredOpts =
                        openSubItemDropdownIdx === idx
                          ? getFilteredCatalogOptions(item.nama)
                          : [];

                      return (
                        <div
                          key={item.id}
                          className="grid grid-cols-12 gap-2 items-start bg-white p-2 rounded-xl border border-purple-200 shadow-xs relative"
                        >
                          <div className="col-span-5 sm:col-span-5 relative">
                            <input
                              type="text"
                              autoComplete="off"
                              value={item.nama}
                              onFocus={() => {
                                setOpenSubItemDropdownIdx(idx);
                                setHighlightedCatalogIdx(0);
                              }}
                              onBlur={() => {
                                setTimeout(() => {
                                  setOpenSubItemDropdownIdx((prev) =>
                                    prev === idx ? null : prev
                                  );
                                }, 150);
                              }}
                              onKeyDown={(e) => {
                                if (openSubItemDropdownIdx !== idx || filteredOpts.length === 0) {
                                  return;
                                }
                                if (e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  setHighlightedCatalogIdx((prev) =>
                                    prev + 1 < filteredOpts.length ? prev + 1 : 0
                                  );
                                } else if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  setHighlightedCatalogIdx((prev) =>
                                    prev - 1 >= 0 ? prev - 1 : filteredOpts.length - 1
                                  );
                                } else if (e.key === 'Enter') {
                                  const selectedOpt =
                                    filteredOpts[highlightedCatalogIdx] || filteredOpts[0];
                                  if (selectedOpt) {
                                    e.preventDefault();
                                    handleSelectCatalogOption(idx, selectedOpt);
                                  }
                                } else if (e.key === 'Escape') {
                                  setOpenSubItemDropdownIdx(null);
                                }
                              }}
                              onChange={(e) => handleUpdateSubItem(idx, 'nama', e.target.value)}
                              placeholder="Ketik barang (mis: Semen, Pasir, Besi)..."
                              className="w-full text-xs font-bold text-slate-950 bg-white border border-purple-300 rounded-lg px-2.5 py-2 focus:border-amber-500 focus:ring-1 focus:ring-amber-400 placeholder:text-slate-400"
                              required
                            />

                            {openSubItemDropdownIdx === idx && filteredOpts.length > 0 && (
                              <div className="absolute left-0 top-full mt-1 z-40 w-[145%] sm:w-[165%] max-w-[430px] bg-white rounded-xl border-2 border-purple-400 shadow-2xl overflow-hidden">
                                <div className="px-3 py-1.5 bg-[#220738] text-[10px] font-bold text-amber-300 flex items-center justify-between gap-2">
                                  <span>Pilih Barang (Auto-isi Satuan & Harga)</span>
                                  <span className="text-purple-200 font-medium">
                                    ↑↓ / Enter
                                  </span>
                                </div>
                                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                                  {filteredOpts.map((opt, optIdx) => {
                                    const isHighlighted = optIdx === highlightedCatalogIdx;
                                    return (
                                      <button
                                        key={`${opt.source}-${opt.namaBarang}-${optIdx}`}
                                        type="button"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          handleSelectCatalogOption(idx, opt);
                                        }}
                                        onMouseEnter={() => setHighlightedCatalogIdx(optIdx)}
                                        className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                                          isHighlighted
                                            ? 'bg-amber-50 border-l-4 border-l-amber-500'
                                            : 'hover:bg-purple-50/70'
                                        }`}
                                      >
                                        <div className="min-w-0 flex-1">
                                          <div className="text-xs font-bold text-slate-950 truncate">
                                            {opt.namaBarang}
                                          </div>
                                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                            <span
                                              className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
                                                opt.source === 'katalog'
                                                  ? 'bg-emerald-100 text-emerald-800'
                                                  : opt.source === 'daftar_bahan'
                                                  ? 'bg-sky-100 text-sky-800'
                                                  : 'bg-purple-100 text-purple-800'
                                              }`}
                                            >
                                              {opt.source === 'katalog'
                                                ? 'Katalog'
                                                : opt.source === 'daftar_bahan'
                                                ? 'Daftar Bahan'
                                                : 'Riwayat'}
                                            </span>
                                            {opt.kategori && (
                                              <span className="text-[10px] text-slate-500 truncate">
                                                {opt.kategori}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                          <div className="text-xs font-mono font-black text-purple-950">
                                            {formatRupiah(opt.hargaSatuan)}
                                          </div>
                                          <div className="text-[10px] font-bold text-slate-600">
                                            per {opt.namaSatuan}
                                          </div>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {matchedCatalogItem && (
                              <div className="flex items-center gap-1 text-[10px] text-emerald-700 font-bold mt-1 px-1">
                                <Sparkles className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                                <span className="truncate">
                                  {matchedCatalogItem.source === 'katalog'
                                    ? 'Katalog'
                                    : matchedCatalogItem.source === 'daftar_bahan'
                                    ? 'Daftar Bahan'
                                    : 'Riwayat'}
                                  : {matchedCatalogItem.namaSatuan} •{' '}
                                  {formatRupiah(matchedCatalogItem.hargaSatuan)} — Sisa isi Volume
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="col-span-2">
                            <input
                              ref={(el) => {
                                volumeInputRefs.current[item.id] = el;
                              }}
                              type="number"
                              step="any"
                              min="0"
                              value={item.volume}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateSubItem(idx, 'volume', parseFloat(e.target.value) || 0)
                              }
                              className="w-full text-xs font-black text-slate-950 bg-white border border-purple-300 rounded-lg px-2 py-2 text-center font-mono focus:border-amber-500 focus:ring-1 focus:ring-amber-400"
                              required
                            />
                          </div>
                          <div className="col-span-2">
                            <input
                              type="text"
                              list="historical-subitem-units-list"
                              value={item.satuan}
                              onChange={(e) => handleUpdateSubItem(idx, 'satuan', e.target.value)}
                              placeholder="Zak / Ret / Kg"
                              className="w-full text-xs font-bold text-slate-950 bg-white border border-purple-300 rounded-lg px-2 py-2 text-center focus:border-amber-500 focus:ring-1 focus:ring-amber-400 placeholder:text-slate-400"
                              required
                            />
                          </div>
                          <div className="col-span-2">
                            <input
                              type="number"
                              min="0"
                              value={item.hargaSatuan || ''}
                              onChange={(e) =>
                                handleUpdateSubItem(
                                  idx,
                                  'hargaSatuan',
                                  parseInt(e.target.value, 10) || 0
                                )
                              }
                              placeholder="90000"
                              className="w-full text-xs font-black text-slate-950 bg-white border border-purple-300 rounded-lg px-2 py-2 text-right font-mono focus:border-amber-500 focus:ring-1 focus:ring-amber-400 placeholder:text-slate-400"
                              required
                            />
                            {item.subtotal > 0 && (
                              <div className="text-[9px] text-slate-500 font-mono text-right mt-1 truncate">
                                Sub: {formatRupiah(item.subtotal)}
                              </div>
                            )}
                          </div>
                          <div className="col-span-1 flex justify-center pt-1.5">
                            <button
                              type="button"
                              onClick={() => handleRemoveSubItem(idx)}
                              className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1.5 rounded-lg transition cursor-pointer"
                              title="Hapus baris barang"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <label className="flex items-center gap-2 text-[11px] font-semibold text-purple-950 bg-purple-100/70 border border-purple-200 rounded-xl px-3 py-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={saveNewSubItemsToMaster}
                        onChange={(e) => setSaveNewSubItemsToMaster(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-purple-400 text-purple-900 focus:ring-amber-400 cursor-pointer"
                      />
                      <span>
                        Simpan barang baru yang belum ada ke <strong>Katalog Daftar Barang</strong> (agar otomatis terisi saat input kwitansi berikutnya)
                      </span>
                    </label>

                    <div className="pt-2.5 border-t-2 border-purple-200 space-y-2">
                      {transactionToEdit &&
                        (editTaxAddonMode !== 'NONE' ||
                          initialDetectedTaxAddon.mode !== 'NONE' ||
                          recommendedTaxCalc.addonAmount > 0 ||
                          linkedEditPajakRows.length > 0) && (
                          <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs space-y-2.5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex-1 min-w-[220px]">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-black text-purple-950">
                                    Pajak di Atas Rincian Nota (DPP + Pajak)
                                  </span>
                                  {isTaxAddonOutOfSync && (
                                    <span className="bg-rose-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                                      Pajak Lama / Perlu Hitung Ulang
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-700 mt-1 leading-snug">
                                  {editTaxAddonMode !== 'NONE'
                                    ? `Nilai item nota dianggap DPP (${formatRupiah(
                                        editTaxAddonMode === 'PPN_11_TAXABLE'
                                          ? subItemCalc.taxableDppTotal
                                          : subItemsTotal
                                      )}) lalu ditambah ${
                                        editTaxAddonMode === 'PBJT_10'
                                          ? 'PBJT 10%'
                                          : editTaxAddonMode === 'FIXED_ADDON'
                                          ? 'selisih pajak tersimpan'
                                          : 'PPN 11%'
                                      } (${formatRupiah(editTaxAddonAmount)}).`
                                    : recommendedTaxCalc.addonAmount > 0
                                    ? `Saat ini hanya menghitung total harga rincian nota tanpa tambahan pajak di atasnya. Jika rincian di atas adalah DPP sebelum pajak, klik "Hitung Ulang Pajak" (${recommendedTaxRule.pajakLabel} = ${formatRupiah(
                                        recommendedTaxCalc.addonAmount
                                      )}).`
                                    : recommendedTaxRule.reason}
                                </p>
                                {isTaxAddonOutOfSync && (
                                  <p className="text-[11px] font-bold text-rose-700 mt-1 leading-snug">
                                    Pajak tersimpan ({formatRupiah(editTaxAddonAmount)}) berbeda dari hitungan rincian terbaru ({recommendedTaxRule.pajakLabel}:{' '}
                                    {formatRupiah(recommendedTaxCalc.addonAmount)}). Klik{' '}
                                    <span className="underline">Hitung Ulang Pajak</span> agar sesuai!
                                  </p>
                                )}
                                {hasLockedPaidTax && (
                                  <p className="text-[10px] font-semibold text-amber-900 mt-1 leading-snug">
                                    Info: Transaksi ini memiliki baris pajak berstatus Sudah Setor di BKU Pajak (nilai NTPN terkunci saat disimpan).
                                  </p>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={handleRecalculateEditTax}
                                  className={`px-3 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition inline-flex items-center gap-1.5 shadow-xs ${
                                    isTaxAddonOutOfSync
                                      ? 'bg-amber-400 hover:bg-amber-300 text-purple-950 border-amber-500 ring-2 ring-amber-300'
                                      : 'bg-white hover:bg-amber-100 text-purple-950 border-amber-400'
                                  }`}
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>Hitung Ulang Pajak</span>
                                </button>
                                {(editTaxAddonMode !== 'NONE' ||
                                  initialDetectedTaxAddon.mode !== 'NONE') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (editTaxAddonMode !== 'NONE') {
                                        setHasUserToggledTaxOff(true);
                                        setEditTaxAddonMode('NONE');
                                        setFixedTaxAddonAmount(0);
                                      } else {
                                        handleRecalculateEditTax();
                                      }
                                    }}
                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                      editTaxAddonMode !== 'NONE'
                                        ? 'bg-purple-950 text-amber-300 border-purple-950 hover:bg-purple-900'
                                        : 'bg-white text-purple-950 border-purple-300 hover:bg-purple-50'
                                    }`}
                                  >
                                    {editTaxAddonMode !== 'NONE'
                                      ? 'Matikan Tambahan Pajak (Pakai Total Nota Saja)'
                                      : `Aktifkan ${recommendedTaxRule.pajakLabel}`}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                      <div className="flex justify-between items-center bg-[#220738] text-white p-3 rounded-xl gap-2">
                        <div className="flex flex-col">
                          <span className="text-xs font-black uppercase text-amber-300">
                            {editTaxAddonAmount > 0
                              ? 'Total Pengeluaran BKU (Rincian DPP + Pajak):'
                              : 'Total Rincian Nota (Jumlah Belanja):'}
                          </span>
                          <span className="text-[10px] text-purple-200">
                            {editTaxAddonAmount > 0
                              ? `Rincian ${formatRupiah(subItemsTotal)} + Pajak ${formatRupiah(
                                  editTaxAddonAmount
                                )} = ${formatRupiah(totalNominal)}`
                              : '*Total ini yang otomatis masuk ke Buku Kas Umum (BKU)'}
                          </span>
                        </div>
                        <span className="font-mono font-black text-amber-400 text-sm sm:text-base shrink-0">
                          {formatRupiah(editTaxAddonAmount > 0 ? totalNominal : subItemsTotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-6 border border-dashed border-purple-300 rounded-xl bg-white/50">
                    <p className="text-xs font-bold text-purple-950 mb-2">
                      Belum ada baris barang yang ditambahkan
                    </p>
                    <button
                      type="button"
                      onClick={handleAddSubItem}
                      className="inline-flex items-center space-x-1 text-xs font-black text-purple-950 bg-amber-400 hover:bg-amber-300 px-3 py-1.5 rounded-lg shadow-xs transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Baris Pertama</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-purple-950/5 p-4 rounded-2xl border-2 border-purple-200">
                {!isRingkasMode && (
                  <label className="block text-xs font-black text-purple-950 uppercase tracking-wide mb-1.5">
                    Nominal Transaksi (Rp)
                  </label>
                )}
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-purple-950 font-black text-sm">
                    Rp
                  </span>
                  <input
                    type="number"
                    min="0"
                    value={manualNominal || ''}
                    onChange={(e) => setManualNominal(parseInt(e.target.value, 10) || 0)}
                    placeholder="0"
                    className="w-full text-base font-black font-mono text-slate-950 pl-11 pr-4 py-2.5 bg-white border-2 border-purple-900/40 rounded-xl focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden placeholder:text-slate-400"
                    required
                  />
                </div>
              </div>
            )}

            {/* Pajak Otomatis 1-Klik di Form Input (> Rp2 Juta / Konsumsi / Jasa / Honor P2SP) */}
            {!transactionToEdit &&
              autoManualTaxPreview &&
              (autoManualTaxPreview.eligible ||
                (autoManualTaxPreview.categoryKind === 'HONOR_BEBAS' && totalNominal > 0)) && (
              <div className="bg-gradient-to-br from-emerald-50 via-amber-50/70 to-white border-2 border-emerald-400 rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={
                        autoManualTaxPreview.categoryKind === 'HONOR_BEBAS'
                          ? false
                          : manualAutoTaxEnabled
                      }
                      disabled={autoManualTaxPreview.categoryKind === 'HONOR_BEBAS'}
                      onChange={(e) => setManualAutoTaxEnabled(e.target.checked)}
                      className="w-4 h-4 mt-0.5 text-emerald-700 border-emerald-500 rounded focus:ring-emerald-500 disabled:opacity-50"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span className="text-xs sm:text-sm font-black text-emerald-950">
                          Hitung &amp; Catat Pajak Otomatis ke Buku Pajak
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-900 font-semibold mt-0.5">
                        {autoManualTaxPreview.reasonLabel}
                      </p>
                    </div>
                  </label>
                </div>

                {(detectedHonorProfile.matched ||
                  autoManualTaxPreview.categoryKind === 'HONOR_PPH21' ||
                  autoManualTaxPreview.categoryKind === 'HONOR_BEBAS') && (
                  <div className="pt-2 border-t border-emerald-200 space-y-1.5">
                    <span className="block text-[10.5px] font-black text-purple-950 uppercase">
                      Status / Golongan Penerima Honor P2SP (Berlaku Semua Nominal):
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'NON_PNS', label: 'Non-PNS / Komite (2,5%)' },
                          { id: 'PNS_GOL_3', label: 'PNS Gol. III (5%)' },
                          { id: 'PNS_GOL_4', label: 'PNS Gol. IV (15%)' },
                          { id: 'PNS_GOL_1_2', label: 'PNS Gol. I/II (0%)' },
                        ] as { id: HonorP2spChoice; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectHonorChoice(opt.id)}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                            manualHonorChoice === opt.id
                              ? 'bg-purple-950 text-amber-300 border-purple-950 shadow-xs'
                              : 'bg-white text-slate-700 border-purple-200 hover:bg-purple-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {autoManualTaxPreview.categoryKind === 'HONOR_BEBAS' ? (
                  <div className="bg-amber-50 border border-amber-300 rounded-xl px-3 py-2 text-[11px] font-semibold text-amber-950">
                    PPh 21 = <strong>Rp 0</strong> (PNS Golongan I &amp; II bebas potongan PPh 21 Final sesuai PP 80/2010). Pilih Gol. III / Gol. IV / Non-PNS di atas jika penerima memiliki golongan berbeda.
                  </div>
                ) : (
                  manualAutoTaxEnabled && (
                    <div className="space-y-2.5 pt-2 border-t border-emerald-200">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {autoManualTaxPreview.supportsBrutoVsDpp && (
                          <div>
                            <span className="block text-[10.5px] font-black text-purple-950 uppercase mb-1">
                              Cara Hitung Nominal di Atas:
                            </span>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setManualAutoTaxMode('BRUTO')}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                  manualAutoTaxMode === 'BRUTO'
                                    ? 'bg-purple-950 text-amber-300 border-purple-950'
                                    : 'bg-white text-slate-700 border-purple-200 hover:bg-purple-50'
                                }`}
                              >
                                Sudah Termasuk Pajak
                              </button>
                              <button
                                type="button"
                                onClick={() => setManualAutoTaxMode('DPP')}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                  manualAutoTaxMode === 'DPP'
                                    ? 'bg-purple-950 text-amber-300 border-purple-950'
                                    : 'bg-white text-slate-700 border-purple-200 hover:bg-purple-50'
                                }`}
                              >
                                Tambah Pajak di Atasnya
                              </button>
                            </div>
                          </div>
                        )}

                        {autoManualTaxPreview.categoryKind === 'JASA_PPH4' && (
                          <div>
                            <span className="block text-[10.5px] font-black text-purple-950 uppercase mb-1">
                              Tarif PPh 4(2) Jasa Konstruksi:
                            </span>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setManualPph4Rate(3.5)}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                  manualPph4Rate === 3.5
                                    ? 'bg-purple-950 text-amber-300 border-purple-950'
                                    : 'bg-white text-slate-700 border-purple-200 hover:bg-purple-50'
                                }`}
                              >
                                Ber-SKA / SBU (3,5%)
                              </button>
                              <button
                                type="button"
                                onClick={() => setManualPph4Rate(4)}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                  manualPph4Rate === 4
                                    ? 'bg-purple-950 text-amber-300 border-purple-950'
                                    : 'bg-white text-slate-700 border-purple-200 hover:bg-purple-50'
                                }`}
                              >
                                Non-SKA (4%)
                              </button>
                            </div>
                          </div>
                        )}

                        <div>
                          <span className="block text-[10.5px] font-black text-purple-950 uppercase mb-1">
                            Status Setor Pajak Saat Ini:
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setManualAutoTaxStatus('BELUM')}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                manualAutoTaxStatus === 'BELUM'
                                  ? 'bg-amber-400 text-purple-950 border-amber-500'
                                  : 'bg-white text-slate-700 border-purple-200 hover:bg-purple-50'
                              }`}
                            >
                              Belum Setor (Aman)
                            </button>
                            <button
                              type="button"
                              onClick={() => setManualAutoTaxStatus('SUDAH')}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                manualAutoTaxStatus === 'SUDAH'
                                  ? 'bg-emerald-600 text-white border-emerald-700'
                                  : 'bg-white text-slate-700 border-purple-200 hover:bg-purple-50'
                              }`}
                            >
                              Sudah Setor Langsung
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="bg-[#1b052b] text-white rounded-xl p-3 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between text-amber-300 font-black">
                          <span>
                            {autoManualTaxPreview.categoryKind === 'HONOR_PPH21'
                              ? 'Bruto Honor (Pengeluaran BKU):'
                              : `DPP: ${formatRupiah(autoManualTaxPreview.dpp)} • Pengeluaran BKU:`}
                          </span>
                          <span className="font-mono text-xs sm:text-sm">
                            {formatRupiah(autoManualTaxPreview.finalPengeluaran)}
                          </span>
                        </div>
                        <div className="space-y-1 pl-2.5 border-l-2 border-amber-400/60 text-purple-100">
                          {autoManualTaxPreview.taxRows.map((tr, i) => (
                            <div key={i} className="flex items-center justify-between gap-2">
                              <span className="truncate">
                                {tr.jenisPajak} ({tr.penerimaan > 0 ? 'Pungut' : 'Setor'})
                                {tr.statusSetor === 'BELUM' && ' • Belum setor'}
                              </span>
                              <span className="font-mono font-bold text-emerald-300 shrink-0">
                                {tr.penerimaan > 0
                                  ? `+${formatRupiah(tr.penerimaan)}`
                                  : `-${formatRupiah(tr.pengeluaran)}`}
                              </span>
                            </div>
                          ))}
                        </div>
                        {autoManualTaxPreview.categoryKind === 'HONOR_PPH21' && (() => {
                          const totalPotongan = autoManualTaxPreview.taxRows
                            .filter((tr) => tr.penerimaan > 0)
                            .reduce((sum, tr) => sum + (tr.penerimaan || 0), 0);
                          const diterimaBersih = Math.max(
                            0,
                            autoManualTaxPreview.finalPengeluaran - totalPotongan
                          );
                          return (
                            <div className="flex items-center justify-between pt-1.5 border-t border-purple-800/80 text-emerald-300 font-black">
                              <span>Diterima Bersih Penerima (setelah potong PPh 21):</span>
                              <span className="font-mono text-xs sm:text-sm">
                                {formatRupiah(diterimaBersih)}
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Accordion Detail Tambahan (Opsional) khusus Mode Input Ringkas */}
            {isRingkasMode && (
              <div className="border border-purple-200 rounded-2xl overflow-hidden bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setShowAdvancedDetails((prev) => !prev)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-purple-50/80 transition cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-black text-purple-950">
                      Detail Tambahan (Opsional)
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600">
                      No. Bukti: <strong className="font-mono text-purple-900">{nomorBukti}</strong>
                      {jenis === 'PENGELUARAN' && metode !== 'TARIK_TUNAI' && (
                        <> • Jenis Biaya: <strong className="text-purple-900">{jenisBiaya}</strong></>
                      )}
                      {shiftSubsequentBku && ' • Sisip KW (+1)'}
                    </span>
                  </div>
                  {showAdvancedDetails ? (
                    <ChevronUp className="w-4 h-4 text-purple-900 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-purple-900 shrink-0" />
                  )}
                </button>

                {showAdvancedDetails && (
                  <div className="p-4 pt-2 border-t border-purple-200 bg-white space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-black text-purple-950 uppercase tracking-wide">
                          Nomor Bukti (KW / CEK / TF / SPL)
                        </label>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={handleRecommendKwFromDate}
                            className="text-[11px] font-bold text-purple-800 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3 text-amber-500" />
                            <span>KW dr Tanggal</span>
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={handleRecommendDateFromKw}
                            className="text-[11px] font-bold text-amber-700 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Calendar className="w-3 h-3 text-amber-600" />
                            <span>Tanggal dr KW</span>
                          </button>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={nomorBukti}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNomorBukti(val);
                            setUserTouchedNomorBukti(true);
                            const parsed = parseBkuNumber(val);
                            if (parsed) {
                              const isUsed = transactions.some(
                                (t) =>
                                  t.id !== transactionToEdit?.id &&
                                  parseBkuNumber(t.nomorBukti || '')?.num === parsed.num
                              );
                              if (isUsed) {
                                setShiftSubsequentBku(true);
                                setBkuSuggestionNotice(
                                  `💡 Nomor ${val} sudah dipakai oleh transaksi lain. Auto-Geser aktif: nomor ${val} dan kuitansi setelahnya otomatis digeser naik (+1) saat disimpan.`
                                );
                              } else {
                                setBkuSuggestionNotice(null);
                              }
                            } else {
                              setBkuSuggestionNotice(null);
                            }
                          }}
                          placeholder="Contoh: KW-11-001, CEK-11-001, TF-11-001"
                          className="w-full text-sm font-black text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl px-3 py-2 font-mono focus:border-amber-500 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setNomorBukti(getNextKwSuggestion());
                            setUserTouchedNomorBukti(true);
                          }}
                          className="shrink-0 text-xs font-black text-purple-950 bg-amber-400 hover:bg-amber-300 border border-amber-500 px-3 py-2 rounded-xl cursor-pointer flex items-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Auto KW</span>
                        </button>
                      </div>
                      {bkuSuggestionNotice && (
                        <div className="mt-1.5 p-1.5 bg-purple-50 border border-purple-200 rounded-lg text-[11px] text-purple-900">
                          {bkuSuggestionNotice}
                        </div>
                      )}
                      <label className="mt-2 p-2 bg-amber-50/90 border border-amber-300 rounded-xl flex items-start gap-2 cursor-pointer select-none text-xs">
                        <input
                          type="checkbox"
                          checked={shiftSubsequentBku}
                          onChange={(e) => setShiftSubsequentBku(e.target.checked)}
                          className="w-4 h-4 mt-0.5 text-purple-900 border-slate-400 rounded"
                        />
                        <span className="font-bold text-purple-950">
                          Sisipkan nomor KW ini &amp; otomatis geser nomor setelahnya (+1)
                        </span>
                      </label>
                    </div>

                    {jenis === 'PENGELUARAN' && metode !== 'TARIK_TUNAI' && (
                      <div className="bg-purple-50/60 p-3 rounded-2xl border border-purple-200">
                        <label className="block text-xs font-black text-purple-950 uppercase tracking-wide mb-1.5">
                          Jenis Biaya (Kolom 8 Buku Kas Umum)
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          {['Bahan', 'Upah', 'Alat', 'Operasional'].map((kat) => (
                            <button
                              key={kat}
                              type="button"
                              onClick={() => {
                                setJenisBiaya(kat);
                                setUserTouchedJenisBiaya(true);
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                                jenisBiaya === kat
                                  ? 'bg-amber-400 text-purple-950 border-amber-500 font-black'
                                  : 'bg-white text-purple-900 border-purple-200 hover:bg-purple-100'
                              }`}
                            >
                              {kat}
                            </button>
                          ))}
                          <input
                            type="text"
                            value={jenisBiaya}
                            onChange={(e) => {
                              setJenisBiaya(e.target.value);
                              setUserTouchedJenisBiaya(true);
                            }}
                            placeholder="Atau ketik jenis biaya..."
                            className="flex-1 min-w-[140px] text-xs font-bold text-slate-950 bg-white border border-purple-300 rounded-xl px-3 py-1.5 focus:border-amber-500 focus:outline-hidden"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Terbilang Live Preview Card (Purple + Yellow) */}
          <div className="bg-gradient-to-r from-[#1c052c] to-[#28073e] p-4 sm:p-5 rounded-2xl border-2 border-amber-400 shadow-md text-white">
            <div className="flex flex-wrap items-center justify-between text-xs text-amber-300 font-bold mb-1.5 gap-2">
              <span className="uppercase tracking-wider">Jumlah Uang Terbilang (Otomatis & Akurat):</span>
              <span className="font-mono font-black text-amber-400 text-sm sm:text-base bg-purple-950/80 px-2.5 py-1 rounded-lg border border-amber-400/40">
                {formatRupiah(effectiveTotalNominal)}
              </span>
            </div>
            <p className="text-xs sm:text-sm italic text-white font-semibold leading-relaxed">
              "{terbilangRupiah(effectiveTotalNominal)}"
            </p>
          </div>

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-end space-x-3 pt-3 border-t-2 border-purple-100">
            <button
              type="button"
              onClick={closeTransactionModal}
              className="px-5 py-2.5 text-xs sm:text-sm font-bold text-purple-950 bg-white hover:bg-purple-50 border-2 border-purple-200 rounded-xl transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 text-xs sm:text-sm font-black text-purple-950 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 rounded-xl shadow-lg transition active:scale-95 cursor-pointer flex items-center space-x-1.5 border border-amber-300"
            >
              <Check className="w-4 h-4 text-purple-950" />
              <span>{transactionToEdit ? 'Simpan Perubahan' : 'Tambahkan ke Pembukuan'}</span>
            </button>
          </div>

          {/* Datalists untuk Autocomplete Penerima & Satuan Barang */}

          {history.uniquePenerima.length > 0 && (
            <datalist id="historical-penerima-list">
              {history.uniquePenerima.map((item, idx) => (
                <option key={`h-p-${idx}`} value={item} />
              ))}
            </datalist>
          )}

          {combinedUnits.length > 0 && (
            <datalist id="historical-subitem-units-list">
              {combinedUnits.map((item, idx) => (
                <option key={`h-s-${idx}`} value={item} />
              ))}
            </datalist>
          )}
        </form>
      </div>
    </div>
  );
};
