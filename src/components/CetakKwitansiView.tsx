import React, { useEffect, useRef, useState } from 'react';
import {
  Printer,
  FileSpreadsheet,
  Receipt,
  Eye,
  Building2,
  Upload,
  RotateCcw,
  Check,
  X,
} from 'lucide-react';
import { useLpjStore } from '../store/lpjStore';
import { ProjectProfile } from '../types';
import { formatRupiahBulat, terbilangRupiah } from '../utils/terbilang';
import { formatToSlashDate } from '../utils/dateUtils';
import { exportLpjToExcel } from '../utils/excelExport';
import { triggerPrint } from '../utils/printHelper';
import {
  KopSekolahHeader,
  resolveKopBaris1,
  resolveKopBaris2,
  resolveKopBaris3,
} from './KopSekolahHeader';

async function resizeLogoFileToDataUrl(file: File): Promise<string> {
  if (file.type === 'image/svg+xml') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca file SVG.'));
      reader.readAsDataURL(file);
    });
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar logo.'));
    reader.readAsDataURL(file);
  });

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 280;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || maxDim) * scale));
      const h = Math.max(1, Math.round((img.height || maxDim) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export const CetakKwitansiView: React.FC = () => {
  const {
    profile,
    setProfile,
    transactions,
    selectedTransactionIdForKwitansi,
    setSelectedTransactionForKwitansi,
    updateTransaction,
    openNotaModal,
    showToast,
  } = useLpjStore();

  // Filter transactions that have pengeluaran (receipts are issued for expenses)
  const expenseTransactions = transactions.filter((t) => t.pengeluaran > 0);

  const selectedTx =
    transactions.find((t) => t.id === selectedTransactionIdForKwitansi) ||
    expenseTransactions[0] ||
    transactions[0];

  const nominal = selectedTx ? selectedTx.pengeluaran : 0;
  const terbilangText = terbilangRupiah(nominal);

  // Editable local states for instantaneous customization
  const [customPenerima, setCustomPenerima] = useState<string>('');
  const [customTanggalLunas, setCustomTanggalLunas] = useState<string>('');

  // Editable Kop Sekolah states (live preview + persisted to profile)
  const [isKopEditorOpen, setIsKopEditorOpen] = useState<boolean>(false);
  const [kopDraft, setKopDraft] = useState<ProjectProfile>(profile);
  const leftLogoInputRef = useRef<HTMLInputElement>(null);
  const rightLogoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setKopDraft(profile);
  }, [profile]);

  const effectiveKopProfile: ProjectProfile = isKopEditorOpen ? kopDraft : profile;
  const showKopSekolah = effectiveKopProfile.kopTampilkanDiKwitansi !== false;

  const handleSaveKop = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setProfile({
      ...profile,
      namaSekolah: kopDraft.namaSekolah.trim() || profile.namaSekolah,
      alamat: kopDraft.alamat.trim() || profile.alamat,
      kecamatan: kopDraft.kecamatan,
      kabupaten: kopDraft.kabupaten,
      kopTampilkanDiKwitansi: kopDraft.kopTampilkanDiKwitansi !== false,
      kopBaris1: kopDraft.kopBaris1?.trim() || '',
      kopBaris2: kopDraft.kopBaris2?.trim() || '',
      kopBaris3: kopDraft.kopBaris3?.trim() || '',
      kopKodePos: kopDraft.kopKodePos?.trim() || '',
      kopLogoKiri: kopDraft.kopLogoKiri || '',
      kopLogoKanan: kopDraft.kopLogoKanan || '',
      kopShowLogoKiri: kopDraft.kopShowLogoKiri !== false,
      kopShowLogoKanan: kopDraft.kopShowLogoKanan !== false,
    });
    setIsKopEditorOpen(false);
    showToast({
      type: 'success',
      title: 'Kop Sekolah Disimpan',
      message: `Kop surat untuk "${kopDraft.namaSekolah.trim() || profile.namaSekolah}" berhasil diperbarui pada kwitansi.`,
    });
  };

  const handleUploadLogo = async (
    side: 'left' | 'right',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast({
        type: 'warning',
        title: 'Format Logo Tidak Valid',
        message: 'Pilih file gambar logo dalam format PNG, JPG, WebP, atau SVG.',
      });
      return;
    }
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file);
      setKopDraft((prev) =>
        side === 'left'
          ? { ...prev, kopLogoKiri: dataUrl, kopShowLogoKiri: true }
          : { ...prev, kopLogoKanan: dataUrl, kopShowLogoKanan: true }
      );
    } catch {
      showToast({
        type: 'error',
        title: 'Gagal Memuat Logo',
        message: 'Tidak dapat memproses file gambar logo tersebut.',
      });
    }
  };

  const displayPenerima =
    customPenerima || selectedTx?.penerima || '...........................................';
  const displayTanggalLunas = formatToSlashDate(
    customTanggalLunas || selectedTx?.tanggal || profile.tanggalTutupBuku
  );

  const handlePrint = () => {
    triggerPrint(`Kwitansi Pembayaran (${selectedTx?.nomorBukti || 'BKU'})`);
  };

  const handleSaveToTx = () => {
    if (!selectedTx) return;
    updateTransaction(selectedTx.id, {
      penerima: displayPenerima,
      tanggal: displayTanggalLunas,
    });
    showToast({
      type: 'success',
      title: 'Kwitansi Disimpan',
      message: `Penerima "${displayPenerima}" & tanggal lunas berhasil disimpan.`,
    });
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Top Selector Ribbon - Screen Only (Purple + Yellow) */}
      <div className="bg-[#220738] p-4 sm:p-5 rounded-2xl border border-amber-400/30 text-white shadow-lg space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center space-x-2">
              <Receipt className="w-5 h-5 text-amber-400" />
              <h2 className="text-base font-bold text-white">
                Pilih Transaksi untuk Cetak Kwitansi Resmi
              </h2>
            </div>
            <p className="text-xs text-purple-200/90 mt-0.5">
              Dilengkapi kop surat sekolah yang dapat diedit (nama sekolah, alamat, logo daerah &amp; Tut Wuri Handayani).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsKopEditorOpen((prev) => !prev)}
              className={`flex items-center space-x-1.5 text-xs font-bold px-3 py-2 rounded-xl border transition active:scale-95 cursor-pointer ${
                isKopEditorOpen
                  ? 'bg-amber-400 text-purple-950 border-amber-300'
                  : 'bg-purple-900/90 hover:bg-purple-800 text-amber-300 border-amber-400/40'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>{isKopEditorOpen ? 'Tutup Editor Kop' : 'Edit Kop Sekolah'}</span>
            </button>
            <button
              type="button"
              onClick={() => exportLpjToExcel(profile, transactions, selectedTx)}
              className="flex items-center space-x-1.5 bg-purple-900/80 hover:bg-purple-800 text-amber-300 border border-amber-400/30 text-xs font-bold px-3 py-2 rounded-xl transition active:scale-95 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-amber-400" />
              <span>Export Sheet Kwitansi</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center space-x-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-purple-950 text-xs font-black px-4 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Kwitansi (PDF / Print)</span>
            </button>
          </div>
        </div>

        {/* Inline Editor Kop Sekolah (Live Preview pada Kwitansi di bawah) */}
        {isKopEditorOpen && (
          <form
            onSubmit={handleSaveKop}
            className="bg-[#160326] border border-amber-400/40 rounded-2xl p-4 space-y-3"
          >
            <input
              ref={leftLogoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleUploadLogo('left', e)}
              className="hidden"
            />
            <input
              ref={rightLogoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleUploadLogo('right', e)}
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-purple-800/80">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-amber-400" />
                <span className="text-xs sm:text-sm font-black text-amber-300 uppercase tracking-wide">
                  Sesuaikan Kop Surat Sekolah (Live Preview)
                </span>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-purple-100 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={kopDraft.kopTampilkanDiKwitansi !== false}
                  onChange={(e) =>
                    setKopDraft((prev) => ({
                      ...prev,
                      kopTampilkanDiKwitansi: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-amber-400 rounded"
                />
                <span>Tampilkan Kop di Kwitansi</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-amber-300 mb-1">
                  Baris 1 (Pemerintah Kabupaten/Kota)
                </label>
                <input
                  type="text"
                  value={kopDraft.kopBaris1 ?? ''}
                  onChange={(e) =>
                    setKopDraft((prev) => ({ ...prev, kopBaris1: e.target.value }))
                  }
                  placeholder={resolveKopBaris1(profile)}
                  className="w-full text-xs font-bold rounded-xl px-3 py-2 bg-white text-slate-950 border border-amber-400/60 placeholder:text-slate-400 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-amber-300 mb-1">
                  Baris 2 (Dinas / UPT Pendidikan)
                </label>
                <input
                  type="text"
                  value={kopDraft.kopBaris2 ?? ''}
                  onChange={(e) =>
                    setKopDraft((prev) => ({ ...prev, kopBaris2: e.target.value }))
                  }
                  placeholder={resolveKopBaris2(profile)}
                  className="w-full text-xs font-bold rounded-xl px-3 py-2 bg-white text-slate-950 border border-amber-400/60 placeholder:text-slate-400 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-amber-300 mb-1">
                  Baris 3 (Kecamatan)
                </label>
                <input
                  type="text"
                  value={kopDraft.kopBaris3 ?? ''}
                  onChange={(e) =>
                    setKopDraft((prev) => ({ ...prev, kopBaris3: e.target.value }))
                  }
                  placeholder={resolveKopBaris3(profile)}
                  className="w-full text-xs font-bold rounded-xl px-3 py-2 bg-white text-slate-950 border border-amber-400/60 placeholder:text-slate-400 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-amber-300 mb-1">
                  Nama Sekolah (Baris 4)
                </label>
                <input
                  type="text"
                  value={kopDraft.namaSekolah}
                  onChange={(e) =>
                    setKopDraft((prev) => ({ ...prev, namaSekolah: e.target.value }))
                  }
                  placeholder="Contoh: SDN KECIL OGOMOJOLO"
                  className="w-full text-xs font-black rounded-xl px-3 py-2 bg-white text-slate-950 border border-amber-400/60 focus:outline-hidden"
                  required
                />
              </div>
              <div className="md:col-span-6">
                <label className="block text-[11px] font-bold text-amber-300 mb-1">
                  Alamat Lengkap Sekolah (Baris 5)
                </label>
                <input
                  type="text"
                  value={kopDraft.alamat}
                  onChange={(e) =>
                    setKopDraft((prev) => ({ ...prev, alamat: e.target.value }))
                  }
                  placeholder="Contoh: JL. Kemiri Dusun V desa palasa Lambori Kec. Palasa"
                  className="w-full text-xs font-bold rounded-xl px-3 py-2 bg-white text-slate-950 border border-amber-400/60 focus:outline-hidden"
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-amber-300 mb-1">
                  Kode POS
                </label>
                <input
                  type="text"
                  value={kopDraft.kopKodePos ?? ''}
                  onChange={(e) =>
                    setKopDraft((prev) => ({ ...prev, kopKodePos: e.target.value }))
                  }
                  placeholder="94477"
                  className="w-full text-xs font-bold font-mono rounded-xl px-3 py-2 bg-white text-slate-950 border border-amber-400/60 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Pengaturan Logo Kiri & Kanan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="bg-purple-950/60 border border-purple-800 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-300 block">
                    Logo Kiri (Pemda / Kabupaten)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-purple-200 mt-0.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={kopDraft.kopShowLogoKiri !== false}
                      onChange={(e) =>
                        setKopDraft((prev) => ({
                          ...prev,
                          kopShowLogoKiri: e.target.checked,
                        }))
                      }
                      className="accent-amber-400"
                    />
                    <span>Tampilkan Logo Kiri</span>
                  </label>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => leftLogoInputRef.current?.click()}
                    className="px-2.5 py-1.5 text-[11px] font-bold bg-amber-400 hover:bg-amber-300 text-purple-950 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload Logo</span>
                  </button>
                  {kopDraft.kopLogoKiri && (
                    <button
                      type="button"
                      onClick={() =>
                        setKopDraft((prev) => ({ ...prev, kopLogoKiri: '' }))
                      }
                      className="px-2 py-1.5 text-[11px] font-bold bg-purple-900 hover:bg-purple-800 text-purple-200 rounded-lg flex items-center gap-1 cursor-pointer"
                      title="Kembalikan ke logo bawaan"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="bg-purple-950/60 border border-purple-800 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-300 block">
                    Logo Kanan (Tut Wuri Handayani / Sekolah)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-purple-200 mt-0.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={kopDraft.kopShowLogoKanan !== false}
                      onChange={(e) =>
                        setKopDraft((prev) => ({
                          ...prev,
                          kopShowLogoKanan: e.target.checked,
                        }))
                      }
                      className="accent-amber-400"
                    />
                    <span>Tampilkan Logo Kanan</span>
                  </label>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => rightLogoInputRef.current?.click()}
                    className="px-2.5 py-1.5 text-[11px] font-bold bg-amber-400 hover:bg-amber-300 text-purple-950 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload Logo</span>
                  </button>
                  {kopDraft.kopLogoKanan && (
                    <button
                      type="button"
                      onClick={() =>
                        setKopDraft((prev) => ({ ...prev, kopLogoKanan: '' }))
                      }
                      className="px-2 py-1.5 text-[11px] font-bold bg-purple-900 hover:bg-purple-800 text-purple-200 rounded-lg flex items-center gap-1 cursor-pointer"
                      title="Kembalikan ke logo Tut Wuri Handayani bawaan"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setKopDraft(profile);
                  setIsKopEditorOpen(false);
                }}
                className="px-3 py-1.5 text-xs font-bold bg-purple-900/80 hover:bg-purple-800 text-purple-200 rounded-xl flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal</span>
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-black bg-amber-400 hover:bg-amber-300 text-purple-950 rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan Kop Sekolah</span>
              </button>
            </div>
          </form>
        )}

        {/* Dropdown & Quick Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-purple-800/80">
          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-amber-300">
                Pilih dari Daftar Bukti BKU:
              </label>
              {selectedTx?.subItems && selectedTx.subItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => openNotaModal(selectedTx)}
                  className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-purple-950 transition flex items-center gap-1 shadow-xs cursor-pointer active:scale-95"
                  title="Lihat rincian barang belanja nota ini"
                >
                  <Eye className="w-3 h-3 text-purple-950" />
                  <span>Lihat {selectedTx.subItems.length} Item Barang Nota</span>
                </button>
              )}
            </div>
            <select
              value={selectedTx?.id || ''}
              onChange={(e) => {
                setSelectedTransactionForKwitansi(e.target.value);
                setCustomPenerima('');
                setCustomTanggalLunas('');
              }}
              className="w-full text-xs sm:text-sm font-bold border-2 border-amber-400 rounded-xl p-2.5 bg-white text-slate-950 focus:ring-2 focus:ring-amber-500 focus:outline-hidden cursor-pointer"
            >
              {expenseTransactions.map((tx) => (
                <option key={tx.id} value={tx.id} className="text-slate-950 font-bold">
                  {tx.nomorBukti ? `[${tx.nomorBukti}]` : '[NON-BKU]'} {formatToSlashDate(tx.tanggal)} - {tx.uraian} ({formatRupiahBulat(tx.pengeluaran)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-amber-300 mb-1">
              Sesuaikan Nama Penerima:
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={customPenerima}
                placeholder={selectedTx?.penerima || 'Nama penerima / pihak ketiga'}
                onChange={(e) => setCustomPenerima(e.target.value)}
                className="w-full text-xs font-bold border-2 border-amber-400 rounded-xl px-3 py-2 bg-white text-slate-950 placeholder:text-slate-400 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
              />
              {customPenerima && (
                <button
                  onClick={handleSaveToTx}
                  className="shrink-0 bg-amber-400 text-purple-950 hover:bg-amber-300 text-xs px-3 py-1.5 rounded-xl font-bold transition"
                  title="Simpan ke data pembukuan"
                >
                  Simpan
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Kwitansi Sheet */}
      <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-md border border-slate-300 p-8 sm:p-12 print:shadow-none print:border-none print:p-0 print:w-full print:max-w-none text-black font-sans sheet-paper">
        {/* Kop Surat Sekolah */}
        {showKopSekolah && (
          <KopSekolahHeader profile={effectiveKopProfile} className="mb-6" />
        )}

        {/* Header Title */}
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-black tracking-wider uppercase underline underline-offset-8 decoration-2 text-black">
            KWITANSI
          </h1>
        </div>

        {/* Data Rows */}
        <div className="space-y-4 text-xs sm:text-sm md:text-base leading-relaxed text-black">
          {/* Nomor Bukti / Kwitansi */}
          <div className="flex items-start text-black">
            <span className="w-48 sm:w-56 font-bold shrink-0 text-black">Nomor Bukti / Kwitansi</span>
            <span className="shrink-0 mr-3 text-black">:</span>
            <span className="font-mono font-bold text-black">
              {selectedTx?.nomorBukti || 'KW-001'}
            </span>
          </div>

          {/* Sudah Terima Dari */}
          <div className="flex items-start text-black">
            <span className="w-48 sm:w-56 font-bold shrink-0 text-black">Sudah Terima Dari</span>
            <span className="shrink-0 mr-3 text-black">:</span>
            <span className="font-bold uppercase text-black">
              Bendahara DAK {effectiveKopProfile.namaSekolah}
            </span>
          </div>

          {/* Jumlah Uang Terbilang (Fixes the #NAME? error in Excel!) */}
          <div className="flex items-start py-1 text-black">
            <span className="w-48 sm:w-56 font-bold shrink-0 text-black">Jumlah Uang Terbilang</span>
            <span className="shrink-0 mr-3 text-black">:</span>
            <div className="bg-slate-50/80 print:bg-transparent border border-slate-300 print:border-none px-3 py-1.5 rounded-lg flex-1">
              <span className="font-bold italic text-black text-xs sm:text-sm">
                "{terbilangText}"
              </span>
            </div>
          </div>

          {/* Untuk Pembayaran */}
          <div className="flex items-start text-black">
            <span className="w-48 sm:w-56 font-bold shrink-0 text-black">Untuk Pembayaran</span>
            <span className="shrink-0 mr-3 text-black">:</span>
            <span className="font-semibold text-black flex-1">
              {selectedTx?.uraian || '-'}
            </span>
          </div>

          {/* Kotak Nominal Jumlah */}
          <div className="flex items-center pt-4 pb-2 text-black">
            <span className="w-48 sm:w-56 font-bold text-lg sm:text-xl shrink-0 text-black">
              Jumlah
            </span>
            <span className="shrink-0 mr-3 text-lg font-bold text-black">:</span>
            <div className="border-2 border-slate-900 bg-slate-100/60 print:bg-transparent px-5 py-2.5 rounded-lg inline-block">
              <span className="text-xl sm:text-2xl font-black font-mono tracking-tight text-black">
                Rp {nominal.toLocaleString('id-ID')}
              </span>
            </div>
          </div>
        </div>

        {/* Tanda Tangan 4 Pihak: Ketua P2SP, Kepala Sekolah, Bendahara, Yang Menerima */}
        <div className="mt-12 sm:mt-16 pt-6 border-t-2 border-slate-900 text-xs sm:text-sm break-inside-avoid text-black">
          <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-3 sm:gap-4 text-center">
            {/* Pihak 1: Ketua P2SP */}
            <div className="flex flex-col justify-between min-h-[145px]">
              <div>
                <p className="font-bold text-black">Mengetahui :</p>
                <p className="font-black uppercase tracking-wide text-black">
                  Ketua P2SP
                </p>
              </div>
              <div className="pt-16">
                <p className="font-bold underline uppercase text-black leading-tight">
                  {effectiveKopProfile.namaKetuaP2S ||
                    effectiveKopProfile.namaPanitia ||
                    '...........................'}
                </p>
                <p className="text-[11px] sm:text-xs text-black font-medium">
                  &nbsp;
                </p>
              </div>
            </div>

            {/* Pihak 2: Setuju Bayar (Kepala Sekolah) */}
            <div className="flex flex-col justify-between min-h-[145px]">
              <div>
                <p className="font-bold text-black">Setuju Bayar :</p>
                <p className="font-black uppercase tracking-wide text-black">
                  Kepala Sekolah
                </p>
              </div>
              <div className="pt-16">
                <p className="font-bold underline uppercase text-black leading-tight">
                  {effectiveKopProfile.namaKepalaSekolah}
                </p>
                <p className="font-mono text-[11px] sm:text-xs text-black font-semibold">
                  NIP. {effectiveKopProfile.nipKepalaSekolah}
                </p>
              </div>
            </div>

            {/* Pihak 3: Lunas Bayar (Bendahara) */}
            <div className="flex flex-col justify-between min-h-[145px]">
              <div>
                <p className="font-bold text-black">
                  Lunas Bayar : <span className="italic font-normal">Lunas</span>
                </p>
                <p className="font-black uppercase tracking-wide text-black">
                  Bendahara
                </p>
              </div>
              <div className="pt-16">
                <p className="font-bold underline uppercase text-black leading-tight">
                  {effectiveKopProfile.namaBendahara}
                </p>
                <p className="font-mono text-[11px] sm:text-xs text-black font-semibold">
                  NIP. {effectiveKopProfile.nipBendahara}
                </p>
              </div>
            </div>

            {/* Pihak 4: Yang Menerima */}
            <div className="flex flex-col justify-between min-h-[145px]">
              <div>
                <p className="font-bold text-black">
                  {effectiveKopProfile.tempatPelunasan}, {displayTanggalLunas}
                </p>
                <p className="font-black uppercase tracking-wide text-black">
                  Yang Menerima
                </p>
              </div>
              <div className="pt-16">
                <p className="font-bold underline text-black leading-tight">
                  {displayPenerima}
                </p>
                <p className="text-[11px] sm:text-xs text-black font-medium">
                  Tanda Tangan &amp; Nama Terang
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
