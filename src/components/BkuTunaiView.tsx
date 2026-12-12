import React, { useMemo, useState } from 'react';
import {
  Printer,
  FileSpreadsheet,
  Pencil,
  Trash2,
  Receipt,
  ArrowUp,
  ArrowDown,
  ArrowLeftRight,
  Eye,
  EyeOff,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Sparkles,
  RotateCcw,
  RotateCw,
  PlusCircle,
  Calendar,
  Hash,
} from 'lucide-react';
import { useLpjStore } from '../store/lpjStore';
import { buildMonthlyDinasBooks } from '../utils/dinasBooksBuilder';
import { formatRupiah } from '../utils/terbilang';
import { exportLpjToExcel } from '../utils/excelExport';
import { triggerPrint } from '../utils/printHelper';
import { TransactionSelectionBar } from './TransactionSelectionBar';
import { Transaction } from '../types';
import { BkuSearchBar, HighlightMatch, SearchActiveBanner } from './BkuSearchBar';
import { matchesTransaction } from '../utils/searchHelpers';

export const BkuTunaiView: React.FC = () => {
  const {
    profile,
    transactions,
    pajakRows,
    openTransactionModal,
    openProfileModal,
    openNotaModal,
    deleteTransaction,
    setSelectedTransactionForKwitansi,
    setActiveTab,
    openSwapRenumberModal,
    openRapikanModal,
    undoLastStep,
    redoLastStep,
    undoSnapshots,
    redoSnapshots,
    swapTransactionNomorBukti,
    showToast,
  } = useLpjStore();

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('ALL');
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showSubDetails, setShowSubDetails] = useState<boolean>(false);
  const [printWithSubDetails, setPrintWithSubDetails] = useState<boolean>(true);
  const [expandedTxIds, setExpandedTxIds] = useState<Set<string>>(new Set());
  const [showHeaderPanel, setShowHeaderPanel] = useState<boolean>(true);

  const toggleExpandTx = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedTxIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const monthlyDinasBooks = useMemo(
    () => buildMonthlyDinasBooks(transactions, pajakRows, profile),
    [transactions, pajakRows, profile]
  );

  const totalMatches = useMemo(() => {
    if (!searchQuery.trim()) return 0;
    const q = searchQuery.toLowerCase().trim();
    let count = 0;
    for (const group of monthlyDinasBooks) {
      for (const r of group.tunaiRows) {
        if (
          !r.isInitial &&
          (r.uraian.toLowerCase().includes(q) ||
            r.nomorBukti.toLowerCase().includes(q) ||
            r.tanggal.includes(q) ||
            r.tanggalFull.includes(q) ||
            (r.transaction && matchesTransaction(r.transaction, q)))
        ) {
          count++;
        }
      }
    }
    return count;
  }, [monthlyDinasBooks, searchQuery]);

  const groupsToRender = useMemo(() => {
    if (selectedMonthKey === 'ALL') {
      return monthlyDinasBooks;
    }
    const filtered = monthlyDinasBooks.filter((g) => g.monthKey === selectedMonthKey);
    return filtered.length > 0 ? filtered : monthlyDinasBooks;
  }, [monthlyDinasBooks, selectedMonthKey]);

  const handlePrint = () => {
    triggerPrint('Buku Pembantu Kas Tunai');
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Action Header Ribbon */}
      {!showHeaderPanel ? (
        <div className="flex items-center justify-between bg-[#220738] px-4 py-2.5 rounded-2xl border border-amber-400/30 text-white shadow-md print:hidden">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400"></span>
            Buku Pembantu Kas Tunai — Format Dinas 2026
          </h2>
          <button
            type="button"
            onClick={() => setShowHeaderPanel(true)}
            className="p-2 rounded-xl bg-purple-900/80 hover:bg-purple-800 text-amber-300 border border-amber-400/30 transition active:scale-95 cursor-pointer"
            title="Tampilkan panel kontrol"
            aria-label="Tampilkan panel kontrol"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="bg-[#220738] p-4 rounded-2xl border border-amber-400/30 text-white shadow-lg space-y-3 print:hidden">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                  <span>Buku Pembantu Kas Tunai — Format Dinas 2026</span>
                </h2>
                <span className="bg-amber-400 text-purple-950 text-[11px] font-black px-2 py-0.5 rounded-md shadow-xs">
                  Termasuk Pajak Kas Tunai + Nota
                </span>
              </div>
              <p className="text-xs text-purple-200/90 mt-1">
                Mencatat penerimaan tarik tunai (CEK), belanja kas tunai, upah tukang, serta pungutan &amp; setoran pajak kas tunai. Sinkron 100% dengan Tutup Buku BKU.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHeaderPanel(false)}
              className="p-2 rounded-xl bg-purple-900/80 hover:bg-purple-800 text-amber-300 border border-amber-400/30 transition active:scale-95 cursor-pointer shrink-0"
              title="Sembunyikan panel kontrol"
              aria-label="Sembunyikan panel kontrol"
            >
              <EyeOff className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {monthlyDinasBooks.length > 1 && (
              <div className="flex items-center gap-1 bg-purple-950/80 p-1 rounded-xl border border-amber-400/30 flex-wrap">
                <button
                  onClick={() => setSelectedMonthKey('ALL')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    selectedMonthKey === 'ALL'
                      ? 'bg-amber-400 text-purple-950 shadow-sm'
                      : 'text-purple-200 hover:bg-purple-800'
                  }`}
                >
                  Semua Bulan ({monthlyDinasBooks.length})
                </button>
                {monthlyDinasBooks.map((g) => (
                  <button
                    key={g.monthKey}
                    onClick={() => setSelectedMonthKey(g.monthKey)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      selectedMonthKey === g.monthKey
                        ? 'bg-amber-400 text-purple-950 shadow-sm'
                        : 'text-purple-200 hover:bg-purple-800'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            )}

            <BkuSearchBar
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              totalMatches={totalMatches}
              onClear={() => setSearchQuery('')}
              placeholder="Cari transaksi kas tunai / rincian nota..."
            />

            <button
              onClick={openProfileModal}
              className="flex items-center space-x-1.5 bg-purple-900/80 hover:bg-purple-800 text-amber-300 border border-amber-400/30 text-xs font-bold px-3 py-2 rounded-xl transition active:scale-95 cursor-pointer"
              title="Pengaturan Identitas Sekolah, Pejabat & Bulan Laporan"
            >
              <Calendar className="w-4 h-4 text-amber-400" />
              <span>Pengaturan Profil</span>
            </button>

            <button
              onClick={() => openSwapRenumberModal()}
              className="flex items-center space-x-1.5 bg-amber-400 hover:bg-amber-300 text-purple-950 text-xs font-black px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
              title="Tukar Nomor Bukti, Sisipkan & Urutkan Kuitansi"
            >
              <Hash className="w-4 h-4 text-purple-950" />
              <span>Ganti &amp; Urutkan</span>
            </button>

            <button
              onClick={openRapikanModal}
              className="flex items-center space-x-1.5 bg-emerald-400 hover:bg-emerald-300 text-purple-950 text-xs font-black px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
              title="Rapikan uraian & nama toko ke Format Dinas 2026"
            >
              <Sparkles className="w-4 h-4 text-purple-950" />
              <span>Rapikan Format Dinas</span>
            </button>

            <button
              onClick={() => undoLastStep()}
              className={`flex items-center space-x-1.5 text-xs font-black px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer ${
                undoSnapshots && undoSnapshots.length > 0
                  ? 'bg-sky-400 hover:bg-sky-300 text-purple-950'
                  : 'bg-purple-900/70 hover:bg-purple-800 text-sky-200 border border-sky-700/60'
              }`}
              title={
                undoSnapshots && undoSnapshots.length > 0
                  ? `Undo / Kembali ke: ${undoSnapshots[0].label}`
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
                onClick={() => redoLastStep()}
                className="flex items-center space-x-1 bg-indigo-400 hover:bg-indigo-300 text-purple-950 text-xs font-black px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
                title={`Maju / Redo (${redoSnapshots.length} langkah)`}
              >
                <RotateCw className="w-4 h-4" />
                <span>Redo ({redoSnapshots.length})</span>
              </button>
            )}

            <button
              onClick={() =>
                openTransactionModal(undefined, {
                  metode: 'TUNAI',
                  jenis: 'PENGELUARAN',
                  withSubItems: true,
                })
              }
              className="flex items-center space-x-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-purple-950 text-xs font-black px-3.5 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 text-purple-950" />
              <span>+ Input Belanja</span>
            </button>

            <button
              onClick={() => setShowSubDetails((prev) => !prev)}
              className={`flex items-center space-x-1.5 text-xs font-bold px-3 py-2 rounded-xl transition cursor-pointer border ${
                showSubDetails
                  ? 'bg-amber-400 text-purple-950 border-amber-300 shadow-sm'
                  : 'bg-purple-900/80 hover:bg-purple-800 text-purple-200 border-purple-700'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              <span>{showSubDetails ? 'Tutup Rincian' : 'Lihat Semua Item'}</span>
            </button>

            <button
              onClick={() => {
                setPrintWithSubDetails((prev) => {
                  const next = !prev;
                  showToast({
                    type: 'info',
                    title: next ? 'Cetak Nota Aktif' : 'Cetak Nota Ringkas',
                    message: next
                      ? 'Rincian nota belanja tercetak di lembar Kas Tunai.'
                      : 'Rincian nota disembunyikan saat dicetak.',
                  });
                  return next;
                });
              }}
              className={`flex items-center space-x-1.5 text-xs font-bold px-3 py-2 rounded-xl transition cursor-pointer border ${
                printWithSubDetails
                  ? 'bg-emerald-400 text-emerald-950 border-emerald-300 shadow-sm'
                  : 'bg-purple-900/80 hover:bg-purple-800 text-purple-200 border-purple-700'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Cetak Nota: {printWithSubDetails ? 'AKTIF' : 'NON-AKTIF'}</span>
            </button>

            <button
              onClick={() => exportLpjToExcel(profile, transactions)}
              className="flex items-center space-x-1.5 bg-purple-900/80 hover:bg-purple-800 text-amber-300 border border-amber-400/30 text-xs font-bold px-3 py-2 rounded-xl transition active:scale-95 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-amber-400" />
              <span>Export Excel</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center space-x-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-purple-950 text-xs font-black px-3.5 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer border border-amber-300"
            >
              <Printer className="w-4 h-4 text-purple-950" />
              <span>Cetak Kas Tunai</span>
            </button>
          </div>
        </div>
      )}

      {/* Banner Filter Pencarian Aktif */}
      <SearchActiveBanner
        query={searchQuery}
        totalMatches={totalMatches}
        onClear={() => setSearchQuery('')}
        label="transaksi kas tunai"
      />

      {/* Render Each Month Sheet */}
      {groupsToRender.map((group, gIdx) => {
        const txRowsInGroup = group.tunaiRows.filter((r) => !r.isInitial && r.transaction);
        const groupTxIds = txRowsInGroup.map((r) => r.transaction!.id);
        const isAllGroupSelected =
          groupTxIds.length > 0 && groupTxIds.every((id) => selectedTxIds.includes(id));

        const toggleSelectAllGroup = () => {
          if (isAllGroupSelected) {
            setSelectedTxIds((prev) => prev.filter((id) => !groupTxIds.includes(id)));
          } else {
            setSelectedTxIds((prev) => Array.from(new Set([...prev, ...groupTxIds])));
          }
        };

        const handleToggleSelect = (id: string) => {
          setSelectedTxIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
          );
        };

        const handleMoveRowUp = (currTx: Transaction, prevTx?: Transaction) => {
          if (!prevTx) return;
          swapTransactionNomorBukti(currTx.id, prevTx.id, {
            swapPositions: true,
            swapDates: currTx.tanggal !== prevTx.tanggal,
          });
          showToast({
            type: 'success',
            title: 'Pindah Baris ke Atas',
            message: `"${currTx.uraian.slice(0, 24)}..." dipindahkan ke atas.`,
          });
        };

        const handleMoveRowDown = (currTx: Transaction, nextTx?: Transaction) => {
          if (!nextTx) return;
          swapTransactionNomorBukti(currTx.id, nextTx.id, {
            swapPositions: true,
            swapDates: currTx.tanggal !== nextTx.tanggal,
          });
          showToast({
            type: 'success',
            title: 'Pindah Baris ke Bawah',
            message: `"${currTx.uraian.slice(0, 24)}..." dipindahkan ke bawah.`,
          });
        };

        const isSearching = Boolean(searchQuery.trim());
        const rowsToDisplay = isSearching
          ? group.tunaiRows.filter((r) => {
              const q = searchQuery.toLowerCase().trim();
              return (
                !r.isInitial &&
                (r.uraian.toLowerCase().includes(q) ||
                  r.nomorBukti.toLowerCase().includes(q) ||
                  r.tanggal.includes(q) ||
                  r.tanggalFull.includes(q) ||
                  (r.transaction && matchesTransaction(r.transaction, q)))
              );
            })
          : group.tunaiRows;

        return (
          <div
            key={group.monthKey}
            className={`bg-white rounded-xl shadow-xs border border-slate-300 p-6 sm:p-8 print:p-0 print:border-none print:shadow-none print:w-full text-black sheet-paper ${
              gIdx > 0 ? 'mt-8 print:mt-0 print:break-before-page' : ''
            }`}
          >
            {/* Kop Judul Format Dinas (Sesuai tunai_1.png) */}
            <div className="text-center space-y-1 mb-5 text-black">
              <h1 className="text-base sm:text-lg font-bold uppercase tracking-wider text-black">
                BUKU PEMBANTU KAS TUNAI
              </h1>
              <p className="text-xs sm:text-sm font-bold text-black">
                Bulan {group.label}
              </p>
              <p className="text-[11px] font-semibold text-slate-700">
                {profile.namaSekolah} — Tahun Anggaran {profile.tahunAnggaran}
              </p>
            </div>

            {/* Tabel Buku Pembantu Kas Tunai 7 Kolom Format Dinas */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-black text-black font-sans">
                <thead>
                  <tr className="bg-[#ffff00] text-black font-bold text-center">
                    <th className="border border-black py-2 px-1 w-9 text-center print:hidden bg-slate-800 text-white select-none">
                      <input
                        type="checkbox"
                        title="Pilih Semua Transaksi Tunai Bulan Ini"
                        checked={isAllGroupSelected}
                        onChange={toggleSelectAllGroup}
                        className="w-4 h-4 rounded cursor-pointer align-middle accent-amber-400"
                      />
                    </th>
                    <th className="border border-black py-2.5 px-2 w-10 font-bold">No</th>
                    <th className="border border-black py-2.5 px-2 w-20 font-bold whitespace-nowrap">
                      Tanggal
                    </th>
                    <th className="border border-black py-2.5 px-3 text-center font-bold min-w-[260px]">
                      Uraian
                    </th>
                    <th className="border border-black py-2.5 px-2 w-24 font-bold whitespace-nowrap">
                      No. Bukti
                    </th>
                    <th className="border border-black py-2.5 px-2 w-32 font-bold whitespace-nowrap">
                      Penerimaan (Rp)
                    </th>
                    <th className="border border-black py-2.5 px-2 w-32 font-bold whitespace-nowrap">
                      Pengeluaran (Rp)
                    </th>
                    <th className="border border-black py-2.5 px-2 w-32 font-bold whitespace-nowrap">
                      Saldo (Rp)
                    </th>
                    <th className="border border-black py-2.5 px-1 w-28 text-center print:hidden bg-slate-800 text-white font-medium text-[11px]">
                      Aksi
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {isSearching && rowsToDisplay.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="border border-black py-8 text-center text-slate-500 italic bg-amber-50/40"
                      >
                        Tidak ada transaksi di bulan {group.label} yang cocok dengan kata kunci &quot;{searchQuery}&quot;
                      </td>
                    </tr>
                  ) : (
                    rowsToDisplay.map((row) => {
                      const tx = row.transaction;
                      const hasSub = Boolean(tx?.subItems && tx.subItems.length > 0);
                      const isSelected = Boolean(tx && selectedTxIds.includes(tx.id));
                      const txIdx = tx
                        ? txRowsInGroup.findIndex((r) => r.transaction?.id === tx.id)
                        : -1;
                      const canMoveUp = txIdx > 0;
                      const canMoveDown = txIdx >= 0 && txIdx < txRowsInGroup.length - 1;

                      return (
                        <tr
                          key={row.id}
                          className={`hover:bg-amber-50/40 text-black transition ${
                            isSelected ? 'bg-amber-100/70' : row.isInitial ? 'bg-amber-50/70' : ''
                          }`}
                        >
                          <td className="border border-black py-1.5 px-1 text-center print:hidden">
                            {tx ? (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelect(tx.id)}
                                className="w-4 h-4 rounded cursor-pointer align-middle accent-purple-800"
                              />
                            ) : (
                              <span className="text-slate-400 font-mono text-[10px]">-</span>
                            )}
                          </td>

                          <td className="border border-black py-1.5 px-2 text-center font-medium">
                            {row.isInitial || row.no === 0 ? '-' : row.no}
                          </td>

                          <td className="border border-black py-1.5 px-2 whitespace-nowrap font-mono text-center">
                            <HighlightMatch text={row.tanggal} query={searchQuery} />
                          </td>

                          <td className="border border-black py-1.5 px-3 text-left">
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={row.isInitial ? 'font-bold italic' : 'font-normal'}>
                                  <HighlightMatch text={row.uraian} query={searchQuery} />
                                </span>
                                {row.statusBelumSetor && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-400 print:hidden">
                                    Belum setor
                                  </span>
                                )}
                                {row.isTaxRow && !row.statusBelumSetor && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-300 print:hidden">
                                    Pajak Tunai
                                  </span>
                                )}
                              </div>

                              {hasSub && tx && (
                                <div className="mt-1 space-y-1">
                                  <div className="flex items-center gap-1.5 flex-wrap print:hidden">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openNotaModal(tx);
                                      }}
                                      className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-amber-200 hover:bg-amber-300 text-amber-950 border border-amber-400 inline-flex items-center gap-1 transition cursor-pointer"
                                    >
                                      <Eye className="w-3 h-3 text-amber-800" />
                                      <span>{tx.subItems?.length} item nota</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => toggleExpandTx(tx.id, e)}
                                      className="text-[10px] font-bold px-1.5 py-0.5 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-950 border border-purple-300 inline-flex items-center gap-0.5 transition cursor-pointer"
                                    >
                                      {showSubDetails || expandedTxIds.has(tx.id) ? (
                                        <>
                                          <ChevronUp className="w-3 h-3" />
                                          <span>Tutup</span>
                                        </>
                                      ) : (
                                        <>
                                          <ChevronDown className="w-3 h-3" />
                                          <span>Rincian</span>
                                        </>
                                      )}
                                    </button>
                                  </div>

                                  {(showSubDetails || expandedTxIds.has(tx.id)) && tx.subItems && (
                                    <div className="mt-1.5 text-[11px] font-normal text-slate-900 bg-white p-2 rounded-xl border border-amber-300 shadow-xs print:hidden">
                                      <div className="flex items-center justify-between gap-2 mb-1 pb-1 border-b border-slate-200">
                                        <span className="font-extrabold text-purple-950 flex items-center gap-1">
                                          <ShoppingBag className="w-3.5 h-3.5 text-amber-600" />
                                          Rincian Nota ({tx.subItems.length} item):
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openNotaModal(tx);
                                          }}
                                          className="text-[10px] font-extrabold text-purple-900 underline inline-flex items-center gap-0.5 cursor-pointer"
                                        >
                                          <span>Buka Penuh</span>
                                          <ExternalLink className="w-2.5 h-2.5" />
                                        </button>
                                      </div>
                                      <table className="w-full text-left text-[11px] border border-slate-200">
                                        <thead>
                                          <tr className="bg-slate-100 text-slate-700 font-bold">
                                            <th className="py-1 px-1.5 text-center w-6">No</th>
                                            <th className="py-1 px-2">Nama Barang</th>
                                            <th className="py-1 px-1.5 text-center">Vol</th>
                                            <th className="py-1 px-2 text-right">Harga</th>
                                            <th className="py-1 px-2 text-right">Subtotal</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                          {tx.subItems.map((sub, sIdx) => (
                                            <tr key={sub.id || sIdx}>
                                              <td className="py-1 px-1.5 text-center font-mono">
                                                {sIdx + 1}
                                              </td>
                                              <td className="py-1 px-2 font-bold">{sub.nama}</td>
                                              <td className="py-1 px-1.5 text-center">
                                                {sub.volume} {sub.satuan}
                                              </td>
                                              <td className="py-1 px-2 text-right font-mono">
                                                {formatRupiah(sub.hargaSatuan)}
                                              </td>
                                              <td className="py-1 px-2 text-right font-mono font-bold">
                                                {formatRupiah(sub.subtotal)}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}

                                  {printWithSubDetails && tx.subItems && (
                                    <div className="hidden print:block mt-1 pt-1 border-t border-slate-600">
                                      <table className="w-full text-[8.5px] border-collapse border border-black text-black">
                                        <thead>
                                          <tr className="bg-slate-100 font-bold">
                                            <th className="border border-black py-0.5 px-1 text-center w-5">
                                              No
                                            </th>
                                            <th className="border border-black py-0.5 px-1.5 text-left">
                                              Nama Barang / Material
                                            </th>
                                            <th className="border border-black py-0.5 px-1 text-center">
                                              Vol
                                            </th>
                                            <th className="border border-black py-0.5 px-1.5 text-right">
                                              Harga
                                            </th>
                                            <th className="border border-black py-0.5 px-1.5 text-right">
                                              Subtotal
                                            </th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {tx.subItems.map((sub, sIdx) => (
                                            <tr key={`print-sub-${sub.id || sIdx}`}>
                                              <td className="border border-black py-0.5 px-1 text-center font-mono">
                                                {sIdx + 1}
                                              </td>
                                              <td className="border border-black py-0.5 px-1.5">
                                                {sub.nama}
                                              </td>
                                              <td className="border border-black py-0.5 px-1 text-center">
                                                {sub.volume} {sub.satuan}
                                              </td>
                                              <td className="border border-black py-0.5 px-1.5 text-right font-mono">
                                                {formatRupiah(sub.hargaSatuan, false)}
                                              </td>
                                              <td className="border border-black py-0.5 px-1.5 text-right font-mono font-bold">
                                                {formatRupiah(sub.subtotal, false)}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="border border-black py-1.5 px-2 text-center font-mono whitespace-nowrap">
                            <HighlightMatch text={row.nomorBukti} query={searchQuery} />
                          </td>

                          <td className="border border-black py-1.5 px-2 text-right font-mono whitespace-nowrap">
                            {row.penerimaan > 0 ? formatRupiah(row.penerimaan, false) : ''}
                          </td>

                          <td className="border border-black py-1.5 px-2 text-right font-mono whitespace-nowrap">
                            {row.pengeluaran > 0 ? formatRupiah(row.pengeluaran, false) : ''}
                          </td>

                          <td className="border border-black py-1.5 px-2 text-right font-mono whitespace-nowrap bg-[#c6efce]">
                            {formatRupiah(row.saldo, false)}
                          </td>

                          <td className="border border-black py-1.5 px-1 text-center print:hidden">
                            {tx ? (
                              <div className="flex items-center justify-center space-x-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMoveRowUp(tx, txRowsInGroup[txIdx - 1]?.transaction)
                                  }
                                  disabled={!canMoveUp}
                                  className="p-1 text-slate-600 hover:text-purple-900 hover:bg-purple-100 rounded disabled:opacity-20 cursor-pointer"
                                  title="Pindah ke Atas"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMoveRowDown(tx, txRowsInGroup[txIdx + 1]?.transaction)
                                  }
                                  disabled={!canMoveDown}
                                  className="p-1 text-slate-600 hover:text-purple-900 hover:bg-purple-100 rounded disabled:opacity-20 cursor-pointer"
                                  title="Pindah ke Bawah"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openSwapRenumberModal(tx.id, undefined, 'swap')}
                                  className="p-1 text-amber-700 hover:text-amber-900 hover:bg-amber-100 rounded cursor-pointer"
                                  title="Tukar Nomor Bukti"
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                </button>
                                {row.pengeluaran > 0 && !row.isTarikTunai && (
                                  <button
                                    onClick={() => {
                                      setSelectedTransactionForKwitansi(tx.id);
                                      setActiveTab('kwitansi');
                                    }}
                                    className="p-1 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded cursor-pointer"
                                    title="Cetak Kwitansi"
                                  >
                                    <Receipt className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  onClick={() => openTransactionModal(tx)}
                                  className="p-1 text-slate-700 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                  title="Edit Transaksi"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    if (window.confirm(`Hapus transaksi "${row.uraian}"?`)) {
                                      deleteTransaction(tx.id);
                                    }
                                  }}
                                  className="p-1 text-slate-700 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : row.isTaxRow ? (
                              <button
                                onClick={() => setActiveTab('bku-pajak')}
                                className="text-[10px] text-purple-700 hover:text-purple-900 font-bold underline cursor-pointer"
                              >
                                Buku Pajak
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  )}

                  {/* Baris Total Format Dinas (Kuning + Hijau) */}
                  <tr className="font-bold text-black">
                    <td className="border border-black py-2 px-1 print:hidden bg-[#ffff00]"></td>
                    <td
                      colSpan={4}
                      className="border border-black py-2 px-3 text-right font-bold text-black bg-[#ffff00]"
                    >
                      Total
                    </td>
                    <td className="border border-black py-2 px-2 text-right font-mono font-bold text-black bg-[#c6efce]">
                      {formatRupiah(group.totalPenerimaanTunai, false)}
                    </td>
                    <td className="border border-black py-2 px-2 text-right font-mono font-bold text-black bg-[#c6efce]">
                      {formatRupiah(group.totalPengeluaranTunai, false)}
                    </td>
                    <td className="border border-black py-2 px-2 text-right font-mono font-bold text-black bg-[#c6efce]">
                      {formatRupiah(group.saldoAkhirTunai, false)}
                    </td>
                    <td className="border border-black py-2 px-1 print:hidden bg-slate-100"></td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 3 Tanda Tangan Format Dinas (Sesuai tunai_2.png) */}
            <div className="mt-8 text-xs text-black break-inside-avoid">
              <div className="text-center mb-3">
                <p className="font-bold text-black">
                  {profile.tempatPelunasan || profile.kabupaten || 'Palasa'}, {group.tanggalTutupBuku}
                </p>
                <p className="font-bold text-black">Mengetahui,</p>
              </div>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="flex flex-col justify-between h-32">
                  <p className="font-bold text-black">
                    Kepala {profile.namaSekolah || 'Sekolah'}
                  </p>
                  <div>
                    <p className="font-bold underline uppercase text-black">
                      {profile.namaKepalaSekolah}
                    </p>
                    <p className="font-mono text-black text-[11px]">
                      NIP. {profile.nipKepalaSekolah}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col justify-between h-32">
                  <p className="font-bold text-black">Ketua P2SP</p>
                  <div>
                    <p className="font-bold underline uppercase text-black">
                      {profile.namaKetuaP2S || profile.namaPanitia || '.................................'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col justify-between h-32">
                  <p className="font-bold text-black">Bendahara</p>
                  <div>
                    <p className="font-bold underline uppercase text-black">
                      {profile.namaBendahara}
                    </p>
                    <p className="font-mono text-black text-[11px]">
                      NIP. {profile.nipBendahara}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Floating Selection Bar */}
      <TransactionSelectionBar
        selectedIds={selectedTxIds}
        onClearSelection={() => setSelectedTxIds([])}
        transactionsInCurrentView={transactions}
      />
    </div>
  );
};
