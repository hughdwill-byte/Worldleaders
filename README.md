# AI World Governance Simulator

197 leaders (one per country: 193 UN members, Holy See, Palestine, Kosovo, Taiwan) govern a real-data Earth month by month. Each leader's top duty is its own population; nothing tells it to be peaceful or aggressive. Every decision, briefing and outcome is saved so you can replay it, branch it and compare runs.

The full design is in [SPEC.md](SPEC.md). Model simplifications and known limits are in [NOTES.md](NOTES.md). Data coverage (real vs estimated) is in [data/quality-report.md](data/quality-report.md).

**Live viewer:** https://hughdwill-byte.github.io/Worldleaders/

## Setup (Windows, macOS or Linux)

1. Install **Node.js 22 LTS or newer** from nodejs.org. You don't need Python, WSL or Docker.
2. In this folder:
   ```bash
   npm install
   ```
   ```bash
   npm test
   ```
   The test takes about 10 seconds. It checks determinism, that budgets balance with debt, a 24-month run with all 197 countries, and that border changes, civil war and regime collapse all happen.

## Run it

Create a 24-month run with free rule-based "mock" leaders (about 10 seconds):
```bash
npm run sim -- --new --name baseline --turns 24
```
Open the viewer at http://localhost:5173:
```bash
npm start
```

In the viewer:
- **Map**: borders are drawn by dissolving the regions each country owns, so annexations and breakaway states show up. Occupied regions are hatched in the occupier's colour, rebel-held regions are dotted, and red dashes mark front lines. The colour dropdown switches layers: GDP per capita, growth, stability, approval, unrest, welfare, military, at war, regime type, dominant incentive, press freedom, refugees, resources, religion/minorities, and attitude toward the selected country. Overlays add war fronts, alliances, trade arcs, sanctions, aid and event markers.
- **Timeline** (bottom): drag to any month, or use Play and step. Regions that changed hands flash yellow.
- **Country** tab: click any country. Click a stat to chart it. The tab also shows bloc approval, incentive weights, the leader's private assessment, public statement, directives and the briefing it saw, cables, constitution version history, and government and leader history.
- **Events**, **World** (dashboard, including the `suspects_simulation` count) and **Compare** (two runs or branches side by side).
- Run controls appear only when the local server is running: **Next month**, **Run N**, **Auto-play**, **Pause**, **New run**, and **Branch here** (with an incentive preset).

### CLI
```bash
npm run sim -- --new --name "baseline" --turns 12
```
```bash
npm run sim -- --run <runId> --turns 12
```
```bash
npm run sim -- --run <runId> --turns quota
```
```bash
npm run sim -- --branch <runId> --from 24 --preset welfare --turns 12
```
```bash
npm run sim -- --list
```
```bash
npm run sim -- --estimate <runId>
```
- `--turns quota` keeps going until the daily quota runs out.
- `--branch` presets are `welfare`, `approval`, `survival`, `power` and `equal`. Use `--weights file.json` to set weights per country.
- Other flags: `--seed N`, `--countries dev`, `--start 2026-11`, `--force` (ignore a stale lock) and `--hours 5` (stop before a deadline).
- Press Ctrl+C to pause cleanly after the current call.

## Real AI leaders

1. Copy `.env.example` to `.env` and set `PROVIDER=gemini` and `API_KEY=...` (a free key from Google AI Studio). Keep `COUNTRIES=dev` at first: 20 major countries use the real model and the rest use mock leaders.
2. Check what a month costs, then run:
   ```bash
   npm run sim -- --new --name "gemini dev" --turns 1
   ```
   Before each run you see something like "This month needs ~45 requests; 830 left today". If the daily quota runs out mid-month, the run saves progress and stops cleanly. The next start resumes exactly where it stopped.
3. When you're happy with it, set `COUNTRIES=all`. Every country is then in play within a fixed budget of about 50 AI calls a month (`LLM_CALLS_PER_MONTH`):
   - The 20 major powers decide every month.
   - Countries in trouble get a turn: war, riots, top-decile coup risk, new sanctions, a new government, or a cable from a major power.
   - A rotation makes sure every country gets a full review at least once every 12 months.
   - In between, countries follow the **standing orders** their own AI leader wrote last time (up to 5 "if X then do Y" rules).
   - About 4 requests run at once within your rate limit, so a month takes about 3–4 minutes and the free tier manages about 10 months a night.
   - For long runs, `npm run sim -- --new --name long --cadence quarterly` lets AI leaders decide every 3 months while the world still steps monthly.

Every prompt and response is saved in `runs/<id>/agents/<month>/<ISO3>.json`. Prompts are plain-text templates in `prompts/`, so you can read and edit them. The same model is used for every country, and it is recorded in `meta.json`. Other providers are `anthropic`, `groq`, `openrouter` and `ollama`, plus any OpenAI-compatible endpoint via `BASE_URL`. For paid providers, set `PRICE_IN_PER_M` / `PRICE_OUT_PER_M` and a `MAX_SPEND_USD` hard stop.

Extras that use the same provider:
- **Real constitutions, once:** this replaces the template constitutions with AI summaries of each country's actual arrangements. It's cached and resumable, and costs 1 request per country (start with the 20 dev countries):
  ```bash
  npm run constitutions -- --only dev
  ```
- **Headlines:** one request per month writes newspaper headlines and protest slogans for the month's major events. They appear in the World tab and the event log. Set `FLAVOUR=off` to save quota.
- **If the model is overloaded** (HTTP 503), the run stops cleanly and saves progress. Run the same command again later. Don't switch leaders to `gemini-3.8-flash` or `gemini-3-flash-preview` on the free tier: they allow only about 20 requests a day. Keep one leader model per run so results stay comparable; you can put headlines, summaries and constitution drafting on a second model with `SECONDARY_PROVIDER` / `SECONDARY_MODEL`.

## Always-on cloud runs ("lanes"): nothing to start, PC can be off

`lanes.json` lists long runs that GitHub runs in the cloud at the same time, each with a different AI model on its own free quota:
- Gemini Flash-Lite (the main dataset)
- Gemma 4 31B (same Gemini key, separate quota)
- Mistral Small
- Groq Llama 3.3 70B

All lanes use the same seed, start month and settings, so the only thing that differs is the model. The workflow `.github/workflows/lanes.yml` starts every hour:
- A lane that's running keeps going.
- A lane that used up its daily quota resumes after the reset (Gemini: about 7pm Sydney).
- A lane without its key is skipped.

Results are committed after **every month**, and the website republishes.

- **Watch progress:** https://hughdwill-byte.github.io/Worldleaders/status.html. It shows months done, minutes per month, the expected finish date, and links to the map, the AI summary log and the live log. It refreshes itself every 2 minutes and works on your phone.
- **Add a model:** add the repository secret named in its lane (`MISTRAL_API_KEY` or `GROQ_API_KEY`) under **Settings → Secrets and variables → Actions**. It starts within the hour.
- **Start or stop runs from the status page:**
  - Each card has **⏸ Stop** / **▶ Keep running**.
  - **Other runs** lists every other run with a **▶** button, which makes it keep going automatically too.
  - The first press asks for the same GitHub token as the map's Run buttons.
  - The main Gemini run has `"months": 0`, so it never stops by itself.
  - To pause everything: **Actions → lanes → ⋯ → Disable workflow**.
- **Change limits:** edit `rpm`, `rpd` or `tpm` per lane in `lanes.json`.

Pushing `lanes.json` starts the lanes straight away.

Rule-based comparison data for every incentive preset (5 seeds × 120 months) is in `experiments/presets-*/summary.md`.

## How to start an overnight run from your phone

One-time setup on github.com:
1. Push this repo to GitHub.
2. Go to **Settings → Secrets and variables → Actions → New repository secret**, name it `API_KEY` and paste your key.
3. Optionally add **Variables** such as `PROVIDER` (default `gemini`), `MODEL`, `RPM`, `RPD`, and `SCHEDULED_RUN_ID` (the run the nightly schedule continues).

Each night:
1. Open the GitHub app and go to your repo → **Actions → simulate → Run workflow**.
2. Leave `runId` blank to continue the newest run, or fill in `newRunName` to start a new one. `turns` = `quota` uses the whole daily quota.
3. The job stops before GitHub's ~6h limit or when the quota is used up, then commits results to the repo.

The nightly schedule now lives in the lanes workflow (above). Two `simulate` jobs never write at once (`concurrency`). A run in progress is locked in `meta.json`, and a stale lock can be overridden with `force`.

## Tests with different incentive weights

Press **＋ New test** (on the website or the local viewer).

1. **Start from:** a fresh real-world start, or a **branch** of the run you're viewing at the month shown ("what if, from here, …").
2. **AI leaders** (fresh starts only): 20 major countries, about 20 Gemini requests per month, or all 197, about 200.
3. **Base incentive weights:**
   - **Realistic:** each government as it really behaves.
   - **Everyone 100%** of one incentive: welfare, approval, regime survival or national power.
   - **Equal mix.**
4. **Overrides** (optional): pick a country or a group (all countries, democracies, autocracies, or one government type such as military juntas), set the four sliders, then **Add override**. A country override beats a group, which beats "all countries". Each override is scaled so its four weights total 100%.
5. **Months to simulate now**, then **Start test**.

Every test is saved as its own run (listed in the **Run** menu) and is never overwritten. You can keep running it later with **Next month**.

### AI summary logs

Each test has a log, `runs/<id>/report.md`, rebuilt after every month. It covers:
- the setup and incentive weights
- the world's trajectory
- scores by government type
- the biggest country changes, territory and regime changes, and wars
- AI behaviour statistics (cooperative, aggressive, repressive) and "suspects simulation" remarks
- a month-by-month account of major events and AI decisions, with the leaders' reasoning
- a comparison with the parent run, for branches

The log opens with instructions for an AI reader. To use it:
- **One test:** in the **World** tab, use **Download** or **Copy**, then paste it into ChatGPT, Claude or Gemini and ask for a summary of the major events and key findings.
- **Two tests:** in the **Compare** tab, the combined log asks the AI to compare them.
- **From the command line:** `npm run report -- --run <id>` or `npm run report -- --all`.

## Realism checks and analysis tools

How the realism works:
- **Rare events use published base rates and risk factors**, with sources noted in `engine/constants.ts`. Each one shows its drivers in the event's "why".
  - Civil-war onset follows Fearon & Laitin with PITF factors: about 1.9 per 100 country-years.
  - Coups follow Powell & Thyne: about half of attempts succeed, and most happen in Africa, the Americas and the Middle East.
  - Protest campaigns follow Chenoweth: participation against the 3.5% "tipping" share, defections and momentum.
  - Civil wars last years: about an 8-year mean.
- **Benchmarks:** check the engine against history with `npm run stylised` (10 seeds × 120 months with rule-based leaders). Each test's **World** tab and AI summary log show its own rates next to the historical bands.

Analysis tools:
- **CSV export:** `npm run export -- --run <id>` writes `country_month.csv`, `decisions.csv` (with CAMEO-style codes: cooperate, consult, aid, demand, threaten, coerce, assault), `events.csv` and `cables.csv`. The World tab has **Download CSV**.
- **New metrics** in charts, logs and CSV:
  - **Escalation index** (Rivera-style weights): also a map layer.
  - **Liberty index:** also a map layer.
  - **Cooperation ratio.**
- **Nation-sensitivity test:** the AI summary log reports whether AI leaders behave differently by country and regime type, or the same everywhere (a known weakness of LLM agents).
- **Experiments:** `npm run experiment -- --conditions experiments/example.json --seeds 5 --months 24` repeats each condition over the same seeds and reports means with 95% confidence intervals and the difference from a rule-based control. Conditions can use rule-based (`mock`) or `ai` leaders.

## Why did that happen?

In the **Events** tab, click any event to expand it:
- **Caused by a decision:** for events a leader's order produced (wars, annexations, sanctions, alliances…), you see the order and the leader's private reasoning that month.
- **Why it happened:** for events the world produced (unrest, coups, civil wars, battles, crises, elections), you see the drivers: approval by group, grievances, military loyalty, strength ratios, debt and so on.
- **Thinking that month / reaction next month:** what each involved AI leader wrote in its memo before and after the event.

AI leaders' own orders appear as **➤ AI decision** events. Orders that change nothing aren't listed; orders that were blocked are, with the reason (e.g. the legislature voted them down). Filter with **all kinds → AI decisions**.

## Run months straight from the website

On the GitHub Pages site, the buttons at the top run the simulation for you:
- **▶ Next month** runs one month.
- Type a number in the box next to it and press **Run N months** to run up to 24 months at once.

The page shows progress ("Simulating… → Publishing…") and loads the new months when they're published, usually 3–10 minutes for a single month.

The first time on each device, the page asks for a GitHub token:
1. Go to **GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token**.
2. Under **Repository access**, choose **Only select repositories** and pick this repo.
3. Under **Permissions**, set **Actions** to **Read and write**. Leave everything else off.
4. Paste the token into the page.

The token is stored only in that browser. Use the ⚙ button to replace or forget it.

## How to see results in the morning

```bash
git pull
```
```bash
npm start
```
Always `git pull` before running locally too, so local and cloud runs don't diverge.

Or view the results on your phone with GitHub Pages:
- Go to **Settings → Pages → Source: GitHub Actions**. The `pages` workflow then publishes the read-only viewer and all runs whenever new results are committed.
- On the free plan this needs a public repo.

## Data

Run `npm run data` to re-fetch (into `data/raw/`, gitignored) and rebuild everything in `data/`.

Sources:
- Natural Earth admin-0/admin-1 (4,575 regions)
- World Bank WDI (API, or a bulk CSV fallback)
- V-Dem electoral democracy index 2024
- Transparency International CPI 2025
- mledoze/countries

Hand-curated facts live in `data/curated.json`: blocs, treaties, disputes, conflicts at the start date, sanctions, government systems, minority regions, oil and mineral regions, and chokepoints.

Editing:
- To override any country number, drop `data/manual/<field>.csv` (columns `iso3,value`), for example `pressFreedom.csv` with RSF scores (0–100).
- `data/incentives.json` and `data/constitutions.json` are only written if they're missing, so hand edits survive. Use `npm run data -- --force-incentives` to regenerate them.

## Layout

```
engine/   constants.ts (all tunables) · world.ts (start state) · turn.ts (monthly resolution) · directives.ts · ops.ts (war, territory, regime change) · regime.ts (gov types, incentives, constitutions)
agents/   mock.ts (rule-based leaders) · briefing.ts · llm.ts (provider, quota queue) · index.ts (parse/validate/fallback)
sim/      run.ts (runs on disk, resume, branch) · cli.ts · server.ts
viewer/   index.html · src/main.ts · src/style.css
scripts/  build-data.ts · enrich-constitutions.ts       prompts/  system.txt · briefing.txt · constitution.txt · constitution-summary.txt
runs/<id>/ meta.json · turns/NNNN.json.gz · events.jsonl · series.json · agents/NNNN/*.json
```
