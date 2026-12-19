# LayananPublik — Portal E-Government

> ⚠️ **Disclaimer: Demo portofolio, bukan situs resmi pemerintah.** Pemerintah Kota Arunika dan Dinas Komunikasi dan Informatika dalam proyek ini adalah instansi fiktif. Seluruh data bersifat fiktif, pembayaran bersifat simulasi, dan proyek ini tidak terhubung ke sistem pemerintah mana pun. Lambang yang digunakan adalah emblem SVG generik (perisai/bintang), bukan lambang negara.
>
> **Disclaimer (EN): Portfolio demo, not an official government website.** The City of Arunika and its Communications & Informatics Agency are fictional. All data is fictional, payments are simulated, and this project is not connected to any government system. The emblem is a generic SVG shield/star, not a national emblem.

Portal e-government bergaya go.id: utility bar biru gelap, header putih dengan emblem + instansi + pencarian, navigasi biru `#0B3D91`, hero pencarian layanan + statistik cepat, strip aksen merah-putih, breadcrumb, sidebar layanan, footer resmi (alamat/jam/tautan), toolbar ukuran huruf A- A A+, toggle ID|EN, dan responsif.

## Fitur

- **12 layanan** (deskripsi, syarat, biaya, estimasi, alur, formulir pengajuan → nomor registrasi `LP-2026-XXXXXX`, tracking Diajukan → Verifikasi → Proses → Selesai/Ditolak): KTP-el, Kartu Keluarga, Akta Kelahiran, SIM, Paspor, NPWP, BPJS Kesehatan, Perizinan Usaha (NIB), PBG, Pajak Kendaraan (cek + bayar simulasi), Bantuan Sosial (cek penerima + daftar usulan), Pengaduan Masyarakat.
- **Pencarian layanan**, **antrian online** (layanan/tanggal/slot jam dengan kapasitas slot), **cek status tanpa login** via nomor registrasi, **jadwal layanan keliling**, **berita/pengumuman**, **transparansi APBD** (chart bar anggaran vs realisasi), **formulir PPID**, **FAQ**, **kontak**, **statistik layanan**.
- **Admin**: verifikasi permohonan (ubah status + catatan petugas), kelola berita, kelola kapasitas slot antrian, statistik.
- Keamanan: kata sandi scrypt, cookie sesi HttpOnly, validasi input, rate limiting, parameterized queries, security headers.

## Akun Demo

| Peran | Email | Kata sandi |
|---|---|---|
| Warga | `warga@layananpublik.go.id` | `layanan-demo` |
| Admin | `admin@layananpublik.go.id` | `layanan-admin` |

Data demo lain: pajak kendaraan `B 1234 ARK`, NIK bansos fiktif `3201000000000001`.

## Menjalankan

Butuh Node.js ≥ 22.5 (memakai `node:sqlite` bawaan, tanpa native build).

```bash
npm install
npm start          # http://localhost:3000
npm test           # smoke tests
```

Konfigurasi via environment (lihat `.env.example`): `PORT`, `DB_PATH`, `SESSION_SECRET`, `NODE_ENV`. Database SQLite dibuat dan di-seed otomatis pada run pertama.

## REST API

Base URL: `http://localhost:3000`. Autentikasi via cookie sesi HttpOnly `lp_session` dari `POST /api/auth/login`.

| Method | Endpoint | Auth | Keterangan |
|---|---|---|---|
| GET | `/api/health` | – | Status layanan |
| POST | `/api/auth/register` | – | Daftar akun warga `{name,email,password}` |
| POST | `/api/auth/login` | – | Masuk `{email,password}` |
| POST | `/api/auth/logout` | cookie | Keluar |
| GET | `/api/auth/me` | cookie | Pengguna saat ini |
| GET | `/api/layanan?q=&kategori=` | – | Daftar + pencarian layanan |
| GET | `/api/layanan/:slug` | – | Detail layanan |
| POST | `/api/pengajuan` | warga | Ajukan layanan → `{nomor:"LP-2026-XXXXXX",status}` |
| GET | `/api/pengajuan/mine` | warga | Pengajuan saya |
| GET | `/api/cek-status/:nomor` | – | Tracking tanpa login |
| GET | `/api/antrian/slot?layanan_slug=&tanggal=` | – | Ketersediaan slot antrian |
| POST | `/api/antrian` | warga | Ambil nomor antrian (409 bila slot penuh) |
| GET | `/api/antrian/mine` | warga | Antrian saya |
| POST | `/api/pajak/cek` | – | Cek tagihan pajak kendaraan `{nopol}` |
| POST | `/api/pajak/bayar` | warga | Bayar pajak (simulasi) |
| POST | `/api/bansos/cek` | – | Cek penerima bantuan sosial `{nik}` |
| POST | `/api/bansos/daftar` | warga | Daftar usulan bantuan sosial |
| POST | `/api/pengaduan` | warga | Kirim pengaduan masyarakat |
| GET | `/api/berita`, `/api/berita/:id` | – | Berita & pengumuman |
| GET | `/api/jadwal-keliling` | – | Jadwal layanan keliling |
| GET | `/api/transparansi` | – | APBD: anggaran vs realisasi per bidang |
| GET | `/api/faq`, `/api/kontak`, `/api/statistik` | – | FAQ, kontak, statistik publik |
| POST | `/api/ppid` | – | Permohonan informasi publik |
| GET | `/api/admin/permohonan?status=` | admin | Daftar permohonan |
| PATCH | `/api/admin/permohonan/:id` | admin | Ubah `{status,catatan}` (Diajukan/Verifikasi/Proses/Selesai/Ditolak) |
| POST / DELETE | `/api/admin/berita`, `/api/admin/berita/:id` | admin | Kelola berita |
| POST | `/api/admin/slot-antrian` | admin | Atur kapasitas slot antrian |
| GET | `/api/admin/statistik`, `/api/admin/ppid` | admin | Statistik & permohonan PPID |

Contoh:

```bash
curl -c cookies.txt -H 'Content-Type: application/json' \
  -d '{"email":"warga@layananpublik.go.id","password":"layanan-demo"}' \
  http://localhost:3000/api/auth/login

curl -b cookies.txt -H 'Content-Type: application/json' \
  -d '{"layanan_slug":"ktp-el","nama":"Warga Demo","keperluan":"KTP-el baru"}' \
  http://localhost:3000/api/pengajuan

curl http://localhost:3000/api/cek-status/LP-2026-123456
```

## Struktur Proyek

```
layananpublik/
├── package.json
├── .env.example
├── LICENSE
├── README.md
├── src/
│   ├── server.js      # Express API + static SPA
│   └── db.js          # node:sqlite schema + seed fiktif
├── public/
│   ├── index.html     # Kerangka go.id: utility bar, header, nav, footer
│   ├── styles.css
│   └── app.js         # Vanilla SPA (ID|EN, toolbar A-/A/A+)
└── tests/
    └── smoke.test.js  # node:test smoke tests
```

## Tech Stack

Node.js ≥ 22.5 · Express 4 · SQLite (`node:sqlite`) · Vanilla JS SPA (tanpa build step).

## License

MIT — see [LICENSE](LICENSE).

---

# English Summary

**LayananPublik** is a fictional Indonesian e-government portal demo for the (fictional) City of Arunika, styled after go.id portals. **Portfolio demo, not an official government website** — all institutions, people, and data are fictional, payments are simulated, and the emblem is a generic SVG shield/star.

Features: 12 public services (national e-ID, family card, birth certificate, driving licence, passport, tax ID, health insurance, business licence/NIB, building approval/PBG, vehicle tax check & simulated payment, social assistance check & registration, public complaints) with application forms issuing `LP-2026-XXXXXX` registration numbers and status tracking; service search; online queue with slot capacity; public status check without login; mobile service schedule; news; APBD budget-transparency bar charts; PPID information-request form; FAQ; contact; service statistics; admin verification, news and queue-slot management; ID|EN toggle and A-/A/A+ font-size toolbar.

Demo accounts: citizen `warga@layananpublik.go.id` / `layanan-demo`, admin `admin@layananpublik.go.id` / `layanan-admin`.

Run with Node ≥ 22.5: `npm install && npm start` (http://localhost:3000), tests via `npm test`. Stack: Express 4, SQLite via built-in `node:sqlite`, vanilla SPA. Security: scrypt password hashing, HttpOnly session cookies, input validation, rate limiting, parameterized queries, security headers. See the REST API table above. License: MIT.
