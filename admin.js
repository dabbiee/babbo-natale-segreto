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
// quali gruppi hai lasciato aperti (null = mai toccato: con un solo gruppo parte aperto)
let apertiAdmin = null; try { apertiAdmin = JSON.parse(localStorage.getItem('babbo.admin.aperti')); } catch {}
function ricordaAperti() {
  apertiAdmin = [...$('elenco').querySelectorAll('details.gruppo[open]')].map(d => d.dataset.g);
  localStorage.setItem('babbo.admin.aperti', JSON.stringify(apertiAdmin));
}
async function carica() {
  const gs = await admin('admin_overview');
  $('elenco').innerHTML = gs.length ? gs.map(g => {
    const ok = g.members.filter(m => m.complete).length;
    const opz = g.members.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
    const aperto = apertiAdmin ? apertiAdmin.includes(g.id) : gs.length === 1;
    const stato = !g.drawn ? '⏳ prima del sorteggio' : { raccolta: '✅ sorteggiato', voto: '⭐ votazioni aperte', classifica: '🏆 classifica pubblicata' }[g.phase] || '✅ sorteggiato';
    return `<details class="card gruppo" data-g="${g.id}" ${aperto ? 'open' : ''}>
      <summary class="gruppo-testa">
        <span class="g-facce" aria-hidden="true">${g.members.slice(0, 4).map(m => avatarHtml(m.photo, m.name)).join('')}</span>
        <span class="g-titolo"><b>${esc(g.name)}</b><small>👥 ${g.members.length} · ${ok}/${g.members.length} pronti · ${stato}</small></span>
        <span class="g-freccia" aria-hidden="true">▾</span>
      </summary>
      <div class="gruppo-corpo">
      <p>Chiave: <b>${esc(g.key)}</b> <button data-a="copia" data-k="${esc(g.key)}">Copia invito</button></p>
      <p>${g.members.length} partecipanti, ${ok} con profilo completo</p>
      <ul class="membri">${g.members.map(m => `<li>${avatarHtml(m.photo, m.name)}
        <span class="nome">${m.complete ? '✔' : '⏳'} ${esc(m.name)} <small>(max ${m.budget} €)</small></span>
        <input type="file" accept="image/*" data-foto="${m.id}">
        <button class="mini" data-a="foto" data-id="${m.id}" aria-label="Foto di ${esc(m.name)}">📷</button>
        ${g.drawn ? '' : `<button class="mini" data-a="scrivi" data-id="${m.id}" aria-label="Scrivi il profilo di ${esc(m.name)}" title="Scrivi il profilo di ${esc(m.name)}">✏️</button>`}
        <button class="mini" data-a="link" data-id="${m.id}" data-n="${esc(m.name)}" aria-label="Link d'accesso per ${esc(m.name)}" title="Link d'accesso per ${esc(m.name)}">🔗</button>
        ${g.drawn ? '' : `<button class="mini" data-a="rimuovi" data-id="${m.id}" aria-label="Rimuovi ${esc(m.name)}">✕</button>`}</li>`).join('') || '<li>Nessuno ancora</li>'}</ul>
      ${g.drawn ? '' : `<div class="aggiungi"><input class="nuovoNome" maxlength="40" placeholder="Aggiungi una persona (es. Pietro)" aria-label="Nome della persona da aggiungere">
        <button data-a="aggiungi" data-id="${g.id}">+ Aggiungi</button></div>
        <p><small>🔗 accanto a un nome = link d'accesso personale da mandargli: vale una volta sola.</small></p>`}

      <details ${g.rules || g.date ? '' : 'open'}><summary><b>📜 Regole del gruppo</b></summary>
        <label>Data dello scambio<input type="date" class="rdate" value="${esc(g.date || '')}"></label>
        <label>Regole <small>(le vedono tutti i partecipanti)</small>
          <textarea class="rtext" rows="3" maxlength="1000" placeholder="Es. Scambio la sera del 24 a casa di Anna. Niente buoni regalo, sì a cose fatte a mano.">${esc(g.rules || '')}</textarea></label>
        <button data-a="regole" data-id="${g.id}">Salva regole</button></details>

      <details ${!g.drawn || g.exclusions.length ? 'open' : ''}><summary><b>🚫 Coppie bloccate</b> (${g.exclusions.length})</summary>
        <p><small>Le due persone non potranno pescarsi a vicenda (es. fidanzati, fratelli).</small></p>
        <ul>${g.exclusions.map(e => `<li>${esc(e.a)} ↔ ${esc(e.b)} ${g.drawn ? '' : `<button data-a="sblocca" data-id="${e.id}" aria-label="Togli">✕</button>`}</li>`).join('') || '<li>Nessuna</li>'}</ul>
        ${g.drawn ? '<p><small>Per cambiarle azzera prima il sorteggio.</small></p>' : g.members.length < 2 ? '<p><small>Servono almeno 2 partecipanti.</small></p>' :
          `<div class="coppia"><select class="ea">${opz}</select><span>↔</span><select class="eb">${opz}</select></div>
           <button data-a="blocca" data-id="${g.id}">Blocca coppia</button>`}</details>

      ${g.drawn ? (() => { const n = g.members.length, fatti = g.members.filter(m => m.gift_done).length, voti = g.members.filter(m => m.voted).length;
        const FASI = { raccolta: '🎁 Raccolta regali', voto: '⭐ Votazioni aperte', classifica: '🏆 Classifica pubblicata' };
        return `<div class="fase"><p><b>Fase:</b> ${FASI[g.phase]}</p>
          <p>🎁 ${fatti}/${n} hanno scritto il regalo · ⭐ ${voti}/${n} hanno votato</p>
          ${g.phase === 'raccolta' ? `<button class="primary" data-a="fase" data-f="voto" data-id="${g.id}">⭐ Apri le votazioni</button>` : ''}
          ${g.phase === 'voto' ? `<button class="primary" data-a="fase" data-f="classifica" data-id="${g.id}">🏆 Pubblica la classifica</button>
             <button data-a="fase" data-f="raccolta" data-id="${g.id}">Chiudi le votazioni</button>` : ''}
          ${g.phase === 'classifica' ? `<button data-a="fase" data-f="voto" data-id="${g.id}">Nascondi classifica</button>
             <ol class="classifica-admin">${(g.ranking || []).map((r, i) => `<li>${['🥇','🥈','🥉'][i] || ''} <b>${esc(r.name)}</b> — ${r.total} punti <small>(${r.affinity || 0} affinità + ${r.vote || 0} voto${r.gift ? ' · ' + esc(r.gift) : ''})</small></li>`).join('')}</ol>` : ''}
        </div>`; })() : ''}
      <p>${g.drawn ? `<button data-a="azzera" data-id="${g.id}">Azzera sorteggio</button>`
        : `<button class="primary" data-a="sorteggia" data-id="${g.id}" ${g.members.length < 3 ? 'disabled' : ''}>🎁 Sorteggia${g.members.length < 3 ? ' (min. 3)' : ''}</button>`}
      <button data-a="elimina" data-id="${g.id}">Elimina gruppo</button></p></div></details>`; }).join('')
    : '<p>Nessun gruppo ancora.</p>';
  $('elenco').querySelectorAll('.eb').forEach(s => { if (s.options.length > 1) s.selectedIndex = 1; });
}
$('elenco').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; errore('');
  const a = b.dataset.a, id = b.dataset.id;
  try {
    if (a === 'copia') { const t = `Entra nel Babbo Natale Segreto: ${base()}?k=${b.dataset.k}\nChiave: ${b.dataset.k}`;
      if (navigator.share) { try { await navigator.share({ text:t }); return; } catch(x){ if (x.name==='AbortError') return; } }
      try { await navigator.clipboard.writeText(t); b.textContent = 'Copiato ✔'; } catch { prompt('Copia:', t); } return; }
    const card = b.closest('.card');
    if (a === 'aggiungi') { const n = card.querySelector('.nuovoNome').value.trim(); if (!n) throw new Error('Scrivi il nome della persona');
      await admin('admin_add_member', { p_group: id, p_name: n }); await carica(); return; }
    if (a === 'link') {
      if (!confirm(`Creare un nuovo link d'accesso per ${b.dataset.n}? Quando lo apre, ogni accesso precedente a quel profilo smette di funzionare.`)) return;
      const code = await admin('admin_access_link', { p_member: id });
      const t = `Ciao ${b.dataset.n}! 🎅 Entra nel Babbo Natale Segreto con questo link personale (funziona una volta sola, non girarlo a nessuno):\n${base()}?c=${code}`;
      if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (x) { if (x.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(t); b.textContent = '✔'; setTimeout(() => b.textContent = '🔗', 2000); } catch { prompt('Copia e manda questo messaggio:', t); }
      return; }
    if (a === 'scrivi') {
      const li = b.closest('li'), aperto = li.nextElementSibling;
      if (aperto && aperto.classList.contains('modprof')) { aperto.remove(); return; }
      const p = await admin('admin_get_profile', { p_member: id }) || {};
      li.insertAdjacentHTML('afterend', `<li class="modprof">
        <label>Interessi<textarea class="pi" rows="3" maxlength="400" placeholder="Es. libri gialli, trekking, tè">${esc(p.i || '')}</textarea></label>
        <label>Lista dei desideri <small>(uno per riga, max 5)</small><textarea class="pw" rows="4" maxlength="500">${esc((p.w || []).join('\n'))}</textarea></label>
        <label>Budget massimo (€)<input class="pb" type="number" min="5" max="20" value="${p.b || 20}"></label>
        <label>Allergie / cose da evitare<input class="pe" maxlength="120" value="${esc(p.e || '')}"></label>
        <button class="primary" data-a="salvaProf" data-id="${id}">Salva profilo</button> <button data-a="chiudiProf">Chiudi</button></li>`);
      li.nextElementSibling.querySelector('.pi').focus(); return; }
    if (a === 'chiudiProf') { b.closest('li').remove(); return; }
    if (a === 'salvaProf') { const f = b.closest('li');
      const prof = { i: f.querySelector('.pi').value, w: f.querySelector('.pw').value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 5),
        b: Math.min(20, Math.max(5, +f.querySelector('.pb').value || 20)), e: f.querySelector('.pe').value };
      await admin('admin_update_profile', { p_member: id, p_profile: prof }); await carica(); return; }
    if (a === 'foto') { card.querySelector(`input[data-foto="${id}"]`).click(); return; }
    if (a === 'regole') { await admin('admin_set_rules', { p_group:id, p_rules:card.querySelector('.rtext').value, p_date:card.querySelector('.rdate').value || null });
      b.textContent = 'Salvate ✔'; setTimeout(() => b.textContent = 'Salva regole', 2000); return; }
    if (a === 'blocca') { const x = card.querySelector('.ea').value, y = card.querySelector('.eb').value;
      if (x === y) throw new Error('Scegli due persone diverse');
      await admin('admin_add_exclusion', { p_a:x, p_b:y }); await carica(); return; }
    if (a === 'sblocca') { await admin('admin_remove_exclusion', { p_id:id }); await carica(); return; }
    if (a === 'fase') {
      const testi = { voto: 'Aprire le votazioni? Ognuno scoprirà chi era il suo Babbo Natale segreto.', classifica: 'Pubblicare la classifica a tutti?', raccolta: 'Chiudere le votazioni?' };
      if (!confirm(testi[b.dataset.f] || 'Confermi?')) return;
      await admin('admin_set_phase', { p_group: id, p_phase: b.dataset.f }); await carica(); return; }
    if (a === 'azzera' && !confirm('Azzerare il sorteggio? Si perdono abbinamenti, regali dichiarati e voti.')) return;
    if (a === 'sorteggia' && !confirm('Fare il sorteggio? Poi nessuno potrà più entrare nel gruppo.')) return;
    if (a === 'elimina' && !confirm('Eliminare il gruppo e tutti i profili?')) return;
    if (a === 'rimuovi' && !confirm('Rimuovere questa persona?')) return;
    const fn = { sorteggia:['admin_draw','p_group'], azzera:['admin_reset_draw','p_group'], elimina:['admin_delete_group','p_group'], rimuovi:['admin_remove_member','p_member'] }[a];
    await admin(fn[0], { [fn[1]]: id }); await carica();
  } catch (x) { errore(x.message); }
};
$('formGruppo').onsubmit = async e => { e.preventDefault(); errore('');
  try { await admin('admin_create_group', { p_name:$('gnome').value, p_key:$('gchiave').value || null });
    $('gnome').value = $('gchiave').value = ''; await carica(); } catch (x) { errore(x.message); } };
$('elenco').onchange = async e => {
  const f = e.target.closest('input[type=file][data-foto]'); if (!f || !f.files[0]) return; errore('');
  try { const foto = await fotoDaFile(f.files[0]); await admin('admin_set_photo', { p_member: f.dataset.foto, p_photo: foto }); await carica(); }
  catch (x) { errore(x.message); }
};
$('elenco').addEventListener('toggle', e => { if (e.target.matches && e.target.matches('details.gruppo')) ricordaAperti(); }, true);
$('aggiorna').onclick = () => carica().catch(x => errore(x.message));
$('esci').onclick = esci;

if (!configured) errore('App non configurata: compila config.js');
else if (jwt) apri();
