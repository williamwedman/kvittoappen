/*
  Kvittoappen – app.js (telefonappen)
  VERSION 2.006
  2.006 – Varje kamerafoto sparas också i Hämtade filer på telefonen ("Kvitto ÅÅÅÅ-MM-DD HH.MM.SS.jpg"),
          i samma ögonblick som bilden tas. Avvisade kvitton visas i rött med ver.nr och orsak.
  2.005 – Rättar felet bakom svart kamera vid kallstart: appen startade kameran innan
          variablerna i koden hunnit skapas, vilket gav ett tyst fel.
        – Kameran startar pålitligt även vid kallstart: väntar tills appen syns, kontrollerar
          att bilden kommer och startar om automatiskt vid behov. Kameran stängs alltid när
          appen göms. Knappen "Starta kameran" visas bara om flera försök misslyckats.
  2.004 – Kameran inne i appen med egen slutarknapp. Appen startar i kameraläge.
          Bilden tas i full upplösning (ImageCapture) när telefonen stöder det.
          Ficklampa, statusrad, kameran stängs av när appen inte syns.
          Reserv: telefonens vanliga kamera om kameran inte kan startas.
  2.003 – Första versionen: inloggning med Google och enhetsnyckel, fota eller välj kvitto,
          kö för flera filer, lista över de senaste uppladdningarna.
*/
const VERSION = '2.006';
const KLIENT_ID = '127262526640-mlal4lu7kesl6s76gkn2s9gu7qaer6bl.apps.googleusercontent.com';
const SKRIPT_URL = 'https://script.google.com/macros/s/AKfycbyZNlcF9J7XRwk_ZH0QjkWCPD9FxYDb75tBj2tVSA2zVFTFBg6I_riFdYPVtStg3-Nigg/exec';
const MAX_SIDA = 2000; // längsta sida i pixlar på bilden som skickas

const $ = id => document.getElementById(id);
const lagra = {
  get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignoreras */ } },
  del: k => { try { localStorage.removeItem(k); } catch (e) { /* ignoreras */ } }
};

// ---------- Vyer ----------

function visaVy(id) {
  ['inloggningsvy', 'kameravy', 'listvy'].forEach(v => $(v).classList.toggle('dold', v !== id));
}

function visaKamera() {
  visaVy('kameravy');
  startaKamera();
}

function visaLista() {
  stoppaKamera();
  visaVy('listvy');
  $('inloggadSom').textContent = 'Inloggad som ' + lagra.get('epost') + ' till '
    + new Date(Number(lagra.get('giltigTill'))).toLocaleDateString('sv-SE');
  ritaLista();
}

$('tillLista').onclick = visaLista;
$('tillKamera').onclick = visaKamera;
$('status').onclick = visaLista;

// ---------- Inloggning ----------

function harGiltigNyckel() {
  return !!lagra.get('nyckel') && Number(lagra.get('giltigTill')) > Date.now();
}

function visaInloggning(meddelande) {
  stoppaKamera();
  visaVy('inloggningsvy');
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
    visaKamera();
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

// ---------- Kamera ----------
// Kameran startas bara när appen syns. Efter start kontrolleras att bilden faktiskt kommer;
// annars startas kameran om automatiskt (upp till 4 försök) innan knappen "Starta kameran" visas.

let strom = null;
let fotograf = null;
let lampaPa = false;
let startpagar = false;
let forsok = 0;
let vakt = null;

function kameravySyns() {
  return !document.hidden && !$('kameravy').classList.contains('dold');
}

function kameraFrisk() {
  const spar = strom && strom.getVideoTracks()[0];
  return !!spar && spar.readyState === 'live' && !spar.muted && $('video').videoWidth > 0;
}

async function startaKamera() {
  if (!kameravySyns() || startpagar || kameraFrisk()) return;
  startpagar = true;
  stoppaKamera();
  $('kamerafel').classList.add('dold');
  try {
    const nyStrom = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }
    });
    if (!kameravySyns()) {               // appen hann gömmas medan kameran startade
      nyStrom.getTracks().forEach(t => t.stop());
      return;
    }
    strom = nyStrom;
    const spar = strom.getVideoTracks()[0];
    spar.addEventListener('ended', () => { if (kameravySyns()) startaOm(); });
    $('video').srcObject = strom;
    try { await $('video').play(); } catch (e) { /* kontrolleras av vakten */ }
    fotograf = ('ImageCapture' in window) ? new ImageCapture(spar) : null;
    const kap = spar.getCapabilities ? spar.getCapabilities() : {};
    $('lampa').classList.toggle('dold', !kap.torch);
    lampaPa = false;
    $('lampa').classList.remove('pa');
    if (!$('status').dataset.lasta) visaStatus('Rikta kameran mot kvittot', '');
    kontrolleraBild();
  } catch (e) {
    strom = null;
    if (e && e.name === 'NotAllowedError') {
      visaKamerafel('Appen har inte tillåtelse att använda kameran. Tillåt kameran för appen i telefonens inställningar.');
    } else {
      startaOm('Kameran kunde inte startas (' + (e && e.message ? e.message : e) + ').');
    }
  } finally {
    startpagar = false;
  }
}

function kontrolleraBild() {
  clearTimeout(vakt);
  vakt = setTimeout(() => {
    if (!kameravySyns()) return;
    if (kameraFrisk()) { forsok = 0; return; }
    startaOm('Kameran gav ingen bild.');
  }, 1500);
}

function startaOm(orsak) {
  stoppaKamera();
  forsok++;
  if (forsok > 4) {
    forsok = 0;
    visaKamerafel((orsak || 'Kameran startade inte.') + ' Tryck på knappen för att försöka igen.');
    return;
  }
  setTimeout(startaKamera, 400 * forsok);
}

function visaKamerafel(text) {
  $('kamerafelText').textContent = text;
  $('kamerafel').classList.remove('dold');
}

function stoppaKamera() {
  clearTimeout(vakt);
  if (strom) strom.getTracks().forEach(t => t.stop());
  strom = null;
  fotograf = null;
  $('video').srcObject = null;
}

$('startaKamera').onclick = () => { forsok = 0; startaKamera(); };

// Stäng kameran när appen göms, starta den när den syns igen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stoppaKamera();
  else { forsok = 0; startaKamera(); }
});
window.addEventListener('pagehide', stoppaKamera);
window.addEventListener('pageshow', () => { forsok = 0; startaKamera(); });
window.addEventListener('focus', () => startaKamera());

$('lampa').onclick = async () => {
  if (!strom) return;
  try {
    lampaPa = !lampaPa;
    await strom.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: lampaPa }] });
    $('lampa').classList.toggle('pa', lampaPa);
  } catch (e) { lampaPa = false; }
};

$('slutare').onclick = async () => {
  if (!strom) return;
  $('blixt').style.transition = 'none';
  $('blixt').style.opacity = '0.8';
  requestAnimationFrame(() => { $('blixt').style.transition = 'opacity .25s'; $('blixt').style.opacity = '0'; });
  if (navigator.vibrate) navigator.vibrate(30);
  try {
    let kalla;
    try {
      kalla = fotograf ? await createImageBitmap(await fotograf.takePhoto()) : null;
    } catch (e) { kalla = null; }
    if (!kalla) {
      const v = $('video');
      kalla = await createImageBitmap(v);
    }
    const data = skalaTillJpeg(kalla);
    const namn = 'Kvitto ' + tidsstampel() + '.jpg';
    sparaLokalt(namn, data);
    koa({ namn: namn, mimeType: 'image/jpeg', data: data });
  } catch (e) {
    visaStatus('Bilden kunde inte tas: ' + e.message, 'fel');
  }
};

// Sparar en kopia i telefonens Hämtade filer innan bilden skickas.
function sparaLokalt(namn, base64data) {
  try {
    const a = document.createElement('a');
    a.href = 'data:image/jpeg;base64,' + base64data;
    a.download = namn;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (e) { /* kopian är en reserv – uppladdningen fortsätter ändå */ }
}

function tidsstampel() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' '
    + p(d.getHours()) + '.' + p(d.getMinutes()) + '.' + p(d.getSeconds());
}

function skalaTillJpeg(bild) {
  const skala = Math.min(1, MAX_SIDA / Math.max(bild.width, bild.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bild.width * skala);
  c.height = Math.round(bild.height * skala);
  c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}

function visaStatus(text, klass) {
  $('status').textContent = text;
  $('status').className = klass || '';
  if (klass) $('status').dataset.lasta = '1';
}

// ---------- Filer från galleriet eller reservkameran ----------

['galleri', 'galleri2', 'reservKamera'].forEach(id => {
  $(id).onchange = async e => {
    const filer = Array.from(e.target.files);
    e.target.value = '';
    for (const f of filer) {
      try { koa(await forbered(f)); }
      catch (err) { laggTillPost({ rad1: f.name, rad2: 'Fel: ' + err.message, klass: 'fel' }); ritaLista(); }
    }
  };
});

async function forbered(f) {
  if (f.type === 'application/pdf') {
    if (f.size > 20e6) throw new Error('pdf-filen är för stor (max 20 MB)');
    return { namn: f.name, mimeType: f.type, data: await base64(f) };
  }
  if (!f.type.startsWith('image/')) throw new Error('bara bilder och pdf stöds');
  return { namn: f.name, mimeType: 'image/jpeg', data: skalaTillJpeg(await createImageBitmap(f)) };
}

function base64(f) {
  return new Promise((ok, fel) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.split(',')[1]);
    r.onerror = fel;
    r.readAsDataURL(f);
  });
}

// ---------- Kö och uppladdning ----------

let ko = Promise.resolve();
let iKo = 0;

function koa(fil) {
  const projekt = $('projekt').value.trim();
  const betalsatt = $('betalsatt').value;
  $('projekt').value = '';
  $('betalsatt').value = '';
  const post = laggTillPost({ rad1: fil.namn, rad2: 'Väntar…', klass: '' });
  iKo++;
  visaStatus('Skickar ' + iKo + '…', '');
  ko = ko.then(() => skicka(fil, post, projekt, betalsatt));
}

async function skicka(fil, post, projekt, betalsatt) {
  try {
    uppdateraPost(post, { rad2: 'Claude läser kvittot…' });
    const r = await anropa({ action: 'kvitto', nyckel: lagra.get('nyckel'), fil: fil, projekt: projekt, betalsatt: betalsatt });
    if (!r.ok) {
      if (String(r.fel).startsWith('INLOGGNING')) loggaUt(r.fel.replace('INLOGGNING: ', ''));
      throw new Error(r.fel);
    }
    iKo--;
    if (r.avvisad) {
      uppdateraPost(post, { rad1: r.vernr + '  Avvisad – fyll i manuellt', rad2: r.orsak, klass: 'fel' });
      visaStatus(iKo ? 'Skickar ' + iKo + '…' : '⚠ ' + r.vernr + ' avvisad – fyll i manuellt', iKo ? '' : 'fel');
      return;
    }
    const rad2 = belopp(r.brutto) + ' ' + r.valuta + (r.att_kontrollera ? ' – kontrollera: ' + r.att_kontrollera : '');
    const klass = r.att_kontrollera ? 'varn' : 'ok';
    uppdateraPost(post, { rad1: r.vernr + '  ' + r.saljare, rad2: rad2, klass: klass });
    visaStatus(iKo ? 'Skickar ' + iKo + '…' : '✓ ' + r.saljare + ' ' + belopp(r.brutto) + ' ' + r.valuta, iKo ? '' : klass);
  } catch (e) {
    iKo--;
    uppdateraPost(post, { rad2: 'Fel: ' + e.message, klass: 'fel' });
    visaStatus('✗ ' + e.message, 'fel');
  }
}

async function anropa(body) {
  // Ingen Content-Type anges, så webbläsaren skickar text/plain och slipper en extra förfrågan (CORS).
  const r = await fetch(SKRIPT_URL, { method: 'POST', body: JSON.stringify(body) });
  return r.json();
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
  if (!$('listvy').classList.contains('dold')) ritaLista();
  return post.id;
}

function uppdateraPost(id, andringar) {
  const lista = hamtaLista();
  const p = lista.find(x => x.id === id);
  if (p) Object.assign(p, andringar);
  sparaLista(lista);
  if (!$('listvy').classList.contains('dold')) ritaLista();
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

// ---------- Start ----------
// Ligger sist i filen så att alla variabler hunnit skapas innan appen startar.

document.querySelectorAll('.versionText').forEach(el => { el.textContent = 'v' + VERSION; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

if (harGiltigNyckel()) {
  visaKamera();
  kontrolleraNyckel();
} else {
  visaInloggning();
}
