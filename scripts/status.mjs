// Builds the live status page for the always-on lanes: node scripts/status.mjs <out.html> (run by pages.yml).
// Reads lanes.json and runs/*/meta.json only, so it stays fast however big the runs get.
import fs from 'node:fs';

const out = process.argv[2] ?? 'status.html';
const cfg = JSON.parse(fs.readFileSync('lanes.json', 'utf8'));
const metas = fs.readdirSync('runs').flatMap(d => { try { return [JSON.parse(fs.readFileSync(`runs/${d}/meta.json`, 'utf8'))]; } catch { return []; } });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const syd = d => d ? new Date(d).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', dateStyle: 'medium', timeStyle: 'short' }) : '—';
const now = Date.now();

const rows = cfg.lanes.map(l0 => {
  const l = { ...cfg.defaults, ...l0 }, m = metas.find(x => l.run ? x.id === l.run : x.name === l.name);
  if (!l.enabled) return { l, m, state: '⏸ Stopped (press Keep running to restart it)' };
  if (!m) return { l, m, state: `⏳ Not started: waits for the next hourly start, and needs the repository secret <code>${esc(l.secret)}</code>` };
  const fresh = m.updatedAt && now - Date.parse(m.updatedAt) < 20 * 60_000;
  const state = l.months && m.lastTurn >= l.months ? '✅ Finished'
    : m.lock ? '🟢 Running'
    : m.stoppedReason === 'quota' || /quota/i.test(m.stoppedReason ?? '') ? '🌙 Daily free quota used up; resumes after it resets'
    : m.stoppedReason === 'provider_unavailable' ? '🟠 Model busy/overloaded; retries every hour'
    : fresh ? '🟢 Running' : `🕐 Waiting for the next hourly start (last stop: ${esc(m.stoppedReason ?? '—')})`;
  return { l, m, state };
});

const perDay = (l, m) => {
  if (!m?.lastTurn || !m.requests) return null;
  const reqPerMonth = m.requests / m.lastTurn, secs = m.secondsPerMonth ?? 0;
  return Math.max(0.1, Math.min(l.rpd / reqPerMonth, secs ? 86400 / secs : Infinity));
};
const card = ({ l, m, state }) => {
  const done = m?.lastTurn ?? 0, pct = l.months ? Math.min(100, (done / l.months) * 100) : 100, pd = perDay(l, m);
  const eta = pd && l.months && done < l.months ? new Date(now + ((l.months - done) / pd) * 86400_000) : null;
  return `<section>
  <h2>${esc(l.name)}</h2>
  <div class="state">${state}</div>
  <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div>
  <table>
   <tr><td>Months simulated</td><td><b>${done}</b> ${l.months ? `of ${l.months}` : '(keeps going until you stop it)'}</td></tr>
   <tr><td>Model</td><td>${esc(l.provider)} / ${esc(l.model)}</td></tr>
   <tr><td>Last month took</td><td>${m?.secondsPerMonth ? (m.secondsPerMonth / 60).toFixed(1) + ' min' : '—'}</td></tr>
   <tr><td>AI requests so far</td><td>${m?.requests ?? 0}${m?.parseFailures ? ` (${m.parseFailures} unreadable replies)` : ''}</td></tr>
   <tr><td>Speed</td><td>${pd ? `≈ ${pd.toFixed(1)} months per day` : '—'}</td></tr>
   <tr><td>Expected to finish</td><td>${!l.months ? 'never: runs until stopped' : eta ? syd(eta) : done >= l.months ? 'done' : '—'}</td></tr>
   <tr><td>Last update</td><td>${syd(m?.updatedAt)}</td></tr>
  </table>
  <p>${l.enabled ? `<button data-act="stop" data-target="${esc(l.name)}">⏸ Stop</button>` : `<button data-act="start" data-target="${esc(l.name)}">▶ Keep running</button>`}</p>
  ${m ? `<p><a href="./?run=${encodeURIComponent(m.id)}">Open on the map</a> · <a href="runs/${encodeURIComponent(m.id)}/report.md">AI summary log</a> · <a href="runs/${encodeURIComponent(m.id)}/lane.log">Live log</a></p>` : ''}
</section>`;
};

const exps = fs.existsSync('experiments') ? fs.readdirSync('experiments').filter(d => fs.existsSync(`experiments/${d}/summary.md`)) : [];
fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="120"><title>Simulation status</title>
<style>body{font:15px/1.45 system-ui,sans-serif;background:#0f1115;color:#e6e6e6;margin:0;padding:16px;max-width:900px}
h1{font-size:20px;margin:0 0 4px}a{color:#7ab8ff}section{background:#181b22;border:1px solid #2a2f3a;border-radius:10px;padding:14px;margin:12px 0}
h2{font-size:16px;margin:0 0 6px}.state{margin-bottom:8px}.bar{height:8px;background:#2a2f3a;border-radius:4px;overflow:hidden}.bar i{display:block;height:100%;background:#4caf7d}
button{background:#2a3446;color:#e6e6e6;border:1px solid #3a4558;border-radius:6px;padding:5px 12px;font:inherit;cursor:pointer}button:disabled{opacity:.5}
table{border-collapse:collapse;margin-top:8px;width:100%}td{padding:3px 0;border-bottom:1px solid #222733}td:first-child{color:#9aa3b2;width:45%}.muted{color:#9aa3b2;font-size:13px}code{background:#222733;padding:1px 4px;border-radius:3px}</style>
<h1>Simulation status</h1>
<div class="muted">Updated ${syd(now)} (Sydney). This page refreshes itself every 2 minutes. Each card is one always-on run in GitHub's cloud. Every run uses the same seed and start date and differs only in the AI model. <a href="./">Open the map viewer</a> · <a href="https://github.com/hughdwill-byte/Worldleaders/actions/workflows/lanes.yml">Raw job logs</a></div>
${rows.map(card).join('\n')}
<section><h2>Other runs</h2><div class="muted">Press ▶ to make a run keep going automatically (AI runs continue until you stop them; rule-based runs add 120 months).</div>
${metas.filter(m => !rows.some(r => r.m?.id === m.id) && !/^(selfcheck|test)/.test(m.name)).sort((p, q) => (q.updatedAt ?? q.createdAt).localeCompare(p.updatedAt ?? p.createdAt)).map(m => `<p><button data-act="start" data-target="${esc(m.id)}">▶</button> ${esc(m.name)} · ${m.lastTurn} months · ${esc(m.provider)}/${esc(m.model)} · <a href="./?run=${encodeURIComponent(m.id)}">map</a></p>`).join('') || '<p class="muted">None.</p>'}</section>
<div id="msg" class="muted"></div>
<script>
// Start/Stop buttons: ask GitHub to run the control workflow, using the same token as the map viewer's Run buttons
// (fine-grained token, this repo only, Actions: read and write). The token stays in this browser.
const KEY = 'wl-gh-token:hughdwill-byte/Worldleaders', msg = t => document.getElementById('msg').innerHTML = t;
document.addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  let tok = null; try { tok = localStorage.getItem(KEY); } catch {}
  if (!tok) { tok = prompt('Paste a GitHub token (Settings → Developer settings → Fine-grained tokens; only this repo; Actions: Read and write). It is saved in this browser only.'); if (!tok) return; try { localStorage.setItem(KEY, tok.trim()); } catch {} }
  b.disabled = true; msg('Sending…');
  const r = await fetch('https://api.github.com/repos/hughdwill-byte/Worldleaders/actions/workflows/control.yml/dispatches', { method: 'POST',
    headers: { authorization: 'Bearer ' + tok.trim(), accept: 'application/vnd.github+json', 'content-type': 'application/json' },
    body: JSON.stringify({ ref: 'main', inputs: { action: b.dataset.act, target: b.dataset.target } }) });
  if (r.ok) msg((b.dataset.act === 'stop' ? '⏸ Stopping' : '▶ Starting') + ' “' + b.dataset.target + '”. This page shows the change in about 2–3 minutes. A running month finishes first.');
  else { msg('GitHub refused (' + r.status + '). If the token is wrong or expired, it has been forgotten: press the button again to paste a new one.'); if (r.status === 401 || r.status === 403) try { localStorage.removeItem(KEY); } catch {} b.disabled = false; }
});
</script>
${exps.length ? `<section><h2>Rule-based comparison experiments</h2>${exps.map(d => `<p><a href="experiments/${d}/summary.md">${esc(d)}</a></p>`).join('')}</section>` : ''}
`);
console.log('wrote', out);
