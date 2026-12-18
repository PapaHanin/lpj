import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Upload,
  HardHat,
  Package,
  ChevronDown,
  ChevronUp,
  Trash2,
  Search,
  AlertCircle,
  Loader2,
  Info,
  Plus,
  Building2,
} from 'lucide-react';
import { BangunanProyek, RabBuildingAcuan, RabPdfAcuanSummary } from '../types';
import { useLpjStore } from '../store/lpjStore';
import { formatRupiahBulat } from '../utils/terbilang';
import { parseRabPdfLocallyInBrowser } from '../utils/clientRabPdfParser';

interface RabPdfAcuanPanelProps {
  currentBangunan: BangunanProyek;
  realizedUpahBangunanIni: number;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const sliceSize = 0x4000; // 16 KB per slice to avoid call stack limits
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const sub = bytes.subarray(i, i + sliceSize);
    binary += String.fromCharCode.apply(null, Array.from(sub));
  }
  return btoa(binary);
}

async function fetchJsonWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 2
): Promise<any> {
  let lastErr: any = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        cache: 'no-store',
      });
      const contentType = response.headers.get('content-type') || '';
      const rawText = await response.text();
      let json: any = null;
      if (contentType.includes('application/json') || rawText.trim().startsWith('{')) {
        try {
          json = JSON.parse(rawText);
        } catch {
          json = null;
        }
      }
      if (!response.ok) {
        const errMsg =
          json?.error ||
          (response.status === 413
            ? 'Ukuran paket unggahan melebihi batas proxy server.'
            : `Server mengembalikan status ${response.status} (${url}).`);
        const err: any = new Error(errMsg);
        err.status = response.status;
        err.noRetry =
          response.status >= 400 &&
          response.status < 500 &&
          response.status !== 408 &&
          response.status !== 429;
        throw err;
      }
      if (!json) {
        throw new Error('Respons server bukan JSON yang valid.');
      }
      return json;
    } catch (err: any) {
      lastErr = err;
      if (err?.noRetry || attempt >= maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function analyzeViaServerEndpoints(
  file: File,
  bytes: Uint8Array,
  onProgress: (msg: string) => void
): Promise<RabPdfAcuanSummary> {
  const CHUNK_SIZE = 512 * 1024;
  const totalChunks = Math.max(1, Math.ceil(bytes.length / CHUNK_SIZE));

  onProgress(`Menyiapkan unggahan PDF (${totalChunks} bagian)...`);
  try {
    const startRes = await fetchJsonWithRetry('/api/rab/upload-start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        totalChunks,
      }),
    });

    const jobId = startRes?.jobId;
    if (!jobId) {
      throw new Error('Gagal memulai sesi unggahan ke server.');
    }

    for (let idx = 0; idx < totalChunks; idx++) {
      const start = idx * CHUNK_SIZE;
      const end = Math.min(bytes.length, start + CHUNK_SIZE);
      const chunkBytes = bytes.subarray(start, end);
      const chunkB64 = uint8ToBase64(chunkBytes);

      onProgress(`Mengunggah PDF (${idx + 1}/${totalChunks} bagian)...`);
      await fetchJsonWithRetry('/api/rab/upload-chunk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId,
          chunkIndex: idx,
          data: chunkB64,
        }),
      });
    }

    onProgress('Mengirim permintaan analisis AI (harap tunggu sebentar)...');
    await fetchJsonWithRetry('/api/rab/upload-finish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId }),
    });

    const maxPolls = 120;
    for (let poll = 0; poll < maxPolls; poll++) {
      await new Promise((r) => setTimeout(r, 1500));
      onProgress(
        `Sedang membaca isi RAB PDF & menghitung % upah dan bahan (${Math.round(
          (poll + 1) * 1.5
        )} dtk)...`
      );

      const statusRes = await fetchJsonWithRetry(
        `/api/rab/job/${encodeURIComponent(jobId)}`,
        {
          method: 'GET',
        }
      );

      if (statusRes?.status === 'done' && statusRes?.data) {
        return statusRes.data as RabPdfAcuanSummary;
      }
      if (statusRes?.status === 'error') {
        throw new Error(
          statusRes?.error || 'Gagal membaca dokumen RAB PDF di server.'
        );
      }
    }

    throw new Error(
      'Proses pembacaan PDF melebihi batas waktu tunggu. Silakan coba lagi.'
    );
  } catch (chunkErr: any) {
    // Jika endpoint chunked 404 (mis. server versi lama hanya punya /api/rab/analyze-pdf)
    if (chunkErr?.status === 404) {
      onProgress('Mencoba jalur unggahan langsung ke server...');
      const directRes = await fetchJsonWithRetry('/api/rab/analyze-pdf', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/pdf',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: bytes.slice().buffer,
      }, 0);
      if (directRes?.data) {
        return directRes.data as RabPdfAcuanSummary;
      }
    }
    throw chunkErr;
  }
}

export const RabPdfAcuanPanel: React.FC<RabPdfAcuanPanelProps> = ({
  currentBangunan,
  realizedUpahBangunanIni,
}) => {
  const {
    rabPdfAcuan,
    rabBangunanMapping,
    setRabPdfAcuan,
    mapBangunanToRab,
    removeRabBuildingAcuan,
    clearRabPdfAcuan,
    showToast,
  } = useLpjStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadMode, setUploadMode] = useState<'replace' | 'append'>('replace');
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [progressText, setProgressText] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [materialSearch, setMaterialSearch] = useState<string>('');
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const rabBuildings: RabBuildingAcuan[] = rabPdfAcuan?.bangunan || [];

  const selectedRabBuilding: RabBuildingAcuan | null = useMemo(() => {
    if (rabBuildings.length === 0) return null;
    const mappedId = rabBangunanMapping?.[currentBangunan.id];
    const matched = mappedId ? rabBuildings.find((b) => b.id === mappedId) : undefined;
    return matched || rabBuildings[0];
  }, [rabBuildings, rabBangunanMapping, currentBangunan.id]);

  const filteredBahanList = useMemo(() => {
    if (!selectedRabBuilding) return [];
    const q = materialSearch.trim().toLowerCase();
    const list = selectedRabBuilding.daftarBahanDipakai || [];
    if (!q) return list;
    return list.filter(
      (item) =>
        item.nama.toLowerCase().includes(q) ||
        (item.kategori || '').toLowerCase().includes(q) ||
        (item.satuan || '').toLowerCase().includes(q)
    );
  }, [selectedRabBuilding, materialSearch]);

  const handleTriggerUpload = (mode: 'replace' | 'append') => {
    setUploadMode(mode);
    setErrorMessage(null);
    setConfirmClear(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setErrorMessage('Mohon pilih file RAB dalam format PDF (.pdf).');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage('Ukuran file PDF melebihi batas maksimal 25 MB.');
      return;
    }

    setErrorMessage(null);
    setIsUploading(true);
    setProgressText('Membaca file PDF dari perangkat...');
    setIsExpanded(true);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);

      // Validasi awal header %PDF di browser
      const header = String.fromCharCode.apply(null, Array.from(bytes.subarray(0, 5)));
      if (header !== '%PDF-') {
        throw new Error('File yang dipilih bukan dokumen PDF yang valid.');
      }

      // Bagi file menjadi potongan kecil atau fallback otomatis ke pembacaan PDF lokal jika API 404/offline
      let parsedSummary: RabPdfAcuanSummary;
      let usedLocalFallback = false;
      try {
        parsedSummary = await analyzeViaServerEndpoints(file, bytes, (msg) =>
          setProgressText(msg)
        );
      } catch (serverErr: any) {
        const rawErrMsg = String(serverErr?.message || '');
        const canFallbackLocal =
          serverErr?.status === 404 ||
          rawErrMsg === 'Failed to fetch' ||
          rawErrMsg.toLowerCase().includes('networkerror') ||
          rawErrMsg.includes('status 404');
        if (!canFallbackLocal) {
          throw serverErr;
        }
        setProgressText(
          'Endpoint server tidak tersedia (404) — membaca teks PDF langsung di browser...'
        );
        parsedSummary = await parseRabPdfLocallyInBrowser(file.name, bytes);
        usedLocalFallback = true;
      }

      setRabPdfAcuan(parsedSummary, {
        mode: uploadMode,
        targetBangunanId: currentBangunan.id,
      });
      setMaterialSearch('');

      showToast({
        type: 'success',
        title: 'Acuan RAB PDF Berhasil Dibaca',
        message: usedLocalFallback
          ? `${parsedSummary.bangunan.length} rincian bangunan diekstrak langsung di browser dari "${file.name}".`
          : `${parsedSummary.bangunan.length} rincian bangunan diekstrak dari "${file.name}" sebagai acuan % upah & daftar bahan.`,
      });
    } catch (err: any) {
      const rawMsg = String(err?.message || '');
      const friendlyMsg =
        rawMsg === 'Failed to fetch' || rawMsg.toLowerCase().includes('networkerror')
          ? 'Koneksi ke server terputus saat mengunggah PDF. Coba muat ulang halaman (F5) lalu unggah kembali.'
          : rawMsg || 'Terjadi kesalahan saat memproses dokumen RAB PDF.';
      setErrorMessage(friendlyMsg);
      showToast({
        type: 'error',
        title: 'Gagal Membaca RAB PDF',
        message: friendlyMsg,
      });
    } finally {
      setIsUploading(false);
      setProgressText('');
    }
  };

  const realizedVsRabPercent =
    selectedRabBuilding && selectedRabBuilding.totalUpahTukang > 0
      ? Math.round((realizedUpahBangunanIni / selectedRabBuilding.totalUpahTukang) * 1000) /
        10
      : 0;

  return (
    <div className="bg-gradient-to-r from-[#220738] via-[#280842] to-[#1b042d] border border-amber-400/40 rounded-2xl p-4 shadow-xl print:hidden space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs sm:text-sm font-extrabold text-white tracking-wide uppercase">
                Acuan RAB PDF (Referensi % Upah &amp; Bahan)
              </h3>
              {selectedRabBuilding && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 text-[11px] font-black rounded-md bg-amber-400 text-purple-950 font-mono">
                    Upah {selectedRabBuilding.persenUpahTukang.toFixed(1)}%
                  </span>
                  <span className="px-2 py-0.5 text-[11px] font-black rounded-md bg-emerald-400/20 text-emerald-300 border border-emerald-400/40 font-mono">
                    Bahan {selectedRabBuilding.persenBahan.toFixed(1)}%
                  </span>
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-purple-900/90 text-purple-200 border border-purple-700">
                    {selectedRabBuilding.daftarBahanDipakai.length} Item Bahan
                  </span>
                </div>
              )}
            </div>
            <p className="text-[11px] text-purple-200/85 mt-0.5 truncate">
              {rabPdfAcuan
                ? `File: ${rabPdfAcuan.fileName} • Hanya sebagai acuan saja (tidak mengubah BKU, pajak, atau daftar tukang)`
                : 'Unggah PDF RAB sekolah hanya sebagai acuan untuk melihat % upah tukang dan daftar bahan tiap bangunan.'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isUploading}
            onClick={() => handleTriggerUpload('replace')}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-purple-950 font-extrabold rounded-xl shadow-sm transition cursor-pointer"
            title="Unggah file RAB dalam format PDF"
          >
            {isUploading && uploadMode === 'replace' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>{rabPdfAcuan ? 'Ganti RAB PDF' : 'Upload RAB PDF'}</span>
          </button>

          {rabPdfAcuan && (
            <>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => handleTriggerUpload('append')}
                className="flex items-center space-x-1 px-2.5 py-1.5 text-xs bg-purple-900/80 hover:bg-purple-800 disabled:opacity-60 text-amber-300 border border-amber-400/40 font-bold rounded-xl transition cursor-pointer"
                title="Tambah file PDF RAB terpisah untuk bangunan lain"
              >
                {isUploading && uploadMode === 'append' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Tambah PDF Lain</span>
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="flex items-center space-x-1 px-2.5 py-1.5 text-xs bg-rose-950/70 hover:bg-rose-900/80 text-rose-200 border border-rose-500/40 font-semibold rounded-xl transition cursor-pointer"
                  title="Hapus acuan RAB PDF yang tersimpan"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              ) : (
                <div className="flex items-center gap-1 bg-rose-950/90 border border-rose-500/60 px-2 py-1 rounded-xl">
                  <span className="text-[11px] text-rose-200 font-bold px-1">
                    Hapus acuan?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearRabPdfAcuan();
                      setConfirmClear(false);
                    }}
                    className="px-2 py-0.5 text-[11px] bg-rose-500 hover:bg-rose-400 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Ya
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2 py-0.5 text-[11px] bg-purple-900 hover:bg-purple-800 text-purple-200 font-bold rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                className="flex items-center space-x-1 px-2.5 py-1.5 text-xs bg-purple-900/70 hover:bg-purple-800 text-purple-200 border border-purple-700 rounded-xl transition cursor-pointer font-semibold"
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Tutup</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Lihat Detail</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Loading Indicator */}
      {isUploading && (
        <div className="rounded-xl bg-purple-950/80 border border-amber-400/50 p-3 flex items-center gap-3 text-xs text-amber-200">
          <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
          <div>
            <span className="font-bold">
              {progressText || 'Sedang membaca dokumen RAB PDF...'}
            </span>{' '}
            <span className="text-purple-200">
              Menghitung % upah tukang, % bahan material, dan daftar bahan per bangunan.
            </span>
          </div>
        </div>
      )}

      {/* Error Message */}
      {errorMessage && (
        <div className="rounded-xl bg-rose-950/80 border border-rose-500/60 p-3 flex items-start gap-2.5 text-xs text-rose-100">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold text-rose-200">Gagal memproses PDF RAB</div>
            <p className="text-rose-100/90">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Detailed Acuan Content */}
      {rabPdfAcuan && selectedRabBuilding && isExpanded && (
        <div className="pt-3 border-t border-purple-800/70 space-y-4">
          {/* Reference Notice + Building Matcher */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#170426] border border-purple-800/80 rounded-xl p-3">
            <div className="flex items-start gap-2 text-xs text-purple-200">
              <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Ditampilkan <strong className="text-amber-300">hanya sebagai acuan</strong>{' '}
                untuk bangunan{' '}
                <strong className="text-white">{currentBangunan.nama}</strong>. Tidak
                mengubah transaksi BKU, pajak, atau daftar upah tukang.
              </span>
            </div>

            {rabBuildings.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-bold text-purple-300 flex items-center gap-1 whitespace-nowrap">
                  <Building2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Cocokkan RAB:</span>
                </span>
                <select
                  aria-label="Pilih rincian bangunan dari RAB PDF"
                  value={selectedRabBuilding.id}
                  onChange={(e) =>
                    mapBangunanToRab(currentBangunan.id, e.target.value)
                  }
                  className="bg-[#23063a] border border-amber-400/50 rounded-lg px-2.5 py-1 text-xs font-bold text-amber-200 focus:outline-none focus:border-amber-400 max-w-[260px] cursor-pointer"
                >
                  {rabBuildings.map((rb) => (
                    <option key={rb.id} value={rb.id}>
                      {rb.bangunanNama} (Upah {rb.persenUpahTukang.toFixed(1)}%)
                    </option>
                  ))}
                </select>
                {rabBuildings.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRabBuildingAcuan(selectedRabBuilding.id)}
                    className="p-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-500/30 cursor-pointer"
                    title="Hapus bangunan ini dari daftar acuan RAB"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 3 Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Upah Tukang */}
            <div className="rounded-xl bg-[#19042b] border border-amber-400/50 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <HardHat className="w-3.5 h-3.5 text-amber-400" />
                  <span>Acuan Upah Tukang</span>
                </span>
                <span className="text-lg font-black font-mono text-amber-300">
                  {selectedRabBuilding.persenUpahTukang.toFixed(1)}%
                </span>
              </div>
              <div className="text-base font-black font-mono text-white">
                {formatRupiahBulat(selectedRabBuilding.totalUpahTukang)}
              </div>
              <div className="text-[11px] text-purple-200/85">
                {realizedUpahBangunanIni > 0 && selectedRabBuilding.totalUpahTukang > 0 ? (
                  <span>
                    Realisasi absen bangunan ini:{' '}
                    <strong className="text-amber-300 font-mono">
                      {formatRupiahBulat(realizedUpahBangunanIni)}
                    </strong>{' '}
                    ({realizedVsRabPercent.toFixed(1)}% dr acuan upah)
                  </span>
                ) : (
                  <span>Persentase porsi upah tenaga kerja dari total RAB bangunan ini.</span>
                )}
              </div>
            </div>

            {/* Bahan Material */}
            <div className="rounded-xl bg-[#19042b] border border-emerald-400/40 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Acuan Bahan Material</span>
                </span>
                <span className="text-lg font-black font-mono text-emerald-300">
                  {selectedRabBuilding.persenBahan.toFixed(1)}%
                </span>
              </div>
              <div className="text-base font-black font-mono text-white">
                {formatRupiahBulat(selectedRabBuilding.totalBahan)}
              </div>
              <div className="text-[11px] text-purple-200/85">
                Terdiri dari{' '}
                <strong className="text-emerald-300">
                  {selectedRabBuilding.daftarBahanDipakai.length} jenis bahan
                </strong>{' '}
                yang tercantum pada bangunan ini.
              </div>
            </div>

            {/* Total Anggaran RAB Bangunan */}
            <div className="rounded-xl bg-[#19042b] border border-purple-700/80 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                  Total Anggaran di RAB
                </span>
                {selectedRabBuilding.persenLainnya > 0 && (
                  <span className="text-[11px] font-mono font-bold text-sky-300 bg-sky-500/15 px-2 py-0.5 rounded">
                    Lainnya {selectedRabBuilding.persenLainnya.toFixed(1)}%
                  </span>
                )}
              </div>
              <div className="text-base font-black font-mono text-white">
                {formatRupiahBulat(selectedRabBuilding.totalAnggaran)}
              </div>
              <div className="text-[11px] text-purple-200/85 truncate" title={selectedRabBuilding.bangunanNama}>
                Nama di RAB: <strong className="text-white">{selectedRabBuilding.bangunanNama}</strong>
              </div>
            </div>
          </div>

          {/* Stacked Proportion Bar */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between text-[11px] font-bold text-purple-200 gap-2">
              <span>Komposisi RAB Bangunan Ini:</span>
              <div className="flex flex-wrap items-center gap-3 font-mono">
                <span className="flex items-center gap-1 text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" />
                  Upah {selectedRabBuilding.persenUpahTukang.toFixed(1)}%
                </span>
                <span className="flex items-center gap-1 text-emerald-300">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400 inline-block" />
                  Bahan {selectedRabBuilding.persenBahan.toFixed(1)}%
                </span>
                {selectedRabBuilding.persenLainnya > 0 && (
                  <span className="flex items-center gap-1 text-sky-300">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-400 inline-block" />
                    Alat/Lainnya {selectedRabBuilding.persenLainnya.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
            <div className="w-full h-3 bg-purple-950 rounded-full overflow-hidden border border-purple-800 flex">
              {selectedRabBuilding.persenUpahTukang > 0 && (
                <div
                  className="h-full bg-amber-400 transition-all duration-300"
                  style={{ width: `${Math.min(100, selectedRabBuilding.persenUpahTukang)}%` }}
                  title={`Upah Tukang ${selectedRabBuilding.persenUpahTukang.toFixed(1)}%`}
                />
              )}
              {selectedRabBuilding.persenBahan > 0 && (
                <div
                  className="h-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${Math.min(100, selectedRabBuilding.persenBahan)}%` }}
                  title={`Bahan Material ${selectedRabBuilding.persenBahan.toFixed(1)}%`}
                />
              )}
              {selectedRabBuilding.persenLainnya > 0 && (
                <div
                  className="h-full bg-sky-400 transition-all duration-300"
                  style={{ width: `${Math.min(100, selectedRabBuilding.persenLainnya)}%` }}
                  title={`Alat / Lainnya ${selectedRabBuilding.persenLainnya.toFixed(1)}%`}
                />
              )}
            </div>
          </div>

          {/* Daftar Bahan yang Dipakai pada Bangunan Ini */}
          <div className="bg-[#160324] border border-purple-800/80 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-purple-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-purple-950/60">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs font-extrabold text-white uppercase tracking-wide">
                  Daftar Bahan yang Dipakai (Acuan RAB)
                </span>
                <span className="text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-md">
                  {filteredBahanList.length} / {selectedRabBuilding.daftarBahanDipakai.length} item
                </span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-purple-300 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={materialSearch}
                  onChange={(e) => setMaterialSearch(e.target.value)}
                  placeholder="Cari nama bahan..."
                  className="bg-[#210737] border border-purple-700/80 rounded-lg pl-8 pr-3 py-1 text-xs text-white placeholder-purple-300/60 focus:outline-none focus:border-amber-400 w-full sm:w-56"
                />
              </div>
            </div>

            {filteredBahanList.length === 0 ? (
              <div className="p-4 text-center text-xs text-purple-300">
                {selectedRabBuilding.daftarBahanDipakai.length === 0
                  ? 'Tidak ada rincian item bahan yang ditemukan pada bangunan ini.'
                  : `Tidak ada bahan yang cocok dengan pencarian "${materialSearch}".`}
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-purple-950/90 text-amber-300 sticky top-0 text-[11px] uppercase font-bold border-b border-purple-800">
                    <tr>
                      <th className="py-2 px-3 w-10 text-center">No</th>
                      <th className="py-2 px-3">Nama Bahan Material</th>
                      <th className="py-2 px-3">Volume &amp; Satuan</th>
                      <th className="py-2 px-3">Kategori</th>
                      <th className="py-2 px-3 text-right">Estimasi RAB</th>
                      <th className="py-2 px-3 text-right w-20">Porsi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-900/60">
                    {filteredBahanList.map((item, idx) => (
                      <tr
                        key={`${item.nama}-${idx}`}
                        className="hover:bg-purple-900/35 transition"
                      >
                        <td className="py-2 px-3 text-center font-mono text-purple-300">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-semibold text-white">
                          {item.nama}
                        </td>
                        <td className="py-2 px-3 font-mono text-purple-200">
                          {item.volume !== undefined
                            ? `${item.volume.toLocaleString('id-ID')} ${item.satuan || ''}`.trim()
                            : item.satuan || '-'}
                        </td>
                        <td className="py-2 px-3">
                          <span className="px-2 py-0.5 rounded bg-purple-900/80 text-purple-200 text-[10px] font-semibold">
                            {item.kategori || 'Bahan'}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-emerald-300">
                          {item.subtotal > 0 ? formatRupiahBulat(item.subtotal) : '-'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-amber-300">
                          {item.persen !== undefined && item.persen > 0
                            ? `${item.persen.toFixed(1)}%`
                            : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {selectedRabBuilding.catatan && (
              <div className="px-3.5 py-2 border-t border-purple-900/70 bg-purple-950/40 text-[11px] text-purple-200/85">
                <strong className="text-amber-300">Catatan RAB:</strong>{' '}
                {selectedRabBuilding.catatan}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
