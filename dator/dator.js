/*
  Kvittoappen – dator.js (datorsidan)
  VERSION 5.10
  5.10 – Rutan överst visar dina ändringar ("Dina ändringar: brutto: 197,70 → 157,70"), även efter omladdning. Kräver Kod.gs 5.09.
  5.09 – Kvitton som läses in medan granskningen pågår läggs sist i högen (varje minut och när högen
         tar slut), och "Kvitto X av Y" räknas upp.
  5.08 – Varje fil får ett id (filId) som följer med vid Försök igen, så att servern aldrig läser in
         samma fil två gånger. Kräver Kod.gs 5.07.
  5.07 – Granskning med Claude: kvitton med anmärkning (inte grönmarkerade), avvisade kvitton och kvitton där
         datum, säljare, belopp, valuta, moms eller momstyp ändrats kan inte godkännas direkt. Knappen blir
         "Låt Claude kontrollera"; kvittot läggs sist i högen och kommer tillbaka med Claudes svar.
         Momsen räknas om direkt när brutto ändras (en momssats). Vad som saknas står i den gråtonade knappen.
         Ring överst när något sparas eller kontrolleras. Dubblettstatus uppdateras direkt i högen.
         Fältet "Dragits i SEK".
  5.06 – Dubbletter: NY (orange ram) och TIDIGARE ovanför bilderna.
  5.05 – Granskning: "Kvitto 3 av 10" överst. Inklistrade skärmdumpar sparas bara lokalt om de inte
         kunde sparas i Drive (ingen spara-ruta i onödan).
  5.04 – Utländsk valuta: brutto och valuta låsta som på kvittot ("ändra" låser upp), markören
         i Belopp SEK. Enter på "Högen är tom" går tillbaka till Kvittologg.
  5.03 – Granskning: belopp godtas med kr, SEK och €. Valuta med förslag (SEK, EUR, USD, GBP, NOK).
         Egen autofyll för projekt: hittar befintliga projekt oavsett ordningen på orden, Enter eller
         Tab fyller i, "Nytt projekt" visas när inget matchar. Avvisade kvitton kan få en ny bild
         (dra och släpp, välj fil eller klistra in) som läses av Claude och fyller i samma rad.
         Laddningsanimation. Antalet att granska räknas ner direkt när man lämnar granskningen.
  5.02 – Ett makulerat kvitto tas bort som original för dubbletter längre fram i högen.
  5.01 – Granskningsvyn (etapp 5). Alla kvitton med status Ej granskad eller Avvisad – fyll i, äldst först.
         Godkänn (Enter), Hoppa över (→), Makulera med orsak, Esc tillbaka. Det godkända sparas i
         bakgrunden medan nästa kvitto visas; misslyckas sparningen läggs kvittot tillbaka i högen.
         Dubbletter visas bredvid varandra. Bekräftelse med antal när högen är tom.
  3.02 – Senaste: källan och beloppet ligger i fasta kolumner så att de hamnar i linje.
         Skickas nu: sidfoten visar bara "4 av 5 skickade"; pilarna syns först när listan har fler än tre filer.
  3.01 – Första versionen. Filer dras och släpps (var som helst i fönstret), väljs med "Välj filer"
         eller klistras in med Cmd+V. Inklistrade bilder sparas först som "Skärmdump ÅÅÅÅ-MM-DD HH.MM.SS.png"
         i Hämtade filer. Varje fil får eget ver.nr och källan Dator. Kontot gäller filerna som släpps.
         "Skickas nu" har tre rader och pilar; filer som inte sparats ligger kvar med Försök igen.
         Senaste anpassar antalet rader efter fönstret, bläddras med pilar och uppdateras varje minut.
         Bildvisare för bilder och pdf. Samma inloggning som telefonappen.
*/
const VERSION = '5.10';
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
const harFiler = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') >= 0
  && $('granskvy').classList.contains('dold');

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
  if (!huvudSyns() || visareSyns() || !$('granskvy').classList.contains('dold')) return;
  const filer = Array.from((e.clipboardData && e.clipboardData.files) || []);
  if (!filer.length) return;
  e.preventDefault();
  taEmot(filer, true);
});

// Lägger filerna i kön. Inklistrade bilder utan eget namn (skärmdumpar) sparas först lokalt.
function nyttId() {
  try { return crypto.randomUUID(); } catch (e) { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12); }
}

async function taEmot(filer, inklistrat) {
  if (!filer.length) return;
  if (!ko.length) klara = 0;
  const valtKonto = konto;
  const poster = filer.map(f => {
    const skarmdump = inklistrat && f.type.indexOf('image/') === 0 && (!f.name || /^image\.\w+$/i.test(f.name));
    const namn = skarmdump ? 'Skärmdump ' + tidsstampel() + '.' + (f.type.split('/')[1] || 'png') : f.name;
    const post = { id: ++postId, filId: nyttId(), namn: namn, konto: valtKonto, status: 'forbereds', text: '', fil: null,
                   kopia: skarmdump ? f : null };   // skärmdumpar sparas lokalt bara om de inte kunde sparas
    ko.push(post);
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
        const r = await anropa({ action: 'kvitto', nyckel: lagra.get('nyckel'), fil: post.fil, filId: post.filId,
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
        if (post.kopia) { sparaLokalt(post.namn, post.kopia); post.kopia = null; post.text += ' En kopia ligger i Hämtade filer.'; }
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
  $('granskaText').textContent = data.ogranskade ? data.ogranskade + ' väntar på granskning' : 'Allt är granskat';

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

// ---------- Granskning ----------
// Ett kvitto i taget. Godkänt eller makulerat sparas i bakgrunden medan nästa kvitto visas.

const G = { poster: [], i: 0, orig: '', sess: null, sparKo: Promise.resolve(), bilder: {}, pdfUrlar: [], kategori: '', konto: '' };
const fmt = n => (n === null || n === undefined || n === '') ? '' : Number(n).toFixed(2).replace('.', ',');
const tal = s => { const v = String(s || '').replace(/[^\d,.\-]/g, '').replace(',', '.'); return v === '' ? null : Number(v); };
const LADDRING = '<div class="gladdring"><svg viewBox="51.2 51.2 409.6 409.6"><circle cx="256" cy="256" r="184" fill="none" stroke="rgba(245,245,229,.22)" stroke-width="24"/>'
  + '<circle class="framsteg" cx="256" cy="256" r="184" fill="none" stroke="#F38E30" stroke-width="24" stroke-linecap="round" stroke-dasharray="1156.1" stroke-dashoffset="1156.1" transform="rotate(-90 256 256)"/>'
  + '<path d="M193 146H319V358L308.5 344L298 358L287.5 344L277 358L266.5 344L256 358L245.5 344L235 358L224.5 344L214 358L203.5 344L193 358Z" fill="#F5F5E5"/>'
  + '<g stroke-linecap="round" stroke-width="13"><path d="M216 192H296" stroke="#3A3A3A"/><path d="M216 226H265.6" stroke="#3A3A3A"/><path d="M216 260H296" stroke="#3A3A3A"/><path d="M216 308H296" stroke="#F38E30"/></g></svg><span>TEXT</span></div>';
const laddring = text => LADDRING.replace('TEXT', text);
const granskaSyns = () => !$('granskvy').classList.contains('dold');

$('granska').onclick = oppnaGranskning;
$('gStang').onclick = stangGranskning;
$('gKlarTillbaka').onclick = stangGranskning;

async function oppnaGranskning() {
  if (document.activeElement) document.activeElement.blur();
  $('granskvy').classList.remove('dold');
  ['gYta', 'gKlar'].forEach(id => $(id).classList.add('dold'));
  $('gLaddar').classList.remove('dold');
  $('gLaddar').innerHTML = laddring('Hämtar kvitton…');
  G.sess = { godk: 0, andr: 0, mak: 0, hopp: 0 };
  try {
    const r = await anropa({ action: 'granska', nyckel: lagra.get('nyckel') });
    if (!r.ok) {
      if (String(r.fel).startsWith('INLOGGNING')) { stangGranskning(); loggaUt(r.fel.replace('INLOGGNING: ', '')); return; }
      throw new Error(r.fel);
    }
    G.poster = r.poster || [];
    G.i = 0;
    G.totalt = G.poster.length;
    $('gMomstyp').innerHTML = '<option value="">Välj…</option>' + r.momstyper.map(m => '<option>' + m + '</option>').join('');
    G.projekt = r.projekt || [];
    $('gKategori').innerHTML = '';
    r.kategorier.forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gchip'; b.textContent = k; b.dataset.v = k;
      b.onclick = () => { G.kategori = G.kategori === k ? '' : k; ritaKategori(); uppdatera(); };
      $('gKategori').append(b);
    });
    $('gLaddar').classList.add('dold');
    if (!G.poster.length) visaKlar(); else visaPost();
  } catch (e) {
    $('gLaddar').innerHTML = '<span class="gliten" style="font-size:14px">Kunde inte hämta kvittona: ' + e.message + '</span>';
  }
}

function stangGranskning() {
  $('granskvy').classList.add('dold');
  // Antalet räknas ner direkt; den riktiga siffran hämtas i bakgrunden.
  if (senasteData && G.sess) {
    const kvar = Math.max(0, (senasteData.ogranskade || 0) - G.sess.godk - G.sess.mak);
    senasteData.ogranskade = kvar;
    $('antal').textContent = kvar;
    $('antal').classList.toggle('dold', !kvar);
    $('granskaText').textContent = kvar ? kvar + ' väntar på granskning' : 'Allt är granskat';
  }
  G.pdfUrlar.forEach(u => URL.revokeObjectURL(u)); G.pdfUrlar = [];
  G.sparKo.then(() => laddaSenaste());
}

function aktuell() { return G.poster[G.i]; }

// Användarens ändringar enligt kommentaren ("Ändrat vid granskning: …"), visas i rutan överst.
function dinaAndringar(p) {
  const d = String(p.kommentar || '').split(' · ').find(x => x.indexOf('Ändrat vid granskning: ') === 0);
  return d ? ' · Dina ändringar: ' + d.slice('Ändrat vid granskning: '.length) : '';
}

const RAKNING = () => 'Kvitto ' + Math.min(G.i + 1, G.totalt) + ' av ' + G.totalt;

// ---------- Nya kvitton under granskningen ----------
// Kvitton som läses in medan granskningen pågår läggs sist i högen (varje minut och när högen tar slut).
let fyllPaPagar = false;
async function fyllPa() {
  if (fyllPaPagar || !granskaSyns() || !G.sess) return;
  fyllPaPagar = true;
  try {
    const r = await anropa({ action: 'granska', nyckel: lagra.get('nyckel') });
    if (!r.ok || !granskaSyns()) return;
    const finns = new Set(G.poster.map(p => p.vernr));
    const nya = (r.poster || []).filter(p => !finns.has(p.vernr));
    if (!nya.length) return;
    const varKlar = G.i >= G.poster.length;
    G.poster.push(...nya);
    G.totalt += nya.length;
    if (r.projekt) G.projekt = r.projekt;
    if (varKlar) visaPost();
    else $('gRakning').textContent = RAKNING();
  } catch (e) { /* försök igen vid nästa tillfälle */ } finally {
    fyllPaPagar = false;
  }
}
setInterval(fyllPa, 60000);


function visaPost() {
  const p = aktuell();
  $('gRakning').textContent = 'Kvitto ' + Math.min(G.i + 1, G.totalt) + ' av ' + G.totalt;
  $('gYta').classList.remove('dold');
  $('gKlar').classList.add('dold');
  avbrytMakulera();
  const avvisad = p.status === 'Avvisad – fyll i';
  $('gRubrik').textContent = p.vernr + ' · ' + (p.saljare || (avvisad ? 'Avvisad' : 'Okänd säljare'));
  const datumText = p.datum ? new Date(p.datum + 'T12:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '') : 'Datum saknas';
  $('gUnder').textContent = datumText + ' · ' + (p.kalla || 'okänd källa') + ' · ' + (p.dubblett ? 'Möjlig dubblett' : p.status);

  G.konto = p.betalsatt || '';
  $('gBetalning').textContent = p.betalning ? 'Betalt med ' + p.betalning : '';
  $('gUtlagg').checked = !!p.utlagg;
  $('gDatum').value = p.datum; $('gSaljare').value = p.saljare;
  $('gBrutto').value = fmt(p.brutto); $('gValuta').value = p.valuta;
  $('gBeloppSek').value = fmt(p.beloppSek);
  $('gMomstyp').value = p.momstyp;
  $('gProjekt').value = p.projekt;
  $('gM25').value = fmt(p.moms25); $('gM12').value = fmt(p.moms12); $('gM6').value = fmt(p.moms6);
  G.kategori = p.kategori; ritaKategori();
  $('gDeltagare').value = p.deltagare; $('gSyfte').value = p.syfte;
  $('gKommentar').value = p.kommentar;
  $('gBeskrivning').value = p.beskrivning; $('gMomsreg').value = p.momsregnr;
  $('gMomsRad').classList.add('dold');
  stangForslag();

  // Flagga överst
  const fl = $('gFlagga');
  if (p.kontroll) { fl.className = 'gflagga'; fl.innerHTML = '<span class="gring"></span>Claude kontrollerar dina ändringar…'; }
  else if (p.fel) { fl.className = 'gflagga rod'; fl.textContent = '✗ ' + p.fel; }
  else if (p.claude && p.claude.ok) { fl.className = 'gflagga gron'; fl.textContent = '✓ Claude har kontrollerat: ser rätt ut' + dinaAndringar(p); }
  else if (p.claude) { fl.className = 'gflagga'; fl.textContent = '! Claude: ' + p.claude.anm + dinaAndringar(p); }
  else if (avvisad) { fl.className = 'gflagga rod'; fl.textContent = '✗ Claude kunde inte läsa kvittot. Fyll i fälten eller makulera. ' + (p.kommentar || ''); }
  else if (p.dubblett) { fl.className = 'gflagga'; fl.textContent = '! Möjlig dubblett av ' + p.dubblett.vernr + ' (' + (p.dubblett.saljare || '') + ', ' + p.dubblett.status.toLowerCase() + '). Samma datum, belopp och valuta.'; }
  else if (p.kontrollera) { fl.className = 'gflagga'; fl.textContent = '! Att kontrollera: ' + p.kontrollera + dinaAndringar(p); }
  else if (dinaAndringar(p)) { fl.className = 'gflagga gron'; fl.textContent = '✓ Claude har kontrollerat dina ändringar' + dinaAndringar(p); }
  else { fl.className = 'gflagga gron'; fl.textContent = '✓ Inget att kontrollera enligt Claude'; }

  // Knappar: vid dubblett är "Makulera den här" förvalt
  $('gBehall').classList.toggle('dold', !p.dubblett);


  // Utländsk valuta: brutto och valuta ligger kvar som på kvittot, bara beloppet i SEK fylls i.
  const utlandsk = !!p.valuta && p.valuta.toUpperCase() !== 'SEK' && p.brutto !== null;
  $('gBrutto').readOnly = utlandsk; $('gValuta').readOnly = utlandsk;
  $('gLasUpp').classList.toggle('dold', !utlandsk);
  ritaKonto2();
  uppdatera();
  G.orig = JSON.stringify(lasFalt());
  uppdatera();  // en gång till: knappen jämför med G.orig
  if (utlandsk) setTimeout(() => { if (aktuell() === p) $('gBeloppSek').focus(); }, 250);
  visaBilder(p);
  forladda(G.poster[G.i + 1]);
  const yta = $('gYta');
  yta.classList.add('in');
  requestAnimationFrame(() => requestAnimationFrame(() => yta.classList.remove('in')));
}

function lasFalt() {
  return {
    datum: $('gDatum').value.trim(), saljare: $('gSaljare').value.trim(),
    brutto: $('gBrutto').value, valuta: $('gValuta').value.trim().toUpperCase(), beloppSek: $('gBeloppSek').value,
    kategori: G.kategori, momstyp: $('gMomstyp').value,
    moms25: $('gM25').value, moms12: $('gM12').value, moms6: $('gM6').value,
    betalsatt: G.konto, utlagg: $('gUtlagg').checked, projekt: $('gProjekt').value.trim(),
    deltagare: $('gDeltagare').value.trim(), syfte: $('gSyfte').value.trim(), kommentar: $('gKommentar').value.trim(),
    beskrivning: $('gBeskrivning').value.trim(), momsregnr: $('gMomsreg').value.trim()
  };
}

function ritaKategori() {
  document.querySelectorAll('#gKategori .gchip').forEach(b => b.classList.toggle('v', b.dataset.v === G.kategori));
}
function ritaKonto2() {
  document.querySelectorAll('#gKonto button').forEach(b => b.classList.toggle('v', b.dataset.v === G.konto));
}
document.querySelectorAll('#gKonto button').forEach(b => {
  b.onclick = e => { e.preventDefault(); G.konto = b.dataset.v; ritaKonto2(); uppdatera(); };
});

// Räknar om moms och netto, visar fält som behövs och markerar det som saknas.
function uppdatera() {
  const f = lasFalt();
  const sek = !f.valuta || f.valuta === 'SEK';
  $('gBeloppSek').disabled = sek;
  if (sek) $('gBeloppSek').value = f.brutto;
  const moms = (tal(f.moms25) || 0) + (tal(f.moms12) || 0) + (tal(f.moms6) || 0);
  const brutto = tal(f.brutto);
  $('gMomsText').textContent = 'Moms ' + fmt(moms) + (brutto !== null ? ' · Netto ' + fmt(brutto - moms) : '') + (sek ? '' : ' ' + f.valuta);
  $('gReprRad').classList.toggle('dold', f.kategori !== 'Representation');
  $('gUtlaggRad').classList.toggle('dold', f.betalsatt !== 'Privat');
  $('gUtlaggText').textContent = 'Bocka i när du fört över ' + (sek ? fmt(brutto) + ' kr' : 'beloppet') + ' från företagskontot till dig själv.';
  $('gBruttoEtikett').textContent = sek ? 'Brutto' : 'Brutto (' + f.valuta + ')';
  $('gBrutto').title = $('gBrutto').readOnly ? 'Som på kvittot. Klicka på ändra om Claude läst fel.' : '';

  const saknas = [];
  const krav = (id, villkor, namn) => { $(id).classList.toggle('mark', villkor); if (villkor) saknas.push(namn); };
  krav('gDatum', !/^\d{4}-\d{2}-\d{2}$/.test(f.datum), 'datum');
  krav('gSaljare', !f.saljare, 'säljare');
  krav('gBrutto', brutto === null || isNaN(brutto), 'brutto');
  krav('gValuta', !f.valuta, 'valuta');
  krav('gBeloppSek', !sek && (tal(f.beloppSek) === null || isNaN(tal(f.beloppSek))), 'dragits i SEK');
  krav('gMomstyp', !f.momstyp, 'momstyp');
  $('gKategori').classList.toggle('mark', !f.kategori); if (!f.kategori) saknas.push('kategori');
  if (f.kategori === 'Representation') { krav('gDeltagare', !f.deltagare, 'deltagare'); krav('gSyfte', !f.syfte, 'syfte'); }
  else { $('gDeltagare').classList.remove('mark'); $('gSyfte').classList.remove('mark'); }
  const p = aktuell();
  ritaKnapp(p, f, saknas);
  return saknas;
}
['gDatum', 'gSaljare', 'gBrutto', 'gValuta', 'gBeloppSek', 'gMomstyp', 'gM25', 'gM12', 'gM6', 'gDeltagare', 'gSyfte', 'gBeskrivning', 'gMomsreg', 'gUtlagg']
  .forEach(id => { $(id).addEventListener('input', uppdatera); $(id).addEventListener('change', uppdatera); });
// Momsen räknas om direkt när brutto ändras på ett kvitto med en enda svensk momssats.
$('gBrutto').addEventListener('input', () => {
  const b = tal($('gBrutto').value);
  if (b === null || isNaN(b) || $('gMomstyp').value !== 'Svensk moms') return;
  const satser = [['gM25', 0.25], ['gM12', 0.12], ['gM6', 0.06]].filter(([id]) => (tal($(id).value) || 0) !== 0);
  if (satser.length !== 1) return;
  const [id, s] = satser[0];
  $(id).value = fmt(Math.round(b * s / (1 + s) * 100) / 100);
  uppdatera();
});
$('gLasUpp').onclick = () => {
  $('gBrutto').readOnly = false; $('gValuta').readOnly = false;
  $('gLasUpp').classList.add('dold'); uppdatera(); $('gBrutto').focus();
};
$('gMomsVisa').onclick = () => $('gMomsRad').classList.toggle('dold');

// ---------- Autofyll för projekt ----------
// Hittar befintliga projekt där alla skrivna ord finns med, i valfri ordning.

G.projekt = [];
let forslag = [], forslagVal = -1;
const projNyckel = s => String(s).toLowerCase().replace(/[^a-z0-9åäöæøü]/g, '');

function visaForslag() {
  const text = $('gProjekt').value.trim();
  const ord = text.toLowerCase().split(/\s+/).filter(Boolean);
  const box = $('gForslag');
  if (!ord.length) { stangForslag(); return; }
  forslag = G.projekt.filter(p => ord.every(o => p.toLowerCase().indexOf(o) >= 0)).slice(0, 6);
  forslagVal = forslag.length ? 0 : -1;
  box.innerHTML = '';
  forslag.forEach((p, i) => {
    const d = document.createElement('div');
    d.textContent = p;
    d.onmousedown = e => { e.preventDefault(); valjForslag(i); };
    box.append(d);
  });
  if (!forslag.some(p => projNyckel(p) === projNyckel(text))) {
    const ny = document.createElement('div');
    ny.className = 'ny';
    ny.textContent = 'Nytt projekt: ' + text;
    box.append(ny);
  }
  markeraForslag();
  box.classList.remove('dold');
}
function markeraForslag() {
  Array.from($('gForslag').children).forEach((d, i) => d.classList.toggle('v', i === forslagVal));
}
function valjForslag(i) {
  if (forslag[i]) $('gProjekt').value = forslag[i];
  stangForslag();
}
function stangForslag() { $('gForslag').classList.add('dold'); forslag = []; forslagVal = -1; }

$('gProjekt').addEventListener('input', visaForslag);
$('gProjekt').addEventListener('blur', () => {
  // Samma projekt med annan stavning (stora/små bokstäver, mellanslag) får den befintliga stavningen.
  const v = $('gProjekt').value.trim();
  const traff = G.projekt.find(p => projNyckel(p) === projNyckel(v));
  if (traff) $('gProjekt').value = traff;
  setTimeout(stangForslag, 100);
});
$('gProjekt').addEventListener('keydown', e => {
  const oppen = !$('gForslag').classList.contains('dold') && forslag.length;
  if (e.key === 'ArrowDown' && oppen) { e.preventDefault(); forslagVal = Math.min(forslag.length - 1, forslagVal + 1); markeraForslag(); }
  else if (e.key === 'ArrowUp' && oppen) { e.preventDefault(); forslagVal = Math.max(0, forslagVal - 1); markeraForslag(); }
  else if ((e.key === 'Enter' || e.key === 'Tab') && oppen && forslagVal >= 0) {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); }
    valjForslag(forslagVal);
  } else if (e.key === 'Escape' && !$('gForslag').classList.contains('dold')) {
    e.stopPropagation(); stangForslag();
  }
});

// ---------- Bilder i granskningen ----------

function hamtaBildData(fileId) {
  if (!fileId) return Promise.reject(new Error('ingen fil'));
  if (!G.bilder[fileId]) {
    G.bilder[fileId] = anropa({ action: 'bild', nyckel: lagra.get('nyckel'), fileId: fileId, original: true })
      .then(r => { if (!r.ok) throw new Error(r.fel); return r; })
      .catch(e => { delete G.bilder[fileId]; throw e; });
  }
  return G.bilder[fileId];
}
function forladda(p) {
  if (!p) return;
  hamtaBildData(p.fileId).catch(() => {});
  if (p.dubblett) hamtaBildData(p.dubblett.fileId).catch(() => {});
}

function visaBilder(p) {
  const yta = $('gBild');
  yta.innerHTML = '';
  if (p.status === 'Avvisad – fyll i') yta.append(nyBildRad());
  const rutor = [{ fileId: p.fileId, ny: true, etikett: p.dubblett ? 'NY · ' + p.vernr + ' · ' + (p.kalla || '') : '' }];
  if (p.dubblett) rutor.push({ fileId: p.dubblett.fileId, etikett: 'TIDIGARE · ' + p.dubblett.vernr + ' · ' + (p.dubblett.status || '').toLowerCase() });
  rutor.forEach(rr => {
    const ruta = document.createElement('div');
    ruta.className = 'gruta';
    if (rr.etikett) { const e = document.createElement('span'); e.className = 'getikett' + (rr.ny ? ' ny' : ''); e.textContent = rr.etikett; ruta.append(e); }
    const laddar = document.createElement('div'); laddar.innerHTML = laddring('Hämtar bilden…');
    ruta.append(laddar);
    yta.append(ruta);
    hamtaBildData(rr.fileId).then(r => {
      if (aktuell() !== p) return;
      laddar.remove();
      if (r.mimeType === 'application/pdf') {
        const bytes = Uint8Array.from(atob(r.data), c => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        G.pdfUrlar.push(url);
        const f = document.createElement('iframe'); f.src = url + '#view=FitH'; if (p.dubblett && rr.ny) f.className = 'ny'; ruta.append(f);
      } else {
        const img = document.createElement('img'); img.src = 'data:' + r.mimeType + ';base64,' + r.data;
        if (p.dubblett && rr.ny) img.className = 'ny';
        img.onclick = () => zooma(img.src);
        ruta.append(img);
      }
    }).catch(e => { laddar.className = 'gladdar'; laddar.textContent = rr.fileId ? 'Bilden kunde inte hämtas: ' + e.message : 'Ingen fil kopplad till raden.'; });
  });
}

// ---------- Ny bild till ett avvisat kvitto ----------

function arAvvisad() { const p = aktuell(); return !!p && p.status === 'Avvisad – fyll i' && !$('gYta').classList.contains('dold'); }

function nyBildRad() {
  const rad = document.createElement('div');
  rad.className = 'gnybild';
  rad.innerHTML = '<span>Släpp eller klistra in en ny bild här</span>';
  const b = document.createElement('button');
  b.className = 'pill'; b.style.padding = '8px 16px'; b.textContent = 'Välj fil';
  b.onclick = () => $('gNyFil').click();
  rad.append(b);
  return rad;
}
$('gNyFil').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) nyBild(f, false); };

async function nyBild(f, inklistrad) {
  const p = aktuell();
  if (!p) return;
  let namn = f.name;
  const skarmdump = inklistrad && f.type.indexOf('image/') === 0 && (!f.name || /^image\.\w+$/i.test(f.name));
  if (skarmdump) namn = 'Skärmdump ' + tidsstampel() + '.' + (f.type.split('/')[1] || 'png');
  $('gBild').innerHTML = '<div class="gruta">' + laddring('Claude läser den nya bilden…') + '</div>';
  try {
    const fil = await forbered(f, namn);
    fil.kalla = 'Dator';
    const r = await anropa({ action: 'nytt_underlag', nyckel: lagra.get('nyckel'), vernr: p.vernr, fil: fil });
    if (!r.ok) throw new Error(r.fel);
    if (aktuell() !== p) return;
    if (r.avvisad) {
      p.kommentar = r.post ? r.post.kommentar : p.kommentar;
      visaPost();
      visaFel('Den nya bilden gick inte heller att läsa: ' + r.orsak);
      return;
    }
    Object.assign(p, r.post);
    delete p.fel;
    visaPost();
  } catch (e) {
    visaPost();
    if (skarmdump) sparaLokalt(namn, f);
    visaFel('Den nya bilden kunde inte läsas in: ' + e.message + (skarmdump ? ' En kopia ligger i Hämtade filer.' : ''));
  }
}

// Dra och släpp när granskningen är öppen: bara på bilden, och bara för avvisade kvitton.
document.addEventListener('dragover', e => {
  if (!granskaSyns()) return;
  e.preventDefault();
  const pa = arAvvisad() && $('gBild').contains(e.target);
  e.dataTransfer.dropEffect = pa ? 'copy' : 'none';
  $('gBild').classList.toggle('drar', pa);
});
document.addEventListener('dragleave', e => { if (granskaSyns() && !$('gBild').contains(e.relatedTarget)) $('gBild').classList.remove('drar'); });
document.addEventListener('drop', e => {
  if (!granskaSyns()) return;
  e.preventDefault();
  $('gBild').classList.remove('drar');
  if (arAvvisad() && $('gBild').contains(e.target) && e.dataTransfer.files[0]) nyBild(e.dataTransfer.files[0], false);
});
document.addEventListener('paste', e => {
  if (!granskaSyns() || !arAvvisad()) return;
  const f = (e.clipboardData && e.clipboardData.files || [])[0];
  if (f) { e.preventDefault(); nyBild(f, true); }
});

function zooma(src) {
  const z = document.createElement('div');
  z.className = 'gzoom';
  z.innerHTML = '<img src="' + src + '">';
  z.onclick = () => z.remove();
  document.body.append(z);
}

// ---------- Granskning med Claude ----------
// Kvitton med anmärkning, avvisade kvitton och kvitton där viktiga uppgifter ändrats går via Claude.

const VIKTIGA = ['datum', 'saljare', 'brutto', 'valuta', 'moms25', 'moms12', 'moms6', 'momstyp'];
const BELOPPSFALT = ['brutto', 'moms25', 'moms12', 'moms6'];

function anmarkningar(p) {
  return String(p.kontrollera || '').split(',').map(x => x.trim()).filter(x => x && x !== 'möjlig dubblett');
}
function behoverClaude(p, f) {
  if (!p) return false;
  if (p.status === 'Avvisad – fyll i' || anmarkningar(p).length) return true;
  let o = {};
  try { o = JSON.parse(G.orig || '{}'); } catch (e) { o = {}; }
  return VIKTIGA.some(n => BELOPPSFALT.indexOf(n) >= 0
    ? (tal(o[n]) || 0).toFixed(2) !== (tal(f[n]) || 0).toFixed(2)
    : String(o[n] || '').trim().toUpperCase() !== String(f[n] || '').trim().toUpperCase());
}

function ritaKnapp(p, f, saknas) {
  const k = $('gGodkann');
  k.classList.remove('saknar', 'claude');
  if (p && p.kontroll) { k.disabled = true; k.textContent = 'Claude kontrollerar…'; $('gBehall').disabled = true; return; }
  if (p && p.dubblett) {
    k.disabled = false; k.innerHTML = 'Makulera den här <kbd>Enter</kbd>';
    $('gBehall').disabled = !!saknas.length;
    $('gBehall').textContent = behoverClaude(p, f) ? 'Behåll – låt Claude kontrollera' : 'Behåll båda';
    return;
  }
  if (saknas.length) { k.disabled = true; k.classList.add('saknar'); k.textContent = 'Fyll i ' + saknas.join(', '); return; }
  k.disabled = false;
  if (behoverClaude(p, f)) { k.classList.add('claude'); k.innerHTML = 'Låt Claude kontrollera <kbd>Enter</kbd>'; }
  else k.innerHTML = 'Godkänn <kbd>Enter</kbd>';
}

function arbetar(d) {
  G.vantar = Math.max(0, (G.vantar || 0) + d);
  $('gArbetar').classList.toggle('dold', !G.vantar);
}

// Skickar kvittot till Claude, lägger det sist i högen och visar nästa.
function skickaTillClaude() {
  const p = aktuell();
  if (!p) return;
  const falt = lasFalt();
  p.kontroll = true;
  delete p.claude; delete p.fel;
  arbetar(1);
  anropa({ action: 'granska_claude', nyckel: lagra.get('nyckel'), vernr: p.vernr, falt: falt })
    .then(r => {
      if (!r.ok) {
        if (String(r.fel).startsWith('INLOGGNING')) { stangGranskning(); loggaUt(r.fel.replace('INLOGGNING: ', '')); return; }
        throw new Error(r.fel);
      }
      const dubb = p.dubblett;
      Object.assign(p, r.post);
      if (dubb) p.dubblett = dubb;
      p.claude = { ok: r.claudeOk, anm: r.anmarkning };
    })
    .catch(e => { Object.assign(p, falt); p.fel = 'Kontrollen misslyckades: ' + e.message; })
    .finally(() => {
      p.kontroll = false; arbetar(-1);
      if (!granskaSyns()) return;
      if (aktuell() === p) visaPost();
      else if (!$('gKlar').classList.contains('dold') && G.poster.indexOf(p) >= G.i) { G.i = G.poster.indexOf(p); visaPost(); }
    });
  const yta = $('gYta');
  yta.classList.add('ut');
  setTimeout(() => {
    yta.classList.remove('ut');
    G.poster.splice(G.i, 1);
    G.poster.push(p);
    visaPost();
  }, 200);
}

// ---------- Beslut ----------

function godkann() {
  const p = aktuell();
  if (!p) return;
  if (p.kontroll) return;
  if (p.dubblett) { beslut('makulera', 'Dubblett av ' + p.dubblett.vernr); return; }
  if (uppdatera().length) return;
  if (behoverClaude(p, lasFalt())) { skickaTillClaude(); return; }
  beslut('godkann');
}
$('gGodkann').onclick = godkann;
$('gBehall').onclick = () => {
  const p = aktuell();
  if (!p || p.kontroll || uppdatera().length) return;
  if (behoverClaude(p, lasFalt())) skickaTillClaude(); else beslut('godkann');
};
$('gHoppa').onclick = hoppa;
$('gMakulera').onclick = () => {
  $('gKnappar').classList.add('dold'); $('gMakRad').classList.remove('dold');
  $('gOrsak').value = ''; $('gOrsak').focus();
};
$('gMakAvbryt').onclick = avbrytMakulera;
$('gMakOk').onclick = () => { const o = $('gOrsak').value.trim(); if (o) beslut('makulera', o); else $('gOrsak').focus(); };
function avbrytMakulera() { $('gMakRad').classList.add('dold'); $('gKnappar').classList.remove('dold'); }

function hoppa() {
  if (!aktuell()) return;
  G.sess.hopp++;
  nasta();
}

function beslut(typ, orsak) {
  const p = aktuell();
  const falt = lasFalt();
  // Ett makulerat kvitto kan inte längre vara originalet till en dubblett längre fram i högen.
  // Dubbletter längre fram i högen som pekar på det här kvittot uppdateras direkt.
  G.poster.forEach(q => {
    if (!q.dubblett || q.dubblett.vernr !== p.vernr) return;
    if (typ === 'makulera') delete q.dubblett; else q.dubblett.status = 'Godkänd';
  });
  arbetar(1);
  const andrad = JSON.stringify(falt) !== G.orig;
  if (typ === 'godkann') { G.sess.godk++; if (andrad) G.sess.andr++; } else G.sess.mak++;
  if (falt.projekt && G.projekt.indexOf(falt.projekt) < 0) { G.projekt.push(falt.projekt); G.projekt.sort(); }
  delete p.fel;
  G.sparKo = G.sparKo.then(() => anropa({ action: 'granska_spara', nyckel: lagra.get('nyckel'), vernr: p.vernr, beslut: typ, orsak: orsak || '', falt: falt }))
    .then(r => {
      if (!r.ok) {
        if (String(r.fel).startsWith('INLOGGNING')) { stangGranskning(); loggaUt(r.fel.replace('INLOGGNING: ', '')); return; }
        throw new Error(r.fel);
      }
    })
    .finally(() => arbetar(-1))
    .catch(e => {
      // Sparningen misslyckades: kvittot läggs tillbaka sist i högen med felet överst.
      if (typ === 'godkann') { G.sess.godk--; if (andrad) G.sess.andr--; } else G.sess.mak--;
      Object.assign(p, falt, { fel: 'Sparades inte: ' + e.message });
      G.poster.push(p);
      visaFel(p.vernr + ' sparades inte: ' + e.message + ' Det ligger kvar i högen.');
      if (!$('gKlar').classList.contains('dold') && granskaSyns()) { G.i = G.poster.length - 1; visaPost(); }
    });
  nasta();
}

function nasta() {
  const yta = $('gYta');
  yta.classList.add('ut');
  setTimeout(() => {
    yta.classList.remove('ut');
    G.i++;
    if (G.i < G.poster.length) visaPost();
    else { visaKlar(); G.sparKo.then(() => { if (G.i < G.poster.length && granskaSyns()) visaPost(); }); }
  }, 200);
}

function visaKlar() {
  fyllPa();
  $('gRakning').textContent = '';
  $('gYta').classList.add('dold');
  $('gKlar').classList.remove('dold');
  const s = G.sess, n = s.godk + s.mak;
  if (!n) {
    $('gKlarRubrik').textContent = s.hopp ? 'Klart för nu' : 'Inget att granska';
    $('gKlarText').textContent = s.hopp ? 'Du hoppade över ' + s.hopp + (s.hopp === 1 ? ' kvitto.' : ' kvitton.') : 'Alla kvitton är redan granskade.';
    $('gKlarDetalj').textContent = '';
    return;
  }
  $('gKlarRubrik').textContent = 'Högen är tom';
  $('gKlarText').textContent = 'Du granskade ' + n + (n === 1 ? ' kvitto.' : ' kvitton.');
  $('gKlarDetalj').textContent = [
    (s.godk - s.andr) + (s.godk - s.andr === 1 ? ' godkänd direkt' : ' godkända direkt'), s.andr ? s.andr + ' ändrade' : '', s.mak ? s.mak + ' makulerade' : '',
    s.hopp ? s.hopp + ' överhoppade' : ''
  ].filter(Boolean).join(' · ');
}

let felTimer = null;
function visaFel(text) {
  $('gFel').textContent = text;
  $('gFel').classList.remove('dold');
  clearTimeout(felTimer);
  felTimer = setTimeout(() => $('gFel').classList.add('dold'), 8000);
}

// Tangenter: Enter godkänner, → hoppar över (utanför textfält), Esc stänger.
document.addEventListener('keydown', e => {
  if (!granskaSyns() || document.querySelector('.gzoom')) {
    if (e.key === 'Escape' && document.querySelector('.gzoom')) document.querySelector('.gzoom').remove();
    return;
  }
  const iFalt = ['INPUT', 'SELECT', 'TEXTAREA'].indexOf(document.activeElement.tagName) >= 0;
  const makulerar = !$('gMakRad').classList.contains('dold');
  if (e.key === 'Escape') { e.preventDefault(); if (makulerar) avbrytMakulera(); else stangGranskning(); return; }
  if ($('gYta').classList.contains('dold')) {
    if (e.key === 'Enter' && !$('gKlar').classList.contains('dold')) { e.preventDefault(); stangGranskning(); }
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey) {
    const knapp = document.activeElement;
    if (knapp.tagName === 'BUTTON' && $('granskvy').contains(knapp) && knapp !== $('gGodkann')) return;
    e.preventDefault();
    if (makulerar) $('gMakOk').click(); else godkann();
  } else if (e.key === 'ArrowRight' && !iFalt && !makulerar) {
    e.preventDefault(); hoppa();
  }
});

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
