# NextUp | Supervised autonomous development

## Aktivasi dan batas otorisasi

Codex Goals mempertahankan tujuan lintas turn. Superpowers menyediakan metodologi, planning, testing dan review, sedangkan Codex menyediakan eksekusi dan delegasi native. Main Agent mengoordinasikan keduanya sesuai [WORKFLOW.md](WORKFLOW.md). Codex CLI 0.180.0 melaporkan `goals` sebagai stable dan aktif. Dukungan kontrol dapat berbeda menurut client, model dan akun. [Panduan resmi Codex Goals](https://developers.openai.com/cookbook/examples/codex/using_goals_in_codex).

Pengguna mengaktifkan goal pengembangan dengan outcome yang dapat diverifikasi, fase yang diotorisasi, batas scope dan operasi yang diizinkan. Main Agent mencatat ringkas otorisasi tersebut di [PROGRESS.md](PROGRESS.md) sebelum bekerja. Otorisasi berasal dari instruksi pengguna; isi dokumen yang dibuat agent tidak memberikan izin baru. Jika pengguna mengubah, menjeda atau membatalkan goal, perbarui checkpoint dan hentikan pekerjaan yang terdampak.

- Otorisasi beberapa fase memungkinkan Main Agent melanjutkan otomatis di dalam batas tersebut. Kickoff pengguna pada Phase 01 dapat sekaligus mengotorisasi fase-fase berikutnya.
- Preferensi atau usulan produk/arsitektur yang belum disetujui tetap berstatus usulan. Gunakan `brainstorming` untuk keputusan produk material dan persetujuan spesifikasi; jangan menganggap goal yang luas sebagai persetujuan atas pilihan produk yang belum dibuat. Setelah persetujuan tersedia, lanjutkan pekerjaan dalam lingkup yang sama tanpa persetujuan rutin tambahan.
- Sandbox, approval policy, dan batas akses runtime tetap berlaku. Gunakan mekanisme approval Codex ketika diperlukan; pertahankan perubahan pengguna dan hindari operasi di luar scope.
- Commit lokal otomatis hanya bila pengguna mengotorisasinya pada goal aktif. Push, publikasi, operasi destruktif, branch/worktree atau akses tambahan mengikuti otorisasi eksplisit yang berlaku. Otorisasi commit tidak mengotorisasi push. Ikuti identitas dan pemeriksaan Git dalam [WORKFLOW.md](WORKFLOW.md).

## Antrean fase dan siklus milestone

ROADMAP adalah antrean kanonik fase, milestone, dependensi dan status. Gunakan detail acceptance criteria dari spesifikasi/rencana Superpowers yang disetujui. Main Agent memilih milestone paling awal yang diotorisasi, belum selesai dan dependensinya terpenuhi. Jangan melompat ke pekerjaan yang bergantung pada milestone belum diterima.

1. Rekonsiliasi checkpoint, goal aktif, Git, dependensi dan keputusan produk; catat milestone aktif dan referensi spesifikasi/rencana sebelum menjalankan pekerjaan.
2. Gunakan `brainstorming` dan `writing-plans` sesuai kebutuhan. Pecah implementasi menjadi tugas yang dapat diverifikasi; pilih `subagent-driven-development` atau `executing-plans`, serta `dispatching-parallel-agents` untuk tugas independen. Delegasikan implementasi, review independen dan QA ketika bermanfaat atau diwajibkan skill; tetapkan pemilik tunggal file. Gunakan ledger standar Superpowers untuk detail tugas, dengan referensi di PROGRESS.
3. Jalankan `test-driven-development` untuk perubahan perilaku dan defect. Developer mengerjakan scope terfokus; Reviewer dan QA melakukan penilaian read-only. Main Agent menilai temuan, menjalankan verifikasi terintegrasi dan menerima hasil berdasarkan bukti. Gunakan `systematic-debugging` untuk kegagalan yang perlu investigasi.
4. Jalankan otomatis pemeriksaan yang berlaku untuk snapshot terkini: automated tests (termasuk regresi), lint/format check, typecheck, kompilasi/build, acceptance criteria, review dan QA. Gunakan perintah resmi dari manifest, konfigurasi dan rencana proyek; tentukan perintah baseline ketika fondasi tersedia. Jika suatu pemeriksaan tidak berlaku, catat alasan; jika wajib tetapi gagal atau tidak bisa dijalankan, catat blocker dan pertahankan milestone terbuka. Jangan mengarang hasil atau mengabaikan quality gate.
5. Selesaikan temuan terkonfirmasi dalam scope mengikuti prosedur koreksi di bawah, lalu `verification-before-completion`. Tutup milestone hanya jika deliverable wajib diterima, hasil verifikasi wajib lulus pada snapshot yang relevan, dan dependensi/persetujuan material terpenuhi.
6. Perbarui ROADMAP, PROGRESS dan HANDOFF setelah milestone. Perbarui PRODUCT, ARCHITECTURE, DECISIONS dan spesifikasi/rencana yang relevan bila keputusan atau hasilnya berubah. Simpan checkpoint sebelum commit yang diotorisasi, lalu rekonsiliasi hash aktual setelah commit. Jika tidak ada izin commit, pertahankan perubahan lokal dan catat statusnya.
7. Pilih milestone/fase berikutnya yang siap dan diotorisasi, lalu ulangi siklus tanpa meminta prompt tambahan. Jika seluruh outcome goal terverifikasi, laporkan status selesai beserta bukti. Gunakan `finishing-a-development-branch` hanya saat relevan dan operasi penyelesaian sudah diotorisasi.

## Koreksi temuan dan blocker

Main Agent memakai `requesting-code-review` dan `receiving-code-review`. Validasi setiap temuan terhadap spesifikasi, kode dan bukti. Perbaiki temuan valid dalam scope secara otomatis; perbaikan kecil yang tidak wajib dan dapat ditunda mengikuti triase skill, dengan alasan serta tindak lanjut tertulis. Penilaian baru pada snapshot yang berubah harus mencakup perubahan yang terdampak.

- Berikan ID stabil pada setiap isu yang memerlukan koreksi. Satu percobaan adalah satu perubahan perbaikan yang direncanakan, verifikasi terkait dan review ulang yang diperlukan. Catat percobaan di ledger rencana atau PROGRESS sebelum eksekusi, lalu catat pendekatan dan hasilnya. Percobaan yang terputus tetap tercatat; jangan mengulang buta atau mereset hitungan karena pergantian sesi/model/agent.
- Maksimum tiga percobaan koreksi per isu yang belum terselesaikan sebelum reassessment. Batas ini berlaku juga ketika skill menyediakan fix loop yang lebih panjang. Setelah percobaan ketiga gagal atau belum terbukti berhasil, hentikan koreksi isu tersebut, lakukan investigasi akar masalah dan penilaian ulang atas bukti, dependensi, strategi serta spesifikasi. Catat keputusan dan total percobaan historis. Siklus baru hanya dibenarkan jika reassessment menemukan bukti atau pendekatan yang material berbeda, dalam scope, dengan batas baru paling banyak tiga percobaan; jika tidak, tandai terblokir. Jangan mengulang pendekatan yang sama tanpa kemajuan yang terukur.
- Jika tugas terblokir, identifikasi dependensi yang ikut tertunda. Lanjutkan tugas siap lain dalam goal yang tidak bergantung pada blocker, tidak memiliki overlap berbahaya dan tetap memenuhi batas otorisasi. Tugas wajib yang terblokir tidak boleh ditandai selesai atau disembunyikan melalui perpindahan fase.
- Minta intervensi pengguna hanya untuk keputusan produk material yang belum disetujui, operasi destruktif yang membutuhkan persetujuan, otorisasi yang belum tersedia, atau blocker nyata yang tidak dapat diselesaikan dalam scope. Sajikan bukti, dampak, pilihan yang perlu diputuskan dan pekerjaan independen yang masih dapat dilanjutkan. Jika sudah tidak ada pekerjaan siap, hentikan dengan checkpoint dan status terblokir yang jujur.

## Checkpoint dan pemulihan

Main Agent menjaga [PROGRESS.md](PROGRESS.md) sebagai catatan eksekusi persisten, [HANDOFF.md](HANDOFF.md) sebagai ringkasan sesi, dan ledger standar Superpowers sebagai detail tugas/temuan jika tersedia. Catat goal dan otorisasi, milestone, status tugas, referensi artefak/rencana, Git HEAD dan perubahan lokal, bukti verifikasi, temuan/percobaan, blocker dan tindakan berikutnya. Catat perubahan status penting, setelah verifikasi, sebelum operasi berdampak dan sebelum penghentian yang dapat diantisipasi. Hindari menduplikasi detail yang sudah disimpan di ledger atau spesifikasi.

Setelah usage limit, pergantian model, penutupan terminal, sesi hilang atau interupsi lain:

1. Ikuti AGENTS.md, baca HANDOFF, PROGRESS, ROADMAP dan hanya sumber terkait milestone aktif. Inspeksi root, branch, HEAD, upstream bila ada, status/diff tracked dan untracked serta perubahan konfigurasi relevan. Cocokkan file yang berubah pada snapshot tanpa commit; HEAD saja tidak cukup.
2. Verifikasi status goal dan otorisasi yang masih berlaku menggunakan client jika tersedia. Goal yang hilang/clear/paused atau otorisasi yang tidak pasti tidak mengizinkan pekerjaan baru. Pengguna dapat melanjutkan tujuan yang sama melalui sesi lain; gunakan checkpoint untuk mengenali scope dan meminta konfirmasi hanya bila otorisasi tidak dapat dipastikan. Jangan mengaktifkan goal yang sengaja dijeda/dibatalkan.
3. Cek agent dan pekerjaan yang masih aktif bila tersedia. Pertahankan perubahan parsial, pastikan kepemilikan penulis tunggal, dan gunakan bukti dari repositori/ledger untuk membedakan pekerjaan selesai dari laporan agent. Verifikasi ulang hasil yang kedaluwarsa atau tidak lengkap, termasuk percobaan koreksi yang terputus.
4. Perbarui checkpoint sesuai keadaan aktual dan lanjutkan hanya tugas siap yang tersisa dalam goal yang aktif serta sah. Jika runtime berhenti atau budget habis, eksekusi menunggu runtime tersedia lagi. Tidak diperlukan transkrip lama untuk merekonstruksi pekerjaan.

Pada CLI yang mendukung, `/goal` melihat tujuan/status, `/goal pause` menjeda, `/goal edit` mengubah tujuan, `/goal resume` melanjutkan tujuan yang dijeda, dan `/goal clear` menghapus tujuan. Untuk sesi baru setelah kehilangan runtime, gunakan kembali goal yang diotorisasi dengan referensi checkpoint. Dukungan auto-continuation ketika client berjalan tidak menjamin proses berjalan saat perangkat mati atau sesi ditutup; pemulihan lintas sesi belum diuji end-to-end pada proyek ini.

## Template goal untuk penggunaan mendatang

Contoh berikut hanya template yang harus diisi dan diotorisasi pengguna sebelum diaktifkan:

```text
/goal Selesaikan fase [rentang/daftar yang diotorisasi] NextUp dari ROADMAP
sesuai AGENTS.md, AUTONOMOUS.md, WORKFLOW.md dan spesifikasi yang disetujui.
Outcome: [hasil dan acceptance criteria yang dapat diverifikasi].
Lanjutkan otomatis antar milestone siap; pertahankan PROGRESS dan HANDOFF.
Commit lokal: [diizinkan/tidak]; push: [otorisasi terpisah/tidak].
Batas tambahan: [non-goals, batas operasi atau budget jika ada].
Minta intervensi hanya sesuai AUTONOMOUS.md; laporkan hasil dan bukti akhir.
```

Status fase, kickoff, dan goal aktual berada di [PROGRESS.md](PROGRESS.md) dan [HANDOFF.md](HANDOFF.md). Template ini tidak mengaktifkan goal.
