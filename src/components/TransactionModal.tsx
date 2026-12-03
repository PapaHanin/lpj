import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  Calculator,
  Calendar,
  Check,
  Sparkles,
  Receipt,
  Layers,
  Info,
  Zap,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';
import { useLpjStore } from '../store/lpjStore';
import {
  DinasTemplateKategori,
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
  BULAN_LIST,
} from '../utils/dateUtils';
import { extractTransactionHistory } from '../utils/transactionHistory';
import { suggestBkuForDate, getHarmonizedDateForBku, parseBkuNumber } from '../utils/bkuUtils';
import {
  DINAS_TEMPLATES,
  DinasBuktiPrefix,
  SubItemTaxAddonMode,
  buildAutoTaxProposalForManualTx,
  buildDinasTemplateOutput,
  buildManualDinasUraianFromRincian,
  computeSubItemTaxAddonAmount,
  detectSubItemTaxAddon,
  formatSubItemsForDinasUraian,
  getNextDinasBuktiNumber,
  inferSmartManualMeta,
  syncDppAmountInUraian,
} from '../utils/dinasTemplateUtils';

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
  const [autoFillNotice, setAutoFillNotice] = useState<string | null>(null);
  const [shiftSubsequentBku, setShiftSubsequentBku] = useState(false);
  const [bkuSuggestionNotice, setBkuSuggestionNotice] = useState<string | null>(null);
  const [autoUraianFromRincian, setAutoUraianFromRincian] = useState<boolean>(true);
  const [editTaxAddonMode, setEditTaxAddonMode] = useState<SubItemTaxAddonMode>('NONE');
  const [initialDetectedTaxAddon, setInitialDetectedTaxAddon] = useState<{
    mode: SubItemTaxAddonMode;
    fixedDiff: number;
  }>({ mode: 'NONE', fixedDiff: 0 });
  const [fixedTaxAddonAmount, setFixedTaxAddonAmount] = useState<number>(0);

  // State Template Cepat Format Dinas 2026 (Anti Capek Ketik Uraian)
  const [templateKategori, setTemplateKategori] = useState<DinasTemplateKategori>('manual');
  const [tplBarang, setTplBarang] = useState('');
  const [tplToko, setTplToko] = useState('');
  const [tplTahap, setTplTahap] = useState('Tahap I');
  const [tplPersenTahap, setTplPersenTahap] = useState('70%');
  const [tplPaguTotal, setTplPaguTotal] = useState<number>(0);
  const [tplPunyaSka, setTplPunyaSka] = useState<boolean>(true);
  const [tplJabatan, setTplJabatan] = useState<string>('tukang');
  const [tplPeriodeUpah, setTplPeriodeUpah] = useState<string>('');
  const [tplJumlahHari, setTplJumlahHari] = useState<number>(1);
  const [tplUpahPerHari, setTplUpahPerHari] = useState<number>(150000);
  const [tplPotongPph21Upah, setTplPotongPph21Upah] = useState<boolean>(false);
  const [tplCatatNihilPajak, setTplCatatNihilPajak] = useState<boolean>(false);
  const [tplKenakanPajak, setTplKenakanPajak] = useState<boolean>(true);
  const [tplNominalMode, setTplNominalMode] = useState<'DPP' | 'BRUTO'>('DPP');
  const [tplStatusSetor, setTplStatusSetor] = useState<'SUDAH' | 'BELUM'>('SUDAH');
  const [tplTanggalSetor, setTplTanggalSetor] = useState<string>('');
  const [tplNomorFaktur, setTplNomorFaktur] = useState<string>('');
  const [tplNomorNtpn1, setTplNomorNtpn1] = useState<string>('');
  const [tplNomorNtpn2, setTplNomorNtpn2] = useState<string>('');

  // Mode Input Ringkas vs Lengkap + Pajak Otomatis 1-Klik & Deteksi Cerdas
  const [inputUiMode, setInputUiMode] = useState<'RINGKAS' | 'LENGKAP'>('RINGKAS');
  const [showAdvancedDetails, setShowAdvancedDetails] = useState<boolean>(false);
  const [userTouchedJenisBiaya, setUserTouchedJenisBiaya] = useState<boolean>(false);
  const [userTouchedNomorBukti, setUserTouchedNomorBukti] = useState<boolean>(false);
  const [manualAutoTaxEnabled, setManualAutoTaxEnabled] = useState<boolean>(true);
  const [manualAutoTaxMode, setManualAutoTaxMode] = useState<'BRUTO' | 'DPP'>('BRUTO');
  const [manualAutoTaxStatus, setManualAutoTaxStatus] = useState<'BELUM' | 'SUDAH'>('BELUM');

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
      setTemplateKategori('manual');
      setTplNominalMode('DPP');
      setAutoUraianFromRincian(false);
      setInputUiMode('LENGKAP');
      setShowAdvancedDetails(true);
      setUserTouchedJenisBiaya(true);
      setUserTouchedNomorBukti(true);
      setManualAutoTaxEnabled(false);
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
      setAutoFillNotice(null);
      setShiftSubsequentBku(false);
      setBkuSuggestionNotice(null);
      setAutoUraianFromRincian(!modalPreset?.uraian);
      setInitialDetectedTaxAddon({ mode: 'NONE', fixedDiff: 0 });
      setEditTaxAddonMode('NONE');
      setFixedTaxAddonAmount(0);
      const opensComplete = Boolean(
        modalPreset?.metode === 'TARIK_TUNAI' ||
          (modalPreset?.metode === 'BANK' && modalPreset?.jenis === 'PENERIMAAN') ||
          modalPreset?.withSubItems
      );
      setInputUiMode(opensComplete ? 'LENGKAP' : 'RINGKAS');
      setShowAdvancedDetails(false);
      setUserTouchedJenisBiaya(false);
      setUserTouchedNomorBukti(Boolean(modalPreset?.nomorBukti));
      setManualAutoTaxEnabled(true);
      setManualAutoTaxMode('BRUTO');
      setManualAutoTaxStatus('BELUM');

      // Reset Template Cepat Format Dinas
      const initialTpl: DinasTemplateKategori =
        modalPreset?.metode === 'TARIK_TUNAI'
          ? 'tarik_tunai'
          : modalPreset?.metode === 'BANK' && modalPreset?.jenis === 'PENERIMAAN'
          ? 'dana_bantuan'
          : 'manual';
      setTemplateKategori(initialTpl);
      if (initialTpl === 'tarik_tunai') {
        setNomorBukti(
          modalPreset?.nomorBukti ||
            getNextDinasBuktiNumber('CEK', defaultDateStr, transactions, pajakRows)
        );
      } else if (initialTpl === 'dana_bantuan') {
        setNomorBukti(
          modalPreset?.nomorBukti ||
            getNextDinasBuktiNumber('TF', defaultDateStr, transactions, pajakRows)
        );
      }
      setTplBarang('');
      setTplToko('');
      setTplTahap('Tahap I');
      setTplPersenTahap('70%');
      setTplPaguTotal(0);
      setTplPunyaSka(true);
      setTplJabatan('tukang');
      setTplPeriodeUpah('');
      setTplJumlahHari(1);
      setTplUpahPerHari(150000);
      setTplPotongPph21Upah(false);
      setTplCatatNihilPajak(false);
      setTplKenakanPajak(true);
      setTplNominalMode('DPP');
      setTplStatusSetor('SUDAH');
      setTplTanggalSetor(defaultDateStr);
      setTplNomorFaktur('');
      setTplNomorNtpn1('');
      setTplNomorNtpn2('');

      const wantsSub = Boolean(modalPreset?.withSubItems);
      setHasSubItems(wantsSub);
      if (wantsSub) {
        setSubItems([
          {
            id: `sub-${Date.now()}-1`,
            nama: '',
            volume: 1,
            satuan: 'Ret',
            hargaSatuan: 0,
            subtotal: 0,
          },
        ]);
      } else {
        setSubItems([]);
      }
    }
  }, [transactionToEdit, isTransactionModalOpen, modalPreset]);

  // Handler pindah Template Cepat Format Dinas
  const handleSelectDinasTemplate = (kat: DinasTemplateKategori) => {
    setTemplateKategori(kat);
    const tplDef = DINAS_TEMPLATES.find((t) => t.id === kat);
    if (!tplDef) return;
    if (kat === 'manual') {
      if (!penerima && tplToko) {
        setPenerima(tplToko);
      }
      return;
    }

    setUserTouchedNomorBukti(true);
    if (!tplToko && penerima) {
      setTplToko(penerima);
    }
    setMetode(tplDef.defaultMetode);
    setJenis(tplDef.defaultJenis);
    if (tplDef.prefix) {
      const nextNo = getNextDinasBuktiNumber(
        tplDef.prefix as DinasBuktiPrefix,
        tanggal,
        transactions,
        pajakRows
      );
      setNomorBukti(nextNo);
    }
    if (kat === 'upah_harian') {
      setTplJumlahHari(1);
      setTplUpahPerHari(120000);
      setTplJabatan('pekerja harian');
      setHasSubItems(false);
    } else if (kat === 'upah_tukang_periode') {
      setTplJumlahHari(10);
      setTplUpahPerHari(150000);
      setTplJabatan('tukang');
      setTplPotongPph21Upah(true);
      setHasSubItems(false);
    } else if (kat === 'tarik_tunai' || kat === 'dana_bantuan') {
      setHasSubItems(false);
    }
    if (!tplTanggalSetor) {
      setTplTanggalSetor(tanggal);
    }
  };

  // Otomatis sinkronisasi nomor bukti dengan tanggal (menghormati prefix Format Dinas saat template aktif)
  const syncKwWithDate = (dateStr: string) => {
    if (!dateStr || transactionToEdit) return;
    if (templateKategori !== 'manual') {
      const tplDef = DINAS_TEMPLATES.find((t) => t.id === templateKategori);
      if (tplDef?.prefix) {
        setNomorBukti(
          getNextDinasBuktiNumber(
            tplDef.prefix as DinasBuktiPrefix,
            dateStr,
            transactions,
            pajakRows
          )
        );
      }
      setTplTanggalSetor(dateStr);
      setShiftSubsequentBku(false);
      setBkuSuggestionNotice(null);
      return;
    }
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

  // Handle Uraian input change and autocomplete matching from previous transactions
  const handleUraianChange = (val: string, isAutoGenerated = false) => {
    setUraian(val);
    if (!isAutoGenerated) {
      if (!val.trim()) {
        setAutoUraianFromRincian(true);
      } else {
        setAutoUraianFromRincian(false);
      }
    }

    const trimmed = val.trim().toLowerCase();
    if (!trimmed) {
      setAutoFillNotice(null);
      return;
    }

    const matchedTx = history.transactionsByUraian.get(trimmed);
    if (matchedTx && !transactionToEdit) {
      const filledDetails: string[] = [];

      // Autofill recipient if current input is empty
      if (!penerima && matchedTx.penerima) {
        setPenerima(matchedTx.penerima);
        filledDetails.push(`Penerima: "${matchedTx.penerima}"`);
      }

      // Autofill sub-items or nominal if not modified yet
      if (matchedTx.subItems && matchedTx.subItems.length > 0) {
        const isCurrentEmpty =
          subItems.length === 0 ||
          (subItems.length === 1 && !subItems[0].nama && subItems[0].hargaSatuan === 0);
        if (isCurrentEmpty) {
          setHasSubItems(true);
          setSubItems(
            matchedTx.subItems.map((si, i) => ({
              ...si,
              id: `sub-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 5)}`,
            }))
          );
          filledDetails.push(`${matchedTx.subItems.length} rincian belanja`);
        }
      } else if (!hasSubItems && manualNominal === 0) {
        const nom =
          matchedTx.jenis === 'PENERIMAAN'
            ? matchedTx.penerimaan
            : matchedTx.pengeluaran;
        if (nom > 0) {
          setManualNominal(nom);
          filledDetails.push(`Nominal: ${formatRupiah(nom)}`);
        }
      }

      if (matchedTx.metode) setMetode(matchedTx.metode);
      if (matchedTx.jenis) setJenis(matchedTx.jenis);

      if (filledDetails.length > 0) {
        setAutoFillNotice(
          `Ditemukan dari riwayat transaksi yang pernah dibuat. Otomatis memuat ${filledDetails.join(' & ')}.`
        );
      }
    }
  };

  // Sub-items calculation (preserving detected PPN/PBJT tax add-on during Edit mode)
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

  // Otomatis susun uraian Format Dinas dari Rincian Nota (Opsi B) + Nama Toko di Mode Manual / BKU Tunai
  useEffect(() => {
    if (
      templateKategori === 'manual' &&
      autoUraianFromRincian &&
      jenis === 'PENGELUARAN' &&
      metode !== 'TARIK_TUNAI' &&
      hasSubItems &&
      subItemsSummaryText
    ) {
      const nextUraian = buildManualDinasUraianFromRincian({
        subItems,
        penerima,
        nominal: totalNominal,
        jenis,
      });
      if (nextUraian) {
        setUraian(nextUraian);
      }
    }
  }, [
    templateKategori,
    autoUraianFromRincian,
    jenis,
    metode,
    hasSubItems,
    subItems,
    subItemsSummaryText,
    penerima,
    totalNominal,
  ]);

  const handleAddSubItem = () => {
    const newItem: SubItem = {
      id: `sub-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      nama: '',
      volume: 1,
      satuan: 'Ret',
      hargaSatuan: 0,
      subtotal: 0,
    };
    setSubItems([...subItems, newItem]);
    setHasSubItems(true);
  };

  // Handle item name change with automatic autofill for Satuan and Harga from history
  const handleSubItemNameChange = (index: number, newNama: string) => {
    const updated = [...subItems];
    const current = { ...updated[index], nama: newNama };

    const trimmed = newNama.trim().toLowerCase();
    if (trimmed) {
      const histItem = history.itemsMap.get(trimmed);
      if (histItem) {
        // Automatically populate satuan if currently empty or default
        if (!current.satuan || current.satuan === 'Ret' || current.satuan === '') {
          current.satuan = histItem.satuan || current.satuan;
        }
        // Automatically populate hargaSatuan if currently 0 or unset
        if (!current.hargaSatuan || current.hargaSatuan === 0) {
          current.hargaSatuan = histItem.hargaSatuan;
        }
        const vol =
          typeof current.volume === 'number'
            ? current.volume
            : parseFloat(String(current.volume)) || 0;
        current.subtotal = vol * (current.hargaSatuan || 0);
      }
    }

    updated[index] = current;
    setSubItems(updated);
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
  };

  const handleRemoveSubItem = (index: number) => {
    const updated = subItems.filter((_, i) => i !== index);
    setSubItems(updated);
    if (updated.length === 0) {
      setHasSubItems(false);
    }
  };

  // Preview Live Output Template Dinas
  const isUsingDinasTemplate = !transactionToEdit && templateKategori !== 'manual';

  const dinasTemplatePreview = useMemo(() => {
    if (!isUsingDinasTemplate) return null;
    const isUpahTemplate =
      templateKategori === 'upah_harian' || templateKategori === 'upah_tukang_periode';
    const computedNominal = isUpahTemplate
      ? Math.max(1, tplJumlahHari || 1) * (tplUpahPerHari || 0)
      : totalNominal;

    return buildDinasTemplateOutput(
      {
        kategori: templateKategori,
        tanggal: tanggal || '01/07/2026',
        nomorBukti,
        metode,
        barangAtauKegiatan: tplBarang,
        namaTokoAtauPenerima: tplToko || penerima,
        nominalTotal: computedNominal,
        nominalInputMode: tplNominalMode,
        subItems: hasSubItems ? subItems : undefined,
        tahapBantuan: tplTahap,
        persenTahap: tplPersenTahap,
        paguTotal: tplPaguTotal,
        punyaSka: tplPunyaSka,
        jabatanPekerja: tplJabatan,
        periodeUpah: tplPeriodeUpah,
        jumlahHari: tplJumlahHari,
        upahPerHari: tplUpahPerHari,
        potongPph21Upah: tplPotongPph21Upah,
        catatNihilDiBukuPajak: tplCatatNihilPajak,
        kenakanPajak: tplKenakanPajak,
        statusSetor: tplStatusSetor,
        tanggalSetor: tplTanggalSetor || tanggal,
        nomorFakturPajak: tplNomorFaktur,
        nomorNtpn1: tplNomorNtpn1,
        nomorNtpn2: tplNomorNtpn2,
      },
      transactions,
      pajakRows
    );
  }, [
    isUsingDinasTemplate,
    templateKategori,
    tanggal,
    nomorBukti,
    metode,
    tplBarang,
    tplToko,
    penerima,
    totalNominal,
    tplNominalMode,
    hasSubItems,
    subItems,
    tplTahap,
    tplPersenTahap,
    tplPaguTotal,
    tplPunyaSka,
    tplJabatan,
    tplPeriodeUpah,
    tplJumlahHari,
    tplUpahPerHari,
    tplPotongPph21Upah,
    tplCatatNihilPajak,
    tplKenakanPajak,
    tplStatusSetor,
    tplTanggalSetor,
    tplNomorFaktur,
    tplNomorNtpn1,
    tplNomorNtpn2,
    transactions,
    pajakRows,
  ]);

  const smartManualMeta = useMemo(() => {
    if (transactionToEdit || isUsingDinasTemplate) return null;
    return inferSmartManualMeta({
      uraian,
      nominal: totalNominal,
      metode,
      jenis,
      subItems: hasSubItems ? subItems : undefined,
    });
  }, [transactionToEdit, isUsingDinasTemplate, uraian, totalNominal, metode, jenis, hasSubItems, subItems]);

  // Deteksi Cerdas di Belakang Layar: Jenis Biaya & Prefix Nomor Bukti otomatis saat belum diedit manual
  useEffect(() => {
    if (!isTransactionModalOpen || transactionToEdit || isUsingDinasTemplate || !smartManualMeta) {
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
        smartManualMeta.suggestedPrefix === 'SPL' ||
        smartManualMeta.suggestedPrefix === 'NT'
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
    isUsingDinasTemplate,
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
      isUsingDinasTemplate ||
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
        subItems: hasSubItems ? subItems : undefined,
      },
      transactions,
      pajakRows
    );
  }, [
    transactionToEdit,
    isUsingDinasTemplate,
    jenis,
    metode,
    totalNominal,
    tanggal,
    uraian,
    penerima,
    nomorBukti,
    manualAutoTaxMode,
    manualAutoTaxStatus,
    hasSubItems,
    subItems,
    transactions,
    pajakRows,
  ]);

  const effectiveTotalNominal = isUsingDinasTemplate
    ? Math.max(
        dinasTemplatePreview?.penerimaan || 0,
        dinasTemplatePreview?.pengeluaran || 0
      )
    : !transactionToEdit && manualAutoTaxEnabled && autoManualTaxPreview?.eligible
    ? autoManualTaxPreview.finalPengeluaran
    : totalNominal;

  const isRingkasMode =
    !transactionToEdit && inputUiMode === 'RINGKAS' && templateKategori === 'manual';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Jalur 1: Template Cepat Format Dinas 2026 (Otomatis rangkai uraian + pajak!)
    if (isUsingDinasTemplate && dinasTemplatePreview) {
      const nom = Math.max(
        dinasTemplatePreview.penerimaan,
        dinasTemplatePreview.pengeluaran
      );
      if (nom <= 0) {
        showToast({
          type: 'warning',
          title: 'Nominal Belum Diisi',
          message: 'Mohon isi nominal transaksi / upah lebih dari Rp 0.',
        });
        return;
      }

      const payload = {
        tanggal,
        uraian: dinasTemplatePreview.uraian,
        nomorBukti: dinasTemplatePreview.nomorBukti,
        metode: dinasTemplatePreview.metode,
        jenis: dinasTemplatePreview.jenis,
        jenisBiaya: dinasTemplatePreview.jenisBiaya,
        penerimaan: dinasTemplatePreview.penerimaan,
        pengeluaran: dinasTemplatePreview.pengeluaran,
        penerima: dinasTemplatePreview.penerima,
        keterangan,
        templateKategori,
        subItems: hasSubItems ? subItems : undefined,
      };

      addTransactionWithTaxes(payload, dinasTemplatePreview.taxRows, {
        shiftSubsequentBku,
      });

      const taxCount = dinasTemplatePreview.taxRows.length;
      showToast({
        type: 'success',
        title: 'Transaksi Format Dinas Tersimpan',
        message:
          taxCount > 0
            ? `${dinasTemplatePreview.nomorBukti} + ${taxCount} baris pajak otomatis tercatat di BKU Umum, Buku ${dinasTemplatePreview.metode === 'BANK' ? 'Bank' : 'Kas Tunai'}, dan Buku Pembantu Pajak.`
            : `${dinasTemplatePreview.nomorBukti} berhasil ditambahkan dengan uraian resmi Format Dinas.`,
      });
      return;
    }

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
    const finalUraian = shouldApplyManualAutoTax && autoManualTaxPreview
      ? autoManualTaxPreview.finalUraian
      : transactionToEdit &&
        hasSubItems &&
        activeTaxAddonMode !== 'NONE' &&
        activeTaxAddonMode !== 'FIXED_ADDON'
      ? syncDppAmountInUraian(uraian, syncedDppValue)
      : uraian;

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
          {/* Switcher Mode Input Ringkas (3 Langkah) vs Mode Lengkap / Template Dinas */}
          {!transactionToEdit && (
            <div className="bg-purple-950/5 border border-purple-200 rounded-2xl p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="grid grid-cols-2 gap-1.5 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    setInputUiMode('RINGKAS');
                    setTemplateKategori('manual');
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    isRingkasMode
                      ? 'bg-purple-950 text-amber-300 shadow-sm ring-1 ring-amber-400'
                      : 'bg-white text-purple-950 hover:bg-purple-50 border border-purple-200'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Input Ringkas (3 Langkah)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputUiMode('LENGKAP')}
                  className={`py-2 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    !isRingkasMode
                      ? 'bg-purple-950 text-amber-300 shadow-sm ring-1 ring-amber-400'
                      : 'bg-white text-purple-950 hover:bg-purple-50 border border-purple-200'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Mode Lengkap &amp; Template Dinas</span>
                </button>
              </div>
              <span className="text-[11px] font-semibold text-purple-900 px-2 shrink-0">
                {isRingkasMode
                  ? 'Cepat: Jenis → Uraian → Nominal (+ Pajak Otomatis)'
                  : 'Semua isian & 10 Template Format Dinas terbuka'}
              </span>
            </div>
          )}

          {/* TEMPLATE CEPAT FORMAT DINAS 2026 (Tampil di Mode Lengkap & Template Dinas) */}
          {!transactionToEdit && !isRingkasMode && (
            <div className="bg-gradient-to-br from-amber-50 via-yellow-50/70 to-emerald-50/50 border-2 border-amber-400 rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-amber-400 text-purple-950 rounded-xl shadow-xs">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-purple-950">
                      Template Cepat Format Dinas 2026 (Anti Capek Ketik Uraian)
                    </h3>
                    <p className="text-[11px] text-slate-700 font-medium">
                      Pilih jenis belanja → cukup isi nama barang, toko &amp; nominal → kalimat panjang, kode bukti, DPP, dan baris pajaknya otomatis dirangkai!
                    </p>
                  </div>
                </div>
                {templateKategori !== 'manual' && (
                  <button
                    type="button"
                    onClick={() => setTemplateKategori('manual')}
                    className="text-[11px] font-bold text-purple-900 hover:text-purple-950 bg-white border border-purple-300 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    Kembali ke Mode Manual
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {DINAS_TEMPLATES.map((tpl) => {
                  const active = templateKategori === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectDinasTemplate(tpl.id)}
                      className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? 'bg-purple-950 text-white border-purple-950 shadow-md ring-2 ring-amber-400'
                          : 'bg-white text-slate-800 border-amber-300/80 hover:bg-amber-100/70'
                      }`}
                    >
                      <div className="text-[11px] font-black leading-tight">
                        {tpl.shortLabel}
                      </div>
                      <div
                        className={`text-[9.5px] font-bold mt-0.5 truncate ${
                          active ? 'text-amber-300' : 'text-purple-800'
                        }`}
                      >
                        {tpl.badge}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Input Singkat Khusus Template Dinas */}
              {isUsingDinasTemplate && (
                <div className="bg-white rounded-xl border-2 border-purple-200 p-3.5 space-y-3">
                  {/* Pilihan Sumber Dana (Bank vs Kas Tunai) */}
                  {templateKategori !== 'tarik_tunai' && templateKategori !== 'dana_bantuan' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <span className="text-[11px] font-black text-purple-950 uppercase">
                        Sumber Pembayaran (Otomatis masuk Buku Bank / Kas Tunai + Pajaknya):
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setMetode('BANK')}
                          className={`px-3 py-1 rounded-lg text-xs font-black border cursor-pointer transition ${
                            metode === 'BANK'
                              ? 'bg-purple-950 text-amber-300 border-purple-950'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          Transfer Bank
                        </button>
                        <button
                          type="button"
                          onClick={() => setMetode('TUNAI')}
                          className={`px-3 py-1 rounded-lg text-xs font-black border cursor-pointer transition ${
                            metode === 'TUNAI'
                              ? 'bg-amber-400 text-purple-950 border-amber-500'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          Kas Tunai
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Field singkat sesuai kategori */}
                  {templateKategori === 'dana_bantuan' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Tahap Pencairan
                        </label>
                        <input
                          type="text"
                          value={tplTahap}
                          onChange={(e) => setTplTahap(e.target.value)}
                          placeholder="Tahap I"
                          className="w-full text-xs font-bold border-2 border-purple-200 rounded-xl px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Persentase (opsional)
                        </label>
                        <input
                          type="text"
                          value={tplPersenTahap}
                          onChange={(e) => setTplPersenTahap(e.target.value)}
                          placeholder="70%"
                          className="w-full text-xs font-bold border-2 border-purple-200 rounded-xl px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Total Pagu Bantuan (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={tplPaguTotal || ''}
                          onChange={(e) => setTplPaguTotal(parseInt(e.target.value, 10) || 0)}
                          placeholder="600000000"
                          className="w-full text-xs font-mono font-bold border-2 border-purple-200 rounded-xl px-3 py-2"
                        />
                      </div>
                    </div>
                  )}

                  {(templateKategori === 'belanja_material_pajak' ||
                    templateKategori === 'konsumsi_rapat' ||
                    templateKategori === 'jasa_perencana' ||
                    templateKategori === 'belanja_siplah' ||
                    templateKategori === 'nota_kecil') && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <label className="block text-[11px] font-bold text-slate-700">
                              {templateKategori === 'konsumsi_rapat'
                                ? 'Nama Kegiatan Rapat (singkat)'
                                : templateKategori === 'jasa_perencana'
                                ? 'Jenis Jasa (singkat)'
                                : templateKategori === 'nota_kecil'
                                ? 'Judul Belanja / Kelompok (opsional)'
                                : 'Judul Belanja / Kelompok (opsional)'}
                            </label>
                            {subItemsSummaryText && (
                              <span className="text-[10px] font-black text-emerald-800 bg-emerald-100 border border-emerald-300 px-1.5 py-0.5 rounded">
                                ✓ Rincian Nota Aktif
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            value={tplBarang}
                            onChange={(e) => setTplBarang(e.target.value)}
                            placeholder={
                              subItemsSummaryText
                                ? `Otomatis: ${subItemsSummaryText} (isi hanya jika mau judul kelompok, misal: alat kerja)`
                                : templateKategori === 'konsumsi_rapat'
                                ? 'rapat sosialisasi dan pembentukan P2SP'
                                : templateKategori === 'jasa_perencana'
                                ? 'jasa perencana konstruksi'
                                : templateKategori === 'belanja_siplah'
                                ? 'ATK'
                                : templateKategori === 'nota_kecil'
                                ? 'Penjilidan dokumen / atau isi di Rincian Nota'
                                : 'Isi singkat atau pakai Rincian Barang Nota di bawah'
                            }
                            className="w-full text-xs font-bold border-2 border-purple-200 rounded-xl px-3 py-2 focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            {templateKategori === 'konsumsi_rapat'
                              ? 'Nama RM / Katering'
                              : templateKategori === 'jasa_perencana'
                              ? 'Nama Konsultan / Penerima'
                              : 'Nama Toko / Penyedia / Penerima'}
                          </label>
                          <input
                            type="text"
                            list="historical-penerima-list"
                            value={tplToko}
                            onChange={(e) => {
                              setTplToko(e.target.value);
                              setPenerima(e.target.value);
                            }}
                            placeholder={
                              templateKategori === 'konsumsi_rapat'
                                ? 'RM Sederhana'
                                : templateKategori === 'jasa_perencana'
                                ? 'Ir. Budi Santoso'
                                : 'TB Maju Jaya'
                            }
                            className="w-full text-xs font-bold border-2 border-purple-200 rounded-xl px-3 py-2 focus:border-amber-500"
                          />
                        </div>
                      </div>

                      {(templateKategori === 'konsumsi_rapat' ||
                        templateKategori === 'belanja_material_pajak') && (
                        <div className="bg-purple-50 border border-purple-200 rounded-xl p-2.5 space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-black text-purple-950 text-[11px] uppercase">
                              Dasar Perhitungan Nominal yang Anda Ketik:
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setTplNominalMode('DPP')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                  tplNominalMode === 'DPP'
                                    ? 'bg-purple-950 text-amber-300 border-purple-950'
                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                }`}
                              >
                                Harga DPP (Belum Pajak)
                              </button>
                              <button
                                type="button"
                                onClick={() => setTplNominalMode('BRUTO')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                  tplNominalMode === 'BRUTO'
                                    ? 'bg-amber-400 text-purple-950 border-amber-500'
                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                }`}
                              >
                                Total Nota Bruto (Sudah Pajak)
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] text-purple-900 font-medium leading-snug">
                            {tplNominalMode === 'DPP'
                              ? templateKategori === 'konsumsi_rapat'
                                ? 'Pajak PBJT 10% dikalikan langsung ke nominal (contoh: input Rp2.500.000 → PBJT 10% = Rp250.000, Total BKU = Rp2.750.000).'
                                : 'PPN 11% & PPh 22 (1,5%) dikalikan langsung ke nominal DPP (contoh: input Rp12.000.000 → PPN = Rp1.320.000, PPh 22 = Rp180.000, Total BKU = Rp13.320.000).'
                              : templateKategori === 'konsumsi_rapat'
                              ? 'Nominal dianggap total kuitansi sudah termasuk PBJT 10% (DPP = 100/110 × Nominal).'
                              : 'Nominal dianggap total kuitansi sudah termasuk PPN 11% (DPP = 100/111 × Nominal).'}
                          </p>
                        </div>
                      )}

                      {!hasSubItems &&
                        templateKategori !== 'jasa_perencana' && (
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/90 border border-amber-300 rounded-xl px-3 py-2 text-[11px]">
                            <span className="font-semibold text-purple-950">
                              Belanja banyak item di nota? Input lewat <strong>Rincian Barang</strong> agar semua nama barang &amp; toko otomatis masuk uraian sekaligus Daftar Bahan.
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setHasSubItems(true);
                                if (subItems.length === 0) {
                                  handleAddSubItem();
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-purple-950 text-amber-300 font-black hover:bg-purple-900 cursor-pointer shrink-0"
                            >
                              + Pakai Rincian Nota
                            </button>
                          </div>
                        )}
                    </div>
                  )}

                  {templateKategori === 'jasa_perencana' && (
                    <div className="flex flex-wrap items-center gap-3 text-xs bg-purple-50 p-2.5 rounded-xl border border-purple-200">
                      <span className="font-bold text-purple-950">Tarif PPh 4 ayat (2):</span>
                      <label className="flex items-center gap-1.5 cursor-pointer font-bold">
                        <input
                          type="radio"
                          checked={tplPunyaSka}
                          onChange={() => setTplPunyaSka(true)}
                          className="accent-purple-900"
                        />
                        <span>Memiliki SKA (3,5%)</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer font-bold">
                        <input
                          type="radio"
                          checked={!tplPunyaSka}
                          onChange={() => setTplPunyaSka(false)}
                          className="accent-purple-900"
                        />
                        <span>Non-SKA (4%)</span>
                      </label>
                    </div>
                  )}

                  {(templateKategori === 'upah_harian' ||
                    templateKategori === 'upah_tukang_periode') && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Nama Tukang / Pekerja
                          </label>
                          <input
                            type="text"
                            value={tplToko}
                            onChange={(e) => setTplToko(e.target.value)}
                            placeholder={templateKategori === 'upah_harian' ? 'Darto' : 'Slamet'}
                            className="w-full text-xs font-bold border-2 border-purple-200 rounded-xl px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Jumlah Hari Kerja
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={tplJumlahHari}
                            onChange={(e) =>
                              setTplJumlahHari(Math.max(1, parseInt(e.target.value, 10) || 1))
                            }
                            className="w-full text-xs font-mono font-bold border-2 border-purple-200 rounded-xl px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Upah per Hari (Rp)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={tplUpahPerHari || ''}
                            onChange={(e) =>
                              setTplUpahPerHari(parseInt(e.target.value, 10) || 0)
                            }
                            className="w-full text-xs font-mono font-bold border-2 border-purple-200 rounded-xl px-3 py-2"
                          />
                        </div>
                      </div>

                      {templateKategori === 'upah_tukang_periode' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Jabatan
                            </label>
                            <select
                              value={tplJabatan}
                              onChange={(e) => setTplJabatan(e.target.value)}
                              className="w-full text-xs font-bold border-2 border-purple-200 rounded-xl px-3 py-2 bg-white"
                            >
                              <option value="tukang">tukang</option>
                              <option value="kepala tukang">kepala tukang</option>
                              <option value="pekerja">pekerja</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Periode Upah
                            </label>
                            <input
                              type="text"
                              value={tplPeriodeUpah}
                              onChange={(e) => setTplPeriodeUpah(e.target.value)}
                              placeholder="periode 20-31 Juli 2026"
                              className="w-full text-xs font-bold border-2 border-purple-200 rounded-xl px-3 py-2"
                            />
                          </div>
                        </div>
                      )}

                      {templateKategori === 'upah_tukang_periode' ? (
                        <label className="flex items-center gap-2 text-xs font-bold text-purple-950 bg-purple-50 p-2.5 rounded-xl border border-purple-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={tplPotongPph21Upah}
                            onChange={(e) => setTplPotongPph21Upah(e.target.checked)}
                            className="w-4 h-4 accent-purple-900"
                          />
                          <span>
                            Kenakan Potongan PPh 21 (5% x 50% = 2,5% — dibayar sekaligus untuk beberapa hari)
                          </span>
                        </label>
                      ) : (
                        <label className="flex items-center gap-2 text-xs font-bold text-purple-950 bg-purple-50 p-2.5 rounded-xl border border-purple-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={tplCatatNihilPajak}
                            onChange={(e) => setTplCatatNihilPajak(e.target.checked)}
                            className="w-4 h-4 accent-purple-900"
                          />
                          <span>
                            Catat bukti potong Nihil (0%) di Buku Pembantu Pajak (sesuai format Dinas)
                          </span>
                        </label>
                      )}
                    </div>
                  )}

                  {/* Opsi Status Setor Pajak untuk template yang memungut/memotong pajak */}
                  {((templateKategori === 'belanja_material_pajak' &&
                    (tplNominalMode === 'DPP'
                      ? totalNominal > 2000000
                      : Math.round((totalNominal * 100) / 111) > 2000000)) ||
                    templateKategori === 'konsumsi_rapat' ||
                    templateKategori === 'jasa_perencana' ||
                    (templateKategori === 'upah_tukang_periode' && tplPotongPph21Upah)) && (
                    <div className="bg-emerald-50/80 border border-emerald-300 rounded-xl p-3 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-black text-emerald-950">
                          Status Penyetoran Pajak ke Kas Negara / Daerah:
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setTplStatusSetor('SUDAH')}
                            className={`px-3 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                              tplStatusSetor === 'SUDAH'
                                ? 'bg-emerald-700 text-white border-emerald-800'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            Sudah Disetor (Buat BPN/BPD)
                          </button>
                          <button
                            type="button"
                            onClick={() => setTplStatusSetor('BELUM')}
                            className={`px-3 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                              tplStatusSetor === 'BELUM'
                                ? 'bg-amber-500 text-purple-950 border-amber-600'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            Belum Setor (Masuk Saldo Pajak)
                          </button>
                        </div>
                      </div>

                      {tplStatusSetor === 'SUDAH' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                          <div>
                            <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                              Tanggal Setor (DD/MM/YYYY)
                            </label>
                            <input
                              type="text"
                              value={tplTanggalSetor}
                              onChange={(e) => setTplTanggalSetor(e.target.value)}
                              placeholder={tanggal}
                              className="w-full text-xs font-mono font-bold border border-emerald-300 rounded-lg px-2.5 py-1.5 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                              {templateKategori === 'konsumsi_rapat'
                                ? 'No. NTPD (opsional)'
                                : templateKategori === 'belanja_material_pajak'
                                ? 'No. NTPN PPN (opsional)'
                                : 'No. NTPN (opsional)'}
                            </label>
                            <input
                              type="text"
                              value={tplNomorNtpn1}
                              onChange={(e) => setTplNomorNtpn1(e.target.value)}
                              placeholder="Misal: A6C8BBC2A299E490"
                              className="w-full text-xs font-mono font-bold border border-emerald-300 rounded-lg px-2.5 py-1.5 bg-white"
                            />
                          </div>
                          {templateKategori === 'belanja_material_pajak' && (
                            <div>
                              <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                                No. NTPN PPh 22 (opsional)
                              </label>
                              <input
                                type="text"
                                value={tplNomorNtpn2}
                                onChange={(e) => setTplNomorNtpn2(e.target.value)}
                                placeholder="Misal: BBED2CF3DFC8DF07"
                                className="w-full text-xs font-mono font-bold border border-emerald-300 rounded-lg px-2.5 py-1.5 bg-white"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* LIVE PREVIEW HASIL OTOMATIS FORMAT DINAS */}
                  {dinasTemplatePreview && (
                    <div className="bg-[#1b052b] text-white rounded-xl p-3.5 border border-amber-400/70 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-black uppercase tracking-wider text-amber-300">
                          Pratinjau Otomatis (Masuk ke BKU Umum, Buku{' '}
                          {dinasTemplatePreview.metode === 'BANK'
                            ? 'Bank'
                            : dinasTemplatePreview.metode === 'TARIK_TUNAI'
                            ? 'Bank & Tunai'
                            : 'Kas Tunai'}
                          {dinasTemplatePreview.taxRows.length > 0 ? ' & Pajak' : ''})
                        </span>
                        <span className="font-mono text-[11px] font-black bg-amber-400 text-purple-950 px-2 py-0.5 rounded">
                          {dinasTemplatePreview.nomorBukti}
                        </span>
                      </div>
                      <p className="font-bold text-white leading-snug">
                        1. {dinasTemplatePreview.uraian} —{' '}
                        <span className="text-amber-300 font-mono">
                          {formatRupiah(effectiveTotalNominal)}
                        </span>
                      </p>
                      {(templateKategori === 'konsumsi_rapat' ||
                        templateKategori === 'belanja_material_pajak') &&
                        dinasTemplatePreview.dpp > 0 &&
                        effectiveTotalNominal > dinasTemplatePreview.dpp && (
                          <div className="text-[11px] font-semibold text-amber-200 bg-purple-900/60 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
                            Rincian: DPP{' '}
                            <span className="font-mono font-bold text-white">
                              {formatRupiah(dinasTemplatePreview.dpp)}
                            </span>{' '}
                            + {templateKategori === 'konsumsi_rapat' ? 'PBJT 10%' : 'PPN 11%'}{' '}
                            <span className="font-mono font-bold text-emerald-300">
                              {formatRupiah(effectiveTotalNominal - dinasTemplatePreview.dpp)}
                            </span>{' '}
                            = Total BKU{' '}
                            <span className="font-mono font-bold text-amber-300">
                              {formatRupiah(effectiveTotalNominal)}
                            </span>
                          </div>
                        )}
                      {dinasTemplatePreview.taxRows.length > 0 && (
                        <div className="space-y-1 pl-3 border-l-2 border-amber-400/60 text-[11px] text-purple-100">
                          {dinasTemplatePreview.taxRows.map((tr, i) => (
                            <div key={i} className="flex items-start justify-between gap-2">
                              <span>
                                {i + 2}. [{tr.nomorBukti}] {tr.uraian}
                                {tr.statusSetor === 'BELUM' && (
                                  <span className="ml-1.5 bg-amber-400/20 text-amber-300 px-1.5 py-0.2 rounded text-[10px] font-bold">
                                    Belum setor
                                  </span>
                                )}
                              </span>
                              <span className="font-mono font-bold text-emerald-300 shrink-0">
                                {tr.penerimaan > 0
                                  ? `+${formatRupiah(tr.penerimaan)}`
                                  : tr.pengeluaran > 0
                                  ? `-${formatRupiah(tr.pengeluaran)}`
                                  : 'Rp 0 (Nihil)'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Banner Sinkronisasi Otomatis Kas Tunai ke Kas Umum (Mode Lengkap / Edit) */}
          {!isUsingDinasTemplate && !isRingkasMode && metode === 'TUNAI' && jenis === 'PENGELUARAN' && (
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

          {/* MODE INPUT RINGKAS (3 LANGKAH) */}
          {isRingkasMode && !isUsingDinasTemplate && (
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
                    {history.uniqueUraian.length > 0 && (
                      <span className="text-[11px] font-bold text-amber-600 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        Auto-fill riwayat ({history.uniqueUraian.length})
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    list="historical-uraian-list"
                    value={uraian}
                    onChange={(e) => handleUraianChange(e.target.value)}
                    placeholder={
                      hasSubItems
                        ? 'Otomatis terisi dari Rincian Barang & Toko...'
                        : 'Contoh: Belanja Semen & Kayu / Konsumsi Rapat / Upah Tukang'
                    }
                    className="w-full text-sm font-bold text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl px-3.5 py-2.5 focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden placeholder:text-slate-400"
                    required
                  />
                  {history.uniqueUraian.length > 0 && !uraian && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {history.uniqueUraian.slice(0, 3).map((pastUraian, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleUraianChange(pastUraian)}
                          className="text-[11px] font-bold text-purple-950 bg-amber-100 hover:bg-amber-300 px-2.5 py-0.5 rounded-lg border border-amber-300 cursor-pointer truncate max-w-xs"
                        >
                          {pastUraian}
                        </button>
                      ))}
                    </div>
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

                {autoFillNotice && (
                  <div className="p-2 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-950">
                    <span>{autoFillNotice}</span>
                    <button
                      type="button"
                      onClick={() => setAutoFillNotice(null)}
                      className="text-[11px] font-bold text-purple-900 px-2 py-0.5 hover:bg-purple-100 rounded cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODE LENGKAP / EDIT: Baris 1 Metode & Jenis */}
          {!isUsingDinasTemplate && !isRingkasMode && (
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

          {/* MODE LENGKAP / EDIT: Baris 3 Uraian Transaksi & Penerima */}
          {!isUsingDinasTemplate && !isRingkasMode && (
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
                        setAutoUraianFromRincian(true);
                      }
                    }}
                    className={`text-[11px] font-black px-2.5 py-0.5 rounded-lg border transition cursor-pointer flex items-center gap-1 ${
                      autoUraianFromRincian
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
                        : 'bg-amber-300 text-purple-950 border-amber-500 hover:bg-amber-400'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>
                      {autoUraianFromRincian
                        ? '✓ Otomatis dari Rincian & Toko'
                        : 'Susun Uraian Format Dinas (Rincian + Toko)'}
                    </span>
                  </button>
                )}
                {history.uniqueUraian.length > 0 && (
                  <span className="text-[11px] font-bold text-amber-600 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    Auto-fill riwayat ({history.uniqueUraian.length})
                  </span>
                )}
              </div>
            </div>
            <input
              type="text"
              list="historical-uraian-list"
              value={uraian}
              onChange={(e) => handleUraianChange(e.target.value)}
              placeholder={
                hasSubItems
                  ? 'Otomatis terisi saat Anda mengisi Rincian Barang & Toko di bawah...'
                  : 'Contoh: Belanja Material Pasir & Kayu / Bayar Upah Tukang Tahap 1'
              }
              className="w-full text-sm font-bold text-slate-950 bg-white border-2 border-purple-900/40 rounded-xl px-3.5 py-2.5 focus:border-amber-500 focus:ring-2 focus:ring-amber-400 focus:outline-hidden placeholder:text-slate-400"
              required
            />

            {/* Deteksi Cerdas di Mode Lengkap (saat transaksi baru) */}
            {!transactionToEdit && smartManualMeta?.reasonLabel && !autoManualTaxPreview?.eligible && (
              <div className="mt-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-300 text-[11px] text-emerald-900 font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{smartManualMeta.reasonLabel}</span>
              </div>
            )}

            {/* Saran 1-Klik ke Template Dinas jika sudah isi Rincian Nota di Mode Manual */}
            {!transactionToEdit &&
              jenis === 'PENGELUARAN' &&
              hasSubItems &&
              subItemsSummaryText &&
              totalNominal > 0 && (
                <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-purple-950">
                    {totalNominal > 2000000
                      ? 'Total nota di atas Rp2.000.000 — ingin sekalian hitung otomatis DPP, PPN 11% & PPh 22 format Dinas?'
                      : 'Total nota di bawah Rp2.000.000 — ingin pakai nomor bukti Nota Kecil (NT) format Dinas?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const targetTpl =
                        totalNominal > 2000000 ? 'belanja_material_pajak' : 'nota_kecil';
                      setTemplateKategori(targetTpl);
                      if (penerima) setTplToko(penerima);
                      const nextNo = getNextDinasBuktiNumber(
                        targetTpl === 'nota_kecil' ? 'NT' : 'KW',
                        tanggal,
                        transactions,
                        pajakRows
                      );
                      setNomorBukti(nextNo);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-purple-950 text-amber-300 font-black hover:bg-purple-900 cursor-pointer shrink-0"
                  >
                    {totalNominal > 2000000
                      ? 'Aktifkan Material > 2Jt + Pajak Otomatis'
                      : 'Aktifkan Format Nota Kecil (NT)'}
                  </button>
                </div>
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

            {/* Banner saat terdeteksi dan terisi otomatis dari riwayat transaksi */}
            {autoFillNotice && (
              <div className="mt-2 p-2.5 bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-300 rounded-xl flex items-center justify-between gap-2 shadow-xs">
                <div className="flex items-center gap-2 text-xs text-amber-950 font-medium">
                  <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{autoFillNotice}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoFillNotice(null);
                      setPenerima('');
                      setSubItems([]);
                      setHasSubItems(false);
                      setManualNominal(0);
                    }}
                    className="text-[11px] font-bold text-rose-700 hover:text-rose-900 px-2 py-0.5 hover:bg-rose-100 rounded transition cursor-pointer"
                    title="Kosongkan penerima dan rincian otomatis"
                  >
                    Reset Isian
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoFillNotice(null)}
                    className="text-[11px] font-bold text-purple-900 hover:text-purple-950 px-2 py-0.5 hover:bg-purple-100 rounded transition cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}

            {/* Quick suggestion chips dari riwayat yang pernah dibuat */}
            {history.uniqueUraian.length > 0 && !uraian && (
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  Pernah dibuat sebelumnya:
                </span>
                {history.uniqueUraian.slice(0, 4).map((pastUraian, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleUraianChange(pastUraian)}
                    className="text-[11px] font-bold text-purple-950 bg-amber-100 hover:bg-amber-300 hover:text-purple-950 px-2.5 py-1 rounded-lg transition border border-amber-300 cursor-pointer truncate max-w-xs"
                    title={`Klik untuk mengisi otomatis: ${pastUraian}`}
                  >
                    {pastUraian}
                  </button>
                ))}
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

          {/* Pilihan Format Belanja: Format Nota (Rincian) vs Nominal Langsung (Sembunyikan untuk Upah Harian/Periode yang sudah dihitung Hari x Upah) */}
          {(!isUsingDinasTemplate ||
            (templateKategori !== 'upah_harian' && templateKategori !== 'upah_tukang_periode')) && (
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
                  <span>{hasSubItems ? 'Kembali ke Nominal Langsung' : '+ Tambah Rincian Barang'}</span>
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
                      Rincian Barang Belanja (Khusus Kas Tunai)
                    </span>
                    <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                      Input item barang belanja. Nama barang yang pernah dibeli otomatis memunculkan satuan & harga riwayat.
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

                {history.uniqueItemNames.length > 0 && (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-900 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-300 font-medium">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      {history.uniqueItemNames.length} jenis barang/upah dari riwayat siap pakai. Pilih nama barang untuk mengisi satuan dan harga otomatis.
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
                      const matchedHistItem = history.itemsMap.get(item.nama.trim().toLowerCase());
                      return (
                        <div
                          key={item.id}
                          className="grid grid-cols-12 gap-2 items-start bg-white p-2 rounded-xl border border-purple-200 shadow-xs"
                        >
                          <div className="col-span-5 sm:col-span-5">
                            <input
                              type="text"
                              list="historical-subitem-names-list"
                              value={item.nama}
                              onChange={(e) => handleUpdateSubItem(idx, 'nama', e.target.value)}
                              placeholder="Contoh: Pasir Kasar / Kayu 5x5"
                              className="w-full text-xs font-bold text-slate-950 bg-white border border-purple-300 rounded-lg px-2.5 py-2 focus:border-amber-500 focus:ring-1 focus:ring-amber-400 placeholder:text-slate-400"
                              required
                            />
                            {matchedHistItem && (
                              <div className="flex items-center gap-1 text-[10px] text-emerald-700 font-bold mt-1 px-1">
                                <Sparkles className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                                <span className="truncate">
                                  Riwayat: {matchedHistItem.satuan} • {formatRupiah(matchedHistItem.hargaSatuan)}
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="col-span-2">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.volume}
                              onChange={(e) => handleUpdateSubItem(idx, 'volume', parseFloat(e.target.value) || 0)}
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
                              placeholder="Ret / Kbk / Zak / Ls"
                              className="w-full text-xs font-bold text-slate-950 bg-white border border-purple-300 rounded-lg px-2 py-2 text-center focus:border-amber-500 focus:ring-1 focus:ring-amber-400 placeholder:text-slate-400"
                              required
                            />
                          </div>
                          <div className="col-span-2">
                            <input
                              type="number"
                              min="0"
                              value={item.hargaSatuan || ''}
                              onChange={(e) => handleUpdateSubItem(idx, 'hargaSatuan', parseInt(e.target.value, 10) || 0)}
                              placeholder="900000"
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

                    <div className="pt-2.5 border-t-2 border-purple-200 space-y-2">
                      {transactionToEdit &&
                        (editTaxAddonMode !== 'NONE' || initialDetectedTaxAddon.mode !== 'NONE') && (
                          <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-black text-purple-950">
                                  Pajak di Atas Rincian Nota (DPP + Pajak)
                                </span>
                                <p className="text-[11px] text-slate-700 mt-0.5 leading-snug">
                                  {editTaxAddonMode !== 'NONE'
                                    ? `Nilai item nota dianggap DPP (${formatRupiah(
                                        subItemsTotal
                                      )}) lalu ditambah ${
                                        editTaxAddonMode === 'PBJT_10'
                                          ? 'PBJT 10%'
                                          : editTaxAddonMode === 'FIXED_ADDON'
                                          ? 'selisih pajak tersimpan'
                                          : 'PPN 11%'
                                      } (${formatRupiah(
                                        editTaxAddonAmount
                                      )}), sehingga menghapus 1 item kecil tidak menghilangkan seluruh pajak.`
                                    : 'Saat ini hanya menghitung total harga rincian nota tanpa menambah pajak di atasnya.'}
                                </p>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {initialDetectedTaxAddon.mode !== 'NONE' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditTaxAddonMode(
                                        editTaxAddonMode !== 'NONE'
                                          ? 'NONE'
                                          : initialDetectedTaxAddon.mode
                                      )
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                                      editTaxAddonMode !== 'NONE'
                                        ? 'bg-purple-950 text-amber-300 border-purple-950'
                                        : 'bg-white text-purple-950 border-purple-300 hover:bg-purple-50'
                                    }`}
                                  >
                                    {editTaxAddonMode !== 'NONE'
                                      ? 'Matikan Tambahan Pajak (Pakai Total Nota Saja)'
                                      : 'Aktifkan Lagi Pajak (+11% / +10%)'}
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
                    {isUsingDinasTemplate &&
                    (templateKategori === 'konsumsi_rapat' ||
                      templateKategori === 'belanja_material_pajak')
                      ? tplNominalMode === 'DPP'
                        ? 'Nominal Harga Dasar / DPP Belum Termasuk Pajak (Rp)'
                        : 'Nominal Total Nota Bruto Sudah Termasuk Pajak (Rp)'
                      : 'Nominal Transaksi (Rp)'}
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

            {/* IDE 2: Pajak Otomatis 1-Klik di Input Manual (> Rp2 Juta / Konsumsi / Jasa) */}
            {!transactionToEdit && !isUsingDinasTemplate && autoManualTaxPreview?.eligible && (
              <div className="bg-gradient-to-br from-emerald-50 via-amber-50/70 to-white border-2 border-emerald-400 rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={manualAutoTaxEnabled}
                      onChange={(e) => setManualAutoTaxEnabled(e.target.checked)}
                      className="w-4 h-4 mt-0.5 text-emerald-700 border-emerald-500 rounded focus:ring-emerald-500"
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

                {manualAutoTaxEnabled && (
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
                          DPP: {formatRupiah(autoManualTaxPreview.dpp)} • Pengeluaran BKU:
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
                    </div>
                  </div>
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
                          Nomor Bukti (KWITANSI / SP2D / NT)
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
                          placeholder="Contoh: KW-001, NT-08-001, SP2D-001"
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
          )}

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

          {/* Datalists untuk Autocomplete dari Riwayat Transaksi yang Pernah Dibuat */}
          {history.uniqueUraian.length > 0 && (
            <datalist id="historical-uraian-list">
              {history.uniqueUraian.map((item, idx) => (
                <option key={`h-u-${idx}`} value={item} />
              ))}
            </datalist>
          )}

          {history.uniquePenerima.length > 0 && (
            <datalist id="historical-penerima-list">
              {history.uniquePenerima.map((item, idx) => (
                <option key={`h-p-${idx}`} value={item} />
              ))}
            </datalist>
          )}

          {history.uniqueItemNames.length > 0 && (
            <datalist id="historical-subitem-names-list">
              {history.uniqueItemNames.map((item, idx) => (
                <option key={`h-n-${idx}`} value={item} />
              ))}
            </datalist>
          )}

          {history.uniqueUnits.length > 0 && (
            <datalist id="historical-subitem-units-list">
              {history.uniqueUnits.map((item, idx) => (
                <option key={`h-s-${idx}`} value={item} />
              ))}
            </datalist>
          )}
        </form>
      </div>
    </div>
  );
};
