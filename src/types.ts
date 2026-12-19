export interface SubItem {
  id: string;
  nama: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  subtotal: number;
}

export type TransactionMetode = 'TUNAI' | 'BANK' | 'TARIK_TUNAI';
export type TransactionJenis = 'PENERIMAAN' | 'PENGELUARAN';

export type DinasTemplateKategori =
  | 'manual'
  | 'dana_bantuan'
  | 'tarik_tunai'
  | 'belanja_material_pajak'
  | 'konsumsi_rapat'
  | 'jasa_perencana'
  | 'belanja_siplah'
  | 'nota_kecil'
  | 'upah_harian'
  | 'upah_tukang_periode';

export interface Transaction {
  id: string;
  tanggal: string; // e.g. "2026-08-16" or "16/08/2026"
  uraian: string;
  nomorBukti: string; // e.g. "KW-07-001", "TF-07-001", "CEK-07-001", "SPL-07-001", "NT-07-001"
  metode: TransactionMetode;
  jenis: TransactionJenis;
  penerimaan: number;
  pengeluaran: number;
  penerima?: string; // Nama pihak ketiga / penerima dana
  jenisBiaya?: string; // e.g. "Bahan", "Upah", "Alat", "Operasional"
  subItems?: SubItem[];
  keterangan?: string;
  templateKategori?: DinasTemplateKategori;
  createdAt?: string;
}

export type PosisiTarikTunaiBku = 'penerimaan' | 'pengeluaran' | 'kedua_sisi';

export interface ProjectProfile {
  namaSekolah: string;
  alamat: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  tahunAnggaran: string;
  bulanLaporan: string;
  tanggalTutupBuku: string;
  judulPekerjaan: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  namaBendahara: string;
  nipBendahara: string;
  namaPanitia: string;
  namaKetuaP2S?: string;
  namaPelaksana?: string;
  tempatPelunasan: string;
  tampilkanTarikTunaiDiBku?: boolean;
  posisiTarikTunaiDiBku?: PosisiTarikTunaiBku;
  kopTampilkanDiKwitansi?: boolean;
  kopBaris1?: string;
  kopBaris2?: string;
  kopBaris3?: string;
  kopKodePos?: string;
  kopLogoKiri?: string;
  kopLogoKanan?: string;
  kopShowLogoKiri?: boolean;
  kopShowLogoKanan?: boolean;
}

export type ActiveTab =
  | 'dashboard'
  | 'bku'
  | 'bku-tunai'
  | 'bk-bank'
  | 'bku-pajak'
  | 'kwitansi'
  | 'daftar-barang'
  | 'daftar-tukang'
  | 'input';

export type SubTabDaftarBarang = 'bahan' | 'tukang';

export type JenisPajak =
  | 'PPN'
  | 'PPH 22'
  | 'PPh 22'
  | 'PPN + PPh 22'
  | 'PPN + PPh 4%'
  | 'PPN + PPh 23'
  | 'PPN + PPh 21'
  | 'PPH 21'
  | 'PPh 21'
  | 'PPH 23'
  | 'PPh 23'
  | 'PPH 4'
  | 'PPh 4%'
  | 'PPh Pasal 4(2)'
  | 'Pajak Daerah'
  | 'Custom'
  | string;

export type JenisBuktiPajak =
  | 'Bukti Pungut'
  | 'Bukti Potong'
  | 'Faktur Pajak'
  | 'NTPN'
  | 'NTPD'
  | string;

export interface PajakRowItem {
  id: string;
  tanggal: string; // e.g. "08/07/2026"
  nomorBukti: string; // No. Bukti Transaksi e.g. "KW-07-001", "BPN-07-001", "BPD-07-001"
  uraian: string;
  penerimaan: number;
  pengeluaran: number;
  isTaxRow?: boolean;
  jenisPajak?: JenisPajak;
  jenisBuktiPajak?: JenisBuktiPajak; // e.g. "Bukti Pungut", "Faktur Pajak", "Bukti Potong", "NTPN", "NTPD"
  nomorBuktiPajak?: string; // e.g. "PBJT-2607-0001", "040026000000700001", "3A37DFE702393E0F"
  statusSetor?: 'SUDAH' | 'BELUM';
  keteranganSetor?: string; // e.g. "Belum setor", "Meskipun nihil, tetap harus dicatat"
  metodeSumber?: 'BANK' | 'TUNAI'; // Sumber kas agar masuk ke Buku Bank atau Kas Tunai yang tepat
  isNihilTax?: boolean; // True jika pajak 0% (misal upah harian <= 450rb) yang tetap dicatat di Buku Pajak
  linkedTxId?: string;
}

export interface CustomBahanItem {
  id: string;
  namaBarang: string;
  satuanDisplay: string; // Kolom "Satuan" diisi jumlah total + satuan e.g. "50 Sak"
  volume: number;
  namaSatuan: string;
  harga: number;
  total: number;
}

export interface MasterBahanItem {
  id: string;
  namaBarang: string;
  namaSatuan: string;
  harga: number;
  kategori?: string;
  updatedAt?: string;
}

export type KategoriPekerja = 'Kepala Tukang' | 'Tukang' | 'Pekerja' | 'Mandor' | 'Knek' | 'TUKANG' | 'KNEK' | string;

export interface HariKerjaRecord {
  // Minggu I (Hari 1 s.d 7)
  m1_1?: number; // Hari I
  m1_2?: number; // Hari II
  m1_3?: number; // Hari III
  m1_4?: number; // Hari IV
  m1_5?: number; // Hari V
  m1_6?: number; // Hari VI
  m1_7?: number; // Hari VII

  // Minggu II (Hari 8 s.d 14)
  m2_1?: number; // Hari I
  m2_2?: number; // Hari II
  m2_3?: number; // Hari III
  m2_4?: number; // Hari IV
  m2_5?: number; // Hari V
  m2_6?: number; // Hari VI
  m2_7?: number; // Hari VII

  // Legacy single-week keys for backward-compatibility
  minggu?: number;
  senin?: number;
  selasa?: number;
  rabu?: number;
  kamis?: number;
  jumat?: number;
  sabtu?: number;
}

export interface PekerjaTukang {
  id: string;
  kategori: KategoriPekerja;
  tenagaKerja?: string; // e.g. "Kepala Tukang", "Tukang", "Pekerja"
  kodeMtp?: 'K' | 'T' | 'P' | 'M'; // K = Kepala Tukang, T = Tukang, P = Pekerja
  tempatTinggal?: 'dalam_desa' | 'luar_desa'; // Tempat tinggal: Dalam Desa / Luar Desa
  nama: string;
  hariKerja: HariKerjaRecord;
  upahHarian: number;
  paraf?: string;
}

export interface BangunanProyek {
  id: string;
  nama: string;         // e.g. "Pembangunan Laboratorium Komputer dan UKS"
  kode?: string;        // e.g. "BG-01"
  lokasi?: string;      // ALAMAT
  keterangan?: string;  // Keterangan / jenis pekerjaan bangunan
  createdAt?: string;
}

export interface AbsenMingguanTukang {
  id: string;
  bangunanId?: string;  // ID Bangunan yang dikerjakan
  proyek: string;       // PEKERJAAN
  namaSekolah?: string; // NAMA SEKOLAH
  lokasi: string;       // ALAMAT
  periodeKe?: number;   // PERIODE (2 MINGGU) KE (1, 2, 3...)
  mingguKe: number;     // MINGGU KE (atau nomor periode 2-mingguan)
  hariTanggal: string;  // PERTANGGAL (e.g. "19/08/2026 s.d 25/08/2026")
  pekerja: PekerjaTukang[];
  hariLibur?: string[];
  namaKepalaSekolah?: string;
  nipKepalaSekolah?: string;
  namaBendahara?: string;
  nipBendahara?: string;
  namaKetuaP2S?: string;
  namaPelaksana?: string;
}

export interface RabBahanAcuanItem {
  nama: string;
  satuan?: string;
  volume?: number;
  hargaSatuan?: number;
  subtotal: number;
  persen?: number;
  kategori?: string; // e.g. 'Bahan', 'Batu & Pasir', 'Alat / Lainnya'
}

export interface RabBuildingAcuan {
  id: string;
  bangunanNama: string;
  sourceFileName?: string;
  totalAnggaran: number;
  totalUpahTukang: number;
  persenUpahTukang: number;
  totalBahan: number;
  persenBahan: number;
  totalLainnya: number;
  persenLainnya: number;
  daftarBahanDipakai: RabBahanAcuanItem[];
  catatan?: string;
}

export interface RabPdfAcuanSummary {
  fileName: string;
  uploadedAt: string;
  tahunAnggaran?: string;
  bangunan: RabBuildingAcuan[];
  catatanUmum?: string;
}

export interface DataSnapshot {
  id: string;
  savedAt: string;
  label: string;
  profile: ProjectProfile;
  transactions: Transaction[];
  pajakRows: PajakRowItem[];
  bangunanList: BangunanProyek[];
  absenTukangList: AbsenMingguanTukang[];
  customBahanList: CustomBahanItem[];
  masterBahanList?: MasterBahanItem[];
  rabPdfAcuan?: RabPdfAcuanSummary | null;
  rabBangunanMapping?: Record<string, string>;
}

