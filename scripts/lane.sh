#!/usr/bin/env bash
# One always-on cloud lane (used by .github/workflows/lanes.yml; LANE = one entry of lanes.json merged with its defaults).
# Simulates the lane's run one month at a time and commits + republishes the website after every month, so progress
# shows up live. Stops on quota/overload/deadline/target; the next hourly job resumes exactly where it stopped.
set -uo pipefail
L() { node -e "const v=JSON.parse(process.env.LANE)[process.argv[1]];process.stdout.write(v==null?'':String(v))" "$1"; }
NAME=$(L name); MONTHS=$(L months)
export PROVIDER=$(L provider) MODEL=$(L model) RPM=$(L rpm) RPD=$(L rpd) TPM=$(L tpm) CONCURRENCY=$(L concurrency) COUNTRIES=$(L countries)
[ -n "$(L maxOutputTokens)" ] && export MAX_OUTPUT_TOKENS=$(L maxOutputTokens)
if [ -z "${API_KEY:-}" ] && [ "$PROVIDER" != ollama ] && [ "$PROVIDER" != mock ]; then echo "No key yet: add the repository secret $(L secret) to start \"$NAME\"."; exit 0; fi

DEADLINE=$(( $(date +%s) + 5 * 3600 ))   # GitHub stops jobs at 6 h
git config user.name simulation-bot; git config user.email simulation-bot@users.noreply.github.com
meta() { node -e "const m=JSON.parse(require('fs').readFileSync('runs/'+process.argv[1]+'/meta.json'));process.stdout.write(String(m[process.argv[2]]??''))" "$ID" "$1"; }
runid() { [ -n "$(L run)" ] && { L run; return; }; node -e "const fs=require('fs');for(const d of fs.existsSync('runs')?fs.readdirSync('runs'):[]){try{const m=JSON.parse(fs.readFileSync('runs/'+d+'/meta.json'));if(m.name===process.argv[1]){process.stdout.write(m.id);break}}catch{}}" "$NAME"; }

publish() {
  tail -n 400 /tmp/lane.log > "runs/$ID/lane.log" 2>/dev/null || true
  git add "runs/$ID" runs/index.json; git diff --cached --quiet && return 0
  git commit -qm "$NAME: month $(meta lastTurn)"
  for i in 1 2 3 4 5 6 7 8; do
    # other lanes push too: replay our commit (only our run folder) on top, then rebuild the shared runs/index.json
    if git pull -q --rebase --autostash -X theirs origin main; then
      npx tsx -e "import { updateIndex } from './sim/run.ts'; updateIndex()" && git add runs/index.json
      git diff --cached --quiet || git commit -q --amend --no-edit
      if git push -q origin HEAD:main; then gh workflow run pages.yml >/dev/null 2>&1 || true; return 0; fi
    else git rebase --abort 2>/dev/null; fi
    sleep $(( RANDOM % 25 + 5 ))
  done
  echo "Could not push results (will retry next month)."; return 1
}

: > /tmp/lane.log
ID=$(runid)
if [ -z "$ID" ]; then
  npm run -s sim -- --new --name "$NAME" --seed "$(L seed)" --start "$(L start)" --countries "$COUNTRIES" | tee -a /tmp/lane.log
  ID=$(runid); [ -n "$ID" ] || { echo "Could not create the run."; exit 1; }
  publish
fi
while :; do
  T=$(meta lastTurn); [ "${MONTHS:-0}" -gt 0 ] && [ "$T" -ge "$MONTHS" ] && { echo "\"$NAME\" has reached $MONTHS months."; break; }
  LEFT=$(( DEADLINE - $(date +%s) )); [ "$LEFT" -lt 900 ] && { echo "Job time nearly up; the next hourly job continues."; break; }
  echo "=== $(date -u +%FT%TZ) month $((T + 1)) ===" | tee -a /tmp/lane.log
  # --force: the workflow's per-lane concurrency group already guarantees one writer, so an old lock is always stale
  npm run -s sim -- --run "$ID" --turns 1 --force --hours "$(awk "BEGIN{print $LEFT/3600}")" 2>&1 | tee -a /tmp/lane.log
  CODE=${PIPESTATUS[0]}; REASON=$(meta stoppedReason)
  publish
  if [ "$CODE" != 0 ]; then echo "Simulation error (see lane.log); retrying next hour."; exit 1; fi
  [ "$REASON" = done ] || { echo "Stopped: $REASON. The next hourly job resumes."; break; }
  # lanes.json edited since this job started (publish pulled it)? End so the queued job picks up the new settings.
  node -e "const s=o=>JSON.stringify(Object.entries(o??{}).sort());const j=require('./lanes.json');const l=j.lanes.find(x=>x.name===process.argv[1]);process.exit(l&&l.enabled&&s({...j.defaults,...l})===s(JSON.parse(process.env.LANE))?0:1)" "$NAME" \
    || { echo "lanes.json changed; restarting with the new settings."; break; }
done
