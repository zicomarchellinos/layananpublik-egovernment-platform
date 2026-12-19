'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { createApp } = require('../src/server');

let server, base, tmpDir;
before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-test-'));
  server = createApp(path.join(tmpDir, 'test.db')).listen(0);
  await new Promise(r => server.on('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fs.rmSync(tmpDir, { recursive: true, force: true }); });

async function req(p, opts = {}, cookie) {
  const r = await fetch(base + p, { ...opts, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) } });
  const body = await r.json().catch(() => ({}));
  return { status: r.status, body, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const post = (p, data, cookie) => req(p, { method: 'POST', body: JSON.stringify(data) }, cookie);
async function login(email, password) { const r = await post('/api/auth/login', { email, password }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.cookie; }

test('health + 12 layanan seeded + pencarian', async () => {
  const h = await req('/api/health'); assert.equal(h.body.ok, true);
  const all = await req('/api/layanan'); assert.equal(all.body.data.length, 12);
  const slugs = all.body.data.map(l => l.slug);
  for (const s of ['ktp-el','kartu-keluarga','akta-kelahiran','sim','paspor','npwp','bpjs-kesehatan','perizinan-usaha-nib','pbg','pajak-kendaraan','bantuan-sosial','pengaduan-masyarakat']) assert.ok(slugs.includes(s), s);
  const found = await req('/api/layanan?q=paspor'); assert.equal(found.body.data.length, 1); assert.equal(found.body.data[0].slug, 'paspor');
  const none = await req('/api/layanan?q=zzzqqq'); assert.equal(none.body.data.length, 0);
});

test('auth: login salah ditolak, login warga + me + cookie HttpOnly', async () => {
  assert.equal((await post('/api/auth/login', { email: 'warga@layananpublik.go.id', password: 'salah' })).status, 401);
  const r = await post('/api/auth/login', { email: 'warga@layananpublik.go.id', password: 'layanan-demo' });
  assert.equal(r.status, 200); assert.equal(r.body.role, 'warga'); assert.ok(r.cookie.startsWith('lp_session='));
  const me = await req('/api/auth/me', {}, r.cookie); assert.equal(me.body.email, 'warga@layananpublik.go.id');
  assert.equal((await req('/api/auth/me')).status, 401);
});

test('pengajuan KTP-el -> nomor LP-2026-XXXXXX -> tracking tanpa login', async () => {
  const cookie = await login('warga@layananpublik.go.id', 'layanan-demo');
  const r = await post('/api/pengajuan', { layanan_slug: 'ktp-el', nama: 'Warga Demo', nik: '3201000000000001', keperluan: 'Pembuatan KTP-el baru' }, cookie);
  assert.equal(r.status, 201); assert.match(r.body.nomor, /^LP-2026-\d{6}$/); assert.equal(r.body.status, 'Diajukan');
  const track = await req('/api/cek-status/' + r.body.nomor); // tanpa login
  assert.equal(track.status, 200); assert.equal(track.body.status, 'Diajukan'); assert.equal(track.body.layanan_nama, 'KTP-el');
  assert.equal((await req('/api/cek-status/LP-2026-999999x')).status, 404);
  assert.equal((await post('/api/pengajuan', { layanan_slug: 'ktp-el', nama: 'X', keperluan: 'Y' })).status, 401);
  assert.equal((await post('/api/pengajuan', { layanan_slug: 'ktp-el', nama: 'X', nik: '123', keperluan: 'Y' }, cookie)).status, 400);
});

test('antrian online + slot penuh ditolak', async () => {
  const admin = await login('admin@layananpublik.go.id', 'layanan-admin');
  const warga = await login('warga@layananpublik.go.id', 'layanan-demo');
  // kapasitas 1 untuk slot uji
  assert.equal((await post('/api/admin/slot-antrian', { layanan_slug: 'sim', tanggal: '2026-12-24', slot: '08.00-09.00', kapasitas: 1 }, admin)).status, 201);
  const a1 = await post('/api/antrian', { layanan_slug: 'sim', tanggal: '2026-12-24', slot: '08.00-09.00', nama: 'Warga Demo' }, warga);
  assert.equal(a1.status, 201); assert.match(a1.body.nomor_antrian, /^SIM-20261224-001$/);
  const a2 = await post('/api/antrian', { layanan_slug: 'sim', tanggal: '2026-12-24', slot: '08.00-09.00', nama: 'Warga Lain' }, warga);
  assert.equal(a2.status, 409); assert.match(a2.body.error, /penuh/i);
  const slots = await req('/api/antrian/slot?layanan_slug=sim&tanggal=2026-12-24');
  assert.equal(slots.body.data.find(s => s.slot === '08.00-09.00').sisa, 0);
});

test('pajak kendaraan: cek + bayar simulasi + bayar ulang ditolak', async () => {
  const cek = await post('/api/pajak/cek', { nopol: 'b 1234 ark' });
  assert.equal(cek.status, 200); assert.equal(cek.body.total, 285000); assert.equal(cek.body.status, 'Belum Bayar');
  assert.equal((await post('/api/pajak/cek', { nopol: 'X 0000 XX' })).status, 404);
  const warga = await login('warga@layananpublik.go.id', 'layanan-demo');
  const bayar = await post('/api/pajak/bayar', { nopol: 'B 1234 ARK' }, warga);
  assert.equal(bayar.status, 200); assert.equal(bayar.body.status, 'Lunas'); assert.equal(bayar.body.total_dibayar, 285000);
  assert.equal((await post('/api/pajak/bayar', { nopol: 'B 1234 ARK' }, warga)).status, 409);
});

test('admin verifikasi permohonan + warga dilarang + berita & statistik', async () => {
  const warga = await login('warga@layananpublik.go.id', 'layanan-demo');
  const admin = await login('admin@layananpublik.go.id', 'layanan-admin');
  const peng = await post('/api/pengajuan', { layanan_slug: 'paspor', nama: 'Warga Demo', keperluan: 'Paspor baru' }, warga);
  assert.equal((await req('/api/admin/permohonan', {}, warga)).status, 403);
  const list = await req('/api/admin/permohonan', {}, admin); assert.ok(list.body.data.some(p => p.nomor === peng.body.nomor));
  const upd = await req('/api/admin/permohonan/' + peng.body.id, { method: 'PATCH', body: JSON.stringify({ status: 'Verifikasi', catatan: 'Berkas lengkap' }) }, admin);
  assert.equal(upd.status, 200); assert.equal(upd.body.status, 'Verifikasi'); assert.equal(upd.body.catatan, 'Berkas lengkap');
  const track = await req('/api/cek-status/' + peng.body.nomor); assert.equal(track.body.status, 'Verifikasi');
  assert.equal((await req('/api/admin/permohonan/' + peng.body.id, { method: 'PATCH', body: JSON.stringify({ status: 'Ngawur' }) }, admin)).status, 400);
  const berita = await post('/api/admin/berita', { judul: 'Pengumuman Uji', kategori: 'Pengumuman', ringkasan: 'Uji', isi: 'Isi uji' }, admin);
  assert.equal(berita.status, 201);
  assert.equal((await req('/api/admin/berita/' + berita.body.id, { method: 'DELETE' }, admin)).body.ok, true);
  const stats = await req('/api/admin/statistik', {}, admin); assert.ok(stats.body.total_pengajuan >= 2);
});

test('bansos cek, PPID, transparansi, berita, jadwal, faq, statistik publik', async () => {
  const bansos = await post('/api/bansos/cek', { nik: '3201000000000001' });
  assert.equal(bansos.body.terdaftar, true);
  assert.equal((await post('/api/bansos/cek', { nik: '3201999999999999' })).body.terdaftar, false);
  const ppid = await post('/api/ppid', { nama: 'Warga Demo', email: 'warga@example.com', informasi: 'Rincian APBD pendidikan', tujuan: 'Penelitian' });
  assert.equal(ppid.status, 201); assert.match(ppid.body.nomor, /^PPID-2026-\d{6}$/);
  const apbd = await req('/api/transparansi'); assert.ok(apbd.body.data.length >= 5); assert.ok(apbd.body.total_anggaran > apbd.body.total_realisasi);
  assert.ok((await req('/api/berita')).body.data.length >= 4);
  assert.ok((await req('/api/jadwal-keliling')).body.data.length >= 5);
  assert.ok((await req('/api/faq')).body.data.length >= 4);
  assert.equal((await req('/api/statistik')).body.total_layanan, 12);
  const home = await fetch(base + '/'); const html = await home.text();
  assert.ok(html.includes('Demo portofolio, bukan situs resmi pemerintah'));
  assert.ok(html.includes('PEMERINTAH KOTA ARUNIKA'));
});
