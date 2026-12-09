'use strict';
const $ = id => document.getElementById(id);
const KEY = 'babbo.gruppi';          // [{token, group, name}]
let miei = []; try { miei = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
const salva = () => localStorage.setItem(KEY, JSON.stringify(miei));
let corrente = null, ultimo = null, fotoNuova;   // fotoNuova: undefined = non toccata, '' = tolta, dataURL = nuova

function campiProfilo(p, conNome, foto, nome) {
  p = p || { i:'', w:[], b:20, e:'' };
  return `<div class="fotobox"><span id="anteprima">${avatarHtml(foto, nome || '?', 'big')}</span>
      <div><label style="margin:0">La tua foto <small>(facoltativa)</small></label>
      <input type="file" id="foto" accept="image/*">
      <button type="button" class="mini" id="scegliFoto">📷 ${foto ? 'Cambia' : 'Scegli'} foto</button>
      ${foto ? '<button type="button" class="mini" id="togliFoto">Togli</button>' : ''}</div></div>
    ${conNome ? `<label>Il tuo nome<input id="nome" required maxlength="40" placeholder="Es. Giulia"></label>` : ''}
    <label>I tuoi interessi <small>(scegliamo il tema della tua cartolina da qui!)</small>
      <textarea id="interessi" rows="3" maxlength="400" placeholder="Es. libri gialli, trekking, tè, videogiochi">${esc(p.i)}</textarea></label>
    <label>Lista dei desideri <small>(uno per riga, max 5)</small>
      <textarea id="wishlist" rows="5" maxlength="500" placeholder="Es.&#10;Un libro di Camilleri&#10;Calze natalizie">${esc((p.w||[]).join('\n'))}</textarea></label>
    <label>Budget massimo: <b id="bval">${p.b}</b> €
      <input id="budget" type="range" min="5" max="20" step="1" value="${p.b}"><small>Il tetto è 20 €.</small></label>
    <label>Allergie / cose da evitare <small>(facoltativo)</small>
      <input id="evita" maxlength="120" value="${esc(p.e)}"></label>`;
}
const leggi = () => ({ i:$('interessi').value, w:$('wishlist').value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,5),
  b:+$('budget').value, e:$('evita').value });
function collegaCampi(nome) {
  fotoNuova = undefined;
  const b = $('budget'); if (b) b.oninput = () => $('bval').textContent = b.value;
  const f = $('foto'); if (!f) return;
  $('scegliFoto').onclick = () => f.click();
  f.onchange = async () => { try { fotoNuova = await fotoDaFile(f.files[0]); $('anteprima').innerHTML = avatarHtml(fotoNuova, nome, 'big'); } catch (x) { errore(x.message); } };
  if ($('togliFoto')) $('togliFoto').onclick = () => { fotoNuova = ''; $('anteprima').innerHTML = avatarHtml('', nome, 'big'); };
}
function errore(t) { $('msg').textContent = t || ''; $('msg').hidden = !t; if (t) scrollTo({ top: 0, behavior: 'smooth' }); }
function mostra(sez) { ['home','entra'].forEach(s => $(s).hidden = s !== sez); }
const dataBella = d => d ? new Date(d + 'T12:00').toLocaleDateString('it-IT', { weekday:'long', day:'numeric', month:'long' }) : '';

/* ---- ingresso ---- */
function vaiEntra() {
  $('campi').innerHTML = campiProfilo(null, true, '', '?'); collegaCampi('?');
  const k = new URLSearchParams(location.search).get('k'); if (k) $('chiave').value = k;
  $('annulla').hidden = !miei.length; mostra('entra');
}
$('nuovo').onclick = vaiEntra;
$('annulla').onclick = () => mostra('home');
$('formJoin').onsubmit = async e => {
  e.preventDefault(); errore('');
  const bt = e.submitter || $('formJoin').querySelector('button.primary'); bt.disabled = true;
  try {
    const r = await rpc('join_group', { p_key:$('chiave').value, p_name:$('nome').value, p_profile:leggi() });
    if (fotoNuova) { try { await rpc('set_photo', { p_token:r.token, p_photo:fotoNuova }); } catch {} }
    miei.push({ token:r.token, group:r.group, name:$('nome').value.trim() }); salva();
    history.replaceState(null, '', location.pathname);
    corrente = r.token; await vaiHome();
  } catch (x) { errore(x.message); } finally { bt.disabled = false; }
};

/* ---- home ---- */
async function vaiHome() {
  mostra('home'); errore('');
  $('gruppi').innerHTML = miei.map(m => `<option value="${esc(m.token)}" ${m.token===corrente?'selected':''}>${esc(m.group)} — ${esc(m.name)}</option>`).join('');
  corrente = $('gruppi').value;
  try {
    ultimo = await rpc('get_me', { p_token: corrente });
    $('io').innerHTML = `${avatarHtml(ultimo.photo, ultimo.name)}<div><b>Ciao ${esc(ultimo.name)}!</b><br><small>Gruppo ${esc(ultimo.group)} · ${ultimo.count} partecipanti</small></div>`;
    $('stato').innerHTML = `<p>${ultimo.drawn ? '✅ Il sorteggio è stato fatto!' : '⏳ Il sorteggio non è ancora stato fatto: puoi ancora modificare il profilo.'}</p>` +
      (ultimo.rules || ultimo.date ? `<div class="card regole"><h3>📜 Regole del gruppo</h3>${ultimo.date ? `<p><b>Scambio dei regali:</b> ${dataBella(ultimo.date)}</p>` : ''}${ultimo.rules ? `<p class="testo">${esc(ultimo.rules)}</p>` : ''}<p><small>Budget massimo: 20 €</small></p></div>` : '');
    const visto = localStorage.getItem('babbo.aperta.' + corrente) === '1';
    $('reveal').hidden = !(ultimo.drawn && ultimo.target);
    $('dest').innerHTML = ultimo.target ? cartolinaHtml(ultimo.target, dataBella(ultimo.date)) : '';
    $('busta').hidden = visto; $('dest').hidden = !visto; $('busta').classList.remove('aperta');
    $('formMod').innerHTML = campiProfilo(ultimo.profile, false, ultimo.photo, ultimo.name) +
      (ultimo.drawn ? '<p><small>Interessi e desideri sono bloccati dopo il sorteggio, la foto puoi ancora cambiarla.</small></p><button class="primary" type="submit">Salva foto</button>'
                    : '<button class="primary" type="submit">Salva modifiche</button>') + '<p id="saved" class="ok" hidden>Salvato ✔</p>';
    if (ultimo.drawn) $('formMod').querySelectorAll('textarea,input:not([type=file])').forEach(x => x.disabled = true);
    collegaCampi(ultimo.name);
  } catch (x) {
    if (/non trovato/i.test(x.message)) { miei = miei.filter(m => m.token !== corrente); salva(); corrente = miei[0]?.token; return miei.length ? vaiHome() : vaiEntra(); }
    errore(x.message);
  }
}
$('gruppi').onchange = () => { corrente = $('gruppi').value; vaiHome(); };
function apriBusta() {
  const b = $('busta'); if (b.classList.contains('aperta')) return;
  b.classList.add('aperta');
  setTimeout(() => { b.hidden = true; $('dest').hidden = false; localStorage.setItem('babbo.aperta.' + corrente, '1');
    $('dest').scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 750);
}
$('busta').onclick = apriBusta;
$('busta').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apriBusta(); } };
$('formMod').onsubmit = async e => {
  e.preventDefault(); errore('');
  try {
    if (!ultimo.drawn) await rpc('update_profile', { p_token: corrente, p_profile: leggi() });
    if (fotoNuova !== undefined) await rpc('set_photo', { p_token: corrente, p_photo: fotoNuova || null });
    $('saved').hidden = false; setTimeout(() => vaiHome(), 900);
  } catch (x) { errore(x.message); }
};

/* ---- installazione ---- */
let evt;
if (!(matchMedia('(display-mode: standalone)').matches || navigator.standalone)) {
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) { $('installbox').hidden = false;
    $('installtxt').textContent = '📲 Per installarla su iPhone: tocca Condividi (⬆︎) in Safari e poi "Aggiungi alla schermata Home".'; }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); evt = e;
    $('installbox').hidden = false; $('installbtn').hidden = false; $('installtxt').textContent = '📲 Installa l\'app sul telefono: '; });
  $('installbtn').onclick = async () => { if (!evt) return; evt.prompt(); await evt.userChoice; evt = null; $('installbox').hidden = true; };
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

if (!configured) { errore('App non ancora configurata: compila config.js (vedi README).'); }
else if (miei.length) { corrente = miei[0].token; vaiHome(); } else vaiEntra();
