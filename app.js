/*
  Kvittoappen – app.js (telefonappen)
  VERSION 5.06
  5.06 – Rutan överst visar dina ändringar ("Dina ändringar: brutto: 197,70 → 157,70"), även efter omladdning. Kräver Kod.gs 5.09.
  5.05 – Kvitton som läses in medan granskningen pågår läggs sist i högen (varje minut och när högen
         tar slut), och "X av Y" räknas upp.
  5.04 – Varje fil får ett id (filId), så att servern aldrig läser in samma fil två gånger. Kräver Kod.gs 5.07.
  5.03 – Granskning med Claude: kvitton med anmärkning, avvisade kvitton och kvitton där datum, säljare,
         belopp, valuta, moms eller momstyp ändrats godkänns inte direkt. Knappen blir "Låt Claude kontrollera";
         kvittot läggs sist i högen och kommer tillbaka med Claudes svar. Momsen räknas om när brutto ändras
         (en momssats). Vad som saknas står i den gråtonade knappen. Ring överst när något sparas/kontrolleras.
         Dubblettstatus uppdateras direkt i högen. "Dragits i SEK".
       – "Tryck för helskärm" går att trycka på. Dubbletter i helskärm: NY/TIDIGARE överst, svep i sidled.
       – Webbläsarens dra-för-att-ladda-om är avstängd; i loggen laddar man om genom att dra nedåt.
       – Svepet mellan kamera och logg följer fingret.
  5.02 – Granskning: ny bild kan också väljas från galleriet i kameran (ersätter det avvisade kvittot i
         stället för att bli ett nytt). Dubbletter: NY (orange) och TIDIGARE ovanför bilderna.
         "Ta ny bild" som glasknapp. Kommentar och beskrivning radbryts och växer.
         Loggen uppdateras direkt efter granskningen (antal och färger), sedan hämtas den i bakgrunden.
  5.01 – Granskning i telefonen (etapp 5). Öppnas från Granska kvitton i loggen. Ett kvitto i taget,
         bilden överst (tryck för helskärm med zoom), viktigaste fälten direkt och "Fler fält" för
         momstyp, momssatser, kommentar, beskrivning och momsreg.nr. Knapparna sitter fast längst ner:
         Godkänn, Hoppa över, Makulera med orsak. Dubbletter visas bredvid varandra. Avvisade kvitton kan
         få en ny bild med appens kamera (samma rad och ver.nr). Bakåt från kanten går till loggen.
         Projekt med autofyll ("Befintliga projekt"). Antalet att granska räknas ner direkt.
  2.02  – Skickar källan till arket: Kamera (slutaren och reservkameran) eller Galleri.
  2.01  – Fotoanimation: bilden fryses när man fotar och flyger ner i menyknappen.
          Menyknappen visar uppladdningen (snurrande orange ring och antal) och resultatet kort:
          grönt = sparat, orange = sparat men kontrollera/avvisat, rött = inte sparat.
          Bannern visar inte längre "Skickar…" eller resultat, bara fel där kvittot inte sparades.
  2.009 – Egen laddningsskärm som tonas bort när kameran visar bild. Bildvisaren: hela kvittot
          centrerat utan skrollning, nyp för att zooma, dra för att flytta, dubbeltryck för att
          zooma in/ut, svep ner för att stänga. Säljare visas överst i bildvisaren.
  2.008 – Svep åt vänster i kameran öppnar Kvittologg, svep åt höger eller bakåt i loggen går
          tillbaka till kameran. Bakåt stänger bildvisaren. Systemfältens färg följer vyn
          (svart i kameran, mörkgrå i loggen). Bannern reagerar inte på tryck och visar
          "Skickar…" även efter val från galleriet; resultatet visas i 6 sekunder.
  2.007 – Ny design: kontoval Privat / – / Företag i kameravyn (Företag förvalt vid kallstart,
          senaste valet behålls medan appen lever). Kvittologg som hämtar de senaste raderna
          från arket (6, pilen visar 10 till), antal att granska, bildvisare vid tryck på ett kvitto.
          Uppdateringar slår igenom direkt (Chromes cache förbigås).
  2.006 – Lokal kopia i Hämtade filer. Avvisade kvitton visas i rött.
  2.005 – Pålitlig kamerastart vid kallstart.
  2.004 – Kameran inne i appen.
  2.003 – Första versionen.
*/
const VERSION = '5.06';
const KLIENT_ID = '127262526640-mlal4lu7kesl6s76gkn2s9gu7qaer6bl.apps.googleusercontent.com';
const SKRIPT_URL = 'https://script.google.com/macros/s/AKfycbyZNlcF9J7XRwk_ZH0QjkWCPD9FxYDb75tBj2tVSA2zVFTFBg6I_riFdYPVtStg3-Nigg/exec';
const MAX_SIDA = 2000;   // längsta sida i pixlar på bilden som skickas
const LOGG_KORT = 6;     // antal kvitton i loggen
const LOGG_LANG = 16;    // antal efter tryck på pilen

const $ = id => document.getElementById(id);
const lagra = {
  get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignoreras */ } },
  del: k => { try { localStorage.removeItem(k); } catch (e) { /* ignoreras */ } }
};

// ---------- Vyer ----------

function visaVy(id) {
  ['inloggningsvy', 'kameravy', 'listvy'].forEach(v => $(v).classList.toggle('dold', v !== id));
  $('temafarg').setAttribute('content', id === 'kameravy' ? '#000000' : '#2f2f2f');
}

function listaSyns() { return !$('listvy').classList.contains('dold'); }
function visareSyns() { return !$('visare').classList.contains('dold'); }

// Bakåt (knapp eller svep från kanten): bildvisaren stängs, loggen går tillbaka till kameran.
history.replaceState({ vy: 'kamera' }, '');
window.addEventListener('popstate', () => {
  if (visareSyns()) { stangVisare(); return; }
  if (ersattPost) { avslutaErsatt(); return; }
  if (granskaSyns()) { stangGranskning(); return; }
  if (listaSyns()) visaKamera();
});

// Svep i sidled mellan kamera och logg (inte från skärmkanten, där Android har sin bakåtgest).
// Vyerna följer fingret. I loggen: dra nedåt längst upp för att ladda om.
let svep = null;
function loggSparad() { try { return JSON.parse(lagra.get('logg') || 'null'); } catch (e) { return null; } }
// Loggens delar flyttas var för sig: listan ligger i sidflödet och knapparna längst ner är fasta.
function svepDelar(vy) { return vy === 'kameravy' ? [$('kameravy')] : Array.from($('listvy').children); }
function flytta(vy, x) { svepDelar(vy).forEach(el => { el.style.transform = x === null ? '' : 'translateX(' + x + 'px)'; }); }

document.addEventListener('touchstart', e => {
  svep = null;
  if (e.touches.length > 1 || visareSyns() || granskaSyns() || ersattPost) return;
  const t = e.touches[0];
  const fran = !$('kameravy').classList.contains('dold') ? 'kameravy' : (listaSyns() ? 'listvy' : null);
  if (!fran) return;
  const kant = t.clientX <= 30 || t.clientX >= window.innerWidth - 30;
  svep = { x: t.clientX, y: t.clientY, t: Date.now(), fran: fran, axel: null, kant: kant, dx: 0, dy: 0,
           drag: fran === 'listvy' && window.scrollY <= 0 && !loggLaddar };
}, { passive: true });

document.addEventListener('touchmove', e => {
  if (!svep) return;
  const t = e.touches[0];
  svep.dx = t.clientX - svep.x; svep.dy = t.clientY - svep.y;
  if (!svep.axel) {
    if (Math.abs(svep.dx) < 10 && Math.abs(svep.dy) < 10) return;
    svep.axel = Math.abs(svep.dx) > Math.abs(svep.dy) ? 'x' : 'y';
    if (svep.axel === 'x' && !svep.kant) borjaSvep();
  }
  if (svep.axel === 'x' && svep.till) {
    e.preventDefault();
    const W = window.innerWidth;
    const dx = svep.fran === 'kameravy' ? Math.min(0, svep.dx) : Math.max(0, svep.dx);
    flytta(svep.fran, dx);
    flytta(svep.till, svep.fran === 'kameravy' ? W + dx : -W + dx);
  } else if (svep.axel === 'y' && svep.drag && svep.dy > 0) {
    ritaDragRing(svep.dy);
  }
}, { passive: false });

document.addEventListener('touchend', () => {
  if (!svep) return;
  const s = svep; svep = null;
  if (s.axel === 'x' && s.till) avslutaSvep(s);
  else if (s.axel === 'y' && s.drag) slappDragRing(s.dy);
}, { passive: true });

function borjaSvep() {
  svep.till = svep.fran === 'kameravy' ? 'listvy' : 'kameravy';
  if (svep.till === 'listvy') {
    if (!$('lista').children.length) { const d = loggSparad(); if (d) ritaLogg(d, false, false); }
    flytta('listvy', window.innerWidth);
  } else {
    flytta('kameravy', -window.innerWidth);
  }
  $(svep.till).classList.remove('dold');
}

function avslutaSvep(s) {
  const W = window.innerWidth;
  const fart = Math.abs(s.dx) / Math.max(1, Date.now() - s.t);
  const rattHall = s.fran === 'kameravy' ? s.dx < 0 : s.dx > 0;
  const klart = rattHall && (Math.abs(s.dx) > W * 0.3 || fart > 0.5);
  const vyer = [s.fran, s.till];
  vyer.forEach(v => (v === 'kameravy' ? $(v) : $(v)).classList.add('svepmjuk'));
  if (klart) {
    flytta(s.fran, s.fran === 'kameravy' ? -W : W);
    flytta(s.till, 0);
  } else {
    flytta(s.fran, 0);
    flytta(s.till, s.fran === 'kameravy' ? W : -W);
  }
  setTimeout(() => {
    vyer.forEach(v => { $(v).classList.remove('svepmjuk'); flytta(v, null); });
    if (!klart) { $(s.till).classList.add('dold'); return; }
    if (s.till === 'listvy') visaLista(); else history.back();
  }, 270);
}

// Dra nedåt längst upp i loggen för att ladda om.
const DRAG_GRANS = 110;
let loggLaddar = false;
function ritaDragRing(dy) {
  const r = $('dragRing');
  const d = Math.min(dy * 0.55, 90);
  r.classList.remove('mjuk', 'laddar');
  r.style.transform = 'translateY(' + (d - 60) + 'px) rotate(' + (dy * 0.8) + 'deg)';
  r.style.opacity = Math.min(1, dy / 60);
  r.querySelector('.framsteg2').style.strokeDashoffset = 1156.1 * (1 - Math.min(1, dy / DRAG_GRANS));
}
function slappDragRing(dy) {
  if (dy >= DRAG_GRANS) laddaLogg(visarLang);
  else visaLaddRing(false);
}
function visaLaddRing(pa) {
  const r = $('dragRing');
  r.classList.add('mjuk');
  r.querySelector('.framsteg2').style.strokeDashoffset = '';
  r.classList.toggle('laddar', pa);
  r.style.transform = pa ? 'translateY(16px)' : 'translateY(-80px)';
  r.style.opacity = pa ? 1 : 0;
}

function visaKamera() {
  visaVy('kameravy');
  startaKamera();
}

function visaLista() {
  stoppaKamera();
  visaVy('listvy');
  history.pushState({ vy: 'logg' }, '');
  window.scrollTo(0, 0);
  $('inloggadSom').textContent = 'Inloggad som ' + lagra.get('epost');
  $('giltighet').textContent = 'Giltig till ' + new Date(Number(lagra.get('giltigTill'))).toLocaleDateString('sv-SE') + ' · v' + VERSION;
  laddaLogg(false);
}

$('tillLista').onclick = visaLista;
$('tillbaka').onclick = () => history.back();

// ---------- Kontoval ----------
// Ligger bara i minnet: kallstart ger alltid Företag, medan appen lever behålls senaste valet.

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

// ---------- Inloggning ----------

function harGiltigNyckel() {
  return !!lagra.get('nyckel') && Number(lagra.get('giltigTill')) > Date.now();
}

function visaInloggning(meddelande) {
  doljLaddare();
  stoppaKamera();
  visaVy('inloggningsvy');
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
    visaKamera();
    ritaKonto();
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
  ['nyckel', 'giltigTill', 'epost', 'logg'].forEach(lagra.del);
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
    if (!statusTimer) visaStatus(ersattPost ? 'Ny bild för ' + ersattPost.vernr : 'Rikta kameran mot kvittot', '');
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
  doljLaddare();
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
  if (!ersattPost) frysBild();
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
    if (ersattPost) { ersattBild = { namn: namn, mimeType: 'image/jpeg', data: data, kalla: 'Kamera' }; history.back(); return; }
    koa({ namn: namn, mimeType: 'image/jpeg', data: data, kalla: 'Kamera' });
  } catch (e) {
    visaStatus('Bilden kunde inte tas: ' + e.message, 'fel');
  }
};

// Fryser kamerabilden och låter den krympa ner i menyknappen.
let landning = Promise.resolve();   // ringen och antalet visas först när bilden landat
function frysBild() {
  const v = $('video');
  if (!v.videoWidth) return;
  const c = document.createElement('canvas');
  c.id = 'frys';
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  try { c.getContext('2d').drawImage(v, 0, 0); } catch (e) { return; }
  $('kameravy').append(c);
  const W = window.innerWidth, H = window.innerHeight;
  const m = $('tillLista').getBoundingClientRect();
  const s = m.width / W;
  const tx = m.left, ty = m.top + m.height / 2 - H * s / 2;
  const fard = c.animate([
    { transform: 'translate(0px,0px) scale(1)', borderRadius: '0px', offset: 0 },
    { transform: 'translate(0px,0px) scale(1)', borderRadius: '0px', offset: 0.25 },
    { transform: 'translate(' + W * 0.06 + 'px,' + H * 0.07 + 'px) scale(.88)', borderRadius: '18px', offset: 0.5 },
    { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')', borderRadius: W / 2 + 'px', offset: 1 }
  ], { duration: 1000, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
  let landat;
  landning = new Promise(ok => { landat = ok; });
  setTimeout(() => landat(), 1500);   // reserv om animationen avbryts
  fard.onfinish = () => {
    landat();
    c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).onfinish = () => c.remove();
    $('tillLista').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 350 });
  };
}

// ---------- Menyknappen: uppladdning och resultat ----------

const RESULTATIKON = {
  ok: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#F5F5E5" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  varn: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#3A3A3A" stroke-width="2.8" stroke-linecap="round"><path d="M12 6v8M12 18.5v.01"/></svg>',
  fel: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F5F5E5" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};
let resultatTimer = null;

function ritaMeny() {
  $('tillLista').classList.toggle('laddar', iKo > 0);
  if (iKo > 0) $('menyAntal').textContent = iKo;
}

function visaResultat(klass) {
  const r = $('menyResultat');
  r.innerHTML = RESULTATIKON[klass];
  r.className = 'visas ' + klass;
  clearTimeout(resultatTimer);
  resultatTimer = setTimeout(() => { r.className = ''; }, 1300);
}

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

let statusTimer = null;
function visaStatus(text, klass) {
  clearTimeout(statusTimer);
  statusTimer = null;
  $('status').textContent = text;
  $('status').className = 'glas' + (klass ? ' ' + klass : '');
  if (klass) {
    statusTimer = setTimeout(() => {
      statusTimer = null;
      visaStatus('Rikta kameran mot kvittot', '');
    }, 6000);
  }
}

// ---------- Filer från galleriet eller reservkameran ----------

['galleri', 'reservKamera'].forEach(id => {
  $(id).onchange = async e => {
    const filer = Array.from(e.target.files);
    e.target.value = '';
    for (const f of filer) {
      try {
        const fil = await forbered(f);
        fil.kalla = id === 'galleri' ? 'Galleri' : 'Kamera';
        if (ersattPost) { ersattBild = fil; history.back(); return; }   // ny bild till ett avvisat kvitto
        koa(fil);
      }
      catch (err) { visaStatus('✗ ' + f.name + ': ' + err.message, 'fel'); }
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
const pagaende = [];   // kvitton som skickas just nu, visas överst i loggen

function koa(fil) {
  fil.filId = fil.filId || nyttId();
  const valtKonto = konto;
  const post = { namn: fil.namn, text: 'Skickas…', konto: valtKonto };
  pagaende.push(post);
  iKo++;
  landning.then(ritaMeny);
  ko = ko.then(() => skicka(fil, valtKonto, post));
}

function nyttId() {
  try { return crypto.randomUUID(); } catch (e) { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12); }
}

async function skicka(fil, valtKonto, post) {
  try {
    const r = await anropa({ action: 'kvitto', nyckel: lagra.get('nyckel'), fil: fil, filId: fil.filId, betalsatt: valtKonto, kalla: fil.kalla });
    if (!r.ok) {
      if (String(r.fel).startsWith('INLOGGNING')) loggaUt(r.fel.replace('INLOGGNING: ', ''));
      throw new Error(r.fel);
    }
    iKo--;
    ritaMeny();
    visaResultat(r.avvisad || r.att_kontrollera ? 'varn' : 'ok');
  } catch (e) {
    iKo--;
    ritaMeny();
    visaResultat('fel');
    visaStatus('✗ Inte sparat: ' + e.message, 'fel');
  } finally {
    pagaende.splice(pagaende.indexOf(post), 1);
    if (!$('listvy').classList.contains('dold')) laddaLogg(visarLang);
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

// ---------- Kvittologg ----------

let visarLang = false;

async function laddaLogg(lang) {
  visarLang = lang;
  loggLaddar = true;
  visaLaddRing(true);
  try { await hamtaLogg(lang); } finally { loggLaddar = false; visaLaddRing(false); }
}

async function hamtaLogg(lang) {
  const sparad = (() => { try { return JSON.parse(lagra.get('logg') || 'null'); } catch (e) { return null; } })();
  if (sparad) ritaLogg(sparad, lang, false);
  else $('lista').innerHTML = '<div class="tom">Hämtar…</div>';
  try {
    const r = await anropa({ action: 'logg', nyckel: lagra.get('nyckel'), antal: LOGG_LANG });
    if (!r.ok) {
      if (String(r.fel).startsWith('INLOGGNING')) { loggaUt(r.fel.replace('INLOGGNING: ', '')); return; }
      throw new Error(r.fel);
    }
    lagra.set('logg', JSON.stringify(r));
    ritaLogg(r, visarLang, false);
  } catch (e) {
    if (sparad) ritaLogg(sparad, visarLang, true);
    else $('lista').innerHTML = '<div class="tom">Kunde inte hämta loggen. Kontrollera uppkopplingen.</div>';
  }
}

function ritaLogg(data, lang, offline) {
  const antal = $('antal');
  antal.textContent = data.ogranskade;
  antal.classList.toggle('dold', !data.ogranskade);
  $('granskaText').textContent = data.ogranskade ? data.ogranskade + ' väntar på granskning' : 'Allt är granskat';

  const lista = $('lista');
  lista.innerHTML = '';
  pagaende.forEach(p => lista.append(radElement({ dot: '', rubrik: p.namn, under: (p.konto || '–') + ' · Skickas…', belopp: '' })));

  const poster = (data.poster || []).slice(0, lang ? LOGG_LANG : LOGG_KORT);
  if (!poster.length && !pagaende.length) {
    lista.innerHTML = '<div class="tom">Inga kvitton än.</div>';
    return;
  }
  poster.forEach(p => {
    let dot = 'ok', under = when(p.inlast);
    if (p.status === 'Avvisad – fyll i') { dot = 'fel'; under = 'Fyll i manuellt'; }
    else if (p.status === 'Makulerad') { dot = ''; under = 'Makulerad'; }
    else if (p.kontrollera && p.status !== 'Godkänd') { dot = 'varn'; under = 'Kontrollera'; }
    const rubrik = p.vernr + ' · ' + (p.status === 'Avvisad – fyll i' ? 'Avvisad' : (p.saljare || 'Okänd'));
    const summa = (p.brutto === null || p.brutto === 0 && p.status === 'Avvisad – fyll i') ? '–' : belopp(p.brutto) + ' ' + (p.valuta || '');
    const el = radElement({ dot: dot, rubrik: rubrik, under: (p.betalsatt || '–') + ' · ' + under, belopp: summa, pil: !!p.fileId });
    if (p.fileId) el.onclick = () => visaBild(p.fileId, p.vernr, rubrik);
    lista.append(el);
  });

  if ((data.poster || []).length > LOGG_KORT) {
    const mer = document.createElement('button');
    mer.id = 'mer';
    mer.className = lang ? 'upp' : '';
    mer.setAttribute('aria-label', lang ? 'Visa färre' : 'Visa fler');
    mer.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
    mer.onclick = () => { visarLang = !visarLang; ritaLogg(data, visarLang, offline); };
    lista.append(mer);
  }
  if (offline) {
    const t = document.createElement('div');
    t.className = 'tom';
    t.textContent = 'Visar sparad logg – ingen uppkoppling.';
    lista.append(t);
  }
}

function radElement(r) {
  const el = document.createElement(r.pil ? 'button' : 'div');
  el.className = 'post';
  const dot = document.createElement('span'); dot.className = 'dot ' + r.dot;
  const t = document.createElement('span'); t.className = 't';
  const b = document.createElement('b'); b.textContent = r.rubrik;
  const s = document.createElement('small'); s.textContent = r.under;
  t.append(b, s);
  const summa = document.createElement('span'); summa.className = 'b'; summa.textContent = r.belopp;
  el.append(dot, t, summa);
  if (r.pil) { const p = document.createElement('span'); p.className = 'pil'; p.textContent = '›'; el.append(p); }
  return el;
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

// ---------- Laddningsskärm ----------

function doljLaddare() {
  const l = $('laddare');
  if (!l || l.classList.contains('borta')) return;
  l.classList.add('borta');
  setTimeout(() => l.remove(), 400);
}
$('video').addEventListener('playing', doljLaddare);
setTimeout(doljLaddare, 6000);   // reserv om kameran inte kommer igång

// ---------- Bildvisare ----------

// Galleri: flera bilder i helskärm (dubbletter), svep i sidled mellan dem.
let galleri = null;   // { lista: [{ fileId, vernr, etikett, ny }], i }

function ritaVisareRubrik(rubrik) {
  const el = $('visareRubrik');
  el.textContent = '';
  if (!galleri) { el.textContent = rubrik; return; }
  const b = galleri.lista[galleri.i];
  const chip = document.createElement('span');
  chip.className = 'vetikett' + (b.ny ? ' ny' : '');
  chip.textContent = b.etikett;
  const pr = document.createElement('span');
  pr.className = 'vprickar';
  galleri.lista.forEach((x, n) => { const i = document.createElement('i'); if (n === galleri.i) i.className = 'v'; pr.append(i); });
  el.append(chip, document.createTextNode(b.vernr), pr);
}

function visaGalleri(lista, i) {
  galleri = { lista: lista, i: i };
  const b = lista[i];
  oppnaBild(b.fileId, b.vernr, '', hamtaBildData(b.fileId));
}

async function visaBild(fileId, vernr, rubrik, hamtad) {
  galleri = null;
  oppnaBild(fileId, vernr, rubrik, hamtad);
}

async function oppnaBild(fileId, vernr, rubrik, hamtad, riktning) {
  if (!riktning) {
    $('visare').classList.remove('dold');
    history.pushState({ vy: 'bild' }, '');
  }
  ritaVisareRubrik(rubrik || vernr);
  nollstallZoom();
  $('visareBild').classList.add('dold');
  $('visareLaddar').classList.remove('dold');
  $('visareText').textContent = 'Hämtar ' + vernr + '…';
  try {
    const r = hamtad ? await hamtad : await anropa({ action: 'bild', nyckel: lagra.get('nyckel'), fileId: fileId });
    if (!r.ok) throw new Error(r.fel);
    if (!visareSyns()) return;
    $('visareBild').onload = () => {
      $('visareLaddar').classList.add('dold');
      $('visareBild').classList.remove('dold');
      if (riktning) glidIn(riktning);
    };
    $('visareBild').src = 'data:' + r.mimeType + ';base64,' + r.data;
  } catch (e) {
    $('visareText').textContent = 'Bilden kunde inte hämtas: ' + e.message;
  }
}

// Byt bild i galleriet: den gamla glider ut, den nya glider in från andra sidan.
function bytGalleri(steg) {
  const img = $('visareBild');
  const W = window.innerWidth;
  img.style.transition = 'transform .18s ease-in, opacity .18s';
  img.style.transform = 'translateX(' + (-steg * W) + 'px)';
  setTimeout(() => {
    galleri.i += steg;
    const b = galleri.lista[galleri.i];
    oppnaBild(b.fileId, b.vernr, '', hamtaBildData(b.fileId), steg);
  }, 180);
}
function glidIn(steg) {
  const img = $('visareBild');
  img.style.transition = 'none';
  img.style.transform = 'translateX(' + (steg * window.innerWidth) + 'px)';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    img.style.transition = 'transform .24s cubic-bezier(.2,.7,.3,1)';
    img.style.transform = 'translateX(0px)';
  }));
}

function stangVisare() {
  galleri = null;
  $('visare').classList.add('dold');
  $('visareBild').src = '';
  nollstallZoom();
}
$('stang').onclick = () => history.back();

// Zoom och förflyttning med fingrarna
const zoom = { s: 1, x: 0, y: 0 };
const pekare = new Map();
let gest = null;
let senasteTryck = 0;

function nollstallZoom() {
  zoom.s = 1; zoom.x = 0; zoom.y = 0;
  ritaZoom(true);
}

function ritaZoom(mjukt, opacitet) {
  const img = $('visareBild');
  img.style.transition = mjukt ? 'transform .2s ease, opacity .2s ease' : 'none';
  img.style.transform = 'translate(' + zoom.x + 'px,' + zoom.y + 'px) scale(' + zoom.s + ')';
  img.style.opacity = opacitet === undefined ? 1 : opacitet;
}

function begransa() {
  const img = $('visareBild');
  const maxX = Math.max(0, (img.clientWidth * zoom.s - img.clientWidth) / 2);
  const maxY = Math.max(0, (img.clientHeight * zoom.s - img.clientHeight) / 2);
  zoom.x = Math.min(maxX, Math.max(-maxX, zoom.x));
  zoom.y = Math.min(maxY, Math.max(-maxY, zoom.y));
}

const yta = document.querySelector('#visare .yta');

yta.addEventListener('pointerdown', e => {
  yta.setPointerCapture(e.pointerId);
  pekare.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const p = Array.from(pekare.values());
  if (p.length === 2) {
    gest = { typ: 'nyp', avst: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y),
             mx: (p[0].x + p[1].x) / 2, my: (p[0].y + p[1].y) / 2, s: zoom.s, x: zoom.x, y: zoom.y };
  } else if (p.length === 1) {
    gest = { typ: 'drag', sx: e.clientX, sy: e.clientY, x: zoom.x, y: zoom.y, flyttat: false };
  }
});

yta.addEventListener('pointermove', e => {
  if (!pekare.has(e.pointerId) || !gest) return;
  pekare.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const p = Array.from(pekare.values());
  if (gest.typ === 'nyp' && p.length === 2) {
    const avst = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
    zoom.s = Math.min(5, Math.max(1, gest.s * avst / gest.avst));
    zoom.x = gest.x + ((p[0].x + p[1].x) / 2 - gest.mx);
    zoom.y = gest.y + ((p[0].y + p[1].y) / 2 - gest.my);
    begransa();
    ritaZoom(false);
  } else if (gest.typ === 'drag') {
    const dx = e.clientX - gest.sx, dy = e.clientY - gest.sy;
    if (Math.abs(dx) + Math.abs(dy) > 8) gest.flyttat = true;
    if (zoom.s === 1 && !gest.axel && Math.abs(dx) + Math.abs(dy) > 10) gest.axel = galleri && Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (gest.axel === 'x') {
      // Svep i sidled i galleriet; trögt i ändarna.
      const finns = dx < 0 ? galleri.i < galleri.lista.length - 1 : galleri.i > 0;
      zoom.x = finns ? dx : dx * 0.3;
      ritaZoom(false);
      return;
    }
    if (zoom.s > 1) {
      zoom.x = gest.x + dx; zoom.y = gest.y + dy;
      begransa();
      ritaZoom(false);
    } else if (dy > 0) {
      zoom.y = dy * 0.6;                       // svep ner för att stänga
      ritaZoom(false, Math.max(0.3, 1 - dy / 500));
    }
  }
});

function slappPekare(e) {
  if (!pekare.has(e.pointerId)) return;
  pekare.delete(e.pointerId);
  if (!gest) return;
  if (gest.typ === 'drag' && pekare.size === 0 && gest.axel === 'x') {
    const dx = e.clientX - gest.sx;
    const steg = dx < 0 ? 1 : -1;
    const ny = galleri.i + steg;
    gest = null;
    if (Math.abs(dx) > 70 && ny >= 0 && ny < galleri.lista.length) bytGalleri(steg);
    else { zoom.x = 0; ritaZoom(true); }
    return;
  }
  if (gest.typ === 'drag' && pekare.size === 0) {
    const dy = e.clientY - gest.sy;
    if (zoom.s === 1 && dy > 120) { history.back(); gest = null; return; }
    if (!gest.flyttat) {
      const nu = Date.now();
      if (nu - senasteTryck < 300) {           // dubbeltryck
        senasteTryck = 0;
        if (zoom.s > 1) { nollstallZoom(); }
        else {
          const r = $('visareBild').getBoundingClientRect();
          zoom.s = 2.5;
          zoom.x = -(e.clientX - (r.left + r.width / 2)) * 1.5;
          zoom.y = -(e.clientY - (r.top + r.height / 2)) * 1.5;
          begransa();
          ritaZoom(true);
        }
        gest = null;
        return;
      }
      senasteTryck = nu;
    }
    if (zoom.s === 1) { zoom.x = 0; zoom.y = 0; ritaZoom(true); }
  }
  if (pekare.size === 1) {                    // ett finger kvar efter nyp: fortsätt dra
    const [kvar] = pekare.values();
    gest = { typ: 'drag', sx: kvar.x, sy: kvar.y, x: zoom.x, y: zoom.y, flyttat: true };
  } else if (pekare.size === 0) {
    gest = null;
  }
}
yta.addEventListener('pointerup', slappPekare);
yta.addEventListener('pointercancel', slappPekare);

// ---------- Granskning ----------
// Ett kvitto i taget. Godkänt eller makulerat sparas i bakgrunden medan nästa kvitto visas.

const G = { poster: [], i: 0, totalt: 0, orig: '', sess: null, sparKo: Promise.resolve(), bilder: {}, kategori: '', konto: '', projekt: [] };
let ersattPost = null;   // avvisat kvitto som får en ny bild med kameran
let ersattBild = null;
const fmt = n => (n === null || n === undefined || n === '') ? '' : Number(n).toFixed(2).replace('.', ',');
const tal = s => { const v = String(s || '').replace(/[^\d,.\-]/g, '').replace(',', '.'); return v === '' ? null : Number(v); };
function granskaSyns() { return !$('granskvy').classList.contains('dold'); }
const LADDRING = '<div class="gladdring"><svg viewBox="51.2 51.2 409.6 409.6"><circle cx="256" cy="256" r="184" fill="none" stroke="rgba(245,245,229,.22)" stroke-width="24"/>'
  + '<circle class="framsteg" cx="256" cy="256" r="184" fill="none" stroke="#F38E30" stroke-width="24" stroke-linecap="round" stroke-dasharray="1156.1" stroke-dashoffset="1156.1" transform="rotate(-90 256 256)"/>'
  + '<path d="M193 146H319V358L308.5 344L298 358L287.5 344L277 358L266.5 344L256 358L245.5 344L235 358L224.5 344L214 358L203.5 344L193 358Z" fill="#F5F5E5"/>'
  + '<g stroke-linecap="round" stroke-width="13"><path d="M216 192H296" stroke="#3A3A3A"/><path d="M216 226H265.6" stroke="#3A3A3A"/><path d="M216 260H296" stroke="#3A3A3A"/><path d="M216 308H296" stroke="#F38E30"/></g></svg><span>TEXT</span></div>';
const laddring = text => LADDRING.replace('TEXT', text);

$('granska').onclick = oppnaGranskning;
$('gStang').onclick = () => history.back();
$('gKlarTillbaka').onclick = () => history.back();

async function oppnaGranskning() {
  $('granskvy').classList.remove('dold');
  history.pushState({ vy: 'granska' }, '');
  ['gYta', 'gKlar'].forEach(id => $(id).classList.add('dold'));
  $('gLaddar').classList.remove('dold');
  $('gLaddar').innerHTML = laddring('Hämtar kvitton…');
  $('gRakning').textContent = '';
  G.sess = { godk: 0, andr: 0, mak: 0, hopp: 0 };
  try {
    const r = await anropa({ action: 'granska', nyckel: lagra.get('nyckel') });
    if (!r.ok) {
      if (String(r.fel).startsWith('INLOGGNING')) { loggaUt(r.fel.replace('INLOGGNING: ', '')); return; }
      throw new Error(r.fel);
    }
    G.poster = r.poster || [];
    G.i = 0;
    G.totalt = G.poster.length;
    G.projekt = r.projekt || [];
    $('gMomstyp').innerHTML = '<option value="">Välj…</option>' + r.momstyper.map(m => '<option>' + m + '</option>').join('');
    $('gKategori').innerHTML = '';
    r.kategorier.forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gchip'; b.textContent = k; b.dataset.v = k;
      b.onclick = e => { e.preventDefault(); G.kategori = G.kategori === k ? '' : k; ritaKategori(); uppdatera(); };
      $('gKategori').append(b);
    });
    $('gLaddar').classList.add('dold');
    if (!G.poster.length) visaKlar(); else visaPost();
  } catch (e) {
    $('gLaddar').innerHTML = '<span class="gliten" style="font-size:14px;text-align:center">Kunde inte hämta kvittona: ' + e.message + '</span>';
  }
}

// Anropas när bakåt-steget redan är taget (knapp, svep från kanten eller ✕).
function stangGranskning() {
  $('granskvy').classList.add('dold');
  // Loggen uppdateras direkt med det som granskats (antal och färger), sedan hämtas den på riktigt.
  const beslutade = Object.keys(G.beslut || {});
  if (beslutade.length) {
    let cache = null;
    try { cache = JSON.parse(lagra.get('logg') || 'null'); } catch (e) { cache = null; }
    if (cache) {
      cache.ogranskade = Math.max(0, (cache.ogranskade || 0) - beslutade.length);
      (cache.poster || []).forEach(q => { if (G.beslut[q.vernr]) q.status = G.beslut[q.vernr]; });
      lagra.set('logg', JSON.stringify(cache));
      ritaLogg(cache, visarLang, false);
    }
    G.beslut = {};
  }
  G.sess = { godk: 0, andr: 0, mak: 0, hopp: 0 };
  G.sparKo.then(() => laddaLogg(visarLang));
}

function aktuell() { return G.poster[G.i]; }

// Användarens ändringar enligt kommentaren ("Ändrat vid granskning: …"), visas i rutan överst.
function dinaAndringar(p) {
  const d = String(p.kommentar || '').split(' · ').find(x => x.indexOf('Ändrat vid granskning: ') === 0);
  return d ? ' · Dina ändringar: ' + d.slice('Ändrat vid granskning: '.length) : '';
}

const RAKNING = () => Math.min(G.i + 1, G.totalt) + ' av ' + G.totalt;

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
  $('gYta').classList.remove('dold');
  $('gKlar').classList.add('dold');
  $('gRakning').textContent = Math.min(G.i + 1, G.totalt) + ' av ' + G.totalt;
  avbrytMakulera();
  stangForslag();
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

  const fl = $('gFlagga');
  if (p.kontroll) { fl.className = 'gflagga'; fl.innerHTML = '<span class="gring"></span>Claude kontrollerar dina ändringar…'; }
  else if (p.fel) { fl.className = 'gflagga rod'; fl.textContent = '✗ ' + p.fel; }
  else if (p.claude && p.claude.ok) { fl.className = 'gflagga gron'; fl.textContent = '✓ Claude har kontrollerat: ser rätt ut' + dinaAndringar(p); }
  else if (p.claude) { fl.className = 'gflagga'; fl.textContent = '! Claude: ' + p.claude.anm + dinaAndringar(p); }
  else if (avvisad) { fl.className = 'gflagga rod'; fl.textContent = '✗ Claude kunde inte läsa kvittot. Ta en ny bild, fyll i fälten eller makulera.'; }
  else if (p.dubblett) { fl.className = 'gflagga'; fl.textContent = '! Möjlig dubblett av ' + p.dubblett.vernr + ' (' + (p.dubblett.saljare || '') + ', ' + p.dubblett.status.toLowerCase() + ').'; }
  else if (p.kontrollera) { fl.className = 'gflagga'; fl.textContent = '! Att kontrollera: ' + p.kontrollera + dinaAndringar(p); }
  else if (dinaAndringar(p)) { fl.className = 'gflagga gron'; fl.textContent = '✓ Claude har kontrollerat dina ändringar' + dinaAndringar(p); }
  else { fl.className = 'gflagga gron'; fl.textContent = '✓ Inget att kontrollera enligt Claude'; }

  // Fler fält fälls ut när något där behöver ses över.
  const fler = !p.momstyp || /moms/i.test(p.kontrollera) || !!p.kommentar && !avvisad;
  $('gFlerRad').classList.toggle('dold', !fler);
  $('gFler').classList.toggle('oppen', fler);

  $('gBehall').classList.toggle('dold', !p.dubblett);
  $('gMakulera').classList.toggle('dold', !!p.dubblett);

  const utlandsk = !!p.valuta && p.valuta.toUpperCase() !== 'SEK' && p.brutto !== null;
  $('gBrutto').readOnly = utlandsk; $('gValuta').readOnly = utlandsk;
  $('gLasUpp').classList.toggle('dold', !utlandsk);
  ritaKonto2();
  uppdatera();
  G.orig = JSON.stringify(lasFalt());
  uppdatera();  // en gång till: knappen jämför med G.orig
  $('gPanel').scrollTop = 0;
  requestAnimationFrame(() => ['gKommentar', 'gBeskrivning'].forEach(vaxa));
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
function ritaKategori() { document.querySelectorAll('#gKategori .gchip').forEach(b => b.classList.toggle('v', b.dataset.v === G.kategori)); }
function ritaKonto2() { document.querySelectorAll('#gKonto button').forEach(b => b.classList.toggle('v', b.dataset.v === G.konto)); }
document.querySelectorAll('#gKonto button').forEach(b => {
  b.onclick = e => { e.preventDefault(); G.konto = b.dataset.v; ritaKonto2(); uppdatera(); };
});
$('gFler').onclick = () => { const d = $('gFlerRad').classList.toggle('dold'); $('gFler').classList.toggle('oppen', !d); };
$('gLasUpp').onclick = e => { e.preventDefault(); $('gBrutto').readOnly = false; $('gValuta').readOnly = false; $('gLasUpp').classList.add('dold'); uppdatera(); $('gBrutto').focus(); };

function uppdatera() {
  const f = lasFalt();
  const sek = !f.valuta || f.valuta === 'SEK';
  if (sek) $('gBeloppSek').value = f.brutto;
  $('gSekRad').classList.toggle('dold', sek);
  $('gMomsVisningRad').classList.toggle('dold', !sek);
  const moms = (tal(f.moms25) || 0) + (tal(f.moms12) || 0) + (tal(f.moms6) || 0);
  const brutto = tal(f.brutto);
  $('gMomsVisning').textContent = fmt(moms);
  $('gMomsText').textContent = 'Moms ' + fmt(moms) + (brutto !== null ? ' · Netto ' + fmt(brutto - moms) : '') + (sek ? '' : ' ' + f.valuta);
  $('gBruttoEtikett').textContent = sek ? 'Brutto' : 'Brutto (' + f.valuta + ')';
  $('gReprRad').classList.toggle('dold', f.kategori !== 'Representation');
  $('gUtlaggRad').classList.toggle('dold', f.betalsatt !== 'Privat');
  $('gUtlaggText').textContent = 'Bocka i när du fört över ' + (sek && brutto !== null ? fmt(brutto) + ' kr' : 'beloppet') + ' från företagskontot till dig själv.';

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
  if (!f.momstyp && $('gFlerRad').classList.contains('dold')) { $('gFlerRad').classList.remove('dold'); $('gFler').classList.add('oppen'); }
  const p = aktuell();
  ritaKnapp(p, f, saknas);
  return saknas;
}
['gDatum', 'gSaljare', 'gBrutto', 'gValuta', 'gBeloppSek', 'gMomstyp', 'gM25', 'gM12', 'gM6', 'gDeltagare', 'gSyfte', 'gBeskrivning', 'gMomsreg', 'gUtlagg']
  .forEach(id => { $(id).addEventListener('input', uppdatera); $(id).addEventListener('change', uppdatera); });

// Kommentar och beskrivning växer med texten.
function vaxa(id) { const t = $(id); t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }
['gKommentar', 'gBeskrivning'].forEach(id => $(id).addEventListener('input', () => vaxa(id)));
$('gFler').addEventListener('click', () => requestAnimationFrame(() => ['gKommentar', 'gBeskrivning'].forEach(vaxa)));

// ---------- Projekt: autofyll ----------
let forslag = [], forslagVal = -1;
const projNyckel = s => String(s).toLowerCase().replace(/[^a-z0-9åäöæøü]/g, '');
function visaForslag() {
  const text = $('gProjekt').value.trim();
  const ord = text.toLowerCase().split(/\s+/).filter(Boolean);
  const box = $('gForslag');
  if (!ord.length) { stangForslag(); return; }
  forslag = G.projekt.filter(p => ord.every(o => p.toLowerCase().indexOf(o) >= 0)).slice(0, 5);
  forslagVal = forslag.length ? 0 : -1;
  box.innerHTML = '';
  if (forslag.length) { const h = document.createElement('div'); h.className = 'h'; h.textContent = 'Befintliga projekt'; box.append(h); }
  forslag.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = p; b.className = i === 0 ? 'v' : '';
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => valjForslag(i);
    box.append(b);
  });
  if (!forslag.some(p => projNyckel(p) === projNyckel(text))) {
    const ny = document.createElement('div'); ny.className = 'ny'; ny.textContent = 'Nytt projekt: ' + text; box.append(ny);
  }
  box.classList.remove('dold');
}
function valjForslag(i) { if (forslag[i]) $('gProjekt').value = forslag[i]; stangForslag(); $('gProjekt').blur(); }
function stangForslag() { $('gForslag').classList.add('dold'); forslag = []; forslagVal = -1; }
$('gProjekt').addEventListener('input', visaForslag);
$('gProjekt').addEventListener('focus', () => setTimeout(() => $('gProjekt').scrollIntoView({ block: 'start', behavior: 'smooth' }), 300));
$('gProjekt').addEventListener('keydown', e => { if (e.key === 'Enter' && forslag.length) { e.preventDefault(); valjForslag(Math.max(0, forslagVal)); } });
$('gProjekt').addEventListener('blur', () => {
  const v = $('gProjekt').value.trim();
  const traff = G.projekt.find(p => projNyckel(p) === projNyckel(v));
  if (traff) $('gProjekt').value = traff;
  setTimeout(stangForslag, 150);
});

// ---------- Bilder ----------
function hamtaBildData(fileId) {
  if (!fileId) return Promise.reject(new Error('ingen fil'));
  if (!G.bilder[fileId]) {
    G.bilder[fileId] = anropa({ action: 'bild', nyckel: lagra.get('nyckel'), fileId: fileId })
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
function oppnaHelskarm(p, i) {
  if (!p.dubblett) { visaBild(p.fileId, p.vernr, p.vernr, hamtaBildData(p.fileId)); return; }
  visaGalleri([{ fileId: p.fileId, vernr: p.vernr, etikett: 'NY', ny: true },
               { fileId: p.dubblett.fileId, vernr: p.dubblett.vernr, etikett: 'TIDIGARE' }], i);
}

function visaBilder(p) {
  const yta = $('gBild');
  yta.innerHTML = '';
  const rutor = [{ fileId: p.fileId, vernr: p.vernr, ny: true, etikett: p.dubblett ? 'NY · ' + p.vernr : '' }];
  if (p.dubblett) rutor.push({ fileId: p.dubblett.fileId, vernr: p.dubblett.vernr, etikett: 'TIDIGARE · ' + p.dubblett.vernr });
  rutor.forEach(rr => {
    const ruta = document.createElement('div');
    ruta.className = 'gruta' + (p.dubblett ? ' dubb' : '');
    if (rr.etikett) { const e = document.createElement('span'); e.className = 'getikett' + (rr.ny ? ' ny' : ''); e.textContent = rr.etikett; ruta.append(e); }
    const laddar = document.createElement('div'); laddar.innerHTML = laddring('');
    ruta.append(laddar);
    yta.append(ruta);
    hamtaBildData(rr.fileId).then(r => {
      if (aktuell() !== p) return;
      laddar.remove();
      const img = document.createElement('img');
      if (p.dubblett && rr.ny) img.className = 'ny';
      img.src = 'data:' + r.mimeType + ';base64,' + r.data;
      img.onclick = () => oppnaHelskarm(p, rr.ny ? 0 : 1);
      ruta.append(img);
    }).catch(e => { laddar.className = 'gliten'; laddar.textContent = rr.fileId ? 'Bilden kunde inte hämtas.' : 'Ingen fil kopplad.'; });
  });
  if (!p.dubblett && p.status !== 'Avvisad – fyll i') {
    const t = document.createElement('button'); t.className = 'gtryck'; t.textContent = 'Tryck för helskärm';
    t.onclick = () => oppnaHelskarm(p, 0);
    yta.append(t);
  }
  if (p.status === 'Avvisad – fyll i') {
    const b = document.createElement('button');
    b.className = 'gnybild glas';
    b.innerHTML = $('kameraIkon').innerHTML + 'Ta ny bild';
    b.onclick = () => startaErsatt(p);
    yta.append(b);
  }
}

// ---------- Ny bild till ett avvisat kvitto (appens kamera) ----------
function startaErsatt(p) {
  ersattPost = p;
  ersattBild = null;
  document.body.classList.add('ersatt');
  history.pushState({ vy: 'ersatt' }, '');
  $('granskvy').classList.add('dold');
  visaVy('kameravy');
  startaKamera();
  visaStatus('Ny bild för ' + p.vernr, '');
}

// Anropas när bakåt-steget är taget: efter fotot eller om man ångrar sig.
async function avslutaErsatt() {
  const p = ersattPost, fil = ersattBild;
  ersattPost = null; ersattBild = null;
  document.body.classList.remove('ersatt');
  stoppaKamera();
  visaVy('listvy');
  visaStatus('Rikta kameran mot kvittot', '');
  $('granskvy').classList.remove('dold');
  if (!fil || aktuell() !== p) return;
  $('gBild').innerHTML = '<div class="gruta">' + laddring('Claude läser den nya bilden…') + '</div>';
  try {
    const r = await anropa({ action: 'nytt_underlag', nyckel: lagra.get('nyckel'), vernr: p.vernr, fil: fil });
    if (!r.ok) throw new Error(r.fel);
    if (aktuell() !== p) return;
    if (r.avvisad) { if (r.post) p.kommentar = r.post.kommentar; visaPost(); visaFel('Den nya bilden gick inte heller att läsa: ' + r.orsak); return; }
    Object.assign(p, r.post);
    delete p.fel;
    visaPost();
  } catch (e) {
    visaPost();
    visaFel('Den nya bilden kunde inte läsas in: ' + e.message + ' Kopian ligger i Hämtade filer.');
  }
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
    k.disabled = false; k.textContent = 'Makulera ny';
    $('gBehall').disabled = !!saknas.length;
    $('gBehall').textContent = behoverClaude(p, f) ? 'Behåll – Claude kollar' : 'Behåll båda';
    return;
  }
  if (saknas.length) { k.disabled = true; k.classList.add('saknar'); k.textContent = 'Fyll i ' + saknas.join(', '); return; }
  k.disabled = false;
  if (behoverClaude(p, f)) { k.classList.add('claude'); k.textContent = 'Låt Claude kontrollera'; }
  else k.textContent = 'Godkänn';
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
  if (document.activeElement) document.activeElement.blur();
  p.kontroll = true;
  delete p.claude; delete p.fel;
  arbetar(1);
  anropa({ action: 'granska_claude', nyckel: lagra.get('nyckel'), vernr: p.vernr, falt: falt })
    .then(r => {
      if (!r.ok) {
        if (String(r.fel).startsWith('INLOGGNING')) { loggaUt(r.fel.replace('INLOGGNING: ', '')); return; }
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
  if (navigator.vibrate) navigator.vibrate(15);
  const yta = $('gYta');
  yta.classList.add('ut');
  setTimeout(() => {
    yta.classList.remove('ut');
    G.poster.splice(G.i, 1);
    G.poster.push(p);
    visaPost();
  }, 200);
}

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
$('gHoppa').onclick = () => { if (aktuell()) { G.sess.hopp++; nasta(); } };
$('gMakulera').onclick = () => { $('gKnappar').classList.add('dold'); $('gMakRad').classList.remove('dold'); $('gOrsak').value = ''; $('gOrsak').focus(); };
$('gMakAvbryt').onclick = avbrytMakulera;
$('gMakOk').onclick = () => { const o = $('gOrsak').value.trim(); if (o) beslut('makulera', o); else $('gOrsak').focus(); };
$('gOrsak').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('gMakOk').click(); } });
function avbrytMakulera() { $('gMakRad').classList.add('dold'); $('gKnappar').classList.remove('dold'); }

function beslut(typ, orsak) {
  const p = aktuell();
  const falt = lasFalt();
  if (document.activeElement) document.activeElement.blur();
  const andrad = JSON.stringify(falt) !== G.orig;
  if (typ === 'godkann') { G.sess.godk++; if (andrad) G.sess.andr++; } else G.sess.mak++;
  // Dubbletter längre fram i högen som pekar på det här kvittot uppdateras direkt.
  G.poster.forEach(q => {
    if (!q.dubblett || q.dubblett.vernr !== p.vernr) return;
    if (typ === 'makulera') delete q.dubblett; else q.dubblett.status = 'Godkänd';
  });
  arbetar(1);
  G.beslut = G.beslut || {};
  G.beslut[p.vernr] = typ === 'godkann' ? 'Godkänd' : 'Makulerad';
  if (falt.projekt && G.projekt.indexOf(falt.projekt) < 0) { G.projekt.push(falt.projekt); G.projekt.sort(); }
  delete p.fel;
  const sess = G.sess;
  G.sparKo = G.sparKo.then(() => anropa({ action: 'granska_spara', nyckel: lagra.get('nyckel'), vernr: p.vernr, beslut: typ, orsak: orsak || '', falt: falt }))
    .then(r => {
      if (!r.ok) {
        if (String(r.fel).startsWith('INLOGGNING')) { loggaUt(r.fel.replace('INLOGGNING: ', '')); return; }
        throw new Error(r.fel);
      }
    })
    .finally(() => arbetar(-1))
    .catch(e => {
      if (typ === 'godkann') { sess.godk--; if (andrad) sess.andr--; } else sess.mak--;
      if (G.beslut) delete G.beslut[p.vernr];
      Object.assign(p, falt, { fel: 'Sparades inte: ' + e.message });
      G.poster.push(p);
      visaFel(p.vernr + ' sparades inte: ' + e.message + ' Det ligger kvar i högen.');
      if (granskaSyns() && !$('gKlar').classList.contains('dold')) { G.i = G.poster.length - 1; visaPost(); }
    });
  if (navigator.vibrate) navigator.vibrate(15);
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
  const direkt = s.godk - s.andr;
  $('gKlarDetalj').textContent = [
    direkt ? direkt + (direkt === 1 ? ' godkänd direkt' : ' godkända direkt') : '', s.andr ? s.andr + ' ändrade' : '',
    s.mak ? s.mak + ' makulerade' : '', s.hopp ? s.hopp + ' överhoppade' : ''
  ].filter(Boolean).join(' · ');
}

let felTimer = null;
function visaFel(text) {
  $('gFel').textContent = text;
  $('gFel').classList.remove('dold');
  clearTimeout(felTimer);
  felTimer = setTimeout(() => $('gFel').classList.add('dold'), 7000);
}
$('gFel').onclick = () => $('gFel').classList.add('dold');

// ---------- Start ----------
// Ligger sist i filen så att alla variabler hunnit skapas innan appen startar.

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});

if (harGiltigNyckel()) {
  visaKamera();
  ritaKonto();
  kontrolleraNyckel();
} else {
  visaInloggning();
}
