/*
  Kvittoappen – dator.js (datorsidan)
  VERSION 3.02
  3.02 – Senaste: källan och beloppet ligger i fasta kolumner så att de hamnar i linje.
         Skickas nu: sidfoten visar bara "4 av 5 skickade"; pilarna syns först när listan har fler än tre filer.
  3.01 – Första versionen. Filer dras och släpps (var som helst i fönstret), väljs med "Välj filer"
         eller klistras in med Cmd+V. Inklistrade bilder sparas först som "Skärmdump ÅÅÅÅ-MM-DD HH.MM.SS.png"
         i Hämtade filer. Varje fil får eget ver.nr och källan Dator. Kontot gäller filerna som släpps.
         "Skickas nu" har tre rader och pilar; filer som inte sparats ligger kvar med Försök igen.
         Senaste anpassar antalet rader efter fönstret, bläddras med pilar och uppdateras varje minut.
         Bildvisare för bilder och pdf. Samma inloggning som telefonappen.
*/
const VERSION = '3.02';
const KLIENT_ID = '127262526640-mlal4lu7kesl6s76gkn2s9gu7qaer6bl.apps.googleusercontent.com';
const SKRIPT_URL = 'https://script.google.com/macros/s/AKfycbyZNlcF9J7XRwk_ZH0QjkWCPD9FxYDb75tBj2tVSA2zVFTFBg6I_riFdYPVtStg3-Nigg/exec';
const MAX_SIDA = 2000;   // längsta sida i pixlar på bilder som skickas
const KO_RADER = 3;      // rader i "Skickas nu"
const RADHOJD = 60;
const FOTHOJD = 44;
const UPPDATERA_MS = 60000;

const $ = id => document.getElementById(id);
const lagra = {
  get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignoreras */ } },
  del: k => { try { localStorage.removeItem(k); } catch (e) { /* ignoreras */ } }
};
const PIL_V = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>';
const PIL_H = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
const IGEN = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>';
const KRYSS = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function huvudSyns() { return !$('huvudvy').classList.contains('dold'); }
function visareSyns() { return !$('visare').classList.contains('dold'); }

// ---------- Inloggning ----------

function harGiltigNyckel() {
  return !!lagra.get('nyckel') && Number(lagra.get('giltigTill')) > Date.now();
}

function visaInloggning(meddelande) {
  $('huvudvy').classList.add('dold');
  $('inloggningsvy').classList.remove('dold');
  $('inloggningsfel').textContent = meddelande || '';
  startaGoogle();
}

function startaGoogle() {
  if (!window.google || !google.accounts) { setTimeout(startaGoogle, 200); return; }
  google.accounts.id.initialize({ client_id: KLIENT_ID, callback: inloggad });
  $('googleKnapp').innerHTML = '';
  google.accounts.id.renderButton($('googleKnapp'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', locale: 'sv' });
}

async function inloggad(googleSvar) {
  $('inloggningsfel').textContent = 'Loggar in…';
  try {
    const r = await anropa({ action: 'login', idToken: googleSvar.credential });
    if (!r.ok) throw new Error(r.fel);
    lagra.set('nyckel', r.nyckel);
    lagra.set('giltigTill', r.giltigTill);
    lagra.set('epost', r.epost);
    $('inloggningsfel').textContent = '';
    visaHuvud();
  } catch (e) {
    $('inloggningsfel').textContent = 'Inloggningen misslyckades: ' + e.message;
  }
}

async function kontrolleraNyckel() {
  try {
    const r = await anropa({ action: 'kontroll', nyckel: lagra.get('nyckel') });
    if (!r.ok && String(r.fel).startsWith('INLOGGNING')) loggaUt(r.fel.replace('INLOGGNING: ', ''));
  } catch (e) { /* ingen uppkoppling – försök igen senare */ }
}

function loggaUt(meddelande) {
  ['nyckel', 'giltigTill', 'epost', 'datorLogg'].forEach(lagra.del);
  visaInloggning(meddelande);
}
$('loggaUt').onclick = () => loggaUt('Du är utloggad från den här webbläsaren.');

function visaHuvud() {
  $('inloggningsvy').classList.add('dold');
  $('huvudvy').classList.remove('dold');
  $('inloggadSom').textContent = 'Inloggad som ' + lagra.get('epost');
  $('giltighet').textContent = 'Giltig till ' + new Date(Number(lagra.get('giltigTill'))).toLocaleDateString('sv-SE') + ' · v' + VERSION;
  ritaKonto();
  ritaKo();
  anpassaSenaste(true);
}

// ---------- Kontoval ----------
// Bara i minnet: Företag när sidan öppnas, senaste valet behålls medan sidan är öppen.

let konto = 'Företag';

function ritaKonto() {
  const knappar = Array.from(document.querySelectorAll('#konto button'));
  knappar.forEach(b => b.classList.toggle('vald', b.dataset.konto === konto));
  const vald = knappar.find(b => b.dataset.konto === konto);
  const knopp = document.querySelector('#konto .knopp');
  knopp.style.left = vald.offsetLeft + 'px';
  knopp.style.width = vald.offsetWidth + 'px';
}
document.querySelectorAll('#konto button').forEach(b => {
  b.onclick = () => { konto = b.dataset.konto; ritaKonto(); };
});

// ---------- Filer in: dra och släpp, välj filer, klistra in ----------

let dragDjup = 0;
const harFiler = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') >= 0;

document.addEventListener('dragenter', e => {
  if (!huvudSyns() || visareSyns() || !harFiler(e)) return;
  e.preventDefault();
  dragDjup++;
  const n = e.dataTransfer.items ? e.dataTransfer.items.length : 0;
  $('dragText').textContent = n > 1 ? 'Släpp för att läsa in ' + n + ' filer' : 'Släpp för att läsa in';
  $('dragKonto').innerHTML = 'Bokförs som <b>' + (konto || 'inget konto valt') + '</b>';
  document.body.classList.add('drar');
});
document.addEventListener('dragover', e => {
  if (!harFiler(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = huvudSyns() && !visareSyns() ? 'copy' : 'none';
});
document.addEventListener('dragleave', e => {
  if (!harFiler(e)) return;
  dragDjup = Math.max(0, dragDjup - 1);
  if (!dragDjup) document.body.classList.remove('drar');
});
document.addEventListener('drop', e => {
  if (!harFiler(e)) return;
  e.preventDefault();
  dragDjup = 0;
  document.body.classList.remove('drar');
  if (!huvudSyns() || visareSyns()) return;
  taEmot(Array.from(e.dataTransfer.files), false);
});

$('valj').onclick = () => $('filval').click();
$('filval').onchange = e => {
  const filer = Array.from(e.target.files);
  e.target.value = '';
  taEmot(filer, false);
};

document.addEventListener('paste', e => {
  if (!huvudSyns() || visareSyns()) return;
  const filer = Array.from((e.clipboardData && e.clipboardData.files) || []);
  if (!filer.length) return;
  e.preventDefault();
  taEmot(filer, true);
});

// Lägger filerna i kön. Inklistrade bilder utan eget namn (skärmdumpar) sparas först lokalt.
async function taEmot(filer, inklistrat) {
  if (!filer.length) return;
  if (!ko.length) klara = 0;
  const valtKonto = konto;
  const poster = filer.map(f => {
    const skarmdump = inklistrat && f.type.indexOf('image/') === 0 && (!f.name || /^image\.\w+$/i.test(f.name));
    const namn = skarmdump ? 'Skärmdump ' + tidsstampel() + '.' + (f.type.split('/')[1] || 'png') : f.name;
    const post = { id: ++postId, namn: namn, konto: valtKonto, status: 'forbereds', text: '', fil: null };
    ko.push(post);
    if (skarmdump) sparaLokalt(namn, f);
    return { post: post, f: f };
  });
  ritaKo();
  for (const p of poster) {
    try {
      p.post.fil = await forbered(p.f, p.post.namn);
      p.post.status = 'vantar';
    } catch (err) {
      p.post.status = 'fel';
      p.post.text = 'Inte sparat: ' + err.message;
      p.post.ejOmforsok = true;
    }
    ritaKo();
  }
  bearbeta();
}

function sparaLokalt(namn, fil) {
  try {
    const url = URL.createObjectURL(fil);
    const a = document.createElement('a');
    a.href = url;
    a.download = namn;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) { /* kopian är en reserv – uppladdningen fortsätter ändå */ }
}

async function forbered(f, namn) {
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
    if (f.size > 20e6) throw new Error('pdf-filen är för stor (max 20 MB)');
    return { namn: namn, mimeType: 'application/pdf', data: await base64(f) };
  }
  if (f.type.indexOf('image/') !== 0) throw new Error('bara bilder och pdf stöds');
  let bild;
  try { bild = await createImageBitmap(f); }
  catch (e) { throw new Error('bilden kunde inte läsas (' + (f.type || 'okänt format') + ')'); }
  return { namn: namn.replace(/\.\w+$/, '') + '.jpg', mimeType: 'image/jpeg', data: skalaTillJpeg(bild) };
}

function skalaTillJpeg(bild) {
  const skala = Math.min(1, MAX_SIDA / Math.max(bild.width, bild.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bild.width * skala);
  c.height = Math.round(bild.height * skala);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';                       // genomskinliga skärmdumpar får vit bakgrund
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bild, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}

function base64(f) {
  return new Promise((ok, fel) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.split(',')[1]);
    r.onerror = () => fel(new Error('filen kunde inte läsas'));
    r.readAsDataURL(f);
  });
}

// ---------- Kö: "Skickas nu" ----------
// Filerna skickas en i taget. Sparade kvitton flyttas till Senaste. Det som inte sparats ligger
// kvar med Försök igen och Ta bort.

const ko = [];
let postId = 0;
let klara = 0;
let koSida = 0;
let igang = false;

async function bearbeta() {
  if (igang) return;
  igang = true;
  try {
    let post;
    while ((post = ko.find(p => p.status === 'vantar'))) {
      post.status = 'skickas';
      ritaKo();
      try {
        const r = await anropa({ action: 'kvitto', nyckel: lagra.get('nyckel'), fil: post.fil,
                                 betalsatt: post.konto, kalla: 'Dator' });
        if (!r.ok) {
          if (String(r.fel).startsWith('INLOGGNING')) { loggaUt(r.fel.replace('INLOGGNING: ', '')); return; }
          throw new Error(r.fel);
        }
        ko.splice(ko.indexOf(post), 1);
        klara++;
        nyttVernr = r.vernr;
        senasteStart = 0;
        laddaSenaste();
      } catch (e) {
        post.status = 'fel';
        post.text = 'Inte sparat: ' + e.message;
      }
      ritaKo();
    }
  } finally {
    igang = false;
  }
}

function ritaKo() {
  const sidor = Math.max(1, Math.ceil(ko.length / KO_RADER));
  koSida = Math.min(koSida, sidor - 1);
  const rader = $('koRader');
  rader.innerHTML = '';
  const visas = ko.slice(koSida * KO_RADER, koSida * KO_RADER + KO_RADER);
  visas.forEach(p => rader.append(koRad(p)));
  for (let i = visas.length; i < KO_RADER; i++) {
    const t = document.createElement('div');
    t.className = 'tomrad';
    if (!ko.length && i === 0) t.textContent = 'Inget skickas just nu';
    rader.append(t);
  }

  const fot = $('koFot');
  fot.innerHTML = '';
  const totalt = klara + ko.length;
  fot.style.color = ko.length ? '' : 'rgba(245,245,229,.35)';
  const text = Object.assign(document.createElement('span'), {
    textContent: !totalt ? 'Inga filer skickade'
      : ko.length ? klara + ' av ' + totalt + ' skickade' : klara + (klara === 1 ? ' skickad' : ' skickade')
  });
  if (sidor > 1) {
    fot.append(pilKnapp(PIL_V, koSida === 0, () => { koSida--; ritaKo(); }), text,
               pilKnapp(PIL_H, koSida >= sidor - 1, () => { koSida++; ritaKo(); }));
  } else {
    fot.append(text);
  }
}

function koRad(p) {
  const el = document.createElement('div');
  el.className = 'post';
  const dot = document.createElement('span');
  dot.className = 'dot ' + ({ skickas: 'skickas', fel: 'fel' }[p.status] || '');
  const t = document.createElement('span'); t.className = 't';
  const b = document.createElement('b'); b.textContent = p.namn;
  const s = document.createElement('small');
  const kontotext = p.konto || 'inget konto';
  s.textContent = p.status === 'fel' ? p.text
    : (p.status === 'skickas' ? 'Läses av Claude…' : p.status === 'forbereds' ? 'Förbereds…' : 'Väntar') + ' · ' + kontotext;
  if (p.status === 'fel') s.title = p.text;
  t.append(b, s);
  if (p.status !== 'fel') {
    const bar = document.createElement('div'); bar.className = 'bar';
    if (p.status === 'skickas') bar.append(document.createElement('i'));
    t.append(bar);
  }
  el.append(dot, t);
  if (p.status === 'fel') {
    if (!p.ejOmforsok) {
      const igen = document.createElement('button');
      igen.className = 'smaknapp'; igen.title = 'Försök igen'; igen.innerHTML = IGEN;
      igen.onclick = () => { p.status = 'vantar'; p.text = ''; ritaKo(); bearbeta(); };
      el.append(igen);
    }
    const bort = document.createElement('button');
    bort.className = 'smaknapp'; bort.title = 'Ta bort ur listan'; bort.innerHTML = KRYSS;
    bort.onclick = () => { ko.splice(ko.indexOf(p), 1); ritaKo(); };
    el.append(bort);
  }
  return el;
}

function pilKnapp(svg, av, gor) {
  const b = document.createElement('button');
  b.className = 'pil';
  b.innerHTML = svg;
  b.disabled = av;
  b.onclick = gor;
  return b;
}

// ---------- Senaste ----------
// Antalet rader anpassas så att listan slutar i samma höjd som "Skickas nu".

let senasteRader = 8;
let senasteStart = 0;
let senasteData = null;
let nyttVernr = '';

function anpassaSenaste(hamta) {
  const kort = $('senasteKort');
  const vanster = document.querySelector('.vanster');
  const topp = kort.getBoundingClientRect().top + window.scrollY;
  // Minsta höjd: vänsterkolumnen med en släppyta på minst 240 px. Annars fönsterhöjden.
  const vansterMin = $('slapp').getBoundingClientRect().top + window.scrollY + 240
                     + (vanster.getBoundingClientRect().bottom - $('slapp').getBoundingClientRect().bottom);
  const botten = Math.max(window.innerHeight - 40, vansterMin);
  const n = Math.max(3, Math.floor((botten - topp - FOTHOJD - 2) / RADHOJD));
  kort.style.height = (n * RADHOJD + FOTHOJD + 2) + 'px';
  const andrat = n !== senasteRader;
  senasteRader = n;
  if (hamta || andrat) {
    senasteStart = Math.floor(senasteStart / n) * n;
    laddaSenaste();
  }
}

let storleksTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(storleksTimer);
  storleksTimer = setTimeout(() => { if (huvudSyns()) anpassaSenaste(false); }, 200);
});

let laddningsNr = 0;
async function laddaSenaste() {
  const nr = ++laddningsNr;
  if (!senasteData && senasteStart === 0) {
    try { const sparad = JSON.parse(lagra.get('datorLogg') || 'null'); if (sparad) ritaSenaste(sparad, false); } catch (e) { /* ingen sparad */ }
    if (!senasteData) ritaSenasteText('Hämtar…');
  }
  try {
    const r = await anropa({ action: 'logg', nyckel: lagra.get('nyckel'), antal: senasteRader, start: senasteStart });
    if (nr !== laddningsNr) return;               // ett nyare anrop har startat
    if (!r.ok) {
      if (String(r.fel).startsWith('INLOGGNING')) { loggaUt(r.fel.replace('INLOGGNING: ', '')); return; }
      throw new Error(r.fel);
    }
    if (senasteStart === 0) lagra.set('datorLogg', JSON.stringify(r));
    ritaSenaste(r, false);
  } catch (e) {
    if (nr !== laddningsNr) return;
    if (senasteData) ritaSenaste(senasteData, true);
    else ritaSenasteText('Kunde inte hämta loggen. Kontrollera uppkopplingen.');
  }
}

function ritaSenasteText(text) {
  const rader = $('senasteRader');
  rader.innerHTML = '';
  for (let i = 0; i < senasteRader; i++) {
    const t = document.createElement('div');
    t.className = 'tomrad';
    if (i === 0) t.textContent = text;
    rader.append(t);
  }
  $('senasteFot').innerHTML = '';
}

function ritaSenaste(data, offline) {
  senasteData = data;
  $('antal').textContent = data.ogranskade;
  $('antal').classList.toggle('dold', !data.ogranskade);

  const rader = $('senasteRader');
  rader.innerHTML = '';
  const poster = (data.poster || []).slice(0, senasteRader);
  poster.forEach(p => rader.append(senasteRad(p)));
  for (let i = poster.length; i < senasteRader; i++) {
    const t = document.createElement('div');
    t.className = 'tomrad';
    if (i === 0 && !poster.length) t.textContent = 'Inga kvitton än.';
    if (i === poster.length && offline) t.textContent = 'Visar sparad logg – ingen uppkoppling.';
    rader.append(t);
  }
  nyttVernr = '';

  const fot = $('senasteFot');
  fot.innerHTML = '';
  const totalt = data.totalt || poster.length;
  if (!totalt) return;
  const start = data.start || 0;
  const text = (start + 1) + '–' + (start + poster.length) + ' av ' + totalt;
  fot.append(pilKnapp(PIL_V, start === 0, () => { senasteStart = Math.max(0, start - senasteRader); laddaSenaste(); }),
             Object.assign(document.createElement('span'), { textContent: text }),
             pilKnapp(PIL_H, start + senasteRader >= totalt, () => { senasteStart = start + senasteRader; laddaSenaste(); }));
}

function senasteRad(p) {
  let dot = 'ok', under = when(p.inlast);
  if (p.status === 'Avvisad – fyll i') { dot = 'fel'; under = 'Fyll i manuellt'; }
  else if (p.status === 'Makulerad') { dot = ''; under = 'Makulerad'; }
  else if (p.kontrollera && p.status !== 'Godkänd') { dot = 'varn'; under = 'Kontrollera'; }
  const rubrik = p.vernr + ' · ' + (p.status === 'Avvisad – fyll i' ? 'Avvisad' : (p.saljare || 'Okänd'));
  const summa = (p.brutto === null || (p.brutto === 0 && p.status === 'Avvisad – fyll i')) ? '–' : belopp(p.brutto) + ' ' + (p.valuta || '');

  const el = document.createElement(p.fileId ? 'button' : 'div');
  el.className = 'post' + (p.vernr === nyttVernr ? ' ny' : '');
  const d = document.createElement('span'); d.className = 'dot ' + dot;
  const t = document.createElement('span'); t.className = 't';
  const b = document.createElement('b'); b.textContent = rubrik;
  const s = document.createElement('small'); s.textContent = (p.betalsatt || '–') + ' · ' + under;
  if (p.kontrollera) s.title = p.kontrollera;
  t.append(b, s);
  el.append(d, t);
  const plats = document.createElement('span'); plats.className = 'kallplats';
  if (p.kalla) { const k = document.createElement('span'); k.className = 'kalla'; k.textContent = p.kalla; plats.append(k); }
  el.append(plats);
  const sm = document.createElement('span'); sm.className = 'b'; sm.textContent = summa;
  el.append(sm);
  if (p.fileId) el.onclick = () => visaBild(p.fileId, p.vernr, rubrik);
  return el;
}

// Senaste uppdateras varje minut medan sidan syns (t.ex. kvitton från telefonen eller mejlen).
setInterval(() => { if (huvudSyns() && !document.hidden && !visareSyns()) laddaSenaste(); }, UPPDATERA_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden && huvudSyns()) laddaSenaste(); });

// ---------- Bildvisare ----------

let pdfUrl = null;

async function visaBild(fileId, vernr, rubrik) {
  $('visare').classList.remove('dold');
  $('visareRubrik').textContent = rubrik || vernr;
  $('visareYta').classList.remove('zoom');
  $('visareBild').classList.add('dold');
  $('visarePdf').classList.add('dold');
  $('visareLaddar').classList.remove('dold');
  $('visareText').textContent = 'Hämtar ' + vernr + '…';
  try {
    const r = await anropa({ action: 'bild', nyckel: lagra.get('nyckel'), fileId: fileId, original: true });
    if (!r.ok) throw new Error(r.fel);
    if (!visareSyns()) return;
    if (r.mimeType === 'application/pdf') {
      const bytes = Uint8Array.from(atob(r.data), c => c.charCodeAt(0));
      pdfUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      $('visarePdf').src = pdfUrl + '#view=FitH';
      $('visareLaddar').classList.add('dold');
      $('visarePdf').classList.remove('dold');
    } else {
      $('visareBild').onload = () => {
        $('visareLaddar').classList.add('dold');
        $('visareBild').classList.remove('dold');
      };
      $('visareBild').src = 'data:' + r.mimeType + ';base64,' + r.data;
    }
  } catch (e) {
    $('visareText').textContent = 'Bilden kunde inte hämtas: ' + e.message;
  }
}

function stangVisare() {
  $('visare').classList.add('dold');
  $('visareBild').src = '';
  $('visarePdf').src = 'about:blank';
  if (pdfUrl) { URL.revokeObjectURL(pdfUrl); pdfUrl = null; }
}
$('stang').onclick = stangVisare;
$('visareBild').onclick = () => $('visareYta').classList.toggle('zoom');
$('visare').addEventListener('click', e => { if (e.target === $('visare') || e.target === $('visareYta')) stangVisare(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && visareSyns()) stangVisare(); });

// ---------- Hjälpfunktioner ----------

async function anropa(body) {
  // Ingen Content-Type anges, så webbläsaren skickar text/plain och slipper en extra förfrågan (CORS).
  const r = await fetch(SKRIPT_URL, { method: 'POST', body: JSON.stringify(body) });
  return r.json();
}

function belopp(n) {
  return Number(n).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function tidsstampel() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' '
    + p(d.getHours()) + '.' + p(d.getMinutes()) + '.' + p(d.getSeconds());
}

function when(ms) {
  if (!ms) return '';
  const d = new Date(ms), nu = new Date();
  const p = n => String(n).padStart(2, '0');
  const klock = p(d.getHours()) + ':' + p(d.getMinutes());
  const dag = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((dag(nu) - dag(d)) / 864e5);
  if (diff === 0) return 'idag ' + klock;
  if (diff === 1) return 'igår ' + klock;
  return d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }).replace('.', '');
}

// ---------- Start ----------
// Ligger sist i filen så att alla variabler hunnit skapas innan sidan startar.

if (harGiltigNyckel()) {
  visaHuvud();
  kontrolleraNyckel();
} else {
  visaInloggning();
}
