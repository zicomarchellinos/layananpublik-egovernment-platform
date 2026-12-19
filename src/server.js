'use strict';
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { openDb, hashPassword, verifyPassword } = require('./db');

const STATUSES = ['Diajukan','Verifikasi','Proses','Selesai','Ditolak'];
const SLOTS = ['08.00-09.00','09.00-10.00','10.00-11.00','13.00-14.00','14.00-15.00'];
const DEFAULT_CAPACITY = 5;

function createApp(dbPath) {
  const db = openDb(dbPath || process.env.DB_PATH || path.join(__dirname, '..', 'data', 'layananpublik.db'));
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:");
    next();
  });
  app.use(express.json({ limit: '100kb' }));

  // simple rate limit
  const hits = new Map();
  app.use('/api/', (req, res, next) => {
    const key = req.ip; const now = Date.now();
    const arr = (hits.get(key) || []).filter(t => now - t < 60000);
    arr.push(now); hits.set(key, arr);
    if (arr.length > 300) return res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi nanti.' });
    next();
  });
  const loginHits = new Map();
  function loginRateLimit(req, res, next) {
    const key = req.ip; const now = Date.now();
    const arr = (loginHits.get(key) || []).filter(t => now - t < 60000);
    arr.push(now); loginHits.set(key, arr);
    if (arr.length > 30) return res.status(429).json({ error: 'Terlalu banyak percobaan masuk.' });
    next();
  }

  function parseCookies(req) {
    const out = {};
    for (const part of String(req.headers.cookie || '').split(';')) {
      const i = part.indexOf('='); if (i > 0) out[part.slice(0,i).trim()] = decodeURIComponent(part.slice(i+1).trim());
    }
    return out;
  }
  function currentUser(req) {
    const token = parseCookies(req).lp_session;
    if (!token) return null;
    const row = db.prepare(`SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at > datetime('now')`).get(token);
    return row || null;
  }
  function requireAuth(req, res, next) { const u = currentUser(req); if (!u) return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' }); req.user = u; next(); }
  function requireAdmin(req, res, next) { const u = currentUser(req); if (!u) return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' }); if (u.role !== 'admin') return res.status(403).json({ error: 'Khusus admin.' }); req.user = u; next(); }
  const str = (v, max=500) => typeof v === 'string' ? v.trim().slice(0, max) : '';
  const genNomor = (prefix) => `${prefix}-2026-${String(crypto.randomInt(0, 1000000)).padStart(6,'0')}`;

  app.get('/api/health', (req,res)=>res.json({ ok:true, service:'LayananPublik', disclaimer:'Demo portofolio, bukan situs resmi pemerintah' }));

  // Auth
  app.post('/api/auth/register', loginRateLimit, (req,res)=>{
    const name=str(req.body.name,100), email=str(req.body.email,150).toLowerCase(), password=String(req.body.password||'');
    if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 8) return res.status(400).json({error:'Nama, email valid, dan kata sandi minimal 8 karakter wajib diisi.'});
    try {
      const info = db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)').run(name,email,hashPassword(password),'warga');
      return res.status(201).json({ id:Number(info.lastInsertRowid), name, email, role:'warga' });
    } catch { return res.status(409).json({error:'Email sudah terdaftar.'}); }
  });
  app.post('/api/auth/login', loginRateLimit, (req,res)=>{
    const email=str(req.body.email,150).toLowerCase(), password=String(req.body.password||'');
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (!user || !verifyPassword(password, user.password_hash)) return res.status(401).json({error:'Email atau kata sandi salah.'});
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare(`INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,datetime('now','+7 days'))`).run(token, user.id);
    res.setHeader('Set-Cookie', `lp_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7*24*3600}`);
    res.json({ id:user.id, name:user.name, email:user.email, role:user.role });
  });
  app.post('/api/auth/logout', (req,res)=>{
    const token = parseCookies(req).lp_session;
    if (token) db.prepare('DELETE FROM sessions WHERE token=?').run(token);
    res.setHeader('Set-Cookie','lp_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    res.json({ ok:true });
  });
  app.get('/api/auth/me', (req,res)=>{ const u=currentUser(req); if(!u) return res.status(401).json({error:'Belum masuk.'}); res.json(u); });

  // Layanan + pencarian
  app.get('/api/layanan', (req,res)=>{
    const q = str(req.query.q||'',100).toLowerCase();
    const kategori = str(req.query.kategori||'',100);
    let rows = db.prepare('SELECT * FROM layanan ORDER BY kategori,nama').all();
    if (kategori) rows = rows.filter(r=>r.kategori===kategori);
    if (q) rows = rows.filter(r=>[r.nama,r.nama_en,r.kategori,r.deskripsi].join(' ').toLowerCase().includes(q));
    res.json({ data: rows });
  });
  app.get('/api/layanan/:slug', (req,res)=>{
    const row = db.prepare('SELECT * FROM layanan WHERE slug=?').get(req.params.slug);
    if (!row) return res.status(404).json({error:'Layanan tidak ditemukan.'});
    res.json(row);
  });

  // Pengajuan
  app.post('/api/pengajuan', requireAuth, (req,res)=>{
    const layanan_slug=str(req.body.layanan_slug,80), nama=str(req.body.nama,120), nik=str(req.body.nik,20),
      email=str(req.body.email,150), telepon=str(req.body.telepon,30), keperluan=str(req.body.keperluan,1000);
    if (!db.prepare('SELECT slug FROM layanan WHERE slug=?').get(layanan_slug)) return res.status(400).json({error:'Layanan tidak valid.'});
    if (!nama || !keperluan) return res.status(400).json({error:'Nama dan keperluan wajib diisi.'});
    if (nik && !/^\d{16}$/.test(nik)) return res.status(400).json({error:'NIK harus 16 digit angka (data fiktif untuk demo).'});
    let nomor = genNomor('LP');
    while (db.prepare('SELECT id FROM pengajuan WHERE nomor=?').get(nomor)) nomor = genNomor('LP');
    const info = db.prepare('INSERT INTO pengajuan(nomor,user_id,layanan_slug,nama,nik,email,telepon,keperluan,data_json) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(nomor, req.user.id, layanan_slug, nama, nik||null, email||req.user.email, telepon||null, keperluan, JSON.stringify(req.body.data||{}));
    res.status(201).json({ id:Number(info.lastInsertRowid), nomor, status:'Diajukan', layanan_slug });
  });
  app.get('/api/pengajuan/mine', requireAuth, (req,res)=>{
    res.json({ data: db.prepare(`SELECT p.*, l.nama AS layanan_nama FROM pengajuan p JOIN layanan l ON l.slug=p.layanan_slug WHERE p.user_id=? ORDER BY p.id DESC`).all(req.user.id) });
  });
  // Cek status tanpa login
  app.get('/api/cek-status/:nomor', (req,res)=>{
    const row = db.prepare(`SELECT p.nomor,p.layanan_slug,l.nama AS layanan_nama,p.nama,p.status,p.catatan,p.created_at,p.updated_at FROM pengajuan p JOIN layanan l ON l.slug=p.layanan_slug WHERE p.nomor=?`).get(str(req.params.nomor,30).toUpperCase());
    if (!row) return res.status(404).json({error:'Nomor registrasi tidak ditemukan.'});
    res.json({ ...row, tahapan: STATUSES.slice(0,4), tahap_saat_ini: row.status });
  });

  // Antrian online
  function slotCapacity(layanan_slug, tanggal, slot) {
    const cfg = db.prepare('SELECT kapasitas FROM slot_config WHERE layanan_slug=? AND tanggal=? AND slot=?').get(layanan_slug,tanggal,slot);
    return cfg ? cfg.kapasitas : DEFAULT_CAPACITY;
  }
  app.get('/api/antrian/slot', (req,res)=>{
    const layanan_slug=str(req.query.layanan_slug||'',80), tanggal=str(req.query.tanggal||'',20);
    if (!layanan_slug || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return res.status(400).json({error:'layanan_slug dan tanggal (YYYY-MM-DD) wajib.'});
    const data = SLOTS.map(slot=>{
      const terisi = db.prepare('SELECT COUNT(*) c FROM antrian WHERE layanan_slug=? AND tanggal=? AND slot=?').get(layanan_slug,tanggal,slot).c;
      const kapasitas = slotCapacity(layanan_slug,tanggal,slot);
      return { slot, kapasitas, terisi, sisa: Math.max(0, kapasitas-terisi) };
    });
    res.json({ layanan_slug, tanggal, data });
  });
  app.post('/api/antrian', requireAuth, (req,res)=>{
    const layanan_slug=str(req.body.layanan_slug,80), tanggal=str(req.body.tanggal,20), slot=str(req.body.slot,30), nama=str(req.body.nama,120)||req.user.name;
    if (!db.prepare('SELECT slug FROM layanan WHERE slug=?').get(layanan_slug)) return res.status(400).json({error:'Layanan tidak valid.'});
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !SLOTS.includes(slot)) return res.status(400).json({error:'Tanggal atau slot tidak valid.'});
    const terisi = db.prepare('SELECT COUNT(*) c FROM antrian WHERE layanan_slug=? AND tanggal=? AND slot=?').get(layanan_slug,tanggal,slot).c;
    if (terisi >= slotCapacity(layanan_slug,tanggal,slot)) return res.status(409).json({error:'Slot antrian penuh. Silakan pilih slot lain.'});
    const prefix = layanan_slug.replace(/[^a-z]/gi,'').slice(0,3).toUpperCase() || 'LP';
    const nomor_antrian = `${prefix}-${tanggal.replaceAll('-','')}-${String(terisi+1).padStart(3,'0')}`;
    try {
      const info = db.prepare('INSERT INTO antrian(nomor_antrian,user_id,layanan_slug,tanggal,slot,nama) VALUES(?,?,?,?,?,?)').run(nomor_antrian,req.user.id,layanan_slug,tanggal,slot,nama);
      res.status(201).json({ id:Number(info.lastInsertRowid), nomor_antrian, layanan_slug, tanggal, slot, nama });
    } catch { return res.status(409).json({error:'Slot antrian penuh. Silakan pilih slot lain.'}); }
  });
  app.get('/api/antrian/mine', requireAuth, (req,res)=>res.json({ data: db.prepare('SELECT * FROM antrian WHERE user_id=? ORDER BY tanggal,slot').all(req.user.id) }));

  // Pajak kendaraan (cek + bayar simulasi)
  const normNopol = v => str(v,20).toUpperCase().replace(/\s+/g,' ');
  app.post('/api/pajak/cek', (req,res)=>{
    const nopol = normNopol(req.body.nopol);
    if (!nopol) return res.status(400).json({error:'Nomor polisi wajib diisi.'});
    const row = db.prepare('SELECT * FROM pajak_kendaraan WHERE nopol=?').get(nopol);
    if (!row) return res.status(404).json({error:'Data kendaraan tidak ditemukan (demo: coba B 1234 ARK).'});
    res.json({ ...row, total: row.pokok + row.denda });
  });
  app.post('/api/pajak/bayar', requireAuth, (req,res)=>{
    const nopol = normNopol(req.body.nopol);
    const row = db.prepare('SELECT * FROM pajak_kendaraan WHERE nopol=?').get(nopol);
    if (!row) return res.status(404).json({error:'Data kendaraan tidak ditemukan.'});
    if (row.status === 'Lunas') return res.status(409).json({error:'Pajak kendaraan ini sudah lunas.'});
    db.prepare(`UPDATE pajak_kendaraan SET status='Lunas', denda=0 WHERE nopol=?`).run(nopol);
    res.json({ ok:true, nopol, total_dibayar: row.pokok + row.denda, status:'Lunas', kode_bayar: genNomor('BAYAR'), catatan:'Pembayaran simulasi demo, bukan transaksi resmi.' });
  });

  // Bantuan sosial
  app.post('/api/bansos/cek', (req,res)=>{
    const nik = str(req.body.nik,20);
    if (!/^\d{16}$/.test(nik)) return res.status(400).json({error:'NIK harus 16 digit angka.'});
    const row = db.prepare('SELECT nama,program,status,periode FROM bansos WHERE nik=?').get(nik);
    if (!row) return res.json({ terdaftar:false, pesan:'NIK tidak ditemukan dalam data penerima demo. Anda dapat mendaftar usulan melalui layanan Bantuan Sosial.' });
    res.json({ terdaftar:true, ...row });
  });
  app.post('/api/bansos/daftar', requireAuth, (req,res)=>{
    req.body.layanan_slug = 'bantuan-sosial';
    const nama=str(req.body.nama,120), nik=str(req.body.nik,20), keperluan=str(req.body.keperluan,1000)||'Pendaftaran usulan bantuan sosial';
    if (!nama || !/^\d{16}$/.test(nik)) return res.status(400).json({error:'Nama dan NIK 16 digit wajib diisi.'});
    let nomor = genNomor('LP');
    while (db.prepare('SELECT id FROM pengajuan WHERE nomor=?').get(nomor)) nomor = genNomor('LP');
    db.prepare('INSERT INTO pengajuan(nomor,user_id,layanan_slug,nama,nik,email,keperluan) VALUES(?,?,?,?,?,?,?)').run(nomor,req.user.id,'bantuan-sosial',nama,nik,req.user.email,keperluan);
    res.status(201).json({ nomor, status:'Diajukan' });
  });

  // Pengaduan (shortcut ke pengajuan)
  app.post('/api/pengaduan', requireAuth, (req,res)=>{
    const nama=str(req.body.nama,120)||req.user.name, keperluan=str(req.body.isi||req.body.keperluan,1500);
    if (!keperluan) return res.status(400).json({error:'Isi pengaduan wajib diisi.'});
    let nomor = genNomor('LP');
    while (db.prepare('SELECT id FROM pengajuan WHERE nomor=?').get(nomor)) nomor = genNomor('LP');
    db.prepare('INSERT INTO pengajuan(nomor,user_id,layanan_slug,nama,email,keperluan) VALUES(?,?,?,?,?,?)').run(nomor,req.user.id,'pengaduan-masyarakat',nama,req.user.email,keperluan);
    res.status(201).json({ nomor, status:'Diajukan' });
  });

  // Berita, jadwal, transparansi, faq, statistik, ppid, kontak
  app.get('/api/berita', (req,res)=>res.json({ data: db.prepare('SELECT * FROM berita ORDER BY tanggal DESC,id DESC').all() }));
  app.get('/api/berita/:id', (req,res)=>{ const r=db.prepare('SELECT * FROM berita WHERE id=?').get(Number(req.params.id)); if(!r) return res.status(404).json({error:'Berita tidak ditemukan.'}); res.json(r); });
  app.get('/api/jadwal-keliling', (req,res)=>res.json({ data: db.prepare('SELECT * FROM jadwal_keliling ORDER BY tanggal').all() }));
  app.get('/api/transparansi', (req,res)=>{
    const data = db.prepare('SELECT * FROM apbd ORDER BY anggaran DESC').all();
    res.json({ tahun:2026, mata_uang:'IDR', total_anggaran: data.reduce((s,r)=>s+r.anggaran,0), total_realisasi: data.reduce((s,r)=>s+r.realisasi,0), data });
  });
  app.get('/api/faq', (req,res)=>res.json({ data: [
    { q:'Apakah portal ini situs resmi pemerintah?', a:'Tidak. Ini demo portofolio fiktif Pemerintah Kota Arunika dan bukan situs resmi pemerintah.' },
    { q:'Bagaimana cara mengecek status pengajuan?', a:'Gunakan menu Cek Status dan masukkan nomor registrasi LP-2026-XXXXXX tanpa perlu masuk.' },
    { q:'Apakah layanan KTP-el dan KK berbayar?', a:'Dalam demo ini ditampilkan gratis sesuai ketentuan administrasi kependudukan pada umumnya.' },
    { q:'Bagaimana mengambil nomor antrian?', a:'Masuk sebagai warga, pilih layanan, tanggal, dan slot jam pada menu Antrian Online.' },
    { q:'Ke mana mengajukan permohonan informasi publik?', a:'Melalui formulir PPID pada portal ini (simulasi demo).' },
  ]}));
  app.get('/api/kontak', (req,res)=>res.json({
    instansi:'Dinas Komunikasi dan Informatika Kota Arunika',
    alamat:'Jl. Merdeka Arunika No. 1, Arunika Pusat, Kota Arunika (alamat fiktif)',
    telepon:'(021) 000-0000', call_center:'112', email:'diskominfo@arunika.example.go.id',
    jam_layanan:'Senin–Jumat 08.00–15.30 WIB (istirahat 12.00–13.00 WIB)',
  }));
  app.get('/api/statistik', (req,res)=>{
    const byStatus = db.prepare('SELECT status, COUNT(*) c FROM pengajuan GROUP BY status').all();
    const byLayanan = db.prepare('SELECT layanan_slug, COUNT(*) c FROM pengajuan GROUP BY layanan_slug ORDER BY c DESC').all();
    res.json({
      total_layanan: db.prepare('SELECT COUNT(*) c FROM layanan').get().c,
      total_pengajuan: db.prepare('SELECT COUNT(*) c FROM pengajuan').get().c,
      total_antrian: db.prepare('SELECT COUNT(*) c FROM antrian').get().c,
      total_berita: db.prepare('SELECT COUNT(*) c FROM berita').get().c,
      pengajuan_per_status: byStatus, pengajuan_per_layanan: byLayanan,
    });
  });
  app.post('/api/ppid', (req,res)=>{
    const nama=str(req.body.nama,120), email=str(req.body.email,150), informasi=str(req.body.informasi,1000), tujuan=str(req.body.tujuan,1000);
    if (!nama || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !informasi) return res.status(400).json({error:'Nama, email valid, dan informasi yang diminta wajib diisi.'});
    const nomor = genNomor('PPID');
    db.prepare('INSERT INTO ppid(nomor,nama,email,informasi,tujuan) VALUES(?,?,?,?,?)').run(nomor,nama,email,informasi,tujuan);
    res.status(201).json({ nomor, status:'Diajukan' });
  });

  // Admin
  app.get('/api/admin/permohonan', requireAdmin, (req,res)=>{
    const status = str(req.query.status||'',30);
    let rows = db.prepare(`SELECT p.*, l.nama AS layanan_nama FROM pengajuan p JOIN layanan l ON l.slug=p.layanan_slug ORDER BY p.id DESC`).all();
    if (status) rows = rows.filter(r=>r.status===status);
    res.json({ data: rows });
  });
  app.patch('/api/admin/permohonan/:id', requireAdmin, (req,res)=>{
    const status=str(req.body.status,30), catatan=str(req.body.catatan,1000);
    if (!STATUSES.includes(status)) return res.status(400).json({error:`Status harus salah satu: ${STATUSES.join(', ')}`});
    const info = db.prepare(`UPDATE pengajuan SET status=?, catatan=?, updated_at=datetime('now') WHERE id=?`).run(status,catatan,Number(req.params.id));
    if (!info.changes) return res.status(404).json({error:'Permohonan tidak ditemukan.'});
    res.json(db.prepare('SELECT * FROM pengajuan WHERE id=?').get(Number(req.params.id)));
  });
  app.post('/api/admin/berita', requireAdmin, (req,res)=>{
    const judul=str(req.body.judul,200), ringkasan=str(req.body.ringkasan,500), isi=str(req.body.isi,5000), kategori=str(req.body.kategori,80)||'Berita';
    if (!judul || !isi) return res.status(400).json({error:'Judul dan isi berita wajib diisi.'});
    const info = db.prepare('INSERT INTO berita(judul,judul_en,kategori,ringkasan,isi) VALUES(?,?,?,?,?)').run(judul,str(req.body.judul_en,200),kategori,ringkasan,isi);
    res.status(201).json(db.prepare('SELECT * FROM berita WHERE id=?').get(Number(info.lastInsertRowid)));
  });
  app.delete('/api/admin/berita/:id', requireAdmin, (req,res)=>{
    const info = db.prepare('DELETE FROM berita WHERE id=?').run(Number(req.params.id));
    if (!info.changes) return res.status(404).json({error:'Berita tidak ditemukan.'});
    res.json({ ok:true });
  });
  app.post('/api/admin/slot-antrian', requireAdmin, (req,res)=>{
    const layanan_slug=str(req.body.layanan_slug,80), tanggal=str(req.body.tanggal,20), slot=str(req.body.slot,30), kapasitas=Number(req.body.kapasitas);
    if (!db.prepare('SELECT slug FROM layanan WHERE slug=?').get(layanan_slug) || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !SLOTS.includes(slot) || !Number.isInteger(kapasitas) || kapasitas < 0 || kapasitas > 500)
      return res.status(400).json({error:'Data slot tidak valid.'});
    db.prepare('INSERT INTO slot_config(layanan_slug,tanggal,slot,kapasitas) VALUES(?,?,?,?) ON CONFLICT(layanan_slug,tanggal,slot) DO UPDATE SET kapasitas=excluded.kapasitas').run(layanan_slug,tanggal,slot,kapasitas);
    res.status(201).json({ layanan_slug, tanggal, slot, kapasitas });
  });
  app.get('/api/admin/statistik', requireAdmin, (req,res)=>{
    res.json({
      total_pengajuan: db.prepare('SELECT COUNT(*) c FROM pengajuan').get().c,
      total_antrian: db.prepare('SELECT COUNT(*) c FROM antrian').get().c,
      total_ppid: db.prepare('SELECT COUNT(*) c FROM ppid').get().c,
      pengajuan_per_status: db.prepare('SELECT status, COUNT(*) c FROM pengajuan GROUP BY status').all(),
      pengajuan_per_layanan: db.prepare('SELECT layanan_slug, COUNT(*) c FROM pengajuan GROUP BY layanan_slug ORDER BY c DESC').all(),
    });
  });
  app.get('/api/admin/ppid', requireAdmin, (req,res)=>res.json({ data: db.prepare('SELECT * FROM ppid ORDER BY id DESC').all() }));

  app.use('/api/', (req,res)=>res.status(404).json({error:'Endpoint tidak ditemukan.'}));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.get('*', (req,res)=>res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));
  app.use((err,req,res,next)=>{ console.error(err); res.status(500).json({error:'Terjadi kesalahan pada server.'}); });
  app.locals.db = db;
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port, ()=>console.log(`LayananPublik demo berjalan di http://localhost:${port} — Demo portofolio, bukan situs resmi pemerintah`));
}
module.exports = { createApp, STATUSES, SLOTS };
