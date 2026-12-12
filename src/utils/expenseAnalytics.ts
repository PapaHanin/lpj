import { MasterBahanItem, Transaction } from '../types';
import { extractMonthAndYear } from './dateUtils';
import { normalizeMaterialKey } from './bahanTukangUtils';

export type ExpenseMainCategoryId =
  | 'upah'
  | 'batu'
  | 'pasir'
  | 'material'
  | 'alat'
  | 'operasional';

export interface ExpenseCategoryStat {
  id: ExpenseMainCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  amount: number;
  percentOfSpending: number;
  percentOfBudget: number;
  itemCount: number;
  txCount: number;
  color: string;
  barClass: string;
  badgeClass: string;
}

export interface ExpenseSubCategoryStat {
  id: string;
  label: string;
  parentCategory: ExpenseMainCategoryId;
  amount: number;
  percentOfSpending: number;
  color: string;
  itemCount: number;
}

export interface TopExpenseItemStat {
  name: string;
  categoryLabel: string;
  color: string;
  amount: number;
  percentOfSpending: number;
  volumeLabel: string;
}

export interface ExpenseAnalyticsResult {
  totalBelanja: number;
  totalPenerimaan: number;
  txCount: number;
  categories: ExpenseCategoryStat[];
  subCategories: ExpenseSubCategoryStat[];
  topItems: TopExpenseItemStat[];
  upahStat: ExpenseCategoryStat;
  availableMonths: string[];
}

interface ClassificationResult {
  main: ExpenseMainCategoryId;
  subId: string;
  subLabel: string;
}

const MAIN_META: Record<
  ExpenseMainCategoryId,
  {
    label: string;
    shortLabel: string;
    description: string;
    color: string;
    barClass: string;
    badgeClass: string;
  }
> = {
  upah: {
    label: 'Upah Tukang & Tenaga Kerja',
    shortLabel: 'Upah Tukang',
    description: 'Upah harian, borongan tukang, pekerja, dan pembersihan',
    color: '#fbbf24', // amber-400
    barClass: 'bg-amber-400',
    badgeClass: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
  },
  batu: {
    label: 'Batu, Bata & Paving',
    shortLabel: 'Batu & Bata',
    description: 'Batu pondasi, batu kali, bata merah, batako, paving, kerikil',
    color: '#f97316', // orange-500
    barClass: 'bg-orange-500',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
  },
  pasir: {
    label: 'Pasir & Timbunan',
    shortLabel: 'Pasir',
    description: 'Pasir cor, pasir halus, pasir pasang, sirtu, dan timbunan',
    color: '#38bdf8', // sky-400
    barClass: 'bg-sky-400',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  },
  material: {
    label: 'Bahan Material Toko',
    shortLabel: 'Bahan Material',
    description: 'Semen, besi, kayu, seng/atap, cat, keramik, pipa & listrik',
    color: '#c084fc', // purple-400
    barClass: 'bg-purple-400',
    badgeClass: 'bg-purple-500/20 text-purple-200 border-purple-400/40',
  },
  alat: {
    label: 'Alat Kerja & APD',
    shortLabel: 'Alat Kerja',
    description: 'Artco, ember, gurinda, sekop, selang & APD keselamatan',
    color: '#2dd4bf', // teal-400
    barClass: 'bg-teal-400',
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-400/40',
  },
  operasional: {
    label: 'Honor, Jasa, Konsumsi & ATK',
    shortLabel: 'Honor & Ops',
    description: 'Honorarium P2SP, perencana/fasilitator, BPJS, konsumsi & ATK',
    color: '#fb7185', // rose-400
    barClass: 'bg-rose-400',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
  },
};

const SUB_COLORS: Record<string, string> = {
  upah_tukang: '#fbbf24',
  batu_bata: '#f97316',
  pasir_timbunan: '#38bdf8',
  semen_perekat: '#a78bfa',
  besi_kawat: '#818cf8',
  kayu_atap: '#e879f9',
  keramik_pipa: '#34d399',
  cat_finishing: '#f472b6',
  listrik_kunci: '#facc15',
  material_umum: '#c084fc',
  alat_kerja: '#2dd4bf',
  honor_jasa: '#fb7185',
  konsumsi_atk: '#f87171',
};

function classifyText(
  rawText: string,
  tx?: Transaction,
  masterMap?: Map<string, MasterBahanItem>
): ClassificationResult {
  const text = (rawText || '').toLowerCase().trim();

  // 1. Honorarium, Jasa Konsultan, BPJS, Transport, Konsumsi & ATK
  const isKonsumsiAtk =
    /\b(?:nasi\s*dos|konsumsi|snack|makan|minum|tinta\s*prin|tinta|album|polpen|pulpen|atk|materai|fotocopy|foto\s*copy|spanduk\s*papan|cetak\s*laporan|laporan\s*lpj|prasasti)\b/i.test(
      text
    ) ||
    (/\bkertas\b/i.test(text) && !/\bkertas\s*(?:pasir|amplas)\b/i.test(text));

  if (isKonsumsiAtk || tx?.templateKategori === 'konsumsi_rapat') {
    return {
      main: 'operasional',
      subId: 'konsumsi_atk',
      subLabel: 'Konsumsi & ATK',
    };
  }

  const isHonorOrJasa =
    /\b(?:honorarium|honor|p2sp|penanggung\s*jawab|ketua\s*p2sp|sekertaris|sekretaris|bendahara\s*p2sp|keamanan\s*p2sp|pelaksana\s*p2sp|fasilitator|perencana|pengawasan|konsultan|bpjs|transportasi|transport|aktivasi\s*rekening|pengambilan\s*dana)\b/i.test(
      text
    ) ||
    tx?.templateKategori === 'jasa_perencana';

  if (isHonorOrJasa) {
    return {
      main: 'operasional',
      subId: 'honor_jasa',
      subLabel: 'Honorarium, Jasa & Transport',
    };
  }

  // 2. Upah Tukang & Tenaga Kerja (cek sebelum material agar "Upah Tukang Cat" masuk Upah!)
  const isUpah =
    /\b(?:upah|tukang|pekerja|kepala\s*tukang|mandor|knek|ongkos\s*kerja|tenaga\s*kerja|pembongkaran|pembersihan|pemasangan\s*spanduk|panjar\s*upah)\b/i.test(
      text
    ) ||
    tx?.templateKategori === 'upah_tukang_periode' ||
    tx?.templateKategori === 'upah_harian' ||
    (tx?.jenisBiaya || '').trim().toLowerCase() === 'upah';

  if (isUpah) {
    return {
      main: 'upah',
      subId: 'upah_tukang',
      subLabel: 'Upah Tukang & Pekerja',
    };
  }

  // 3. Batu, Bata & Paving
  const isBatu =
    /\b(?:batu|bata|batako|paving|kerikil|split|angin-angin|angin\s*angin|roster|rooster|koral)\b/i.test(
      text
    );
  if (isBatu) {
    return {
      main: 'batu',
      subId: 'batu_bata',
      subLabel: 'Batu, Bata & Paving',
    };
  }

  // 4. Pasir & Timbunan (kecuali "kertas pasir")
  const isPasir =
    (/\b(?:pasir|sirtu|timbunan|urug)\b/i.test(text) &&
      !/\bkertas\s*pasir\b/i.test(text)) ||
    /\bpasir\s*(?:cor|kasar|halus|pasang|timbun)\b/i.test(text);
  if (isPasir) {
    return {
      main: 'pasir',
      subId: 'pasir_timbunan',
      subLabel: 'Pasir & Timbunan',
    };
  }

  // 5. Alat Kerja & APD
  const isAlat =
    /\b(?:apd|keselamatan\s*kerja|artco|ember|ayakan|tali\s*pondasi|selang\s*air|benang|mata\s*gurinda|gurinda|dudukan\s*amplas|adaptor\s*mata\s*bor|mata\s*bor|drum\s*air|sekop|cangkul|palu|gergaji|meteran|sewa\s*molen|peralatan|alat\s*kerja)\b/i.test(
      text
    ) || (tx?.jenisBiaya || '').trim().toLowerCase() === 'alat';

  if (isAlat) {
    return {
      main: 'alat',
      subId: 'alat_kerja',
      subLabel: 'Alat Kerja & APD',
    };
  }

  // 6. Cek Kategori Master Katalog Bahan jika ada kecocokan persis
  if (masterMap) {
    const key = normalizeMaterialKey(rawText);
    const matched = masterMap.get(key);
    if (matched?.kategori) {
      switch (matched.kategori) {
        case 'Semen & Perekat':
          return { main: 'material', subId: 'semen_perekat', subLabel: 'Semen & Perekat' };
        case 'Besi & Kawat':
          return { main: 'material', subId: 'besi_kawat', subLabel: 'Besi, Baja & Kawat' };
        case 'Kayu & Atap':
          return { main: 'material', subId: 'kayu_atap', subLabel: 'Kayu, Atap & Kusen' };
        case 'Cat & Finishing':
          return { main: 'material', subId: 'cat_finishing', subLabel: 'Cat & Finishing' };
        case 'Keramik & Pipa':
          return { main: 'material', subId: 'keramik_pipa', subLabel: 'Keramik, Pipa & Sanitasi' };
        case 'Listrik & Kunci':
          return { main: 'material', subId: 'listrik_kunci', subLabel: 'Listrik, Kunci & Engsel' };
        case 'Alat Kerja':
          return { main: 'alat', subId: 'alat_kerja', subLabel: 'Alat Kerja & APD' };
        case 'Konsumsi & ATK':
          return { main: 'operasional', subId: 'konsumsi_atk', subLabel: 'Konsumsi & ATK' };
      }
    }
  }

  // 7. Sub-kategori Bahan Material Bangunan berdasarkan kata kunci
  if (/\b(?:semen|a\s*plus|kapur\s*mil|kapur|lem\s*fox|lem\s*lilin|mortar|aci)\b/i.test(text)) {
    return { main: 'material', subId: 'semen_perekat', subLabel: 'Semen & Perekat' };
  }
  if (/\b(?:besi|bendrat|paku|baut|kawat|baja\s*ringan|hollow|kanal\s*kaso|ring\s*kaso)\b/i.test(text)) {
    return { main: 'material', subId: 'besi_kawat', subLabel: 'Besi, Baja & Kawat' };
  }
  if (/\b(?:lata|kayu|papan|profil|kalsibor|calciboard|gypsum|lesplank|seng|spandek|karet\s*paku|daun\s*pintu|daun\s*jendela|kusen|kaca|triplek|tripleks|plafon|atap|genteng)\b/i.test(text)) {
    return { main: 'material', subId: 'kayu_atap', subLabel: 'Kayu, Atap & Kusen' };
  }
  if (/\b(?:tegel|keramik|granit|pipa|lem\s*pipa|sambungan\s*pipa|kran|kloset|pintu\s*wc|wastafel|tandon|dap\s*air|pompa\s*air)\b/i.test(text) || /^(?:t|l|t\s*4\s*inc|l\s*1,5\s*inci)$/i.test(text)) {
    return { main: 'material', subId: 'keramik_pipa', subLabel: 'Keramik, Pipa & Sanitasi' };
  }
  if (/\b(?:cat|teer|gemu|amplas|kertas\s*pasir|solasi\s*gibsun|lakban|kuas|thinner|plitur|dempul)\b/i.test(text)) {
    return { main: 'material', subId: 'cat_finishing', subLabel: 'Cat & Finishing' };
  }
  if (/\b(?:kabel|stop\s*kontak|saklar|piting|fitting|lampu|solasi|engsel|grendel|penongkat|gagang\s*kunci|kunci|tarik-tarik\s*jendela|mcb|listrik)\b/i.test(text)) {
    return { main: 'material', subId: 'listrik_kunci', subLabel: 'Listrik, Kunci & Engsel' };
  }

  // Fallback berdasarkan jenisBiaya transaksi jika diisi user
  const jb = (tx?.jenisBiaya || '').trim().toLowerCase();
  if (jb === 'operasional' || jb === 'adm' || jb === 'jasa') {
    return { main: 'operasional', subId: 'honor_jasa', subLabel: 'Honorarium, Jasa & Transport' };
  }

  return {
    main: 'material',
    subId: 'material_umum',
    subLabel: 'Material Bangunan Toko',
  };
}

export function buildExpenseAnalytics(
  transactions: Transaction[],
  masterBahanList: MasterBahanItem[] = [],
  monthFilter: string = 'ALL'
): ExpenseAnalyticsResult {
  const masterMap = new Map<string, MasterBahanItem>();
  masterBahanList.forEach((m) => {
    const key = normalizeMaterialKey(m.namaBarang);
    if (key) masterMap.set(key, m);
  });

  // Collect available months from actual expenditure transactions
  const monthSet = new Set<string>();
  let totalPenerimaan = 0;

  transactions.forEach((tx) => {
    if (tx.metode === 'BANK' && tx.jenis === 'PENERIMAAN') {
      totalPenerimaan += Number(tx.penerimaan) || 0;
    }
    if (
      (tx.metode === 'TUNAI' || tx.metode === 'BANK') &&
      tx.jenis === 'PENGELUARAN' &&
      tx.pengeluaran > 0
    ) {
      const my = extractMonthAndYear(tx.tanggal);
      if (my) monthSet.add(`${my.month} ${my.year}`);
    }
  });

  const filteredExpenses = transactions.filter((tx) => {
    if (
      !(
        (tx.metode === 'TUNAI' || tx.metode === 'BANK') &&
        tx.jenis === 'PENGELUARAN' &&
        tx.pengeluaran > 0
      )
    ) {
      return false;
    }
    if (monthFilter === 'ALL') return true;
    const my = extractMonthAndYear(tx.tanggal);
    return my ? `${my.month} ${my.year}` === monthFilter : false;
  });

  const mainTotals = new Map<
    ExpenseMainCategoryId,
    { amount: number; itemCount: number; txIds: Set<string> }
  >();
  (Object.keys(MAIN_META) as ExpenseMainCategoryId[]).forEach((id) => {
    mainTotals.set(id, { amount: 0, itemCount: 0, txIds: new Set() });
  });

  const subTotals = new Map<
    string,
    { label: string; parent: ExpenseMainCategoryId; amount: number; itemCount: number }
  >();

  const itemTotals = new Map<
    string,
    {
      name: string;
      categoryLabel: string;
      color: string;
      amount: number;
      volume: number;
      satuan: string;
    }
  >();

  let totalBelanja = 0;

  filteredExpenses.forEach((tx) => {
    const txAmount = Number(tx.pengeluaran) || 0;
    totalBelanja += txAmount;

    if (tx.subItems && tx.subItems.length > 0) {
      const rawSubSum = tx.subItems.reduce(
        (sum, s) => sum + (Number(s.subtotal) || (Number(s.volume) || 0) * (Number(s.hargaSatuan) || 0)),
        0
      );
      const scaleFactor = rawSubSum > 0 ? txAmount / rawSubSum : 1;

      tx.subItems.forEach((sub) => {
        const subRaw =
          Number(sub.subtotal) ||
          (Number(sub.volume) || 0) * (Number(sub.hargaSatuan) || 0);
        const amount = rawSubSum > 0 ? subRaw * scaleFactor : txAmount / tx.subItems!.length;
        const cls = classifyText(`${sub.nama} ${tx.uraian}`, tx, masterMap);

        const mBucket = mainTotals.get(cls.main)!;
        mBucket.amount += amount;
        mBucket.itemCount += 1;
        mBucket.txIds.add(tx.id);

        const sExisting = subTotals.get(cls.subId);
        if (!sExisting) {
          subTotals.set(cls.subId, {
            label: cls.subLabel,
            parent: cls.main,
            amount,
            itemCount: 1,
          });
        } else {
          sExisting.amount += amount;
          sExisting.itemCount += 1;
        }

        const itemName = (sub.nama || tx.uraian || 'Item Belanja').trim();
        const itemKey = `${normalizeMaterialKey(itemName)}__${(sub.satuan || '').toLowerCase()}`;
        const existingItem = itemTotals.get(itemKey);
        if (!existingItem) {
          itemTotals.set(itemKey, {
            name: itemName,
            categoryLabel: MAIN_META[cls.main].shortLabel,
            color: MAIN_META[cls.main].color,
            amount,
            volume: Number(sub.volume) || 1,
            satuan: sub.satuan || 'Unit',
          });
        } else {
          existingItem.amount += amount;
          existingItem.volume += Number(sub.volume) || 0;
        }
      });
    } else {
      const cls = classifyText(tx.uraian, tx, masterMap);
      const mBucket = mainTotals.get(cls.main)!;
      mBucket.amount += txAmount;
      mBucket.itemCount += 1;
      mBucket.txIds.add(tx.id);

      const sExisting = subTotals.get(cls.subId);
      if (!sExisting) {
        subTotals.set(cls.subId, {
          label: cls.subLabel,
          parent: cls.main,
          amount: txAmount,
          itemCount: 1,
        });
      } else {
        sExisting.amount += txAmount;
        sExisting.itemCount += 1;
      }

      const itemName = (tx.uraian || 'Belanja').trim();
      const itemKey = normalizeMaterialKey(itemName) || tx.id;
      const existingItem = itemTotals.get(itemKey);
      if (!existingItem) {
        itemTotals.set(itemKey, {
          name: itemName,
          categoryLabel: MAIN_META[cls.main].shortLabel,
          color: MAIN_META[cls.main].color,
          amount: txAmount,
          volume: 1,
          satuan: 'Paket',
        });
      } else {
        existingItem.amount += txAmount;
        existingItem.volume += 1;
      }
    }
  });

  const categories: ExpenseCategoryStat[] = (Object.keys(MAIN_META) as ExpenseMainCategoryId[])
    .map((id) => {
      const meta = MAIN_META[id];
      const bucket = mainTotals.get(id)!;
      const amount = Math.round(bucket.amount);
      return {
        id,
        label: meta.label,
        shortLabel: meta.shortLabel,
        description: meta.description,
        amount,
        percentOfSpending: totalBelanja > 0 ? (bucket.amount / totalBelanja) * 100 : 0,
        percentOfBudget: totalPenerimaan > 0 ? (bucket.amount / totalPenerimaan) * 100 : 0,
        itemCount: bucket.itemCount,
        txCount: bucket.txIds.size,
        color: meta.color,
        barClass: meta.barClass,
        badgeClass: meta.badgeClass,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const subCategories: ExpenseSubCategoryStat[] = Array.from(subTotals.entries())
    .map(([id, s]) => ({
      id,
      label: s.label,
      parentCategory: s.parent,
      amount: Math.round(s.amount),
      percentOfSpending: totalBelanja > 0 ? (s.amount / totalBelanja) * 100 : 0,
      color: SUB_COLORS[id] || MAIN_META[s.parent].color,
      itemCount: s.itemCount,
    }))
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const topItems: TopExpenseItemStat[] = Array.from(itemTotals.values())
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8)
    .map((it) => ({
      name: it.name,
      categoryLabel: it.categoryLabel,
      color: it.color,
      amount: Math.round(it.amount),
      percentOfSpending: totalBelanja > 0 ? (it.amount / totalBelanja) * 100 : 0,
      volumeLabel: `${it.volume.toLocaleString('id-ID')} ${it.satuan}`,
    }));

  const upahStat = categories.find((c) => c.id === 'upah')!;

  return {
    totalBelanja: Math.round(totalBelanja),
    totalPenerimaan: Math.round(totalPenerimaan),
    txCount: filteredExpenses.length,
    categories,
    subCategories,
    topItems,
    upahStat,
    availableMonths: Array.from(monthSet),
  };
}
