# NextUp | Architecture

Phase 02. Stack disetujui. Aplikasi Windows menggunakan aset lokal dan CSP yang membatasi koneksi ke IPC Tauri.

## Stack aplikasi

| Komponen | Usulan |
| --- | --- |
| Desktop Windows | Tauri 2 |
| Backend aplikasi | Rust |
| Frontend | Svelte 5 dan TypeScript |
| Penyimpanan lokal | SQLite |
| UI | Neo-brutalisme terang dan gelap, kontrol aksesibel, teks Inggris |

Gunakan npm ci dengan Node 24, lalu npm run tauri dev. Pemeriksaan frontend memakai npm test, npm run check, npm run lint dan npm run build. Jalankan cargo test --manifest-path src-tauri/Cargo.toml dan cargo fmt --manifest-path src-tauri/Cargo.toml --check untuk Rust. npm run tauri build menghasilkan paket Windows yang memerlukan WebView2 yang sudah terpasang. Pertahankan package-lock.json dan src-tauri/Cargo.lock.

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

## Baseline Windows Phase 02

Build rilis x64 dengan tauri/custom-protocol dan aset Vite tertanam. Jalankan npm run verify untuk build frontend dan pemeriksaan kedua stack. Gunakan npm run tauri build -- --no-bundle untuk binary saja. Jalankan scripts/measure-windows.ps1 dengan PowerShell 7.4+ di root untuk pengukuran. Profil WebView2 sementara membatasi jaringan eksternal. Ini simulasi offline tingkat WebView, tanpa mengubah jaringan Windows.

Satu pengukuran lokal pada build awal 7.328.768 byte menunjukkan jendela terbuka 126 ms dan kontrol Quick Add terdeteksi 1.449 ms. Setelah 10 detik, private memory tujuh proses 127,9 MiB menjadi 132,5 MiB selama 30 detik idle, CPU 0,189% dari delapan prosesor logis. Bandingkan hasil akhir dengan metode sama. Belum ada ambang numerik yang ditetapkan pengguna. UI Automation tidak melaporkan fokus keyboard ketika diperiksa segera setelah SetFocus, maka pengujian keyboard dilakukan terpisah.

## Pengukuran dan distribusi Phase 10

Build produksi final (`npm run tauri build`) menghasilkan binary x64 `src-tauri/target/release/nextup.exe` (10.436.608 byte) dan installer NSIS `src-tauri/target/release/bundle/nsis/NextUp_0.1.0_x64-setup.exe` (2.622.832 byte; 2,50 MiB, `currentUser`, `webviewInstallMode: skip`).

| Metrik (metode `scripts/measure-windows.ps1`) | Baseline Phase 02 | Final Phase 10 |
| --- | --- | --- |
| Ukuran binary `nextup.exe` | 7.328.768 byte | 10.436.608 byte |
| Jendela terbuka | 126 ms | 166 ms |
| Kontrol `Quick Add` siap | 1.449 ms | 1.585 ms |
| Private memory (7 proses, 10 dtk → 40 dtk idle) | 127,9 → 132,5 MiB | 144,7 → 148,4 MiB |
| CPU idle 30 detik (8 prosesor logis) | 0,189% | 0,676% |

Verifikasi tambahan Phase 10: seluruh 10 halaman navigasi terdeteksi pada profil WebView2 offline, uji kontras otomatis lulus 14/14 pasangan warna (teks 7,63:1–17,80:1 ≥ 4,5:1; border kontrol 4,31:1–4,76:1 ≥ 3,0:1), dan smoke test profil terisolasi (`smoke` feature) mengonfirmasi persistensi tugas Unicode lintas restart, auto-backup terjadwal pertama, serta halaman Tasks, Insights dan Settings. Instalasi/pembaruan interaktif NSIS, tray/widget/sleep langsung dan peluncuran resource nyata dicatat sebagai verifikasi manual pengguna.
