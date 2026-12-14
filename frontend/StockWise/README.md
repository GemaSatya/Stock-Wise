# StockWise frontend

Frontend StockWise dibangun dengan React, TypeScript, dan Vite. Jalankan dari
folder ini. Jalankan backend API pada port `8080` terlebih dahulu; Vite
meneruskan request `/api` ke backend selama development.

```bash
npm install
npm run dev
```

## Struktur

- `src/app/router.tsx` — konfigurasi route.
- `src/layouts/` — layout autentikasi dan dashboard.
- `src/pages/` — tampilan halaman StockWise.
- `src/lib/` — helper format bersama.

## Halaman

| Route | Halaman |
| --- | --- |
| `/login` | Login |
| `/dashboard` | Dashboard |
| `/products` | Produk |
| `/inventory` | Inventaris |
| `/sales` | Kasir / POS |
| `/sales/history` | Riwayat penjualan |
| `/sales/:id` | Detail transaksi |
| `/settings/users` | Kelola staff |

Route `/` membuka halaman login. Jika database belum memiliki pengguna, halaman
ini menawarkan pembuatan Owner pertama satu kali. Login dan pembuatan akun
menggunakan API backend serta cookie sesi. Owner dapat menambahkan akun Staff
dari halaman `/settings/users`. Halaman `/products` memakai API untuk daftar,
pencarian, filter, pagination, tambah/edit, dan arsip produk; halaman fitur lain
masih berupa pratinjau statis.

Route aplikasi memeriksa sesi melalui `/api/v1/auth/me`. Pengunjung tanpa sesi
diarahkan ke login; setelah berhasil login, mereka kembali ke halaman yang
diminta atau ke `/dashboard` jika tidak ada tujuan sebelumnya.

Periksa perubahan dengan `npm run lint` dan `npm run build`.
