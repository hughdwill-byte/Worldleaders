// Changes which runs keep going automatically: node scripts/control.mjs start|stop <runId or lane name>
// Used by .github/workflows/control.yml (the Start/Stop buttons on status.html). Edits lanes.json only.
import fs from 'node:fs';

const [action, target] = process.argv.slice(2);
const cfg = JSON.parse(fs.readFileSync('lanes.json', 'utf8'));
const metas = fs.readdirSync('runs').flatMap(d => { try { return [JSON.parse(fs.readFileSync(`runs/${d}/meta.json`, 'utf8'))]; } catch { return []; } });
const meta = metas.find(m => m.id === target || m.name === target);
const lane = cfg.lanes.find(l => l.name === target || l.run === target || (meta && (l.run === meta.id || l.name === meta.name)));

// free-tier settings by provider (Dec 2026 guesses; edit lanes.json to tune)
const PROVIDER = {
  gemini: { secret: 'API_KEY', rpm: 15, rpd: 500, tpm: 0, concurrency: 4 },
  mistral: { secret: 'MISTRAL_API_KEY', rpm: 50, rpd: 100000, tpm: 0, concurrency: 2 },
  groq: { secret: 'GROQ_API_KEY', rpm: 30, rpd: 1000, tpm: 8000, concurrency: 2 },
  openrouter: { secret: 'OPENROUTER_API_KEY', rpm: 20, rpd: 50, tpm: 0, concurrency: 2 },
  anthropic: { secret: 'ANTHROPIC_API_KEY', rpm: 50, rpd: 100000, tpm: 0, concurrency: 4 },
  mock: { secret: '', rpm: 999, rpd: 1e9, tpm: 0, concurrency: 1 },
};

if (action === 'stop') {
  if (!lane) throw new Error(`No automatic run called "${target}".`);
  lane.enabled = false;
} else if (action === 'start') {
  if (lane) lane.enabled = true;
  else {
    if (!meta) throw new Error(`No run "${target}".`);
    const p = PROVIDER[meta.provider];
    if (!p) throw new Error(`Provider ${meta.provider} can't run in the cloud.`);
    cfg.lanes.push({ name: meta.name, run: meta.id, provider: meta.provider, model: meta.model, ...p,
      // rule-based runs take seconds per month, so they get 120 more months rather than running forever
      months: meta.provider === 'mock' ? meta.lastTurn + 120 : 0, enabled: true });
  }
} else throw new Error('usage: control.mjs start|stop <runId or lane name>');

fs.writeFileSync('lanes.json', JSON.stringify(cfg, null, 2) + '\n');
console.log(`${action}: ${target}`);
