'use strict';
const $ = id => document.getElementById(id);
let jwt = sessionStorage.getItem('babbo.jwt') || '';
const errore = t => { $('msg').textContent = t || ''; $('msg').hidden = !t; };
const base = () => location.href.replace(/admin\.html.*$/, '');

async function admin(fn, args) {
  try { return await rpc(fn, args, jwt); }
  catch (e) { if (e.status === 401) { esci(); throw new Error('Sessione scaduta: accedi di nuovo'); } throw e; }
}
function esci() { jwt = ''; sessionStorage.removeItem('babbo.jwt'); $('login').hidden = false; $('pannello').hidden = true; }

$('formLogin').onsubmit = async e => {
  e.preventDefault(); errore('');
  try {
    const r = await fetch(CFG.SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/token?grant_type=password', {
      method:'POST', headers:{ 'Content-Type':'application/json', apikey:CFG.SUPABASE_ANON_KEY },
      body: JSON.stringify({ email:$('email').value, password:$('pwd').value }) });
    const j = await r.json();
    if (!r.ok) throw new Error('Email o password errati');
    jwt = j.access_token; sessionStorage.setItem('babbo.jwt', jwt); $('pwd').value = '';
    await apri();
  } catch (x) { errore(x.message); }
};
async function apri() {
  try {
    if (!(await admin('admin_check'))) throw new Error('Questo account non è autorizzato come admin');
    $('login').hidden = true; $('pannello').hidden = false; await carica();
  } catch (x) { esci(); errore(x.message); }
}
async function carica() {
  const gs = await admin('admin_overview');
  $('elenco').innerHTML = gs.length ? gs.map(g => {
    const ok = g.members.filter(m => m.complete).length;
    return `<div class="card"><h3>${esc(g.name)} ${g.drawn ? '✅ sorteggiato' : ''}</h3>
      <p>Chiave: <b>${esc(g.key)}</b> <button data-a="copia" data-k="${esc(g.key)}">Copia invito</button></p>
      <p>${g.members.length} partecipanti, ${ok} con profilo completo</p>
      <ul>${g.members.map(m => `<li>${m.complete ? '✔' : '⏳'} ${esc(m.name)} (max ${m.budget} €)
        ${g.drawn ? '' : `<button data-a="rimuovi" data-id="${m.id}" aria-label="Rimuovi">✕</button>`}</li>`).join('') || '<li>Nessuno ancora</li>'}</ul>
      ${g.drawn ? `<button data-a="azzera" data-id="${g.id}">Azzera sorteggio</button>`
        : `<button class="primary" data-a="sorteggia" data-id="${g.id}" ${g.members.length < 3 ? 'disabled' : ''}>🎁 Sorteggia${g.members.length < 3 ? ' (min. 3)' : ''}</button>`}
      <button data-a="elimina" data-id="${g.id}">Elimina gruppo</button></div>`; }).join('')
    : '<p>Nessun gruppo ancora.</p>';
}
$('elenco').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; errore('');
  const a = b.dataset.a, id = b.dataset.id;
  try {
    if (a === 'copia') { const t = `Entra nel Babbo Natale Segreto: ${base()}?k=${b.dataset.k}\nChiave: ${b.dataset.k}`;
      if (navigator.share) { try { await navigator.share({ text:t }); return; } catch(x){ if (x.name==='AbortError') return; } }
      try { await navigator.clipboard.writeText(t); b.textContent = 'Copiato ✔'; } catch { prompt('Copia:', t); } return; }
    if (a === 'sorteggia' && !confirm('Fare il sorteggio? Poi nessuno potrà più entrare nel gruppo.')) return;
    if (a === 'azzera' && !confirm('Azzerare il sorteggio? Gli abbinamenti attuali andranno persi.')) return;
    if (a === 'elimina' && !confirm('Eliminare il gruppo e tutti i profili?')) return;
    if (a === 'rimuovi' && !confirm('Rimuovere questa persona?')) return;
    const fn = { sorteggia:['admin_draw','p_group'], azzera:['admin_reset_draw','p_group'], elimina:['admin_delete_group','p_group'], rimuovi:['admin_remove_member','p_member'] }[a];
    await admin(fn[0], { [fn[1]]: id }); await carica();
  } catch (x) { errore(x.message); }
};
$('formGruppo').onsubmit = async e => { e.preventDefault(); errore('');
  try { await admin('admin_create_group', { p_name:$('gnome').value, p_key:$('gchiave').value || null });
    $('gnome').value = $('gchiave').value = ''; await carica(); } catch (x) { errore(x.message); } };
$('aggiorna').onclick = () => carica().catch(x => errore(x.message));
$('esci').onclick = esci;

if (!configured) errore('App non configurata: compila config.js');
else if (jwt) apri();
