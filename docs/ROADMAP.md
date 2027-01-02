# NextUp | Roadmap

Target versi pertama adalah seluruh cakupan [PRODUCT.md](PRODUCT.md) tanpa rilis MVP terpisah. Fase menunjukkan urutan kerja berdasarkan dependensi. Kriteria berikut disetujui bersama spesifikasi Phase 01. Pilih milestone siap berikutnya sesuai [AUTONOMOUS.md](AUTONOMOUS.md).

| Fase | Milestone | Dependensi | Status |
| --- | --- | --- | --- |
| 00 — Project and Agent Initialization | Dokumen memori, workflow, inspeksi dan smoke test native | Workspace tersedia | Selesai |
| 01 — Product Discovery and UI/UX Design | Spesifikasi lengkap dan desain visual disetujui setelah evaluasi prototipe HTML interaktif | 00 | Selesai |
| 02 — Application Foundation | Fondasi desktop, tooling, baseline tes dan build | 01 | Selesai |
| 03 — Tasks and Local Persistence | Tugas dan penyimpanan lokal | 02 | Selesai |
| 04 — Projects and Workspace Resources | Projects, Goals, Ideas, Task Workspace dan shortcut resource | 03 | Selesai |
| 05 — Lab Assistant Management | Alur pengelolaan tugas asisten lab | 03–04 | Selesai |
| 06 — Smart Task Recommendations | Dashboard dan rekomendasi lokal | 03–05 | Selesai |
| 07 — Focus Mode | Alur memulai dan mempertahankan fokus | 03, 06 | Selesai |
| 08 — Productivity Insights | Ringkasan produktivitas yang bermanfaat | 03, 07 | Selesai |
| 09 — Settings, Backup and Recovery | Preferensi, backup dan pemulihan | 02–08 | Selesai |
| 10 — Performance and Windows Distribution | Pengukuran performa, build dan distribusi Windows | 02–09 | Selesai |

## Kriteria penerimaan awal

| Fase | Bukti yang diperlukan |
| --- | --- |
| 00 | Dokumentasi dan delegasi native terverifikasi. Bukti tersimpan di HANDOFF. |
| 01 | Prototipe terpisah mencakup halaman utama dan skenario PRODUCT dalam bahasa Inggris. Spesifikasi mencakup navigasi, interaksi, desain, data, aturan bisnis, risiko dan roadmap. Pengguna menyetujui kebutuhan serta desain visual. |
| 02 | Build Windows dapat dibuka offline. Navigasi dasar dapat dipakai dengan keyboard. Perintah pengujian, lint, typecheck dan build terdokumentasi beserta baseline performa. |
| 03 | Task dengan judul saja bertahan setelah restart. Status, kategori, subtask, follow-up dan pemulihan grup dari Trash berfungsi. Pembersihan menghormati batas 30 hari. |
| 04 | Progres bertingkat tidak dihitung ganda. Ketiga mode Goal, konversi Idea, milestone dan penghapusan selektif berfungsi. Workspace membuka satu shortcut tiap tindakan serta menangani target hilang. |
| 05 | Jadwal reguler keempat ditolak. Penggantian tunggal tidak mengubah minggu berikutnya. Konflik dapat dikonfirmasi. Dua kehadiran yang memenuhi syarat menghasilkan Rp81.000. Pelunasan satu sesi menyisakan Rp40.500 meski periode lintas bulan. |
| 06 | Dashboard menampilkan rekomendasi beralasan dan maksimal dua alternatif tanpa internet. Perubahan waktu atau energi memperbarui pilihan. Uji daftar kosong, task tertunda, subtask dan sesi parsial. |
| 07 | Ketiga timer, preset, Quick Focus, widget dan tray memakai satu sesi. Jeda, idle, sleep, akhir countdown dan catatan terakhir konsisten tanpa penghitungan waktu ganda. |
| 08 | Bandingkan hasil Insights dengan data acuan sesi timer dan manual. Filter periode, tren, distribusi, keterlambatan dan statistik waktu dapat direkonsiliasi dengan catatan sumber. |
| 09 | Pengaturan startup, penutupan dan notifikasi berlaku setelah restart. Uji backup terjadwal, retensi, penolakan berkas rusak, salinan pengaman, restore dan relink tanpa menyalin resource asli. |
| 10 | Uji instalasi dan pembaruan Windows, persistensi data, penggunaan offline, akses keyboard dan kontras. Bandingkan startup, memori dan CPU idle dengan target yang disepakati. |

Checkpoint eksekusi persisten ada di [PROGRESS.md](PROGRESS.md) dan ringkasan sesi di [HANDOFF.md](HANDOFF.md). Detail implementasi mengikuti spesifikasi dan rencana Superpowers pada fase yang bersangkutan.
