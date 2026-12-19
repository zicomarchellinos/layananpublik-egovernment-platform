'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const calc = crypto.scryptSync(pw, salt, 64);
  const orig = Buffer.from(hash, 'hex');
  return calc.length === orig.length && crypto.timingSafeEqual(calc, orig);
}

const LAYANAN = [
  ['ktp-el','KTP-el','Electronic ID Card','Kependudukan','Pembuatan, perpanjangan, dan penggantian Kartu Tanda Penduduk elektronik bagi warga berusia 17 tahun ke atas.','Kartu Keluarga, surat pengantar RT/RW, pas foto, akta kelahiran (untuk perekaman baru)','Gratis','3 hari kerja','Isi formulir → Verifikasi berkas → Perekaman foto & sidik jari → Pencetakan → Pengambilan di kecamatan'],
  ['kartu-keluarga','Kartu Keluarga','Family Card','Kependudukan','Pembuatan KK baru, penambahan anggota keluarga, dan perubahan data Kartu Keluarga.','KK lama, akta kelahiran anggota baru, buku nikah/akta cerai (bila relevan), surat pindah (bila ada)','Gratis','3 hari kerja','Isi formulir → Verifikasi → Penerbitan KK baru → Pengambilan / unduh digital'],
  ['akta-kelahiran','Akta Kelahiran','Birth Certificate','Kependudukan','Pencatatan kelahiran dan penerbitan akta kelahiran anak.','Surat keterangan lahir dari RS/bidan, KK, KTP-el kedua orang tua, buku nikah','Gratis','2 hari kerja','Isi formulir → Verifikasi → Pencatatan register → Penerbitan akta'],
  ['sim','SIM','Driving Licence','Perizinan & Lalu Lintas','Pembuatan dan perpanjangan Surat Izin Mengemudi golongan A dan C (simulasi demo).','KTP-el, surat keterangan sehat, pas foto, SIM lama (perpanjangan)','Rp100.000–Rp120.000 (simulasi)','1 hari kerja','Isi formulir → Tes kesehatan → Tes teori & praktik → Foto → Penerbitan SIM'],
  ['paspor','Paspor','Passport','Keimigrasian','Permohonan paspor baru dan penggantian paspor (simulasi demo, bukan layanan imigrasi resmi).','KTP-el, KK, akta kelahiran/ijazah/buku nikah, paspor lama (penggantian)','Rp350.000 (simulasi)','4 hari kerja','Isi formulir → Wawancara & foto biometrik → Pembayaran simulasi → Pengambilan paspor'],
  ['npwp','NPWP','Tax ID Number','Perpajakan','Pendaftaran Nomor Pokok Wajib Pajak bagi orang pribadi dan badan usaha.','KTP-el, KK, surat keterangan usaha (bila ada)','Gratis','1 hari kerja','Isi formulir → Verifikasi data → Penerbitan NPWP digital'],
  ['bpjs-kesehatan','BPJS Kesehatan','Health Insurance (BPJS)','Kesehatan & Sosial','Pendaftaran peserta, perubahan data, dan perubahan fasilitas kesehatan tingkat pertama.','KTP-el, KK, buku tabungan, pas foto','Iuran sesuai kelas (simulasi)','2 hari kerja','Isi formulir → Verifikasi → Aktivasi kepesertaan → Kartu digital'],
  ['perizinan-usaha-nib','Perizinan Usaha (NIB)','Business Licence (NIB)','Perizinan & Usaha','Penerbitan Nomor Induk Berusaha untuk pelaku usaha mikro, kecil, dan menengah.','KTP-el, NPWP, data usaha (nama, alamat, KBLI, modal)','Gratis','1 hari kerja','Isi formulir → Verifikasi KBLI & risiko → Penerbitan NIB'],
  ['pbg','Persetujuan Bangunan Gedung (PBG)','Building Approval (PBG)','Perizinan & Usaha','Persetujuan teknis pembangunan gedung baru dan perubahan bangunan.','KTP-el, sertifikat tanah, gambar teknis, perhitungan struktur, persetujuan lingkungan','Retribusi sesuai luas (simulasi)','14 hari kerja','Isi formulir → Pemeriksaan teknis → Perhitungan retribusi → Penerbitan PBG'],
  ['pajak-kendaraan','Pajak Kendaraan','Vehicle Tax','Perpajakan','Cek tagihan dan pembayaran simulasi Pajak Kendaraan Bermotor tahunan.','Nomor polisi, NIK pemilik, nomor rangka (5 digit terakhir)','Sesuai tagihan (simulasi)','Instan (simulasi)','Cek nomor polisi → Lihat tagihan → Bayar simulasi → Bukti bayar digital'],
  ['bantuan-sosial','Bantuan Sosial','Social Assistance','Kesehatan & Sosial','Pengecekan penerima dan pendaftaran usulan Bantuan Sosial daerah.','KTP-el, KK, surat keterangan tidak mampu (bila ada)','Gratis','7 hari kerja','Cek status → Daftar usulan → Verifikasi lapangan → Penetapan penerima'],
  ['pengaduan-masyarakat','Pengaduan Masyarakat','Public Complaint','Pengaduan','Penyampaian laporan dan pengaduan layanan publik Kota Arunika.','KTP-el (opsional), uraian laporan, lokasi kejadian, foto pendukung (opsional)','Gratis','3 hari kerja untuk tindak lanjut awal','Isi laporan → Verifikasi → Disposisi ke dinas terkait → Tindak lanjut & jawaban'],
];

function openDb(dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'warga', created_at TEXT DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS layanan(id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, nama TEXT, nama_en TEXT, kategori TEXT, deskripsi TEXT, syarat TEXT, biaya TEXT, estimasi TEXT, alur TEXT);
  CREATE TABLE IF NOT EXISTS pengajuan(id INTEGER PRIMARY KEY, nomor TEXT UNIQUE NOT NULL, user_id INTEGER REFERENCES users(id), layanan_slug TEXT NOT NULL, nama TEXT NOT NULL, nik TEXT, email TEXT, telepon TEXT, keperluan TEXT, data_json TEXT, status TEXT NOT NULL DEFAULT 'Diajukan', catatan TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS antrian(id INTEGER PRIMARY KEY, nomor_antrian TEXT UNIQUE NOT NULL, user_id INTEGER REFERENCES users(id), layanan_slug TEXT NOT NULL, tanggal TEXT NOT NULL, slot TEXT NOT NULL, nama TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS slot_config(id INTEGER PRIMARY KEY, layanan_slug TEXT NOT NULL, tanggal TEXT NOT NULL, slot TEXT NOT NULL, kapasitas INTEGER NOT NULL DEFAULT 5, UNIQUE(layanan_slug,tanggal,slot));
  CREATE TABLE IF NOT EXISTS berita(id INTEGER PRIMARY KEY, judul TEXT NOT NULL, judul_en TEXT, kategori TEXT, ringkasan TEXT, isi TEXT, tanggal TEXT DEFAULT (date('now')));
  CREATE TABLE IF NOT EXISTS jadwal_keliling(id INTEGER PRIMARY KEY, tanggal TEXT, lokasi TEXT, kecamatan TEXT, layanan TEXT, jam TEXT);
  CREATE TABLE IF NOT EXISTS ppid(id INTEGER PRIMARY KEY, nomor TEXT UNIQUE, nama TEXT, email TEXT, informasi TEXT, tujuan TEXT, status TEXT DEFAULT 'Diajukan', created_at TEXT DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS pajak_kendaraan(id INTEGER PRIMARY KEY, nopol TEXT UNIQUE, nama TEXT, kendaraan TEXT, tahun INTEGER, pokok INTEGER, denda INTEGER DEFAULT 0, jatuh_tempo TEXT, status TEXT DEFAULT 'Belum Bayar');
  CREATE TABLE IF NOT EXISTS bansos(id INTEGER PRIMARY KEY, nik TEXT UNIQUE, nama TEXT, program TEXT, status TEXT, periode TEXT);
  CREATE TABLE IF NOT EXISTS apbd(id INTEGER PRIMARY KEY, bidang TEXT, anggaran INTEGER, realisasi INTEGER);
  `);
  seed(db);
  return db;
}

function seed(db) {
  const insUser = db.prepare('INSERT OR IGNORE INTO users(name,email,password_hash,role) VALUES(?,?,?,?)');
  insUser.run('Warga Demo','warga@layananpublik.go.id',hashPassword('layanan-demo'),'warga');
  insUser.run('Admin Diskominfo','admin@layananpublik.go.id',hashPassword('layanan-admin'),'admin');

  const insL = db.prepare('INSERT OR IGNORE INTO layanan(slug,nama,nama_en,kategori,deskripsi,syarat,biaya,estimasi,alur) VALUES(?,?,?,?,?,?,?,?,?)');
  for (const l of LAYANAN) insL.run(...l);

  if (!db.prepare('SELECT COUNT(*) c FROM berita').get().c) {
    const b = db.prepare('INSERT INTO berita(judul,judul_en,kategori,ringkasan,isi,tanggal) VALUES(?,?,?,?,?,?)');
    b.run('Layanan Keliling Hadir di 5 Kecamatan','Mobile Services Visit 5 Districts','Pengumuman','Mobil layanan keliling melayani KTP-el, KK, dan akta kelahiran pekan ini.','Pemerintah Kota Arunika melalui Dinas Komunikasi dan Informatika menghadirkan layanan keliling untuk mendekatkan pelayanan administrasi kependudukan kepada warga. Warga cukup membawa dokumen persyaratan asli dan fotokopi.','2026-12-15');
    b.run('Pemeliharaan Sistem Portal Akhir Pekan','Portal Maintenance This Weekend','Pengumuman','Portal menjalani pemeliharaan terjadwal Sabtu 23.00–01.00 WIB.','Selama pemeliharaan, pengajuan daring tetap dapat disimpan dan akan diproses pada hari kerja berikutnya. Layanan darurat tetap tersedia melalui call center 112.','2026-12-12');
    b.run('APBD Kota Arunika 2026 Dipublikasikan','Arunika City Budget 2026 Published','Transparansi','Ringkasan APBD 2026 kini dapat dilihat pada menu Transparansi.','Publikasi APBD merupakan wujud keterbukaan informasi publik. Warga dapat mengajukan permohonan informasi lebih rinci melalui layanan PPID.','2026-12-08');
    b.run('Antrian Online Kini Tersedia untuk Semua Layanan','Online Queue Now Available for All Services','Berita','Ambil nomor antrian dari rumah untuk mengurangi waktu tunggu.','Fitur antrian online memungkinkan warga memilih layanan, tanggal, dan slot jam kedatangan. Nomor antrian ditampilkan pada loket sesuai jadwal.','2026-12-05');
  }
  if (!db.prepare('SELECT COUNT(*) c FROM jadwal_keliling').get().c) {
    const j = db.prepare('INSERT INTO jadwal_keliling(tanggal,lokasi,kecamatan,layanan,jam) VALUES(?,?,?,?,?)');
    j.run('2026-12-21','Balai Warga Sukamaju','Arunika Utara','KTP-el, KK, Akta Kelahiran','08.00–14.00 WIB');
    j.run('2026-12-22','Lapangan Merdeka Arunika','Arunika Pusat','KTP-el, BPJS Kesehatan, Pengaduan','08.00–14.00 WIB');
    j.run('2026-12-23','Pasar Tradisional Cendana','Arunika Selatan','Perizinan Usaha (NIB), NPWP','08.00–12.00 WIB');
    j.run('2026-12-28','Kantor Kelurahan Tanjungrejo','Arunika Barat','KTP-el, KK, Bantuan Sosial','08.00–14.00 WIB');
    j.run('2026-12-29','Gedung Serbaguna Wirasaba','Arunika Timur','Semua layanan administrasi','08.00–15.00 WIB');
  }
  if (!db.prepare('SELECT COUNT(*) c FROM pajak_kendaraan').get().c) {
    const p = db.prepare('INSERT INTO pajak_kendaraan(nopol,nama,kendaraan,tahun,pokok,denda,jatuh_tempo,status) VALUES(?,?,?,?,?,?,?,?)');
    p.run('B 1234 ARK','Warga Demo','Sepeda motor fiktif 150cc',2022,285000,0,'2027-01-15','Belum Bayar');
    p.run('B 5678 ARK','Contoh Pemilik','Mobil fiktif 1500cc',2021,1850000,92500,'2026-11-30','Belum Bayar');
    p.run('B 9012 ARK','Contoh Pemilik Dua','Sepeda motor fiktif 125cc',2023,240000,0,'2026-09-10','Lunas');
  }
  if (!db.prepare('SELECT COUNT(*) c FROM bansos').get().c) {
    const s = db.prepare('INSERT INTO bansos(nik,nama,program,status,periode) VALUES(?,?,?,?,?)');
    s.run('3201000000000001','Warga Demo','Bantuan Pangan Daerah','Terdaftar sebagai penerima','Desember 2026');
    s.run('3201000000000002','Contoh Warga','Bantuan Tunai Daerah','Dalam verifikasi','Desember 2026');
  }
  if (!db.prepare('SELECT COUNT(*) c FROM apbd').get().c) {
    const a = db.prepare('INSERT INTO apbd(bidang,anggaran,realisasi) VALUES(?,?,?)');
    a.run('Pendidikan',850000000000,612000000000);
    a.run('Kesehatan',620000000000,498000000000);
    a.run('Infrastruktur & PUPR',540000000000,401000000000);
    a.run('Sosial & Bantuan',310000000000,267000000000);
    a.run('Pemerintahan & Layanan Publik',280000000000,203000000000);
    a.run('Lingkungan Hidup',150000000000,98000000000);
  }
  // default slot capacity example (admin can add more); generic fallback handled in server
  const sc = db.prepare('INSERT OR IGNORE INTO slot_config(layanan_slug,tanggal,slot,kapasitas) VALUES(?,?,?,?)');
  sc.run('ktp-el','2026-12-22','08.00-09.00',2);
}

module.exports = { openDb, hashPassword, verifyPassword, LAYANAN };
