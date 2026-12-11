import React, { useState, useMemo, useEffect } from 'react';
import { useLpjStore } from '../store/lpjStore';
import {
  extractDaftarBahan,
  isExactMaterialMatch,
  isNonMaterialTransactionUraian,
  extractSingleTxMaterialInfo,
  normalizeMaterialKey,
  STANDARD_SATUAN_LIST,
  MASTER_BAHAN_KATEGORI_LIST,
} from '../utils/bahanTukangUtils';
import { BULAN_LIST, extractMonthAndYear } from '../utils/dateUtils';
import { formatRupiah } from '../utils/calculations';
import { triggerPrint } from '../utils/printHelper';
import {
  Boxes,
  Search,
  Plus,
  Printer,
  Trash2,
  Info,
  CheckCircle2,
  FileSpreadsheet,
  Edit3,
  PenLine,
  AlertTriangle,
  Calendar,
  Layers,
  ArrowRight,
  BookMarked,
  Sparkles,
  DownloadCloud,
  Check,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { CustomBahanItem, MasterBahanItem } from '../types';

export const DaftarBahanTab: React.FC = () => {
  const {
    transactions,
    customBahanList,
    addCustomBahan,
    deleteCustomBahan,
    masterBahanList,
    addMasterBahan,
    updateMasterBahan,
    deleteMasterBahan,
    syncMasterBahanFromTransactions,
    loadDefaultMasterBahanCatalog,
    clearMasterBahanCatalog,
    batchUpdateMaterialPrice,
    batchUpdateMaterialName,
    profile,
    showToast,
  } = useLpjStore();

  const [bahanSubView, setBahanSubView] = useState<'rekap' | 'katalog'>('rekap');
  const [searchQuery, setSearchQuery] = useState('');
  const [aggregateMode, setAggregateMode] = useState<boolean>(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // State for Katalog Harga & Satuan (Master Barang)
  const [katalogSearch, setKatalogSearch] = useState('');
  const [katalogKategori, setKatalogKategori] = useState<string>('ALL');
  const [quickNama, setQuickNama] = useState('');
  const [quickKategori, setQuickKategori] = useState<string>('Semen & Perekat');
  const [quickSatuan, setQuickSatuan] = useState('Sak');
  const [quickHarga, setQuickHarga] = useState<string>('');
  const [editingMasterId, setEditingMasterId] = useState<string | null>(null);
  const [editMasterNama, setEditMasterNama] = useState('');
  const [editMasterKategori, setEditMasterKategori] = useState('Lainnya');
  const [editMasterSatuan, setEditMasterSatuan] = useState('');
  const [editMasterHarga, setEditMasterHarga] = useState<number>(0);
  const [confirmClearKatalog, setConfirmClearKatalog] = useState(false);

  // Form state for adding manual bahan
  const [newNama, setNewNama] = useState('');
  const [newVolume, setNewVolume] = useState<number>(1);
  const [newSatuan, setNewSatuan] = useState('Sak');
  const [newHarga, setNewHarga] = useState<number>(0);

  // State for Edit Harga Material modal
  const [editModalItem, setEditModalItem] = useState<CustomBahanItem | null>(null);
  const [editNewHarga, setEditNewHarga] = useState<number>(0);
  const [editScope, setEditScope] = useState<'all' | 'specific_month'>('all');
  const [editMonthKey, setEditMonthKey] = useState<string>('');

  // State for Edit Nama Belanja modal
  const [renameModalItem, setRenameModalItem] = useState<CustomBahanItem | null>(null);
  const [renameNewNama, setRenameNewNama] = useState<string>('');
  const [renameNewSatuan, setRenameNewSatuan] = useState<string>('');
  const [renameScope, setRenameScope] = useState<'all' | 'specific_month'>('all');
  const [renameMonthKey, setRenameMonthKey] = useState<string>('');

  // Auto extracted bahan from transactions
  const autoBahan = useMemo(() => {
    return extractDaftarBahan(transactions, aggregateMode);
  }, [transactions, aggregateMode]);

  // Combined with custom items
  const allBahan = useMemo(() => {
    const combined = [...autoBahan, ...customBahanList];
    if (!searchQuery.trim()) return combined;
    const q = searchQuery.toLowerCase();
    return combined.filter(
      (b) =>
        b.namaBarang.toLowerCase().includes(q) ||
        b.satuanDisplay.toLowerCase().includes(q)
    );
  }, [autoBahan, customBahanList, searchQuery]);

  // Grand Total of All Bahan
  const totalBiayaBahan = useMemo(() => {
    return allBahan.reduce((acc, item) => acc + item.total, 0);
  }, [allBahan]);

  // Lookup key items already in Master Katalog
  const masterKeySet = useMemo(() => {
    return new Set(
      (masterBahanList || []).map((m) => normalizeMaterialKey(m.namaBarang))
    );
  }, [masterBahanList]);

  // Filtered Master Katalog items
  const filteredMasterBahan = useMemo(() => {
    const list = masterBahanList || [];
    const q = katalogSearch.trim().toLowerCase();
    return list.filter((item) => {
      if (katalogKategori !== 'ALL' && (item.kategori || 'Lainnya') !== katalogKategori) {
        return false;
      }
      if (!q) return true;
      return (
        item.namaBarang.toLowerCase().includes(q) ||
        item.namaSatuan.toLowerCase().includes(q) ||
        (item.kategori || '').toLowerCase().includes(q)
      );
    });
  }, [masterBahanList, katalogSearch, katalogKategori]);

  const handleQuickAddMaster = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = quickNama.trim();
    if (!cleanName) return;
    const price = parseInt(quickHarga.replace(/[^\d]/g, ''), 10) || 0;
    addMasterBahan({
      namaBarang: cleanName,
      namaSatuan: quickSatuan.trim() || 'Unit',
      harga: price,
      kategori: quickKategori || 'Lainnya',
    });
    showToast({
      type: 'success',
      title: 'Barang Disimpan ke Katalog',
      message: `"${cleanName}" (${quickSatuan.trim() || 'Unit'} • ${formatRupiah(price)}) siap auto-isi saat input rincian belanja.`,
    });
    setQuickNama('');
    setQuickHarga('');
  };

  const handleStartEditMaster = (item: MasterBahanItem) => {
    setEditingMasterId(item.id);
    setEditMasterNama(item.namaBarang);
    setEditMasterKategori(item.kategori || 'Lainnya');
    setEditMasterSatuan(item.namaSatuan);
    setEditMasterHarga(item.harga);
  };

  const handleSaveEditMaster = (id: string) => {
    if (!editMasterNama.trim()) return;
    updateMasterBahan(id, {
      namaBarang: editMasterNama.trim(),
      kategori: editMasterKategori,
      namaSatuan: editMasterSatuan.trim() || 'Unit',
      harga: editMasterHarga || 0,
    });
    setEditingMasterId(null);
    showToast({
      type: 'success',
      title: 'Katalog Diperbarui',
      message: `Data "${editMasterNama.trim()}" (${editMasterSatuan.trim() || 'Unit'} • ${formatRupiah(editMasterHarga || 0)}) berhasil disimpan.`,
    });
  };

  // Helper konsisten konversi tanggal transaksi (DD/MM/YYYY atau YYYY-MM-DD) ke YYYY-MM
  const getTxMonthKey = (tanggal?: string): string => {
    const my = extractMonthAndYear(tanggal || '');
    if (!my) return '';
    const idx = BULAN_LIST.findIndex((m) => m.toLowerCase() === my.month.toLowerCase());
    const pad = String(idx >= 0 ? idx + 1 : 8).padStart(2, '0');
    return `${my.year}-${pad}`;
  };

  // Calculate affected transactions when editing material price (STRICT EXACT MATCH)
  const affectedTransactions = useMemo(() => {
    if (!editModalItem) return [];

    const results: {
      txId: string;
      nomorBukti: string;
      tanggal: string;
      monthKey: string;
      uraian: string;
      isSubItem: boolean;
      volume: number;
      satuan: string;
      oldHarga: number;
      oldTotal: number;
      newTotal: number;
    }[] = [];

    transactions.forEach((tx) => {
      if (tx.jenis !== 'PENGELUARAN' || tx.pengeluaran <= 0 || tx.metode === 'TARIK_TUNAI') {
        return;
      }

      const mKey = getTxMonthKey(tx.tanggal);

      if (tx.subItems && tx.subItems.length > 0) {
        tx.subItems.forEach((sub) => {
          if (
            isExactMaterialMatch(
              sub.nama,
              editModalItem.namaBarang,
              sub.satuan,
              editModalItem.namaSatuan
            )
          ) {
            const vol = Number(sub.volume) || 1;
            const oldH = Number(sub.hargaSatuan) || 0;
            results.push({
              txId: tx.id,
              nomorBukti: tx.nomorBukti,
              tanggal: tx.tanggal,
              monthKey: mKey,
              uraian: sub.nama,
              isSubItem: true,
              volume: vol,
              satuan: sub.satuan || 'Satuan',
              oldHarga: oldH,
              oldTotal: vol * oldH,
              newTotal: vol * (editNewHarga || 0),
            });
          }
        });
      } else if (!isNonMaterialTransactionUraian(tx.uraian)) {
        const info = extractSingleTxMaterialInfo(tx);
        if (
          isExactMaterialMatch(
            info.namaBarang,
            editModalItem.namaBarang,
            info.namaSatuan,
            editModalItem.namaSatuan
          )
        ) {
          results.push({
            txId: tx.id,
            nomorBukti: tx.nomorBukti,
            tanggal: tx.tanggal,
            monthKey: mKey,
            uraian: tx.uraian,
            isSubItem: false,
            volume: info.volume,
            satuan: info.namaSatuan,
            oldHarga: info.harga,
            oldTotal: info.total,
            newTotal: Math.round(info.volume * (editNewHarga || 0)),
          });
        }
      }
    });

    return results;
  }, [editModalItem, transactions, editNewHarga]);

  // List of distinct months in affected transactions
  const availableMonths = useMemo(() => {
    const setM = new Set<string>();
    affectedTransactions.forEach((t) => {
      if (t.monthKey) setM.add(t.monthKey);
    });
    if (setM.size === 0) {
      transactions.forEach((tx) => {
        const mk = getTxMonthKey(tx.tanggal);
        if (mk) setM.add(mk);
      });
    }
    return Array.from(setM).sort();
  }, [affectedTransactions, transactions]);

  useEffect(() => {
    if (availableMonths.length > 0 && (!editMonthKey || !availableMonths.includes(editMonthKey))) {
      setEditMonthKey(availableMonths[availableMonths.length - 1]);
    }
  }, [availableMonths, editMonthKey]);

  const formatMonthName = (mKey: string) => {
    if (!mKey) return 'Bulan Tidak Terdefinisi';
    const parts = mKey.split('-');
    if (parts.length < 2) return mKey;
    const y = parts[0];
    const m = parts[1];
    const monthNames = [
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
    ];
    const idx = parseInt(m, 10) - 1;
    return `${monthNames[idx] || m} ${y}`;
  };

  const handleOpenEditModal = (item: CustomBahanItem) => {
    setEditModalItem(item);
    setEditNewHarga(item.harga || 0);
    setEditScope('all');
  };

  const handleApplyPriceChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalItem) return;

    if (editNewHarga <= 0) {
      showToast({
        title: 'Input Tidak Valid',
        message: 'Masukkan harga satuan yang valid (lebih dari 0).',
        type: 'warning',
      });
      return;
    }

    const affectedCount = batchUpdateMaterialPrice({
      namaBarang: editModalItem.namaBarang,
      namaSatuan: editModalItem.namaSatuan,
      newHarga: editNewHarga,
      scope: editScope,
      monthKey: editScope === 'specific_month' ? editMonthKey : undefined,
    });

    const scopeLabel =
      editScope === 'specific_month'
        ? `di bulan ${formatMonthName(editMonthKey)}`
        : 'di seluruh transaksi (BKU Umum, Kas Tunai & Kwitansi)';

    showToast({
      title: 'Harga Berhasil Diperbarui',
      message: `Berhasil memperbarui harga "${editModalItem.namaBarang}" menjadi ${formatRupiah(
        editNewHarga
      )} ${scopeLabel}! (${affectedCount} transaksi disesuaikan)`,
      type: 'success',
    });

    setEditModalItem(null);
  };

  // Affected transactions for Ubah Nama Belanja modal (STRICT EXACT MATCH)
  const renameAffectedTransactions = useMemo(() => {
    if (!renameModalItem) return [];

    const results: {
      txId: string;
      nomorBukti: string;
      tanggal: string;
      monthKey: string;
      uraian: string;
      isSubItem: boolean;
      oldNama: string;
      volume: number;
      satuan: string;
    }[] = [];

    transactions.forEach((tx) => {
      if (tx.jenis !== 'PENGELUARAN' || tx.pengeluaran <= 0 || tx.metode === 'TARIK_TUNAI') {
        return;
      }

      const mKey = getTxMonthKey(tx.tanggal);

      if (tx.subItems && tx.subItems.length > 0) {
        tx.subItems.forEach((sub) => {
          if (
            isExactMaterialMatch(
              sub.nama,
              renameModalItem.namaBarang,
              sub.satuan,
              renameModalItem.namaSatuan
            )
          ) {
            results.push({
              txId: tx.id,
              nomorBukti: tx.nomorBukti,
              tanggal: tx.tanggal,
              monthKey: mKey,
              uraian: tx.uraian,
              isSubItem: true,
              oldNama: sub.nama,
              volume: Number(sub.volume) || 1,
              satuan: sub.satuan || renameModalItem.namaSatuan || 'Satuan',
            });
          }
        });
      } else if (!isNonMaterialTransactionUraian(tx.uraian)) {
        const info = extractSingleTxMaterialInfo(tx);
        if (
          isExactMaterialMatch(
            info.namaBarang,
            renameModalItem.namaBarang,
            info.namaSatuan,
            renameModalItem.namaSatuan
          )
        ) {
          results.push({
            txId: tx.id,
            nomorBukti: tx.nomorBukti,
            tanggal: tx.tanggal,
            monthKey: mKey,
            uraian: tx.uraian,
            isSubItem: false,
            oldNama: info.namaBarang,
            volume: info.volume,
            satuan: info.namaSatuan,
          });
        }
      }
    });

    return results;
  }, [renameModalItem, transactions]);

  const renameAvailableMonths = useMemo(() => {
    const setM = new Set<string>();
    renameAffectedTransactions.forEach((t) => {
      if (t.monthKey) setM.add(t.monthKey);
    });
    if (setM.size === 0) {
      transactions.forEach((tx) => {
        const mk = getTxMonthKey(tx.tanggal);
        if (mk) setM.add(mk);
      });
    }
    return Array.from(setM).sort();
  }, [renameAffectedTransactions, transactions]);

  useEffect(() => {
    if (
      renameAvailableMonths.length > 0 &&
      (!renameMonthKey || !renameAvailableMonths.includes(renameMonthKey))
    ) {
      setRenameMonthKey(renameAvailableMonths[renameAvailableMonths.length - 1]);
    }
  }, [renameAvailableMonths, renameMonthKey]);

  const handleOpenRenameModal = (item: CustomBahanItem) => {
    setRenameModalItem(item);
    setRenameNewNama(item.namaBarang);
    setRenameNewSatuan(item.namaSatuan || '');
    setRenameScope('all');
  };

  const handleApplyNameChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameModalItem) return;

    const trimmedName = renameNewNama.trim();
    const trimmedUnit = renameNewSatuan.trim();
    if (!trimmedName) {
      showToast({
        title: 'Input Tidak Valid',
        message: 'Nama belanja baru tidak boleh kosong.',
        type: 'warning',
      });
      return;
    }

    const isSameName =
      trimmedName.toLowerCase() === renameModalItem.namaBarang.trim().toLowerCase();
    const isSameUnit =
      !trimmedUnit ||
      trimmedUnit.toLowerCase() === (renameModalItem.namaSatuan || '').trim().toLowerCase();

    if (isSameName && isSameUnit) {
      showToast({
        title: 'Tidak Ada Perubahan',
        message: 'Ubah penulisan nama belanja atau satuan terlebih dahulu sebelum menyimpan.',
        type: 'warning',
      });
      return;
    }

    const affectedCount = batchUpdateMaterialName({
      oldNamaBarang: renameModalItem.namaBarang,
      namaSatuan: renameModalItem.namaSatuan,
      newNamaBarang: trimmedName,
      newNamaSatuan: trimmedUnit || undefined,
      scope: renameScope,
      monthKey: renameScope === 'specific_month' ? renameMonthKey : undefined,
    });

    const scopeLabel =
      renameScope === 'specific_month'
        ? `di bulan ${formatMonthName(renameMonthKey)}`
        : 'di seluruh transaksi (BKU Umum, Kas Tunai, BKU Pajak & Daftar Bahan)';

    showToast({
      title: 'Nama Belanja Diperbarui',
      message: `Berhasil mengubah "${renameModalItem.namaBarang}" menjadi "${trimmedName}" ${scopeLabel}! (${affectedCount} data disesuaikan)`,
      type: 'success',
    });

    setRenameModalItem(null);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNama.trim()) return;

    const total = (newVolume || 0) * (newHarga || 0);
    // Kolom "Satuan" diisi jumlah total + satuan sesuai instruksi user
    const satuanDisplay = `${(newVolume || 0).toLocaleString('id-ID')} ${newSatuan.trim()}`;

    addCustomBahan({
      namaBarang: newNama.trim(),
      volume: newVolume,
      namaSatuan: newSatuan.trim(),
      satuanDisplay,
      harga: newHarga,
      total,
    });

    setNewNama('');
    setNewVolume(1);
    setNewHarga(0);
    setIsAddModalOpen(false);
  };

  const handlePrintBahan = () => {
    triggerPrint('Daftar Bahan Material Belanja DAK');
  };

  const handleExportExcelBahan = () => {
    const dataForSheet = [
      ['DAFTAR BAHAN'],
      [`Proyek / Sekolah: ${profile.namaSekolah}`],
      [`Bulan: ${profile.bulanLaporan}`],
      [],
      ['No.', 'Nama Barang', 'Satuan', 'Harga', 'Total'],
      ...allBahan.map((item, idx) => [
        idx + 1,
        item.namaBarang,
        item.satuanDisplay,
        item.harga,
        item.total,
      ]),
      ['', 'Jumlah Total', '', '', totalBiayaBahan],
    ];

    const ws = XLSX.utils.aoa_to_sheet(dataForSheet);
    // Set column widths
    ws['!cols'] = [
      { wch: 6 },
      { wch: 38 },
      { wch: 18 },
      { wch: 16 },
      { wch: 20 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Bahan');
    XLSX.writeFile(wb, `DAFTAR_BAHAN_${profile.namaSekolah.replace(/\s+/g, '_')}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* Sub-Menu Switcher: Rekap Belanja LPJ vs Katalog Harga & Satuan (Auto-Isi Kwitansi) */}
      <div className="bg-[#240838] border border-amber-400/30 rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2 shadow-lg print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBahanSubView('katalog')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              bahanSubView === 'katalog'
                ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-purple-950 shadow-md'
                : 'bg-[#180526] text-purple-200 hover:text-white border border-purple-700/60'
            }`}
          >
            <BookMarked className="w-4 h-4 shrink-0" />
            <span>Katalog Harga &amp; Satuan (Auto-Isi Kwitansi)</span>
            <span
              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                bahanSubView === 'katalog'
                  ? 'bg-purple-950 text-amber-300'
                  : 'bg-amber-400/20 text-amber-300'
              }`}
            >
              {(masterBahanList || []).length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setBahanSubView('rekap')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              bahanSubView === 'rekap'
                ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-purple-950 shadow-md'
                : 'bg-[#180526] text-purple-200 hover:text-white border border-purple-700/60'
            }`}
          >
            <Boxes className="w-4 h-4 shrink-0" />
            <span>Rekap Belanja (Laporan LPJ)</span>
            <span
              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                bahanSubView === 'rekap'
                  ? 'bg-purple-950 text-amber-300'
                  : 'bg-purple-800/70 text-purple-200'
              }`}
            >
              {allBahan.length}
            </span>
          </button>
        </div>

        <div className="text-[11px] text-purple-200 px-2 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            {bahanSubView === 'katalog'
              ? 'Harga & satuan di sini otomatis terisi saat input kwitansi'
              : 'Rekap otomatis dari transaksi BKU Tunai untuk cetak LPJ'}
          </span>
        </div>
      </div>

      {bahanSubView === 'katalog' ? (
        <div className="space-y-4 print:hidden">
          {/* Penjelasan Fungsi Katalog */}
          <div className="bg-emerald-950/60 border border-emerald-400/35 rounded-xl p-3.5 text-xs text-emerald-100 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong className="text-amber-300">Katalog Master Harga &amp; Satuan:</strong> Atur
                nama barang, satuan, dan harga standar di daftar ini. Saat menginput{' '}
                <strong className="text-white">Kwitansi / Rincian Barang Belanja</strong>, Anda cukup
                mengetik nama barang — <strong className="text-emerald-300">Satuan &amp; Harga langsung muncul otomatis</strong>, sehingga Anda tinggal mengisi{' '}
                <strong className="text-white">Volume</strong>-nya saja. (Daftar katalog ini tidak memengaruhi total realisasi LPJ sebelum benar-benar dibeli.)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const count = syncMasterBahanFromTransactions();
                  showToast({
                    type: count > 0 ? 'success' : 'info',
                    title: count > 0 ? `${count} Barang Ditarik ke Katalog` : 'Sudah Sinkron',
                    message:
                      count > 0
                        ? `Berhasil menarik ${count} item baru dari nota belanja ke Katalog Harga & Satuan.`
                        : 'Semua barang dari nota belanja sudah ada di Katalog.',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition cursor-pointer"
              >
                <DownloadCloud className="w-3.5 h-3.5" />
                <span>Tarik dari Nota Belanja</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const count = loadDefaultMasterBahanCatalog();
                  showToast({
                    type: count > 0 ? 'success' : 'info',
                    title: count > 0 ? `${count} Item Standar Ditambahkan` : 'Katalog Standar Lengkap',
                    message:
                      count > 0
                        ? `Menambahkan ${count} barang konstruksi standar DAK ke katalog tanpa menimpa harga yang sudah Anda ubah.`
                        : 'Seluruh daftar barang konstruksi standar sudah ada di katalog.',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-800 hover:bg-purple-700 text-amber-200 border border-purple-500/40 shadow-sm transition cursor-pointer"
              >
                <Boxes className="w-3.5 h-3.5 text-amber-400" />
                <span>Muat Standar DAK</span>
              </button>
              {(masterBahanList || []).length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmClearKatalog) {
                      setConfirmClearKatalog(true);
                      setTimeout(() => setConfirmClearKatalog(false), 4000);
                      return;
                    }
                    clearMasterBahanCatalog();
                    setConfirmClearKatalog(false);
                    showToast({
                      type: 'info',
                      title: 'Katalog Dikosongkan',
                      message: 'Seluruh isi Katalog Harga & Satuan telah dikosongkan.',
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                    confirmClearKatalog
                      ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400 animate-pulse'
                      : 'bg-rose-950/70 hover:bg-rose-900/80 text-rose-200 border-rose-500/30'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{confirmClearKatalog ? 'Klik Lagi: Kosongkan Semua' : 'Kosongkan'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Form Tambah Cepat Barang Katalog */}
          <form
            onSubmit={handleQuickAddMaster}
            className="bg-[#240838] border border-amber-400/35 rounded-2xl p-4 shadow-lg space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-extrabold text-amber-300 flex items-center gap-2 uppercase tracking-wide">
                <Plus className="w-4 h-4 text-amber-400" />
                <span>Tambah Barang Baru ke Katalog Harga &amp; Satuan</span>
              </h3>
              <span className="text-[11px] text-purple-300">
                Langsung tersimpan untuk auto-isi rincian kwitansi
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs">
              <div className="sm:col-span-4">
                <label className="block text-[11px] text-purple-200 font-semibold mb-1">
                  Nama Barang *
                </label>
                <input
                  type="text"
                  required
                  value={quickNama}
                  onChange={(e) => setQuickNama(e.target.value)}
                  placeholder="Contoh: Semen Tonasa 50kg / Besi 10mm"
                  className="w-full bg-[#160424] border border-purple-700 rounded-lg px-3 py-2 text-white placeholder-purple-400 focus:outline-none focus:border-amber-400 font-semibold"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] text-purple-200 font-semibold mb-1">
                  Kategori
                </label>
                <select
                  value={quickKategori}
                  onChange={(e) => setQuickKategori(e.target.value)}
                  className="w-full bg-[#160424] border border-purple-700 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-amber-400"
                >
                  {MASTER_BAHAN_KATEGORI_LIST.map((kat) => (
                    <option key={kat} value={kat}>
                      {kat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] text-purple-200 font-semibold mb-1">
                  Satuan *
                </label>
                <input
                  type="text"
                  list="katalog-standard-satuan-list"
                  required
                  value={quickSatuan}
                  onChange={(e) => setQuickSatuan(e.target.value)}
                  placeholder="Sak / Ret / Batang"
                  className="w-full bg-[#160424] border border-purple-700 rounded-lg px-2.5 py-2 text-white text-center font-bold focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] text-purple-200 font-semibold mb-1">
                  Harga Satuan (Rp) *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={quickHarga}
                  onChange={(e) => setQuickHarga(e.target.value)}
                  placeholder="78000"
                  className="w-full bg-[#160424] border border-purple-700 rounded-lg px-2.5 py-2 text-white text-right font-mono font-bold focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="sm:col-span-1">
                <button
                  type="submit"
                  className="w-full py-2 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-purple-950 font-black flex items-center justify-center gap-1 shadow-md transition active:scale-95 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span className="sm:hidden">Simpan</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10.5px] text-purple-300 font-semibold">Pilih cepat satuan:</span>
              {STANDARD_SATUAN_LIST.slice(0, 10).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setQuickSatuan(u)}
                  className={`text-[10.5px] px-2 py-0.5 rounded border transition cursor-pointer ${
                    quickSatuan.toLowerCase() === u.toLowerCase()
                      ? 'bg-amber-400 text-purple-950 border-amber-300 font-black'
                      : 'bg-[#160424] text-purple-200 border-purple-800 hover:border-amber-400/60'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </form>

          {/* Filter Pencarian & Kategori */}
          <div className="bg-[#240838] border border-purple-800/60 rounded-xl p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-purple-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari barang di katalog (misal: semen, besi, pasir)..."
                value={katalogSearch}
                onChange={(e) => setKatalogSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#180526] border border-purple-800/60 rounded-lg text-white placeholder-purple-400 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setKatalogKategori('ALL')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  katalogKategori === 'ALL'
                    ? 'bg-amber-400 text-purple-950 font-black'
                    : 'bg-[#180526] text-purple-200 hover:text-white border border-purple-800/60'
                }`}
              >
                Semua ({(masterBahanList || []).length})
              </button>
              {MASTER_BAHAN_KATEGORI_LIST.map((kat) => {
                const count = (masterBahanList || []).filter(
                  (m) => (m.kategori || 'Lainnya') === kat
                ).length;
                if (count === 0) return null;
                return (
                  <button
                    key={kat}
                    type="button"
                    onClick={() => setKatalogKategori(kat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      katalogKategori === kat
                        ? 'bg-amber-400 text-purple-950 font-black'
                        : 'bg-[#180526] text-purple-200 hover:text-white border border-purple-800/60'
                    }`}
                  >
                    {kat} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tabel Katalog Master Barang */}
          <div className="bg-white text-slate-900 rounded-xl shadow-2xl overflow-hidden border border-slate-300">
            <div className="bg-[#FFEB3B] text-slate-900 font-black text-center py-2 px-4 border-b-2 border-slate-400 uppercase tracking-wider text-sm sm:text-base flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 hidden sm:inline">
                Total: {filteredMasterBahan.length} Barang
              </span>
              <span>KATALOG HARGA &amp; SATUAN BARANG (MASTER AUTO-ISI)</span>
              <span className="text-xs font-bold text-slate-700 hidden sm:inline">
                Klik Edit untuk ubah harga
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse border border-slate-400 text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#0b4d75] text-white font-bold divide-x divide-cyan-700">
                    <th className="py-2.5 px-3 text-center w-12 font-extrabold">No.</th>
                    <th className="py-2.5 px-4 font-extrabold">Nama Barang</th>
                    <th className="py-2.5 px-3 font-extrabold w-40">Kategori</th>
                    <th className="py-2.5 px-3 text-center w-32 font-extrabold">Satuan</th>
                    <th className="py-2.5 px-4 text-right w-44 font-extrabold">
                      Harga Satuan (Rp)
                    </th>
                    <th className="py-2.5 px-3 text-center w-44 font-extrabold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {filteredMasterBahan.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-10 text-slate-500 space-y-2">
                        <p className="italic">
                          Belum ada barang di katalog yang sesuai.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const added = loadDefaultMasterBahanCatalog();
                            if (added > 0) {
                              showToast({
                                type: 'success',
                                title: 'Katalog Standar Dimuat',
                                message: `${added} material bangunan standar DAK berhasil dimuat.`,
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-900 text-amber-300 hover:bg-purple-800 cursor-pointer"
                        >
                          <Boxes className="w-3.5 h-3.5" />
                          <span>Muat 42 Barang Material Standar DAK</span>
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredMasterBahan.map((item, index) => {
                      const isEditing = editingMasterId === item.id;
                      const isStripe = index % 2 === 1;
                      return (
                        <tr
                          key={item.id}
                          className={`divide-x divide-slate-300 transition-colors ${
                            isEditing
                              ? 'bg-amber-50'
                              : isStripe
                              ? 'bg-[#d9edf7] hover:bg-amber-50/70'
                              : 'bg-white hover:bg-amber-50/70'
                          }`}
                        >
                          <td className="py-2 px-3 text-center text-slate-700 font-medium">
                            {index + 1}
                          </td>

                          <td className="py-2 px-3">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editMasterNama}
                                onChange={(e) => setEditMasterNama(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs font-bold border-2 border-amber-500 rounded-lg bg-white text-slate-900 focus:outline-none"
                              />
                            ) : (
                              <span className="font-semibold text-slate-900">{item.namaBarang}</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-xs text-slate-700">
                            {isEditing ? (
                              <select
                                value={editMasterKategori}
                                onChange={(e) => setEditMasterKategori(e.target.value)}
                                className="w-full px-2 py-1.5 text-xs border-2 border-amber-500 rounded-lg bg-white text-slate-900 focus:outline-none"
                              >
                                {MASTER_BAHAN_KATEGORI_LIST.map((kat) => (
                                  <option key={kat} value={kat}>
                                    {kat}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-[11px] font-semibold text-slate-700">
                                {item.kategori || 'Lainnya'}
                              </span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center">
                            {isEditing ? (
                              <input
                                type="text"
                                list="katalog-standard-satuan-list"
                                value={editMasterSatuan}
                                onChange={(e) => setEditMasterSatuan(e.target.value)}
                                className="w-full px-2 py-1.5 text-xs font-bold text-center border-2 border-amber-500 rounded-lg bg-white text-slate-900 focus:outline-none"
                              />
                            ) : (
                              <span className="inline-block px-2.5 py-0.5 rounded bg-white/80 border border-slate-300 text-xs text-slate-900 font-bold">
                                {item.namaSatuan}
                              </span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-right font-mono">
                            {isEditing ? (
                              <input
                                type="number"
                                min="0"
                                value={editMasterHarga}
                                onChange={(e) =>
                                  setEditMasterHarga(parseInt(e.target.value, 10) || 0)
                                }
                                className="w-full px-2 py-1.5 text-xs font-bold text-right border-2 border-amber-500 rounded-lg bg-white text-slate-900 font-mono focus:outline-none"
                              />
                            ) : (
                              <span className="font-bold text-slate-900">
                                {formatRupiah(item.harga)}
                              </span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {isEditing ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEditMaster(item.id)}
                                    className="px-2.5 py-1 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded flex items-center gap-1 shadow-sm cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Simpan</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingMasterId(null)}
                                    className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded cursor-pointer"
                                    title="Batal"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditMaster(item)}
                                    className="px-2.5 py-1 text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded flex items-center gap-1 shadow-sm cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Edit Satuan / Harga</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteMasterBahan(item.id)}
                                    title={`Hapus "${item.namaBarang}" dari katalog`}
                                    className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-100 rounded transition cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <datalist id="katalog-standard-satuan-list">
            {STANDARD_SATUAN_LIST.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </div>
      ) : (
        <>
          {/* Controls & Toolbar (Hidden on print) */}
          <div className="bg-[#240838] border border-amber-400/20 rounded-xl p-4 shadow-lg flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 print:hidden">
            {/* Left Search & Toggle */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-purple-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari nama bahan / material..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#180526] border border-purple-800/60 rounded-lg text-white placeholder-purple-400 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex items-center bg-[#180526] rounded-lg p-0.5 border border-purple-800/40 text-xs">
                <button
                  onClick={() => setAggregateMode(true)}
                  className={`px-3 py-1 rounded-md transition font-medium ${
                    aggregateMode
                      ? 'bg-amber-400 text-purple-950 font-bold'
                      : 'text-purple-300 hover:text-white'
                  }`}
                >
                  Agregasi Total
                </button>
                <button
                  onClick={() => setAggregateMode(false)}
                  className={`px-3 py-1 rounded-md transition font-medium ${
                    !aggregateMode
                      ? 'bg-amber-400 text-purple-950 font-bold'
                      : 'text-purple-300 hover:text-white'
                  }`}
                >
                  Semua Nota
                </button>
              </div>
            </div>

            {/* Right Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-purple-800/50 hover:bg-purple-700/60 border border-purple-500/40 text-purple-100 rounded-lg transition font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                <span>Tambah Bahan</span>
              </button>

              <button
                onClick={handleExportExcelBahan}
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-emerald-900/60 hover:bg-emerald-800/70 border border-emerald-500/40 text-emerald-200 rounded-lg transition font-medium cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Ekspor Excel</span>
              </button>

              <button
                onClick={handlePrintBahan}
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-amber-400 hover:bg-amber-300 text-purple-950 rounded-lg transition font-bold shadow-sm cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak / PDF</span>
              </button>
            </div>
          </div>

          {/* Info Banner: Penjelasan Kolom Satuan + Akses Cepat Katalog */}
          <div className="bg-amber-400/10 border border-amber-400/25 rounded-lg p-3 text-xs text-amber-200/90 flex flex-wrap items-center justify-between gap-2.5 print:hidden">
            <div className="flex items-start space-x-2.5 flex-1 min-w-[240px]">
              <Info className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <p>
                <strong className="text-amber-300">Format Sesuai Format Excel DAK:</strong> Kolom{' '}
                <span className="font-semibold text-white underline">Satuan</span> otomatis terisi{' '}
                <span className="font-semibold text-white">jumlah total volume yang sudah diinput</span>{' '}
                beserta satuannya (contoh: <em>10 Ret</em>, <em>50 Sak</em>, <em>1 Kbk</em>) yang
                dihitung dari transaksi pengeluaran dan sub-nota belanja material.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBahanSubView('katalog')}
              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-purple-950 font-black text-xs flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>Atur Katalog Harga &amp; Satuan →</span>
            </button>
          </div>

      {/* Printable Paper / Sheet (Styled exactly like Screenshot 2026-09-16 083346.png) */}
      <div className="sheet-paper bg-white text-slate-900 rounded-xl shadow-2xl overflow-hidden border border-slate-300 print:shadow-none print:border-none print:m-0">
        {/* Yellow Header Banner: DAFTAR BAHAN */}
        <div className="bg-[#FFEB3B] text-slate-900 font-black text-center py-2 px-4 border-b-2 border-slate-400 uppercase tracking-wider text-base md:text-lg">
          DAFTAR BAHAN
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse border border-slate-400 text-xs sm:text-sm">
            {/* Dark Blue / Teal Table Header (Matching Screenshot) */}
            <thead>
              <tr className="bg-[#0b4d75] text-white font-bold divide-x divide-cyan-700">
                <th className="py-2.5 px-3 text-center w-14 font-extrabold border-b border-cyan-800">
                  <div className="flex items-center justify-center space-x-1">
                    <span>No.</span>
                    <span className="text-[10px] opacity-70">▼</span>
                  </div>
                </th>
                <th className="py-2.5 px-4 font-extrabold border-b border-cyan-800">
                  <div className="flex items-center justify-between">
                    <span>Nama Barang</span>
                    <span className="text-[10px] opacity-70">▼</span>
                  </div>
                </th>
                <th className="py-2.5 px-4 text-center w-36 font-extrabold border-b border-cyan-800">
                  <div className="flex items-center justify-center space-x-1">
                    <span>Satuan</span>
                    <span className="text-[10px] opacity-70">▼</span>
                  </div>
                </th>
                <th className="py-2.5 px-4 text-right w-36 font-extrabold border-b border-cyan-800">
                  <div className="flex items-center justify-end space-x-1">
                    <span>Harga</span>
                    <span className="text-[10px] opacity-70">▼</span>
                  </div>
                </th>
                <th className="py-2.5 px-4 text-right w-40 font-extrabold border-b border-cyan-800">
                  <div className="flex items-center justify-end space-x-1">
                    <span>Total</span>
                    <span className="text-[10px] opacity-70">▼</span>
                  </div>
                </th>
                <th className="py-2.5 px-3 text-center w-52 font-extrabold border-b border-cyan-800 print:hidden">
                  Aksi
                </th>
              </tr>
            </thead>
            {/* Alternating soft-blue and white stripes as shown in screenshot */}
            <tbody className="divide-y divide-slate-300">
              {allBahan.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-500 italic">
                    Belum ada data bahan/material yang diinput.
                  </td>
                </tr>
              ) : (
                allBahan.map((item, index) => {
                  const isStripe = index % 2 === 1;
                  return (
                    <tr
                      key={item.id}
                      className={`divide-x divide-slate-300 hover:bg-amber-50/70 transition-colors ${
                        isStripe ? 'bg-[#d9edf7]' : 'bg-white'
                      }`}
                    >
                      <td className="py-2 px-3 text-center text-slate-700 font-medium">
                        {index + 1}
                      </td>
                      <td className="py-2 px-4 text-slate-900 font-semibold">
                        {item.namaBarang}
                      </td>
                      {/* Kolom Satuan yang diisi jumlah total + satuan */}
                      <td className="py-2 px-4 text-center font-bold text-slate-800">
                        <span className="inline-block px-2 py-0.5 rounded bg-white/70 border border-slate-300 text-xs text-slate-900 font-bold">
                          {item.satuanDisplay}
                        </span>
                      </td>
                      <td className="py-2 px-4 text-right font-mono text-slate-800">
                        {formatRupiah(item.harga)}
                      </td>
                      <td className="py-2 px-4 text-right font-mono font-bold text-slate-950">
                        {formatRupiah(item.total)}
                      </td>
                      <td className="py-2 px-3 text-center print:hidden">
                        <div className="flex items-center justify-center space-x-1.5 whitespace-nowrap">
                          <button
                            onClick={() => handleOpenRenameModal(item)}
                            title={`Ubah penulisan nama belanja "${item.namaBarang}" secara massal`}
                            className="px-2.5 py-1 text-xs bg-sky-600 hover:bg-sky-500 text-white font-bold rounded flex items-center space-x-1 shadow-sm transition active:scale-95 cursor-pointer"
                          >
                            <PenLine className="w-3.5 h-3.5 text-white" />
                            <span>Ubah Nama</span>
                          </button>
                          <button
                            onClick={() => handleOpenEditModal(item)}
                            title={`Ubah harga ${item.namaBarang} di semua transaksi BKU/Kas Tunai`}
                            className="px-2.5 py-1 text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded flex items-center space-x-1 shadow-sm transition active:scale-95 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-950" />
                            <span>Ubah Harga</span>
                          </button>
                          {!masterKeySet.has(normalizeMaterialKey(item.namaBarang)) && (
                            <button
                              type="button"
                              onClick={() => {
                                addMasterBahan({
                                  namaBarang: item.namaBarang,
                                  namaSatuan: item.namaSatuan,
                                  harga: item.harga,
                                  kategori: 'Lainnya',
                                });
                                showToast({
                                  type: 'success',
                                  title: 'Disimpan ke Katalog',
                                  message: `"${item.namaBarang}" (${item.namaSatuan} • ${formatRupiah(item.harga)}) kini siap auto-isi di kwitansi.`,
                                });
                              }}
                              title="Simpan harga & satuan barang ini ke Katalog Master"
                              className="px-2 py-1 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded flex items-center space-x-1 shadow-sm transition cursor-pointer"
                            >
                              <BookMarked className="w-3 h-3" />
                              <span>+ Katalog</span>
                            </button>
                          )}
                          {item.id.startsWith('custom-') && (
                            <button
                              onClick={() => deleteCustomBahan(item.id)}
                              title="Hapus bahan manual"
                              className="p-1 text-red-500 hover:text-red-700 hover:bg-red-100 rounded transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}

              {/* Minimal 10 rows filled with empty light stripes like Excel sheet in photo */}
              {allBahan.length < 10 &&
                Array.from({ length: 10 - allBahan.length }).map((_, i) => {
                  const virtualIdx = allBahan.length + i;
                  const isStripe = virtualIdx % 2 === 1;
                  return (
                    <tr
                      key={`empty-${i}`}
                      className={`divide-x divide-slate-200 h-8 ${
                        isStripe ? 'bg-[#d9edf7]/60' : 'bg-white'
                      }`}
                    >
                      <td className="py-1 px-3 text-center text-slate-400 text-xs">
                        {virtualIdx + 1}
                      </td>
                      <td className="py-1 px-4"></td>
                      <td className="py-1 px-4"></td>
                      <td className="py-1 px-4"></td>
                      <td className="py-1 px-4"></td>
                      <td className="py-1 px-2 print:hidden"></td>
                    </tr>
                  );
                })}
            </tbody>

            {/* Total Footer Row */}
            <tfoot>
              <tr className="bg-[#f1f5f9] font-bold text-slate-900 border-t-2 border-slate-400 divide-x divide-slate-300">
                <td colSpan={2} className="py-3 px-4 text-right uppercase tracking-wider font-extrabold text-xs sm:text-sm">
                  TOTAL JUMLAH BAHAN
                </td>
                <td className="py-3 px-4 text-center text-xs font-bold text-slate-700">
                  {allBahan.length} Macam Bahan
                </td>
                <td className="py-3 px-4 text-right text-xs text-slate-500 italic">
                  Akumulasi
                </td>
                <td className="py-3 px-4 text-right font-mono font-extrabold text-sm sm:text-base text-blue-900 bg-amber-100/70">
                  {formatRupiah(totalBiayaBahan)}
                </td>
                <td className="print:hidden"></td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Print Signature Footer (Visible on Screen Preview & Print) */}
        <div className="mt-4 p-6 text-xs text-slate-800 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-8 break-inside-avoid">
          <div className="text-center">
            <p>Mengetahui,</p>
            <p className="font-bold">Kepala Sekolah / Penanggung Jawab</p>
            <div className="h-16 sm:h-20" />
            <p className="font-bold underline">{profile.namaKepalaSekolah}</p>
            <p>NIP. {profile.nipKepalaSekolah}</p>
          </div>
          <div className="text-center">
            <p>{profile.tempatPelunasan || 'Palasa'}, {profile.tanggalTutupBuku || '31 Agustus 2026'}</p>
            <p className="font-bold">Panitia Pembangunan / Bendahara</p>
            <div className="h-16 sm:h-20" />
            <p className="font-bold underline">{profile.namaBendahara}</p>
            <p>NIP. {profile.nipBendahara || '-'}</p>
          </div>
        </div>
      </div>
        </>
      )}

      {/* Modal Tambah Bahan Manual */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#210633] border border-amber-400/40 rounded-2xl w-full max-w-md p-6 text-white shadow-2xl relative">
            <h3 className="text-base font-bold text-amber-300 flex items-center space-x-2 mb-4">
              <Boxes className="w-5 h-5 text-amber-400" />
              <span>Tambah Bahan Material Manual</span>
            </h3>

            <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Nama Barang / Material
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Semen Gresik 50kg, Cat Tembok, Kayu..."
                  value={newNama}
                  onChange={(e) => setNewNama(e.target.value)}
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white placeholder-purple-400 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-purple-200 font-medium mb-1">
                    Volume / Jumlah
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={newVolume}
                    onChange={(e) => setNewVolume(parseFloat(e.target.value) || 0)}
                    className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-purple-200 font-medium mb-1">
                    Satuan
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Sak, Ret, M3, Bh, Lbr..."
                    value={newSatuan}
                    onChange={(e) => setNewSatuan(e.target.value)}
                    className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-purple-200 font-medium mb-1">
                  Harga Satuan (Rp)
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={newHarga}
                  onChange={(e) => setNewHarga(parseInt(e.target.value) || 0)}
                  className="w-full bg-[#160424] border border-purple-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400 font-mono"
                />
              </div>

              {/* Preview Total */}
              <div className="bg-[#140320] p-3 rounded-lg border border-purple-900/60 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-purple-300">Format Kolom Satuan:</div>
                  <div className="font-bold text-amber-300">
                    {newVolume} {newSatuan}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-purple-300">Total Biaya:</div>
                  <div className="font-mono font-bold text-emerald-300">
                    {formatRupiah((newVolume || 0) * (newHarga || 0))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-purple-900/40 hover:bg-purple-800/50 text-purple-300 text-xs font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-purple-950 font-bold text-xs shadow-md"
                >
                  Simpan Bahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit / Sesuaikan Harga Material */}
      {editModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-[#210633] border border-amber-400/50 rounded-2xl w-full max-w-2xl p-6 text-white shadow-2xl relative my-8">
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-purple-800/60 mb-4">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-amber-300 flex items-center space-x-2">
                  <Edit3 className="w-5 h-5 text-amber-400" />
                  <span>Ubah / Sesuaikan Harga Material</span>
                </h3>
                <p className="text-xs text-purple-300 mt-1">
                  Menyesuaikan harga satuan <strong className="text-white underline">{editModalItem.namaBarang}</strong> pada transaksi BKU Umum, Buku Kas Tunai, Kwitansi, dan Daftar Bahan.
                </p>
              </div>
              <button
                onClick={() => setEditModalItem(null)}
                className="text-purple-400 hover:text-white p-1 rounded-lg text-lg leading-none"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleApplyPriceChange} className="space-y-4 text-xs">
              {/* Saran Akuntansi / SPJ DAK Fisik (Box Info) */}
              <div className="bg-amber-400/10 border border-amber-400/30 rounded-xl p-3.5 space-y-2 text-amber-200">
                <div className="flex items-center space-x-2 text-amber-300 font-bold text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <span>Saran Penting Pemeriksaan SPJ / DAK Fisik:</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-[11px] leading-relaxed text-amber-100/90 pl-1">
                  <li>
                    <strong className="text-amber-300">Nota Bulan Lalu (Agustus):</strong> Bukti fisik kuitansi & faktur toko riil di bulan Agustus tertera <strong>Rp 78.000</strong>. Secara aturan pemeriksaan SPJ, kuitansi bulan lalu sebaiknya <strong>tetap dipertahankan Rp 78.000</strong> agar nominal di pembukuan sama persis dengan bukti fisik kuitansi asli yang diarsip.
                  </li>
                  <li>
                    <strong className="text-amber-300">Belanja Bulan Berjalan (Oktober):</strong> Kenaikan harga menjadi <strong>Rp 84.000</strong> sah diterapkan untuk transaksi belanja baru di bulan Oktober. Anda bisa memilih opsi <em>"Hanya Transaksi di Bulan Tertentu"</em> di bawah.
                  </li>
                  <li>
                    <strong className="text-amber-300">Opsi Otomatis Semua Transaksi:</strong> Namun jika Anda dan tim sepakat ingin menyamakan seluruh harga semen di seluruh transaksi secara otomatis, Anda bisa memilih <em>"Semua Transaksi Sekaligus"</em>.
                  </li>
                </ul>
              </div>

              {/* Input Harga Baru */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#160424] p-4 rounded-xl border border-purple-800/60">
                <div>
                  <label className="block text-purple-300 font-medium mb-1">
                    Harga Satuan Saat Ini
                  </label>
                  <div className="font-mono text-base font-bold text-slate-300 bg-purple-950/60 px-3 py-2 rounded-lg border border-purple-800/40">
                    {formatRupiah(editModalItem.harga)}
                  </div>
                </div>

                <div>
                  <label className="block text-amber-300 font-bold mb-1">
                    Harga Satuan Baru (Rp) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-purple-400 font-mono font-bold">
                      Rp
                    </span>
                    <input
                      type="number"
                      min="1"
                      required
                      value={editNewHarga}
                      onChange={(e) => setEditNewHarga(parseInt(e.target.value) || 0)}
                      className="w-full bg-[#11021b] border border-amber-400/80 rounded-lg pl-10 pr-3 py-2 text-white font-mono font-bold text-base focus:outline-none focus:ring-2 focus:ring-amber-400"
                      placeholder="Contoh: 84000"
                    />
                  </div>
                </div>
              </div>

              {/* Opsi Cakupan Pembaruan */}
              <div className="space-y-2">
                <label className="block text-purple-200 font-bold">
                  Pilih Cakupan Pembaruan Transaksi:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Opsi A: Hanya Bulan Tertentu */}
                  <label
                    className={`flex items-start space-x-3 p-3 rounded-xl border cursor-pointer transition ${
                      editScope === 'specific_month'
                        ? 'bg-amber-400/15 border-amber-400 text-white'
                        : 'bg-[#180526] border-purple-800/60 text-purple-200 hover:border-purple-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="editScope"
                      checked={editScope === 'specific_month'}
                      onChange={() => setEditScope('specific_month')}
                      className="mt-1 accent-amber-400"
                    />
                    <div className="space-y-1 text-xs">
                      <div className="font-bold flex items-center space-x-1.5 text-amber-300">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Hanya Bulan Tertentu (Disarankan)</span>
                      </div>
                      <p className="text-[11px] text-purple-300 leading-normal">
                        Hanya mengubah harga transaksi di bulan yang dipilih (misal: belanja Oktober). Nota bulan Agustus tetap aman dengan harga Rp 78.000.
                      </p>

                      {editScope === 'specific_month' && (
                        <div className="pt-2">
                          <label className="block text-[11px] font-semibold text-amber-200 mb-1">
                            Pilih Bulan Transaksi:
                          </label>
                          <select
                            value={editMonthKey}
                            onChange={(e) => setEditMonthKey(e.target.value)}
                            className="w-full bg-[#11021b] border border-amber-400 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                          >
                            {availableMonths.map((mKey) => (
                              <option key={mKey} value={mKey}>
                                {formatMonthName(mKey)} ({mKey})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </label>

                  {/* Opsi B: Semua Transaksi Sekaligus */}
                  <label
                    className={`flex items-start space-x-3 p-3 rounded-xl border cursor-pointer transition ${
                      editScope === 'all'
                        ? 'bg-amber-400/15 border-amber-400 text-white'
                        : 'bg-[#180526] border-purple-800/60 text-purple-200 hover:border-purple-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="editScope"
                      checked={editScope === 'all'}
                      onChange={() => setEditScope('all')}
                      className="mt-1 accent-amber-400"
                    />
                    <div className="space-y-1 text-xs">
                      <div className="font-bold flex items-center space-x-1.5 text-amber-300">
                        <Layers className="w-3.5 h-3.5" />
                        <span>Semua Transaksi Sekaligus (Massal)</span>
                      </div>
                      <p className="text-[11px] text-purple-300 leading-normal">
                        Otomatis mengubah harga di <strong>seluruh bulan</strong> (Agustus, September, Oktober, dll.) di BKU Umum, Kas Tunai & Kwitansi.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Pratinjau Transaksi Terkena Dampak */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-purple-300">
                  <span className="font-semibold text-purple-200">
                    Pratinjau Transaksi Terkena Dampak ({
                      editScope === 'specific_month'
                        ? affectedTransactions.filter((t) => t.monthKey === editMonthKey).length
                        : affectedTransactions.length
                    } Transaksi):
                  </span>
                  <span className="text-[11px] text-amber-300">
                    {editScope === 'specific_month' ? `Filter: ${formatMonthName(editMonthKey)}` : 'Semua Bulan'}
                  </span>
                </div>

                <div className="max-h-40 overflow-y-auto rounded-lg border border-purple-800/50 bg-[#160424]">
                  {affectedTransactions.length === 0 ? (
                    <div className="p-4 text-center text-purple-400 italic text-xs">
                      Tidak ditemukan transaksi belanja material terkait di BKU/Kas Tunai (atau hanya terdaftar manual).
                    </div>
                  ) : (
                    <table className="w-full text-left text-[11px] divide-y divide-purple-900/60">
                      <thead className="bg-[#12021d] text-purple-300 font-semibold sticky top-0">
                        <tr>
                          <th className="py-1.5 px-2">No. Bukti / Tgl</th>
                          <th className="py-1.5 px-2">Uraian / Qty</th>
                          <th className="py-1.5 px-2 text-right">Harga Lama</th>
                          <th className="py-1.5 px-2 text-right">Harga Baru</th>
                          <th className="py-1.5 px-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-purple-900/40">
                        {affectedTransactions.map((tx, idx) => {
                          const isIncluded =
                            editScope === 'all' || tx.monthKey === editMonthKey;
                          return (
                            <tr
                              key={`${tx.txId}-${idx}`}
                              className={`transition ${
                                isIncluded
                                  ? 'bg-amber-400/5 text-purple-100 font-medium'
                                  : 'opacity-40 text-purple-400 bg-transparent'
                              }`}
                            >
                              <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                                <div className="text-white font-bold">{tx.nomorBukti}</div>
                                <div className="text-[10px] text-purple-400">{tx.tanggal}</div>
                              </td>
                              <td className="py-1.5 px-2">
                                <div className="truncate max-w-[160px] text-purple-200">
                                  {tx.uraian}
                                </div>
                                <div className="text-[10px] text-amber-300 font-semibold">
                                  {tx.volume} {tx.satuan}
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono text-purple-300">
                                <div>{formatRupiah(tx.oldHarga)}</div>
                                <div className="text-[10px] text-purple-400">
                                  Total: {formatRupiah(tx.oldTotal)}
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono text-emerald-400 font-bold">
                                <div>{formatRupiah(editNewHarga)}</div>
                                <div className="text-[10px] text-emerald-300">
                                  Total: {formatRupiah(tx.volume * editNewHarga)}
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-center whitespace-nowrap">
                                {isIncluded ? (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-emerald-900/60 text-emerald-300 border border-emerald-500/40">
                                    Diupdate
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-purple-900/30 text-purple-400">
                                    Dilewati
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Tombol Aksi */}
              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-purple-800/60">
                <button
                  type="button"
                  onClick={() => setEditModalItem(null)}
                  className="px-4 py-2 rounded-lg bg-purple-900/50 hover:bg-purple-800/60 text-purple-300 font-medium transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-purple-950 font-bold shadow-lg flex items-center space-x-2 transition active:scale-95"
                >
                  <CheckCircle2 className="w-4 h-4 text-purple-950" />
                  <span>Terapkan Perubahan Harga</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ubah / Sesuaikan Nama Belanja */}
      {renameModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-[#210633] border border-sky-400/50 rounded-2xl w-full max-w-2xl p-6 text-white shadow-2xl relative my-8">
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-purple-800/60 mb-4">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-sky-300 flex items-center space-x-2">
                  <PenLine className="w-5 h-5 text-sky-400" />
                  <span>Ubah / Sesuaikan Nama Belanja</span>
                </h3>
                <p className="text-xs text-purple-300 mt-1">
                  Memperbaiki penulisan nama belanja{' '}
                  <strong className="text-white underline">{renameModalItem.namaBarang}</strong>{' '}
                  pada BKU Umum, BKU Tunai, BKU Pajak, dan Daftar Bahan tanpa mengubah nilai rupiah.
                </p>
              </div>
              <button
                onClick={() => setRenameModalItem(null)}
                className="text-purple-400 hover:text-white p-1 rounded-lg text-lg leading-none cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleApplyNameChange} className="space-y-4 text-xs">
              {/* Info Manfaat Penyesuaian Nama */}
              <div className="bg-sky-500/10 border border-sky-400/30 rounded-xl p-3.5 space-y-1.5 text-sky-100">
                <div className="flex items-center space-x-2 text-sky-300 font-bold text-xs">
                  <Info className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Kegunaan Ubah Nama Belanja:</span>
                </div>
                <p className="text-[11px] leading-relaxed text-sky-100/90">
                  Jika ada salah ketik pada satu atau beberapa nota (misalnya{' '}
                  <em>&quot;Smen&quot;</em> seharusnya <em>&quot;Semen Tonasa&quot;</em>), Anda bisa
                  memperbaikinya sekaligus di sini. Jika namanya disamakan dengan barang lain yang
                  satuannya sama, volume keduanya otomatis tergabung di mode Agregasi Total.
                </p>
              </div>

              {/* Input Nama & Satuan Baru */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-[#160424] p-4 rounded-xl border border-purple-800/60">
                <div className="sm:col-span-5">
                  <label className="block text-purple-300 font-medium mb-1">
                    Nama Belanja Saat Ini
                  </label>
                  <div className="text-sm font-bold text-slate-200 bg-purple-950/60 px-3 py-2 rounded-lg border border-purple-800/40 break-words">
                    {renameModalItem.namaBarang}{' '}
                    <span className="text-xs font-normal text-purple-400">
                      ({renameModalItem.namaSatuan})
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-sky-300 font-bold mb-1">
                    Nama Belanja Baru *
                  </label>
                  <input
                    type="text"
                    required
                    value={renameNewNama}
                    onChange={(e) => setRenameNewNama(e.target.value)}
                    className="w-full bg-[#11021b] border border-sky-400/80 rounded-lg px-3 py-2 text-white font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="Contoh: Semen Tonasa 50kg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-purple-300 font-medium mb-1">
                    Satuan
                  </label>
                  <input
                    type="text"
                    value={renameNewSatuan}
                    onChange={(e) => setRenameNewSatuan(e.target.value)}
                    className="w-full bg-[#11021b] border border-purple-700 rounded-lg px-2.5 py-2 text-white font-medium text-sm focus:outline-none focus:border-sky-400"
                    placeholder="Sak"
                  />
                </div>
              </div>

              {/* Opsi Cakupan Pembaruan */}
              <div className="space-y-2">
                <label className="block text-purple-200 font-bold">
                  Pilih Cakupan Pembaruan Transaksi:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Opsi A: Semua Transaksi Sekaligus */}
                  <label
                    className={`flex items-start space-x-3 p-3 rounded-xl border cursor-pointer transition ${
                      renameScope === 'all'
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : 'bg-[#180526] border-purple-800/60 text-purple-200 hover:border-purple-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="renameScope"
                      checked={renameScope === 'all'}
                      onChange={() => setRenameScope('all')}
                      className="mt-1 accent-sky-400"
                    />
                    <div className="space-y-1 text-xs">
                      <div className="font-bold flex items-center space-x-1.5 text-sky-300">
                        <Layers className="w-3.5 h-3.5" />
                        <span>Semua Transaksi Sekaligus (Disarankan)</span>
                      </div>
                      <p className="text-[11px] text-purple-300 leading-normal">
                        Menyesuaikan penulisan nama belanja ini di <strong>seluruh bulan</strong>{' '}
                        pada BKU Umum, BKU Tunai, BKU Pajak, dan Daftar Bahan.
                      </p>
                    </div>
                  </label>

                  {/* Opsi B: Hanya Bulan Tertentu */}
                  <label
                    className={`flex items-start space-x-3 p-3 rounded-xl border cursor-pointer transition ${
                      renameScope === 'specific_month'
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : 'bg-[#180526] border-purple-800/60 text-purple-200 hover:border-purple-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="renameScope"
                      checked={renameScope === 'specific_month'}
                      onChange={() => setRenameScope('specific_month')}
                      className="mt-1 accent-sky-400"
                    />
                    <div className="space-y-1 text-xs flex-1">
                      <div className="font-bold flex items-center space-x-1.5 text-sky-300">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Hanya Bulan Tertentu</span>
                      </div>
                      <p className="text-[11px] text-purple-300 leading-normal">
                        Hanya mengubah nama belanja pada transaksi di bulan yang dipilih.
                      </p>

                      {renameScope === 'specific_month' && (
                        <div className="pt-2">
                          <label className="block text-[11px] font-semibold text-sky-200 mb-1">
                            Pilih Bulan Transaksi:
                          </label>
                          <select
                            value={renameMonthKey}
                            onChange={(e) => setRenameMonthKey(e.target.value)}
                            className="w-full bg-[#11021b] border border-sky-400 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                          >
                            {renameAvailableMonths.map((mKey) => (
                              <option key={mKey} value={mKey}>
                                {formatMonthName(mKey)} ({mKey})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </label>
                </div>
              </div>

              {/* Pratinjau Transaksi Terkena Dampak */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-purple-300">
                  <span className="font-semibold text-purple-200">
                    Pratinjau Transaksi Terkena Dampak (
                    {renameScope === 'specific_month'
                      ? renameAffectedTransactions.filter((t) => t.monthKey === renameMonthKey)
                          .length
                      : renameAffectedTransactions.length}{' '}
                    Transaksi):
                  </span>
                  <span className="text-[11px] text-sky-300">
                    {renameScope === 'specific_month'
                      ? `Filter: ${formatMonthName(renameMonthKey)}`
                      : 'Semua Bulan'}
                  </span>
                </div>

                <div className="max-h-40 overflow-y-auto rounded-lg border border-purple-800/50 bg-[#160424]">
                  {renameAffectedTransactions.length === 0 ? (
                    <div className="p-4 text-center text-purple-400 italic text-xs">
                      {renameModalItem.id.startsWith('custom-')
                        ? 'Item ini ditambahkan secara manual — penyesuaian nama akan diterapkan pada daftar bahan.'
                        : 'Tidak ditemukan transaksi belanja material terkait di BKU/Kas Tunai.'}
                    </div>
                  ) : (
                    <table className="w-full text-left text-[11px] divide-y divide-purple-900/60">
                      <thead className="bg-[#12021d] text-purple-300 font-semibold sticky top-0">
                        <tr>
                          <th className="py-1.5 px-2">No. Bukti / Tgl</th>
                          <th className="py-1.5 px-2">Nama / Uraian Lama</th>
                          <th className="py-1.5 px-2">Nama Baru</th>
                          <th className="py-1.5 px-2 text-center">Qty</th>
                          <th className="py-1.5 px-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-purple-900/40">
                        {renameAffectedTransactions.map((tx, idx) => {
                          const isIncluded =
                            renameScope === 'all' || tx.monthKey === renameMonthKey;
                          return (
                            <tr
                              key={`${tx.txId}-${idx}`}
                              className={`transition ${
                                isIncluded
                                  ? 'bg-sky-500/5 text-purple-100 font-medium'
                                  : 'opacity-40 text-purple-400 bg-transparent'
                              }`}
                            >
                              <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                                <div className="text-white font-bold">{tx.nomorBukti}</div>
                                <div className="text-[10px] text-purple-400">{tx.tanggal}</div>
                              </td>
                              <td className="py-1.5 px-2">
                                <div className="font-semibold text-purple-200">{tx.oldNama}</div>
                                <div className="truncate max-w-[180px] text-[10px] text-purple-400">
                                  {tx.uraian}
                                </div>
                              </td>
                              <td className="py-1.5 px-2">
                                <div className="font-bold text-sky-300 flex items-center gap-1">
                                  <ArrowRight className="w-3 h-3 shrink-0 text-sky-400" />
                                  <span>{renameNewNama.trim() || '-'}</span>
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-center whitespace-nowrap text-amber-300 font-semibold">
                                {tx.volume} {renameNewSatuan.trim() || tx.satuan}
                              </td>
                              <td className="py-1.5 px-2 text-center whitespace-nowrap">
                                {isIncluded ? (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-emerald-900/60 text-emerald-300 border border-emerald-500/40">
                                    Diupdate
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-purple-900/30 text-purple-400">
                                    Dilewati
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Tombol Aksi */}
              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-purple-800/60">
                <button
                  type="button"
                  onClick={() => setRenameModalItem(null)}
                  className="px-4 py-2 rounded-lg bg-purple-900/50 hover:bg-purple-800/60 text-purple-300 font-medium transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-bold shadow-lg flex items-center space-x-2 transition active:scale-95 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-white" />
                  <span>Terapkan Perubahan Nama</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
