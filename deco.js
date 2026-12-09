'use strict';
/* ---- neve e lucine ---- */
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const n = document.createElement('div'); n.id = 'neve'; n.setAttribute('aria-hidden', 'true');
  const fiocchi = ['❄', '❅', '❆', '•'];
  for (let i = 0; i < 34; i++) {
    const s = document.createElement('span');
    s.textContent = fiocchi[i % 4];
    s.style.left = Math.random() * 100 + 'vw';
    s.style.fontSize = (8 + Math.random() * 14) + 'px';
    s.style.animationDuration = (7 + Math.random() * 10) + 's';
    s.style.animationDelay = (-Math.random() * 15) + 's';
    s.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px');
    n.appendChild(s);
  }
  document.body.prepend(n);
})();
document.querySelectorAll('.lucine').forEach(l => { l.innerHTML = '<i></i>'.repeat(14); });

/* ---- foto: ritaglio quadrato 320px, JPEG leggero ---- */
function fotoDaFile(file) {
  return new Promise((ok, ko) => {
    if (!file || !/^image\//.test(file.type)) return ko(new Error('Scegli un\'immagine'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const lato = Math.min(img.width, img.height), L = 320;
      const c = document.createElement('canvas'); c.width = c.height = L;
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, L, L);
      x.drawImage(img, (img.width - lato) / 2, (img.height - lato) / 2, lato, lato, 0, 0, L, L);
      URL.revokeObjectURL(url);
      let q = .85, d = c.toDataURL('image/jpeg', q);
      while (d.length > 280000 && q > .4) { q -= .1; d = c.toDataURL('image/jpeg', q); }
      ok(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Immagine non leggibile')); };
    img.src = url;
  });
}
const iniziale = n => esc((String(n || '?').trim()[0] || '?').toUpperCase());
const avatarHtml = (foto, nome, cls = '') => foto && /^data:image\/jpeg;base64,/.test(foto)
  ? `<img class="avatar ${cls}" src="${foto}" alt="Foto di ${esc(nome)}">`
  : `<span class="avatar ${cls}" aria-hidden="true">${iniziale(nome)}</span>`;

/* ---- temi della cartolina in base agli interessi ---- */
const TEMI = [
  { k: /libr|lettur|legger|romanz|fumett|manga|poesi|scrittur/, nome: 'Natale tra le pagine', ico: '📚', deco: ['📚','📖','✒️','🔖','⭐'],
    motto: 'Che il tuo regalo sia una storia da ricordare', sfondo: 'linear-gradient(160deg,#5b3a1e,#2d1a0d)', bordo: '#e2b44b' },
  { k: /music|canzon|\bcant|chitarr|\bpiano\b|pianofort|concert|vinil|\bband\b|\bdj\b|\brap\b|\brock\b/, nome: 'Natale a tutto volume', ico: '🎸', deco: ['🎵','🎶','🎸','🎧','🎤'],
    motto: 'Fai suonare le campane... e non solo quelle!', sfondo: 'linear-gradient(160deg,#3b1d6e,#17093a)', bordo: '#f2c14e' },
  { k: /\bcalcio|sport|palestr|corsa|running|tennis|padel|basket|pallavol|bici|cicl|nuot|fitness|yoga|sci\b|sciare|snowboard|calcett/, nome: 'Natale da campioni', ico: '🏆', deco: ['⚽','🏀','🎾','🏆','🥇'],
    motto: 'Un regalo da medaglia d\'oro', sfondo: 'linear-gradient(160deg,#0f6a3a,#063b20)', bordo: '#ffd54a' },
  { k: /cucin|cibo|mangi|dolc|pasticc|torte|biscott|pizza|\bvin[oi]\b|birr|caff|\btè\b|\bthe\b|tisan|ciocc|aperitiv|sushi/, nome: 'Natale goloso', ico: '🍪', deco: ['🍪','☕','🧁','🍷','🍫'],
    motto: 'Un regalo da gustare con calma', sfondo: 'linear-gradient(160deg,#9b4a1c,#5a240b)', bordo: '#f6dc8f' },
  { k: /viagg|montagn|\bmare\b|trekking|escursion|campegg|zaino|avventur|esplor|vacanz/, nome: 'Natale in viaggio', ico: '✈️', deco: ['✈️','🗺️','🏔️','🧭','🎒'],
    motto: 'Il regalo giusto è una piccola avventura', sfondo: 'linear-gradient(160deg,#16607d,#0a2f45)', bordo: '#f6dc8f' },
  { k: /videogioc|gaming|gamer|playstation|ps5|xbox|nintendo|switch|giochi da tavolo|gioc|lego|puzzle/, nome: 'Natale level up', ico: '🎮', deco: ['🎮','👾','🕹️','🎲','⭐'],
    motto: 'Nuovo livello sbloccato: regalo perfetto', sfondo: 'linear-gradient(160deg,#5a1a7a,#1d0a3a)', bordo: '#5ef0c4' },
  { k: /film|cinema|seri[ea]|netflix|anime|disney|marvel|harry potter|star wars/, nome: 'Natale da Oscar', ico: '🎬', deco: ['🎬','🍿','🎥','⭐','🎞️'],
    motto: 'Ciak, si regala!', sfondo: 'linear-gradient(160deg,#7a1520,#2a070b)', bordo: '#e2b44b' },
  { k: /\barte\b|\bartist|disegn|pittur|dipin|foto|creativ|uncinett|maglia|cucit|fai da te|diy|ceramic/, nome: 'Natale d\'artista', ico: '🎨', deco: ['🎨','🖌️','✏️','📷','🧶'],
    motto: 'Un regalo da colorare di meraviglia', sfondo: 'linear-gradient(160deg,#b0345a,#5a1430)', bordo: '#ffd9a0' },
  { k: /moda|vestit|trucc|make ?up|skincare|profum|gioiell|borse|scarpe|beauty|unghie/, nome: 'Natale glamour', ico: '💄', deco: ['💄','💅','👜','💍','✨'],
    motto: 'Brilla più delle luci dell\'albero', sfondo: 'linear-gradient(160deg,#c2477a,#6a1a42)', bordo: '#ffe3a3' },
  { k: /gatt|cane|can[ie]\b|animal|cucciol|caval|coniglio/, nome: 'Natale a quattro zampe', ico: '🐾', deco: ['🐾','🐱','🐶','🦴','❤️'],
    motto: 'Un regalo da coccolare', sfondo: 'linear-gradient(160deg,#8a5a2b,#4a2c12)', bordo: '#ffd99a' },
  { k: /piant|giardin|fiori|natur|orto|bosc/, nome: 'Natale verde', ico: '🌿', deco: ['🌿','🌸','🌱','🍀','🌼'],
    motto: 'Fai sbocciare un sorriso', sfondo: 'linear-gradient(160deg,#2f7a3c,#12381a)', bordo: '#f6dc8f' },
  { k: /tecnolog|computer|informatic|programm|smartphone|gadget|robot|scienz|spazio|astronom/, nome: 'Natale smart', ico: '🚀', deco: ['💻','🚀','🔭','🤖','⚡'],
    motto: 'Un regalo fuori dal comune (e dall\'atmosfera)', sfondo: 'linear-gradient(160deg,#1b3d8a,#081638)', bordo: '#7fdcff' }
];
const TEMA_BASE = { nome: 'Natale magico', ico: '🎄', deco: ['🎄','⭐','🎁','❄️','🔔'],
  motto: 'Che il tuo regalo porti tanta magia', sfondo: 'linear-gradient(160deg,#c0262d,#6e0f16)', bordo: '#e2b44b' };

function scegliTema(p) {
  const t = ((p.i || '') + ' ' + (p.w || []).join(' ')).toLowerCase();
  let best = TEMA_BASE, top = 0;
  for (const tema of TEMI) { const n = (t.match(new RegExp(tema.k.source, 'g')) || []).length; if (n > top) { top = n; best = tema; } }
  return best;
}

const CAPPELLO = `<svg class="cappello" viewBox="0 0 120 100" aria-hidden="true"><path d="M14 78 C30 30 70 6 104 26 C92 36 86 52 88 74 Z" fill="#d22a33"/><path d="M60 14 C80 6 98 12 104 26" fill="none" stroke="#a51d25" stroke-width="3"/><rect x="6" y="70" width="92" height="22" rx="11" fill="#fff"/><circle cx="106" cy="28" r="12" fill="#fff"/></svg>`;

function cartolinaHtml(t, quando) {
  const tema = scegliTema(t.profile), P = t.profile;
  const pos = [[6,8],[82,6],[12,44],[88,40],[4,78],[84,80],[46,4],[50,90],[28,24],[70,60]];
  const deco = pos.map(([x,y],i) => `<b style="left:${x}%;top:${y}%;animation-delay:${-i*.5}s">${tema.deco[i % tema.deco.length]}</b>`).join('');
  const ritratto = t.photo && /^data:image\/jpeg;base64,/.test(t.photo) ? `<img src="${t.photo}" alt="Foto di ${esc(t.name)}">` : `<div class="iniziale">${iniziale(t.name)}</div>`;
  return `<div class="cartolina" style="--sfondo:${tema.sfondo};--bordo:${tema.bordo}">
    <div class="deco" aria-hidden="true">${deco}</div>
    <span class="tema">${tema.ico} ${esc(tema.nome)}</span>
    <div class="ritratto">${ritratto}${CAPPELLO}<span class="icona" aria-hidden="true">${tema.ico}</span></div>
    <p class="intro">Quest'anno sei il Babbo Natale segreto di</p>
    <div class="nome">${esc(t.name)}</div>
    <p class="motto">${esc(tema.motto)}</p>
    <div class="foglio">
      ${P.i ? `<p><b>❤️ Ama:</b> ${esc(P.i)}</p>` : ''}
      <p><b>🎁 Lista dei desideri:</b></p><ul>${(P.w || []).map(x => `<li>${esc(x)}</li>`).join('') || '<li>Sorprendilo!</li>'}</ul>
      <p><b>💶 Budget:</b> fino a ${P.b} €</p>
      ${P.e ? `<p><b>⚠️ Da evitare:</b> ${esc(P.e)}</p>` : ''}
      ${quando ? `<p><b>📅 Scambio:</b> ${esc(quando)}</p>` : ''}
    </div>
    <p class="firma">Buon Natale! 🎅</p>
  </div>`;
}
