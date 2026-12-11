import React from 'react';
import { useLpjStore } from '../store/lpjStore';
import { DaftarBahanTab } from './DaftarBahanTab';
import { DaftarTukangTab } from './DaftarTukangTab';
import {
  Users,
  PackageCheck,
} from 'lucide-react';
import { formatRupiah } from '../utils/calculations';
import { extractDaftarBahan, calculateUpahJumlah } from '../utils/bahanTukangUtils';

export const DaftarBarangView: React.FC = () => {
  const {
    activeTab,
    activeSubTabDaftarBarang,
    transactions,
    customBahanList,
    absenTukangList,
    selectedAbsenWeekId,
  } = useLpjStore();

  const currentMode =
    activeTab === 'daftar-tukang'
      ? 'tukang'
      : activeTab === 'daftar-barang'
      ? 'bahan'
      : activeSubTabDaftarBarang;

  // Summary counts
  const bahanList = extractDaftarBahan(transactions, true);
  const totalBahanCount = bahanList.length + customBahanList.length;
  const totalBahanRp = [...bahanList, ...customBahanList].reduce(
    (acc, b) => acc + b.total,
    0
  );

  const currentAbsen =
    absenTukangList.find((w) => w.id === selectedAbsenWeekId) ||
    absenTukangList[0];
  const totalTukangCount = currentAbsen?.pekerja.length || 0;
  const totalUpahMingguan =
    currentAbsen?.pekerja.reduce((acc, p) => acc + calculateUpahJumlah(p), 0) || 0;

  return (
    <div className="space-y-6">
      {/* Top Banner & Header (Hidden on Print) */}
      <div className="bg-gradient-to-r from-[#2a0845] via-[#200536] to-[#160326] border border-amber-400/30 rounded-2xl p-5 sm:p-6 shadow-xl print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-xs font-bold text-amber-400 uppercase tracking-widest mb-1.5">
              {currentMode === 'tukang' ? (
                <Users className="w-4 h-4" />
              ) : (
                <PackageCheck className="w-4 h-4" />
              )}
              <span>
                {currentMode === 'tukang'
                  ? 'Lampiran DAK Fisik • Absen & Upah Tenaga Kerja'
                  : 'Lampiran DAK Fisik • Realisasi Belanja Bahan'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {currentMode === 'tukang'
                ? 'Daftar Tukang & Absen Harian Upah Kerja'
                : 'Daftar Barang / Belanja Material'}
            </h1>
            <p className="text-xs sm:text-sm text-purple-200/80 mt-1 max-w-2xl">
              {currentMode === 'tukang'
                ? 'Lembar absen harian upah tukang, kepala tukang, dan pekerja sesuai format SPJ DAK Fisik.'
                : 'Rekapitulasi resmi daftar bahan material belanja dari BKU Tunai sesuai format SPJ DAK Fisik.'}
            </p>
          </div>

          {/* Quick Stat Badges */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3">
            <div className="bg-[#180526]/80 border border-amber-400/30 rounded-xl p-3 flex-1 min-w-[140px]">
              <div className="text-[11px] text-purple-300 font-medium">Bahan Material:</div>
              <div className="text-sm sm:text-base font-extrabold text-amber-300 font-mono">
                {formatRupiah(totalBahanRp)}
              </div>
              <div className="text-[10px] text-purple-400 mt-0.5">
                {totalBahanCount} Item Terdaftar
              </div>
            </div>

            <div className="bg-[#180526]/80 border border-amber-400/30 rounded-xl p-3 flex-1 min-w-[140px]">
              <div className="text-[11px] text-purple-300 font-medium">Upah Tukang (Mingguan):</div>
              <div className="text-sm sm:text-base font-extrabold text-cyan-300 font-mono">
                {formatRupiah(totalUpahMingguan)}
              </div>
              <div className="text-[10px] text-purple-400 mt-0.5">
                {totalTukangCount} Tenaga Kerja
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Render Subtab Component */}
      <div className="print:m-0">
        {currentMode === 'bahan' ? <DaftarBahanTab /> : <DaftarTukangTab />}
      </div>
    </div>
  );
};
