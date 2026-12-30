# NextUp | Architecture

Status Phase 00: preferensi awal dan usulan teknis, menunggu discovery serta persetujuan arsitektur. Belum ada implementasi.

## Stack usulan

| Komponen | Usulan |
| --- | --- |
| Desktop Windows | Tauri 2 |
| Backend aplikasi | Rust |
| Frontend | Svelte 5 dan TypeScript |
| Penyimpanan lokal | SQLite |
| UI | Dark mode modern, kontrol aksesibel, teks Inggris |

Pilihan package manager, integrasi SQLite, struktur modul, skema data, strategi migrasi, distribusi dan versi dependency akan ditetapkan pada fase yang relevan.

## Prinsip arsitektur usulan

- Local-first dan offline-capable. Data inti dan operasi penting tersedia tanpa koneksi atau cloud wajib.
- Pemisahan tanggung jawab UI, aturan domain dan akses data melalui batas yang sederhana serta mudah diuji.
- Validasi input dan izin akses di batas aplikasi; batasi kapabilitas Tauri sesuai kebutuhan aktual.
- Jaga integritas transaksi, migrasi data, backup dan pemulihan; detail ditentukan bersama kebutuhan produk.
- Terapkan aksesibilitas melalui navigasi keyboard, fokus yang terlihat, kontras dan label kontrol yang jelas.

## Ekspektasi performa

Prioritaskan waktu startup singkat, idle CPU dan penggunaan memori rendah, UI responsif, dan jejak penyimpanan yang wajar. Hindari pekerjaan latar belakang yang tidak diperlukan. Target numerik, perangkat acuan, dan cara pengukuran ditentukan setelah discovery sebelum optimasi dan distribusi.

## Prasyarat Windows yang terdeteksi pada Phase 00

| Komponen | Hasil inspeksi |
| --- | --- |
| OS | Windows x64, build 26300, DisplayVersion 26H2 (registry) |
| Git | 2.39.1.windows.1 |
| Node / npm | 24.13.0 / 11.6.2 |
| Rust / Cargo | 1.101.0 / 1.101.0; target `x86_64-pc-windows-msvc` terpasang |
| Microsoft C++ Build Tools | VS Build Tools 18, VC x86/x64 terdeteksi oleh `vswhere`; MSVC 14.52.37025 (`cl.exe`, `link.exe`) dan MSBuild ada di disk |
| Windows SDK | 10.0.26100.0; `Windows.h` dan `kernel32.lib` x64 terdeteksi |
| WebView2 | Runtime 159.0.4402.78 terdeteksi |

`pnpm`, `cl`, `link`, dan `msbuild` tidak ditemukan di PATH shell saat inspeksi. Toolchain C++ dapat memerlukan lingkungan developer shell. `pnpm` hanya diperlukan jika dipilih. Ketersediaan dependency proyek, kompatibilitas versi, linking, build Tauri, dan distribusi belum divalidasi. Tidak ada instalasi pada Phase 00. [Prasyarat resmi Tauri](https://v2.tauri.app/start/prerequisites/).

## Pemeriksaan teknis pada fase terkait

- Phase 02: pilih package manager dan version pinning yang sesuai, validasi developer shell, dependency, linking MSVC/SDK, pemeriksaan Rust/frontend, build dev/release dan startup WebView2. Tetapkan baseline pengukuran startup dan penggunaan sumber daya.
- Phase 03: sebelum menyimpan data, tetapkan identifier aplikasi, lokasi data per-user, integrasi SQLite, skema, migrasi dan transaksi. Uji persistensi setelah restart dan pemulihan data dasar.
- Phase 04: validasi akses file, folder, URL dan aplikasi Windows sesuai kebutuhan yang disetujui; uji path dengan spasi/Unicode, resource hilang dan kapabilitas minimum.
- Sepanjang implementasi: uji alur offline, keyboard, fokus visual, kontras dan performa sesuai target yang disetujui. Phase 09 memvalidasi backup/pemulihan pengguna; Phase 10 memvalidasi installer, distribusi dan pengukuran akhir pada perangkat acuan.
