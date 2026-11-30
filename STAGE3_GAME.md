# Netizen Gakure — Tahap 3

## Arsitektur dunia

Halaman /map tetap mengambil districts, plots, buildings, constructions, profile, profession, announcements, dan wallet dari Supabase. WorldMap mempertahankan HUD negara serta action/RPC Tahap 2. IsometricGame menjadi batas client untuk Phaser 3; modul Phaser dimuat dinamis setelah komponen dipasang di browser, sehingga window/document tidak diakses saat SSR.

Koordinat grid plots diproyeksikan menjadi lantai isometrik. Lookup bangunan menggunakan indeks petak sekali bangun (linear), dan posisi papan dipilih dari petak yang tersedia sehingga distrik jarang tidak memerlukan alokasi array sebesar seluruh kotak bounding. Bangunan aktif digambar di atas petak, konstruksi berjalan memakai perancah, dan titik petak tetap dapat dipilih melalui canvas. Posisi gerak hanya berada di memori browser. Klaim lahan, konstruksi, pekerjaan, dan saldo tetap melewati action/RPC server yang lama.

## Kontrol

- Desktop: WASD/tombol panah berjalan; E membuka detail petak terdekat; Esc membuka menu.
- Mobile: joystick virtual kiri bawah; tombol interaksi kanan bawah; menu dan zoom kanan atas.
- Kamera mengikuti karakter dan zoom memiliki batas. Gerak dinormalisasi, menggunakan delta waktu, dibatasi pada tepi peta, serta memeriksa tabrakan dengan rumah, pohon, dan batu.
- Warga dengan lahan klaim mulai di petaknya. Penjelajah tanpa lahan mulai di bagian tengah map.

## Multiplayer dan keamanan

Fondasi klien P1 sudah dibuat: sesi Auth bergabung ke kanal privat per distrik, Presence mengumumkan sesi online, Broadcast mengirim posisi yang berubah maksimal sekitar 8 kali per detik, pemain remote diinterpolasi, sesi yang hilang dibuang, dan supabase-js menangani percobaan koneksi ulang. Klien hanya mengirim posisi, arah, serta kunci sesi acak; tidak mengirim user ID, nama karakter, token, atau data dompet. Karakter remote sementara dilabeli “Warga online”.

Posisi realtime tidak ditulis ke PostgreSQL. Posisi hanyalah informasi visual, bukan dasar transaksi. Payload klien dan posisi pemain dapat dimanipulasi; identitas karakter tidak ditampilkan sebagai identitas akun karena Supabase Broadcast/Presence tidak menyediakan bukti identitas pengirim yang dapat dipakai klien untuk memverifikasi klaim nama dari payload. Kanal private memakai extension Presence/Broadcast dan topik district:<uuid>. Kebijakan review ada di supabase/stage3_realtime_review.sql; file itu bukan migration aktif. Terapkan hanya setelah uji pada project Supabase pengembangan dan pastikan private-channel authorization aktif.

## Data dan migration

P0 tidak membuat tabel atau migration. Scene menggunakan petak dan bangunan yang sudah dibaca halaman /map. Papan pengumuman di dunia membuka isi announcement yang sudah dibaca halaman /map; tidak ada query baru. Tidak ada perubahan database produksi. Migration Tahap 3: belum ada. Kebijakan SQL yang disiapkan hanya review draft, bukan file migration.

## Aset dan audio

Karakter, rumah, pohon, batu, jalan, sungai, dan pegunungan saat ini digambar secara prosedural sebagai visual placeholder orisinal Phaser Graphics. Karakter memiliki tampilan empat arah dengan pose idle dan dua frame langkah yang dianimasikan; ini belum memakai sprite sheet final. Tidak memakai aset franchise. Sprite sheet/atlas final dan audio berlisensi belum tersedia. Sprite bisa menggantikan generator di createCharacter; lingkungan dapat diganti melalui drawDecorations dan drawHouses. Fondasi audio sintetis menyediakan ambience angin, kicau burung berkala, suara langkah, suara aliran sungai yang menguat saat pemain mendekati tepi selatan, serta nada singkat saat suara pertama kali diaktifkan dan saat berinteraksi. Audio hanya berjalan setelah tombol disentuh, dapat dimute dan diatur volumenya, dan AudioContext ditutup saat komponen dilepas. Rekaman audio berlisensi belum tersedia.

## Cara menjalankan dan mengembangkan

Jalankan npm install, siapkan environment Supabase seperti pada README, lalu npm run dev. Scene utama berada di src/components/IsometricGame.tsx; integrasi data, HUD, dan panel aksi ada di src/components/WorldMap.tsx dan src/app/map/page.tsx. Phaser terkunci ke 3.90.0.

## Status tahap ini

- Selesai: audit arsitektur; branch fitur; interaksi papan pengumuman yang membaca data announcement halaman /map; kontrol ambience sintetis dengan mute dan slider volume; Phaser browser-only; grid isometrik dari data Supabase; karakter orisinal empat arah dengan pose idle dan animasi langkah; gerak empat arah; kamera mengikuti; kontrol zoom; collision bangunan/pohon/batu dan batas map; klik petak; aksi E; kontrol mobile; fondasi Presence/Broadcast per distrik; gerak remote berinterpolasi; dokumentasi.
- Diverifikasi: npm run lint lulus; npm run build lulus; git diff --check lulus; halaman /map diuji pada desktop dan viewport 390×844; gerak panah, kamera, kontrol mobile, dan panel petak terlihat bekerja.
- Belum diuji terpisah: setiap batas collision dan setiap breakpoint/browser. Tidak ada akun baru dibuat dan tidak ada transaksi dilakukan saat verifikasi.
- Belum diuji: Realtime dua akun, RLS kanal privat, reconnect pada gangguan jaringan, serta sinkronisasi remote end-to-end. Akses project Supabase pengembangan belum tersedia di sesi ini; kebijakan database belum diterapkan. Identitas nama karakter remote masih memerlukan rancangan server-authoritative yang aman.
- Belum dikerjakan: nama karakter remote terpercaya, interaksi profil pemain remote, aset sprite final, rekaman audio berlisensi, profiling FPS pada perangkat Android, review visual lintas rasio desktop, dan batas kapasitas distrik maksimum belum dilakukan.
- Database: tidak ada migration atau perubahan Supabase produksi.
- Deploy: tidak didorong ke main dan tidak dideploy ke produksi. Perubahan berada di branch fitur sampai review tahap berikutnya.

Jangan nyatakan multiplayer atau seluruh Tahap 3 selesai sampai P1/P2 diuji, termasuk dua akun dan otorisasi realtime.
