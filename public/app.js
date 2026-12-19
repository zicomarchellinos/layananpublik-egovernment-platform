'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let lang=localStorage.getItem('lp_lang')||'id';
let fontSize=Number(localStorage.getItem('lp_font')||16);
let user=null, layananCache=[], currentView='beranda';
const I18N={
 id:{home:'Beranda',contact:'Kontak',search:'Cari',services:'Layanan',queue:'Antrian Online',track:'Cek Status',news:'Berita',transparency:'Transparansi APBD',hours:'Jam Layanan',quicklinks:'Tautan Cepat'},
 en:{home:'Home',contact:'Contact',search:'Search',services:'Services',queue:'Online Queue',track:'Track Status',news:'News',transparency:'Budget Transparency',hours:'Service Hours',quicklinks:'Quick Links'}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rp=n=>'Rp'+Number(n||0).toLocaleString('id-ID');
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3400);}
async function api(path,opts={}){const r=await fetch(path,{headers:{'Content-Type':'application/json'},...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||('HTTP '+r.status));return d;}
function applyLang(){document.documentElement.lang=lang;$$('[data-i18n]').forEach(el=>{const k=el.dataset.i18n;if(I18N[lang][k])el.textContent=I18N[lang][k];});
 $('#langId').classList.toggle('active',lang==='id');$('#langEn').classList.toggle('active',lang==='en');localStorage.setItem('lp_lang',lang);}
function applyFont(){document.documentElement.style.fontSize=fontSize+'px';localStorage.setItem('lp_font',fontSize);}
$('#fontPlus').onclick=()=>{fontSize=Math.min(22,fontSize+1);applyFont();};
$('#fontMinus').onclick=()=>{fontSize=Math.max(13,fontSize-1);applyFont();};
$('#fontReset').onclick=()=>{fontSize=16;applyFont();};
$('#langId').onclick=()=>{lang='id';applyLang();render(currentView);};
$('#langEn').onclick=()=>{lang='en';applyLang();render(currentView);};
const namaLayanan=l=>lang==='en'&&l.nama_en?l.nama_en:l.nama;
function statusBadge(s){const c=s==='Selesai'?'green':s==='Ditolak'?'red':s==='Diajukan'?'amber':'';return `<span class="badge ${c}">${esc(s)}</span>`;}
function setCrumb(parts){$('#breadcrumb').innerHTML=parts.map(esc).join(' &rsaquo; ');}
async function loadUser(){try{user=await api('/api/auth/me');}catch{user=null;}renderAuth();}
function renderAuth(){const box=$('#authBox');$('#navAdmin').hidden=!(user&&user.role==='admin');
 if(user){box.innerHTML=`<span class="who">${esc(user.name)} (${esc(user.role)})</span><button class="btn small secondary" id="btnMine">${lang==='en'?'My Applications':'Pengajuan Saya'}</button> <button class="btn small" id="btnLogout">${lang==='en'?'Sign out':'Keluar'}</button>`;
  $('#btnLogout').onclick=async()=>{await api('/api/auth/logout',{method:'POST'});user=null;renderAuth();toast('Anda telah keluar.');render('beranda');};
  $('#btnMine').onclick=()=>render('pengajuan-saya');
 }else{box.innerHTML=`<button class="btn small" id="btnLogin">${lang==='en'?'Sign in':'Masuk'}</button>`;$('#btnLogin').onclick=()=>render('masuk');}}
document.addEventListener('click',e=>{const a=e.target.closest('[data-nav]');if(a){e.preventDefault();render(a.dataset.nav);}});
$('#headerSearch').addEventListener('submit',e=>{e.preventDefault();render('layanan',$('#headerSearchInput').value.trim());});

async function getLayanan(){if(!layananCache.length)layananCache=(await api('/api/layanan')).data;return layananCache;}
function layananCard(l){return `<article class="card"><span class="badge">${esc(l.kategori)}</span><h3>${esc(namaLayanan(l))}</h3><p>${esc(l.deskripsi)}</p>
 <p class="meta">Biaya: <b>${esc(l.biaya)}</b><br>Estimasi: <b>${esc(l.estimasi)}</b></p>
 <button class="btn small" onclick="render('detail','${l.slug}')">${lang==='en'?'View & Apply':'Lihat & Ajukan'}</button></article>`;}
window.render=async function(view,param){
 currentView=view;$$('#mainNav a').forEach(a=>a.classList.toggle('active',a.dataset.nav===view));
 const app=$('#app');app.innerHTML='<p>Memuat…</p>';window.scrollTo({top:0});
 try{
 if(view==='beranda'){setCrumb(['Beranda']);
  const [stats,berita,jadwal,layanan]=await Promise.all([api('/api/statistik'),api('/api/berita'),api('/api/jadwal-keliling'),getLayanan()]);
  app.innerHTML=`<section class="hero"><h1>${lang==='en'?'Welcome to LayananPublik':'Selamat Datang di LayananPublik'}</h1>
   <p>${lang==='en'?'One-stop public services of the (fictional) City of Arunika: civil registration, licensing, taxes, social assistance and complaints.':'Portal layanan publik satu pintu Pemerintah Kota Arunika (fiktif): administrasi kependudukan, perizinan, perpajakan, bantuan sosial, dan pengaduan.'}</p>
   <form class="hero-search" id="heroSearch"><input id="heroQ" placeholder="${lang==='en'?'Search services…':'Cari layanan… (KTP-el, paspor, NIB, pajak)'}"><button>${lang==='en'?'Search':'Cari Layanan'}</button></form>
   <div class="quick-stats"><div class="stat"><b>${stats.total_layanan}</b><span>${lang==='en'?'Services':'Layanan Tersedia'}</span></div>
   <div class="stat"><b>${stats.total_pengajuan}</b><span>${lang==='en'?'Applications':'Pengajuan Masuk'}</span></div>
   <div class="stat"><b>${stats.total_antrian}</b><span>${lang==='en'?'Queue Numbers':'Nomor Antrian'}</span></div>
   <div class="stat"><b>112</b><span>Call Center</span></div></div></section>
   <h2 class="section">${lang==='en'?'Featured Services':'Layanan Unggulan'}</h2><div class="grid">${layanan.slice(0,6).map(layananCard).join('')}</div>
   <p style="text-align:center;margin-top:18px"><button class="btn" onclick="render('layanan')">${lang==='en'?'View All Services':'Lihat Semua Layanan'}</button></p>
   <h2 class="section">${lang==='en'?'Latest News & Announcements':'Berita & Pengumuman Terbaru'}</h2>
   <div class="grid">${berita.data.slice(0,3).map(b=>`<article class="card"><span class="badge">${esc(b.kategori)}</span><h3>${esc(lang==='en'&&b.judul_en?b.judul_en:b.judul)}</h3><p class="meta">${esc(b.tanggal)}</p><p>${esc(b.ringkasan)}</p><button class="btn small secondary" onclick="render('berita-detail',${b.id})">Baca Selengkapnya</button></article>`).join('')}</div>
   <h2 class="section">${lang==='en'?'Mobile Service Schedule':'Jadwal Layanan Keliling'}</h2>
   <table><tr><th>Tanggal</th><th>Lokasi</th><th>Kecamatan</th><th>Layanan</th><th>Jam</th></tr>
   ${jadwal.data.map(j=>`<tr><td>${esc(j.tanggal)}</td><td>${esc(j.lokasi)}</td><td>${esc(j.kecamatan)}</td><td>${esc(j.layanan)}</td><td>${esc(j.jam)}</td></tr>`).join('')}</table>`;
  $('#heroSearch').onsubmit=e=>{e.preventDefault();render('layanan',$('#heroQ').value.trim());};
 }
 else if(view==='layanan'){setCrumb(['Beranda','Layanan']);const q=param||'';
  const data=(await api('/api/layanan'+(q?'?q='+encodeURIComponent(q):''))).data;
  const all=await getLayanan();const cats=[...new Set(all.map(l=>l.kategori))];
  app.innerHTML=`<div class="layout"><aside class="sidebar"><h3>Kategori Layanan</h3>
   <a href="#" onclick="event.preventDefault();render('layanan')">Semua Layanan</a>
   ${cats.map(c=>`<a href="#" onclick="event.preventDefault();filterKategori('${esc(c)}')">${esc(c)}</a>`).join('')}
   <h3 style="margin-top:18px">Layanan Populer</h3>${all.slice(0,5).map(l=>`<a href="#" onclick="event.preventDefault();render('detail','${l.slug}')">${esc(namaLayanan(l))}</a>`).join('')}</aside>
   <section><h2 class="section" style="margin-top:0">${lang==='en'?'Public Services':'Daftar Layanan Publik'}${q?` — hasil pencarian “${esc(q)}”`:''}</h2>
   <form id="svcSearch" class="hero-search" style="max-width:none"><input id="svcQ" value="${esc(q)}" placeholder="Cari layanan…"><button>Cari</button></form>
   <div class="grid" id="svcGrid">${data.length?data.map(layananCard).join(''):'<p>Layanan tidak ditemukan.</p>'}</div></section></div>`;
  $('#svcSearch').onsubmit=e=>{e.preventDefault();render('layanan',$('#svcQ').value.trim());};
 }
 else if(view==='detail'){const l=await api('/api/layanan/'+param);setCrumb(['Beranda','Layanan',l.nama]);const all=await getLayanan();
  let extra='';
  if(l.slug==='pajak-kendaraan')extra=`<div class="panel" style="margin-top:18px"><h3>Cek & Bayar Pajak Kendaraan (Simulasi)</h3>
   <label>Nomor Polisi</label><input id="nopol" placeholder="Contoh demo: B 1234 ARK"><p><button class="btn" id="cekPajak">Cek Tagihan</button></p><div id="pajakResult"></div></div>`;
  if(l.slug==='bantuan-sosial')extra=`<div class="panel" style="margin-top:18px"><h3>Cek Penerima Bantuan Sosial</h3>
   <label>NIK (16 digit, data fiktif)</label><input id="bansosNik" placeholder="Contoh demo: 3201000000000001"><p><button class="btn" id="cekBansos">Cek Status Penerima</button></p><div id="bansosResult"></div></div>`;
  app.innerHTML=`<div class="layout"><aside class="sidebar"><h3>Semua Layanan</h3>
   ${all.map(x=>`<a href="#" class="${x.slug===l.slug?'active':''}" onclick="event.preventDefault();render('detail','${x.slug}')">${esc(namaLayanan(x))}</a>`).join('')}</aside>
   <section class="panel"><span class="badge">${esc(l.kategori)}</span><h2 style="color:var(--blue);margin:8px 0">${esc(namaLayanan(l))}</h2>
   <p>${esc(l.deskripsi)}</p>
   <table><tr><th style="width:190px">Persyaratan</th><td>${esc(l.syarat)}</td></tr>
   <tr><th>Biaya</th><td>${esc(l.biaya)}</td></tr><tr><th>Estimasi Waktu</th><td>${esc(l.estimasi)}</td></tr>
   <tr><th>Alur Layanan</th><td>${esc(l.alur)}</td></tr></table>${extra}
   <h3 style="margin-top:26px">${l.slug==='pengaduan-masyarakat'?'Formulir Pengaduan':'Formulir Pengajuan'} ${esc(l.nama)}</h3>
   ${user?`<form id="applyForm"><div class="form-row"><div><label>Nama Lengkap *</label><input name="nama" required value="${esc(user.name)}"></div>
    <div><label>NIK (16 digit, fiktif)</label><input name="nik" maxlength="16" inputmode="numeric" placeholder="3201xxxxxxxxxxxx"></div></div>
    <div class="form-row"><div><label>Email</label><input name="email" type="email" value="${esc(user.email)}"></div>
    <div><label>No. Telepon</label><input name="telepon" placeholder="08xxxxxxxxxx"></div></div>
    <label>${l.slug==='pengaduan-masyarakat'?'Isi Pengaduan *':'Keperluan / Keterangan *'}</label><textarea name="keperluan" required></textarea>
    <p><button class="btn">Kirim Pengajuan</button></p><div id="applyResult"></div></form>`
   :`<div class="notice">Silakan <a href="#" onclick="event.preventDefault();render('masuk')">masuk sebagai warga</a> untuk mengajukan layanan ini. Akun demo: warga@layananpublik.go.id / layanan-demo</div>`}
   </section></div>`;
  const form=$('#applyForm');
  if(form)form.onsubmit=async e=>{e.preventDefault();const fd=new FormData(form);
   try{const r=await api('/api/pengajuan',{method:'POST',body:JSON.stringify({layanan_slug:l.slug,nama:fd.get('nama'),nik:fd.get('nik'),email:fd.get('email'),telepon:fd.get('telepon'),keperluan:fd.get('keperluan')})});
    $('#applyResult').innerHTML=`<div class="success-box">Pengajuan berhasil terkirim.<br>Nomor Registrasi: <span class="big-number">${esc(r.nomor)}</span><br>Status: ${statusBadge(r.status)} — simpan nomor ini untuk cek status tanpa login.</div>`;
   }catch(err){toast(err.message);}};
  const cp=$('#cekPajak');if(cp)cp.onclick=async()=>{try{const r=await api('/api/pajak/cek',{method:'POST',body:JSON.stringify({nopol:$('#nopol').value})});
   $('#pajakResult').innerHTML=`<table><tr><th>Nomor Polisi</th><td>${esc(r.nopol)}</td></tr><tr><th>Pemilik</th><td>${esc(r.nama)}</td></tr>
   <tr><th>Kendaraan</th><td>${esc(r.kendaraan)} (${esc(r.tahun)})</td></tr><tr><th>Pokok</th><td>${rp(r.pokok)}</td></tr>
   <tr><th>Denda</th><td>${rp(r.denda)}</td></tr><tr><th>Total</th><td><b>${rp(r.total)}</b></td></tr>
   <tr><th>Jatuh Tempo</th><td>${esc(r.jatuh_tempo)}</td></tr><tr><th>Status</th><td>${statusBadge(r.status==='Lunas'?'Selesai':'Diajukan')} ${esc(r.status)}</td></tr></table>
   ${r.status!=='Lunas'?`<p><button class="btn" id="bayarPajak">Bayar Simulasi ${rp(r.total)}</button></p>`:''}`;
   const bp=$('#bayarPajak');if(bp)bp.onclick=async()=>{if(!user)return render('masuk');
    try{const b=await api('/api/pajak/bayar',{method:'POST',body:JSON.stringify({nopol:r.nopol})});
     $('#pajakResult').innerHTML=`<div class="success-box">Pembayaran simulasi berhasil. Kode bayar: <b>${esc(b.kode_bayar)}</b><br>Total: ${rp(b.total_dibayar)} — Status: <b>Lunas</b><br>${esc(b.catatan)}</div>`;
    }catch(err){toast(err.message);}};
  }catch(err){toast(err.message);}};
  const cb=$('#cekBansos');if(cb)cb.onclick=async()=>{try{const r=await api('/api/bansos/cek',{method:'POST',body:JSON.stringify({nik:$('#bansosNik').value})});
   $('#bansosResult').innerHTML=r.terdaftar?`<div class="success-box"><b>${esc(r.nama)}</b> — ${esc(r.program)}<br>Status: ${esc(r.status)} · Periode: ${esc(r.periode)}</div>`:`<div class="notice">${esc(r.pesan)}</div>`;
  }catch(err){toast(err.message);}};
 }
 else if(view==='masuk'){setCrumb(['Beranda','Masuk']);
  app.innerHTML=`<div class="panel" style="max-width:520px;margin:30px auto"><h2 style="color:var(--blue)">Masuk LayananPublik</h2>
   <form id="loginForm"><label>Email</label><input name="email" type="email" required placeholder="warga@layananpublik.go.id">
   <label>Kata Sandi</label><input name="password" type="password" required><p><button class="btn" style="width:100%">Masuk</button></p></form>
   <div class="notice"><b>Akun demo warga:</b> warga@layananpublik.go.id / layanan-demo<br><b>Akun demo admin:</b> admin@layananpublik.go.id / layanan-admin</div>
   <h3>Daftar Akun Warga Baru</h3><form id="regForm"><label>Nama</label><input name="name" required>
   <label>Email</label><input name="email" type="email" required><label>Kata Sandi (min. 8 karakter)</label><input name="password" type="password" required>
   <p><button class="btn secondary" style="width:100%">Daftar</button></p></form></div>`;
  $('#loginForm').onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target);
   try{user=await api('/api/auth/login',{method:'POST',body:JSON.stringify({email:fd.get('email'),password:fd.get('password')})});
    renderAuth();toast('Selamat datang, '+user.name);render(user.role==='admin'?'admin':'beranda');}catch(err){toast(err.message);}};
  $('#regForm').onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target);
   try{await api('/api/auth/register',{method:'POST',body:JSON.stringify({name:fd.get('name'),email:fd.get('email'),password:fd.get('password')})});
    toast('Pendaftaran berhasil, silakan masuk.');}catch(err){toast(err.message);}};
 }
 else if(view==='pengajuan-saya'){setCrumb(['Beranda','Pengajuan Saya']);if(!user)return render('masuk');
  const [mine,antrian]=await Promise.all([api('/api/pengajuan/mine'),api('/api/antrian/mine')]);
  app.innerHTML=`<h2 class="section">Pengajuan Saya</h2>
   ${mine.data.length?`<table><tr><th>Nomor Registrasi</th><th>Layanan</th><th>Keperluan</th><th>Status</th><th>Catatan Petugas</th><th>Tanggal</th></tr>
   ${mine.data.map(p=>`<tr><td><b>${esc(p.nomor)}</b></td><td>${esc(p.layanan_nama)}</td><td>${esc(p.keperluan)}</td><td>${statusBadge(p.status)}</td><td>${esc(p.catatan||'-')}</td><td>${esc(p.created_at)}</td></tr>`).join('')}</table>`:'<p>Belum ada pengajuan.</p>'}
   <h2 class="section">Antrian Saya</h2>
   ${antrian.data.length?`<table><tr><th>Nomor Antrian</th><th>Layanan</th><th>Tanggal</th><th>Slot</th></tr>
   ${antrian.data.map(a=>`<tr><td><b>${esc(a.nomor_antrian)}</b></td><td>${esc(a.layanan_slug)}</td><td>${esc(a.tanggal)}</td><td>${esc(a.slot)}</td></tr>`).join('')}</table>`:'<p>Belum ada nomor antrian.</p>'}`;
 }
 else if(view==='antrian'){setCrumb(['Beranda','Antrian Online']);const layanan=await getLayanan();
  const today=new Date().toISOString().slice(0,10);
  app.innerHTML=`<div class="panel" style="max-width:760px;margin:20px auto"><h2 style="color:var(--blue)">Antrian Online</h2>
   <p>Ambil nomor antrian layanan tatap muka. Pilih layanan, tanggal, dan slot jam kedatangan.</p>
   ${user?'':'<div class="notice">Silakan <a href="#" onclick="event.preventDefault();render(\'masuk\')">masuk</a> untuk mengambil nomor antrian.</div>'}
   <label>Layanan</label><select id="qLayanan">${layanan.map(l=>`<option value="${l.slug}">${esc(namaLayanan(l))}</option>`).join('')}</select>
   <label>Tanggal Kedatangan</label><input type="date" id="qTanggal" value="${today}">
   <p><button class="btn secondary" id="qCek">Lihat Slot Tersedia</button></p><div id="slotArea"></div>
   <label>Nama Pengunjung</label><input id="qNama" value="${user?esc(user.name):''}">
   <p><button class="btn" id="qAmbil">Ambil Nomor Antrian</button></p><div id="qResult"></div></div>`;
  let selectedSlot=null;
  async function loadSlots(){const r=await api(`/api/antrian/slot?layanan_slug=${$('#qLayanan').value}&tanggal=${$('#qTanggal').value}`);
   $('#slotArea').innerHTML=`<div class="slot-grid">${r.data.map(s=>`<button type="button" class="slot ${s.sisa<=0?'full':''}" data-slot="${s.slot}" ${s.sisa<=0?'disabled':''}><b>${s.slot}</b><br>${s.sisa>0?`Sisa kuota: ${s.sisa} dari ${s.kapasitas}`:'Penuh'}</button>`).join('')}</div>`;
   $$('#slotArea .slot').forEach(b=>b.onclick=()=>{selectedSlot=b.dataset.slot;$$('#slotArea .slot').forEach(x=>x.classList.toggle('selected',x===b));});}
  $('#qCek').onclick=()=>loadSlots().catch(e=>toast(e.message));
  $('#qLayanan').onchange=()=>loadSlots().catch(()=>{});$('#qTanggal').onchange=()=>loadSlots().catch(()=>{});
  loadSlots().catch(()=>{});
  $('#qAmbil').onclick=async()=>{if(!user)return render('masuk');if(!selectedSlot)return toast('Pilih slot jam terlebih dahulu.');
   try{const r=await api('/api/antrian',{method:'POST',body:JSON.stringify({layanan_slug:$('#qLayanan').value,tanggal:$('#qTanggal').value,slot:selectedSlot,nama:$('#qNama').value})});
    $('#qResult').innerHTML=`<div class="success-box">Nomor Antrian Anda:<br><span class="big-number">${esc(r.nomor_antrian)}</span><br>${esc(r.tanggal)} · Slot ${esc(r.slot)} — harap datang 15 menit sebelumnya.</div>`;loadSlots();
   }catch(err){toast(err.message);}};
 }
 else if(view==='cek'){setCrumb(['Beranda','Cek Status']);
  app.innerHTML=`<div class="panel" style="max-width:680px;margin:20px auto"><h2 style="color:var(--blue)">Cek Status Pengajuan</h2>
   <p>Masukkan nomor registrasi (contoh: LP-2026-123456). Tidak perlu masuk.</p>
   <form id="cekForm"><label>Nomor Registrasi</label><input id="cekNomor" required placeholder="LP-2026-XXXXXX" value="${esc(param||'')}">
   <p><button class="btn">Cek Status</button></p></form><div id="cekResult"></div></div>`;
  $('#cekForm').onsubmit=async e=>{e.preventDefault();
   try{const r=await api('/api/cek-status/'+encodeURIComponent($('#cekNomor').value.trim().toUpperCase()));
    const stages=['Diajukan','Verifikasi','Proses','Selesai'];const idx=stages.indexOf(r.status);
    $('#cekResult').innerHTML=`<table><tr><th>Nomor</th><td><b>${esc(r.nomor)}</b></td></tr><tr><th>Layanan</th><td>${esc(r.layanan_nama)}</td></tr>
     <tr><th>Nama Pemohon</th><td>${esc(r.nama)}</td></tr><tr><th>Status</th><td>${statusBadge(r.status)}</td></tr>
     <tr><th>Catatan Petugas</th><td>${esc(r.catatan||'-')}</td></tr><tr><th>Diajukan</th><td>${esc(r.created_at)}</td></tr></table>
     <div class="steps">${r.status==='Ditolak'?`<div class="step done">Diajukan</div><div class="step rejected">Ditolak</div>`
       :stages.map((s,i)=>`<div class="step ${i<=idx?'done':''}">${s}</div>`).join('')}</div>`;
   }catch(err){$('#cekResult').innerHTML=`<div class="notice">${esc(err.message)}</div>`;}};
 }
 else if(view==='berita'){setCrumb(['Beranda','Berita']);const r=await api('/api/berita');
  app.innerHTML=`<h2 class="section">Berita & Pengumuman</h2><div class="grid">${r.data.map(b=>`<article class="card"><span class="badge">${esc(b.kategori)}</span><h3>${esc(lang==='en'&&b.judul_en?b.judul_en:b.judul)}</h3><p class="meta">${esc(b.tanggal)}</p><p>${esc(b.ringkasan)}</p><button class="btn small secondary" onclick="render('berita-detail',${b.id})">Baca Selengkapnya</button></article>`).join('')}</div>`;}
 else if(view==='berita-detail'){const b=await api('/api/berita/'+param);setCrumb(['Beranda','Berita',b.judul]);
  app.innerHTML=`<article class="panel" style="max-width:820px;margin:20px auto"><span class="badge">${esc(b.kategori)}</span>
   <h2 style="color:var(--blue)">${esc(lang==='en'&&b.judul_en?b.judul_en:b.judul)}</h2><p class="meta">Dinas Komunikasi dan Informatika Kota Arunika · ${esc(b.tanggal)}</p>
   <p><b>${esc(b.ringkasan)}</b></p><p>${esc(b.isi)}</p></article>`;}
 else if(view==='transparansi'){setCrumb(['Beranda','Transparansi APBD']);const r=await api('/api/transparansi');const max=Math.max(...r.data.map(d=>d.anggaran));
  app.innerHTML=`<h2 class="section">Transparansi APBD Kota Arunika ${r.tahun} (Data Fiktif)</h2>
   <div class="quick-stats" style="margin-bottom:18px"><div class="stat" style="background:var(--blue)"><b>${rp(r.total_anggaran)}</b><span>Total Anggaran</span></div>
   <div class="stat" style="background:var(--blue)"><b>${rp(r.total_realisasi)}</b><span>Total Realisasi</span></div></div>
   <div class="panel"><p class="meta"><span class="badge">■ Anggaran</span> <span class="badge amber">■ Realisasi</span></p>
   ${r.data.map(d=>`<div class="bar-row"><span><b>${esc(d.bidang)}</b></span>
    <span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.round(d.anggaran/max*100)}%"></span>
    <span class="bar-fill realisasi" style="width:${Math.round(d.realisasi/max*100)}%"></span></span>
    <span>${rp(d.realisasi)}<br><small>dari ${rp(d.anggaran)} (${Math.round(d.realisasi/d.anggaran*100)}%)</small></span></div>`).join('')}
   <p class="meta">Sumber: data fiktif demo portofolio. Permohonan rincian informasi dapat diajukan melalui PPID.</p></div>`;}
 else if(view==='ppid'){setCrumb(['Beranda','PPID']);
  app.innerHTML=`<div class="panel" style="max-width:700px;margin:20px auto"><h2 style="color:var(--blue)">Permohonan Informasi Publik (PPID)</h2>
   <p>Pejabat Pengelola Informasi dan Dokumentasi (PPID) Kota Arunika — simulasi demo.</p>
   <form id="ppidForm"><label>Nama Pemohon *</label><input name="nama" required value="${user?esc(user.name):''}">
   <label>Email *</label><input name="email" type="email" required value="${user?esc(user.email):''}">
   <label>Informasi yang Diminta *</label><textarea name="informasi" required></textarea>
   <label>Tujuan Penggunaan Informasi</label><textarea name="tujuan"></textarea>
   <p><button class="btn">Kirim Permohonan PPID</button></p><div id="ppidResult"></div></form></div>`;
  $('#ppidForm').onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target);
   try{const r=await api('/api/ppid',{method:'POST',body:JSON.stringify(Object.fromEntries(fd))});
    $('#ppidResult').innerHTML=`<div class="success-box">Permohonan PPID diterima. Nomor registrasi: <b>${esc(r.nomor)}</b> — Status: ${esc(r.status)}</div>`;
   }catch(err){toast(err.message);}};}
 else if(view==='faq'){setCrumb(['Beranda','FAQ']);const r=await api('/api/faq');
  app.innerHTML=`<h2 class="section">Pertanyaan yang Sering Diajukan (FAQ)</h2>${r.data.map(f=>`<div class="faq-item"><h3>${esc(f.q)}</h3><p>${esc(f.a)}</p></div>`).join('')}`;}
 else if(view==='kontak'){setCrumb(['Beranda','Kontak']);const k=await api('/api/kontak');const jadwal=await api('/api/jadwal-keliling');
  app.innerHTML=`<h2 class="section">Kontak & Jam Layanan</h2><div class="grid">
   <div class="card"><h3>${esc(k.instansi)}</h3><p>${esc(k.alamat)}</p><p>Telepon: ${esc(k.telepon)}<br>Call Center: <b>${esc(k.call_center)}</b><br>Email: ${esc(k.email)}</p></div>
   <div class="card"><h3>Jam Layanan</h3><p>${esc(k.jam_layanan)}</p><p>Layanan daring tersedia 24 jam.</p></div>
   <div class="card"><h3>Pengaduan Masyarakat</h3><p>Sampaikan laporan layanan publik melalui formulir pengaduan.</p><button class="btn small" onclick="render('detail','pengaduan-masyarakat')">Buat Pengaduan</button></div></div>
   <h2 class="section">Jadwal Layanan Keliling</h2><table><tr><th>Tanggal</th><th>Lokasi</th><th>Kecamatan</th><th>Layanan</th><th>Jam</th></tr>
   ${jadwal.data.map(j=>`<tr><td>${esc(j.tanggal)}</td><td>${esc(j.lokasi)}</td><td>${esc(j.kecamatan)}</td><td>${esc(j.layanan)}</td><td>${esc(j.jam)}</td></tr>`).join('')}</table>`;}
 else if(view==='admin'){setCrumb(['Beranda','Admin']);if(!user||user.role!=='admin'){app.innerHTML='<div class="notice">Halaman khusus admin. Masuk dengan akun admin demo.</div>';return;}
  const [perm,stats,berita]=await Promise.all([api('/api/admin/permohonan'),api('/api/admin/statistik'),api('/api/berita')]);const layanan=await getLayanan();
  app.innerHTML=`<h2 class="section">Panel Admin — Verifikasi Permohonan</h2>
   <div class="quick-stats"><div class="stat" style="background:var(--blue)"><b>${stats.total_pengajuan}</b><span>Total Pengajuan</span></div>
   <div class="stat" style="background:var(--blue)"><b>${stats.total_antrian}</b><span>Total Antrian</span></div>
   <div class="stat" style="background:var(--blue)"><b>${stats.total_ppid}</b><span>Permohonan PPID</span></div></div>
   <p class="meta">Per status: ${stats.pengajuan_per_status.map(s=>`${esc(s.status)}: ${s.c}`).join(' · ')||'—'}</p>
   ${perm.data.length?`<table><tr><th>Nomor</th><th>Layanan</th><th>Pemohon</th><th>Keperluan</th><th>Status</th><th>Catatan</th><th>Aksi</th></tr>
   ${perm.data.map(p=>`<tr><td><b>${esc(p.nomor)}</b></td><td>${esc(p.layanan_nama)}</td><td>${esc(p.nama)}</td><td>${esc(p.keperluan)}</td>
    <td><select id="st-${p.id}">${['Diajukan','Verifikasi','Proses','Selesai','Ditolak'].map(s=>`<option ${s===p.status?'selected':''}>${s}</option>`).join('')}</select></td>
    <td><input id="ct-${p.id}" value="${esc(p.catatan||'')}" placeholder="Catatan petugas"></td>
    <td><button class="btn small" onclick="adminUpdate(${p.id})">Simpan</button></td></tr>`).join('')}</table>`:'<p>Belum ada permohonan masuk.</p>'}
   <div class="grid" style="margin-top:24px">
   <form class="panel" id="adminBerita"><h3>Tambah Berita / Pengumuman</h3><label>Judul *</label><input name="judul" required>
    <label>Kategori</label><input name="kategori" value="Pengumuman"><label>Ringkasan</label><input name="ringkasan">
    <label>Isi *</label><textarea name="isi" required></textarea><p><button class="btn">Publikasikan</button></p></form>
   <form class="panel" id="adminSlot"><h3>Kelola Slot Antrian</h3><label>Layanan</label>
    <select name="layanan_slug">${layanan.map(l=>`<option value="${l.slug}">${esc(l.nama)}</option>`).join('')}</select>
    <label>Tanggal</label><input name="tanggal" type="date" required>
    <label>Slot</label><select name="slot">${['08.00-09.00','09.00-10.00','10.00-11.00','13.00-14.00','14.00-15.00'].map(s=>`<option>${s}</option>`).join('')}</select>
    <label>Kapasitas</label><input name="kapasitas" type="number" min="0" max="500" value="5" required>
    <p><button class="btn">Simpan Kapasitas Slot</button></p></form></div>
   <h2 class="section">Kelola Berita</h2><table><tr><th>Tanggal</th><th>Judul</th><th>Kategori</th><th>Aksi</th></tr>
   ${berita.data.map(b=>`<tr><td>${esc(b.tanggal)}</td><td>${esc(b.judul)}</td><td>${esc(b.kategori)}</td>
    <td><button class="btn small danger" onclick="adminDeleteBerita(${b.id})">Hapus</button></td></tr>`).join('')}</table>`;
  $('#adminBerita').onsubmit=async e=>{e.preventDefault();try{await api('/api/admin/berita',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});toast('Berita diterbitkan.');render('admin');}catch(err){toast(err.message);}};
  $('#adminSlot').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));d.kapasitas=Number(d.kapasitas);
   try{await api('/api/admin/slot-antrian',{method:'POST',body:JSON.stringify(d)});toast('Kapasitas slot disimpan.');}catch(err){toast(err.message);}};
 }
 else{app.innerHTML='<p>Halaman tidak ditemukan.</p>';}
 }catch(err){app.innerHTML=`<div class="notice">${esc(err.message)}</div>`;}
};
window.filterKategori=async function(kategori){const data=(await api('/api/layanan?kategori='+encodeURIComponent(kategori))).data;
 $('#svcGrid').innerHTML=data.map(layananCard).join('')||'<p>Tidak ada layanan.</p>';setCrumb(['Beranda','Layanan',kategori]);};
window.adminUpdate=async function(id){try{await api('/api/admin/permohonan/'+id,{method:'PATCH',body:JSON.stringify({status:$('#st-'+id).value,catatan:$('#ct-'+id).value})});
 toast('Status permohonan diperbarui.');render('admin');}catch(err){toast(err.message);}};
window.adminDeleteBerita=async function(id){if(!confirm('Hapus berita ini?'))return;
 try{await api('/api/admin/berita/'+id,{method:'DELETE'});toast('Berita dihapus.');render('admin');}catch(err){toast(err.message);}};
applyLang();applyFont();loadUser().then(()=>render('beranda'));
