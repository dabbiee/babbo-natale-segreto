'use strict';
const $ = id => document.getElementById(id);
const KEY = 'babbo.gruppi';          // [{token, group, name}]
let miei = []; try { miei = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
const salva = () => localStorage.setItem(KEY, JSON.stringify(miei));
let corrente = null, ultimo = null;

function campiProfilo(p, conNome) {
  p = p || { i:'', w:[], b:20, e:'' };
  return `${conNome ? `<label>Il tuo nome<input id="nome" required maxlength="40" placeholder="Es. Giulia"></label>` : ''}
    <label>I tuoi interessi<textarea id="interessi" rows="3" maxlength="400" placeholder="Es. libri gialli, trekking, tè">${esc(p.i)}</textarea></label>
    <label>Wishlist <small>(un desiderio per riga, max 5)</small>
      <textarea id="wishlist" rows="5" maxlength="500" placeholder="Es.&#10;Un libro di Camilleri&#10;Calze natalizie">${esc((p.w||[]).join('\n'))}</textarea></label>
    <label>Budget massimo: <b id="bval">${p.b}</b> €
      <input id="budget" type="range" min="5" max="20" step="1" value="${p.b}"><small>Il tetto è 20 €.</small></label>
    <label>Allergie / cose da evitare <small>(facoltativo)</small>
      <input id="evita" maxlength="120" value="${esc(p.e)}"></label>`;
}
const leggi = () => ({ i:$('interessi').value, w:$('wishlist').value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,5),
  b:+$('budget').value, e:$('evita').value });
function slider() { const b = $('budget'); if (b) b.oninput = () => $('bval').textContent = b.value; }
function errore(t) { $('msg').textContent = t || ''; $('msg').hidden = !t; if (t) scrollTo(0,0); }
function mostra(sez) { ['home','entra'].forEach(s => $(s).hidden = s !== sez); }

function profiloHtml(p) {
  return `<h3>${esc(p.name)}</h3><p><b>Interessi:</b> ${esc(p.profile.i)||'—'}</p>
    <p><b>Wishlist:</b></p><ul>${(p.profile.w||[]).map(x=>`<li>${esc(x)}</li>`).join('')||'<li>—</li>'}</ul>
    <p><b>Budget:</b> max ${p.profile.b} €</p>${p.profile.e?`<p><b>Da evitare:</b> ${esc(p.profile.e)}</p>`:''}`;
}

/* ---- ingresso ---- */
function vaiEntra() {
  $('campi').innerHTML = campiProfilo(null, true); slider();
  const k = new URLSearchParams(location.search).get('k'); if (k) $('chiave').value = k;
  $('annulla').hidden = !miei.length; mostra('entra');
}
$('nuovo').onclick = vaiEntra;
$('annulla').onclick = () => mostra('home');
$('formJoin').onsubmit = async e => {
  e.preventDefault(); errore('');
  try {
    const p = leggi();
    const r = await rpc('join_group', { p_key:$('chiave').value, p_name:$('nome').value, p_profile:p });
    miei.push({ token:r.token, group:r.group, name:$('nome').value.trim() }); salva();
    history.replaceState(null, '', location.pathname);
    corrente = r.token; await vaiHome();
  } catch (x) { errore(x.message); }
};

/* ---- home ---- */
async function vaiHome() {
  mostra('home'); errore('');
  $('gruppi').innerHTML = miei.map(m => `<option value="${esc(m.token)}" ${m.token===corrente?'selected':''}>${esc(m.group)} — ${esc(m.name)}</option>`).join('');
  corrente = $('gruppi').value;
  try {
    ultimo = await rpc('get_me', { p_token: corrente });
    $('stato').innerHTML = `<p>Gruppo <b>${esc(ultimo.group)}</b>: ${ultimo.count} partecipanti. ` +
      (ultimo.drawn ? 'Il sorteggio è stato fatto ✔' : 'Il sorteggio non è ancora stato fatto: puoi ancora modificare il profilo.') + '</p>' +
      (ultimo.rules || ultimo.date ? `<div class="card regole"><h3>📜 Regole del gruppo</h3>${ultimo.date ? `<p><b>Scambio dei regali:</b> ${new Date(ultimo.date + 'T12:00').toLocaleDateString('it-IT', { weekday:'long', day:'numeric', month:'long' })}</p>` : ''}${ultimo.rules ? `<p class="testo">${esc(ultimo.rules)}</p>` : ''}<p><small>Budget massimo: 20 €</small></p></div>` : '');
    $('reveal').hidden = !(ultimo.drawn && ultimo.target); $('dest').hidden = true; $('rivela').hidden = false;
    $('dest').innerHTML = ultimo.target ? profiloHtml(ultimo.target) : '';
    $('formMod').innerHTML = campiProfilo(ultimo.profile, false) +
      (ultimo.drawn ? '<p><small>Profilo bloccato dopo il sorteggio.</small></p>' : '<button class="primary" type="submit">Salva modifiche</button><p id="saved" class="ok" hidden>Salvato ✔</p>');
    if (ultimo.drawn) $('formMod').querySelectorAll('input,textarea').forEach(x => x.disabled = true);
    slider();
  } catch (x) {
    if (/non trovato/i.test(x.message)) { miei = miei.filter(m => m.token !== corrente); salva(); corrente = miei[0]?.token; return miei.length ? vaiHome() : vaiEntra(); }
    errore(x.message);
  }
}
$('gruppi').onchange = () => { corrente = $('gruppi').value; vaiHome(); };
$('rivela').onclick = () => { $('dest').hidden = false; $('rivela').hidden = true; };
$('formMod').onsubmit = async e => {
  e.preventDefault(); errore('');
  try { await rpc('update_profile', { p_token: corrente, p_profile: leggi() });
    $('saved').hidden = false; setTimeout(() => $('saved').hidden = true, 2500);
  } catch (x) { errore(x.message); }
};

/* ---- installazione ---- */
let evt;
if (!(matchMedia('(display-mode: standalone)').matches || navigator.standalone)) {
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) { $('installbox').hidden = false;
    $('installtxt').textContent = 'Per installarla su iPhone: tocca Condividi (⬆︎) in Safari e poi "Aggiungi alla schermata Home".'; }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); evt = e;
    $('installbox').hidden = false; $('installbtn').hidden = false; $('installtxt').textContent = 'Installa l\'app sul telefono:'; });
  $('installbtn').onclick = async () => { if (!evt) return; evt.prompt(); await evt.userChoice; evt = null; $('installbox').hidden = true; };
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

if (!configured) { errore('App non ancora configurata: compila config.js (vedi README).'); }
else if (miei.length) { corrente = miei[0].token; vaiHome(); } else vaiEntra();
