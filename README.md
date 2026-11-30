# NETIZEN GAKURE — Dunia Milik Warga
A Digital Nation by Kastriva.

## Teknologi
Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Supabase Auth/Postgres, @supabase/ssr. Versi paket dipin di package.json dan package-lock.json. Node.js 22+.

## Menjalankan
1. Jalankan npm ci.
2. Salin .env.example menjadi .env.local.
3. Isi Supabase URL, publishable key, dan alamat situs lokal.
4. Terapkan SQL migration berurutan di Supabase SQL Editor: skema awal, tahap 2, lalu `supabase/migrations/20261130072801_restore_data_api_access.sql` agar peran Data API memperoleh izin tabel yang diperlukan. RLS tetap membatasi baris yang dapat dibaca.
5. Jalankan supabase/seed.sql untuk distrik awal, profesi, petak, bangunan, dan satu pengumuman awal (aman dijalankan ulang).
6. Jalankan npm run dev, buka http://localhost:3000.

Nilai .env.local tidak masuk Git atau ZIP. Jangan masukkan sb_secret, service_role, password database, atau token Supabase ke variabel NEXT_PUBLIC_*.

## Supabase Auth
Di Authentication → URL Configuration, set Site URL http://localhost:3000; tambahkan http://localhost:3000/auth/callback ke Redirect URLs. Untuk deploy, masukkan origin domain dan callback produksi. Konfirmasi email diatur dari dashboard Supabase.

@supabase/ssr menyimpan sesi di cookies. src/proxy.ts memperbarui sesi dengan auth.getClaims(). Dashboard warga dan admin memverifikasi akun via auth.getUser() di server. Profil dibuat otomatis saat pendaftaran; trigger database memeriksa nama karakter unik.

## Fitur setelah migrasi
- Route `/map` kini menjadi layar dunia isometrik 2.5D yang responsif: petak dan bangunan dibaca dari Supabase, pilihan distrik, kontrol zoom, detail lahan, serta alur klaim/bangun/bantu/selesaikan konstruksi memakai aksi server dan RPC yang tersedia.
- Profil warga, profesi, level/XP, dompet dan riwayat transaksi.
- Peta distrik/petak dari database; klaim lahan awal satu kali melalui RPC atomik.
- Pekerjaan sesuai profesi; RPC mengunci profil, memeriksa cooldown, menambah WGC, dan mencatat ledger/aktivitas dalam transaksi.
- Pembangunan di lahan sendiri memotong WGC dan mencatat ledger secara atomik. Pembangunan awal satu jam; warga dapat memberi satu bantuan per konstruksi, mempercepat lima menit. Pemilik menyelesaikan saat waktunya tiba.
- Dashboard administrasi membatasi daftar warga, aktivitas, dan pengumuman ke role admin/president.

GEM tidak dapat dibeli dan digunakan hanya untuk kosmetik. Tidak ada pembayaran nyata. Hadiah seed awal 12/16/14 WGC dan cooldown 60 menit; ubah seed/migrasi untuk menyesuaikan ekonomi.

## Role admin dan presiden sementara
Role disimpan di profiles.role, bukan user metadata. Warga tidak dapat mengubah kolom itu. Setelah akun founder dibuat, ubah role melalui SQL Editor sebagai project owner:

~~~sql
update public.profiles set role='president'
where id=(select id from auth.users where email='EMAIL_PENDIRI');
~~~

Gunakan email akun founder milik Anda. Untuk admin, pilih role admin. Presiden pertama berstatus sementara; pemilihan belum diaktifkan. Jangan memberi role melalui client.

## Migrasi
Folder migration memuat perubahan skema berurutan timestamp. Pada project gumneifxsxzupwveisxt, ketiga migration sudah diterapkan lewat SQL Editor dan belum tercatat di riwayat Supabase CLI. Jangan jalankan ulang migration pada project aktif. Untuk project baru, jalankan seluruh migration berurutan, lalu seed. Seed aman dijalankan ulang.

## Pemeriksaan
- npm run lint
- npm run build

Tes end-to-end auth, RLS, transaksi, klaim bersamaan, dan admin memerlukan project Supabase aktif dan akun uji. Jalankan tes multi akun di project test terlebih dahulu.

## Deployment Vercel
Tambahkan NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, dan NEXT_PUBLIC_SITE_URL pada Environment Variables Vercel. Konfigurasi URL Auth untuk domain deploy.

## Rumah awal gratis
Setiap warga memiliki satu jatah Rumah Warga gratis. Warga baru memilih petak kosong melalui /map; petak dan rumah diberikan dalam satu transaksi tanpa memotong WGC atau GEM. Warga lama yang sudah memiliki petak awal mendapat rumah di petak tersebut jika belum memiliki bangunan. Migrasi 20261201090000_starter_home_entitlement.sql sudah diterapkan pada project Supabase production gumneifxsxzupwveisxt.
