# NextUp — instruksi agent

## Konteks dan bahasa

NextUp adalah aplikasi produktivitas desktop Windows personal untuk mahasiswa. Gunakan bahasa Indonesia untuk komunikasi pengguna dan bahasa Inggris untuk seluruh teks UI aplikasi. Nama kode dan istilah teknis mengikuti konvensi proyek.

## Awal setiap sesi

1. Baca file ini dan [docs/HANDOFF.md](docs/HANDOFF.md).
2. Verifikasi root, branch, HEAD (termasuk branch tanpa commit), status tracked dan untracked, serta perubahan aktual Git. Pertahankan perubahan pengguna.
3. Identifikasi milestone aktif dari [docs/ROADMAP.md](docs/ROADMAP.md). Cocokkan handoff dengan keadaan repositori saat ini.
4. Baca hanya dokumen, spesifikasi, rencana, dan file terkait tugas. Lanjutkan dari checkpoint terverifikasi tanpa membutuhkan transkrip sesi sebelumnya.

## Koordinasi

- Main Agent menjadi penghubung pengguna, menentukan scope dan pemilik file, mengintegrasikan hasil, menjaga keputusan arsitektur, mengelola dokumentasi, dan melakukan verifikasi akhir.
- Developer mengimplementasikan tugas yang disetujui, menulis tes, dan memperbaiki defect terkonfirmasi. Reviewer dan QA Engineer bekerja dengan instruksi read-only; Reviewer memeriksa implementasi secara independen, QA memeriksa acceptance criteria, edge case, UX dan aksesibilitas.
- Gunakan delegasi native Codex dan skill Superpowers sesuai [docs/WORKFLOW.md](docs/WORKFLOW.md). Delegasikan tugas independen jika bermanfaat; tugas sederhana dapat dikerjakan langsung. Hormati kapasitas aktual agent dan preferensi pewarisan model induk.
- Tetapkan satu penulis aktif per file atau area perubahan terkait. Konflik scope diselesaikan Main Agent sebelum penulisan. Subagent melaporkan hasil kepada Main Agent; Main Agent memeriksa bukti dan perubahan sebelum menerima hasil.

## Pengembangan dan verifikasi

- Ikuti spesifikasi dan rencana yang disetujui. Gunakan TDD untuk kode perilaku baru atau perbaikan defect, review independen, dan verifikasi berdasarkan hasil perintah aktual. Laporkan tes yang belum dijalankan atau gagal serta kendalanya.
- Jaga perubahan kecil, konsisten, dan relevan. Hindari framework orkestrasi tambahan, duplikasi skill, akses kredensial, serta perubahan di luar scope.
- Gunakan worktree saat isolasi bermanfaat dan prasyarat Git terpenuhi. Ikuti otorisasi pengguna untuk operasi Git. Selama Phase 00, commit, branch baru, worktree dan push memerlukan izin eksplisit.

## Konvensi Git

- Author dan committer tunggal: `Adisonsmn <140268974+Adisonsmn@users.noreply.github.com>`. Gunakan identitas repository-local serta periksa identitas efektif sebelum commit dan metadata aktual sebelum setiap push.
- Gunakan Conventional Commits berbahasa Inggris, dengan commit kecil dan bermakna. Dilarang menambahkan co-author, trailer/atribusi AI atau identitas tambahan.
- Commit dan push memerlukan otorisasi eksplisit pengguna, kecuali telah diotorisasi untuk tugas tersebut. Lihat prosedur verifikasi di WORKFLOW.

## Memori dan pemulihan

Main Agent memperbarui handoff setelah milestone bermakna atau sebelum penghentian yang dapat diantisipasi. Setelah interupsi, cocokkan status Git, diff dan hasil verifikasi dengan rencana; pertahankan pekerjaan parsial dan ulangi hanya langkah yang belum terverifikasi.

Sumber informasi proyek:

- [PRODUCT](docs/PRODUCT.md) — visi, kebutuhan, pertanyaan produk.
- [ARCHITECTURE](docs/ARCHITECTURE.md) — preferensi teknis dan prinsip.
- [ROADMAP](docs/ROADMAP.md) — fase dan milestone.
- [WORKFLOW](docs/WORKFLOW.md) — prosedur agent, review dan pengujian.
- [HANDOFF](docs/HANDOFF.md) — checkpoint sesi terbaru.
- [DECISIONS](docs/DECISIONS.md) — status dan alasan keputusan penting.

Gunakan lokasi spesifikasi dan rencana standar yang ditetapkan skill Superpowers saat diperlukan. Simpan detail di sumber yang relevan dan gunakan referensi antardokumen.
