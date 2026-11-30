# Laporan Tahap 2 — Netizen Gakure

## Selesai dan terverifikasi
- Aplikasi Next.js tersambung melalui Supabase SSR (browser/server client dan proxy pembaruan sesi).
- Alur UI daftar, masuk, keluar, dashboard warga, peta petak, pekerjaan, pembangunan, bantuan konstruksi, serta dashboard admin sudah terhubung ke data/RPC Supabase.
- Skema awal dan tahap 2 diterapkan pada project `gumneifxsxzupwveisxt`; seed berisi 1 distrik, 96 petak, 3 profesi, 3 pekerjaan, 2 tipe bangunan, dan 1 pengumuman.
- RLS aktif pada 15 dari 15 tabel publik. Audit izin RPC: fungsi transaksi tidak bisa dipanggil `anon`; `credit_wallet` hanya dapat dipanggil internal; `private.is_staff` hanya bisa dipanggil authenticated; `population_count` memang publik dan hanya mengembalikan agregat.
- Audit lanjutan menemukan izin tabel Data API belum diberikan pada hampir semua tabel. Setelah migrasi `20261130072801_restore_data_api_access.sql` diterapkan, hak baca terverifikasi pada 15 tabel untuk `authenticated` dan 7 tabel publik untuk `anon`, semuanya tetap dilindungi RLS.
- Uji Data API setelah perbaikan: `districts` merespons HTTP 200 dengan 1 baris; `plots` HTTP 200 dengan 96 baris. `announcements` bisa di-insert oleh role authenticated pada tingkat grant tetapi RLS membatasi operasi itu ke admin/presiden; `anon` tidak punya izin insert. Eksekusi langsung fungsi trigger `on_signup` untuk `anon` terverifikasi nonaktif.
- Advisor Supabase masih menampilkan temuan kebijakan berulang, RLS init-plan, foreign-key index, dan `population_count` SECURITY DEFINER publik. `on_signup` sudah dicabut izin eksekusi langsung; temuan performa dan agregat publik belum diubah.
- Peta `/map` diperbarui menjadi layar dunia isometrik 2.5D responsif. Petak, bangunan, konstruksi, populasi, saldo warga, dan pengumuman memakai data Supabase; aksi yang tersedia terhubung ke server action/RPC yang sudah ada. Route peta diperiksa langsung di browser lokal.
- `npm run lint` lulus; `npm run build` lulus. Build menghasilkan route publik `/`, `/login`, `/register`, route dinamis `/dashboard`, `/map`, `/admin`, dan `/auth/callback`.

## Masih memerlukan konfigurasi dan pengujian
- Registrasi/login/logout, pembuatan profil, klaim lahan, pekerjaan dan cooldown, debit pembangunan, bantuan warga, dan pembatasan role admin memerlukan akun nyata yang terdaftar.
- Tidak dibuat akun demo dan tidak dijalankan transaksi uji pada data project aktif. Pengujian lintas akun/serangan RLS belum dieksekusi.
- Pemeriksaan HTTP lokal production: `/`, `/login`, `/register`, `/map` merespons 200; `/dashboard` dan `/admin` tanpa sesi merespons 307 (dialihkan oleh proteksi sesi).
- Tampilan mobile sudah memiliki layout khusus; pemeriksaan manual lintas ukuran desktop/mobile masih perlu dilakukan.

## Konfigurasi manual
- `.env.local` tersedia lokal untuk URL dan publishable key project; tidak dimasukkan ZIP. Tidak ada service-role/secret key di client.
- Di Supabase Auth URL Configuration, set Site URL serta callback `/auth/callback` untuk origin lokal/deploy.
- Setelah akun pendiri dibuat, tetapkan `profiles.role='president'` lewat SQL Editor sesuai langkah README.
- Ketiga migration project aktif dijalankan dari Dashboard SQL Editor, jadi belum tercatat dalam migration history CLI. Jangan jalankan ulang migration di project aktif.

## Belum selesai
- Pemilihan presiden, pembelian GEM, pembayaran nyata, dan pengujian end-to-end tidak termasuk tahap ini.
- Konstruksi membutuhkan waktu satu jam; hanya pemilik dapat menyelesaikan bangunan setelah waktunya tercapai.

## Kendala
- Koneksi Supabase MCP memberikan `permission denied`; pekerjaan database diselesaikan dan diverifikasi lewat Supabase Dashboard SQL Editor.
