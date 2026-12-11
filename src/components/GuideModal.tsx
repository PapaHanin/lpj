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
  Calculator,
  Printer,
  HelpCircle,
  Zap,
  Globe,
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
  targetModal?: 'profile' | 'backup' | 'transaction';
  keywords: string[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'dashboard',
    number: '01',
    title: 'Dashboard',
    subtitle: 'Ringkasan Dana, Sisa Kas Bersih & Navigasi Cepat',
    icon: LayoutDashboard,
    summary:
      'Halaman utama untuk memantau kondisi keuangan proyek DAK Fisik dalam satu layar: total dana masuk, total belanja, sisa saldo bank, sisa kas tunai, pajak yang belum disetor, serta sisa kas bersih setelah kewajiban pajak.',
    steps: [
      {
        title: '1. Cek Kartu Ringkasan Anggaran & Saldo Real-Time',
        desc: 'Perhatikan kartu di bagian atas: Total Penerimaan, Total Pengeluaran/Belanja, Sisa Saldo Bank, dan Sisa Saldo Kas Tunai. Seluruh angka di Dashboard tersinkronisasi 100% dengan hitungan resmi Buku Kas Umum (BKU).',
      },
      {
        title: '2. Pantau Pajak Belum Disetor & Sisa Kas Bersih',
        desc: 'Di kotak Posisi Penutupan Kas Terkini terdapat indikator "Pajak Belum Disetor (di Saldo)" dan "Sisa Kas Bersih Setelah Pajak". Jika masih ada pajak berstatus Belum Setor, uang pajak tersebut masih mengendap di saldo kas/bank Anda.',
      },
      {
        title: '3. Gunakan Tombol Akses Cepat',
        desc: 'Dari Dashboard Anda dapat langsung menekan tombol Input Transaksi, membuka Pengaturan Kop, atau berpindah cepat ke BK Umum, BKU Tunai, BK Bank, BKU Pajak, dan Cetak Kwitansi.',
      },
    ],
    features: [
      {
        name: 'Indikator Sisa Kas Bersih Setelah Pajak',
        detail: 'Memperlihatkan sisa kas sesungguhnya jika seluruh pajak terutang dibayarkan, sehingga bendahara terhindar dari kesan saldo berlebih atau minus mendadak.',
      },
      {
        name: 'Grafik & Statistik Belanja per Kategori',
        detail: 'Memecah total pengeluaran berdasarkan Bahan, Upah, Alat, dan Operasional secara otomatis sesuai Kolom 8 BKU.',
      },
      {
        name: 'Kartu Identitas Sekolah & Bulan Aktif',
        detail: 'Menampilkan nama sekolah, judul pekerjaan, serta bulan laporan aktif sesuai Pengaturan Kop.',
      },
    ],
    tips: [
      'Jika Sisa Kas Bersih Setelah Pajak bernilai negatif (minus), periksa apakah total belanja + pajak melebihi dana yang diterima atau ada belanja bank yang keliru dicatat sebagai tunai.',
      'Saat pertama kali memulai proyek baru, ubah terlebih dahulu Identitas Sekolah & Nama Pejabat melalui Pengaturan Kop sebelum menginput transaksi pertama.',
    ],
    actionLabel: 'Buka Dashboard',
    targetTab: 'dashboard',
    keywords: ['dashboard', 'ringkasan', 'saldo', 'realisasi', 'sisa kas bersih', 'pajak belum disetor', 'minus'],
  },
  {
    id: 'input-transaksi',
    number: '02',
    title: 'Input Transaksi & Pajak Otomatis',
    subtitle: 'Form 3 Langkah Praktis, Deteksi Cerdas, Rincian Barang & Pajak Otomatis 1-Klik',
    icon: Zap,
    summary:
      'Form input transaksi kini langsung menampilkan alur 3 langkah yang ringkas sekaligus lengkap: memilih jenis transaksi, mengisi tanggal/toko/uraian dengan deteksi otomatis, mengisi nominal atau rincian barang nota, serta mengaktifkan Pajak Otomatis 1-Klik.',
    steps: [
      {
        title: '1. Langkah 1 & 2 — Pilih Jenis, Tanggal, Toko/Penerima & Uraian',
        desc: 'Saat membuka INPUT TRANSAKSI, pilih jenis transaksi (Belanja Tunai / Belanja Bank / Tarik Tunai SP2D / Dana Masuk Bank), pilih tanggal (tersedia tombol cepat Hari Ini / Kemarin / Tutup Buku), lalu isi Nama Toko/Penerima dan Uraian. Saran riwayat transaksi lama otomatis muncul agar tidak perlu mengetik ulang.',
      },
      {
        title: '2. Langkah 3 — Isi Nominal atau "+ Rincian Barang (Auto Satuan & Harga)"',
        desc: 'Masukkan total nominal transaksi langsung, atau klik "+ Rincian Barang (Auto Satuan & Harga)". Cukup ketik/pilih nama barang dari Katalog Daftar Barang, maka Satuan dan Harga Satuan langsung terisi otomatis — Anda sisa mengisi jumlah/Volume-nya saja. Barang baru juga dapat langsung disimpan ke Katalog untuk kwitansi berikutnya.',
      },
      {
        title: '3. Pajak Otomatis 1-Klik (> Rp2 Juta / Konsumsi / Jasa / Honor P2SP ASN)',
        desc: 'Jika Anda mengetik belanja material/alat > Rp2.000.000, konsumsi rapat (PBJT 10%), jasa perencana/pengawas (PPh 4(2) 3,5%), atau Honorarium P2SP ASN/PNS (tulis "Gol 3D"/"Gol III" untuk PPh 21 5%, "Gol IV" untuk 15%, "Gol I/II" untuk 0%, atau "Non-PNS" untuk 2,5%), kotak "Hitung & Catat Pajak Otomatis ke Buku Pajak" langsung muncul. Pilih status setornya ("Belum Setor" / "Sudah Setor") dan sistem mencatat potongannya otomatis.',
      },
      {
        title: '4. Deteksi Cerdas & Detail Tambahan (Opsional)',
        desc: 'Sistem otomatis memilihkan Jenis Biaya (Bahan/Upah/Alat/Operasional) dan prefix Nomor Bukti (KW/NT/SPL/TF/SP2D), serta memberi penanda bebas pajak untuk pasir/batu lokal murni, nota s.d. Rp2 juta, belanja SIPLah, atau upah tukang. Buka "Detail Tambahan (Opsional)" bila ingin mengubah Nomor Bukti, menyisipkan nomor (+1), atau menyesuaikan Jenis Biaya secara manual.',
      },
    ],
    features: [
      {
        name: 'Default Aman Bruto & Belum Setor',
        detail: 'Pada Pajak Otomatis 1-Klik, opsi default adalah "Sudah Termasuk Pajak" (agar nilai belanja BKU tidak membengkak mendadak) dan "Belum Setor" (agar kas belum terpotong sebelum pajak benar-benar disetor).',
      },
      {
        name: 'Auto-Isi Satuan & Harga dari Katalog Daftar Barang',
        detail: 'Saat mengetik nama barang pada Rincian Barang Belanja, daftar saran dari Katalog Harga & Satuan serta riwayat nota langsung muncul. Setelah dipilih, Satuan dan Harga Satuan terisi otomatis dan kursor langsung pindah ke kolom Volume.',
      },
      {
        name: 'Edit Belanja & Rincian Nota Sinkron Pajak',
        detail: 'Saat menekan ikon Edit (pensil) pada baris transaksi lama untuk mengubah nominal, item barang, atau metode pembayaran, form Edit lengkap otomatis terbuka dan menyinkronkan nominal pajak "Belum Setor" terkait di BKU Pajak secara proporsional.',
      },
      {
        name: 'Auto-Fill Riwayat & Sisipkan Nomor Bukti (+1)',
        detail: 'Mengetik ulang uraian atau nama barang yang pernah diinput otomatis memunculkan saran penerima dan harga satuan, serta tersedia opsi sisip nomor kuitansi (+1) di Detail Tambahan.',
      },
    ],
    tips: [
      'Lengkapi daftar harga dan satuan barang sekolah Anda terlebih dahulu di menu Daftar Barang/Belanja → tab "Katalog Harga & Satuan", sehingga saat input banyak kwitansi belanja Anda tidak perlu mengetik satuan dan harga berulang kali.',
      'Untuk honorarium panitia P2SP ASN/PNS (misal "Honor P2SP ASN Gol 3D" atau "Honor Panitia P2SP Gol. III/d"), selalu cantumkan kata "Honor" dan golongannya ("Gol 3D" / "Gol III" = 5%, "Gol IV" = 15%, "Gol I/II" = 0%) agar PPh 21 Final terbaca otomatis.',
      'Untuk belanja pasir atau batu kali murni di atas Rp2 juta, deteksi cerdas otomatis menandainya bebas PPN & PPh 22 sehingga Anda tidak perlu bingung mematikan pajak manual.',
    ],
    actionLabel: 'Buka Form Input Transaksi',
    targetModal: 'transaction',
    keywords: ['input', '3 langkah', 'pajak otomatis', 'bruto', 'dpp', 'pasir', 'siplah', 'deteksi cerdas', 'edit nota', 'rincian barang', 'katalog', 'auto isi', 'satuan', 'harga otomatis', 'detail tambahan', 'sisipkan kw', 'honor', 'p2sp', 'asn', 'gol 3d', 'gol iii', 'pph 21'],
  },
  {
    id: 'bku',
    number: '03',
    title: 'BK Umum (BKU)',
    subtitle: 'Buku Kas Umum Format Dinas, Kotak Centang & Sinkron 4 Buku',
    icon: BookOpen,
    summary:
      'Buku induk pembukuan yang mencatat seluruh mutasi penerimaan dan pengeluaran kas secara kronologis per bulan, dilengkapi kotak centang pilih transaksi, Penutupan Kas Bulanan (Perbedaan = Rp 0), dan Rekapitulasi Pajak.',
    steps: [
      {
        title: '1. Gunakan Kotak Centang (Checklist) di Tabel BKU Umum',
        desc: 'Setiap baris transaksi kini memiliki kotak centang di kolom kiri (dan kotak "Pilih Semua" per bulan di header tabel). Centang 1, 2, atau beberapa transaksi sekaligus untuk memunculkan bilah aksi cepat: Edit, Pindah Atas/Bawah, Tukar Nomor, Ganti & Urutkan, atau Hapus Terpilih. Kotak centang otomatis disembunyikan saat dicetak/PDF.',
      },
      {
        title: '2. Perhatikan Input Nilai Belanja & Pajak',
        desc: 'Pada format dinas, nilai belanja yang dicatat di kolom pengeluaran sudah termasuk DPP + PPN/Pajak Daerah. Aplikasi otomatis menampilkan rincian DPP + pajak pada uraian dan membuat baris pungutan pajak di BKU.',
      },
      {
        title: '3. Filter Bulan & Cari Transaksi',
        desc: 'Gunakan tombol "Semua Bulan" atau pilih bulan tertentu di toolbar atas untuk fokus pada satu bulan tutup buku, serta gunakan kolom pencarian berdasarkan uraian, nomor bukti (KW/NT/TF/CEK), atau nominal.',
      },
      {
        title: '4. Rapikan Format Dinas, Selaraskan Pajak, atau Undo/Redo',
        desc: 'Gunakan "Rapikan Format Dinas" untuk menyeragamkan uraian transaksi sekaligus menyelaraskan uraian dan tarif pajak belum setor (tab "Pajak Tidak Sesuai") agar cocok dengan belanja induknya. Tersedia pratinjau dampak saldo serta "Restore (Undo)" / "Redo".',
      },
    ],
    features: [
      {
        name: 'Kotak Centang Baris & Pilih Semua per Bulan',
        detail: 'Memudahkan penghapusan massal, penukaran nomor 2 transaksi terpilih, atau pergeseran posisi transaksi langsung dari tabel BKU Umum.',
      },
      {
        name: 'Saldo Awal Baris Terpisah (Tidak Membesar ke Penerimaan)',
        detail: 'Sisa saldo bulan sebelumnya ditulis sebagai baris terpisah di awal bulan (No: -) dengan saldo awal di kolom Saldo tanpa dijumlahkan ulang ke kolom Total Penerimaan, sehingga total penerimaan tiap bulan murni dana masuk baru.',
      },
      {
        name: 'Tarik Tunai: NON-AKTIF (Default) / AKTIF',
        detail: 'Secara default dinonaktifkan agar penarikan uang Bank ke Kas Tunai (CEK/SP2D) tidak tercatat dua kali di BKU Umum maupun menggandakan Total Penerimaan Agustus; tetap tercatat sinkron di BK Bank dan BKU Tunai.',
      },
      {
        name: 'Pemeriksa LPJ Otomatis (Anti-Koreksi Dinas)',
        detail: 'Mendeteksi otomatis selisih hitung/kurang setor pajak (Poin 3), tanggal setor mendahului pungutan (Poin 4), nomor bukti hilang/terlewat/yatim (Poin 5), serta tanggal transaksi/nota sebelum Dana Masuk pertama (Poin 6).',
      },
      {
        name: 'Urutan Otomatis Belanja -> Pungutan -> Setor',
        detail: 'Setiap transaksi belanja di BKU Umum, BKU Tunai, dan BK Bank selalu diikuti langsung oleh Pungutan pajaknya lalu Setorannya (bila disetor di hari yang sama), tetap tertata rapi meski nomor kuitansi digeser, ditukar, atau diurutkan ulang.',
      },
      {
        name: 'Ganti & Urutkan Nomor Bukti',
        detail: 'Menyisipkan nomor bukti di tengah urutan dan menggeser nomor berikutnya (+1) secara otomatis, menukar 2 nomor bukti, atau menyelaraskan tanggal BKU sekaligus menyinkronkan nomor bukti pada pajak pungutannya.',
      },
      {
        name: 'Rapikan Format Dinas & Pajak Sesuai Belanja',
        detail: 'Menyeragamkan uraian transaksi ke format Dinas dan mendeteksi baris pajak yang uraian atau tarif belum setornya tidak cocok dengan belanja induknya (tab "Pajak Tidak Sesuai") untuk diselaraskan dalam sekali klik.',
      },
      {
        name: 'Restore (Undo), Redo, Export Excel & Cetak PDF',
        detail: 'Menyimpan riwayat perubahan terakhir untuk Undo/Redo cepat serta mendukung export Excel multi-sheet dan cetak PDF resmi.',
      },
    ],
    tips: [
      'Selalu periksa bagian bawah tabel tutup buku setiap bulan: pastikan baris "Perbedaan" menunjukkan angka Rp 0,00 yang menandakan BKU Umum sudah seimbang 100% dengan Bank + Tunai.',
      'Klik tombol "Pemeriksa LPJ" di toolbar BKU Umum sebelum mencetak atau mengirim LPJ untuk memastikan tidak ada koreksi Poin 3–6.',
    ],
    actionLabel: 'Buka BK Umum',
    targetTab: 'bku',
    keywords: ['bku', 'bk umum', 'umum', 'centang', 'kotak centang', 'checklist', 'pilih semua', 'tarik tunai', 'saldo awal', 'pemeriksa lpj', 'audit', 'rapikan', 'undo', 'redo', 'restore', 'urutkan', 'excel', 'urutan pajak', 'pungutan', 'setor'],
  },
  {
    id: 'bku-tunai',
    number: '04',
    title: 'BKU Tunai',
    subtitle: 'Buku Pembantu Kas Tunai & Rincian Sub-Item Nota',
    icon: Banknote,
    summary:
      'Mencatat pergerakan uang tunai di tangan Bendahara, mulai dari uang masuk hasil Tarik Tunai dari bank (CEK/SP2D), pembayaran belanja tunai (KW/NT), upah tukang, hingga pungutan dan setoran pajak tunai.',
    steps: [
      {
        title: '1. Catat Penarikan Tunai dari Bank Terlebih Dahulu',
        desc: 'Sebelum menginput belanja tunai, pastikan sudah ada transaksi "Tarik Tunai (CEK/SP2D)" agar saldo kas tunai di BKU Tunai tidak minus.',
      },
      {
        title: '2. Input Belanja Tunai Beserta Rincian Barang (Sub-Item Nota)',
        desc: 'Saat menginput belanja material/konsumsi tunai, Anda dapat menambahkan daftar rincian barang (misal: Semen 50 sak, Pasir 2 ret, Besi 20 btg) agar masuk ke Daftar Barang/Belanja dan muncul sebagai lampiran nota.',
      },
      {
        title: '3. Edit Rincian Nota dengan Aman',
        desc: 'Klik tombol rincian/Edit pada baris belanja ber-sub-item bila perlu mengubah volume, harga, atau menghapus salah satu item. Nilai DPP, tambahan pajak PPN/PBJT, serta baris pajak "Belum Setor" otomatis menyesuaikan secara proporsional.',
      },
    ],
    features: [
      {
        name: 'Otomatis Terima Dana dari Tarik Tunai (CEK/SP2D)',
        detail: 'Setiap transaksi Tarik Tunai otomatis masuk di kolom Penerimaan BKU Tunai dan kolom Kredit BK Bank secara bersamaan.',
      },
      {
        name: 'Detail Sub-Item Nota Belanja',
        detail: 'Satu kuitansi/nota dapat memuat puluhan jenis barang berbeda lengkap dengan volume, satuan, dan harga satuan.',
      },
      {
        name: 'Sinkronisasi Penuh dengan BKU Umum & Daftar Bahan',
        detail: 'Perubahan di rincian nota langsung memperbarui BKU Umum, Rekap Daftar Bahan, dan Pajak terkait.',
      },
    ],
    tips: [
      'Jika saldo kas tunai tiba-tiba berwarna merah/minus di pertengahan bulan, periksa urutan tanggal Tarik Tunai vs Belanja Tunai, atau cek apakah ada pembayaran pajak tunai yang sebenarnya bersumber dari transfer Bank.',
    ],
    actionLabel: 'Buka BKU Tunai',
    targetTab: 'bku-tunai',
    keywords: ['tunai', 'bku tunai', 'kas tunai', 'nota', 'sub item', 'cek', 'barang', 'edit item'],
  },
  {
    id: 'bk-bank',
    number: '05',
    title: 'BK Bank',
    subtitle: 'Buku Pembantu Kas Bank (Rekening Giro / Tabungan)',
    icon: Landmark,
    summary:
      'Memantau mutasi rekening bank sekolah: Debet (dana bantuan masuk tahap 1/2/3 atau jasa giro), Kredit (penarikan tunai CEK/SP2D, transfer langsung TF ke penyedia/SIPLah, serta pembayaran pajak non-tunai).',
    steps: [
      {
        title: '1. Input Dana Bantuan Masuk (Debet Bank)',
        desc: 'Gunakan jenis "Dana Masuk Bank" pada form input transaksi. Nominal ini menjadi sumber saldo awal/dana rekening bank sekolah.',
      },
      {
        title: '2. Input Penarikan Tunai ke Kas (Kredit Bank -> Debet Tunai)',
        desc: 'Gunakan jenis "Tarik Tunai (SP2D)" atau template CEK. Nilai penarikan otomatis mengurangi saldo BK Bank dan menambah saldo BKU Tunai.',
      },
      {
        title: '3. Input Pembayaran Transfer / SIPLah (Kredit Bank)',
        desc: 'Untuk belanja yang dibayar langsung dari rekening sekolah (transfer vendor, SIPLah, atau jasa konsultan non-tunai), pilih metode "Belanja Bank" / "BANK".',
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
    number: '06',
    title: 'BKU Pajak',
    subtitle: 'Buku Pembantu Pajak (10 Kolom), Saldo Awal, Rumus & Status Setor',
    icon: FileCheck2,
    summary:
      'Mencatat seluruh pemungutan (Penerimaan) dan penyetoran (Pengeluaran) pajak secara akurat sesuai format dinas 10 kolom, dilengkapi tombol centang massal Belum Setor / Sudah Setor (termasuk setor lintas bulan), carry-forward saldo pajak antar bulan, serta sinkronisasi otomatis saat transaksi sumber diedit.',
    steps: [
      {
        title: '1. Pahami Rumus & Tarif Pajak Resmi di Aplikasi',
        desc: 'PPN 11% dihitung dari DPP (DPP × 11%, atau dari nilai bruto = Bruto × 11 / 111). PPh Pasal 22 (1,5%) = DPP × 1,5%. PPh Pasal 23 sewa/jasa = 2%. PPh Pasal 4(2) konstruksi/konsultan = 3,5% (default Perencana/Pengawas ber-SKA/SBU) atau 4% (Non-SKA / Borongan Fisik) / 1,75% (kualifikasi kecil). PPh 21 = Honor PNS Gol I/II (0%), Non-PNS/Tenaga Ahli (2,5%), Honor PNS/ASN Gol III (5% Final), Honor PNS/ASN Gol IV (15% Final). Pajak Daerah / PBJT Konsumsi = 10% dari DPP (Bruto × 10 / 110).',
      },
      {
        title: '2. Setor Pajak Satuan atau Massal (Centang Semua → Tandai Sudah Setor)',
        desc: 'Untuk mencatat setor satuan beserta nomor NTPN/NTPD, klik tombol "Setor Pajak" di baris terkait. Untuk menandai banyak pajak sekaligus, centang baris pajak (atau klik "Centang Semua Baris") lalu tekan "Tandai Sudah Setor" — aplikasi mencocokkan 1-lawan-1 setiap pungutan dan otomatis menyisipkan baris Setor BPN/BPD yang belum ada, termasuk bila tanggal setornya lintas bulan.',
      },
      {
        title: '3. Pahami Saldo Pajak (Positif, Nol, atau Minus)',
        desc: 'Saldo pajak positif berarti masih ada pajak yang dipungut namun belum disetor. Ketika semua pajak sudah disetor, saldo kembali ke Rp 0 (-). Jika muncul saldo minus (berwarna merah), artinya ada baris Setor/Pengeluaran yang tidak memiliki pasangan Pungutan (misal duplikat atau Pungutan terhapus) — periksa dan hapus baris Setor berlebih atau gunakan tombol Restore.',
      },
    ],
    features: [
      {
        name: 'Sinkronisasi Otomatis Saat Edit Transaksi & Pembersihan Sisa Template',
        detail: 'Jika Anda mengedit nominal, rincian item nota, atau harga barang (baik lewat tombol Edit maupun Daftar Bahan -> Ubah Harga) pada belanja yang pajaknya masih "Belum Setor", nilai pajak terkait otomatis menyesuaikan (termasuk ikut terhapus bila turun <= Rp2 juta atau bila jenis transaksinya berubah menjadi bebas pajak). Tautan pajak dikunci ke transaksi asalnya dan sisa baris setor template bulan lama yang tidak berpasangan dibersihkan otomatis agar tidak memicu Saldo Awal minus dari bulan sebelumnya.',
      },
      {
        name: 'Pencocokan 1-Lawan-1, Tanggal Setor Logis & Lintas Bulan',
        detail: 'Catatan pajak diurutkan otomatis secara kronologis berdasarkan tanggal dan urutan bukti, serta mencegah tanggal setor dicatat lebih awal dari tanggal pungutan. Mendukung skenario pungutan akhir bulan (misal November) yang baru disetor di bulan berikutnya (misal Desember): baris pungutan tetap terbaca "Sudah Setor" dan baris setornya tercatat rapi pada bulan penyetoran.',
      },
      {
        name: 'Carry-Forward Saldo Awal Bulan & Tombol Filter Status',
        detail: 'Sisa pajak belum setor dari bulan sebelumnya otomatis diteruskan menjadi Saldo Awal bulan berikutnya, dilengkapi filter "Semua / Belum Setor / Sudah Setor" dan aksi massal "Tandai Sudah Setor / Belum Setor". Nilai belanja bruto tidak pernah dimasukkan ke kolom Pengeluaran pajak agar 10 kolom tetap konsisten.',
      },
    ],
    tips: [
      'Jika ingin mengubah harga barang pada transaksi yang pajaknya sudah terlanjur ditandai Setor, klik ikon centang (Batalkan Setor) atau hapus baris Setor-nya di BKU Pajak terlebih dahulu, baru edit harga barangnya — nominal pajak pungutan langsung menyesuaikan harga baru.',
      'Jika saldo akhir BKU Pajak masih positif (> Rp 0), artinya masih ada uang pajak yang berada di kas/bank sekolah dan wajib disetorkan. Jika muncul saldo merah minus, cek apakah ada baris Setor ganda tanpa pasangan Pungutan.',
      'Pastikan metode sumber pajak (Kas Tunai vs Bank) sesuai dengan cara bendahara menyetorkannya agar Saldo Kas Tunai dan Saldo Bank tidak tertukar.',
    ],
    actionLabel: 'Buka BKU Pajak',
    targetTab: 'bku-pajak',
    keywords: ['pajak', 'ppn', 'pph', 'pph 21', 'honor', 'p2sp', 'asn', 'gol 3d', 'gol iii', 'gol iv', 'pbjt', 'pajak daerah', 'setor', 'belum setor', 'sudah setor', 'ntpn', 'centang', '11%', '10%', 'saldo awal', 'saldo minus', 'lintas bulan', 'sinkron'],
  },
  {
    id: 'kwitansi',
    number: '07',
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
        desc: 'Klik "Cetak / PDF" untuk mencetak kwitansi yang sedang dipilih ke printer atau PDF, atau gunakan opsi cetak massal sesuai kebutuhan LPJ.',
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
    number: '08',
    title: 'Daftar Barang/Belanja, Katalog Harga & Daftar Tukang',
    subtitle: 'Katalog Satuan & Harga Otomatis, Ubah Nama/Harga Massal & Absen Tukang',
    icon: PackageCheck,
    summary:
      'Menu Daftar Barang/Belanja kini dilengkapi tab "Katalog Harga & Satuan (Auto-Isi Kwitansi)" yang berisi 125+ daftar material bangunan, alat kerja, sanitasi, listrik, hingga ATK beserta satuan dan harganya agar saat menginput kwitansi belanja cukup mengetik nama barang dan sisa mengisi volumenya saja. Daftar Tukang tersedia langsung di navigasi sidebar kiri tepat di bawah Daftar Barang/Belanja.',
    steps: [
      {
        title: '1. Atur Katalog Harga & Satuan di Daftar Barang/Belanja',
        desc: 'Buka tab "Katalog Harga & Satuan (Auto-Isi Kwitansi)" di bagian atas halaman Daftar Barang/Belanja. Aplikasi sudah menyediakan 125+ item barang siap pakai (Pasir, Semen, Besi, Kayu/Lata, Seng Spandek, Cat, Tegel, Pipa, Listrik, Sanitasi, Alat Kerja, Konsumsi & ATK) beserta satuan dan harganya. Anda dapat menambah barang baru, mengubah satuan/harga, atau klik "Tarik dari Nota Belanja".',
      },
      {
        title: '2. Gunakan Saat Input Kwitansi (Cukup Ketik Nama -> Sisa Isi Volume)',
        desc: 'Saat menginput kwitansi di form Input Transaksi dan membuka "+ Rincian Barang (Auto Satuan & Harga)", cukup ketik atau pilih nama barang yang ada di Katalog. Satuan dan Harga Satuan langsung terisi otomatis dan kursor berpindah ke kolom Volume. Barang di Katalog yang belum dibeli tidak akan menggelembungkan Total Rekap Belanja LPJ.',
      },
      {
        title: '3. Rekap Belanja LPJ — Ubah Nama Belanja & Ubah Harga Massal',
        desc: 'Pada tab "Rekap Belanja (Laporan LPJ)", gunakan tombol "Ubah Nama" untuk menyamakan salah tulis nama barang di semua buku/kwitansi, tombol "Ubah Harga" untuk menyesuaikan harga satuan massal, atau tombol "+ Katalog" untuk menyimpan barang nota ke Katalog.',
      },
      {
        title: '4. Daftar Tukang di Sidebar Kiri & Absensi Upah Harian',
        desc: 'Klik menu "Daftar Tukang" di navigasi sebelah kiri tepat di bawah Daftar Barang/Belanja untuk mengisi absensi harian (1/0), mengatur hari libur bersama, serta mencetak tanda terima upah tukang.',
      },
    ],
    features: [
      {
        name: 'Katalog Harga & Satuan Lengkap (Tidak Mencemari Total LPJ)',
        detail: 'Memuat 125+ daftar barang bangunan, instalasi, dan perlengkapan kerja yang bebas diedit dan ditambah, serta hanya digunakan untuk auto-isi saat input kwitansi tanpa ikut dijumlahkan ke Total Belanja Bahan sebelum benar-benar dibeli.',
      },
      {
        name: 'Ubah Nama Belanja & Ubah Harga Presisi (Exact Match)',
        detail: 'Memperbaiki salah ketik nama belanja atau menyesuaikan harga satuan pada satu bulan maupun seluruh transaksi sekaligus tanpa mencampur bahan pendek seperti T, L, dan Lata 5x5.',
      },
      {
        name: 'Navigasi Daftar Tukang Tersendiri di Sidebar Kiri',
        detail: 'Daftar Tukang tampil langsung di menu sidebar kiri tepat di bawah Daftar Barang/Belanja sehingga perpindahan antar halaman lebih cepat dan ringkas.',
      },
    ],
    tips: [
      'Ubah terlebih dahulu harga di Katalog Harga & Satuan agar sesuai harga toko setempat sebelum mulai banyak menginput kwitansi belanja.',
      'Jika ada dua item di Daftar Bahan yang sebenarnya barang sama namun berbeda ejaan, klik "Ubah Nama" pada item yang salah ketik dan samakan namanya — di mode Agregasi Total keduanya otomatis tergabung.',
    ],
    actionLabel: 'Buka Daftar Barang & Belanja',
    targetTab: 'daftar-barang',
    keywords: ['barang', 'bahan', 'material', 'katalog', 'harga standar', 'satuan', 'auto isi', 'ubah nama', 'ubah harga', 'tukang', 'upah', 'absen', 'absensi', 'bangunan', 'daftar barang', 'daftar tukang'],
  },
  {
    id: 'pengaturan-kop',
    number: '09',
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
        detail: 'Memastikan tanggal penandatanganan laporan selalu akurat di akhir bulan berjalan (misal 31/10/2026).',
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
    number: '10',
    title: 'Penyimpanan Data, Cadangkan & Reset',
    subtitle: 'Data Lokal Per Perangkat, Backup File JSON, Undo & Reset Sebelum Share Link',
    icon: HardDrive,
    summary:
      'Menjelaskan bagaimana data pembukuan tersimpan aman secara lokal di perangkat masing-masing (tidak saling bentrok saat link dibuka di laptop lain), cara membuat file cadangan .json, memulihkan perubahan dengan Undo/Redo, serta mengosongkan data sebelum membagikan aplikasi.',
    steps: [
      {
        title: '1. Data Tersimpan Lokal di Perangkat Masing-Masing',
        desc: 'Seluruh data pembukuan Anda tersimpan langsung di penyimpanan browser perangkat Anda sendiri (offline-first). Mengirimkan link aplikasi ke teman atau membuka/mengubah data di laptop lain TIDAK akan memengaruhi atau mengubah data di laptop Anda.',
      },
      {
        title: '2. Cadangkan Data Rutin & Pindah Perangkat (.json)',
        desc: 'Buka menu "Cadangkan & Pulihkan" di sidebar kiri -> klik "Download Cadangan (.json)". Simpan file tersebut di Google Drive atau flashdisk. Untuk memindahkan data ke laptop lain, cukup buka link aplikasi di laptop tersebut lalu unggah file .json lewat tab "Pulihkan Data".',
      },
      {
        title: '3. Gunakan Restore (Undo) untuk Salah Edit Cepat',
        desc: 'Tombol "Restore" di toolbar BKU berfungsi seperti tombol Undo: sekali klik membatalkan 1 langkah terakhir (hapus, edit, rapikan, atau sisip nomor), dan "Redo" untuk mengulanginya kembali.',
      },
      {
        title: '4. Gunakan Tombol "Reset" Jika Meminjamkan Perangkat / Sebelum Share Template',
        desc: 'Di pojok paling bawah sidebar kiri terdapat tombol "Reset". Menekan Reset akan menghapus SEMUA transaksi, BKU pajak, daftar tukang, riwayat Undo/Redo, serta identitas sekolah di browser tersebut hingga kosong bersih.',
      },
    ],
    features: [
      {
        name: 'Isolasi Data Per Browser / Laptop',
        detail: 'Pengguna lain yang membuka link aplikasi mendapatkan ruang kerja terpisah di browser mereka sendiri tanpa mengacak-acak data Anda.',
      },
      {
        name: 'Backup JSON Lengkap (1 File Semua Modul)',
        detail: 'Menyimpan profil sekolah, semua transaksi, BKU pajak, data bangunan, absen tukang, dan daftar bahan kustom dalam satu file ringan.',
      },
      {
        name: 'Reset Total Bersih',
        detail: 'Membersihkan seluruh transaksi lama, riwayat Undo, dan identitas sekolah secara permanen dari browser aktif.',
      },
    ],
    tips: [
      'WAJIB klik "Download Cadangan (.json)" terlebih dahulu sebelum membersihkan cache browser atau menekan tombol "Reset", agar data LPJ Anda tetap aman dan bisa dipulihkan kapan saja.',
    ],
    actionLabel: 'Buka Cadangkan & Pulihkan',
    targetModal: 'backup',
    keywords: ['cadangkan', 'backup', 'pulihkan', 'restore', 'json', 'reset', 'hapus semua', 'link', 'share', 'laptop lain', 'penyimpanan lokal'],
  },
];

export const GuideModal: React.FC = () => {
  const {
    isGuideModalOpen,
    closeGuideModal,
    setActiveTab,
    openProfileModal,
    openBackupModal,
    openTransactionModal,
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
    } else if (sec.targetModal === 'transaction') {
      openTransactionModal();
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
                  10 Modul • Terbaru
                </span>
              </div>
              <p className="text-xs text-purple-200 mt-0.5">
                Panduan lengkap termasuk Input 3 Langkah, Pajak Otomatis 1-Klik, Kotak Centang BKU, Sisa Kas Bersih &amp; Backup Data.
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
              placeholder="Cari panduan (misal: 3 langkah, pajak otomatis, kotak centang, sisa kas bersih, laptop lain)..."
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

            {/* Special Quick Decision Box inside Input Transaksi chapter */}
            {activeSection.id === 'input-transaksi' && (
              <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-purple-950 font-black text-xs sm:text-sm">
                  <Zap className="w-4 h-4 text-amber-600" />
                  <span>Ringkasan Alur Input Baru vs Edit Transaksi</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-800">
                  <div className="bg-white rounded-xl p-3 border border-amber-200">
                    <div className="font-extrabold text-purple-950 mb-1">
                      Input Transaksi Baru (Form 3 Langkah)
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      Langsung isi Jenis, Tanggal/Toko/Uraian, dan Nominal (atau klik + Tambah Rincian Barang). Pajak Otomatis 1-Klik dan Detail Tambahan (No. Bukti/Sisip KW/Jenis Biaya) tersedia dalam satu form yang sama.
                    </p>
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-amber-200">
                    <div className="font-extrabold text-purple-950 mb-1">
                      Edit Transaksi Lama (Ikon Pensil di BKU)
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      Klik ikon Edit pada baris transaksi untuk membuka tampilan edit lengkap beserta daftar sub-item nota, perubahan metode Tunai/Bank, dan penyesuaian pajak otomatis.
                    </p>
                  </div>
                </div>
              </div>
            )}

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

            {/* Special Sharing & Local Storage Clarification Box inside Backup & Reset chapter */}
            {activeSection.id === 'backup-reset' && (
              <div className="bg-rose-50 border-2 border-rose-200 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-rose-900 font-black text-xs sm:text-sm">
                  <Globe className="w-4 h-4 text-rose-700" />
                  <span>Berbagi Link &amp; Keamanan Data Antar Laptop</span>
                </div>
                <ol className="list-decimal list-inside text-xs text-rose-950 space-y-1.5 leading-relaxed">
                  <li>
                    <strong>Mengirim link ke teman tidak mencampur data:</strong> Setiap laptop/browser menyimpan datanya sendiri secara lokal. Perubahan yang teman Anda buat di laptopnya tidak memengaruhi data di laptop Anda.
                  </li>
                  <li>
                    <strong>Cara memindahkan data antar perangkat:</strong> Buka <strong>Cadangkan &amp; Pulihkan</strong> di laptop lama → klik <strong>Download Cadangan (.json)</strong> → buka aplikasi di laptop baru → tab <strong>Pulihkan Data</strong> dan unggah file <code>.json</code> tadi.
                  </li>
                  <li>
                    <strong>Sebelum meminjamkan browser yang sama:</strong> Unduh cadangan <code>.json</code> dulu, lalu tekan tombol <strong>Reset</strong> di pojok kiri bawah sidebar agar data sekolah sebelumnya bersih.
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
