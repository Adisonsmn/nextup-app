# NextUp — rancangan produk dan interaksi

Spesifikasi Phase 01 disetujui pengguna. [PRODUCT](../../PRODUCT.md) memuat keputusan fitur, [ROADMAP](../../ROADMAP.md) memuat urutan kerja dan bukti penerimaan tiap fase. [Prototipe interaktif](../../preview/index.html) memakai data contoh sementara. Parameter yang perlu kalibrasi diuji selama implementasi.

## Tujuan dan batas

Mahasiswa membuka laptop dalam tiga keadaan. Saat punya target lomba, ia perlu melanjutkan progres. Saat punya waktu kosong, ia perlu memilih pekerjaan. Saat sudah punya tujuan, ia perlu langsung membuka bahan. Evaluasi ketiganya dengan skenario di PRODUCT. Usulan keberhasilan adalah pengguna dapat memilih pekerjaan, menjelaskan langkah pertamanya, dan membuka bahan yang tepat dalam satu menit tanpa bantuan. Ukur dengan observasi saat mencoba prototipe.

Targetkan seluruh cakupan untuk versi pertama. Aplikasi personal Windows berjalan lokal tanpa akun, cloud wajib atau pelacakan aplikasi lain. Hindari pengelolaan pendapatan umum, gamifikasi, tugas berulang di luar praktikum dan duplikasi file resource. Pengguna dapat menoleransi kekurangan kecil selama pengembangan. Catat dan prioritaskan perbaikan menurut dampaknya.

## Pendekatan yang dipilih

- Dashboard seimbang menyatukan satu rekomendasi, alternatif dan agenda. Tampilan minimal lebih ringkas tetapi menyembunyikan konteks. Dashboard bebas susun menambah pekerjaan konfigurasi.
- Sidebar berkelompok memberi akses langsung dan memisahkan fungsi. Daftar datar lebih cepat dipindai pada sedikit halaman. Navigasi ringkas dengan tabs menambah langkah masuk.
- Pengguna memilih Modern & Premium untuk dikembangkan. Minimalist & Clean lebih tenang dengan sedikit dekorasi. Calm & Nature memberi suasana hangat lewat ilustrasi hijau. Konsep terpilih menonjolkan tindakan utama lewat warna lavender dan kontras, dengan risiko kepadatan kartu. Batasi ilustrasi ke rekomendasi Today.
- Usulan teknis mengikuti [ARCHITECTURE](../../ARCHITECTURE.md). Svelte 5 dan TypeScript mengelola tampilan, Rust menangani aturan domain dan integrasi Windows melalui Tauri 2, SQLite menyimpan data lokal secara transaksional. Satu proses memiliki timer dan pekerjaan terjadwal. Pemilihan library, struktur folder dan detail migrasi diserahkan kepada pelaksana selama memenuhi kontrak ini.

## Struktur dan sistem visual

Today membuka rekomendasi dan ringkasan hari ini. Workspace mencakup Tasks, Projects, Goals dan Ideas. Productivity memuat Focus Mode dan Insights. Academic memuat Lab Assistant dengan Overview, Sessions dan Payments. Trash serta Settings berada di bagian bawah. Task Workspace dan detail project dibuka dari daftar atau Today. Kembali ke daftar mempertahankan filter dan posisi. Quick Add dan Quick Focus tersedia lintas halaman.

Gunakan Segoe UI 15 px dengan tinggi baris 1,5, judul halaman 34–46 px, judul bagian 18 px dan metadata 14 px. Latar #0D0E17, panel #161824, teks #F5F6FA, teks sekunder #B7BBD4, aksi utama #BFB2FF dengan teks #12141B. Gunakan jarak kelipatan 4 px, panel bersudut 18 px, kontrol 9 px dan ikon garis disertai label Inggris. Sidebar dapat diciutkan. Pada lebar sempit ubah kolom menjadi satu dan sediakan pemilih halaman.

Target kontras teks normal 4,5:1, kontrol dan indikator fokus 3:1. Berikan label programatis, fokus keyboard terlihat, urutan Tab logis, Enter untuk aksi utama dan Escape untuk menutup dialog. Kembalikan fokus ke pemicu saat ditutup. Gunakan teks pendamping warna, dukung pembesaran teks, high contrast Windows dan reduced motion. Hindari animasi permanen.

## Perjalanan utama dan kondisi tepi

1. Saat pertama kali dibuka tanpa data, arahkan ke Quick Add, Ideas dan Quick Focus. Task baru cukup memiliki judul. Tanggal, durasi dan energi kosong berarti belum diketahui. Tampilkan satu atau dua hasil saja jika kandidat terbatas.
2. Today menyaring pekerjaan berdasarkan status. Usulan skor awal dari 100 poin memberi urgensi 30, prioritas 20, kecocokan waktu 15, energi 10, lama tidak aktif 10, progres 5, dan kecocokan konteks atau aktivitas 10. Normalisasi tiap faktor ke 0–1. Nilai yang belum tersedia mendapat 0,5. Gunakan deadline terdekat lalu waktu dibuat sebagai pemecah seri. Tampilkan dua alasan paling berpengaruh. Saat tanpa pekerjaan mendesak, tampilkan ide sebagai opsi tambahan. Kalibrasi bobot dengan contoh tugas nyata.
3. Start Working membuka langkah konkret dan mengubah To Do ke In Progress. Membaca detail saja mempertahankan status. Buka shortcut satu per satu. Saat file hilang, tawarkan Relink Resource atau Remove Shortcut. Saat offline jelaskan jika URL perlu koneksi. Pengguna bisa menyelesaikan pekerjaan tanpa timer.
4. Waiting dan On Hold keluar dari kandidat. Pada tanggal tindak lanjut, tampilkan di Needs Attention. Resume Task mengaktifkan kembali, Remind Me Later mengganti tanggal dan Keep Waiting menghapus pengingat tanpa mengganti status. Selesai atau batal mengakhiri pengingat. Reopen mengembalikan task ke In Progress.
5. Penyelesaian subtask memperbarui persentase induk. Tampilkan pilihan menutup induk setelah subtask terakhir. Abaikan item yang dibatalkan atau masuk Trash dalam rata-rata. Kelompok kosong bernilai 0%. Untuk Goal Numeric, target harus positif, nilai aktual tidak negatif dan batang maksimal 100%. Saat relasi lama bertentangan dengan induk baru, pertahankan induk baru dan jelaskan relasi yang dilewati.
6. Focus Mode mendukung task atau Quick Focus. Pause mengecualikan waktu sejak jeda, Finish memberi catatan opsional, dan hanya konfirmasi eksplisit menyelesaikan task. Jeda Pomodoro tidak dihitung sebagai fokus. Default deteksi idle usulan 10 menit. Bila countdown selesai saat idle, batasi waktu pada sisa countdown, lalu selesaikan konfirmasi idle sebelum menyimpan. Setelah crash tawarkan melanjutkan dari durasi tercatat atau mengakhiri sesi. Sesi manual tanpa jam mulai ikut total harian dan dikecualikan dari distribusi jam.
7. Jadwal lab memakai tanggal lokal inklusif, maksimal tiga kelas reguler berbeda per minggu. Sesi menggantikan tidak mengurangi kuota. Interval bersebelahan boleh. Jika waktu bertumpang tindih, tunjukkan durasinya dan minta konfirmasi sebelum menyimpan. Penunjukan pengganti hanya mengubah satu sesi. Setelah sesi selesai, konfirmasi kehadiran untuk menghasilkan honor. Pembayaran massal menampilkan jumlah dan total, lalu hanya mengubah sesi Unpaid yang dicentang. Pengulangan aksi aman. Usulan koreksi sesi Paid mengharuskan pembatalan konfirmasi pembayaran terkait terlebih dahulu.
8. Trash mempertahankan grup selama 30 hari. Tampilkan jumlah turunan saat menghapus dan konfirmasi lagi sebelum hapus permanen. Restore backup memvalidasi versi dan integritas, membuat salinan pengaman, lalu mengganti data secara atomik. Bila gagal, pertahankan data aktif dan jelaskan tindakan pemulihan.

## Model data dan integritas

| Entitas | Data utama dan aturan |
| --- | --- |
| Goal, Project, Milestone | ID stabil, judul, status, tenggat opsional. Goal menyimpan mode, nilai dan target. Project memiliki maksimal satu Goal dan banyak milestone. |
| Task, Subtask | Judul, status, prioritas, estimasi, energi, next action, catatan terakhir, follow-up, waktu kerja terakhir. Satu project atau satu Goal langsung atau mandiri. Subtask memiliki satu induk dan satu tingkat. |
| Idea, Category, Resource | Konversi ide membuat satu item tujuan secara atomik. Kategori memiliki warna, ikon dan status arsip. Resource menyimpan jenis, nama dan target referensi, terkait satu task atau project. |
| TeachingRule, TeachingSession | Rentang, hari, waktu, kelas, mata kuliah, lab. Kombinasi aturan dan tanggal asal unik. Simpan pengecualian per sesi, nama pengganti manual, status kehadiran dan pembayaran terpisah. Honor berupa bilangan bulat rupiah. |
| FocusSession, FocusPreset | Task opsional, nama, kategori, mode, sumber, waktu mulai opsional, tanggal lokal, detik efektif. Satu sesi aktif. Preset menyimpan durasi, interval dan perilaku otomatis. |
| Settings, Reminder, Trash | Preferensi lokal, pengingat unik per kejadian, waktu hapus dan ID grup untuk restore. Backup memuat data serta referensi saja. |

## Risiko dan verifikasi

- Uji restart, perubahan jam sistem dan sleep untuk menghindari durasi ganda. Gunakan jam monoton saat aktif dan checkpoint persisten saat transisi.
- Uji pembayaran berulang dan perubahan jadwal sesudah pembayaran. Pertahankan histori sesi yang telah dikonfirmasi saat aturan diedit.
- Batasi pembukaan target Windows pada tindakan eksplisit dan jenis yang didukung. Perlakukan path sebagai data, termasuk spasi dan Unicode. Tangani izin ditolak dan folder backup yang terputus.
- Periksa biaya WebView tambahan, CPU idle dan startup dengan perangkat acuan saat Phase 02. Ukur ulang pada Phase 10. Uji migrasi gagal dan pemulihan data sebelum distribusi.
- Verifikasi fungsi native pada Windows. Prototipe browser menyimulasikan interaksi dan data untuk evaluasi desain. Browser tidak membuktikan perilaku sistem operasi.

## Keputusan hasil review

- Exit Application menghentikan pengingat dan backup. Saat dibuka kembali, jalankan satu backup yang terlewat dan rangkum pengingat yang masih relevan. Minimize to System Tray tetap menjalankan keduanya. Ini menghindari layanan Windows tambahan.
- Insights menyimpan durasi, nama project dan kategori asli setiap sesi fokus. Pemindahan atau penghapusan task melepaskan referensi yang sudah tidak valid tanpa mengubah riwayat waktu atau pengelompokan.
- Jika masih ada subtask terbuka, setiap jalur penyelesaian task menampilkan jumlahnya dan meminta konfirmasi. Cancel mempertahankan status dan progres. Complete All menyelesaikan induk dan semua subtask tersisa. Reopen Task mengembalikan induk ke In Progress tanpa mengubah status subtask.

## Persetujuan

Desain visual Modern & Premium dan ketiga keputusan hasil review disetujui. Pengguna menyetujui kebutuhan produk dan mengotorisasi implementasi autonomous Phase 02–10.
