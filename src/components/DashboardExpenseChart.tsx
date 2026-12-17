import React, { useMemo, useState } from 'react';
import { PieChart, BarChart3, HardHat, Layers, Package, FileText } from 'lucide-react';
import { MasterBahanItem, Transaction } from '../types';
import { buildExpenseAnalytics, ExpenseCategoryStat } from '../utils/expenseAnalytics';
import { formatRupiahBulat } from '../utils/terbilang';
import { useLpjStore } from '../store/lpjStore';

interface DashboardExpenseChartProps {
  transactions: Transaction[];
  masterBahanList: MasterBahanItem[];
}

type DetailTab = 'kategori' | 'subkategori' | 'top_item';

export const DashboardExpenseChart: React.FC<DashboardExpenseChartProps> = ({
  transactions,
  masterBahanList,
}) => {
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [detailTab, setDetailTab] = useState<DetailTab>('kategori');
  const [hoveredCatId, setHoveredCatId] = useState<string | null>(null);
  const { rabPdfAcuan, setActiveTab } = useLpjStore();

  const rabSummaryTotals = useMemo(() => {
    if (!rabPdfAcuan || !rabPdfAcuan.bangunan || rabPdfAcuan.bangunan.length === 0) {
      return null;
    }
    const totalAnggaran = rabPdfAcuan.bangunan.reduce((s, b) => s + (b.totalAnggaran || 0), 0);
    const totalUpah = rabPdfAcuan.bangunan.reduce((s, b) => s + (b.totalUpahTukang || 0), 0);
    const totalBahan = rabPdfAcuan.bangunan.reduce((s, b) => s + (b.totalBahan || 0), 0);
    if (totalAnggaran > 0) {
      return {
        persenUpah: Math.round((totalUpah / totalAnggaran) * 1000) / 10,
        persenBahan: Math.round((totalBahan / totalAnggaran) * 1000) / 10,
        bangunanCount: rabPdfAcuan.bangunan.length,
        fileName: rabPdfAcuan.fileName,
      };
    }
    const avgUpah =
      rabPdfAcuan.bangunan.reduce((s, b) => s + (b.persenUpahTukang || 0), 0) /
      rabPdfAcuan.bangunan.length;
    const avgBahan =
      rabPdfAcuan.bangunan.reduce((s, b) => s + (b.persenBahan || 0), 0) /
      rabPdfAcuan.bangunan.length;
    return {
      persenUpah: Math.round(avgUpah * 10) / 10,
      persenBahan: Math.round(avgBahan * 10) / 10,
      bangunanCount: rabPdfAcuan.bangunan.length,
      fileName: rabPdfAcuan.fileName,
    };
  }, [rabPdfAcuan]);

  const analytics = useMemo(
    () => buildExpenseAnalytics(transactions, masterBahanList, monthFilter),
    [transactions, masterBahanList, monthFilter]
  );

  const activeCategories = useMemo(
    () => analytics.categories.filter((c) => c.amount > 0),
    [analytics.categories]
  );

  const focusedCategory: ExpenseCategoryStat | null = useMemo(() => {
    if (!hoveredCatId) return null;
    return activeCategories.find((c) => c.id === hoveredCatId) || null;
  }, [hoveredCatId, activeCategories]);

  // SVG Donut geometry
  const size = 240;
  const center = size / 2;
  const radius = 86;
  const strokeWidth = 30;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    let cumulativeFraction = 0;
    return activeCategories.map((cat) => {
      const fraction =
        analytics.totalBelanja > 0 ? cat.amount / analytics.totalBelanja : 0;
      const dashLength = fraction * circumference;
      const gap = activeCategories.length > 1 ? Math.min(3, dashLength * 0.15) : 0;
      const visibleDash = Math.max(0, dashLength - gap);
      const dashOffset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;
      return {
        cat,
        visibleDash,
        dashOffset,
      };
    });
  }, [activeCategories, analytics.totalBelanja, circumference]);

  const upah = analytics.upahStat;

  return (
    <section
      aria-label="Grafik Komposisi Realisasi Belanja"
      className="bg-[#220738] rounded-2xl border-2 border-amber-400/30 shadow-xl overflow-hidden text-white"
    >
      {/* Header Ribbon */}
      <div className="p-4 sm:p-5 border-b border-purple-800/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-gradient-to-r from-[#280843] to-[#1d0530]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <PieChart className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="font-black text-white text-sm sm:text-base tracking-tight">
              Grafik Komposisi &amp; Persentase Belanja
            </h2>
            <span className="text-[11px] font-bold bg-amber-400/15 text-amber-300 border border-amber-400/35 px-2.5 py-0.5 rounded-md">
              {analytics.txCount} Transaksi Belanja
            </span>
          </div>
          <p className="text-xs text-purple-200/85">
            Dihitung otomatis dari rincian nota &amp; BKU yang sudah diinput (Upah Tukang, Batu, Pasir, Bahan Material, Alat &amp; Operasional).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month filter */}
          <select
            aria-label="Filter Bulan Grafik Belanja"
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setHoveredCatId(null);
            }}
            className="bg-[#160425] text-amber-200 border border-amber-400/40 rounded-xl px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-amber-400 cursor-pointer"
          >
            <option value="ALL">Semua Bulan ({analytics.availableMonths.length || 1})</option>
            {analytics.availableMonths.map((m) => (
              <option key={m} value={m}>
                Bulan: {m}
              </option>
            ))}
          </select>

          {/* View Switcher */}
          <div className="inline-flex bg-[#160425] p-1 rounded-xl border border-purple-800">
            <button
              type="button"
              onClick={() => setDetailTab('kategori')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                detailTab === 'kategori'
                  ? 'bg-amber-400 text-purple-950 shadow-xs'
                  : 'text-purple-200 hover:text-amber-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Kategori</span>
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('subkategori')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                detailTab === 'subkategori'
                  ? 'bg-amber-400 text-purple-950 shadow-xs'
                  : 'text-purple-200 hover:text-amber-300'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Rincian Jenis</span>
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('top_item')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                detailTab === 'top_item'
                  ? 'bg-amber-400 text-purple-950 shadow-xs'
                  : 'text-purple-200 hover:text-amber-300'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Item Terbesar</span>
            </button>
          </div>
        </div>
      </div>

      {analytics.totalBelanja <= 0 ? (
        <div className="p-8 text-center space-y-2">
          <PieChart className="w-10 h-10 text-purple-400/60 mx-auto" />
          <p className="text-sm font-bold text-purple-100">
            Belum ada data pengeluaran belanja tercatat{monthFilter !== 'ALL' ? ` untuk ${monthFilter}` : ''}.
          </p>
          <p className="text-xs text-purple-300">
            Grafik persentase bahan material, batu, pasir, dan upah tukang akan otomatis muncul setelah transaksi belanja diinput.
          </p>
        </div>
      ) : (
        <div className="p-4 sm:p-6 space-y-5">
          {/* Highlight Strip: Upah Tukang + Top Categories */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {analytics.categories.map((cat) => {
              const isUpah = cat.id === 'upah';
              const isSelected = hoveredCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onMouseEnter={() => setHoveredCatId(cat.id)}
                  onMouseLeave={() => setHoveredCatId(null)}
                  onClick={() =>
                    setHoveredCatId((prev) => (prev === cat.id ? null : cat.id))
                  }
                  className={`text-left rounded-xl p-3 border transition cursor-pointer ${
                    isSelected
                      ? 'bg-purple-900/90 border-amber-400 shadow-md shadow-amber-400/15'
                      : isUpah
                      ? 'bg-[#2c0a49] border-amber-400/60 hover:border-amber-400'
                      : 'bg-[#1a052d] border-purple-800/80 hover:border-amber-400/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-purple-100 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate">{cat.shortLabel}</span>
                    </span>
                    {isUpah && (
                      <HardHat className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <div
                    className="mt-1.5 text-lg sm:text-xl font-black font-mono tracking-tight"
                    style={{ color: cat.color }}
                  >
                    {cat.percentOfSpending.toFixed(1)}%
                  </div>
                  <div className="text-[11px] font-mono text-purple-200/90 truncate">
                    {formatRupiahBulat(cat.amount)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Main Chart Area: Donut (Left) + Detailed Breakdown Bars (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Donut Chart & Upah Tukang Callout */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center bg-[#180428] rounded-2xl p-5 border border-purple-800/70 space-y-4">
              <div className="relative flex items-center justify-center">
                <svg
                  width={size}
                  height={size}
                  viewBox={`0 0 ${size} ${size}`}
                  className="overflow-visible"
                  role="img"
                  aria-label="Diagram Donat Persentase Belanja"
                >
                  {/* Track */}
                  <circle
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke="#2f0b4d"
                    strokeWidth={strokeWidth}
                  />

                  {/* Slices */}
                  <g transform={`rotate(-90 ${center} ${center})`}>
                    {segments.map(({ cat, visibleDash, dashOffset }) => {
                      const isDimmed =
                        hoveredCatId !== null && hoveredCatId !== cat.id;
                      const isHovered = hoveredCatId === cat.id;
                      return (
                        <circle
                          key={cat.id}
                          cx={center}
                          cy={center}
                          r={radius}
                          fill="none"
                          stroke={cat.color}
                          strokeWidth={isHovered ? strokeWidth + 6 : strokeWidth}
                          strokeDasharray={`${visibleDash} ${circumference}`}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="butt"
                          opacity={isDimmed ? 0.35 : 1}
                          className="transition-all duration-200 cursor-pointer"
                          onMouseEnter={() => setHoveredCatId(cat.id)}
                          onMouseLeave={() => setHoveredCatId(null)}
                          onClick={() =>
                            setHoveredCatId((prev) =>
                              prev === cat.id ? null : cat.id
                            )
                          }
                        />
                      );
                    })}
                  </g>
                </svg>

                {/* Center KPI Readout */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
                  {focusedCategory ? (
                    <>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                        {focusedCategory.shortLabel}
                      </span>
                      <span
                        className="text-2xl font-black font-mono leading-tight mt-0.5"
                        style={{ color: focusedCategory.color }}
                      >
                        {focusedCategory.percentOfSpending.toFixed(1)}%
                      </span>
                      <span className="text-[11px] font-mono font-bold text-white mt-0.5">
                        {formatRupiahBulat(focusedCategory.amount)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Total Belanja
                      </span>
                      <span className="text-sm sm:text-base font-black font-mono text-white leading-tight mt-0.5">
                        {formatRupiahBulat(analytics.totalBelanja)}
                      </span>
                      <span className="text-[10px] text-purple-300 mt-1">
                        Arahkan kursor ke warna
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Dedicated Upah Tukang Status Callout */}
              <div className="w-full rounded-xl bg-gradient-to-r from-amber-400/15 to-amber-500/10 border border-amber-400/45 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-400 text-purple-950 flex items-center justify-center shrink-0 shadow-xs">
                    <HardHat className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-amber-300">
                      Porsi Upah Tukang Saat Ini
                    </div>
                    <div className="text-[11px] text-purple-200 truncate">
                      {formatRupiahBulat(upah.amount)}
                      {analytics.totalPenerimaan > 0 &&
                        ` • ${upah.percentOfBudget.toFixed(1)}% dari Pagu Dana Masuk`}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-black font-mono text-amber-300">
                    {upah.percentOfSpending.toFixed(1)}%
                  </div>
                  <div className="text-[10px] text-purple-300">dr Total Belanja</div>
                </div>
              </div>

              {rabSummaryTotals && (
                <button
                  type="button"
                  onClick={() => setActiveTab('daftar-tukang')}
                  className="w-full text-left rounded-xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-400/35 px-3.5 py-2 flex items-center justify-between gap-2 transition cursor-pointer"
                  title="Lihat detail acuan RAB PDF per bangunan di menu Daftar Upah Tukang"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-emerald-300 truncate">
                        Acuan RAB PDF ({rabSummaryTotals.bangunanCount} bangunan)
                      </div>
                      <div className="text-[10px] text-purple-200/85 truncate">
                        Upah {rabSummaryTotals.persenUpah.toFixed(1)}% • Bahan {rabSummaryTotals.persenBahan.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-amber-300 shrink-0 underline">
                    Lihat RAB
                  </span>
                </button>
              )}
            </div>

            {/* Right Panel: Progress / Bar Breakdown */}
            <div className="lg:col-span-7 space-y-3">
              {detailTab === 'kategori' && (
                <div className="space-y-3">
                  {analytics.categories.map((cat) => {
                    const isHovered = hoveredCatId === cat.id;
                    return (
                      <div
                        key={cat.id}
                        onMouseEnter={() => setHoveredCatId(cat.id)}
                        onMouseLeave={() => setHoveredCatId(null)}
                        className={`rounded-xl p-3 border transition ${
                          isHovered
                            ? 'bg-purple-900/60 border-amber-400/70'
                            : 'bg-[#1a052d] border-purple-800/70'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-sm shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span className="font-bold text-white truncate">
                              {cat.label}
                            </span>
                            <span className="text-[10px] text-purple-300 font-medium hidden sm:inline">
                              ({cat.txCount} kwitansi • {cat.itemCount} rincian)
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 font-mono">
                            <span className="font-bold text-purple-100">
                              {formatRupiahBulat(cat.amount)}
                            </span>
                            <span
                              className="font-black px-2 py-0.5 rounded-md text-purple-950 text-[11px] min-w-[54px] text-center"
                              style={{ backgroundColor: cat.color }}
                            >
                              {cat.percentOfSpending.toFixed(1)}%
                            </span>
                          </div>
                        </div>

                        <div className="mt-2 w-full h-2.5 bg-purple-950 rounded-full overflow-hidden border border-purple-800/80">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(
                                cat.amount > 0 ? 1.5 : 0,
                                Math.min(100, cat.percentOfSpending)
                              )}%`,
                              backgroundColor: cat.color,
                            }}
                          />
                        </div>

                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-purple-300/85">
                          <span className="truncate">{cat.description}</span>
                          {analytics.totalPenerimaan > 0 && (
                            <span className="shrink-0 ml-2 font-mono text-purple-200">
                              {cat.percentOfBudget.toFixed(1)}% dr Dana Masuk
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {detailTab === 'subkategori' && (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {analytics.subCategories.map((sub) => (
                    <div
                      key={sub.id}
                      onMouseEnter={() => setHoveredCatId(sub.parentCategory)}
                      onMouseLeave={() => setHoveredCatId(null)}
                      className="rounded-xl p-3 bg-[#1a052d] border border-purple-800/70 hover:border-amber-400/60 transition"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: sub.color }}
                          />
                          <span className="font-bold text-white truncate">
                            {sub.label}
                          </span>
                          <span className="text-[10px] text-purple-300">
                            ({sub.itemCount} item)
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono">
                          <span className="font-bold text-purple-100">
                            {formatRupiahBulat(sub.amount)}
                          </span>
                          <span className="font-black text-amber-300 min-w-[48px] text-right">
                            {sub.percentOfSpending.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 w-full h-2 bg-purple-950 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(1.5, Math.min(100, sub.percentOfSpending))}%`,
                            backgroundColor: sub.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {detailTab === 'top_item' && (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {analytics.topItems.map((it, idx) => (
                    <div
                      key={`${it.name}-${idx}`}
                      className="rounded-xl p-3 bg-[#1a052d] border border-purple-800/70 hover:border-amber-400/60 transition"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-purple-900 text-amber-300 font-black font-mono text-[10px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-white truncate">
                            {it.name}
                          </span>
                          <span className="text-[10px] bg-purple-900/90 text-purple-200 px-1.5 py-0.5 rounded shrink-0">
                            {it.categoryLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono">
                          <span className="font-bold text-purple-100">
                            {formatRupiahBulat(it.amount)}
                          </span>
                          <span className="font-black text-amber-300 min-w-[46px] text-right">
                            {it.percentOfSpending.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="flex-1 h-2 bg-purple-950 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(1.5, Math.min(100, it.percentOfSpending))}%`,
                              backgroundColor: it.color,
                            }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-purple-300 shrink-0">
                          {it.volumeLabel}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
