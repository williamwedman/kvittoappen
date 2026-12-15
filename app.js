/*
  Kvittoappen – app.js (telefonappen)
  VERSION 2.003
  2.003 – Första versionen: inloggning med Google och enhetsnyckel, fota eller välj kvitto,
          kö för flera filer, lista över de senaste uppladdningarna.
*/
const VERSION = '2.003';
const KLIENT_ID = '127262526640-mlal4lu7kesl6s76gkn2s9gu7qaer6bl.apps.googleusercontent.com';
const SKRIPT_URL = 'https://script.google.com/macros/s/AKfycbyZNlcF9J7XRwk_ZH0QjkWCPD9FxYDb75tBj2tVSA2zVFTFBg6I_riFdYPVtStg3-Nigg/exec';

const $ = id => document.getElementById(id);
const lagra = {
  get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignoreras */ } },
  del: k => { try { localStorage.removeItem(k); } catch (e) { /* ignoreras */ } }
};

// ---------- Start ----------

$('versionText').textContent = 'v' + VERSION;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

if (harGiltigNyckel()) {
  visaApp();
  kontrolleraNyckel();
} else {
  visaInloggning();
}

// ---------- Inloggning ----------

function harGiltigNyckel() {
  return !!lagra.get('nyckel') && Number(lagra.get('giltigTill')) > Date.now();
}

function visaInloggning(meddelande) {
  $('app').classList.add('dold');
  $('sidfot').classList.add('dold');
  $('inloggning').classList.remove('dold');
  $('inloggningsfel').textContent = meddelande || '';
  startaGoogle();
}

function startaGoogle() {
  if (!window.google || !google.accounts) { setTimeout(startaGoogle, 200); return; }
  google.accounts.id.initialize({ client_id: KLIENT_ID, callback: inloggad });
  $('googleKnapp').innerHTML = '';
  google.accounts.id.renderButton($('googleKnapp'), { theme: 'filled_blue', size: 'large', text: 'signin_with', locale: 'sv' });
}

async function inloggad(googleSvar) {
  $('inloggningsfel').textContent = 'Loggar in…';
  try {
    const r = await anropa({ action: 'login', idToken: googleSvar.credential });
    if (!r.ok) throw new Error(r.fel);
    lagra.set('nyckel', r.nyckel);
    lagra.set('giltigTill', r.giltigTill);
    lagra.set('epost', r.epost);
    visaApp();
  } catch (e) {
    $('inloggningsfel').textContent = 'Inloggningen misslyckades: ' + e.message;
  }
}

async function kontrolleraNyckel() {
  try {
    const r = await anropa({ action: 'kontroll', nyckel: lagra.get('nyckel') });
    if (!r.ok && String(r.fel).startsWith('INLOGGNING')) loggaUt(r.fel.replace('INLOGGNING: ', ''));
  } catch (e) { /* ingen uppkoppling – försök igen vid uppladdning */ }
}

function loggaUt(meddelande) {
  ['nyckel', 'giltigTill', 'epost'].forEach(lagra.del);
  visaInloggning(meddelande);
}
$('loggaUt').onclick = () => loggaUt('Du är utloggad från den här telefonen.');

function visaApp() {
  $('inloggning').classList.add('dold');
  $('app').classList.remove('dold');
  $('sidfot').classList.remove('dold');
  $('inloggadSom').textContent = 'Inloggad som ' + lagra.get('epost') + ' till '
    + new Date(Number(lagra.get('giltigTill'))).toLocaleDateString('sv-SE');
  ritaLista();
}

// ---------- Uppladdning ----------

let ko = Promise.resolve();

$('kamera').onchange = e => { hantera(e.target.files); e.target.value = ''; };
$('galleri').onchange = e => { hantera(e.target.files); e.target.value = ''; };

function hantera(filer) {
  const projekt = $('projekt').value.trim();
  const betalsatt = $('betalsatt').value;
  $('projekt').value = '';
  $('betalsatt').value = '';
  Array.from(filer).forEach(f => {
    const post = laggTillPost({ rad1: f.name, rad2: 'Väntar…', klass: '' });
    ko = ko.then(() => skicka(f, post, projekt, betalsatt));
  });
}

async function skicka(f, post, projekt, betalsatt) {
  try {
    uppdateraPost(post, { rad2: 'Förbereder bilden…' });
    const fil = await forbered(f);
    uppdateraPost(post, { rad2: 'Claude läser kvittot…' });
    const r = await anropa({ action: 'kvitto', nyckel: lagra.get('nyckel'), fil: fil, projekt: projekt, betalsatt: betalsatt });
    if (!r.ok) {
      if (String(r.fel).startsWith('INLOGGNING')) { loggaUt(r.fel.replace('INLOGGNING: ', '')); }
      throw new Error(r.fel);
    }
    uppdateraPost(post, {
      rad1: r.vernr + '  ' + r.saljare,
      rad2: belopp(r.brutto) + ' ' + r.valuta + (r.att_kontrollera ? ' – kontrollera: ' + r.att_kontrollera : ''),
      klass: r.att_kontrollera ? 'varn' : 'ok'
    });
  } catch (e) {
    uppdateraPost(post, { rad2: 'Fel: ' + e.message, klass: 'fel' });
  }
}

async function anropa(body) {
  // Ingen Content-Type anges, så webbläsaren skickar text/plain och slipper en extra förfrågan (CORS).
  const r = await fetch(SKRIPT_URL, { method: 'POST', body: JSON.stringify(body) });
  return r.json();
}

async function forbered(f) {
  if (f.type === 'application/pdf') {
    if (f.size > 20e6) throw new Error('pdf-filen är för stor (max 20 MB)');
    return { namn: f.name, mimeType: f.type, data: await base64(f) };
  }
  if (!f.type.startsWith('image/')) throw new Error('bara bilder och pdf stöds');
  const bild = await createImageBitmap(f);
  const skala = Math.min(1, 2000 / Math.max(bild.width, bild.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bild.width * skala);
  c.height = Math.round(bild.height * skala);
  c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
  return { namn: f.name, mimeType: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.85).split(',')[1] };
}

function base64(f) {
  return new Promise((ok, fel) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.split(',')[1]);
    r.onerror = fel;
    r.readAsDataURL(f);
  });
}

function belopp(n) {
  return Number(n).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ---------- Lista över senaste ----------

function hamtaLista() {
  try { return JSON.parse(lagra.get('senaste') || '[]'); } catch (e) { return []; }
}

function sparaLista(lista) {
  lagra.set('senaste', JSON.stringify(lista.slice(0, 15)));
}

function laggTillPost(post) {
  post.id = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  post.tid = new Date().toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' });
  const lista = hamtaLista();
  lista.unshift(post);
  sparaLista(lista);
  ritaLista();
  return post.id;
}

function uppdateraPost(id, andringar) {
  const lista = hamtaLista();
  const p = lista.find(x => x.id === id);
  if (p) Object.assign(p, andringar);
  sparaLista(lista);
  ritaLista();
}

function ritaLista() {
  const lista = hamtaLista();
  $('lista').innerHTML = '';
  if (!lista.length) {
    $('lista').innerHTML = '<div class="post"><div class="rad2">Inga kvitton än.</div></div>';
    return;
  }
  lista.forEach(p => {
    const el = document.createElement('div');
    el.className = 'post ' + (p.klass || '');
    const r1 = document.createElement('div'); r1.className = 'rad1'; r1.textContent = p.rad1;
    const r2 = document.createElement('div'); r2.className = 'rad2'; r2.textContent = p.rad2 + (p.tid ? ' · ' + p.tid : '');
    el.append(r1, r2);
    $('lista').append(el);
  });
}
