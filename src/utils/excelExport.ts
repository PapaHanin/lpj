import * as XLSX from 'xlsx';
import { ProjectProfile, Transaction } from '../types';
import { formatRupiahBulat, terbilangRupiah } from './terbilang';
import { formatToSlashDate } from './dateUtils';
import { buildMonthlyDinasBooks } from './dinasBooksBuilder';
import { useLpjStore } from '../store/lpjStore';
import {
  extractDaftarBahan,
  calculateUpahJumlah,
  calculateTotalHari,
  calculateTotalHariForWeek,
  calculateUpahJumlahForWeek,
  formatDayCell,
  formatTotalHari,
  HARI_KERJA_2_MINGGU,
  getDayValue,
  getKodeMtp,
} from './bahanTukangUtils';
import {
  resolveKopBaris1,
  resolveKopBaris2,
  resolveKopBaris3,
  resolveKopAlamatDisplay,
} from '../components/KopSekolahHeader';

export function exportLpjToExcel(
  profile: ProjectProfile,
  transactions: Transaction[],
  selectedKwitansiTx?: Transaction | null
) {
  try {
    const store = useLpjStore.getState();
    store.showToast({
      type: 'info',
      title: 'Memproses Ekspor Excel',
      message:
        'Sedang menyusun lembar kerja LPJ Format Dinas 2026 (BKU Umum, Kas Tunai, Bank, Pajak 10 Kolom)...',
    });

    const wb = XLSX.utils.book_new();
    const dinasBooks = buildMonthlyDinasBooks(transactions, store.pajakRows || [], profile);
    const tempat = profile.tempatPelunasan || profile.kabupaten || '____';

    // ==========================================
    // SHEET 1: BK UMUM (Format Dinas 2026: 7 Kolom + Tutup Buku + Rekap Pajak + 3 TTD)
    // ==========================================
    const sheet1Rows: (string | number)[][] = [];

    dinasBooks.forEach((group, gIdx) => {
      if (gIdx > 0) {
        sheet1Rows.push(['']);
        sheet1Rows.push(['']);
        sheet1Rows.push([
          '-------------------------------------------------------------------------------------------------------------',
        ]);
        sheet1Rows.push(['']);
      }

      sheet1Rows.push(['BUKU KAS UMUM']);
      sheet1Rows.push([`Bulan ${group.label}`]);
      sheet1Rows.push([profile.namaSekolah]);
      sheet1Rows.push(['']);

      sheet1Rows.push([
        'No',
        'Tanggal',
        'Uraian',
        'No. Bukti',
        'Penerimaan (Rp)',
        'Pengeluaran (Rp)',
        'Saldo (Rp)',
      ]);

      group.bkuRows.forEach((r) => {
        sheet1Rows.push([
          r.isInitial || r.no === 0 ? '-' : r.no,
          r.tanggal,
          r.uraian,
          r.nomorBukti,
          r.penerimaan > 0 ? r.penerimaan : '',
          r.pengeluaran > 0 ? r.pengeluaran : '',
          r.saldo,
        ]);
      });

      sheet1Rows.push([
        '',
        '',
        '',
        'Total',
        group.totalPenerimaanBku,
        group.totalPengeluaranBku,
        group.saldoAkhirBku,
      ]);

      sheet1Rows.push(['']);
      sheet1Rows.push([
        `Pada hari ini ${group.closingDaySentence}, Buku Kas Umum ditutup dengan keadaan/posisi buku sebagai berikut:`,
      ]);
      sheet1Rows.push(['Saldo Buku Kas Umum', '', '', '', '', '', group.saldoAkhirBku]);
      sheet1Rows.push(['Terdiri dari']);
      sheet1Rows.push(['1. Saldo Bank', '', '', '', group.saldoAkhirBank, '', '']);
      sheet1Rows.push(['2. Saldo Pembantu Kas Tunai', '', '', '', group.saldoAkhirTunai, '', '']);
      sheet1Rows.push([
        '',
        '',
        '',
        '',
        '',
        '',
        group.saldoAkhirBank + group.saldoAkhirTunai,
      ]);
      sheet1Rows.push(['', '', '', 'Perbedaan', '', '', group.perbedaan]);
      sheet1Rows.push(['']);
      sheet1Rows.push(['Rekapitulasi pajak (Buku Pembantu Pajak):']);
      sheet1Rows.push([
        'Pajak dipungut/dipotong (termasuk saldo awal)',
        '',
        '',
        '',
        '',
        '',
        group.totalPenerimaanPajak,
      ]);
      sheet1Rows.push(['Pajak disetor', '', '', '', '', '', group.totalPengeluaranPajak]);
      sheet1Rows.push([
        'Pajak belum disetor (termasuk dalam saldo BKU)',
        '',
        '',
        '',
        '',
        '',
        group.saldoAkhirPajak,
      ]);
      sheet1Rows.push([
        'Catatan: pajak yang belum disetor masih berada di rekening bank/kas tunai dan wajib disetor pada bulan berikutnya.',
      ]);
      sheet1Rows.push(['']);

      sheet1Rows.push(['', '', `${tempat}, ${group.tanggalTutupBuku}`]);
      sheet1Rows.push(['', '', 'Mengetahui,']);
      sheet1Rows.push([
        `Kepala ${profile.namaSekolah || 'Sekolah'}`,
        '',
        'Ketua P2SP',
        '',
        'Bendahara',
      ]);
      sheet1Rows.push(['']);
      sheet1Rows.push(['']);
      sheet1Rows.push([
        profile.namaKepalaSekolah,
        '',
        profile.namaKetuaP2S || profile.namaPanitia || 'Ketua P2SP',
        '',
        profile.namaBendahara,
      ]);
      sheet1Rows.push([
        `NIP. ${profile.nipKepalaSekolah}`,
        '',
        '',
        '',
        `NIP. ${profile.nipBendahara}`,
      ]);
    });

    const ws1 = XLSX.utils.aoa_to_sheet(sheet1Rows);
    ws1['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 48 },
      { wch: 15 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, ws1, 'BK UMUM');

    // ==========================================
    // SHEET 2: BKU TUNAI (Format Dinas 2026: BUKU PEMBANTU KAS TUNAI)
    // ==========================================
    const sheet2Rows: (string | number)[][] = [];

    dinasBooks.forEach((group, gIdx) => {
      if (gIdx > 0) {
        sheet2Rows.push(['']);
        sheet2Rows.push(['']);
        sheet2Rows.push([
          '-------------------------------------------------------------------------------------------------------------',
        ]);
        sheet2Rows.push(['']);
      }

      sheet2Rows.push(['BUKU PEMBANTU KAS TUNAI']);
      sheet2Rows.push([`Bulan ${group.label}`]);
      sheet2Rows.push([profile.namaSekolah]);
      sheet2Rows.push(['']);
      sheet2Rows.push([
        'No',
        'Tanggal',
        'Uraian',
        'No. Bukti',
        'Penerimaan (Rp)',
        'Pengeluaran (Rp)',
        'Saldo (Rp)',
      ]);

      group.tunaiRows.forEach((r) => {
        sheet2Rows.push([
          r.isInitial || r.no === 0 ? '-' : r.no,
          r.tanggal,
          r.uraian,
          r.nomorBukti,
          r.penerimaan > 0 ? r.penerimaan : '',
          r.pengeluaran > 0 ? r.pengeluaran : '',
          r.saldo,
        ]);
      });

      sheet2Rows.push([
        '',
        '',
        '',
        'Total',
        group.totalPenerimaanTunai,
        group.totalPengeluaranTunai,
        group.saldoAkhirTunai,
      ]);
      sheet2Rows.push(['']);
      sheet2Rows.push(['', '', `${tempat}, ${group.tanggalTutupBuku}`]);
      sheet2Rows.push(['', '', 'Mengetahui,']);
      sheet2Rows.push([
        `Kepala ${profile.namaSekolah || 'Sekolah'}`,
        '',
        'Ketua P2SP',
        '',
        'Bendahara',
      ]);
      sheet2Rows.push(['']);
      sheet2Rows.push(['']);
      sheet2Rows.push([
        profile.namaKepalaSekolah,
        '',
        profile.namaKetuaP2S || profile.namaPanitia || 'Ketua P2SP',
        '',
        profile.namaBendahara,
      ]);
      sheet2Rows.push([
        `NIP. ${profile.nipKepalaSekolah}`,
        '',
        '',
        '',
        `NIP. ${profile.nipBendahara}`,
      ]);
    });

    const ws2 = XLSX.utils.aoa_to_sheet(sheet2Rows);
    ws2['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 48 },
      { wch: 15 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, ws2, 'BKU TUNAI');

    // ==========================================
    // SHEET 3: BK BANK (Format Dinas 2026: BUKU BANK)
    // ==========================================
    const sheet3Rows: (string | number)[][] = [];

    dinasBooks.forEach((group, gIdx) => {
      if (gIdx > 0) {
        sheet3Rows.push(['']);
        sheet3Rows.push(['']);
        sheet3Rows.push([
          '-------------------------------------------------------------------------------------------------------------',
        ]);
        sheet3Rows.push(['']);
      }

      sheet3Rows.push(['BUKU BANK']);
      sheet3Rows.push([`Bulan ${group.label}`]);
      sheet3Rows.push([profile.namaSekolah]);
      sheet3Rows.push(['']);
      sheet3Rows.push([
        'No',
        'Tanggal',
        'Uraian',
        'No. Bukti',
        'Penerimaan (Rp)',
        'Pengeluaran (Rp)',
        'Saldo (Rp)',
      ]);

      group.bankRows.forEach((r) => {
        sheet3Rows.push([
          r.isInitial || r.no === 0 ? '-' : r.no,
          r.tanggal,
          r.uraian,
          r.nomorBukti,
          r.penerimaan > 0 ? r.penerimaan : '',
          r.pengeluaran > 0 ? r.pengeluaran : '',
          r.saldo,
        ]);
      });

      sheet3Rows.push([
        '',
        '',
        '',
        'Total',
        group.totalPenerimaanBank,
        group.totalPengeluaranBank,
        group.saldoAkhirBank,
      ]);
      sheet3Rows.push(['']);
      sheet3Rows.push(['', '', `${tempat}, ${group.tanggalTutupBuku}`]);
      sheet3Rows.push(['', '', 'Mengetahui,']);
      sheet3Rows.push([
        `Kepala ${profile.namaSekolah || 'Sekolah'}`,
        '',
        'Ketua P2SP',
        '',
        'Bendahara',
      ]);
      sheet3Rows.push(['']);
      sheet3Rows.push(['']);
      sheet3Rows.push([
        profile.namaKepalaSekolah,
        '',
        profile.namaKetuaP2S || profile.namaPanitia || 'Ketua P2SP',
        '',
        profile.namaBendahara,
      ]);
      sheet3Rows.push([
        `NIP. ${profile.nipKepalaSekolah}`,
        '',
        '',
        '',
        `NIP. ${profile.nipBendahara}`,
      ]);
    });

    const ws3 = XLSX.utils.aoa_to_sheet(sheet3Rows);
    ws3['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 48 },
      { wch: 15 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, ws3, 'BK BANK');

    // ==========================================
    // SHEET 4: BKU PAJAK (Format Dinas 2026: 10 Kolom Per Bulan)
    // ==========================================
    const sheetPajakRows: (string | number)[][] = [];

    dinasBooks.forEach((group, gIdx) => {
      if (gIdx > 0) {
        sheetPajakRows.push(['']);
        sheetPajakRows.push(['']);
        sheetPajakRows.push([
          '-------------------------------------------------------------------------------------------------------------',
        ]);
        sheetPajakRows.push(['']);
      }

      sheetPajakRows.push(['BUKU PEMBANTU PAJAK']);
      sheetPajakRows.push([`Bulan ${group.label}`]);
      sheetPajakRows.push([profile.namaSekolah]);
      sheetPajakRows.push(['']);
      sheetPajakRows.push([
        'No',
        'Tanggal Transaksi',
        'Uraian Transaksi',
        'No. Bukti Transaksi',
        'Jenis Bukti Pajak',
        'Nomor Bukti Pajak',
        'Jenis Pajak',
        'Penerimaan (Rp)',
        'Pengeluaran (Rp)',
        'Saldo (Rp)',
      ]);

      if (group.pajakRows.length > 0) {
        group.pajakRows.forEach((r) => {
          sheetPajakRows.push([
            r.noUrut,
            r.tanggalShort,
            r.uraian,
            r.nomorBukti || '',
            r.jenisBuktiPajakDisplay,
            r.nomorBuktiPajakDisplay,
            r.jenisPajakDisplay,
            r.penerimaan > 0 ? r.penerimaan : r.isNihilTax ? '-' : '',
            r.pengeluaran > 0 ? r.pengeluaran : '',
            r.saldo > 0 ? r.saldo : '-',
          ]);
        });
      } else {
        for (let k = 0; k < 6; k++) {
          sheetPajakRows.push(['', '', '', '', '', '', '', '', '', '']);
        }
      }

      sheetPajakRows.push([
        'Total',
        '',
        '',
        '',
        '',
        '',
        '',
        group.totalPenerimaanPajak > 0 ? group.totalPenerimaanPajak : '-',
        group.totalPengeluaranPajak > 0 ? group.totalPengeluaranPajak : '-',
        group.saldoAkhirPajak > 0 ? group.saldoAkhirPajak : '-',
      ]);
      sheetPajakRows.push([
        'Saldo pajak belum disetor (Penerimaan - Pengeluaran)',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        group.saldoAkhirPajak > 0 ? group.saldoAkhirPajak : '-',
        '',
      ]);
      sheetPajakRows.push(['']);
      sheetPajakRows.push(['', '', '', `${tempat}, ${group.tanggalTutupBuku}`]);
      sheetPajakRows.push(['', '', '', 'Mengetahui,']);
      sheetPajakRows.push([
        `Kepala ${profile.namaSekolah || 'Sekolah'}`,
        '',
        '',
        'Ketua P2SP',
        '',
        '',
        '',
        'Bendahara',
      ]);
      sheetPajakRows.push(['']);
      sheetPajakRows.push(['']);
      sheetPajakRows.push([
        profile.namaKepalaSekolah,
        '',
        '',
        profile.namaKetuaP2S || profile.namaPanitia || 'Ketua P2SP',
        '',
        '',
        '',
        profile.namaBendahara,
      ]);
      sheetPajakRows.push([
        `NIP. ${profile.nipKepalaSekolah}`,
        '',
        '',
        '',
        '',
        '',
        '',
        `NIP. ${profile.nipBendahara}`,
      ]);
    });

    const wsPajak = XLSX.utils.aoa_to_sheet(sheetPajakRows);
    wsPajak['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 46 },
      { wch: 16 },
      { wch: 15 },
      { wch: 22 },
      { wch: 14 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, wsPajak, 'BKU PAJAK');

    // ==========================================
    // SHEET 5: CETAK KWITANSI
    // ==========================================
    const kwitansiTx =
      selectedKwitansiTx ||
      transactions.find((t) => t.nomorBukti === 'BKU 38') ||
      transactions.find((t) => t.pengeluaran > 0 && t.nomorBukti);

    const kwitansiNominal = kwitansiTx ? kwitansiTx.pengeluaran : 0;
    const kwitansiTerbilang = terbilangRupiah(kwitansiNominal);
    const kwitansiTgl = formatToSlashDate(kwitansiTx?.tanggal || profile.tanggalTutupBuku);

    const kopRows: (string | number)[][] =
      profile.kopTampilkanDiKwitansi !== false
        ? [
            ['', '', resolveKopBaris1(profile), '', ''],
            ['', '', resolveKopBaris2(profile), '', ''],
            ['', '', resolveKopBaris3(profile), '', ''],
            ['', '', (profile.namaSekolah || 'NAMA SEKOLAH').trim().toUpperCase(), '', ''],
            ['', '', resolveKopAlamatDisplay(profile), '', ''],
            ['========================================================================================'],
            [''],
          ]
        : [];

    const sheet4Rows: (string | number)[][] = [
      ...kopRows,
      ['', '', 'KWITANSI', '', ''],
      [''],
      ['Nomor BKU', `: ${kwitansiTx?.nomorBukti || 'BKU 01'}`],
      [''],
      ['Sudah Terima Dari', `: Bendahara DAK ${profile.namaSekolah}`],
      [''],
      ['Jumlah Uang Terbilang', `: ${kwitansiTerbilang}`],
      [''],
      ['Untuk Pembayaran', `: ${kwitansiTx?.uraian || '-'}`],
      [''],
      ['Jumlah', `: ${formatRupiahBulat(kwitansiNominal)}`],
      [''],
      [''],
      [
        'Mengetahui :',
        '',
        'Setuju Bayar :',
        '',
        `Lunas Bayar : Lunas  ${kwitansiTgl}`,
        '',
        `${profile.tempatPelunasan ? `${profile.tempatPelunasan}, ` : ''}${kwitansiTgl}`,
      ],
      ['Ketua P2SP', '', 'Kepala Sekolah', '', 'Bendahara', '', 'Yang Menerima'],
      ['', '', '', '', '', '', ''],
      ['', '', '', '', '', '', ''],
      ['', '', '', '', '', '', ''],
      [
        profile.namaKetuaP2S || profile.namaPanitia || '..................................',
        '',
        profile.namaKepalaSekolah,
        '',
        profile.namaBendahara,
        '',
        kwitansiTx?.penerima || '..................................',
      ],
      [
        '',
        '',
        `NIP. ${profile.nipKepalaSekolah}`,
        '',
        `NIP. ${profile.nipBendahara}`,
        '',
        kwitansiTx?.penerima ? '' : 'Nama Jelas & TTD',
      ],
    ];

    const ws4 = XLSX.utils.aoa_to_sheet(sheet4Rows);
    ws4['!cols'] = [
      { wch: 24 },
      { wch: 2 },
      { wch: 26 },
      { wch: 2 },
      { wch: 24 },
      { wch: 2 },
      { wch: 26 },
    ];
    XLSX.utils.book_append_sheet(wb, ws4, 'CETAK KWITANSI');

    // ==========================================
    // SHEET 6: DAFTAR BAHAN
    // ==========================================
    const allBahanItems = [
      ...extractDaftarBahan(transactions, true),
      ...store.customBahanList,
    ];
    const totalBahanSum = allBahanItems.reduce((acc, b) => acc + b.total, 0);

    const sheet5Rows: (string | number)[][] = [
      ['DAFTAR BAHAN'],
      [`NAMA SEKOLAH / PROYEK : ${profile.namaSekolah}`],
      [`BULAN LAPORAN          : ${profile.bulanLaporan}`],
      [],
      ['No.', 'Nama Barang', 'Satuan', 'Harga', 'Total'],
      ...allBahanItems.map((item, idx) => [
        idx + 1,
        item.namaBarang,
        item.satuanDisplay,
        item.harga,
        item.total,
      ]),
      ['', 'Jumlah Total', '', '', totalBahanSum],
    ];

    const ws5 = XLSX.utils.aoa_to_sheet(sheet5Rows);
    ws5['!cols'] = [
      { wch: 6 },
      { wch: 38 },
      { wch: 18 },
      { wch: 16 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(wb, ws5, 'DAFTAR BAHAN');

    // ==========================================
    // SHEET 7 & 8: UPAH MINGGUAN (FORMAT BARU) & 2 MINGGUAN
    // ==========================================
    const activeAbsen =
      store.absenTukangList.find((w) => w.id === store.selectedAbsenWeekId) ||
      store.absenTukangList[0];

    if (activeAbsen) {
      const totalUpah = activeAbsen.pekerja.reduce(
        (sum, p) => sum + calculateUpahJumlah(p),
        0
      );

      const pekerjaan = activeAbsen.proyek || profile.judulPekerjaan || 'Pekerjaan Bangunan';
      const namaSekolah = profile.namaSekolah || activeAbsen.namaSekolah || 'NAMA SEKOLAH';
      const alamat = profile.alamat
        ? `${profile.alamat}${profile.kecamatan ? ', ' + profile.kecamatan : ''}${profile.kabupaten ? ', ' + profile.kabupaten : ''}`
        : (activeAbsen.lokasi || '-');
      const periodeKe = activeAbsen.periodeKe || activeAbsen.mingguKe || 1;
      const mggStart = (periodeKe - 1) * 2 + 1;
      const mggEnd = periodeKe * 2;
      const pertanggal = formatToSlashDate(activeAbsen.hariTanggal || '14/08/2026 s.d 27/08/2026');
      const namaKepalaSekolah = profile.namaKepalaSekolah || activeAbsen.namaKepalaSekolah || 'Nama Kepala Sekolah';
      const nipKepalaSekolah = profile.nipKepalaSekolah || activeAbsen.nipKepalaSekolah || '-';
      const namaBendahara = profile.namaBendahara || activeAbsen.namaBendahara || 'Nama Bendahara';
      const nipBendahara = profile.nipBendahara || activeAbsen.nipBendahara || '-';
      const namaKetuaP2SP = profile.namaKetuaP2S || profile.namaPanitia || 'Ketua P2SP';
      const namaPelaksana = profile.namaPelaksana || activeAbsen.namaPelaksana || 'Pelaksana';

      // SHEET 7: UPAH MINGGUAN (Sesuai format_upah_tukang_e7129d51.png)
      const totalHari1Mgg = activeAbsen.pekerja.reduce(
        (sum, p) => sum + calculateTotalHariForWeek(p.hariKerja, 1),
        0
      );
      const totalUpah1Mgg = activeAbsen.pekerja.reduce(
        (sum, p) => sum + calculateUpahJumlahForWeek(p, 1),
        0
      );

      const sheet7Rows: (string | number)[][] = [
        ['UPAH MINGGUAN'],
        [],
        ['', '', 'Tempat Tinggal', '', '', '', '', ''],
        [
          'No',
          'Nama',
          'Dalam Desa',
          'Luar Desa',
          'M/T/P',
          'Hari Kerja',
          'Upah Perhari',
          'Tanda Tangan/Cap jempol',
        ],
        ...activeAbsen.pekerja.map((p, idx) => [
          idx + 1,
          p.nama,
          p.tempatTinggal !== 'luar_desa' ? '✓' : '',
          p.tempatTinggal === 'luar_desa' ? '✓' : '',
          getKodeMtp(p),
          calculateTotalHariForWeek(p.hariKerja, 1),
          p.upahHarian,
          p.paraf && !/^\d+$/.test(p.paraf.trim()) ? p.paraf : '',
        ]),
        [
          'Jumlah',
          '',
          '',
          '',
          '',
          totalHari1Mgg,
          totalUpah1Mgg,
          '',
        ],
        [],
        ['Catatan:', '', '', '', '', `Tanggal : ${formatToSlashDate(profile.tanggalTutupBuku || '20/08/2026')}`, '', ''],
        ['M', 'Mandor', '', '', '', '', '', ''],
        ['T', 'Tukang', '', '', '', '', '', ''],
        ['P', 'Pekerja', '', '', '', '', '', ''],
        [],
        ['', '', '', 'Mengetahui', '', '', '', ''],
        ['Ketua P2SP', '', '', 'Pelaksana', '', '', 'Bendahara', ''],
        [],
        [],
        [],
        [namaKetuaP2SP, '', '', namaPelaksana, '', '', namaBendahara, ''],
      ];

      const ws7 = XLSX.utils.aoa_to_sheet(sheet7Rows);
      ws7['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
        { s: { r: 2, c: 2 }, e: { r: 2, c: 3 } },
        {
          s: { r: 4 + activeAbsen.pekerja.length, c: 0 },
          e: { r: 4 + activeAbsen.pekerja.length, c: 4 },
        },
      ];
      ws7['!cols'] = [
        { wch: 6 },
        { wch: 24 },
        { wch: 14 },
        { wch: 14 },
        { wch: 10 },
        { wch: 12 },
        { wch: 18 },
        { wch: 24 },
      ];
      XLSX.utils.book_append_sheet(wb, ws7, 'UPAH MINGGUAN');

      // SHEET 8: REKAP UPAH 2 MINGGU
      const sheet6Rows: (string | number)[][] = [
        ['REKAPITULASI UPAH KERJA DUA MINGGUAN'],
        [],
        ['PEKERJAAN', `:\t${pekerjaan}`],
        ['NAMA SEKOLAH', `:\t${namaSekolah}`],
        ['ALAMAT', `:\t${alamat}`],
        ['PERIODE (2 MINGGU) KE', `:\t${periodeKe} (Minggu ke-${mggStart} s.d ${mggEnd})`],
        ['PERTANGGAL', `:\t${pertanggal}`],
        [],
        [
          'NO.',
          'NAMA TUKANG',
          'TENAGA KERJA',
          'MINGGU I (HARI 1 - 7)',
          '',
          '',
          '',
          '',
          '',
          '',
          'MINGGU II (HARI 8 - 14)',
          '',
          '',
          '',
          '',
          '',
          '',
          'JUMLAH',
          '',
          '',
          'PARAF',
        ],
        [
          '',
          '',
          '',
          'I',
          'II',
          'III',
          'IV',
          'V',
          'VI',
          'VII',
          'I',
          'II',
          'III',
          'IV',
          'V',
          'VI',
          'VII',
          'TENAGA',
          'UPAH/HARI',
          'UPAH 2 MGG',
          '',
        ],
        [
          '',
          '',
          '',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'O/H',
          'Org/2Mgg',
          '(Rp.)',
          '(Rp.)',
          '',
        ],
        ...activeAbsen.pekerja.map((p, idx) => [
          idx + 1,
          p.nama,
          p.tenagaKerja || p.kategori,
          ...HARI_KERJA_2_MINGGU.map((col) =>
            formatDayCell(getDayValue(p.hariKerja, col.key))
          ),
          formatTotalHari(calculateTotalHari(p.hariKerja)),
          p.upahHarian,
          calculateUpahJumlah(p),
          p.paraf || `${idx + 1}`,
        ]),
        [
          'JUMLAH UPAH 2 MINGGU (Rp.)',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          totalUpah,
          '',
        ],
        [],
        ['Mengetahui;', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'Lunas Bayar,'],
        ['Kepala Sekolah,', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'Bendahara,'],
        [],
        [],
        [],
        [namaKepalaSekolah, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', namaBendahara],
        [`NIP.${nipKepalaSekolah.replace(/\s+/g, '')}`, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', `NIP.${nipBendahara.replace(/\s+/g, '')}`],
      ];

      const ws6 = XLSX.utils.aoa_to_sheet(sheet6Rows);
      ws6['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 20 } },
        { s: { r: 8, c: 0 }, e: { r: 10, c: 0 } },
        { s: { r: 8, c: 1 }, e: { r: 10, c: 1 } },
        { s: { r: 8, c: 2 }, e: { r: 10, c: 2 } },
        { s: { r: 8, c: 3 }, e: { r: 8, c: 9 } },
        { s: { r: 8, c: 10 }, e: { r: 8, c: 16 } },
        { s: { r: 8, c: 17 }, e: { r: 8, c: 19 } },
        { s: { r: 8, c: 20 }, e: { r: 10, c: 20 } },
        {
          s: { r: 11 + activeAbsen.pekerja.length, c: 0 },
          e: { r: 11 + activeAbsen.pekerja.length, c: 18 },
        },
      ];
      ws6['!cols'] = [
        { wch: 6 },
        { wch: 20 },
        { wch: 16 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 6 },
        { wch: 12 },
        { wch: 16 },
        { wch: 18 },
        { wch: 8 },
      ];
      XLSX.utils.book_append_sheet(wb, ws6, 'REKAP UPAH 2 MINGGU');
    }

    // Generate binary output
    const cleanSchoolName = profile.namaSekolah.replace(/[^a-zA-Z0-9]/g, '_');
    const fileName = `LPJ_DAK_${cleanSchoolName}_${profile.bulanLaporan.replace(/\s+/g, '_')}.xlsx`;

    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const blobUrl = URL.createObjectURL(blob);
    let downloaded = false;

    try {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', fileName);
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      downloaded = true;
      setTimeout(() => {
        document.body.removeChild(link);
      }, 1000);
    } catch (downloadErr) {
      console.warn('Auto download blocked by browser iframe:', downloadErr);
    }

    store.showToast({
      type: 'success',
      title: 'File Excel LPJ Siap!',
      message: `File ${fileName} berhasil dibuat dengan pemisahan tutup buku per bulan.`,
      actionUrl: blobUrl,
      actionLabel: downloaded ? 'Unduh Lagi' : 'Klik di Sini untuk Unduh',
      actionDownloadName: fileName,
    });
  } catch (error) {
    console.error('Failed to generate Excel file:', error);
    const store = useLpjStore.getState();
    store.showToast({
      type: 'error',
      title: 'Gagal Membuat Excel',
      message: error instanceof Error ? error.message : 'Terjadi kesalahan saat menyusun file Excel.',
    });
  }
}
