import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  X,
  Check,
  Search,
  Building2,
  ShieldCheck,
  Download,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  RotateCw,
  AlertCircle,
} from 'lucide-react';
import { useLpjStore } from '../store/lpjStore';
import {
  buildBatchDinasCleanupProposals,
  buildProposalForLegacyTransaction,
  LegacyNominalMode,
  LegacyTransactionCleanupProposal,
} from '../utils/dinasTemplateUtils';
import { formatRupiah } from '../utils/terbilang';
import { extractMonthAndYear } from '../utils/dateUtils';
import { createBackupPayload, downloadBackupJson } from '../utils/backupStorage';
import { buildMonthlyDinasBooks } from '../utils/dinasBooksBuilder';

type FilterTab =
  | 'NEEDS_CLEANUP'
  | 'TAX_MISMATCH'
  | 'MISSING_TOKO'
  | 'HAS_SUBITEMS'
  | 'ALREADY_DINAS'
  | 'ALL';

const PAGE_SIZE = 50;

export const RapikanTransaksiModal: React.FC = () => {
  const {
    isRapikanModalOpen,
    closeRapikanModal,
    profile,
    transactions,
    pajakRows,
    bangunanList,
    absenTukangList,
    customBahanList,
    undoSnapshots,
    redoSnapshots,
    applyBatchDinasCleanup,
    undoLastStep,
    redoLastStep,
    openRestoreModal,
    showToast,
  } = useLpjStore();

  const [filterTab, setFilterTab] = useState<FilterTab>('NEEDS_CLEANUP');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [bulkToko, setBulkToko] = useState<string>('');
  const [nominalMode, setNominalMode] = useState<LegacyNominalMode>('BRUTO_SUDAH_TERMASUK');
  const [updatePengeluaranWithTax, setUpdatePengeluaranWithTax] = useState<boolean>(false);
  const [updateLinkedTaxRows, setUpdateLinkedTaxRows] = useState<boolean>(true);

  // Edits per txId: overridePenerima, overrideUraian, checked
  const [tokoOverrides, setTokoOverrides] = useState<Record<string, string>>({});
  const [uraianOverrides, setUraianOverrides] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const txMap = useMemo(() => new Map(transactions.map((t) => [t.id, t])), [transactions]);

  // Hitung proposal awal saat modal dibuka atau mode hitung berubah
  const baseProposals = useMemo(() => {
    if (!isRapikanModalOpen) return [];
    return buildBatchDinasCleanupProposals(transactions, pajakRows, nominalMode);
  }, [isRapikanModalOpen, transactions, pajakRows, nominalMode]);

  // Reset state saat modal baru dibuka
  useEffect(() => {
    if (!isRapikanModalOpen) return;
    setTokoOverrides({});
    setUraianOverrides({});
    setSearchQuery('');
    setSelectedMonth('ALL');
    setBulkToko('');
    setCurrentPage(1);

    const initialChecked = new Set<string>();
    baseProposals.forEach((p) => {
      if (
        (p.needsCleanup &&
          (p.proposedUraian.trim() !== p.oldUraian.trim() || p.proposedNominal !== p.nominal)) ||
        p.hasTaxMismatch
      ) {
        initialChecked.add(p.txId);
      }
    });
    setSelectedIds(initialChecked);
    setFilterTab(initialChecked.size > 0 ? 'NEEDS_CLEANUP' : 'ALL');
  }, [isRapikanModalOpen, baseProposals]);

  // Gabungkan baseProposals dengan editan user
  const liveProposals: LegacyTransactionCleanupProposal[] = useMemo(() => {
    return baseProposals.map((base) => {
      const hasTokoOverride = Object.prototype.hasOwnProperty.call(tokoOverrides, base.txId);
      const hasUraianOverride = Object.prototype.hasOwnProperty.call(uraianOverrides, base.txId);
      if (!hasTokoOverride && !hasUraianOverride) {
        return base;
      }

      const tx = txMap.get(base.txId);
      if (!tx) return base;

      const recomputed = hasTokoOverride
        ? buildProposalForLegacyTransaction(tx, pajakRows, tokoOverrides[base.txId], nominalMode)
        : base;

      return {
        ...recomputed,
        proposedUraian: hasUraianOverride ? uraianOverrides[base.txId] : recomputed.proposedUraian,
      };
    });
  }, [baseProposals, tokoOverrides, uraianOverrides, txMap, pajakRows, nominalMode]);

  // Daftar bulan unik untuk dropdown filter
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    liveProposals.forEach((p) => {
      const my = extractMonthAndYear(p.tanggal);
      if (my) set.add(`${my.month} ${my.year}`);
    });
    return Array.from(set);
  }, [liveProposals]);

  // Daftar nama toko unik untuk autocomplete
  const knownTokoList = useMemo(() => {
    const set = new Set<string>();
    liveProposals.forEach((p) => {
      if (p.proposedPenerima && p.proposedPenerima.trim()) {
        set.add(p.proposedPenerima.trim());
      }
      if (p.oldPenerima && p.oldPenerima.trim()) {
        set.add(p.oldPenerima.trim());
      }
    });
    (Object.values(tokoOverrides) as string[]).forEach((t) => {
      if (t && t.trim()) set.add(t.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id-ID'));
  }, [liveProposals, tokoOverrides]);

  // Statistik ringkas
  const stats = useMemo(() => {
    let needsCleanup = 0;
    let taxMismatch = 0;
    let missingToko = 0;
    let hasSubItems = 0;
    let alreadyDinas = 0;
    liveProposals.forEach((p) => {
      if (p.needsCleanup) needsCleanup++;
      if (p.hasTaxMismatch) taxMismatch++;
      if (p.missingToko) missingToko++;
      if (p.hasSubItems) hasSubItems++;
      if (p.detectedCategory === 'SUDAH_DINAS' && !p.hasTaxMismatch) alreadyDinas++;
    });
    return {
      total: liveProposals.length,
      needsCleanup,
      taxMismatch,
      missingToko,
      hasSubItems,
      alreadyDinas,
    };
  }, [liveProposals]);

  // Baris terfilter
  const filteredProposals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveProposals.filter((p) => {
      if (filterTab === 'NEEDS_CLEANUP' && !p.needsCleanup && !p.hasTaxMismatch) return false;
      if (filterTab === 'TAX_MISMATCH' && !p.hasTaxMismatch) return false;
      if (filterTab === 'MISSING_TOKO' && !p.missingToko) return false;
      if (filterTab === 'HAS_SUBITEMS' && !p.hasSubItems) return false;
      if (filterTab === 'ALREADY_DINAS' && (p.detectedCategory !== 'SUDAH_DINAS' || p.hasTaxMismatch))
        return false;

      if (selectedMonth !== 'ALL') {
        const my = extractMonthAndYear(p.tanggal);
        const label = my ? `${my.month} ${my.year}` : '';
        if (label !== selectedMonth) return false;
      }

      if (q) {
        const hay = `${p.nomorBukti} ${p.tanggal} ${p.oldUraian} ${p.proposedUraian} ${p.proposedPenerima} ${p.subItemsSummary} ${p.taxMismatchSummary} ${p.nominal} ${p.proposedNominal}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [liveProposals, filterTab, selectedMonth, searchQuery]);

  // Reset ke halaman 1 jika filter berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [filterTab, selectedMonth, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredProposals.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProposals.slice(start, start + PAGE_SIZE);
  }, [filteredProposals, safePage]);

  // Hitung jumlah baris terpilih yang benar-benar mengalami perubahan (termasuk penyelarasan pajak terkait)
  const readyUpdates = useMemo(() => {
    const applyNominal = nominalMode === 'DPP_TAMBAH_PAJAK' && updatePengeluaranWithTax;
    return liveProposals
      .filter((p) => selectedIds.has(p.txId))
      .filter(
        (p) =>
          p.proposedUraian.trim() !== p.oldUraian.trim() ||
          p.proposedPenerima.trim() !== p.oldPenerima.trim() ||
          (applyNominal && p.proposedNominal !== p.nominal) ||
          (updateLinkedTaxRows && p.hasTaxMismatch)
      )
      .map((p) => ({
        id: p.txId,
        uraian: p.proposedUraian.trim() || p.oldUraian,
        penerima: p.proposedPenerima.trim(),
        pengeluaran: applyNominal && p.proposedNominal !== p.nominal ? p.proposedNominal : undefined,
      }));
  }, [liveProposals, selectedIds, nominalMode, updatePengeluaranWithTax, updateLinkedTaxRows]);

  const saldoImpactPreview = useMemo(() => {
    if (!isRapikanModalOpen) {
      return { currentSaldo: 0, addedPengeluaran: 0, estimatedSaldo: 0 };
    }
    const books = buildMonthlyDinasBooks(transactions, pajakRows, profile);
    const currentSaldo = books.length > 0 ? books[books.length - 1].saldoAkhirBku : 0;
    let addedPengeluaran = 0;
    readyUpdates.forEach((u) => {
      if (u.pengeluaran !== undefined) {
        const orig = txMap.get(u.id);
        if (orig) {
          addedPengeluaran += u.pengeluaran - (orig.pengeluaran || 0);
        }
      }
    });
    return {
      currentSaldo,
      addedPengeluaran,
      estimatedSaldo: currentSaldo - addedPengeluaran,
    };
  }, [isRapikanModalOpen, transactions, pajakRows, profile, readyUpdates, txMap]);

  const handleTokoChange = (txId: string, val: string) => {
    setTokoOverrides((prev) => ({ ...prev, [txId]: val }));
    // Hapus override manual uraian agar mengikuti format Dinas dengan nama toko terbaru
    setUraianOverrides((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, txId)) return prev;
      const next = { ...prev };
      delete next[txId];
      return next;
    });
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.add(txId);
      return next;
    });
  };

  const handleUraianChange = (txId: string, val: string) => {
    setUraianOverrides((prev) => ({ ...prev, [txId]: val }));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.add(txId);
      return next;
    });
  };

  const toggleSelectRow = (txId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(txId)) next.delete(txId);
      else next.add(txId);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredProposals.forEach((p) => next.add(p.txId));
      return next;
    });
  };

  const handleClearFilteredSelection = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredProposals.forEach((p) => next.delete(p.txId));
      return next;
    });
  };

  const handleApplyBulkToko = () => {
    const cleanToko = bulkToko.trim();
    if (!cleanToko) {
      showToast({
        type: 'warning',
        title: 'Nama Toko Masih Kosong',
        message: 'Ketik atau pilih nama toko terlebih dahulu untuk diisi ke baris yang dicentang.',
      });
      return;
    }

    const targetIds = filteredProposals
      .filter((p) => selectedIds.has(p.txId))
      .map((p) => p.txId);

    if (targetIds.length === 0) {
      showToast({
        type: 'warning',
        title: 'Belum Ada Baris Tercentang',
        message: 'Centang minimal 1 baris transaksi pada tabel sebelum menerapkan nama toko massal.',
      });
      return;
    }

    setTokoOverrides((prev) => {
      const next = { ...prev };
      targetIds.forEach((id) => {
        next[id] = cleanToko;
      });
      return next;
    });

    setUraianOverrides((prev) => {
      const next = { ...prev };
      targetIds.forEach((id) => {
        delete next[id];
      });
      return next;
    });

    showToast({
      type: 'success',
      title: 'Nama Toko Diterapkan',
      message: `"${cleanToko}" otomatis masuk ke ${targetIds.length} baris terpilih beserta uraian Format Dinas-nya.`,
    });
  };

  const handleQuickBackup = () => {
    const payload = createBackupPayload({
      profile,
      transactions,
      pajakRows,
      bangunanList,
      absenTukangList,
      customBahanList,
    });
    const filename = downloadBackupJson(payload);
    showToast({
      type: 'success',
      title: 'Backup Berhasil Diunduh',
      message: `Cadangan data tersimpan sebagai ${filename}. Sekarang aman untuk merapikan transaksi.`,
    });
  };

  const handleRestoreLatestSnapshot = () => {
    undoLastStep();
  };

  const handleApplyCleanup = () => {
    if (readyUpdates.length === 0) {
      showToast({
        type: 'info',
        title: 'Tidak Ada Perubahan',
        message: 'Belum ada baris dengan perubahan uraian, nominal, atau nama toko yang dicentang.',
      });
      return;
    }

    applyBatchDinasCleanup(readyUpdates, { updateLinkedTaxRows });
    const withNominalCount = readyUpdates.filter((u) => u.pengeluaran !== undefined).length;
    showToast({
      type: 'success',
      title: 'Transaksi Lama Berhasil Dirapikan',
      message:
        withNominalCount > 0
          ? `${readyUpdates.length} transaksi diperbarui (termasuk ${withNominalCount} nominal pengeluaran BKU = DPP + pajak terkait). Titik Restore otomatis tersimpan.`
          : `${readyUpdates.length} transaksi telah diperbarui ke Format Dinas 2026. Titik Restore otomatis tersimpan.`,
    });
  };

  if (!isRapikanModalOpen) return null;

  const latestSnap = undoSnapshots[0];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-3xl max-w-6xl w-full max-h-[94vh] flex flex-col shadow-2xl border-2 border-amber-400 overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5 bg-gradient-to-r from-[#1b052b] via-[#28083e] to-[#1b052b] text-white border-b-2 border-amber-400 shrink-0">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-amber-400 text-purple-950 rounded-2xl shadow-md shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-wide text-white">
                Rapikan Transaksi &amp; Pajak ke Format Dinas 2026
              </h2>
              <p className="text-xs text-purple-200 mt-0.5">
                Selain merapikan uraian BKU &amp; nama toko tanpa mengubah nominal uang Anda, fitur ini juga{' '}
                <strong>menyelaraskan uraian dan tarif pajak belum setor di Buku Pajak</strong> agar cocok dengan belanjanya.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreLatestSnapshot}
              className={`inline-flex items-center gap-1.5 text-xs font-black px-3 py-2 rounded-xl shadow-sm transition cursor-pointer ${
                latestSnap
                  ? 'bg-sky-400 hover:bg-sky-300 text-purple-950'
                  : 'bg-purple-900/70 hover:bg-purple-800 text-sky-200 border border-sky-700/60'
              }`}
              title={
                latestSnap
                  ? `Undo / Kembali ke: ${latestSnap.label}`
                  : 'Undo / Kembali ke kegiatan sebelumnya'
              }
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                Restore{undoSnapshots && undoSnapshots.length > 0 ? ` (${undoSnapshots.length})` : ''}
              </span>
            </button>
            {redoSnapshots && redoSnapshots.length > 0 && (
              <button
                type="button"
                onClick={() => redoLastStep()}
                className="inline-flex items-center gap-1 bg-indigo-400 hover:bg-indigo-300 text-purple-950 text-xs font-black px-3 py-2 rounded-xl shadow-sm transition cursor-pointer"
                title={`Maju / Redo (${redoSnapshots.length} langkah)`}
              >
                <RotateCw className="w-4 h-4" />
                <span>Redo ({redoSnapshots.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                closeRapikanModal();
                openRestoreModal();
              }}
              className="inline-flex items-center gap-1.5 bg-purple-900/80 hover:bg-purple-800 text-amber-200 border border-amber-400/30 text-xs font-bold px-3 py-2 rounded-xl shadow-sm transition cursor-pointer"
              title="Buka riwayat lengkap atau unggah file backup JSON"
            >
              <span>Riwayat &amp; File Backup</span>
            </button>
            <button
              type="button"
              onClick={handleQuickBackup}
              className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black px-3 py-2 rounded-xl shadow-sm transition cursor-pointer"
              title="Simpan cadangan data saat ini ke file JSON sebelum menerapkan perubahan"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Backup JSON</span>
            </button>
            <button
              type="button"
              onClick={closeRapikanModal}
              className="p-2 text-purple-200 hover:text-white hover:bg-purple-800/60 rounded-xl transition cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary Stats, Mode Hitung & Filters */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3 shrink-0">
          {/* Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white border border-slate-200 rounded-xl px-3 py-2">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Total Transaksi</div>
              <div className="text-lg font-black text-slate-900 font-mono">{stats.total}</div>
            </div>
            <div className="bg-amber-50 border border-amber-300 rounded-xl px-3 py-2">
              <div className="text-[11px] font-bold text-amber-900 uppercase">Perlu Dirapikan</div>
              <div className="text-lg font-black text-amber-950 font-mono">{stats.needsCleanup}</div>
            </div>
            <div className="bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              <div className="text-[11px] font-bold text-rose-800 uppercase">Toko Belum Diisi</div>
              <div className="text-lg font-black text-rose-900 font-mono">{stats.missingToko}</div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
              <div className="text-[11px] font-bold text-emerald-800 uppercase">Sudah Format Dinas</div>
              <div className="text-lg font-black text-emerald-900 font-mono">{stats.alreadyDinas}</div>
            </div>
          </div>

          {/* Mode Hitung Belanja Lama */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2">
              <div className="text-xs font-bold text-amber-950">
                Pilihan Nominal Pengeluaran BKU:
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setNominalMode('BRUTO_SUDAH_TERMASUK');
                    setUpdatePengeluaranWithTax(false);
                  }}
                  className={`px-3 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                    nominalMode === 'BRUTO_SUDAH_TERMASUK'
                      ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-100'
                  }`}
                >
                  Aman: Jangan Ubah Nominal Uang (Hanya Rapikan Teks &amp; Toko)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNominalMode('DPP_TAMBAH_PAJAK');
                    setUpdatePengeluaranWithTax(true);
                  }}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                    nominalMode === 'DPP_TAMBAH_PAJAK'
                      ? 'bg-purple-950 text-amber-300 border-purple-950 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-100'
                  }`}
                >
                  Mode Lanjutan: Harga Lama = DPP (+11% / +10% ke Pengeluaran)
                </button>
              </div>
            </div>

            {saldoImpactPreview.addedPengeluaran !== 0 && (
              <div
                className={`rounded-xl px-3.5 py-2 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  saldoImpactPreview.estimatedSaldo < 0
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-sky-50 border-sky-300 text-sky-950'
                }`}
              >
                <div>
                  <span className="font-black">
                    {saldoImpactPreview.estimatedSaldo < 0
                      ? 'Peringatan Saldo Minus: '
                      : 'Perkiraan Dampak Saldo BKU: '}
                  </span>
                  <span>
                    Menambah pengeluaran sebesar{' '}
                    <strong className="font-mono">
                      +{formatRupiah(saldoImpactPreview.addedPengeluaran)}
                    </strong>{' '}
                    akan mengubah Saldo Akhir BKU dari{' '}
                    <strong className="font-mono">
                      {formatRupiah(saldoImpactPreview.currentSaldo)}
                    </strong>{' '}
                    menjadi{' '}
                    <strong className="font-mono">
                      {formatRupiah(saldoImpactPreview.estimatedSaldo)}
                    </strong>
                    .
                  </span>
                </div>
                {saldoImpactPreview.estimatedSaldo < 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setNominalMode('BRUTO_SUDAH_TERMASUK');
                      setUpdatePengeluaranWithTax(false);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-black cursor-pointer shrink-0"
                  >
                    Pakai Mode Aman (Jangan Ubah Nominal)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Filter Tabs + Month + Search */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'NEEDS_CLEANUP' as FilterTab, label: `Perlu Dirapikan (${stats.needsCleanup})` },
                { id: 'TAX_MISMATCH' as FilterTab, label: `Pajak Tidak Sesuai (${stats.taxMismatch})` },
                { id: 'MISSING_TOKO' as FilterTab, label: `Toko Kosong (${stats.missingToko})` },
                { id: 'HAS_SUBITEMS' as FilterTab, label: `Punya Rincian Nota (${stats.hasSubItems})` },
                { id: 'ALREADY_DINAS' as FilterTab, label: `Sudah Dinas (${stats.alreadyDinas})` },
                { id: 'ALL' as FilterTab, label: `Semua (${stats.total})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    filterTab === tab.id
                      ? 'bg-purple-950 text-amber-300 border-purple-950 shadow-xs'
                      : tab.id === 'TAX_MISMATCH' && stats.taxMismatch > 0
                      ? 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-purple-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="text-xs font-bold border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800"
              >
                <option value="ALL">Semua Bulan</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari uraian / no bukti / toko..."
                  className="text-xs font-semibold border border-slate-300 rounded-xl pl-8 pr-3 py-2 bg-white text-slate-900 w-56 focus:border-amber-500 focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Bulk Fill Toko Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-purple-50 border border-purple-200 rounded-xl p-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <Building2 className="w-4 h-4 text-purple-900 shrink-0" />
              <span className="text-xs font-bold text-purple-950">Isi Toko Massal:</span>
              <input
                type="text"
                list="rapikan-penerima-list"
                value={bulkToko}
                onChange={(e) => setBulkToko(e.target.value)}
                placeholder="Misal: TB Maju Jaya"
                className="text-xs font-bold border border-purple-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-900 w-48 sm:w-56"
              />
              <button
                type="button"
                onClick={handleApplyBulkToko}
                className="px-3 py-1.5 rounded-lg bg-purple-950 hover:bg-purple-900 text-amber-300 text-xs font-black transition cursor-pointer"
              >
                Terapkan ke Baris Tercentang
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-100 text-purple-950 border border-purple-300 text-[11px] font-bold cursor-pointer"
              >
                Centang Semua Filter ({filteredProposals.length})
              </button>
              <button
                type="button"
                onClick={handleClearFilteredSelection}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-slate-700 border border-slate-300 text-[11px] font-bold cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Lepas Centang</span>
              </button>
            </div>
          </div>
        </div>

        {/* Autocomplete list for all Toko / Penerima */}
        <datalist id="rapikan-penerima-list">
          {knownTokoList.map((toko) => (
            <option key={toko} value={toko} />
          ))}
        </datalist>

        {/* Scrollable Table Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-white">
          {filteredProposals.length === 0 ? (
            <div className="py-12 text-center text-slate-500 space-y-2">
              <AlertCircle className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                Tidak ada transaksi pada filter ini.
              </p>
              <p className="text-xs text-slate-500">
                Coba ganti tab filter ke &ldquo;Semua&rdquo; atau kosongkan kotak pencarian.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-black uppercase text-[10.5px]">
                    <th className="p-2.5 w-10 text-center">Pilih</th>
                    <th className="p-2.5 w-44">Bukti &amp; Nilai</th>
                    <th className="p-2.5 min-w-[210px]">Uraian Lama &amp; Rincian</th>
                    <th className="p-2.5 w-44">Nama Toko / Penerima</th>
                    <th className="p-2.5 min-w-[280px]">Hasil Uraian Format Dinas (Bisa Diedit)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pageItems.map((row) => {
                    const isChecked = selectedIds.has(row.txId);
                    const applyNominal =
                      nominalMode === 'DPP_TAMBAH_PAJAK' &&
                      updatePengeluaranWithTax &&
                      row.proposedNominal !== row.nominal;
                    const hasTextOrNominalDiff =
                      row.proposedUraian.trim() !== row.oldUraian.trim() ||
                      row.proposedPenerima.trim() !== row.oldPenerima.trim() ||
                      applyNominal;
                    const hasDiff = hasTextOrNominalDiff || (updateLinkedTaxRows && row.hasTaxMismatch);

                    return (
                      <tr
                        key={row.txId}
                        className={`align-top transition ${
                          isChecked ? 'bg-amber-50/40' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="p-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectRow(row.txId)}
                            className="w-4 h-4 accent-purple-900 cursor-pointer mt-1"
                          />
                        </td>

                        <td className="p-2.5 space-y-1">
                          <div className="font-mono font-bold text-purple-950">
                            {row.nomorBukti || '-'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-medium">
                            {row.tanggal}
                          </div>
                          <div className="font-mono font-black text-slate-900">
                            {formatRupiah(row.nominal)}
                          </div>
                          {applyNominal && (
                            <div className="bg-emerald-50 border border-emerald-300 rounded-lg px-2 py-1 space-y-0.5">
                              <div className="text-[10.5px] font-black text-emerald-900 font-mono">
                                → {formatRupiah(row.proposedNominal)}
                              </div>
                              <div className="text-[9.5px] font-semibold text-emerald-800 leading-tight">
                                DPP {formatRupiah(row.proposedDpp)} + Pajak{' '}
                                {formatRupiah(row.taxAddedToPengeluaran)}
                              </div>
                            </div>
                          )}
                          {row.isOldDppShrinkArtifact && (
                            <span className="inline-block text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                              Pulihkan DPP 100/111
                            </span>
                          )}
                          <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                            {row.metode}
                          </span>
                        </td>

                        <td className="p-2.5 space-y-1.5">
                          <div className="text-slate-700 font-medium leading-snug">
                            {row.oldUraian || <span className="italic text-slate-400">(kosong)</span>}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                row.detectedCategory === 'SUDAH_DINAS' && !row.hasTaxMismatch
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-purple-50 text-purple-900 border-purple-200'
                              }`}
                            >
                              {row.categoryLabel}
                            </span>
                            {row.linkedPajakCount > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                                {row.linkedPajakCount} baris pajak
                              </span>
                            )}
                          </div>
                          {row.hasTaxMismatch && (
                            <div className="text-[10.5px] text-rose-900 bg-rose-50 border border-rose-300 rounded-lg px-2 py-1 leading-snug">
                              <strong>Pajak Tidak Sesuai:</strong> {row.taxMismatchSummary}
                            </div>
                          )}
                          {row.hasSubItems && (
                            <div className="text-[10.5px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1 leading-snug">
                              <strong>Rincian Nota:</strong> {row.subItemsSummary}
                            </div>
                          )}
                        </td>

                        <td className="p-2.5">
                          <input
                            type="text"
                            list="rapikan-penerima-list"
                            value={row.proposedPenerima}
                            onChange={(e) => handleTokoChange(row.txId, e.target.value)}
                            placeholder={
                              row.missingToko ? 'Ketik nama toko / penerima...' : 'Opsional'
                            }
                            className={`w-full text-xs font-bold rounded-lg px-2.5 py-1.5 border focus:outline-hidden ${
                              row.missingToko
                                ? 'border-rose-300 bg-rose-50/70 text-slate-900 focus:border-amber-500'
                                : 'border-slate-300 bg-white text-slate-900 focus:border-amber-500'
                            }`}
                          />
                          {row.missingToko && (
                            <div className="text-[10px] text-rose-700 font-semibold mt-1">
                              Toko/penerima belum ada — isi jika diketahui
                            </div>
                          )}
                        </td>

                        <td className="p-2.5 space-y-1">
                          <textarea
                            rows={2}
                            value={row.proposedUraian}
                            onChange={(e) => handleUraianChange(row.txId, e.target.value)}
                            className={`w-full text-xs font-bold rounded-lg px-2.5 py-1.5 border leading-snug focus:outline-hidden ${
                              hasDiff
                                ? 'border-amber-400 bg-amber-50/50 text-slate-950 focus:border-purple-700'
                                : 'border-slate-200 bg-slate-50 text-slate-700 focus:border-purple-700'
                            }`}
                          />
                          <div className="flex items-center justify-between text-[10px]">
                            <span
                              className={`font-bold ${
                                hasDiff ? 'text-amber-700' : 'text-slate-400'
                              }`}
                            >
                              {row.hasTaxMismatch && updateLinkedTaxRows && !hasTextOrNominalDiff
                                ? '✓ Siap selaraskan uraian & tarif pajak sesuai belanja'
                                : hasDiff
                                ? '✓ Siap diperbarui'
                                : 'Tidak ada perubahan teks'}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination + Apply Footer */}
        <div className="p-3.5 sm:p-4 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2 py-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1 text-slate-700 disabled:opacity-40 cursor-pointer"
                  aria-label="Halaman Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-slate-800 px-1">
                  Hal {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1 text-slate-700 disabled:opacity-40 cursor-pointer"
                  aria-label="Halaman Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex flex-col gap-1">
              {nominalMode === 'DPP_TAMBAH_PAJAK' && (
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updatePengeluaranWithTax}
                    onChange={(e) => setUpdatePengeluaranWithTax(e.target.checked)}
                    className="w-4 h-4 accent-purple-900 rounded"
                  />
                  <span>Perbarui pengeluaran BKU menjadi DPP + PPN 11% / PBJT 10%</span>
                </label>
              )}
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateLinkedTaxRows}
                  onChange={(e) => setUpdateLinkedTaxRows(e.target.checked)}
                  className="w-4 h-4 accent-purple-900 rounded"
                />
                <span>
                  Sekaligus rapikan &amp; selaraskan uraian serta tarif pajak di Buku Pajak sesuai belanja
                </span>
              </label>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Auto-Snapshot Restore aktif</span>
            </div>

            <button
              type="button"
              onClick={closeRapikanModal}
              className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl cursor-pointer"
            >
              Batal
            </button>

            <button
              type="button"
              onClick={handleApplyCleanup}
              disabled={readyUpdates.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-black bg-purple-950 hover:bg-purple-900 disabled:opacity-50 text-amber-300 rounded-xl shadow-md transition cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Terapkan ke {readyUpdates.length} Transaksi</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

