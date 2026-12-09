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
    corrente = r.token; await vaiHome(); $('mia').scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    $('mia').innerHTML = cartolinaHtml({ name: ultimo.name, profile: ultimo.profile, photo: ultimo.photo }, dataBella(ultimo.date),
      { intro: 'La cartolina di Natale di', firma: 'Buon Natale! 🎅' });
    $('formMod').hidden = true; $('modifica').hidden = false; $('condividi').hidden = false;
    $('formMod').innerHTML = '<h2>Modifica</h2>' + campiProfilo(ultimo.profile, false, ultimo.photo, ultimo.name) +
      (ultimo.drawn ? '<p><small>Interessi e desideri sono bloccati dopo il sorteggio, la foto puoi ancora cambiarla.</small></p><button class="primary" type="submit">Salva foto</button>'
                    : '<button class="primary" type="submit">Salva modifiche</button>') +
      '<button type="button" id="annullaMod">Annulla</button><p id="saved" class="ok" hidden>Salvato ✔</p>';
    $('annullaMod').onclick = () => { $('formMod').hidden = true; $('modifica').hidden = false; $('condividi').hidden = false; $('mia').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    if (ultimo.drawn) $('formMod').querySelectorAll('textarea,input:not([type=file])').forEach(x => x.disabled = true);
    disegnaGara();
    const completo = (ultimo.profile.i || '').trim() && (ultimo.profile.w || []).length;
    $('portaTaverna').innerHTML = `<div class="porta ${completo ? '' : 'chiusa'}">
      <button id="entraTaverna" ${completo ? '' : 'disabled'}><span class="ante" aria-hidden="true">🚪</span> Entra nella tavernetta 🔥</button>
      <small>${completo ? 'Accanto al camino ci sono le cartoline di tutto il gruppo' : 'Completa interessi e lista dei desideri (✏️ Modifica) per entrare'}</small></div>`;
    $('entraTaverna').onclick = apriTaverna;
    collegaCampi(ultimo.name);
  } catch (x) {
    if (/non trovato/i.test(x.message)) { miei = miei.filter(m => m.token !== corrente); salva(); corrente = miei[0]?.token; return miei.length ? vaiHome() : vaiEntra(); }
    errore(x.message);
  }
}
/* ---- regalo fatto, voto e classifica ---- */
const pacchi = n => '🎁'.repeat(n || 0);
const mirini = n => '🎯'.repeat(n || 0);
const SPIEGA = { 3: 'era nella sua lista dei desideri!', 2: 'c\'entra con i suoi interessi', 1: 'nessun collegamento con lista o interessi' };
function disegnaGara() {
  const u = ultimo, g = $('gara'); let h = '';
  if (u.drawn && u.target && u.phase !== 'classifica') {
    const m = u.my_gift;
    h += `<div class="card gara"><h3>🎁 Il regalo che hai fatto a ${esc(u.target.name)}</h3>
      <p><small>Scrivilo dopo lo scambio: l'app calcola l'affinità (1-3 🎯) con la sua lista dei desideri e i suoi interessi. Se sfori il budget perdi un punto.</small></p>
      <form id="formRegalo">
        <label>Che regalo hai fatto?<input id="regalo" maxlength="200" required value="${esc(m ? m.gift : '')}" placeholder="Es. Un giallo di Camilleri e una tisana"></label>
        <label>Quanto hai speso? (€)<input id="spesa" type="number" inputmode="decimal" min="0" max="1000" step="0.01" required value="${m ? m.spent : ''}" placeholder="Es. 18.50"></label>
        <button class="primary" type="submit">${m ? 'Aggiorna' : 'Salva'} il regalo</button>
      </form>
      ${m ? `<p class="punti">Affinità: <span>${mirini(m.affinity)}</span> <b>${m.affinity}/3</b><br><small>${SPIEGA[m.affinity]}${+m.spent > +u.target.profile.b ? ' · ⚠️ fuori budget (-1)' : ''}</small></p>` : ''}
    </div>`;
  }
  if (u.phase === 'voto' && u.received) {
    const r = u.received;
    h += `<div class="card gara voto"><h3>⭐ Vota il regalo che hai ricevuto</h3>
      <div class="chi">${avatarHtml(r.photo, r.name)}<div>Il tuo Babbo Natale segreto era <b>${esc(r.name)}</b>!<br>
      <small>${r.gift ? 'Ti ha regalato: ' + esc(r.gift) : 'Non ha ancora scritto che regalo ti ha fatto.'}</small></div></div>
      <div class="stelle" role="radiogroup" aria-label="Voto da 1 a 4 pacchi regalo">${[1,2,3,4].map(n =>
        `<button type="button" role="radio" aria-checked="${r.vote === n}" aria-label="${n} su 4" data-voto="${n}" class="${r.vote >= n ? 'on' : ''}">🎁</button>`).join('')}</div>
      <p class="ok" id="votato" ${r.vote ? '' : 'hidden'}>Hai dato ${r.vote || 0}/4 pacchi regalo ✔</p></div>`;
  }
  if (u.phase === 'classifica' && u.ranking) {
    h += `<div class="card wrapbanner"><h3>🎬 È finita! Il tuo wrap è pronto</h3>
      <p>Il tuo Babbo Natale Segreto, i punti, i premi e chi ti ha fatto il regalo.</p>
      <button class="primary" id="apriWrap">▶️ Guarda il tuo wrap</button><button id="apriRecap">📊 Recap del gruppo e podio</button></div>`;
    const med = ['🥇','🥈','🥉'];
    h += `<div class="card gara classifica"><h3>🏆 Classifica · ${esc(u.group)}</h3><p><small>Punteggio = affinità (max 3 🎯) + voto di chi ha ricevuto il regalo (max 4 🎁)</small></p>
      <ol>${u.ranking.map((r, i) => `<li class="${i < 3 ? 'podio' : ''}"><span class="pos">${med[i] || (i + 1) + '°'}</span>${avatarHtml(r.photo, r.name)}
        <div class="riga"><b>${esc(r.name)}</b>${r.gift ? `<small>${esc(r.gift)}${r.spent != null ? ' · ' + (+r.spent).toFixed(2).replace('.', ',') + ' €' : ''}</small>` : '<small>regalo non dichiarato</small>'}
        <small>${mirini(r.affinity) || '—'} + ${pacchi(r.vote) || '—'}</small></div><span class="tot">${r.total}</span></li>`).join('')}</ol></div>`;
  }
  g.innerHTML = h;
  if ($('apriWrap')) { $('apriWrap').onclick = () => apriWrap(false); $('apriRecap').onclick = () => apriWrap(true); }
  const f = $('formRegalo');
  if (f) f.onsubmit = async e => { e.preventDefault(); errore('');
    try { await rpc('report_gift', { p_token: corrente, p_gift: $('regalo').value, p_spent: parseFloat(String($('spesa').value).replace(',', '.')) });
      ultimo = await rpc('get_me', { p_token: corrente }); disegnaGara(); } catch (x) { errore(x.message); } };
  g.querySelectorAll('[data-voto]').forEach(b => b.onclick = async () => { errore('');
    try { await rpc('vote_gift', { p_token: corrente, p_stars: +b.dataset.voto }); ultimo = await rpc('get_me', { p_token: corrente }); disegnaGara(); }
    catch (x) { errore(x.message); } });
}
$('condividi').onclick = async () => {
  const b = $('condividi'), t = b.textContent; errore(''); b.disabled = true; b.textContent = '⏳ Preparo…';
  try {
    const r = await condividiCartolina($('mia').querySelector('.cartolina'), ultimo && ultimo.name);
    b.textContent = r === 'scaricata' ? '✔ Immagine salvata' : r === 'condivisa' ? '✔ Condivisa' : t;
  } catch (x) { errore(x.message); b.textContent = t; }
  finally { b.disabled = false; setTimeout(() => b.textContent = t, 2500); }
};
$('modifica').onclick = () => { $('formMod').hidden = false; $('modifica').hidden = true; $('condividi').hidden = true; $('formMod').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
/* ---- tavernetta ---- */
function miniCartolina(m, i) {
  const tema = scegliTema(m.profile), rot = ((i * 37) % 9) - 4;
  const ritratto = m.photo && /^data:image\/jpeg;base64,/.test(m.photo) ? `<img src="${m.photo}" alt="">` : `<span class="iniz">${iniziale(m.name)}</span>`;
  return `<button class="appesa ${m.complete ? '' : 'bozza'}" data-i="${i}" style="--sfondo:${tema.sfondo};--bordo:${tema.bordo};--r:${rot}deg;animation-delay:${-i * .7}s"
      aria-label="Cartolina di ${esc(m.name)}${m.complete ? '' : ' (ancora da completare)'}">
    <span class="molletta" aria-hidden="true"></span>
    ${m.me ? '<span class="tu">Tu</span>' : ''}
    <span class="mini-foto">${ritratto}<span class="mini-cappello" aria-hidden="true">${CAPPELLO}</span></span>
    <span class="mini-nome">${esc(m.name)}</span>
    <span class="mini-tema">${m.complete ? tema.ico + ' ' + esc(tema.nome) : '✍️ sta ancora scrivendo…'}</span>
  </button>`;
}
let tav = null;
async function apriTaverna() {
  errore('');
  try { tav = await rpc('tavernetta', { p_token: corrente }); }
  catch (x) { return errore(x.message); }
  $('tavGruppo').textContent = tav.group;
  $('calze').innerHTML = tav.members.slice(0, 10).map((m, i) =>
    `<span class="calza" style="--r:${(i % 2 ? 6 : -6)}deg"><b>🧦</b><small>${iniziale(m.name)}</small></span>`).join('');
  $('appese').innerHTML = tav.members.map(miniCartolina).join('');
  $('appese').querySelectorAll('.appesa').forEach(b => b.onclick = () => {
    const m = tav.members[+b.dataset.i];
    $('zoomCard').innerHTML = cartolinaHtml({ name: m.name, profile: m.profile, photo: m.photo }, dataBella(tav.date), { intro: 'La cartolina di Natale di' });
    $('zoom').hidden = false; document.body.classList.add('bloccato'); $('chiudiZoom').focus();
  });
  document.body.classList.add('in-taverna'); $('taverna').hidden = false; scrollTo(0, 0);
  if (!history.state || !history.state.taverna) history.pushState({ taverna: 1 }, '');
}
function chiudiZoom() { $('zoom').hidden = true; document.body.classList.remove('bloccato'); }
function chiudiTaverna() { chiudiZoom(); $('taverna').hidden = true; document.body.classList.remove('in-taverna'); scrollTo(0, 0); }
$('esciTaverna').onclick = () => { if (history.state && history.state.taverna) history.back(); else chiudiTaverna(); };
window.addEventListener('popstate', () => { if (!$('taverna').hidden) chiudiTaverna(); });
$('chiudiZoom').onclick = chiudiZoom;
$('zoom').onclick = e => { if (e.target === $('zoom')) chiudiZoom(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('zoom').hidden) chiudiZoom(); });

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
    $('saved').hidden = false; setTimeout(async () => { await vaiHome(); $('mia').scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 700);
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

async function avvio() {
  const code = new URLSearchParams(location.search).get('c');
  if (code) {
    history.replaceState(null, '', location.pathname);
    try {
      const r = await rpc('claim_member', { p_code: code });
      miei = miei.filter(m => !(m.group === r.group && m.name === r.name));
      miei.unshift({ token: r.token, group: r.group, name: r.name }); salva();
      corrente = r.token; await vaiHome();
      $('io').insertAdjacentHTML('afterend', `<p class="ok benvenuto">🎉 Benvenuto ${esc(r.name)}! Questo è il tuo profilo: completalo con ✏️ Modifica.</p>`);
      return;
    } catch (x) { if (!miei.length) vaiEntra(); else { corrente = miei[0].token; await vaiHome(); } return errore(x.message); }
  }
  if (miei.length) { corrente = miei[0].token; vaiHome(); } else vaiEntra();
}
if (!configured) { errore('App non ancora configurata: compila config.js (vedi README).'); }
else avvio();
