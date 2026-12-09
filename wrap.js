/* Wrap di fine evento: storia personale + recap del gruppo con podio (solo quando la classifica è pubblicata) */
const euro = x => (+x || 0).toFixed(2).replace('.', ',') + ' €';
const posizioni = ms => ms.map(m => ms.findIndex(x => x.total === m.total && (x.vote || 0) === (m.vote || 0) && (x.affinity || 0) === (m.affinity || 0)) + 1);
const annoDi = w => (w.date ? new Date(w.date) : new Date()).getFullYear();
const conAnno = w => String(w.group).includes(annoDi(w)) ? esc(w.group) : `${esc(w.group)} ${annoDi(w)}`;

function premiDi(m, ms) {
  const spese = ms.filter(x => x.spent != null).map(x => +x.spent), p = [];
  const pos = posizioni(ms)[ms.indexOf(m)];
  const budget = m.to ? +((ms.find(x => x.name === m.to) || {}).profile || {}).b || 20 : 20;
  if (pos === 1) p.push(['👑', 'Leggenda del Natale', 'primo posto in classifica']);
  if (m.affinity === 3) p.push(['🔮', 'Telepatia natalizia', 'hai preso una cosa della sua lista']);
  if (m.vote === 4) p.push(['💘', 'Regalo del cuore', 'voto pieno: 4 pacchi su 4']);
  if (m.spent != null && +m.spent > budget) p.push(['🙈', 'Budget? Quale budget?', 'hai sforato il tetto']);
  else if (m.spent != null && spese.length > 1 && +m.spent === Math.max(...spese)) p.push(['💸', 'Mani bucate', 'il regalo più costoso del gruppo']);
  if (m.spent != null && spese.length > 1 && +m.spent === Math.min(...spese) && (m.affinity || 0) >= 2) p.push(['🧠', 'Genio del risparmio', 'il meno caro, ma azzeccato']);
  if (!m.gift) p.push(['🤫', 'Agente segreto', 'il tuo regalo è rimasto un mistero']);
  if (!p.length) p.push(['🎄', 'Spirito natalizio', 'hai portato magia nel gruppo']);
  return p.slice(0, 3);
}

/* ---------- motore delle storie ---------- */
let storia = null;
function apriStoria(slides) {
  let el = document.getElementById('storia');
  if (!el) {
    el = document.createElement('div'); el.id = 'storia'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="barre"></div><button class="chiudi" aria-label="Chiudi">✕</button>
      <div class="slide" aria-live="polite"></div>
      <div class="nav-storia"><button class="indietro" aria-label="Indietro">‹</button><button class="avanti" aria-label="Avanti">›</button></div>`;
    document.body.appendChild(el);
    el.querySelector('.chiudi').onclick = () => { if (history.state && history.state.storia) history.back(); else chiudiStoria(); };
    el.querySelector('.indietro').onclick = e => { e.stopPropagation(); vai(-1); };
    el.querySelector('.avanti').onclick = e => { e.stopPropagation(); vai(1); };
    // tocco a sinistra = indietro, altrove = avanti (i pulsanti dentro la slide fanno da soli)
    el.addEventListener('click', e => {
      if (!storia || e.target.closest('button,a,input')) return;
      vai(e.clientX < innerWidth * 0.3 ? -1 : 1);
    });
  }
  storia = { slides, i: 0, el };
  el.querySelector('.barre').innerHTML = slides.map(() => '<span><i></i></span>').join('');
  el.hidden = false; document.body.classList.add('bloccato'); mostraSlide();
  if (!history.state || !history.state.storia) history.pushState({ storia: 1 }, '');
}
function vai(d) {
  if (!storia) return;
  const n = storia.i + d;
  if (n < 0) return;
  if (n >= storia.slides.length) return storia.el.querySelector('.chiudi').click();
  storia.i = n; mostraSlide();
}
function mostraSlide() {
  const { slides, i, el } = storia, s = slides[i];
  el.style.setProperty('--sfondo', s.sfondo || 'linear-gradient(160deg,#c0262d,#6e0f16)');
  el.querySelectorAll('.barre span').forEach((b, k) => b.className = k < i ? 'fatta' : k === i ? 'ora' : '');
  const box = el.querySelector('.slide');
  box.innerHTML = `<div class="deco" aria-hidden="true">${(s.deco || ['❄️','⭐','❄️','✨','❄️']).map((d, k) => `<span style="--k:${k}">${d}</span>`).join('')}</div>
    <div class="contenuto">${s.html}</div>`;
  box.classList.remove('entra'); void box.offsetWidth; box.classList.add('entra');
  el.classList.toggle('ultima', i === slides.length - 1);
  if (s.dopo) s.dopo(box);
}
function chiudiStoria() {
  const el = document.getElementById('storia'); if (!el) return;
  el.hidden = true; document.body.classList.remove('bloccato'); storia = null;
}
window.addEventListener('popstate', () => { if (storia) chiudiStoria(); });
document.addEventListener('keydown', e => {
  if (!storia) return;
  if (e.key === 'Escape') storia.el.querySelector('.chiudi').click();
  if (e.key === 'ArrowRight') vai(1);
  if (e.key === 'ArrowLeft') vai(-1);
});
function collegaCondividi(box, sel, nome, testo) {
  const b = box.querySelector('.condividiWrap'); if (!b) return;
  b.onclick = async ev => {
    ev.stopPropagation(); const t = b.textContent; b.disabled = true; b.textContent = '⏳ Preparo…';
    try { const r = await condividiCartolina(box.querySelector(sel), nome, testo);
      b.textContent = r === 'scaricata' ? '✔ Immagine salvata' : r === 'condivisa' ? '✔ Condivisa' : t; }
    catch (x) { b.textContent = '⚠️ ' + x.message; }
    finally { b.disabled = false; setTimeout(() => b.textContent = t, 2500); }
  };
}

/* ---------- wrap personale ---------- */
function slidesWrap(w) {
  const ms = w.members, me = ms.find(m => m.name === w.me), pos = posizioni(ms)[ms.indexOf(me)];
  const target = ms.find(m => m.name === me.to), giver = ms.find(m => m.to === me.name);
  const tema = scegliTema(me.profile || {}), budget = +((target || {}).profile || {}).b || 20;
  const premi = premiDi(me, ms), anno = annoDi(w);
  const s = [];
  s.push({ sfondo: tema.sfondo, deco: tema.deco, html: `
    <p class="sopra">${conAnno(w)}</p>
    <div class="grande-foto">${avatarHtml(me.photo, me.name, 'big')}</div>
    <h2>${esc(me.name)},<br>il tuo Babbo Natale Segreto è finito!</h2>
    <p>Ecco com'è andata 🎬</p><p class="tocca-av">Tocca per andare avanti ›</p>` });
  if (target) s.push({ sfondo: 'linear-gradient(160deg,#0f6a3a,#063b20)', deco: ['🎁','🎅','✨','🎁','⭐'], html: `
    <p class="sopra">Quest'anno hai fatto da Babbo Natale segreto a…</p>
    <div class="grande-foto">${avatarHtml(target.photo, target.name, 'big')}</div><h2>${esc(target.name)}</h2>
    ${me.gift ? `<p class="citazione">🎁 ${esc(me.gift)}</p>
      <p>Hai speso <b>${euro(me.spent)}</b> su ${budget} €</p>
      <div class="barra-budget ${+me.spent > budget ? 'sforata' : ''}"><i style="width:${Math.min(100, (+me.spent || 0) / budget * 100)}%"></i></div>
      <p><small>${+me.spent > budget ? 'Un po\' oltre il budget… 🙈' : +me.spent <= budget * .6 ? 'Risparmio da campioni 🧠' : 'Budget usato alla perfezione 👌'}</small></p>`
    : '<p>Non hai mai scritto che regalo hai fatto… resterà un mistero 🤫</p>'}` });
  if (target) s.push({ sfondo: 'linear-gradient(160deg,#3b1d6e,#17093a)', deco: ['🎯','🎁','⭐','🎯','✨'], html: `
    <p class="sopra">I tuoi punti</p>
    <div class="punteggio"><div><b>${mirini(me.affinity) || '—'}</b><small>affinità ${me.affinity || 0}/3</small></div><span>+</span>
      <div><b>${pacchi(me.vote) || '—'}</b><small>voto di ${esc(target.name)} ${me.vote || 0}/4</small></div></div>
    <p class="totale">= ${me.total} punti</p>
    <p><small>${me.affinity ? SPIEGA[me.affinity] : 'affinità non calcolata: regalo non dichiarato'}</small></p>` });
  if (giver) s.push({ sfondo: 'linear-gradient(160deg,#c0262d,#6e0f16)', deco: ['🎅','❤️','🎁','❄️','🎅'], html: `
    <p class="sopra">E il tuo Babbo Natale segreto era…</p>
    <div class="grande-foto rivela">${avatarHtml(giver.photo, giver.name, 'big')}</div><h2>${esc(giver.name)}!</h2>
    ${giver.gift ? `<p class="citazione">🎁 ${esc(giver.gift)}</p>` : '<p>(non ha scritto che regalo ti ha fatto)</p>'}
    <p>Il tuo voto: <b>${pacchi(giver.vote) || 'nessuno'}</b>${giver.vote ? ` ${giver.vote}/4` : ''}</p>` });
  s.push({ sfondo: 'linear-gradient(160deg,#8a5a12,#3d2405)', deco: ['🏆','⭐','✨','🥇','🎉'], html: `
    <p class="sopra">In classifica</p>
    <p class="posizione">${pos}°</p><p>su ${ms.length} · <b>${me.total} punti</b></p>
    <h3>I tuoi premi</h3>
    <ul class="premi">${premi.map(([i, t, d]) => `<li><span>${i}</span><div><b>${t}</b><small>${d}</small></div></li>`).join('')}</ul>` });
  s.push({ sfondo: 'linear-gradient(160deg,#0a241b,#081a12)', deco: ['❄️','✨','❄️','⭐','❄️'], html: `
    <div class="wrapcard" style="--sfondo:${tema.sfondo};--bordo:${tema.bordo}">
      <p class="wc-sopra">🎅 Il mio Babbo Natale Segreto ${anno}</p>
      <div class="wc-testa">${avatarHtml(me.photo, me.name, 'big')}<div><b>${esc(me.name)}</b><small>${esc(w.group)}</small></div>
        <span class="wc-pos">${pos}°<small>${me.total} pt</small></span></div>
      ${target ? `<p>🎁 Ho regalato a <b>${esc(target.name)}</b>${me.gift ? `: ${esc(me.gift)}` : ''}</p>` : ''}
      ${giver ? `<p>🎅 Ho ricevuto da <b>${esc(giver.name)}</b>${giver.gift ? `: ${esc(giver.gift)}` : ''}</p>` : ''}
      <p class="wc-premi">${premi.map(([i, t]) => `<span>${i} ${t}</span>`).join('')}</p>
    </div>
    <p class="azioni-storia"><button class="primary condividiWrap">📤 Condividi il mio wrap</button>
      <button class="apriRecap">📊 Recap e podio del gruppo</button></p>`,
    dopo: box => { collegaCondividi(box, '.wrapcard', 'wrap-' + me.name, 'Il mio wrap del Babbo Natale Segreto 🎅🎁');
      box.querySelector('.apriRecap').onclick = e => { e.stopPropagation(); storia.slides = slidesRecap(w); storia.i = 0;
        storia.el.querySelector('.barre').innerHTML = storia.slides.map(() => '<span><i></i></span>').join(''); mostraSlide(); }; } });
  return s;
}

/* ---------- recap del gruppo + podio ---------- */
function slidesRecap(w) {
  const ms = w.members, pos = posizioni(ms), anno = annoDi(w);
  const conSpesa = ms.filter(m => m.spent != null), tot = conSpesa.reduce((a, m) => a + +m.spent, 0);
  const votati = ms.filter(m => m.vote), media = votati.length ? votati.reduce((a, m) => a + m.vote, 0) / votati.length : 0;
  const caro = conSpesa.slice().sort((a, b) => b.spent - a.spent)[0], economico = conSpesa.slice().sort((a, b) => a.spent - b.spent)[0];
  const centrati = ms.filter(m => m.affinity === 3), cuori = ms.filter(m => m.vote === 4);
  const persona = m => `${avatarHtml(m.photo, m.name)}<b>${esc(m.name)}</b>`;
  const s = [];
  s.push({ sfondo: 'linear-gradient(160deg,#c0262d,#6e0f16)', deco: ['🎄','⭐','🎁','❄️','🔔'], html: `
    <p class="sopra">Recap · Natale ${anno}</p><h2>${esc(w.group)}</h2><p><small>A pari punti vince chi ha il voto più alto, poi l’affinità.</small></p>
    <div class="numeri">
      <div><b>${ms.length}</b><small>Babbi Natale</small></div>
      <div><b>${conSpesa.length}</b><small>regali dichiarati</small></div>
      <div><b>${euro(tot).replace(',00', '')}</b><small>spesi in tutto</small></div>
      <div><b>${conSpesa.length ? euro(tot / conSpesa.length) : '—'}</b><small>a testa in media</small></div>
      <div><b>${media ? media.toFixed(1).replace('.', ',') : '—'}</b><small>voto medio 🎁 su 4</small></div>
      <div><b>${centrati.length}</b><small>centrati in pieno 🎯</small></div>
    </div><p class="tocca-av">Tocca per andare avanti ›</p>` });
  s.push({ sfondo: 'linear-gradient(160deg,#0f6a3a,#063b20)', deco: ['🎁','➡️','🎅','✨','🎁'], html: `
    <p class="sopra">La catena dei regali</p><h2>Chi ha regalato cosa a chi</h2>
    <ul class="catena">${ms.filter(m => m.to).map(m => `<li><span class="da">${persona(m)}</span><span class="freccia">🎁→</span><span class="a">${esc(m.to)}</span>
      <small>${m.gift ? esc(m.gift) : 'regalo segreto 🤫'}${m.spent != null ? ' · ' + euro(m.spent) : ''}</small></li>`).join('')}</ul>` });
  const premi = [];
  if (caro) premi.push(['💸', 'Mani bucate', caro, `${caro.gift ? esc(caro.gift) + ' · ' : ''}${euro(caro.spent)}`]);
  if (economico && economico !== caro) premi.push(['🧠', 'Genio del risparmio', economico, `${economico.gift ? esc(economico.gift) + ' · ' : ''}${euro(economico.spent)}`]);
  centrati.slice(0, 3).forEach(m => premi.push(['🔮', 'Telepatia natalizia', m, 'era nella lista dei desideri']));
  cuori.slice(0, 3).forEach(m => premi.push(['💘', 'Regalo del cuore', m, 'voto pieno 4/4']));
  if (premi.length) s.push({ sfondo: 'linear-gradient(160deg,#3b1d6e,#17093a)', deco: ['🏅','✨','⭐','🏅','✨'], html: `
    <p class="sopra">Premi speciali</p><h2>And the winner is…</h2>
    <ul class="premi">${premi.map(([i, t, m, d]) => `<li><span>${i}</span>${avatarHtml(m.photo, m.name)}<div><b>${t}: ${esc(m.name)}</b><small>${d}</small></div></li>`).join('')}</ul>` });
  const p = [ms[1], ms[0], ms[2]];
  s.push({ sfondo: 'linear-gradient(160deg,#8a5a12,#3d2405)', deco: ['🎉','🏆','✨','🎊','⭐'], html: `
    <div class="recapcard">
      <p class="sopra">🏆 Il podio · ${conAnno(w)}</p>
      <div class="podio">${p.map((m, k) => m ? `<div class="gradino g${[2, 1, 3][k]}">
        <div class="pf">${[2, 1, 3][k] === 1 ? '<span class="corona">👑</span>' : ''}${avatarHtml(m.photo, m.name, 'big')}</div>
        <b>${esc(m.name)}</b><small>${m.total} punti</small>
        <div class="blocco">${['🥇', '🥈', '🥉'][pos[ms.indexOf(m)] - 1] || ''}<span>${pos[ms.indexOf(m)]}°</span></div></div>` : '<div class="gradino vuoto"></div>').join('')}</div>
      ${ms.length > 3 ? `<ol class="resto" start="4">${ms.slice(3).map((m, k) => `<li><span>${pos[k + 3]}°</span>${esc(m.name)}<b>${m.total}</b></li>`).join('')}</ol>` : ''}
    </div>
    <p class="azioni-storia"><button class="primary condividiWrap">📤 Condividi il podio</button></p>`,
    dopo: box => { collegaCondividi(box, '.recapcard', 'podio-' + w.group, `Il podio del Babbo Natale Segreto · ${w.group} 🏆🎅`);
      coriandoli(box); } });
  return s;
}
function coriandoli(box) {
  const c = document.createElement('div'); c.className = 'coriandoli'; c.setAttribute('aria-hidden', 'true');
  const col = ['#e2b44b', '#c0262d', '#fff', '#2f7a3c', '#7fdcff'];
  c.innerHTML = Array.from({ length: 40 }, (_, k) =>
    `<i style="left:${(k * 37) % 100}%;background:${col[k % 5]};animation-delay:${(k % 10) * .12}s;--r:${(k * 53) % 360}deg"></i>`).join('');
  box.appendChild(c);
}

async function apriWrap(recap) {
  errore('');
  try {
    const w = await rpc('wrap', { p_token: corrente });
    apriStoria(recap ? slidesRecap(w) : slidesWrap(w));
  } catch (x) { errore(x.message); }
}
