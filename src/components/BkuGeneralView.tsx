import React, { useMemo, useState } from 'react';
import {
  Printer,
  FileSpreadsheet,
  Pencil,
  Trash2,
  Receipt,
  Eye,
  EyeOff,
  Sparkles,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  X,
  CheckCircle2,
  AlertTriangle,
  PlusCircle,
  Calendar,
  Hash,
} from 'lucide-react';
import { useLpjStore } from '../store/lpjStore';
import { buildMonthlyDinasBooks } from '../utils/dinasBooksBuilder';
import { auditLpjBooks } from '../utils/lpjAuditUtils';
import { formatRupiah } from '../utils/terbilang';
import { exportLpjToExcel } from '../utils/excelExport';
import { triggerPrint } from '../utils/printHelper';
import { TransactionSelectionBar } from './TransactionSelectionBar';
import { BkuSearchBar, HighlightMatch, SearchActiveBanner } from './BkuSearchBar';
import { matchesTransaction } from '../utils/searchHelpers';

export const BkuGeneralView: React.FC = () => {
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
    toggleTampilkanTarikTunaiDiBku,
    setPajakRows,
    showToast,
  } = useLpjStore();

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('ALL');
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isAuditModalOpen, setIsAuditModalOpen] = useState<boolean>(false);
  const [showHeaderPanel, setShowHeaderPanel] = useState<boolean>(true);

  // Mesin Akuntansi Terpadu Format Dinas 2026 (Sinkron 4 Buku, Perbedaan = Rp 0)
  const monthlyDinasBooks = useMemo(
    () => buildMonthlyDinasBooks(transactions, pajakRows, profile),
    [transactions, pajakRows, profile]
  );

  // Pemeriksa LPJ Anti-Koreksi Dinas (Poin 3, 4, 5, 6)
  const lpjAuditReport = useMemo(
    () => auditLpjBooks(transactions, pajakRows, profile),
    [transactions, pajakRows, profile]
  );
  const totalAuditFindings = lpjAuditReport.findings.length;

  // Filter pencarian
  const totalMatches = useMemo(() => {
    if (!searchQuery.trim()) return 0;
    const q = searchQuery.toLowerCase().trim();
    let count = 0;
    monthlyDinasBooks.forEach((g) => {
      g.bkuRows.forEach((r) => {
        if (
          r.uraian.toLowerCase().includes(q) ||
          r.nomorBukti.toLowerCase().includes(q) ||
          r.tanggal.includes(q) ||
          r.tanggalFull.includes(q) ||
          (r.transaction && matchesTransaction(r.transaction, q))
        ) {
          count++;
        }
      });
    });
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
    triggerPrint('Buku Kas Umum (BKU)');
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Top Action Ribbon - Hidden in Print */}
      {!showHeaderPanel ? (
        <div className="flex items-center justify-between bg-[#1b324d] px-4 py-2.5 rounded-2xl border border-sky-400/30 text-white shadow-md print:hidden">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400"></span>
            Buku Kas Umum (BKU) — Format Dinas 2026
          </h2>
          <button
            type="button"
            onClick={() => setShowHeaderPanel(true)}
            className="p-2 rounded-xl bg-sky-900/80 hover:bg-sky-800 text-amber-300 border border-sky-400/30 transition active:scale-95 cursor-pointer"
            title="Tampilkan panel kontrol"
            aria-label="Tampilkan panel kontrol"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="bg-[#1b324d] p-4 rounded-2xl border border-sky-400/30 text-white shadow-lg space-y-3 print:hidden">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                  <span>Buku Kas Umum (BKU) — Format Dinas 2026</span>
                </h2>
                <span className="bg-amber-400 text-sky-950 text-[11px] font-black px-2 py-0.5 rounded-md shadow-xs">
                  Sinkron 4 Buku • Perbedaan = Rp 0
                </span>
              </div>
              <p className="text-xs text-sky-100/85 mt-1">
                Mencatat seluruh mutasi penerimaan dan pengeluaran kas sekolah secara kronologis per bulan, lengkap dengan Pemeriksa LPJ &amp; Penutupan Kas Bulanan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHeaderPanel(false)}
              className="p-2 rounded-xl bg-sky-900/80 hover:bg-sky-800 text-amber-300 border border-sky-400/30 transition active:scale-95 cursor-pointer shrink-0"
              title="Sembunyikan panel kontrol"
              aria-label="Sembunyikan panel kontrol"
            >
              <EyeOff className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {monthlyDinasBooks.length > 1 && (
              <div className="flex items-center gap-1 bg-[#102236] p-1 rounded-xl border border-sky-400/30 flex-wrap">
                <button
                  onClick={() => setSelectedMonthKey('ALL')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    selectedMonthKey === 'ALL'
                      ? 'bg-amber-400 text-sky-950 shadow-sm'
                      : 'text-sky-200 hover:bg-sky-800'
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
                        ? 'bg-amber-400 text-sky-950 shadow-sm'
                        : 'text-sky-200 hover:bg-sky-800'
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
              placeholder="Cari transaksi BKU..."
            />

            <button
              onClick={() => setIsAuditModalOpen(true)}
              className={`flex items-center space-x-1.5 text-xs font-black px-3 py-2 rounded-xl transition active:scale-95 cursor-pointer border shadow-md ${
                totalAuditFindings > 0
                  ? 'bg-rose-600/95 hover:bg-rose-500 text-white border-rose-300'
                  : 'bg-emerald-700/90 hover:bg-emerald-600 text-emerald-50 border-emerald-400/60'
              }`}
              title="Periksa selisih pajak, tanggal setor, dan urutan nomor bukti"
            >
              {totalAuditFindings > 0 ? (
                <ShieldAlert className="w-4 h-4 text-amber-300" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
              )}
              <span>
                {totalAuditFindings > 0
                  ? `Pemeriksa LPJ (${totalAuditFindings})`
                  : 'Pemeriksa LPJ: Aman'}
              </span>
            </button>

            <button
              onClick={toggleTampilkanTarikTunaiDiBku}
              className={`flex items-center space-x-1.5 text-xs font-bold px-3 py-2 rounded-xl transition active:scale-95 cursor-pointer border ${
                profile.tampilkanTarikTunaiDiBku === true
                  ? 'bg-emerald-600/90 hover:bg-emerald-600 text-white border-emerald-400 shadow-md'
                  : 'bg-sky-950/80 hover:bg-sky-900 text-sky-200 border-sky-700/60'
              }`}
              title="Tampilkan / Sembunyikan Tarik Tunai (CEK) di BKU Umum"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  profile.tampilkanTarikTunaiDiBku === true
                    ? 'bg-amber-300'
                    : 'bg-sky-400'
                }`}
              />
              <span>
                Tarik Tunai: {profile.tampilkanTarikTunaiDiBku === true ? 'AKTIF' : 'NON-AKTIF'}
              </span>
            </button>

            <button
              onClick={openProfileModal}
              className="flex items-center space-x-1.5 bg-sky-900/80 hover:bg-sky-800 text-amber-300 border border-sky-400/30 text-xs font-bold px-3 py-2 rounded-xl transition active:scale-95 cursor-pointer"
              title="Pengaturan Kop Sekolah, Pejabat & Bulan Laporan"
            >
              <Calendar className="w-4 h-4 text-amber-400" />
              <span>Pengaturan Kop</span>
            </button>

            <button
              onClick={() => openSwapRenumberModal()}
              className="flex items-center space-x-1.5 bg-amber-400 hover:bg-amber-300 text-sky-950 text-xs font-black px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
              title="Tukar Nomor Bukti, Sisipkan & Urutkan Kuitansi"
            >
              <Hash className="w-4 h-4 text-sky-950" />
              <span>Ganti &amp; Urutkan</span>
            </button>

            <button
              onClick={openRapikanModal}
              className="flex items-center space-x-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
              title="Rapikan uraian & nama toko ke Format Dinas 2026"
            >
              <Sparkles className="w-4 h-4 text-slate-950" />
              <span>Rapikan Format Dinas</span>
            </button>

            <button
              onClick={() => undoLastStep()}
              className={`flex items-center space-x-1.5 text-xs font-black px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer ${
                undoSnapshots && undoSnapshots.length > 0
                  ? 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                  : 'bg-sky-900/60 hover:bg-sky-800/80 text-sky-200 border border-sky-700/70'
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
                className="flex items-center space-x-1 bg-indigo-400 hover:bg-indigo-300 text-slate-950 text-xs font-black px-3 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
                title={`Maju / Redo (${redoSnapshots.length} langkah)`}
              >
                <RotateCw className="w-4 h-4" />
                <span>Redo ({redoSnapshots.length})</span>
              </button>
            )}

            <button
              onClick={() => openTransactionModal()}
              className="flex items-center space-x-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-sky-950 text-xs font-black px-3.5 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 text-sky-950" />
              <span>+ Input Transaksi</span>
            </button>

            <button
              onClick={() => exportLpjToExcel(profile, transactions)}
              className="flex items-center space-x-1.5 bg-sky-900/80 hover:bg-sky-800 text-amber-300 border border-sky-400/30 text-xs font-bold px-3 py-2 rounded-xl transition active:scale-95 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-amber-400" />
              <span>Export Excel</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center space-x-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-sky-950 text-xs font-black px-3.5 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-sky-950" />
              <span>Cetak BKU</span>
            </button>
          </div>
        </div>
      )}

      {/* Banner Filter Pencarian Aktif */}
      <SearchActiveBanner
        query={searchQuery}
        totalMatches={totalMatches}
        onClear={() => setSearchQuery('')}
        label="transaksi BKU"
      />

      {/* Render Lembar BKU Bulanan Format Dinas 2026 */}
      {groupsToRender.map((group, gIdx) => {
        const txRowsInGroup = group.bkuRows.filter((r) => !r.isInitial && r.transaction);
        const groupTxIds = Array.from(new Set(txRowsInGroup.map((r) => r.transaction!.id)));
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

        const isSearching = Boolean(searchQuery.trim());
        const displayRows = isSearching
          ? group.bkuRows.filter((r) => {
              const q = searchQuery.toLowerCase().trim();
              return (
                r.uraian.toLowerCase().includes(q) ||
                r.nomorBukti.toLowerCase().includes(q) ||
                r.tanggal.includes(q) ||
                r.tanggalFull.includes(q) ||
                (r.transaction && matchesTransaction(r.transaction, q))
              );
            })
          : group.bkuRows;

        return (
          <div
            key={group.monthKey}
            className={`bg-white rounded-xl shadow-sm border border-slate-300 p-6 sm:p-8 print:p-0 print:border-none print:shadow-none print:w-full text-black sheet-paper ${
              gIdx > 0 ? 'mt-8 print:mt-0 print:break-before-page' : ''
            }`}
          >
            {/* Kop Judul Format Dinas */}
            <div className="text-center space-y-1 mb-5 text-black">
              <h1 className="text-base sm:text-lg font-bold uppercase tracking-wider text-black">
                BUKU KAS UMUM
              </h1>
              <p className="text-xs sm:text-sm font-bold text-black">
                Bulan {group.label}
              </p>
              <p className="text-[11px] font-semibold text-slate-700">
                {profile.namaSekolah} — Tahun Anggaran {profile.tahunAnggaran}
              </p>
            </div>

            {/* Tabel BKU Format Dinas 7 Kolom (Header Kuning #ffff00, Saldo Hijau #c6efce) */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-black text-black font-sans">
                <thead>
                  <tr className="bg-[#ffff00] text-black font-bold text-center">
                    <th className="border border-black py-2 px-1 w-9 text-center print:hidden bg-slate-800 text-white select-none">
                      <input
                        type="checkbox"
                        title="Pilih Semua Transaksi BKU Bulan Ini"
                        checked={isAllGroupSelected}
                        onChange={toggleSelectAllGroup}
                        className="w-4 h-4 rounded cursor-pointer align-middle accent-amber-400"
                      />
                    </th>
                    <th className="border border-black py-2.5 px-2 w-10 text-center font-bold">
                      No
                    </th>
                    <th className="border border-black py-2.5 px-2 w-20 text-center font-bold whitespace-nowrap">
                      Tanggal
                    </th>
                    <th className="border border-black py-2.5 px-3 text-center font-bold min-w-[260px]">
                      Uraian
                    </th>
                    <th className="border border-black py-2.5 px-2 w-24 text-center font-bold whitespace-nowrap">
                      No. Bukti
                    </th>
                    <th className="border border-black py-2.5 px-2 w-32 text-center font-bold whitespace-nowrap">
                      Penerimaan (Rp)
                    </th>
                    <th className="border border-black py-2.5 px-2 w-32 text-center font-bold whitespace-nowrap">
                      Pengeluaran (Rp)
                    </th>
                    <th className="border border-black py-2.5 px-2 w-32 text-center font-bold whitespace-nowrap">
                      Saldo (Rp)
                    </th>
                    <th className="border border-black py-2.5 px-1 w-20 text-center print:hidden bg-slate-800 text-white font-medium text-[11px]">
                      Aksi
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {isSearching && displayRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="border border-black py-8 text-center text-slate-500 italic bg-amber-50/40"
                      >
                        Tidak ada transaksi pada bulan {group.label} yang cocok dengan kata kunci &quot;{searchQuery}&quot;
                      </td>
                    </tr>
                  ) : (
                    displayRows.map((item) => {
                      const isTax = item.isTaxRow;
                      const isInitial = item.isInitial;
                      const tx = item.transaction;
                      const isSelected = Boolean(tx && selectedTxIds.includes(tx.id));

                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-amber-50/40 transition text-black font-sans ${
                            isSelected ? 'bg-amber-100/70' : isInitial ? 'bg-amber-50/70' : ''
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

                          {/* Kolom 1: No */}
                          <td className="border border-black py-1.5 px-2 text-center font-medium">
                            {isInitial || item.no === 0 ? '-' : item.no}
                          </td>

                          {/* Kolom 2: Tanggal (dd/mm/yy) */}
                          <td className="border border-black py-1.5 px-2 text-center whitespace-nowrap font-mono">
                            <HighlightMatch text={item.tanggal} query={searchQuery} />
                          </td>

                          {/* Kolom 3: Uraian */}
                          <td className="border border-black py-1.5 px-3 text-left">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={
                                    isInitial
                                      ? 'font-bold italic text-slate-900'
                                      : 'font-normal text-black leading-snug'
                                  }
                                >
                                  <HighlightMatch text={item.uraian} query={searchQuery} />
                                </span>

                                {item.statusBelumSetor && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-400 print:hidden">
                                    Belum setor
                                  </span>
                                )}

                                {isTax && !item.statusBelumSetor && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-300 print:hidden">
                                    Pajak
                                  </span>
                                )}

                                {item.source === 'BANK' && !isTax && !isInitial && (
                                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-300 print:hidden">
                                    Bank
                                  </span>
                                )}
                              </div>

                              {/* Tombol Item Nota Belanja */}
                              {item.transaction?.subItems && item.transaction.subItems.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openNotaModal(item.transaction!)}
                                  className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 hover:border-amber-400 transition shrink-0 print:hidden cursor-pointer flex items-center gap-1 shadow-xs active:scale-95"
                                  title="Klik untuk melihat rincian barang belanja nota ini"
                                >
                                  <Eye className="w-3 h-3 text-amber-800" />
                                  <span>{item.transaction.subItems.length} item nota</span>
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Kolom 4: No. Bukti */}
                          <td className="border border-black py-1.5 px-2 text-center font-mono whitespace-nowrap">
                            <HighlightMatch text={item.nomorBukti} query={searchQuery} />
                          </td>

                          {/* Kolom 5: Penerimaan (Rp) */}
                          <td className="border border-black py-1.5 px-2 text-right font-mono whitespace-nowrap">
                            {item.penerimaan > 0 ? formatRupiah(item.penerimaan, false) : ''}
                          </td>

                          {/* Kolom 6: Pengeluaran (Rp) */}
                          <td className="border border-black py-1.5 px-2 text-right font-mono whitespace-nowrap">
                            {item.pengeluaran > 0 ? formatRupiah(item.pengeluaran, false) : ''}
                          </td>

                          {/* Kolom 7: Saldo (Rp) - Hijau Format Dinas */}
                          <td className="border border-black py-1.5 px-2 text-right font-mono whitespace-nowrap bg-[#c6efce]">
                            {formatRupiah(item.saldo, false)}
                          </td>

                          {/* Kolom Aksi (Screen Only) */}
                          <td className="border border-black py-1.5 px-1 text-center print:hidden">
                            {item.transaction ? (
                              <div className="flex items-center justify-center space-x-1">
                                {item.transaction.pengeluaran > 0 && !item.isTarikTunai && (
                                  <button
                                    onClick={() => {
                                      setSelectedTransactionForKwitansi(item.transaction!.id);
                                      setActiveTab('kwitansi');
                                    }}
                                    className="p-1 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded cursor-pointer"
                                    title="Cetak Kwitansi"
                                  >
                                    <Receipt className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  onClick={() => openTransactionModal(item.transaction)}
                                  className="p-1 text-slate-700 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                  title="Edit Baris"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    if (window.confirm(`Hapus transaksi "${item.uraian}"?`)) {
                                      deleteTransaction(item.transaction!.id);
                                    }
                                  }}
                                  className="p-1 text-slate-700 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : item.isTaxRow ? (
                              <button
                                onClick={() => setActiveTab('bku-pajak')}
                                className="text-[10px] text-purple-700 hover:text-purple-900 font-bold underline px-1 py-0.5 rounded cursor-pointer"
                                title="Buka di Buku Pembantu Pajak"
                              >
                                Buku Pajak
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  )}

                  {/* Baris Bawah: Total (Kuning + Hijau sesuai Format Dinas) */}
                  <tr className="font-bold text-black">
                    <td className="border border-black py-2 px-1 print:hidden bg-[#ffff00]"></td>
                    <td
                      colSpan={4}
                      className="border border-black py-2 px-3 text-right font-bold text-black bg-[#ffff00]"
                    >
                      Total
                    </td>
                    <td className="border border-black py-2 px-2 text-right font-mono font-bold text-black bg-[#c6efce]">
                      {formatRupiah(group.totalPenerimaanBku, false)}
                    </td>
                    <td className="border border-black py-2 px-2 text-right font-mono font-bold text-black bg-[#c6efce]">
                      {formatRupiah(group.totalPengeluaranBku, false)}
                    </td>
                    <td className="border border-black py-2 px-2 text-right font-mono font-bold text-black bg-[#c6efce]">
                      {formatRupiah(group.saldoAkhirBku, false)}
                    </td>
                    <td className="border border-black py-2 px-1 print:hidden bg-slate-100"></td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Bagian Bawah: Penutupan Kas Format Dinas 2026 */}
            <div className="mt-6 text-xs text-black space-y-2 font-sans break-inside-avoid">
              <p className="font-bold text-black">
                Pada hari ini {group.closingDaySentence}, Buku Kas Umum ditutup dengan keadaan/posisi buku sebagai berikut:
              </p>

              <table className="w-full max-w-xl border-collapse border border-black text-xs font-sans mt-2">
                <tbody>
                  <tr>
                    <td colSpan={2} className="border border-black py-1.5 px-3 font-bold text-black w-3/5">
                      Saldo Buku Kas Umum
                    </td>
                    <td className="border border-black py-1.5 px-3 font-mono font-bold text-black bg-[#c6efce] w-2/5">
                      <div className="flex justify-between">
                        <span>Rp</span>
                        <span>{Math.round(group.saldoAkhirBku).toLocaleString('id-ID')}</span>
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} className="border border-black py-1.5 px-3 text-black">
                      Terdiri dari
                    </td>
                    <td className="border border-black py-1.5 px-3"></td>
                  </tr>
                  <tr>
                    <td className="border border-black py-1.5 px-3 text-black w-2/5">
                      1. Saldo Bank
                    </td>
                    <td className="border border-black py-1.5 px-3 font-mono text-black bg-[#c6efce] w-1/4">
                      <div className="flex justify-between">
                        <span>Rp</span>
                        <span>{Math.round(group.saldoAkhirBank).toLocaleString('id-ID')}</span>
                      </div>
                    </td>
                    <td className="border border-black py-1.5 px-3"></td>
                  </tr>
                  <tr>
                    <td className="border border-black py-1.5 px-3 text-black">
                      2. Saldo Pembantu Kas Tunai
                    </td>
                    <td className="border border-black py-1.5 px-3 font-mono text-black bg-[#c6efce]">
                      <div className="flex justify-between">
                        <span>Rp</span>
                        <span>{Math.round(group.saldoAkhirTunai).toLocaleString('id-ID')}</span>
                      </div>
                    </td>
                    <td className="border border-black py-1.5 px-3"></td>
                  </tr>
                  <tr>
                    <td colSpan={2} className="border border-black py-1.5 px-3"></td>
                    <td className="border border-black py-1.5 px-3 font-mono font-bold text-black bg-[#c6efce]">
                      <div className="flex justify-between">
                        <span>Rp</span>
                        <span>
                          {Math.round(group.saldoAkhirBank + group.saldoAkhirTunai).toLocaleString('id-ID')}
                        </span>
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td className="border-none py-1.5 px-3"></td>
                    <td className="border border-black py-1.5 px-3 font-bold text-center text-black">
                      Perbedaan
                    </td>
                    <td className="border border-black py-1.5 px-3 font-mono font-bold text-black bg-[#c6efce]">
                      <div className="flex justify-between">
                        <span>Rp</span>
                        <span>
                          {group.perbedaan === 0
                            ? '-'
                            : Math.round(group.perbedaan).toLocaleString('id-ID')}
                        </span>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Kotak Rekapitulasi Pajak (Buku Pembantu Pajak) — Sesuai Format Dinas */}
              <div className="pt-3">
                <p className="font-bold text-black mb-1">
                  Rekapitulasi pajak (Buku Pembantu Pajak):
                </p>
                <table className="w-full max-w-xl border-collapse border border-black text-xs font-sans">
                  <tbody>
                    <tr>
                      <td className="border border-black py-1.5 px-3 text-black w-3/5">
                        Pajak dipungut/dipotong (termasuk saldo awal)
                      </td>
                      <td className="border border-black py-1.5 px-3 font-mono text-black bg-[#c6efce] w-2/5">
                        <div className="flex justify-between">
                          <span>Rp</span>
                          <span>
                            {group.totalPenerimaanPajak > 0
                              ? Math.round(group.totalPenerimaanPajak).toLocaleString('id-ID')
                              : '-'}
                          </span>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black py-1.5 px-3 text-black">
                        Pajak disetor
                      </td>
                      <td className="border border-black py-1.5 px-3 font-mono text-black bg-[#c6efce]">
                        <div className="flex justify-between">
                          <span>Rp</span>
                          <span>
                            {group.totalPengeluaranPajak > 0
                              ? Math.round(group.totalPengeluaranPajak).toLocaleString('id-ID')
                              : '-'}
                          </span>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black py-1.5 px-3 font-bold text-black">
                        Pajak belum disetor (termasuk dalam saldo BKU)
                      </td>
                      <td className="border border-black py-1.5 px-3 font-mono font-bold text-black bg-[#c6efce]">
                        <div className="flex justify-between">
                          <span>Rp</span>
                          <span>
                            {group.saldoAkhirPajak > 0
                              ? Math.round(group.saldoAkhirPajak).toLocaleString('id-ID')
                              : '-'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p className="italic text-[11px] text-black mt-1">
                  Catatan: pajak yang belum disetor masih berada di rekening bank/kas tunai dan wajib disetor pada bulan berikutnya.
                </p>
              </div>
            </div>

            {/* Kolom 3 Tanda Tangan Format Dinas (Tanggal & Mengetahui di tengah, 3 pejabat di bawah) */}
            <div className="mt-8 text-xs text-black break-inside-avoid">
              <div className="text-center mb-3">
                <p className="font-bold text-black">
                  {profile.tempatPelunasan || profile.kabupaten || 'Palasa'}, {group.tanggalTutupBuku}
                </p>
                <p className="font-bold text-black">Mengetahui,</p>
              </div>
              <div className="grid grid-cols-3 gap-4 text-center">
                {/* Kiri: Kepala Sekolah */}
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

                {/* Tengah: Ketua P2SP */}
                <div className="flex flex-col justify-between h-32">
                  <p className="font-bold text-black">Ketua P2SP</p>
                  <div>
                    <p className="font-bold underline uppercase text-black">
                      {profile.namaKetuaP2S || profile.namaPanitia || '.................................'}
                    </p>
                  </div>
                </div>

                {/* Kanan: Bendahara */}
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

      {/* Floating Selection Bar for bulk operations */}
      <TransactionSelectionBar
        selectedIds={selectedTxIds}
        onClearSelection={() => setSelectedTxIds([])}
        transactionsInCurrentView={transactions}
      />

      {/* Modal Pemeriksa LPJ (Anti-Koreksi Dinas Poin 3, 4, 5, 6) */}
      {isAuditModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden text-slate-900">
            <div className="bg-[#1b324d] text-white px-6 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {totalAuditFindings > 0 ? (
                  <ShieldAlert className="w-6 h-6 text-amber-400 shrink-0" />
                ) : (
                  <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
                )}
                <div>
                  <h3 className="text-base font-black">
                    Pemeriksa LPJ Otomatis (Anti-Koreksi Dinas)
                  </h3>
                  <p className="text-xs text-sky-200">
                    Memeriksa akurasi pajak (Poin 3), logika tanggal (Poin 4), nomor bukti terlewat/yatim (Poin 5), dan tanggal periode dana (Poin 6).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAuditModalOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Ringkasan 4 Poin Pemeriksaan */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50">
                  <div className="text-[11px] font-bold text-slate-500">Poin 3 • Hitung Pajak</div>
                  <div
                    className={`text-lg font-black mt-0.5 ${
                      lpjAuditReport.countsByPoint[3] > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {lpjAuditReport.countsByPoint[3] > 0
                      ? `${lpjAuditReport.countsByPoint[3]} Temuan`
                      : 'Sesuai'}
                  </div>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50">
                  <div className="text-[11px] font-bold text-slate-500">Poin 4 • Tanggal Logis</div>
                  <div
                    className={`text-lg font-black mt-0.5 ${
                      lpjAuditReport.countsByPoint[4] > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {lpjAuditReport.countsByPoint[4] > 0
                      ? `${lpjAuditReport.countsByPoint[4]} Temuan`
                      : 'Sesuai'}
                  </div>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50">
                  <div className="text-[11px] font-bold text-slate-500">Poin 5 • Urutan Bukti</div>
                  <div
                    className={`text-lg font-black mt-0.5 ${
                      lpjAuditReport.countsByPoint[5] > 0 ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    {lpjAuditReport.countsByPoint[5] > 0
                      ? `${lpjAuditReport.countsByPoint[5]} Temuan`
                      : 'Sesuai'}
                  </div>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50">
                  <div className="text-[11px] font-bold text-slate-500">Poin 6 • Periode Nota</div>
                  <div
                    className={`text-lg font-black mt-0.5 ${
                      lpjAuditReport.countsByPoint[6] > 0 ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    {lpjAuditReport.countsByPoint[6] > 0
                      ? `${lpjAuditReport.countsByPoint[6]} Temuan`
                      : 'Sesuai'}
                  </div>
                </div>
              </div>

              {lpjAuditReport.totalTaxShortfall > 0 && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 font-bold flex items-center justify-between gap-2">
                  <span>Estimasi total kekurangan hitung/setor pajak terdeteksi:</span>
                  <span className="font-mono text-sm font-black">
                    {formatRupiah(lpjAuditReport.totalTaxShortfall)}
                  </span>
                </div>
              )}

              {totalAuditFindings === 0 ? (
                <div className="p-8 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h4 className="text-sm font-black text-emerald-950">
                    Semua Pemeriksaan Format Dinas Lolos
                  </h4>
                  <p className="text-xs text-emerald-800 max-w-md mx-auto">
                    Tidak ditemukan selisih hitungan pajak, tanggal setor mendahului pungutan, nomor kuitansi hilang/yatim, maupun tanggal nota di luar periode dana masuk.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {lpjAuditReport.findings.map((finding) => (
                    <div
                      key={finding.id}
                      className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        finding.severity === 'error'
                          ? 'bg-rose-50/70 border-rose-200'
                          : 'bg-amber-50/80 border-amber-200'
                      }`}
                    >
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                              finding.severity === 'error'
                                ? 'bg-rose-600 text-white'
                                : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            POIN {finding.pointNumber}
                          </span>
                          <span className="font-black text-slate-900 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            {finding.title}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{finding.detail}</p>
                      </div>

                      <div className="shrink-0">
                        {finding.recommendedAction === 'buka_pajak' && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsAuditModalOpen(false);
                              setActiveTab('bku-pajak');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-purple-900 hover:bg-purple-800 text-amber-300 text-xs font-bold cursor-pointer"
                          >
                            Buka Buku Pajak
                          </button>
                        )}
                        {finding.recommendedAction === 'urutkan_kw' && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsAuditModalOpen(false);
                              openSwapRenumberModal(undefined, undefined, 'shift');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer"
                          >
                            Ganti &amp; Urutkan
                          </button>
                        )}
                        {finding.recommendedAction === 'bersihkan_pajak_yatim' && (
                          <button
                            type="button"
                            onClick={() => {
                              const orphanSet = new Set(lpjAuditReport.orphanTaxRowIds);
                              setPajakRows(pajakRows.filter((p) => !orphanSet.has(p.id)));
                              showToast({
                                type: 'success',
                                title: 'Baris Pajak Yatim Dibersihkan',
                                message: `${orphanSet.size} baris pajak tanpa transaksi induk berhasil dihapus.`,
                              });
                            }}
                            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Bersihkan Pajak Yatim
                          </button>
                        )}
                        {finding.recommendedAction === 'edit_tx' && finding.txId && (
                          <button
                            type="button"
                            onClick={() => {
                              const target = transactions.find((t) => t.id === finding.txId);
                              setIsAuditModalOpen(false);
                              if (target) openTransactionModal(target);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
                          >
                            Edit Transaksi
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-600">
                {lpjAuditReport.earliestDanaMasukDate
                  ? `Awal periode Dana Masuk tercatat: ${lpjAuditReport.earliestDanaMasukDate}`
                  : 'Belum ada transaksi Dana Masuk Bank tercatat.'}
              </span>
              <button
                type="button"
                onClick={() => setIsAuditModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
