import React, { useMemo, useState } from 'react';
import {
  X,
  BookOpen,
  LayoutDashboard,
  Banknote,
  Landmark,
  FileCheck2,
  Receipt,
  PackageCheck,
  Settings,
  HardDrive,
  Search,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  RotateCcw,
  Calculator,
  Printer,
  HelpCircle,
} from 'lucide-react';
import { useLpjStore } from '../store/lpjStore';
import { ActiveTab } from '../types';

interface GuideStep {
  title: string;
  desc: string;
}

interface GuideFeatureItem {
  name: string;
  detail: string;
}

interface GuideSection {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  steps: GuideStep[];
  features: GuideFeatureItem[];
  tips: string[];
  actionLabel?: string;
  targetTab?: ActiveTab;
  targetModal?: 'profile' | 'backup';
  keywords: string[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'dashboard',
    number: '01',
    title: 'Dashboard',
    subtitle: 'Ringkasan Dana, Realisasi & Navigasi Cepat',
    icon: LayoutDashboard,
    summary:
      'Halaman utama untuk memantau kondisi keuangan proyek DAK Fisik secara menyeluruh dalam satu layar: total dana masuk, total belanja, sisa saldo bank, sisa kas tunai, serta persentase realisasi anggaran.',
    steps: [
      {
        title: '1. Cek Kartu Ringkasan Anggaran',
        desc: 'Perhatikan 4 kartu utama di bagian atas: Total Penerimaan Dana Bantuan, Total Pengeluaran/Belanja, Sisa Saldo Gabungan, dan Rincian Saldo Bank vs Kas Tunai.',
      },
      {
        title: '2. Pantau Progres Realisasi & Keseimbangan Kas',
        desc: 'Pastikan persentase realisasi sesuai tahapan fisik pekerjaan di lapangan dan tidak ada selisih kas antara BKU Umum dengan gabungan Bank + Tunai.',
      },
      {
        title: '3. Gunakan Tombol Akses Cepat',
        desc: 'Dari Dashboard Anda bisa langsung menekan tombol "+ Input Transaksi", membuka "Pengaturan Kop", atau berpindah cepat ke BK Umum, BKU Tunai, BK Bank, BKU Pajak, dan Cetak Kwitansi.',
      },
    ],
    features: [
      {
        name: 'Kartu Identitas Sekolah & Bulan Aktif',
        detail: 'Menampilkan nama sekolah, judul pekerjaan, serta bulan laporan aktif sesuai Pengaturan Kop.',
      },
      {
        name: 'Grafik & Statistik Belanja per Kategori',
        detail: 'Memecah total pengeluaran berdasarkan Bahan, Upah, Alat, dan Operasional secara otomatis.',
      },
      {
        name: 'Tombol Input Transaksi (+)',
        detail: 'Membuka form transaksi template dinas yang langsung menyinkronkan BKU Umum, Bank/Tunai, dan Pajak.',
      },
    ],
    tips: [
      'Saat pertama kali membuka aplikasi baru (atau setelah Reset), ubah terlebih dahulu Identitas Sekolah & Nama Pejabat melalui Pengaturan Kop sebelum menginput transaksi pertama.',
    ],
    actionLabel: 'Buka Dashboard',
    targetTab: 'dashboard',
    keywords: ['dashboard', 'ringkasan', 'saldo', 'realisasi', 'awal', 'grafik'],
  },
  {
    id: 'bku',
    number: '02',
    title: 'BK Umum (BKU)',
    subtitle: 'Buku Kas Umum Format Dinas — Sinkron 4 Buku',
    icon: BookOpen,
    summary:
      'Buku induk pembukuan yang mencatat seluruh mutasi penerimaan dan pengeluaran kas secara kronologis per bulan, lengkap dengan Penutupan Kas Bulanan (Perbedaan = Rp 0) dan Rekapitulasi Pajak.',
    steps: [
      {
        title: '1. Input Transaksi dengan Template Dinas',
        desc: 'Klik "INPUT TRANSAKSI" di sidebar kiri, lalu pilih kategori template (Dana Masuk SP2D, Tarik Tunai CEK, Belanja Material + Pajak, Konsumsi Rapat, Jasa Perencana, SIPLah, Nota Kecil, atau Upah Tukang).',
      },
      {
        title: '2. Perhatikan Input Nilai Belanja & Pajak',
        desc: 'Pada format dinas, nilai belanja yang dicatat di kolom pengeluaran sudah termasuk DPP + PPN/Pajak Daerah. Aplikasi otomatis menampilkan rincian DPP + pajak pada uraian dan membuat baris pungutan pajak di BKU.',
      },
      {
        title: '3. Filter Bulan & Cari Transaksi',
        desc: 'Gunakan tombol "Semua Bulan" atau pilih bulan tertentu di toolbar atas untuk fokus pada satu bulan tutup buku, serta gunakan kolom pencarian untuk mencari berdasarkan uraian, nomor bukti (KW/TF/CEK), atau nominal.',
      },
      {
        title: '4. Rapikan, Sisipkan Nomor, atau Undo/Redo',
        desc: 'Jika ada nomor kuitansi terlewat gunakan "Ganti & Urutkan". Jika memiliki ratusan transaksi lama yang belum seragam, gunakan "Rapikan Format Dinas". Bila ada kekeliruan, klik tombol "Restore (Undo)" untuk mundur atau "Maju (Redo)".',
      },
    ],
    features: [
      {
        name: 'Tarik Tunai: AKTIF / NON-AKTIF',
        detail: 'Mengatur apakah mutasi penarikan uang dari bank (CEK) ditampilkan di BKU Umum atau hanya di BK Bank & BKU Tunai sesuai kebiasaan pemeriksa daerah.',
      },
      {
        name: 'Ganti & Urutkan Nomor Bukti',
        detail: 'Menyisipkan nomor bukti di tengah urutan dan menggeser nomor berikutnya secara otomatis, menukar 2 nomor bukti, atau menyelaraskan tanggal BKU.',
      },
      {
        name: 'Rapikan Format Dinas',
        detail: 'Mengonversi massal uraian dan nama toko ratusan transaksi lama menjadi format resmi dinas tanpa merubah nominal belanja yang sudah Anda tetapkan.',
      },
      {
        name: 'Restore (Undo) & Maju (Redo)',
        detail: 'Menyimpan hingga 10 riwayat perubahan terakhir. Klik Restore (Undo) untuk kembali ke kegiatan sebelumnya kapan saja.',
      },
      {
        name: 'Export Excel (.xlsx) & Cetak PDF',
        detail: 'Tersedia di toolbar atas halaman BKU untuk mengunduh laporan multi-sheet atau mencetak langsung lengkap dengan tanda tangan tutup buku.',
      },
    ],
    tips: [
      'Selalu periksa bagian bawah tabel tutup buku setiap bulan: pastikan baris "Perbedaan" menunjukkan angka Rp 0,00 yang menandakan BKU Umum sudah seimbang 100% dengan Bank + Tunai.',
    ],
    actionLabel: 'Buka BK Umum',
    targetTab: 'bku',
    keywords: ['bku', 'bk umum', 'umum', 'tarik tunai', 'rapikan', 'undo', 'redo', 'restore', 'urutkan', 'excel'],
  },
  {
    id: 'bku-tunai',
    number: '03',
    title: 'BKU Tunai',
    subtitle: 'Buku Pembantu Kas Tunai & Rincian Sub-Item Nota',
    icon: Banknote,
    summary:
      'Mencatat pergerakan uang tunai di tangan Bendahara, mulai dari uang masuk hasil Tarik Tunai dari bank (CEK), pembayaran belanja tunai (KW/NT), upah tukang, hingga pungutan dan setoran pajak tunai.',
    steps: [
      {
        title: '1. Catat Penarikan Tunai dari Bank Terlebih Dahulu',
        desc: 'Sebelum menginput belanja tunai, pastikan sudah ada transaksi "Tarik Tunai (CEK)" agar saldo kas tunai di BKU Tunai tidak minus.',
      },
      {
        title: '2. Input Belanja Tunai Beserta Rincian Barang (Sub-Item Nota)',
        desc: 'Saat menginput belanja material/konsumsi tunai, Anda dapat menambahkan daftar rincian barang (misal: Semen 50 sak, Pasir 2 ret, Besi 20 btg) agar masuk ke Daftar Barang/Belanja dan muncul sebagai lampiran nota.',
      },
      {
        title: '3. Cek Item Nota & Cetak Rincian',
        desc: 'Pada baris belanja yang memiliki lencana "item nota", klik tombol mata/rincian untuk melihat atau mengedit isi nota. Saat akan mencetak lampiran lengkap, aktifkan tampilan item nota sebelum klik Cetak.',
      },
    ],
    features: [
      {
        name: 'Otomatis Terima Dana dari Tarik Tunai (CEK)',
        detail: 'Setiap transaksi Tarik Tunai otomatis masuk di kolom Penerimaan BKU Tunai dan kolom Kredit BK Bank secara bersamaan.',
      },
      {
        name: 'Detail Sub-Item Nota Belanja',
        detail: 'Satu kuitansi/nota dapat memuat puluhan jenis barang berbeda lengkap dengan volume, satuan, dan harga satuan.',
      },
      {
        name: 'Tombol Quick Input & Export BKU Tunai',
        detail: 'Tersedia di bagian atas halaman BKU Tunai lengkap dengan tombol Restore (Undo) & Redo.',
      },
    ],
    tips: [
      'Jika saldo kas tunai tiba-tiba berwarna merah/minus di pertengahan bulan, periksa urutan tanggal antara transaksi Tarik Tunai (CEK) dan tanggal Belanja Tunai (KW).',
    ],
    actionLabel: 'Buka BKU Tunai',
    targetTab: 'bku-tunai',
    keywords: ['tunai', 'bku tunai', 'kas tunai', 'nota', 'sub item', 'cek', 'barang'],
  },
  {
    id: 'bk-bank',
    number: '04',
    title: 'BK Bank',
    subtitle: 'Buku Pembantu Kas Bank (Rekening Giro / Tabungan)',
    icon: Landmark,
    summary:
      'Memantau mutasi rekening bank sekolah: Debet (dana bantuan masuk tahap 1/2/3 atau jasa giro), Kredit (penarikan tunai CEK, transfer langsung TF ke penyedia/SIPLah, serta pembayaran pajak non-tunai).',
    steps: [
      {
        title: '1. Input Dana Bantuan Masuk (Debet Bank)',
        desc: 'Gunakan template "Dana Masuk Bantuan" dengan metode Bank. Nominal ini menjadi saldo awal/sumber utama rekening bank sekolah.',
      },
      {
        title: '2. Input Penarikan Tunai ke Kas (Kredit Bank -> Debet Tunai)',
        desc: 'Gunakan metode "Tarik Tunai (CEK)". Nilai penarikan otomatis mengurangi saldo BK Bank dan menambah saldo BKU Tunai.',
      },
      {
        title: '3. Input Pembayaran Transfer / SIPLah (Kredit Bank)',
        desc: 'Untuk belanja yang dibayar langsung dari rekening sekolah (transfer vendor, SIPLah, atau jasa konsultan non-tunai), pilih metode "BANK (Transfer)".',
      },
    ],
    features: [
      {
        name: 'Sinkronisasi Otomatis Rekening Koran',
        detail: 'Saldo akhir tiap bulan di BK Bank menjadi Saldo Awal Bank pada bulan berikutnya secara otomatis.',
      },
      {
        name: 'Pelacakan Transaksi Transfer (TF / SPL / CEK)',
        detail: 'Memisahkan transaksi non-tunai dari kas tunai sehingga mempermudah pencocokan dengan print-out rekening koran bank.',
      },
    ],
    tips: [
      'Cocokkan "Saldo Akhir Bank" setiap akhir bulan dengan saldo rekening koran bank sekolah (di luar bunga/biaya admin jika tidak dibukukan di DAK).',
    ],
    actionLabel: 'Buka BK Bank',
    targetTab: 'bk-bank',
    keywords: ['bank', 'bk bank', 'rekening', 'transfer', 'sp2d', 'cek', 'debet', 'kredit'],
  },
  {
    id: 'bku-pajak',
    number: '05',
    title: 'BKU Pajak',
    subtitle: 'Buku Pembantu Pajak (10 Kolom), Rumus Tarif & Status Setor',
    icon: FileCheck2,
    summary:
      'Mencatat seluruh pemungutan (Penerimaan) dan penyetoran (Pengeluaran) pajak secara akurat sesuai format dinas 10 kolom, dilengkapi tombol status centang Belum Setor / Sudah Setor serta kalkulator tarif pajak resmi.',
    steps: [
      {
        title: '1. Pahami Rumus & Tarif Pajak Resmi di Aplikasi',
        desc: 'PPN 11% dihitung dari DPP (DPP × 11%, atau dari nilai bruto = Bruto × 11 / 111). PPh Pasal 22 (1,5%) = DPP × 1,5%. PPh Pasal 23 sewa/jasa = 2%. PPh Pasal 4(2) konstruksi/konsultan = 1,75% / 3,5% / 4%. PPh 21 = 0,5% / 2,5% / 5% / 15%. Pajak Daerah / PBJT Konsumsi = 10% dari DPP (Bruto × 10 / 110).',
      },
      {
        title: '2. Gunakan Tombol Centang Status Setor Pajak',
        desc: 'Untuk transaksi pungutan pajak yang masih berstatus "Belum Setor", klik tombol centang / "Setor Pajak" pada kolom Aksi (atau centang banyak baris sekaligus) untuk mengisikan Tanggal Setor, Nomor Bukti Setor, dan NTPN.',
      },
      {
        title: '3. Filter & Sinkronisasi Transaksi Lama',
        desc: 'Gunakan filter "Semua / Belum Setor / Sudah Setor" untuk mengecek tunggakan pajak. Gunakan tombol "Sinkronkan dari BKU" bila ingin menarik pajak dari transaksi lama atau "Bersihkan Non-Pajak" agar hanya baris berpajak yang tampil.',
      },
    ],
    features: [
      {
        name: 'Format Resmi 10 Kolom & Saldo Pajak',
        detail: 'Menampilkan No, Tanggal, Jenis Bukti Pajak, No Bukti Pajak, Uraian, Jenis Pajak, Penerimaan (Pungutan), Pengeluaran (Setoran), Saldo, dan Aksi/Status.',
      },
      {
        name: 'Tombol Setor Pajak (Belum Setor vs Sudah Setor)',
        detail: 'Memungkinkan bendahara menandai pajak mana yang sudah disetor ke kas negara (dengan NTPN) dan mana yang masih terutang di kas sekolah.',
      },
      {
        name: 'Kalkulator Pajak Otomatis & Preset Custom',
        detail: 'Menghitung PPN, PPh 22, PPh 23, PPh 4(2), PPh 21, dan PBJT 10% otomatis dari nominal belanja bruto maupun DPP tanpa salah hitung.',
      },
    ],
    tips: [
      'Jika saldo akhir BKU Pajak masih bernilai positif (> Rp 0), berarti masih ada pajak yang sudah dipungut tetapi belum disetor. Cek filter "Belum Setor" untuk menemukannya dalam 1 klik.',
    ],
    actionLabel: 'Buka BKU Pajak',
    targetTab: 'bku-pajak',
    keywords: ['pajak', 'ppn', 'pph', 'pbjt', 'pajak daerah', 'setor', 'belum setor', 'ntpn', 'centang', '11%', '10%'],
  },
  {
    id: 'kwitansi',
    number: '06',
    title: 'Cetak Kwitansi',
    subtitle: 'Kwitansi Pembayaran Resmi, Terbilang & Tanda Tangan 3 Pihak',
    icon: Receipt,
    summary:
      'Membuat dan mencetak lembar kwitansi resmi untuk setiap transaksi pengeluaran secara instan, lengkap dengan angka Terbilang otomatis, rincian nota barang, serta tanda tangan Kepala Sekolah, Bendahara/Pelaksana, dan Penerima.',
    steps: [
      {
        title: '1. Pilih Transaksi Pengeluaran',
        desc: 'Pilih transaksi dari daftar dropdown atau daftar kwitansi di sebelah kiri. Data nomor bukti, tanggal, uraian, dan nominal langsung terisi otomatis.',
      },
      {
        title: '2. Sesuaikan Penerima & Tempat/Tanggal Lunas',
        desc: 'Periksa nama toko/penerima dan lokasi pelunasan ("Lunas dibayar tanggal..."). Anda juga dapat mengaksesnya langsung dari tombol ikon kwitansi hijau di tabel BKU Umum/Tunai.',
      },
      {
        title: '3. Cetak Satu Kwitansi atau Semua Sekaligus',
        desc: 'Klik "Cetak / PDF" untuk mencetak kwitansi yang sedang dipilih ke printer atau PDF, atau gunakan opsi cetak masal / export sesuai kebutuhan LPJ.',
      },
    ],
    features: [
      {
        name: 'Konversi Terbilang Otomatis Bahasa Indonesia',
        detail: 'Mengubah angka rupiah menjadi huruf terbilang baku secara akurat tanpa kesalahan ketik.',
      },
      {
        name: 'Lampiran Rincian Nota Terintegrasi',
        detail: 'Bila transaksi memiliki sub-item nota, kwitansi menampilkan rincian belanja secara rapi.',
      },
      {
        name: 'Kop & Penandatangan Dinamis',
        detail: 'Nama Kepala Sekolah, NIP, Bendahara, dan Ketua P2SP otomatis diambil dari Pengaturan Kop.',
      },
    ],
    tips: [
      'Pastikan Nama Toko / Penerima sudah terisi rapi pada setiap transaksi belanja agar kolom "Sudah terima dari" dan tanda tangan penerima pada kwitansi siap pakai tanpa edit manual.',
    ],
    actionLabel: 'Buka Cetak Kwitansi',
    targetTab: 'kwitansi',
    keywords: ['kwitansi', 'kuitansi', 'cetak', 'terbilang', 'tanda tangan', 'penerima', 'lunas'],
  },
  {
    id: 'daftar-barang',
    number: '07',
    title: 'Daftar Barang/Belanja & Upah Tukang',
    subtitle: 'Rekap Material Otomatis, Ubah Harga Massal & Absensi Tukang DAK',
    icon: PackageCheck,
    summary:
      'Terdiri dari 2 tab utama: (1) Daftar Bahan untuk merekap total pembelian seluruh jenis material dan mengubah harga satuan secara massal; serta (2) Daftar Tukang untuk mengelola absensi harian dan tanda terima upah tukang per bangunan.',
    steps: [
      {
        title: '1. Tab Daftar Bahan — Pantau Rekap Material',
        desc: 'Semua barang dari rincian nota transaksi otomatis terkumpul di sini. Anda bisa menyaring per bulan, menambah item bahan manual, atau klik "Ubah Harga" pada suatu material untuk memperbarui harga satuan sekaligus di transaksi terkait.',
      },
      {
        title: '2. Tab Daftar Tukang — Pilih Bangunan & Periode DAK',
        desc: 'Pilih nama bangunan/pekerjaan (atau tambah bangunan baru), lalu pilih periode jadwal DAK 2-mingguan (atau ubah ke tampilan 1-mingguan).',
      },
      {
        title: '3. Isi Absensi Harian (I–VII) & Upah Pekerja',
        desc: 'Klik sel hari kerja (1 = masuk, 0 = libur/tidak masuk), atur Hari Libur Bersama, dan tambahkan pekerja dengan kategori Kepala Tukang (K), Tukang (T), atau Pekerja (P) beserta upah hariannya.',
      },
      {
        title: '4. Cetak Daftar Hadir & Tanda Terima Upah',
        desc: 'Total upah dihitung otomatis (Jumlah Hari × Upah Harian) lengkap dengan kolom paraf pekerja dan pengesahan Kepala Sekolah & Bendahara.',
      },
    ],
    features: [
      {
        name: 'Agregasi Bahan Otomatis + Edit Harga Massal',
        detail: 'Mempercepat koreksi harga satuan material yang sama di banyak nota sekaligus.',
      },
      {
        name: 'Multi-Bangunan & Periode 2-Mingguan DAK 2026',
        detail: 'Mendukung banyak unit bangunan sekolah dengan periode kerja berurutan dan penyortiran hierarki peran tukang.',
      },
      {
        name: 'Rekap Global Nama Pekerja',
        detail: 'Mengubah nama, upah, atau asal desa pekerja sekaligus di semua minggu/periode tanpa mengetik ulang satu per satu.',
      },
    ],
    tips: [
      'Gunakan fitur "Tambah Bangunan" bila sekolah Anda mengerjakan lebih dari satu ruang/gedung agar daftar hadir upah tukang terpisah rapi per bangunan.',
    ],
    actionLabel: 'Buka Daftar Barang & Tukang',
    targetTab: 'daftar-barang',
    keywords: ['barang', 'bahan', 'material', 'tukang', 'upah', 'absen', 'absensi', 'bangunan', 'daftar barang'],
  },
  {
    id: 'pengaturan-kop',
    number: '08',
    title: 'Pengaturan Kop & Bulan Laporan',
    subtitle: 'Identitas Sekolah, Pejabat Penandatangan & Tanggal Tutup Buku',
    icon: Settings,
    summary:
      'Pusat pengaturan identitas resmi sekolah, nama proyek, pejabat penandatangan, bulan laporan aktif, serta opsi tampilan Tarik Tunai di BKU yang otomatis tercetak pada seluruh kop laporan dan kwitansi.',
    steps: [
      {
        title: '1. Cara Membuka Pengaturan Kop',
        desc: 'Klik kartu identitas sekolah berwarna ungu-emas dengan tombol "Ubah" di bagian paling atas sidebar kiri, atau klik tombol "Pengaturan Kop" di toolbar BKU.',
      },
      {
        title: '2. Lengkapi Data Sekolah & Pejabat Resmi',
        desc: 'Isi Nama Sekolah, Alamat, Kecamatan, Kabupaten, Provinsi, Judul Pekerjaan, Nama & NIP Kepala Sekolah, Nama & NIP Bendahara, Ketua P2SP / Pelaksana, serta Tempat Pelunasan.',
      },
      {
        title: '3. Pilih Bulan Laporan & Tanggal Tutup Buku',
        desc: 'Mengubah Bulan Laporan otomatis menyesuaikan Tahun Anggaran dan mengisi Tanggal Tutup Buku akhir bulan bersangkutan.',
      },
      {
        title: '4. Simpan Pengaturan',
        desc: 'Klik "Simpan Pengaturan". Seluruh kop tabel BKU Umum, BKU Tunai, BK Bank, BKU Pajak, Kwitansi, dan Absen Tukang langsung terupdate otomatis.',
      },
    ],
    features: [
      {
        name: 'Otomatisasi Tanggal Tutup Buku Akhir Bulan',
        detail: 'Memastikan tanggal penandatanganan laporan selalu akurat di akhir bulan berjalan (misal 31/08/2026).',
      },
      {
        name: 'Opsi Tampilan Tarik Tunai di BKU',
        detail: 'Mengatur posisi pencatatan tarik tunai (sisi penerimaan, pengeluaran, atau kedua sisi) sesuai standar dinas setempat.',
      },
    ],
    tips: [
      'Pastikan NIP Kepala Sekolah dan NIP Bendahara ditulis dengan format spasi yang benar agar tampilan halaman tanda tangan LPJ terlihat rapi saat dicetak.',
    ],
    actionLabel: 'Buka Pengaturan Kop',
    targetModal: 'profile',
    keywords: ['kop', 'pengaturan', 'profil', 'sekolah', 'kepala sekolah', 'bendahara', 'nip', 'bulan laporan', 'tutup buku'],
  },
  {
    id: 'backup-reset',
    number: '09',
    title: 'Cadangkan Data, Pulihkan & Reset',
    subtitle: 'Backup File JSON, Restore (Undo) & Kosongkan Data Sebelum Share Link',
    icon: HardDrive,
    summary:
      'Menjaga keamanan data pembukuan Anda agar tidak hilang saat clear cache browser, memulihkan perubahan keliru dengan Undo/Redo, serta mengosongkan seluruh data sebelum aplikasi dikirimkan ke sekolah lain.',
    steps: [
      {
        title: '1. Cadangkan Data Rutin ke File (.json)',
        desc: 'Buka menu "Cadangkan & Pulihkan" di Opsi Dokumen sidebar kiri, lalu klik "Download Cadangan (.json)". Simpan file tersebut di folder aman komputer/HP atau Google Drive Anda.',
      },
      {
        title: '2. Pulihkan Data dari File Cadangan (.json)',
        desc: 'Jika suatu saat ganti laptop/HP atau habis menghapus cache browser, buka "Cadangkan & Pulihkan" -> tab "Pulihkan Data" -> unggah file .json cadangan Anda. Semua transaksi, pajak, kop sekolah, dan absen tukang kembali utuh.',
      },
      {
        title: '3. Gunakan Restore (Undo) untuk Salah Edit Cepat',
        desc: 'Tombol "Restore (Undo)" di toolbar BKU berfungsi seperti tombol Back/Undo: sekali klik langsung membatalkan 1 langkah terakhir (hapus, edit, rapikan, atau sisip nomor), dan "Maju (Redo)" untuk mengulanginya kembali.',
      },
      {
        title: '4. Gunakan Tombol "Reset" Sebelum Membagikan Link ke Orang Lain',
        desc: 'Di pojok paling bawah sidebar kiri terdapat tombol "Reset". Menekan Reset dan mengonfirmasi akan menghapus SEMUA transaksi, BKU pajak, daftar tukang, riwayat Undo/Redo, serta identitas sekolah Anda hingga kosong bersih — sehingga data Anda tidak ikut terbawa saat link dibagikan.',
      },
    ],
    features: [
      {
        name: 'Backup JSON Lengkap (1 File Semua Modul)',
        detail: 'Menyimpan profil sekolah, semua transaksi, BKU pajak, data bangunan, absen tukang, dan daftar bahan kustom dalam satu file ringan.',
      },
      {
        name: 'Reset Total Anti-Bocor Data',
        detail: 'Membersihkan seluruh transaksi lama, riwayat Undo, dan identitas sekolah secara permanen (tetap bertahan walau halaman di-refresh).',
      },
    ],
    tips: [
      'WAJIB klik "Download Cadangan (.json)" terlebih dahulu sebelum Anda menekan tombol "Reset" di bawah sidebar, supaya data LPJ sekolah Anda tetap tersimpan aman dan bisa dipulihkan kapan pun diperlukan kembali!',
    ],
    actionLabel: 'Buka Cadangkan & Pulihkan',
    targetModal: 'backup',
    keywords: ['cadangkan', 'backup', 'pulihkan', 'restore', 'json', 'reset', 'hapus semua', 'link', 'clear cache', 'share'],
  },
];

export const GuideModal: React.FC = () => {
  const {
    isGuideModalOpen,
    closeGuideModal,
    setActiveTab,
    openProfileModal,
    openBackupModal,
  } = useLpjStore();

  const [selectedId, setSelectedId] = useState<string>('dashboard');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return GUIDE_SECTIONS;
    return GUIDE_SECTIONS.filter((sec) => {
      const hay = [
        sec.title,
        sec.subtitle,
        sec.summary,
        ...sec.keywords,
        ...sec.steps.map((s) => `${s.title} ${s.desc}`),
        ...sec.features.map((f) => `${f.name} ${f.detail}`),
        ...sec.tips,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [searchQuery]);

  if (!isGuideModalOpen) return null;

  const activeSection =
    filteredSections.find((s) => s.id === selectedId) ||
    filteredSections[0] ||
    GUIDE_SECTIONS[0];

  const ActiveIcon = activeSection.icon;

  const handleQuickJump = (sec: GuideSection) => {
    closeGuideModal();
    if (sec.targetModal === 'profile') {
      openProfileModal();
    } else if (sec.targetModal === 'backup') {
      openBackupModal();
    } else if (sec.targetTab) {
      setActiveTab(sec.targetTab);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5 print:hidden">
      <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border-2 border-amber-400 text-slate-900">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6 bg-gradient-to-r from-[#1c052b] via-[#2b0842] to-[#1c052b] text-white border-b-2 border-amber-400 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-purple-950 flex items-center justify-center shadow-md shrink-0">
              <HelpCircle className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-xl font-black tracking-wide text-white">
                  Buku Panduan Penggunaan Aplikasi LPJ
                </h2>
                <span className="bg-amber-400 text-purple-950 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                  9 Modul Lengkap
                </span>
              </div>
              <p className="text-xs text-purple-200 mt-0.5">
                Panduan langkah demi langkah mulai dari Dashboard, seluruh BKU, Kwitansi, Daftar Barang/Tukang, Pengaturan Kop, hingga Cadangkan & Reset.
              </p>
            </div>
          </div>

          <button
            onClick={closeGuideModal}
            className="p-2 text-purple-200 hover:text-white hover:bg-purple-800/70 rounded-xl transition cursor-pointer"
            aria-label="Tutup Buku Panduan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="px-4 sm:px-6 py-3 bg-purple-50 border-b border-purple-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari panduan (misal: pajak 10%, setor pajak, tarik tunai, tukang, reset, backup)..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-purple-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400 text-slate-900 placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                title="Bersihkan pencarian"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="text-[11px] font-bold text-purple-900 bg-amber-100 border border-amber-300 px-3 py-1.5 rounded-xl">
            Menampilkan {filteredSections.length} dari {GUIDE_SECTIONS.length} bab panduan
          </div>
        </div>

        {/* Body Layout: Left Chapter List + Right Content */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Left Chapters Menu */}
          <aside className="md:w-72 bg-[#faf7fd] border-b md:border-b-0 md:border-r border-purple-200 overflow-x-auto md:overflow-y-auto p-3 flex md:flex-col gap-1.5 shrink-0">
            {filteredSections.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 text-center w-full">
                Topik "{searchQuery}" tidak ditemukan. Coba kata kunci lain.
              </div>
            ) : (
              filteredSections.map((sec) => {
                const Icon = sec.icon;
                const isSelected = activeSection.id === sec.id;
                return (
                  <button
                    key={sec.id}
                    onClick={() => setSelectedId(sec.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition cursor-pointer shrink-0 md:w-full border ${
                      isSelected
                        ? 'bg-[#24073b] text-white border-amber-400 shadow-md'
                        : 'bg-white text-slate-700 border-purple-100 hover:bg-purple-100/70 hover:text-purple-950'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded-md shrink-0 ${
                        isSelected
                          ? 'bg-amber-400 text-purple-950'
                          : 'bg-purple-100 text-purple-800'
                      }`}
                    >
                      {sec.number}
                    </span>
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-amber-300' : 'text-purple-700'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold truncate">{sec.title}</div>
                      <div
                        className={`text-[10px] truncate hidden md:block ${
                          isSelected ? 'text-purple-200' : 'text-slate-500'
                        }`}
                      >
                        {sec.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </aside>

          {/* Right Detailed Content */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 bg-white">
            {/* Chapter Title Card */}
            <div className="bg-gradient-to-br from-[#24073b] to-[#390c5c] text-white rounded-2xl p-5 border border-amber-400/50 shadow-md">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-xl bg-amber-400 text-purple-950 flex items-center justify-center shrink-0 shadow-sm">
                    <ActiveIcon className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                      Bab {activeSection.number} • Panduan Fitur
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-white leading-snug">
                      {activeSection.title}
                    </h3>
                    <p className="text-xs text-purple-200 font-medium mt-0.5">
                      {activeSection.subtitle}
                    </p>
                  </div>
                </div>

                {activeSection.actionLabel && (
                  <button
                    onClick={() => handleQuickJump(activeSection)}
                    className="inline-flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-purple-950 text-xs font-black px-3.5 py-2 rounded-xl shadow-md transition active:scale-95 cursor-pointer shrink-0"
                  >
                    <span>{activeSection.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="mt-3.5 text-xs sm:text-sm text-purple-100 leading-relaxed bg-black/20 rounded-xl p-3 border border-white/10">
                {activeSection.summary}
              </p>
            </div>

            {/* Step-by-step Instructions */}
            <div className="space-y-3">
              <h4 className="text-sm font-black text-purple-950 flex items-center gap-2 uppercase tracking-wide">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Langkah Penggunaan</span>
              </h4>
              <div className="grid grid-cols-1 gap-3">
                {activeSection.steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 hover:border-purple-300 transition"
                  >
                    <div className="text-xs sm:text-sm font-extrabold text-purple-950">
                      {step.title}
                    </div>
                    <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed mt-1">
                      {step.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Special Tax Formula Quick Box inside BKU Pajak chapter */}
            {activeSection.id === 'bku-pajak' && (
              <div className="bg-emerald-50 border-2 border-emerald-200 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-emerald-900 font-black text-xs sm:text-sm">
                  <Calculator className="w-4 h-4 text-emerald-700" />
                  <span>Referensi Cepat Rumus Pajak (Dari Nilai Bruto Belanja)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-800">
                  <div className="bg-white rounded-xl p-2.5 border border-emerald-200">
                    <span className="font-extrabold text-emerald-900">PPN 11%:</span>{' '}
                    <code>DPP = Bruto ÷ 1,11</code> lalu <code>PPN = DPP × 11%</code>
                  </div>
                  <div className="bg-white rounded-xl p-2.5 border border-emerald-200">
                    <span className="font-extrabold text-emerald-900">PPh 22 (1,5%):</span>{' '}
                    <code>(Bruto ÷ 1,11) × 1,5%</code>
                  </div>
                  <div className="bg-white rounded-xl p-2.5 border border-emerald-200">
                    <span className="font-extrabold text-emerald-900">Pajak Daerah / PBJT (10%):</span>{' '}
                    <code>DPP = Bruto ÷ 1,10</code> lalu <code>PBJT = DPP × 10%</code>
                  </div>
                  <div className="bg-white rounded-xl p-2.5 border border-emerald-200">
                    <span className="font-extrabold text-emerald-900">PPh 23 (2%) &amp; PPh 4(2):</span>{' '}
                    Sewa alat <code>2%</code> • Konstruksi/Konsultan <code>1,75%–4%</code>
                  </div>
                </div>
              </div>
            )}

            {/* Special Reset Warning Box inside Backup & Reset chapter */}
            {activeSection.id === 'backup-reset' && (
              <div className="bg-rose-50 border-2 border-rose-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-rose-900 font-black text-xs sm:text-sm">
                  <RotateCcw className="w-4 h-4 text-rose-700" />
                  <span>Alur Aman Sebelum Mengirim Link ke Sekolah Lain</span>
                </div>
                <ol className="list-decimal list-inside text-xs text-rose-950 space-y-1 leading-relaxed">
                  <li>
                    Buka <strong>Cadangkan &amp; Pulihkan</strong> lalu klik <strong>Download Cadangan (.json)</strong> agar data LPJ sekolah Anda tersimpan aman.
                  </li>
                  <li>
                    Klik tombol <strong>Reset</strong> di pojok kiri bawah sidebar, lalu konfirmasi <strong>Ya, Hapus Semua Data</strong>.
                  </li>
                  <li>
                    Semua transaksi, BKU pajak, absen tukang, riwayat Undo, dan profil sekolah lama akan hilang bersih. Link siap dibagikan!
                  </li>
                  <li>
                    Jika Anda ingin membuka data sekolah Anda lagi di perangkat ini, tinggal pulihkan lewat file <code>.json</code> cadangan tadi.
                  </li>
                </ol>
              </div>
            )}

            {/* Key Buttons & Features */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-black text-purple-950 flex items-center gap-2 uppercase tracking-wide">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>Tombol &amp; Fitur Penting</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeSection.features.map((feat, idx) => (
                  <div
                    key={idx}
                    className="bg-purple-50/70 border border-purple-200 rounded-xl p-3"
                  >
                    <div className="text-xs font-extrabold text-purple-950">{feat.name}</div>
                    <p className="text-[11px] sm:text-xs text-slate-700 leading-relaxed mt-1">
                      {feat.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Practical Tips */}
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-black text-xs uppercase tracking-wide">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Tips Penting Pemeriksaan LPJ</span>
              </div>
              <ul className="space-y-1.5 text-xs text-amber-950 leading-relaxed">
                {activeSection.tips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-amber-600 font-black">•</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-purple-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-[11px] text-slate-600">
            <Printer className="w-3.5 h-3.5 text-purple-700" />
            <span>Gunakan tombol <strong>Cetak / PDF</strong> di Opsi Dokumen untuk mencetak laporan yang sedang dibuka.</span>
          </div>
          <button
            onClick={closeGuideModal}
            className="px-5 py-2 bg-[#24073b] hover:bg-[#350a56] text-amber-300 text-xs font-black rounded-xl shadow-sm transition cursor-pointer"
          >
            Tutup Panduan
          </button>
        </div>
      </div>
    </div>
  );
};
