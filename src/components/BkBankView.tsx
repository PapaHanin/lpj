import React, { useMemo, useState } from 'react';
import {
  Printer,
  FileSpreadsheet,
  PlusCircle,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  RotateCw,
  Eye,
  EyeOff,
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

export const BkBankView: React.FC = () => {
  const {
    profile,
    transactions,
    pajakRows,
    openTransactionModal,
    openProfileModal,
    openSwapRenumberModal,
    deleteTransaction,
    undoLastStep,
    redoLastStep,
    undoSnapshots,
    redoSnapshots,
    swapTransactionNomorBukti,
    setActiveTab,
    showToast,
  } = useLpjStore();

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('ALL');
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showHeaderPanel, setShowHeaderPanel] = useState<boolean>(true);

  const monthlyDinasBooks = useMemo(
    () => buildMonthlyDinasBooks(transactions, pajakRows, profile),
    [transactions, pajakRows, profile]
  );

  const totalMatches = useMemo(() => {
    if (!searchQuery.trim()) return 0;
    const q = searchQuery.toLowerCase().trim();
    let count = 0;
    for (const group of monthlyDinasBooks) {
      for (const r of group.bankRows) {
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
    triggerPrint('Buku Bank');
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Action Header Ribbon */}
      {!showHeaderPanel ? (
        <div className="flex items-center justify-between bg-[#220738] px-4 py-2.5 rounded-2xl border border-amber-400/30 text-white shadow-md print:hidden">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400"></span>
            Buku Kas Bank (BK Bank) — Format Dinas 2026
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
                  <span>Buku Kas Bank (BK Bank) — Format Dinas 2026</span>
                </h2>
                <span className="bg-amber-400 text-purple-950 text-[11px] font-black px-2 py-0.5 rounded-md shadow-xs">
                  Debet / Kredit Rekening • Sinkron BKU
                </span>
              </div>
              <p className="text-xs text-purple-200/90 mt-1">
                Mencatat dana masuk rekening bank (SP2D/Transfer), penarikan tunai (CEK), transfer ke penyedia, serta saldo akhir bank bulanan.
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
              placeholder="Cari transaksi bank..."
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
                  metode: 'BANK',
                  jenis: 'PENERIMAAN',
                  uraian: 'Penerimaan dana bantuan pemerintah',
                })
              }
              className="flex items-center space-x-1.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>+ Dana Masuk</span>
            </button>

            <button
              onClick={() =>
                openTransactionModal(undefined, {
                  metode: 'TARIK_TUNAI',
                  jenis: 'PENERIMAAN',
                  uraian: 'Penarikan tunai dari rekening bank untuk kas tunai',
                })
              }
              className="flex items-center space-x-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-purple-950 text-xs font-black px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>+ Tarik Tunai</span>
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
              className="flex items-center space-x-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-purple-950 text-xs font-black px-3.5 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-purple-950" />
              <span>Cetak BK Bank</span>
            </button>
          </div>
        </div>
      )}

      {/* Banner Pencarian Aktif */}
      <SearchActiveBanner
        query={searchQuery}
        totalMatches={totalMatches}
        onClear={() => setSearchQuery('')}
        label="transaksi bank"
      />

      {/* Render Each Month Sheet */}
      {groupsToRender.map((group, gIdx) => {
        const txRowsInGroup = group.bankRows.filter((r) => !r.isInitial && r.transaction);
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

        const isSearching = searchQuery.trim().length > 0;
        const rowsToDisplay = isSearching
          ? group.bankRows.filter((r) => {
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
          : group.bankRows;

        return (
          <div
            key={group.monthKey}
            className={`bg-white rounded-xl shadow-xs border border-slate-300 p-6 sm:p-8 print:p-0 print:border-none print:shadow-none print:w-full text-black sheet-paper ${
              gIdx > 0 ? 'mt-8 print:mt-0 print:break-before-page' : ''
            }`}
          >
            {/* Kop Judul Format Dinas */}
            <div className="text-center space-y-1 mb-5 text-black">
              <h1 className="text-base sm:text-lg font-bold uppercase tracking-wider text-black">
                BUKU BANK
              </h1>
              <p className="text-xs sm:text-sm font-bold text-black">
                Bulan {group.label}
              </p>
              <p className="text-[11px] font-semibold text-slate-700">
                {profile.namaSekolah} — Tahun Anggaran {profile.tahunAnggaran}
              </p>
            </div>

            {/* Tabel Buku Bank 7 Kolom Format Dinas */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-black text-black font-sans">
                <thead>
                  <tr className="bg-[#ffff00] text-black font-bold text-center">
                    <th className="border border-black py-2 px-1 w-9 text-center print:hidden bg-slate-800 text-white select-none">
                      <input
                        type="checkbox"
                        title="Pilih Semua Transaksi Bank Bulan Ini"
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
                    <th className="border border-black py-2.5 px-1 w-24 text-center print:hidden bg-slate-800 text-white font-medium text-[11px]">
                      Aksi
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {isSearching && rowsToDisplay.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="border border-black py-8 px-4 text-center bg-amber-50/60 text-slate-700"
                      >
                        Tidak ada transaksi bank yang cocok dengan &quot;{searchQuery}&quot; pada bulan {group.label}.
                      </td>
                    </tr>
                  ) : (
                    rowsToDisplay.map((row) => {
                      const tx = row.transaction;
                      const isSelected = Boolean(tx && selectedTxIds.includes(tx.id));
                      const txIdx = tx
                        ? txRowsInGroup.findIndex((r) => r.transaction?.id === tx.id)
                        : -1;
                      const canMoveUp = txIdx > 0;
                      const canMoveDown = txIdx >= 0 && txIdx < txRowsInGroup.length - 1;

                      return (
                        <tr
                          key={row.id}
                          className={`hover:bg-amber-50/40 transition text-black ${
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

                          <td className="border border-black py-1.5 px-2 text-center whitespace-nowrap font-mono">
                            <HighlightMatch text={row.tanggal} query={searchQuery} />
                          </td>

                          <td className="border border-black py-1.5 px-3 text-left">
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
                                  Pajak Bank
                                </span>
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
                                  onClick={() => openTransactionModal(tx)}
                                  className="p-1 text-slate-700 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                  title="Edit Baris"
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

                  {/* Baris Total (Kuning + Hijau Format Dinas) */}
                  <tr className="font-bold text-black">
                    <td className="border border-black py-2 px-1 print:hidden bg-[#ffff00]"></td>
                    <td
                      colSpan={4}
                      className="border border-black py-2 px-3 text-right font-bold text-black bg-[#ffff00]"
                    >
                      Total
                    </td>
                    <td className="border border-black py-2 px-2 text-right font-mono font-bold text-black bg-[#c6efce]">
                      {formatRupiah(group.totalPenerimaanBank, false)}
                    </td>
                    <td className="border border-black py-2 px-2 text-right font-mono font-bold text-black bg-[#c6efce]">
                      {formatRupiah(group.totalPengeluaranBank, false)}
                    </td>
                    <td className="border border-black py-2 px-2 text-right font-mono font-bold text-black bg-[#c6efce]">
                      {formatRupiah(group.saldoAkhirBank, false)}
                    </td>
                    <td className="border border-black py-2 px-1 print:hidden bg-slate-100"></td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 3 Tanda Tangan Format Dinas (Sesuai bank_2.png) */}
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
