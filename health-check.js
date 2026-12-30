#!/usr/bin/env node
// health-check.js — READ-ONLY watchdog for the Scout competitor tracker (added 2026-12-29).
//
// Why it exists: in Dec 2026 three large stores were added to Batch D, the batch ran past its
// timeout, and VogueWelt/Majska silently stopped updating for two weeks. The only signals were a
// single failure alert and a "FYI for Chris" line in a Discord channel Chris does not read.
//
// What it does (no scraping, no writes to config/data/Sheet/Discord):
//   1. every ENABLED store must have a snapshot dated on or after the most recent Monday (Manila);
//   2. every batch job's last run must be "ok";
//   3. a batch whose last run used more than WARN_FRACTION of its timeout is flagged;
//   4. a batch that has gained stores since its last run is projected forward and flagged if the
//      projection passes WARN_FRACTION of its timeout.
// It messages Chris on Telegram when there is something NEW, and every Monday while a problem
// remains. Silent otherwise.
//
//   node health-check.js            run, send if needed
//   node health-check.js --dry-run  print what would be sent; send nothing, write no state
//   node health-check.js --force    send even if nothing changed since the last alert
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(DIR, 'data');
const STATE = path.join(DIR, '.health-check-state.json');
const OC = '/home/chris/.npm-global/bin/openclaw';
const TELEGRAM = { channel: 'telegram', account: 'palantir', target: '199254473' }; // same route as the jobs' failureAlert
const JOBS = {
  B: '95657ebe-99b6-4266-80f2-f94f1ec14c04',
  A: '34357ef3-6885-4d40-a406-b3b16a46a92e',
  C: 'faee47e1-a0fe-4d53-8d0f-57aa27528276',
  D: '05acdb9e-dae7-43b6-8fcf-7d0e87e41488',
};
const WARN_FRACTION = 0.75;
// Deliberately slow (conservative) rate for stores not yet timed in a batch run. Measured rates:
// ~408/min for small stores (2026-10-12), ~690/min for 18k-product stores (2026-12-28).
const NEW_STORE_PRODUCTS_PER_MINUTE = 400;

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const force = args.has('--force');

const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const manila = ms => new Date(ms + 8 * 3600e3);
const ymd = d => d.toISOString().slice(0, 10);

const nowM = manila(Date.now());
const today = ymd(nowM);
const dow = nowM.getUTCDay(); // 0 Sun .. 1 Mon
const lastMonday = ymd(new Date(nowM.getTime() - ((dow + 6) % 7) * 86400e3));

const cfg = JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8'));
const files = fs.readdirSync(DATA);
function snapshotDates(name) {
  const re = new RegExp('^' + slug(name) + '-(\\d{4}-\\d{2}-\\d{2})\\.json$');
  return files.map(f => (f.match(re) || [])[1]).filter(Boolean).sort();
}
function productCount(name, date) {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(DATA, `${slug(name)}-${date}.json`), 'utf8'));
    return s.catalogCount || s.rankedCount || (s.products || []).length || 0;
  } catch { return 0; }
}

const problems = []; // { key, text }
const enabled = cfg.competitors.filter(c => c.enabled);

// 1. stores that did not update
for (const c of enabled) {
  const dates = snapshotDates(c.name);
  const newest = dates[dates.length - 1];
  if (!newest) problems.push({ key: `stale:${c.name}:never`, text: `${c.name} (Batch ${c.batch || '-'}): no data saved yet` });
  else if (newest < lastMonday) problems.push({ key: `stale:${c.name}:${newest}`, text: `${c.name} (Batch ${c.batch || '-'}): last saved ${newest}` });
}
const staleCount = problems.length;

// 2-4. batch jobs
let jobs = [];
try {
  const out = execFileSync(OC, ['cron', 'list', '--agent', 'scout', '--all', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 });
  const j = JSON.parse(out);
  jobs = j.jobs || j;
} catch (e) {
  problems.push({ key: 'cronlist', text: `Could not read the batch jobs from OpenClaw (${String(e.message).slice(0, 80)})` });
}
for (const [batch, id] of Object.entries(JOBS)) {
  const job = jobs.find(x => x.id === id);
  if (!jobs.length) break;
  if (!job) { problems.push({ key: `job:${batch}:missing`, text: `Batch ${batch}: its scheduled job was not found` }); continue; }
  if (!job.enabled) { problems.push({ key: `job:${batch}:disabled`, text: `Batch ${batch}: its scheduled job is switched off` }); continue; }
  const st = job.state || {};
  const timeoutMin = ((job.payload || {}).timeoutSeconds || 0) / 60;
  const lastMin = (st.lastDurationMs || 0) / 60000;
  const runDate = st.lastRunAtMs ? ymd(manila(st.lastRunAtMs)) : null;
  const members = enabled.filter(c => c.batch === batch || (batch === 'D' && !c.batch));
  const status = st.lastRunStatus || st.lastStatus;
  if (status && status !== 'ok') {
    problems.push({ key: `job:${batch}:error:${runDate}`, text: `Batch ${batch}: run of ${runDate} failed (${st.lastError || status}) after ${Math.round(lastMin)} of ${Math.round(timeoutMin)} min` });
    continue;
  }
  if (!timeoutMin || !runDate) continue;
  if (lastMin > WARN_FRACTION * timeoutMin) {
    problems.push({ key: `job:${batch}:slow:${runDate}`, text: `Batch ${batch}: took ${Math.round(lastMin)} of its ${Math.round(timeoutMin)} min limit on ${runDate}` });
    continue;
  }
  // stores this batch has never run (their first snapshot is newer than the batch's last run)
  const fresh = members.filter(c => { const d = snapshotDates(c.name); return d.length && d[0] > runDate; });
  if (fresh.length) {
    const extra = fresh.reduce((n, c) => { const d = snapshotDates(c.name); return n + productCount(c.name, d[d.length - 1]) / NEW_STORE_PRODUCTS_PER_MINUTE; }, 0);
    const projected = lastMin + extra;
    if (projected > WARN_FRACTION * timeoutMin) {
      problems.push({ key: `job:${batch}:projected:${fresh.map(c => c.name).sort().join(',')}`, text: `Batch ${batch}: projected ~${Math.round(projected)} of ${Math.round(timeoutMin)} min next Monday after adding ${fresh.map(c => c.name).join(', ')} — move a store to another batch before then` });
    }
  }
}

// decide
let prev = { keys: [] };
try { prev = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch {}
const keys = problems.map(p => p.key).sort();
const isNew = keys.some(k => !prev.keys.includes(k));
const shouldSend = problems.length > 0 && (force || isNew || (dow === 1 && prev.lastSentDate !== today));

const stale = problems.slice(0, staleCount), other = problems.slice(staleCount);
const lines = [`Scout tracker check — ${today}`];
if (stale.length) lines.push('', 'Stores that did not update this week:', ...stale.map(p => '• ' + p.text));
if (other.length) lines.push('', 'Batches:', ...other.map(p => '• ' + p.text));
lines.push('', 'Nothing was changed. To look into it, ask Claude Code to check the Scout health alert.');
const text = lines.join('\n');

console.log(`today ${today} | last Monday ${lastMonday} | enabled stores ${enabled.length} | problems ${problems.length} | new ${isNew} | send ${shouldSend}${dryRun ? ' (dry run)' : ''}`);
if (problems.length) console.log(text);

if (dryRun) process.exit(0);
if (!problems.length) {
  if (prev.keys.length) fs.writeFileSync(STATE, JSON.stringify({ keys: [], lastSentDate: prev.lastSentDate || null, clearedDate: today }));
  process.exit(0);
}
if (!shouldSend) process.exit(0);
execFileSync(OC, ['message', 'send', '--channel', TELEGRAM.channel, '--account', TELEGRAM.account, '--target', TELEGRAM.target, '-m', text], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
fs.writeFileSync(STATE, JSON.stringify({ keys, lastSentDate: today }));
console.log('Telegram alert sent.');
