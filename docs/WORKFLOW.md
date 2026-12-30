# NextUp | Development workflow

## Harness dan metodologi

Gunakan native Codex sebagai harness agent dan Superpowers sebagai metodologi pengembangan. Pada Phase 00, plugin 7.1.0 dengan 15 skill dan tool `spawn_agent`, `list_agents`, `send_message`, `followup_task`, `wait_agent`, dan `interrupt_agent` tersedia. Kapasitas terlapor adalah empat agent bersamaan termasuk Main Agent; periksa kapasitas aktual pada setiap sesi. Role di bawah diberikan melalui instruksi delegasi native. Codex mendukung AGENTS.md serta konfigurasi proyek `.codex/config.toml` pada proyek tepercaya; pemuatan konfigurasi khusus repositori belum diuji karena tidak diperlukan pada fase ini. [Dokumentasi Codex](https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex) · [Konfigurasi proyek](https://developers.openai.com/plugins/build/plugins).

## Peran dan koordinasi

| Peran | Tanggung jawab |
| --- | --- |
| Main Agent | Komunikasi pengguna, perencanaan scope, keputusan arsitektur, delegasi, integrasi, dokumentasi, verifikasi akhir |
| Developer | Implementasi dan tes sesuai scope, konvensi, dan perbaikan defect terkonfirmasi |
| Reviewer | Review independen atas kepatuhan spesifikasi, correctness, maintainability, regresi dan cakupan tes; temuan berdasarkan severity |
| QA Engineer | Acceptance criteria, edge case, user journey, aksesibilitas, UX dan celah verifikasi |

Reviewer dan QA menerima instruksi read-only, termasuk larangan perintah yang mengubah file, Git, dependency atau hasil build. Main Agent menjalankan verifikasi yang memerlukan penulisan. Pembatasan ini berbasis instruksi; penegakan sandbox terpisah untuk masing-masing role belum diverifikasi.

Main Agent menentukan pemilik tunggal setiap file/area yang akan ditulis, termasuk tes dan dokumentasi. Penulisan paralel hanya untuk scope independen. Jika muncul overlap (termasuk dependency, schema atau generated files), hentikan perubahan terkait, laporkan ke Main Agent, lalu lanjutkan setelah pembagian ulang atau serah terima pemilik sebelumnya. Jika penulis tidak merespons, periksa status native, minta penghentian atau gunakan `interrupt_agent` bila diperlukan, pastikan penulis sebelumnya sudah berhenti dan periksa perubahan parsial sebelum menunjuk pengganti. Jika penghentian belum bisa dipastikan, scope yang overlap tetap tertunda. Review dilakukan terhadap snapshot perubahan yang stabil.

## Siklus pengembangan

1. Main Agent mengonfirmasi scope, milestone dan batas persetujuan pengguna. Discovery memakai `brainstorming`, kemudian `writing-plans` untuk rencana implementasi. Simpan hasil di direktori standar Superpowers yang berlaku saat itu.
2. Pilih `subagent-driven-development` untuk implementasi dengan tugas terpisah atau `executing-plans` untuk eksekusi langsung yang sesuai. Gunakan `dispatching-parallel-agents` untuk pekerjaan independen yang bermanfaat diparalelkan.
3. Delegate secara native dengan konteks terfokus: role, tujuan, file relevan dan scope tulis (atau read-only), spesifikasi/acceptance criteria, dependensi, batas operasi, dan output yang diharapkan. Preferensikan model induk; ikuti kebutuhan runtime dan skill yang berlaku bila membutuhkan pilihan model eksplisit. Hindari hardcode model.
4. Gunakan `test-driven-development` untuk perilaku baru dan perbaikan defect. Developer menulis tes yang relevan, menunjukkan kegagalan yang diharapkan, mengimplementasikan perubahan minimal, menjalankan ulang tes hingga lulus, lalu refactor dengan tes tetap lulus.
5. Gunakan `systematic-debugging` untuk mencari akar masalah saat terjadi kegagalan. Simpan bukti, hindari perbaikan spekulatif, dan ulangi verifikasi dampak.
6. Setelah perubahan stabil, minta review independen dengan `requesting-code-review` dan tindak lanjuti melalui `receiving-code-review`. Reviewer dan QA menyampaikan bukti kepada Main Agent. Developer memperbaiki temuan valid setelah scope diberikan kembali. Ulangi review independen dan penilaian QA yang terdampak ketika perbaikan atau perubahan lain memengaruhi snapshot yang ditinjau.
7. Main Agent menjalankan `verification-before-completion`, memeriksa perubahan aktual, acceptance criteria, tes, lint/typecheck/build yang relevan, dan status Git. Dokumentasikan hasil serta batas verifikasi. Tandai hasil setiap tugas sebagai diterima, perlu perbaikan, tertunda, atau terblokir sesuai bukti penerimaan. Status selesai agent saja belum membuktikan penerimaan deliverable. Gunakan `finishing-a-development-branch` bila ada branch pengembangan yang siap dan operasi penyelesaian diotorisasi.

Untuk tugas kecil, Main Agent dapat bekerja langsung dengan skill relevan. Jika agent atau slot tidak tersedia, antrekan tugas atau eksekusi berurutan; catat bila review independen tidak dapat dilakukan. Gunakan `using-git-worktrees` jika isolasi bermanfaat dan prasyarat Git (termasuk HEAD yang valid) serta otorisasi operasi terpenuhi. Pada Phase 00 tidak ada pembuatan branch, commit, worktree atau push tanpa izin eksplisit.

## Review dan testing

- Hasil review memuat severity (Critical, High, Medium, Low), lokasi file/baris, dampak, bukti dan saran perbaikan. QA menuliskan skenario, expected behavior, acceptance criteria dan gap.
- Critical/High yang valid diselesaikan sebelum milestone ditutup. Temuan lain dapat ditangani atau dicatat dengan alasan dan tindak lanjut; Main Agent memastikan keputusan konsisten dengan acceptance criteria.
- Developer melaporkan file, perintah tes, hasil/exit code dan pekerjaan tertunda. Main Agent menjalankan verifikasi terintegrasi setelah perubahan diterima, termasuk regresi yang relevan. Catat tiap pemeriksaan relevan sebagai lulus, gagal, terblokir, atau tidak berlaku, beserta bukti, alasan dan tindak lanjut. Milestone ditutup setelah deliverable dan pemeriksaan wajib terpenuhi; pemeriksaan wajib yang gagal atau terblokir mempertahankan milestone terbuka.
- Perintah tes resmi aplikasi ditetapkan setelah fondasi tersedia. Pada Phase 00, validasi meliputi struktur dokumen, batas kata, konsistensi, whitespace, Git dan smoke test delegasi.

## Konvensi Git dan publikasi

- Gunakan remote resmi `https://github.com/Adisonsmn/nextup-app.git`. Author dan committer tunggal adalah `Adisonsmn <140268974+Adisonsmn@users.noreply.github.com>` (ID akun GitHub terverifikasi). Konfigurasikan `user.name` dan `user.email` pada scope lokal repositori; pertahankan konfigurasi global pengguna.
- Gunakan Conventional Commits dalam bahasa Inggris. Setiap commit berfokus pada satu perubahan yang bermakna. Jangan menambahkan trailer co-author, atribusi AI, footer otomatis atau identitas lain pada pesan commit.
- Commit dan push hanya dilakukan dengan otorisasi eksplisit pengguna, termasuk otorisasi yang telah diberikan untuk tugas aktif. Jangan menimpa riwayat remote atau melakukan force push tanpa otorisasi khusus.
- Sebelum commit, periksa `git var GIT_AUTHOR_IDENT` dan `git var GIT_COMMITTER_IDENT`, seluruh isi staged diff, whitespace, serta keberadaan file sensitif atau perubahan di luar scope. Sebelum setiap push, periksa author, committer, kedua email, dan pesan lengkap untuk seluruh commit yang akan dipublikasikan; hentikan push jika identitas atau atribusi tidak sesuai.
- Setelah push, verifikasi hash local HEAD terhadap branch remote yang dituju, upstream tracking, status working tree, dan asosiasi akun GitHub bila tersedia. Catat kendala secara eksplisit.
- Pada Codex CLI 0.180.0, `codex_git_commit` tercatat removed dan schema versi tersebut tidak memiliki `commit_attribution`. Periksa kembali dukungan konfigurasi lokal bila versi Codex berubah; verifikasi metadata Git tetap wajib.

## Pemulihan dan efisiensi konteks

Mulai sesi sesuai [AGENTS.md](../AGENTS.md). Main Agent menjaga handoff ringkas setelah milestone atau sebelum interupsi yang dapat diantisipasi, dengan status tugas/artefak selesai, parsial, tertunda, atau terblokir, bukti checkpoint dan keadaan Git terkini. Jika interupsi tidak sempat dicatat atau checkpoint kedaluwarsa, rekonsiliasi branch, HEAD (termasuk kondisi tanpa commit), status/diff tracked dan isi untracked dengan rencana, lalu verifikasi ulang bagian yang belum pasti. Pertahankan perubahan parsial. Cek apakah agent sebelumnya masih aktif bila tersedia, hentikan overlap, dan delegasikan ulang hanya pekerjaan yang tersisa setelah verifikasi.

Sumber kebenaran: PRODUCT untuk kebutuhan produk, ARCHITECTURE untuk arah teknis, ROADMAP untuk status fase, DECISIONS untuk status/alasan keputusan, spesifikasi/rencana Superpowers untuk detail yang disetujui, dan HANDOFF untuk checkpoint. Jika ada perbedaan, Main Agent mengonfirmasi keadaan aktual dan memperbarui dokumen terkait. Handoff menyertakan pemeriksaan yang telah dilakukan, blocker dan langkah lanjutan. Gunakan referensi file alih-alih menyalin dokumen; hindari pembacaan seluruh repositori dan pengulangan pemeriksaan yang sudah dibuktikan pada snapshot yang sama.
