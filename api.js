'use strict';
const CFG = window.BABBO_CONFIG || {};
const configured = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function rpc(fn, args, jwt) {
  if (!configured) throw new Error('App non ancora configurata (manca config.js)');
  let r;
  try {
    r = await fetch(CFG.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', apikey: CFG.SUPABASE_ANON_KEY },
        jwt ? { Authorization: 'Bearer ' + jwt } : {}),
      body: JSON.stringify(args || {})
    });
  } catch { throw new Error('Nessuna connessione. Riprova.'); }
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) { const e = new Error((j && (j.message || j.msg)) || 'Errore ' + r.status); e.status = r.status; throw e; }
  return j;
}
