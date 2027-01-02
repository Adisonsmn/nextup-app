# NextUp | Product

## Visi

Membantu mahasiswa memulai pekerjaan bermakna segera setelah membuka laptop. NextUp membantu memilih pekerjaan yang layak dikerjakan berikutnya, memahami langkah awal, dan menemukan sumber daya yang diperlukan, sehingga mengurangi decision fatigue.

## Pengguna dan masalah

Pengguna awal adalah mahasiswa yang menggunakan laptop Windows untuk tugas kuliah, proyek pribadi, dan aktivitas asisten lab. Banyaknya pekerjaan belum selesai membuat pemilihan tugas, penentuan langkah awal, dan pencarian file atau tautan menjadi hambatan sebelum pekerjaan dimulai.

## Kebutuhan awal

- Memberikan titik awal yang jelas untuk pekerjaan berikutnya dan akses mudah ke sumber daya terkait.
- Mendukung penggunaan personal di desktop Windows dengan antarmuka neo-brutalisme terang maupun gelap dan kontrol yang aksesibel.
- Seluruh teks UI berbahasa Inggris.
- Menjaga data lokal, berfungsi offline, menggunakan sumber daya secukupnya, dan beroperasi tanpa layanan cloud wajib.
- Versi pertama mencakup seluruh fitur hasil discovery. Pengembangan bertahap mengikuti dependensi di [ROADMAP.md](ROADMAP.md) tanpa rilis MVP terpisah. Kekurangan kecil selama pengembangan dapat dicatat dan diperbaiki sambil melanjutkan pekerjaan independen.

## Keputusan yang dikonfirmasi

Nama proyek NextUp, masalah utama pengguna, fokus personal desktop Windows, dan bahasa UI Inggris berasal dari brief pengguna. Prioritas teknis dan preferensi antarmuka masih menjadi masukan discovery. Lihat [DECISIONS.md](DECISIONS.md) untuk status keputusan.

## Hasil awal discovery Phase 01

- Saat mengikuti lomba, pengguna memeriksa progres. Saat libur panjang, pekerjaan tersisa sering terlupakan dan keinginan produktif belum menjadi langkah konkret. Kadang pengguna sudah tahu apa yang ingin dikerjakan dan perlu akses langsung.
- Pengguna memilih Structured Project dengan nama, deskripsi, deadline, tugas, resource, progres otomatis, milestone, subtask, status, prioritas, catatan, langkah berikutnya dan riwayat aktivitas sederhana.
- Shortcut dibuka satu per satu. Task menampilkan resource sendiri serta resource bersama milik project. Pengguna memilih dua tingkat ini tanpa library global atau peluncuran massal.
- Saat melanjutkan tugas, tampilkan waktu terakhir dikerjakan, catatan sesi terakhir dan langkah berikutnya yang opsional, serta shortcut terkait. Cukup simpan konteks terbaru.

### Ideas, Goals dan progres

- Ideas menampung judul serta deskripsi, kategori dan resource opsional. Ide dapat dikonversi menjadi task atau project dan disarankan saat tidak ada pekerjaan mendesak.
- Setiap Goal memilih satu metode progres, yaitu Automatic berdasarkan project dan task terkait, Numeric berdasarkan angka dan satuan target, atau Manual berdasarkan persentase. Deadline opsional.
- Goal dapat berisi project dan task langsung. Project memiliki maksimal satu Goal induk, task maksimal satu project induk. Goal, project dan task dapat berdiri sendiri. Subtask berada di bawah task.
- Progres project adalah rata-rata progres setiap task dengan bobot setara. Task tanpa subtask bernilai 0% atau 100% sesuai penyelesaian. Untuk task dengan subtask, gunakan persentase subtask selesai sebagai progres task induk. Subtask hanya dihitung melalui induknya.
- Goal Automatic merata-ratakan progres project dan task yang terhubung langsung, termasuk progres parsial. Setiap item berbobot setara. Task dalam project hanya berkontribusi melalui project tersebut.
- Kategori bawaan dapat ditambah, diubah nama, warna serta ikonnya, diarsipkan dan digunakan sebagai filter. Setiap project atau task memiliki satu kategori utama bila diisi. Secara default task mengikuti kategori project.

### Rekomendasi dan pencatatan tugas

- Saat dibuka, NextUp menampilkan satu rekomendasi utama dan dua alternatif jika tersedia. Pengguna dapat menyesuaikan waktu tersedia, energi, aktivitas dan konteks secara opsional.
- Scoring berbasis aturan lokal bekerja offline dan menjelaskan alasan rekomendasi melalui **Why this task?** Faktor meliputi urgensi deadline, prioritas, waktu, energi, aktivitas project, progres dan konteks. Bobot belum ditentukan.
- Untuk tugas panjang, dahulukan subtask atau langkah berikutnya yang muat dalam waktu tersedia dengan mempertimbangkan urgensi dan prioritas tugas induk. Jika tidak ada yang cocok, sarankan sesi parsial.
- Quick Add hanya mewajibkan judul. Project, deadline, prioritas, durasi, energi dan kategori opsional. Detail tambahan meliputi deskripsi, subtask, next action, resource dan catatan. Shortcut Ctrl + N masih usulan.
- Estimated Duration menyediakan 15, 30, 45 menit, 1 atau 2 jam, serta Custom. Energy Required menyediakan Low, Medium dan High. Tugas tanpa estimasi tetap layak direkomendasikan dengan kepastian lebih rendah.

## Kebutuhan asisten lab dari pengguna

- Maksimal tiga jadwal reguler mingguan di kelas berbeda. Sesi dihasilkan otomatis dalam rentang tanggal praktikum dengan pengecualian manual. Catat mata kuliah, kelas, laboratorium, hari dan jam. Deteksi bentrok jadwal.
- Pengguna dapat mencatat sesi menggantikan asprak lain secara manual pada tanggal dan kelas tertentu atau menunjuk pengganti untuk pertemuannya sendiri. Jadwal reguler tetap berlaku untuk minggu berikutnya.
- Konfirmasi kehadiran manual satu per satu atau sekaligus. Sesi reguler maupun pengganti yang diajar pengguna dan dikonfirmasi hadir menghasilkan honor Rp40.500 berstatus Unpaid. Sesi mendatang, belum dikonfirmasi, digantikan orang lain, absen atau batal tidak menghasilkan honor.
- Pembayaran biasanya setiap 3–4 minggu. Pilih sesi Unpaid berdasarkan rentang tanggal mengajar lintas bulan, gunakan Select All atau sesuaikan centang per sesi. Tampilkan jumlah sesi dan total otomatis tanpa potongan. Mark as Paid berlaku hanya pada pilihan, sisanya tetap Unpaid. Tanpa input tanggal pembayaran manual atau pengelolaan pendapatan lain. Undo Payment Confirmation masih usulan.

- Jika jadwal bentrok, tampilkan sesi yang bertabrakan dan lama tumpang tindih dengan pilihan Go Back atau Save Anyway. Nama asprak yang menggantikan atau digantikan diketik manual untuk tiap sesi.
- Lab Assistant menampilkan sesi berikutnya, jadwal mingguan, kehadiran tertunda, honor belum dibayar, sudah dibayar dan total, jumlah sesi reguler yang dihadiri, menggantikan dan digantikan, serta riwayat sesi dengan filter periode praktikum dan tanggal.

## Focus Mode

- Stopwatch, Countdown dan Pomodoro memakai satu sesi aktif yang tersinkronisasi antara jendela utama, widget mengambang dan Windows System Tray. Ingat mode terakhir dan catat durasi fokus untuk Productivity Insights.
- Widget ringkas dapat dipindah, mengingat posisi, mendukung Always on Top opsional, nama task, waktu, jeda, lanjut dan akhiri sesi. Menyembunyikan widget atau menutup jendela utama ke tray mempertahankan timer.
- Saat Countdown habis, hentikan timer tanpa overtime. Tawarkan Continue for 15 min, Start Another Session, Take a Break dan Finish Session. Saat selesai, pengguna dapat menandai task selesai dan mengisi Progress Note serta Next Action secara opsional.
- Pomodoro mendukung beberapa preset bawaan dan buatan pengguna yang dapat diedit atau dihapus. Durasi fokus, jeda pendek/panjang, interval jeda panjang, auto-start dan suara notifikasi dapat diatur. Nilai preset bawaan masih usulan.
- Setelah tidak ada input selama ambang yang dapat diatur, saat pengguna kembali tawarkan Keep Time atau Exclude Idle Time. Deteksi idle dapat dinonaktifkan. Sleep atau hibernate otomatis menjeda timer dan saat perangkat kembali aktif pengguna dapat melanjutkan sesi.

- Quick Focus dapat dimulai tanpa task. Nama sesi dan kategori opsional. Durasinya tetap masuk Productivity Insights.

## Productivity Insights

- Catat durasi fokus dari timer dan entri manual berlabel Manual Entry. Entri manual memuat aktivitas, task opsional, kategori, tanggal dan durasi. Cara mengaitkan entri tanpa jam mulai ke statistik per jam masih terbuka.
- Ringkas waktu fokus, task selesai, jumlah dan rata-rata durasi sesi, tren, distribusi waktu per kategori dan project, jam dan hari paling produktif, perbandingan periode, project lama tidak dikerjakan dan task lewat deadline. Sediakan periode harian, mingguan, bulanan dan rentang khusus.

## Dashboard dan alur kerja

- Sidebar berkelompok dapat diperkecil. Today menjadi halaman utama, dengan akses ke Workspace, Productivity, Academic, Trash dan Settings. Sakelar Dark mode pada bilah judul menyimpan pilihan lokal untuk aplikasi dan widget. Tema terang menjadi bawaan dengan latar krem, garis hitam, bayangan solid, tombol utama kuning, blok warna pastel dan ilustrasi kalender di Today. Prototipe lama adalah arsip.

- Balanced Dashboard mengutamakan rekomendasi dan alternatif, dilengkapi Quick Add, Quick Focus, ringkasan hari ini, pekerjaan terakhir, deadline dan jadwal mengajar terdekat.
- Start Working membuka Task Workspace dengan next action, progres terakhir, resource, subtask, Start Focus opsional dan Mark Complete.
- Status task meliputi To Do, In Progress, On Hold, Waiting, Completed dan Cancelled. Start Working mengubah To Do menjadi In Progress. Mengakhiri sesi fokus tetap memerlukan tindakan eksplisit untuk menyelesaikan task. On Hold dan Waiting dikecualikan dari rekomendasi aktif. Completed dan Cancelled disembunyikan dari daftar aktif. Reopen Task tersedia untuk task selesai.

- Waiting dan On Hold dapat diberi alasan serta tanggal tindak lanjut opsional. Saat jatuh tempo, tampilkan task di Needs Attention dengan Resume Task, Remind Me Later dan Keep Waiting.

## Preferensi Windows dan notifikasi

- Notifikasi Windows dapat diatur per jenis atau dimatikan seluruhnya. Sediakan pengaturan waktu, suara dan Quiet Hours untuk pengingat deadline, keterlambatan, jadwal mengajar, kehadiran tertunda, tindak lanjut, akhir fokus atau istirahat, perencanaan harian dan project tidak aktif.
- Pilihan startup mencakup Open Dashboard, Start in System Tray dan Manual Launch. Tombol tutup mendukung Minimize to System Tray, Exit Application dan Ask Every Time. Nilai default masih usulan.

## Backup dan pemulihan

- Backup lokal manual atau otomatis harian/mingguan dengan lokasi dan jumlah salinan yang dapat diatur. Validasi integritas sebelum restore. Buat backup pengaman sebelum memulihkan seluruh data aplikasi dan sebelum migrasi database.
- Untuk resource, simpan hanya referensi file, folder, aplikasi dan URL. File dan folder asli berada di luar cakupan backup. Jika target lokal hilang setelah restore, tawarkan Relink Resource untuk memilih lokasi baru atau Remove Shortcut untuk melepas referensi.

## Trash

- Item yang dihapus masuk Trash selama 30 hari. Pengguna dapat memulihkan item beserta turunannya, menghapus permanen dengan konfirmasi, atau mengosongkan Trash. File/folder asli tetap tidak tersentuh.
- Menghapus task memindahkan task beserta seluruh subtask ke Trash sebagai satu kelompok. Restore mengembalikan seluruh kelompok.
- Menghapus project memindahkan project, task dan subtask miliknya ke Trash sebagai satu kelompok. Goal induk tetap ada dan progres Automatic dihitung ulang tanpa project itu. Restore memulihkan isi project beserta hubungan dengan Goal yang masih berlaku.
- Menghapus Goal hanya memindahkan Goal ke Trash. Project dan task yang terhubung langsung menjadi mandiri. Hubungan internal project, task dan subtask tetap utuh. Memulihkan Goal mengembalikan relasi yang masih valid.

## Batas cakupan

- Pilihan pemulihan item adalah Trash dengan pembersihan otomatis setelah 30 hari. Pengarsipan kategori merupakan pengaturan tersendiri. Fitur Archive umum di luar cakupan.
- Tidak memerlukan task berulang umum. Jadwal mingguan asisten lab tetap dibuat sebagai sesi praktikum dari jadwal reguler tersendiri.
- Tidak ada jenis informasi lain di luar Tasks, Projects, Goals, Ideas, jadwal praktikum, resource dan data produktivitas yang perlu ditambahkan saat ini.

## Skenario untuk evaluasi prototipe

1. Saat libur, buka Dashboard tanpa mengisi preferensi. Temukan pekerjaan yang terlupakan atau ide yang dapat dikembangkan, pahami alasan rekomendasi, lalu buka langkah pertama.
2. Menjelang lomba, periksa progres project dan lanjutkan task dari catatan terakhir. Buka satu resource yang dipilih tanpa memulai timer otomatis.
3. Saat sudah tahu pekerjaan berikutnya, akses task langsung atau mulai Quick Focus tanpa membuat task.
4. Sebelum praktikum, pilih waktu tersedia 30 menit dan temukan subtask yang muat atau sesi parsial untuk pekerjaan mendesak.
5. Catat satu penggantian, konfirmasi kehadiran, lalu lunasi sebagian sesi lintas bulan. Periksa total dan saldo sesi tersisa.
6. Pulihkan project dari Trash dan periksa kembali hubungan serta progresnya. Simulasikan restore backup dengan resource hilang dan pilih lokasi pengganti.

Saat meninjau prototipe, catat waktu dan hambatan dari membuka Dashboard hingga memilih langkah konkret serta membuka resource yang tepat. Minta persetujuan pengguna atas kebutuhan dan desain visual sebelum menutup Phase 01.
