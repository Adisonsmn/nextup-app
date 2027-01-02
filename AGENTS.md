# NextUp — instruksi agent

## Konteks dan bahasa

NextUp adalah aplikasi produktivitas desktop Windows personal untuk mahasiswa. Gunakan bahasa Indonesia untuk komunikasi pengguna dan bahasa Inggris untuk seluruh teks UI aplikasi. Nama kode dan istilah teknis mengikuti konvensi proyek.

## Awal setiap sesi

1. Baca file ini, [docs/HANDOFF.md](docs/HANDOFF.md), dan [docs/PROGRESS.md](docs/PROGRESS.md).
2. Verifikasi root, branch, HEAD (termasuk branch tanpa commit), status tracked dan untracked, serta perubahan aktual Git. Pertahankan perubahan pengguna.
3. Cocokkan checkpoint, milestone [ROADMAP](docs/ROADMAP.md), dan otorisasi goal dengan keadaan aktual.
4. Baca hanya dokumen, spesifikasi, rencana, dan file terkait tugas. Lanjutkan dari checkpoint terverifikasi tanpa membutuhkan transkrip sesi sebelumnya.

## Koordinasi

- Main Agent menghubungkan pengguna, mengoordinasikan scope/pemilik file, integrasi, arsitektur, dokumentasi dan verifikasi akhir.
- Developer mengimplementasikan tugas, tes dan perbaikan terkonfirmasi. Reviewer dan QA Engineer read-only; Reviewer memeriksa implementasi independen, QA memeriksa acceptance criteria, edge case, UX dan aksesibilitas.
- Gunakan delegasi native harness yang aktif dan Superpowers sesuai [WORKFLOW](docs/WORKFLOW.md). Delegasikan tugas independen yang bermanfaat; hormati kapasitas agent. Model subagent mengikuti bagian **Model subagent**.
- Tetapkan satu penulis aktif per file atau area perubahan terkait. Konflik scope diselesaikan Main Agent sebelum penulisan. Subagent melaporkan hasil kepada Main Agent; Main Agent memeriksa bukti dan perubahan sebelum menerima hasil.

## Model subagent

Aturan ini berlaku untuk setiap delegasi, termasuk dari skill Superpowers, dan mengalahkan aturan model di dokumen lain. Model Main Agent tetap dipilih pengguna.

Sebelum spawn, tentukan tier, set model dan effort secara eksplisit (jangan mewarisi dari induk), lalu sebutkan pilihan itu dalam laporan delegasi.

| Tier   | Contoh tugas                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------- |
| Ringan | cari/baca file, menjalankan tes/lint/typecheck, ringkasan log, edit mekanis                       |
| Sedang | implementasi tugas yang jelas di rencana, tes, bugfix dengan penyebab diketahui, review rutin, QA |
| Berat  | arsitektur, debugging sulit, keamanan atau integritas data, review akhir milestone                |

| Tier   | Claude Code                | agy                          | Codex                           |
| ------ | -------------------------- | ---------------------------- | ------------------------------- |
| Ringan | Sonnet 5.5, medium         | Helium, medium atau high     | gpt-6.2-sol, medium             |
| Sedang | Sonnet 5.5, high           | Neon medium atau Carbon high | gpt-6.2-sol, high               |
| Berat  | Opus 5.5, medium atau high | Neon, high atau extra        | gpt-6.3-astra, medium atau high |

- Bila ada dua pilihan, mulai dari yang pertama. Pakai yang kedua jika tugas berisiko tinggi atau hasil pertama kurang memadai.
- Jika ragu, gunakan Sedang. Setelah dua kegagalan pada isu yang sama, naikkan satu tier untuk percobaan ketiga.
- Berikan konteks seperlunya kepada subagent, bukan seluruh riwayat.
- Jika model atau effort yang diminta tidak tersedia, gunakan pilihan terdekat dalam tier yang sama dan laporkan. Jangan mengklaim memakai model yang tidak terverifikasi.

### Cara menerapkan per harness

- **Codex:** isi `model` dan `reasoning_effort` pada setiap spawn. Definisi agent di `.codex/agents/` yang mengunci model harus sesuai tabel.
- **Claude Code:** gunakan agent `nextup-ringan`, `nextup-sedang`, atau `nextup-berat` dari `.claude/agents/`, tanpa parameter `model` saat spawn (alias di parameter menimpa versi yang dikunci). Untuk opsi kedua tier Berat, naikkan effort saja.
- **agy:** subagent native hanya menerima tier. Gunakan `pro` untuk Berat dan `flash` untuk Ringan/Sedang, dan laporkan bahwa model spesifik tidak dikunci. Jika model pada tabel wajib dipakai, minta pengguna memilihnya lewat `/model`.

## Pengembangan dan verifikasi

- Ikuti spesifikasi/rencana disetujui; TDD untuk perilaku baru dan defect, review independen, tes, lint, typecheck, build dan verifikasi yang berlaku. Laporkan kegagalan dan pemeriksaan belum dijalankan.
- Jaga perubahan kecil dan relevan. Hindari orkestrator tambahan, duplikasi skill, akses kredensial atau perubahan luar scope. Pertahankan sandbox.
- Gunakan worktree bila bermanfaat, prasyarat Git dan otorisasi terpenuhi. Phase 00 membatasi commit, branch, worktree dan push pada izin eksplisit.

## Pengembangan autonomous

Ikuti [AUTONOMOUS](docs/AUTONOMOUS.md). Lanjutkan otomatis milestone siap dalam goal yang diotorisasi, perbaiki temuan valid, dan reassess setelah maksimal tiga percobaan per isu. Lanjutkan pekerjaan independen saat terblokir. Intervensi pengguna hanya untuk keputusan material, operasi destruktif, otorisasi yang belum tersedia atau blocker nyata.

## Konvensi Git

- Author dan committer tunggal: `Adisonsmn <140268974+Adisonsmn@users.noreply.github.com>`. Gunakan identitas repository-local serta periksa identitas efektif sebelum commit dan metadata aktual sebelum setiap push.
- Gunakan Conventional Commits berbahasa Inggris, dengan commit kecil dan bermakna. Dilarang menambahkan co-author, trailer/atribusi AI atau identitas tambahan.
- Commit lokal otomatis hanya jika diotorisasi pada goal aktif; commit/push lain memerlukan otorisasi eksplisit pengguna untuk tugas tersebut. Push membutuhkan izin tersendiri. Lihat WORKFLOW.

## Memori dan pemulihan

Main Agent memperbarui PROGRESS dan HANDOFF setelah milestone atau sebelum interupsi. Rekonsiliasi goal, Git, perubahan parsial, hasil verifikasi dan percobaan koreksi; ulangi hanya langkah belum terverifikasi. Perbarui dokumen terkait milestone.

Sumber informasi proyek:

- [PRODUCT](docs/PRODUCT.md) — visi, kebutuhan, pertanyaan produk.
- [ARCHITECTURE](docs/ARCHITECTURE.md) — preferensi teknis dan prinsip.
- [ROADMAP](docs/ROADMAP.md) — fase dan milestone.
- [WORKFLOW](docs/WORKFLOW.md) — prosedur agent, review dan pengujian.
- [HANDOFF](docs/HANDOFF.md) — checkpoint sesi terbaru.
- [DECISIONS](docs/DECISIONS.md) — status dan alasan keputusan penting.

Gunakan lokasi spesifikasi dan rencana standar yang ditetapkan skill Superpowers saat diperlukan. Simpan detail di sumber yang relevan dan gunakan referensi antardokumen.
