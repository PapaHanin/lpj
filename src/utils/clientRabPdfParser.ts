import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { RabBahanAcuanItem, RabBuildingAcuan, RabPdfAcuanSummary } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function roundOneDecimal(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10) / 10;
}

/**
 * Mengubah string angka format Indonesia/Inggris (mis. "12.500.000", "12,500,000.00", "Rp 1.250.000,-")
 * menjadi angka Rupiah bulat/desimal.
 */
function parseMoneyToken(raw: string): number | null {
  let s = raw.replace(/rp\.?/gi, '').replace(/\s+/g, '').replace(/,-$/g, '');
  if (!s || !/\d/.test(s)) return null;

  // Format Indonesia dengan desimal koma: "1.250.000,00"
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s)) {
    const clean = s.replace(/\./g, '').replace(',', '.');
    const num = Number(clean);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
  }

  // Format Inggris dengan desimal titik: "1,250,000.00"
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(s)) {
    const clean = s.replace(/,/g, '');
    const num = Number(clean);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
  }

  // Angka polos ribuan tanpa pemisah desimal
  if (/^\d{4,12}$/.test(s)) {
    const num = Number(s);
    return Number.isFinite(num) && num > 0 ? num : null;
  }

  return null;
}

function parseSmallNumber(raw: string): number | null {
  const s = raw.trim().replace(/\s+/g, '');
  if (!s) return null;
  if (/^\d+(?:[.,]\d+)?$/.test(s)) {
    // Jika format 1.250 (3 digit di belakang titik), anggap ribuan
    if (/^\d{1,3}\.\d{3}$/.test(s)) {
      const n = Number(s.replace(/\./g, ''));
      return Number.isFinite(n) ? n : null;
    }
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

interface TextCell {
  str: string;
  x: number;
  y: number;
}

async function extractLinesFromPdfBytes(bytes: Uint8Array): Promise<string[]> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdf = await loadingTask.promise;
  const allLines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const cells: TextCell[] = [];

    for (const item of content.items as any[]) {
      const str = typeof item?.str === 'string' ? item.str.trim() : '';
      if (!str) continue;
      const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
      cells.push({
        str,
        x: Number(transform[4]) || 0,
        y: Number(transform[5]) || 0,
      });
    }

    // Urutkan Y dari atas ke bawah (koordinat PDF Y membesar ke atas)
    cells.sort((a, b) => b.y - a.y || a.x - b.x);

    const rows: TextCell[][] = [];
    for (const cell of cells) {
      const lastRow = rows[rows.length - 1];
      if (lastRow && Math.abs(lastRow[0].y - cell.y) <= 4.5) {
        lastRow.push(cell);
      } else {
        rows.push([cell]);
      }
    }

    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);
      const lineText = row.map((c) => c.str).join(' ').replace(/\s{2,}/g, ' ').trim();
      if (lineText) {
        allLines.push(lineText);
      }
    }
  }

  return allLines;
}

function extractMoneyCandidates(line: string): number[] {
  const matches =
    line.match(/(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?(?:,-)?/gi) || [];
  const nums: number[] = [];
  for (const m of matches) {
    const parsed = parseMoneyToken(m);
    if (parsed !== null && parsed >= 500) {
      nums.push(parsed);
    }
  }
  return nums;
}

const UPAH_LINE_REGEX =
  /\b(?:pekerja|tukang\s*(?:batu|kayu|besi|cat|plafon|listrik|keramik|las|atap|pipa)?|kepala\s*tukang|mandor|tenaga\s*kerja|upah\s*(?:kerja|tukang|pekerja|tenaga)|ongkos\s*tukang|hok|orang\s*hari)\b/i;

const MATERIAL_LINE_REGEX =
  /\b(?:semen|portland|pc|pasir|batu\s*(?:kali|belah|pecah|bata|merah|split|koral|sirtu)|bata\s*(?:merah|ringan)|hebel|batako|kayu|balok|papan|kaso|usuk|reng|triplek|plywood|multiplek|kalsiboard|grc|gypsum|besi|baja\s*ringan|kanal\s*c|reng\s*baja|hollow|spandek|seng|genteng|keramik|granit|tegel|plint|cat|tembok|minyak|menie|plamir|dempul|thinner|pipa|pvc|paralon|kran|closet|kloset|wastafel|bak\s*mandi|kabel|nym|nya|lampu|led|saklar|stop\s*kontak|mcb|box\s*panel|paku|baut|sekrup|dynabolt|kawat|bendrat|engsel|kunci|grendel|handle|kaca|aluminium|kusen|daun\s*pintu|jendela|aspal|timbunan|urugan|tanah|kuas|lem|sealant|waterproof|no\s*drop|aquaproof|listplank|glasswool|rooftop)\b/i;

const PASIR_BATU_CAT_REGEX =
  /\b(?:pasir|batu\s*(?:kali|belah|pecah|bata|merah|split|koral|gunung)|bata\s*merah|hebel|batako|sirtu|timbunan|urugan|tanah)\b/i;

const ALAT_LAINNYA_REGEX =
  /\b(?:peralatan|alat\s*(?:kerja|bantu|berat)|scaffolding|molen|concrete\s*mixer|k3|apd|helm\s*proyek|rompi|sepatu\s*boot|sarung\s*tangan|papan\s*nama\s*(?:proyek|kegiatan)|spanduk|mobilisasi|demobilisasi|administrasi|dokumentasi)\b/i;

const BUILDING_HEADING_REGEX =
  /^(?:[IVX\d.]+\s*)?(?:PEKERJAAN\s+)?(?:REHABILITASI|PEMBANGUNAN|PENATAAN|RENOVASI|PEMELIHARAAN)\s+[A-Z0-9\s,&\/()-]{3,}/i;

const UNIT_TOKENS = [
  'sak',
  'zak',
  'm3',
  'm²',
  'm2',
  'm1',
  'm\'',
  'meter',
  'm',
  'btg',
  'batang',
  'lbr',
  'lembar',
  'kpg',
  'keping',
  'bh',
  'buah',
  'unit',
  'set',
  'psg',
  'pasang',
  'dus',
  'dos',
  'kotak',
  'box',
  'kg',
  'liter',
  'ltr',
  'kaleng',
  'klg',
  'pail',
  'galon',
  'gln',
  'rol',
  'roll',
  'ikatan',
  'ikat',
  'truk',
  'ret',
  'rit',
  'oh',
  'hok',
  'ls',
  'paket',
];

function inferBuildingNameFromFileName(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(?:rab|revitalisasi|dak|fisik|sekolah|202\d)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim() || 'Bangunan Utama (RAB)';
}

function cleanMaterialNameFromLine(rawLine: string): string {
  return rawLine
    .replace(/^(?:\d+[.)]\s*|[a-z][.)]\s*)/i, '')
    .replace(/(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?(?:,-)?/gi, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:sak|zak|m3|m2|m²|m1|btg|batang|lbr|lembar|bh|buah|unit|set|dus|dos|kg|liter|ltr|kaleng|pail|galon|rol|roll|oh|hok|ls)\b/gi, ' ')
    .replace(/\b(?:satuan|volume|harga|jumlah|total|subtotal|analisa|koefisien)\b/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 80);
}

function extractUnitAndVolume(line: string): { satuan: string; volume?: number } {
  const unitRegex = new RegExp(
    `(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_TOKENS.join('|')})\\b`,
    'i'
  );
  const match = line.match(unitRegex);
  if (match) {
    const vol = parseSmallNumber(match[1]);
    return {
      satuan: match[2],
      volume: vol !== null && vol > 0 ? vol : undefined,
    };
  }
  const unitOnlyRegex = new RegExp(`\\b(${UNIT_TOKENS.join('|')})\\b`, 'i');
  const uMatch = line.match(unitOnlyRegex);
  return {
    satuan: uMatch ? uMatch[1] : '',
  };
}

interface ParsedBuildingBucket {
  bangunanNama: string;
  explicitTotalAnggaran: number;
  explicitTotalUpah: number;
  explicitTotalBahan: number;
  explicitTotalLainnya: number;
  itemizedUpah: number;
  itemizedBahan: number;
  itemizedLainnya: number;
  materialMap: Map<string, RabBahanAcuanItem>;
}

function createBucket(bangunanNama: string): ParsedBuildingBucket {
  return {
    bangunanNama,
    explicitTotalAnggaran: 0,
    explicitTotalUpah: 0,
    explicitTotalBahan: 0,
    explicitTotalLainnya: 0,
    itemizedUpah: 0,
    itemizedBahan: 0,
    itemizedLainnya: 0,
    materialMap: new Map(),
  };
}

export async function parseRabPdfLocallyInBrowser(
  fileName: string,
  bytes: Uint8Array
): Promise<RabPdfAcuanSummary> {
  const lines = await extractLinesFromPdfBytes(bytes);
  const totalChars = lines.reduce((sum, l) => sum + l.length, 0);

  if (totalChars < 60) {
    throw new Error(
      'Dokumen PDF ini berupa scan/gambar tanpa lapisan teks (dan endpoint server mengembalikan 404). Gunakan link aplikasi utama agar pembacaan AI server dapat membaca PDF hasil scan.'
    );
  }

  const buckets: ParsedBuildingBucket[] = [];
  let current = createBucket(inferBuildingNameFromFileName(fileName));
  buckets.push(current);

  let tahunAnggaran: string | undefined;
  let currentSectionMode: 'NONE' | 'UPAH' | 'BAHAN' | 'ALAT' = 'NONE';

  for (const line of lines) {
    const yearMatch = line.match(/\b(202[4-9]|203\d)\b/);
    if (!tahunAnggaran && yearMatch) {
      tahunAnggaran = yearMatch[1];
    }

    // Deteksi heading bangunan baru jika tampak seperti judul paket pekerjaan
    const moneyNums = extractMoneyCandidates(line);
    if (
      BUILDING_HEADING_REGEX.test(line) &&
      moneyNums.length === 0 &&
      line.length <= 95
    ) {
      const candidateName = line
        .replace(/^(?:[IVX\d.]+\s*)?(?:PEKERJAAN\s+)?/i, '')
        .trim();
      const hasDataInCurrent =
        current.itemizedUpah > 0 ||
        current.itemizedBahan > 0 ||
        current.explicitTotalAnggaran > 0 ||
        current.explicitTotalUpah > 0;
      if (hasDataInCurrent) {
        current = createBucket(candidateName);
        buckets.push(current);
      } else {
        current.bangunanNama = candidateName;
      }
      currentSectionMode = 'NONE';
      continue;
    }

    // Deteksi sub-bagian tabel AHS / RAB (TENAGA / UPAH vs BAHAN vs PERALATAN)
    if (/^(?:[A-Z\d.]+\s*)?(?:TENAGA(?:\s+KERJA)?|UPAH)\b/i.test(line) && moneyNums.length === 0) {
      currentSectionMode = 'UPAH';
      continue;
    }
    if (/^(?:[A-Z\d.]+\s*)?BAHAN(?:\s+(?:BANGUNAN|MATERIAL))?\b/i.test(line) && moneyNums.length === 0) {
      currentSectionMode = 'BAHAN';
      continue;
    }
    if (/^(?:[A-Z\d.]+\s*)?(?:PERALATAN|ALAT)\b/i.test(line) && moneyNums.length === 0) {
      currentSectionMode = 'ALAT';
      continue;
    }

    if (moneyNums.length === 0) continue;

    // Angka paling kanan biasanya Subtotal/Jumlah Harga baris tersebut
    const lineAmount = moneyNums[moneyNums.length - 1];
    const lineHargaSatuan = moneyNums.length >= 2 ? moneyNums[moneyNums.length - 2] : undefined;

    // Cek baris rekapitulasi jumlah
    if (/\b(?:jumlah|total)\s+(?:harga\s+)?(?:upah|tenaga(?:\s+kerja)?)\b/i.test(line)) {
      current.explicitTotalUpah = Math.max(current.explicitTotalUpah, lineAmount);
      continue;
    }
    if (/\b(?:jumlah|total)\s+(?:harga\s+)?(?:bahan|material)\b/i.test(line)) {
      current.explicitTotalBahan = Math.max(current.explicitTotalBahan, lineAmount);
      continue;
    }
    if (/\b(?:jumlah|total)\s+(?:harga\s+)?(?:alat|peralatan)\b/i.test(line)) {
      current.explicitTotalLainnya = Math.max(current.explicitTotalLainnya, lineAmount);
      continue;
    }
    if (
      /\b(?:total\s+(?:biaya|anggaran|rab|keseluruhan)|jumlah\s+total|grand\s+total)\b/i.test(
        line
      )
    ) {
      current.explicitTotalAnggaran = Math.max(current.explicitTotalAnggaran, lineAmount);
      continue;
    }

    // Klasifikasi baris item
    const isUpah =
      UPAH_LINE_REGEX.test(line) ||
      (currentSectionMode === 'UPAH' && !MATERIAL_LINE_REGEX.test(line));
    const isAlat =
      !isUpah &&
      (ALAT_LAINNYA_REGEX.test(line) ||
        (currentSectionMode === 'ALAT' && !MATERIAL_LINE_REGEX.test(line)));
    const isMaterial =
      !isUpah &&
      !isAlat &&
      (MATERIAL_LINE_REGEX.test(line) || currentSectionMode === 'BAHAN');

    if (isUpah) {
      current.itemizedUpah += lineAmount;
    } else if (isAlat) {
      current.itemizedLainnya += lineAmount;
      const itemName = cleanMaterialNameFromLine(line);
      if (itemName.length >= 3) {
        const { satuan, volume } = extractUnitAndVolume(line);
        const key = itemName.toLowerCase();
        const existing = current.materialMap.get(key);
        if (existing) {
          existing.subtotal += lineAmount;
          if (volume && existing.volume !== undefined) {
            existing.volume += volume;
          }
        } else {
          current.materialMap.set(key, {
            nama: itemName,
            satuan,
            volume,
            hargaSatuan: lineHargaSatuan,
            subtotal: lineAmount,
            kategori: 'Alat / Lainnya',
          });
        }
      }
    } else if (isMaterial) {
      current.itemizedBahan += lineAmount;
      const itemName = cleanMaterialNameFromLine(line);
      if (itemName.length >= 3) {
        const { satuan, volume } = extractUnitAndVolume(line);
        const key = itemName.toLowerCase();
        const kategori = PASIR_BATU_CAT_REGEX.test(itemName)
          ? 'Batu & Pasir'
          : 'Bahan';
        const existing = current.materialMap.get(key);
        if (existing) {
          existing.subtotal += lineAmount;
          if (volume && existing.volume !== undefined) {
            existing.volume += volume;
          }
        } else {
          current.materialMap.set(key, {
            nama: itemName,
            satuan,
            volume,
            hargaSatuan: lineHargaSatuan,
            subtotal: lineAmount,
            kategori,
          });
        }
      }
    }
  }

  const nowTs = Date.now();
  const bangunanList: RabBuildingAcuan[] = buckets
    .map((b, idx) => {
      const totalUpahTukang =
        b.explicitTotalUpah > 0 ? b.explicitTotalUpah : b.itemizedUpah;
      const totalBahan =
        b.explicitTotalBahan > 0 ? b.explicitTotalBahan : b.itemizedBahan;
      const totalLainnya =
        b.explicitTotalLainnya > 0 ? b.explicitTotalLainnya : b.itemizedLainnya;
      const summed = totalUpahTukang + totalBahan + totalLainnya;
      const totalAnggaran =
        b.explicitTotalAnggaran >= summed && b.explicitTotalAnggaran > 0
          ? b.explicitTotalAnggaran
          : summed;

      const persenUpahTukang =
        totalAnggaran > 0 ? roundOneDecimal((totalUpahTukang / totalAnggaran) * 100) : 0;
      const persenBahan =
        totalAnggaran > 0 ? roundOneDecimal((totalBahan / totalAnggaran) * 100) : 0;
      const persenLainnya =
        totalAnggaran > 0 ? roundOneDecimal((totalLainnya / totalAnggaran) * 100) : 0;

      const baseForPct = totalBahan > 0 ? totalBahan : totalAnggaran;
      const daftarBahanDipakai = Array.from(b.materialMap.values())
        .map((item) => ({
          ...item,
          persen:
            baseForPct > 0 && item.subtotal > 0
              ? roundOneDecimal((item.subtotal / baseForPct) * 100)
              : undefined,
        }))
        .sort((x, y) => y.subtotal - x.subtotal);

      return {
        id: `rab-bgn-local-${nowTs}-${idx + 1}`,
        bangunanNama: b.bangunanNama,
        sourceFileName: fileName,
        totalAnggaran,
        totalUpahTukang,
        persenUpahTukang,
        totalBahan,
        persenBahan,
        totalLainnya,
        persenLainnya,
        daftarBahanDipakai,
        catatan:
          'Diekstrak langsung dari teks PDF di browser sebagai acuan % upah & bahan.',
      };
    })
    .filter(
      (b) =>
        b.totalAnggaran > 0 ||
        b.totalUpahTukang > 0 ||
        b.totalBahan > 0 ||
        b.daftarBahanDipakai.length > 0
    );

  if (bangunanList.length === 0) {
    throw new Error(
      'Teks PDF berhasil dibaca, namun tidak ditemukan baris biaya upah tukang atau bahan material RAB yang terstruktur.'
    );
  }

  return {
    fileName,
    uploadedAt: new Date().toISOString(),
    tahunAnggaran,
    catatanUmum: 'Pembacaan lokal PDF RAB (Acuan % Upah & Daftar Bahan).',
    bangunan: bangunanList,
  };
}
