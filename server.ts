import express from "express";
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

function roundOneDecimal(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10) / 10;
}

function toFiniteNumber(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.replace(/[^0-9.,-]/g, "").replace(/\./g, "").replace(",", ".");
    const num = Number(cleaned);
    if (Number.isFinite(num)) return num;
  }
  return fallback;
}

interface RabUploadJob {
  id: string;
  fileName: string;
  totalChunks: number;
  chunks: (Buffer | null)[];
  status: "uploading" | "processing" | "done" | "error";
  data?: any;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

const rabJobs = new Map<string, RabUploadJob>();
const RAB_JOBS_TMP_DIR = path.join(os.tmpdir(), "lpj-rab-jobs");

function ensureRabJobDir(jobId: string): string {
  const safeId = jobId.replace(/[^a-zA-Z0-9_-]/g, "");
  const dir = path.join(RAB_JOBS_TMP_DIR, safeId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function saveRabJobMeta(job: RabUploadJob) {
  try {
    const dir = ensureRabJobDir(job.id);
    fs.writeFileSync(
      path.join(dir, "meta.json"),
      JSON.stringify({
        id: job.id,
        fileName: job.fileName,
        totalChunks: job.totalChunks,
        status: job.status,
        data: job.data,
        error: job.error,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
      })
    );
  } catch {
    // ignore disk persistence failures
  }
}

function loadRabJobFromDisk(jobId: string): RabUploadJob | undefined {
  try {
    const safeId = jobId.replace(/[^a-zA-Z0-9_-]/g, "");
    const dir = path.join(RAB_JOBS_TMP_DIR, safeId);
    const metaPath = path.join(dir, "meta.json");
    if (!fs.existsSync(metaPath)) return undefined;
    const raw = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    const chunks: (Buffer | null)[] = new Array(raw.totalChunks || 0).fill(null);
    if (raw.status === "uploading") {
      for (let i = 0; i < chunks.length; i++) {
        const chunkPath = path.join(dir, `chunk-${i}.bin`);
        if (fs.existsSync(chunkPath)) {
          chunks[i] = fs.readFileSync(chunkPath);
        }
      }
    }
    const job: RabUploadJob = {
      id: raw.id,
      fileName: raw.fileName,
      totalChunks: raw.totalChunks,
      chunks,
      status: raw.status,
      data: raw.data,
      error: raw.error,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
    rabJobs.set(job.id, job);
    return job;
  } catch {
    return undefined;
  }
}

function getRabJob(jobId?: string): RabUploadJob | undefined {
  if (!jobId) return undefined;
  return rabJobs.get(jobId) || loadRabJobFromDisk(jobId);
}

function cleanupExpiredRabJobs() {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [id, job] of rabJobs.entries()) {
    if (job.updatedAt < cutoff) {
      rabJobs.delete(id);
    }
  }
  try {
    if (fs.existsSync(RAB_JOBS_TMP_DIR)) {
      for (const entry of fs.readdirSync(RAB_JOBS_TMP_DIR)) {
        const full = path.join(RAB_JOBS_TMP_DIR, entry);
        try {
          const stat = fs.statSync(full);
          if (stat.mtimeMs < cutoff) {
            fs.rmSync(full, { recursive: true, force: true });
          }
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
}

async function analyzeRabPdfBase64(safeFileName: string, cleanBase64: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const err: any = new Error(
      "API key Gemini belum dikonfigurasi di server. Periksa panel Settings > Secrets (GEMINI_API_KEY)."
    );
    err.status = 500;
    throw err;
  }

  if (!cleanBase64 || cleanBase64.length < 16) {
    const err: any = new Error("Isi file PDF tidak valid atau kosong.");
    err.status = 400;
    throw err;
  }

  const headerSignature = Buffer.from(cleanBase64.slice(0, 16), "base64").toString(
    "ascii"
  );
  if (!headerSignature.startsWith("%PDF")) {
    const err: any = new Error(
      "File yang diunggah bukan file PDF yang valid (%PDF tidak ditemukan)."
    );
    err.status = 400;
    throw err;
  }

  if (cleanBase64.length > 35 * 1024 * 1024) {
    const err: any = new Error("Ukuran file PDF terlalu besar (maksimal 25 MB).");
    err.status = 400;
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  const systemInstruction = `Anda adalah analis Rencana Anggaran Biaya (RAB) konstruksi bangunan sekolah (DAK Fisik / Revitalisasi / P2SP) di Indonesia.
Tugas Anda HANYA mengekstrak rincian acuan per bangunan dari dokumen RAB PDF:
1. Identifikasi setiap bangunan / unit pekerjaan utama yang ada dalam RAB PDF (jika hanya ada 1 bangunan, hasilkan 1 item bangunan; jika ada beberapa bangunan terpisah, pisahkan masing-masing bangunannya).
2. Untuk setiap bangunan, hitung atau ekstrak dari tabel RAB / Analisa Harga Satuan / Rekapitulasi:
   - totalAnggaran (Rp total pekerjaan bangunan tersebut; gunakan total biaya konstruksi yang konsisten agar upah + bahan + lainnya mendekati totalAnggaran)
   - totalUpahTukang (Rp total biaya upah tenaga kerja / pekerja / tukang / kepala tukang / mandor)
   - persenUpahTukang (persentase upah terhadap totalAnggaran, angka 0-100)
   - totalBahan (Rp total biaya bahan bangunan / material konstruksi)
   - persenBahan (persentase bahan terhadap totalAnggaran, angka 0-100)
   - totalLainnya (Rp total alat / peralatan / K3 / operasional / lainnya bila ada; isi 0 jika tidak ada)
   - persenLainnya (persentase lainnya terhadap totalAnggaran, 0-100)
   - daftarBahanDipakai: daftar bahan material utama yang dipakai pada bangunan tersebut (gabungkan item material yang sama jika muncul di beberapa item pekerjaan dengan menjumlahkan volume dan subtotalnya). Untuk tiap bahan isi nama, satuan, volume, hargaSatuan, subtotal, persen (porsi % terhadap totalBahan atau totalAnggaran), dan kategori ('Batu & Pasir', 'Bahan', atau 'Alat / Lainnya').
3. Semua nilai uang harus dalam angka Rupiah murni (tanpa 'Rp', titik ribuan, atau teks). Jika RAB hanya mencantumkan rekap tanpa rincian harga satuan, berikan estimasi yang paling akurat berdasarkan angka di PDF.`;

  const promptText = `Analisis dokumen RAB PDF "${safeFileName}" ini dan keluarkan ringkasan per bangunan sesuai skema JSON: daftar bangunan beserta % Upah Tukang, % Bahan Material, nilai nominalnya, serta daftar bahan yang dipakai pada setiap bangunan.`;

  const rabSchema = {
    type: "object",
    properties: {
      tahunAnggaran: {
        type: "string",
        description: "Tahun anggaran yang tertera di dokumen jika ada, misal 2026.",
      },
      catatanUmum: {
        type: "string",
        description: "Catatan singkat dokumen RAB (1-2 kalimat).",
      },
      bangunan: {
        type: "array",
        description: "Daftar bangunan atau paket pekerjaan yang ditemukan dalam RAB PDF.",
        items: {
          type: "object",
          properties: {
            bangunanNama: {
              type: "string",
              description: "Nama bangunan atau pekerjaan utama.",
            },
            totalAnggaran: {
              type: "number",
              description: "Total anggaran RAB bangunan ini (Rupiah).",
            },
            totalUpahTukang: {
              type: "number",
              description: "Total anggaran upah tukang/pekerja pada bangunan ini (Rupiah).",
            },
            persenUpahTukang: {
              type: "number",
              description: "Persentase upah tukang terhadap total anggaran (0-100).",
            },
            totalBahan: {
              type: "number",
              description: "Total anggaran bahan/material pada bangunan ini (Rupiah).",
            },
            persenBahan: {
              type: "number",
              description: "Persentase bahan terhadap total anggaran (0-100).",
            },
            totalLainnya: {
              type: "number",
              description: "Total alat/K3/pekerjaan lainnya di luar upah & bahan (Rupiah).",
            },
            persenLainnya: {
              type: "number",
              description: "Persentase lainnya terhadap total anggaran (0-100).",
            },
            catatan: {
              type: "string",
              description: "Ringkasan singkat isi RAB bangunan ini.",
            },
            daftarBahanDipakai: {
              type: "array",
              description: "Daftar bahan material yang dipakai pada bangunan ini.",
              items: {
                type: "object",
                properties: {
                  nama: { type: "string" },
                  satuan: { type: "string" },
                  volume: { type: "number" },
                  hargaSatuan: { type: "number" },
                  subtotal: { type: "number" },
                  persen: { type: "number" },
                  kategori: { type: "string" },
                },
                required: ["nama", "subtotal"],
              },
            },
          },
          required: [
            "bangunanNama",
            "totalAnggaran",
            "totalUpahTukang",
            "persenUpahTukang",
            "totalBahan",
            "persenBahan",
            "daftarBahanDipakai",
          ],
        },
      },
    },
    required: ["bangunan"],
  };

  const modelsToTry = [
    { model: "gemini-4-hydrogen", thinking_level: "low" as const },
    { model: "gemini-3.5-flash-lite", thinking_level: "low" as const },
  ];

  let interaction: any = null;
  let lastError: any = null;

  for (const candidate of modelsToTry) {
    try {
      interaction = await ai.interactions.create({
        model: candidate.model,
        system_instruction: systemInstruction,
        input: [
          {
            type: "document",
            mime_type: "application/pdf",
            data: cleanBase64,
          },
          {
            type: "text",
            text: promptText,
          },
        ],
        generation_config: {
          thinking_level: candidate.thinking_level,
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: rabSchema,
        },
        store: false,
      });
      if (interaction?.output_text) break;
    } catch (err: any) {
      lastError = err;
      const errMsg = String(err?.message || "");
      const status = typeof err?.status === "number" ? err.status : 0;
      const isTransient =
        status === 503 ||
        status === 429 ||
        status === 500 ||
        errMsg.includes("503") ||
        errMsg.includes("429") ||
        errMsg.toLowerCase().includes("high demand") ||
        errMsg.toLowerCase().includes("temporarily unavailable");
      if (!isTransient) {
        throw err;
      }
      console.warn(
        `Model ${candidate.model} transient error (${status || errMsg}), mencoba fallback...`
      );
    }
  }

  if (!interaction) {
    throw lastError || new Error("Gagal menghubungi layanan AI untuk membaca PDF RAB.");
  }

  const rawOutput = (interaction.output_text || "").trim();
  if (!rawOutput) {
    const err: any = new Error(
      "Model AI tidak mengembalikan hasil pembacaan RAB. Coba unggah ulang PDF."
    );
    err.status = 502;
    throw err;
  }

  const cleanedJson = rawOutput
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const parsed = JSON.parse(cleanedJson) as {
    tahunAnggaran?: string;
    catatanUmum?: string;
    bangunan?: any[];
  };

  const rawBuildings = Array.isArray(parsed.bangunan) ? parsed.bangunan : [];
  if (rawBuildings.length === 0) {
    const err: any = new Error(
      "Dokumen PDF terbaca, tetapi tidak ditemukan rincian bangunan/upah/bahan RAB di dalamnya."
    );
    err.status = 422;
    throw err;
  }

  const nowTs = Date.now();
  const normalizedBangunan = rawBuildings.map((b, idx) => {
    const totalUpahTukang = Math.max(0, toFiniteNumber(b.totalUpahTukang, 0));
    const totalBahan = Math.max(0, toFiniteNumber(b.totalBahan, 0));
    const totalLainnya = Math.max(0, toFiniteNumber(b.totalLainnya, 0));
    const rawTotal = Math.max(0, toFiniteNumber(b.totalAnggaran, 0));
    const summedParts = totalUpahTukang + totalBahan + totalLainnya;
    const totalAnggaran = rawTotal > 0 ? rawTotal : summedParts;

    let persenUpahTukang = toFiniteNumber(b.persenUpahTukang, 0);
    let persenBahan = toFiniteNumber(b.persenBahan, 0);
    let persenLainnya = toFiniteNumber(b.persenLainnya, 0);

    if (totalAnggaran > 0 && summedParts > 0) {
      persenUpahTukang = roundOneDecimal((totalUpahTukang / totalAnggaran) * 100);
      persenBahan = roundOneDecimal((totalBahan / totalAnggaran) * 100);
      persenLainnya = roundOneDecimal((totalLainnya / totalAnggaran) * 100);
    } else {
      persenUpahTukang = roundOneDecimal(persenUpahTukang);
      persenBahan = roundOneDecimal(persenBahan);
      persenLainnya = roundOneDecimal(persenLainnya);
    }

    const rawItems = Array.isArray(b.daftarBahanDipakai) ? b.daftarBahanDipakai : [];
    const daftarBahanDipakai = rawItems
      .filter((item: any) => item && typeof item.nama === "string" && item.nama.trim())
      .map((item: any) => {
        const subtotal = Math.max(0, toFiniteNumber(item.subtotal, 0));
        const volume = toFiniteNumber(item.volume, 0);
        const hargaSatuan = toFiniteNumber(item.hargaSatuan, 0);
        const baseForPct = totalBahan > 0 ? totalBahan : totalAnggaran;
        const computedPersen =
          baseForPct > 0 && subtotal > 0
            ? roundOneDecimal((subtotal / baseForPct) * 100)
            : roundOneDecimal(toFiniteNumber(item.persen, 0));

        return {
          nama: item.nama.trim(),
          satuan: typeof item.satuan === "string" ? item.satuan.trim() : "",
          volume: volume > 0 ? volume : undefined,
          hargaSatuan: hargaSatuan > 0 ? hargaSatuan : undefined,
          subtotal,
          persen: computedPersen,
          kategori:
            typeof item.kategori === "string" && item.kategori.trim()
              ? item.kategori.trim()
              : "Bahan",
        };
      })
      .sort((a: any, bItem: any) => bItem.subtotal - a.subtotal);

    return {
      id: `rab-bgn-${nowTs}-${idx + 1}`,
      bangunanNama:
        typeof b.bangunanNama === "string" && b.bangunanNama.trim()
          ? b.bangunanNama.trim()
          : `Bangunan ${idx + 1}`,
      sourceFileName: safeFileName,
      totalAnggaran,
      totalUpahTukang,
      persenUpahTukang,
      totalBahan,
      persenBahan,
      totalLainnya,
      persenLainnya,
      daftarBahanDipakai,
      catatan: typeof b.catatan === "string" ? b.catatan.trim() : "",
    };
  });

  return {
    fileName: safeFileName,
    uploadedAt: new Date().toISOString(),
    tahunAnggaran:
      typeof parsed.tahunAnggaran === "string" ? parsed.tahunAnggaran.trim() : undefined,
    catatanUmum:
      typeof parsed.catatanUmum === "string" ? parsed.catatanUmum.trim() : undefined,
    bangunan: normalizedBangunan,
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  httpServer.requestTimeout = 300000;
  httpServer.keepAliveTimeout = 65000;
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "50mb" }));
  app.use(express.raw({ type: "application/pdf", limit: "30mb" }));

  // API health
  app.get("/api/health", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ status: "ok" });
  });

  // Chunked RAB PDF Upload Step 1: Start Upload Job
  app.post("/api/rab/upload-start", (req, res) => {
    cleanupExpiredRabJobs();
    const { fileName, totalChunks } = (req.body || {}) as {
      fileName?: string;
      totalChunks?: number;
    };
    const count = Number(totalChunks);
    if (!Number.isInteger(count) || count < 1 || count > 200) {
      return res.status(400).json({
        error: "Jumlah bagian (chunk) upload PDF tidak valid.",
      });
    }
    const safeFileName =
      typeof fileName === "string" && fileName.trim()
        ? fileName.trim()
        : "RAB_Proyek.pdf";
    const jobId = `rabjob-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const job: RabUploadJob = {
      id: jobId,
      fileName: safeFileName,
      totalChunks: count,
      chunks: new Array(count).fill(null),
      status: "uploading",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    rabJobs.set(jobId, job);
    saveRabJobMeta(job);
    res.setHeader("Cache-Control", "no-store");
    return res.json({ success: true, jobId });
  });

  // Chunked RAB PDF Upload Step 2: Receive Small Base64 Chunk (<1MB per request)
  app.post("/api/rab/upload-chunk", (req, res) => {
    const { jobId, chunkIndex, data } = (req.body || {}) as {
      jobId?: string;
      chunkIndex?: number;
      data?: string;
    };
    const job = getRabJob(jobId);
    if (!job) {
      return res.status(404).json({
        error: "Sesi upload RAB tidak ditemukan atau sudah kedaluwarsa. Coba unggah ulang.",
      });
    }
    const idx = Number(chunkIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= job.totalChunks) {
      return res.status(400).json({ error: "Indeks bagian upload PDF tidak valid." });
    }
    if (typeof data !== "string" || !data) {
      return res.status(400).json({ error: "Data bagian upload PDF kosong." });
    }
    const buf = Buffer.from(data, "base64");
    job.chunks[idx] = buf;
    job.updatedAt = Date.now();
    try {
      const dir = ensureRabJobDir(job.id);
      fs.writeFileSync(path.join(dir, `chunk-${idx}.bin`), buf);
      saveRabJobMeta(job);
    } catch {
      // ignore disk write error
    }
    res.setHeader("Cache-Control", "no-store");
    return res.json({ success: true, receivedIndex: idx });
  });

  // Chunked RAB PDF Upload Step 3: Trigger Async Analysis
  app.post("/api/rab/upload-finish", (req, res) => {
    const { jobId } = (req.body || {}) as { jobId?: string };
    const job = getRabJob(jobId);
    if (!job) {
      return res.status(404).json({
        error: "Sesi upload RAB tidak ditemukan. Silakan unggah ulang file PDF.",
      });
    }
    if (job.chunks.some((c) => c === null)) {
      return res.status(400).json({
        error: "Sebagian file PDF belum selesai terunggah. Silakan coba lagi.",
      });
    }

    const fullBuffer = Buffer.concat(job.chunks as Buffer[]);
    // Free chunk buffers right away
    job.chunks = [];
    job.status = "processing";
    job.updatedAt = Date.now();
    saveRabJobMeta(job);

    const cleanBase64 = fullBuffer.toString("base64");
    analyzeRabPdfBase64(job.fileName, cleanBase64)
      .then((result) => {
        job.status = "done";
        job.data = result;
        job.updatedAt = Date.now();
        saveRabJobMeta(job);
      })
      .catch((err: any) => {
        console.error("Background RAB PDF analysis error:", err);
        job.status = "error";
        job.error =
          err?.message ||
          "Terjadi kesalahan saat menganalisis PDF RAB melalui Gemini API.";
        job.updatedAt = Date.now();
        saveRabJobMeta(job);
      });

    res.setHeader("Cache-Control", "no-store");
    return res.json({ success: true, jobId: job.id, status: job.status });
  });

  // Chunked RAB PDF Upload Step 4: Poll Job Status
  app.get("/api/rab/job/:jobId", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const job = getRabJob(req.params.jobId);
    if (!job) {
      return res.status(404).json({
        status: "error",
        error: "Sesi analisis PDF tidak ditemukan atau kedaluwarsa.",
      });
    }
    job.updatedAt = Date.now();
    if (job.status === "done") {
      return res.json({ status: "done", data: job.data });
    }
    if (job.status === "error") {
      return res.json({ status: "error", error: job.error });
    }
    return res.json({ status: job.status });
  });

  // Direct single-shot endpoint (supports both JSON base64 and raw application/pdf)
  app.post("/api/rab/analyze-pdf", async (req, res) => {
    try {
      let cleanBase64 = "";
      let safeFileName = "RAB_Proyek.pdf";

      if (Buffer.isBuffer(req.body)) {
        cleanBase64 = req.body.toString("base64");
        const headerName = req.headers["x-file-name"];
        if (typeof headerName === "string" && headerName.trim()) {
          try {
            safeFileName = decodeURIComponent(headerName.trim());
          } catch {
            safeFileName = headerName.trim();
          }
        }
      } else {
        const { fileName, pdfBase64 } = (req.body || {}) as {
          fileName?: string;
          pdfBase64?: string;
        };
        if (typeof fileName === "string" && fileName.trim()) {
          safeFileName = fileName.trim();
        }
        if (typeof pdfBase64 === "string") {
          cleanBase64 = pdfBase64
            .replace(/^data:[^;]+;base64,/i, "")
            .replace(/\s+/g, "");
        }
      }

      const data = await analyzeRabPdfBase64(safeFileName, cleanBase64);
      res.setHeader("Cache-Control", "no-store");
      return res.json({ success: true, data });
    } catch (err: any) {
      console.error("Error analyzing RAB PDF:", err);
      const status = typeof err?.status === "number" ? err.status : 500;
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error:
          err?.message ||
          "Terjadi kesalahan saat menganalisis PDF RAB melalui Gemini API.",
      });
    }
  });

  // API endpoint to backup / sync LPJ data
  app.post("/api/sync", (req, res) => {
    // Allows persistent sync or cloud echo
    res.json({ success: true, timestamp: new Date().toISOString() });
  });

  // Guarantee JSON 404 for unknown /api routes (avoid HTML SPA fallback on /api/*)
  app.use("/api", (req, res) => {
    res.status(404).json({
      error: `Endpoint ${req.method} ${req.originalUrl} tidak tersedia pada server ini.`,
    });
  });

  // Vite middleware for development vs static serve for production
  if (process.env.NODE_ENV !== "production") {
    const hmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith("sw.js") ||
            filePath.endsWith("manifest.webmanifest")
          ) {
            res.setHeader("Cache-Control", "no-cache");
          }
        },
      }),
    );
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`LPJ REVITALISASI Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
