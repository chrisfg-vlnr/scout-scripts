# Batch Restructure & Cap Raise (15→20) — Runbook

Started 2026-08-07 (Friday). Target: Monday 2026-08-10 run.

## Rollback point

- **Tag:** `pre-batch-restructure-and-cap-raise-20260807-082239` on commit
  `3545ce8283da420c9c77943fef3aae576aa22b42` (HEAD at session start — the HausOfMode
  baseline-recapture commit). Pushed to `origin`, round-trip-verified: local tag deleted,
  re-fetched fresh via `git fetch --tags --force origin`, resolved back to the same SHA.
- **Config backup:** `backups/config.json.20260807-082229.bak`, diff-confirmed byte-identical
  to the live `config.json` at session start.

### To roll back code/config to session start

```
git fetch origin
git reset --hard pre-batch-restructure-and-cap-raise-20260807-082239   # scout-scripts repo only
cp backups/config.json.20260807-082229.bak config.json                 # if config.json was hand-edited outside git (it isn't normally)
```

Cron jobs are **not** covered by the git tag — they live in OpenClaw's own store. See "Cron
rollback" below once the new jobs exist.

## Baseline state at session start (2026-08-07, before any change)

### Config: 15/15 enabled, batch assignment

| Competitor | Batch | maxRankPages | Last snapshot (date, catalog/ranked) |
|---|---|---|---|
| NouveauRiche | A | default | 2026-07-14, catalog 0 (JSON blocked), ranked 585 |
| ByEmiliaRose | A | default | 2026-08-03, catalog 1366 / ranked 1366 |
| Gartenort | A | default | 2026-08-03, catalog 448 / ranked 447 |
| CristalliSchwiiz | A | 2000 | 2026-08-03, catalog 19687 / ranked 19682 |
| DriftAndTide | A | default | 2026-08-03, catalog 947 / ranked 947 |
| Feanatic | B | default | 2026-08-03, catalog 3310 / ranked 3302 |
| BelroShop | B | default | 2026-08-03, catalog 4504 / ranked 4501 |
| HausOfMode | B | default | 2026-08-07, catalog 13875 / ranked 13871 (fresh clean baseline) |
| Drune | B | default | 2026-07-16, catalog 0 / ranked 448 (Cloudflare-blocked, Tier 3) |
| LozendaFashion | B | default | 2026-08-03, catalog 3058 / ranked 3057 |
| BreuerMode | B | default | 2026-08-03, catalog 2128 / ranked 2128 |
| RisoraShop | B | default | 2026-08-03, catalog 2172 / ranked 2172 |
| RedlichBecker | B | default | 2026-08-03, catalog 1990 / ranked 1990 |
| JesseLondon | B | default | 2026-08-03, catalog 892 / ranked 891 |
| LaLunaMelbourne | B | default | 2026-08-03, catalog 850 / ranked 849 |

`maxCompetitors: 15`, `addCooldownSeconds: 60`, both unchanged at this point.

### Cron jobs (full state, via fresh `openclaw cron get <id>` — not `cron list`)

**Batch A — `34357ef3-6885-4d40-a406-b3b16a46a92e`**
- schedule: `30 10 * * 1` @ Asia/Manila (Mon 10:30)
- command: `node /home/chris/scripts/scout-competitor-tracker/index.js --group A --wait-for-lock 600`
- timeoutSeconds: 7200, noOutputTimeoutSeconds: 1200
- failureAlert: telegram to 199254473 (palantir account)
- last run: 2026-08-03, status `ok`, lastDurationMs 3779796 (~63.0 min) — **pre-dates the
  redirect-port (`6f5d0dc`) and grid-scoping (`4dc5d03`) fixes, both shipped 2026-08-05.
  Not a reliable current-code number** — see Step 1 findings in the session report.

**Batch B — `05acdb9e-dae7-43b6-8fcf-7d0e87e41488`**
- schedule: `0 12 * * 1` @ Asia/Manila (Mon 12:00)
- command: `node /home/chris/scripts/scout-competitor-tracker/index.js --group B --include-ungrouped --wait-for-lock 1800`
- timeoutSeconds: 7200, noOutputTimeoutSeconds: 1200
- failureAlert: telegram to 199254473 (palantir account)
- last run: 2026-08-03, status `ok`, lastDurationMs 3836600 (~63.9 min) — same caveat as
  Batch A: pre-dates both fixes.

### Fleet cron picture (Monday, Asia/Manila) at session start

Storefront-scraping jobs (share the suspected IP-wide Shopify throttle surface):
- **10:00 Palantir `competitor-tracker-weekly`** (`67553e4c-…`) — Belro, HerSelected, DriftAndTide,
  BySeabourne, BarrettBay, Arlento, WiktoriaModa, DomSzyku. Last real duration 2110259ms
  (~35.2 min) → typically finishes ~10:35. **Overlaps Scout's old Batch A start (10:30) and
  shares a target (DriftAndTide) with it.**
- **10:30 Scout Batch A**, **12:00 Scout Batch B** (this session's subject).

All other fleet cron jobs (`conversion-prio-*`, `r2-tracker-*`, `ber-v2-daily-refresh`,
`palantir-shopify-revenue`, `google-ads-*`, `mfeo-ads-token-check`) call Shopify's authenticated
Admin API or Google Ads API against Chris's own stores, not public storefront scraping — a
structurally different rate-limit surface, believed not to share the anonymous-storefront
`local_rate_limited` throttle. Not independently verified script-by-script; flagged as reasoned
inference, not proof. `clivestaples` and `nica` have zero registered cron jobs
(`openclaw cron list --agent <id> --all`) — not a collision risk at all right now.

---

## New structure (applied 2026-08-07)

`maxCompetitors: 20`, `defaultBatch: "D"`. Four batches, all Monday, Asia/Manila:

| Batch | Job ID | Time | Timeout | Competitors |
|---|---|---|---|---|
| A | `34357ef3-6885-4d40-a406-b3b16a46a92e` (edited) | 08:00 | 10800s (3h) | CristalliSchwiiz only |
| B | `95657ebe-99b6-4266-80f2-f94f1ec14c04` (new) | 11:30 | 7200s | ByEmiliaRose, Gartenort, DriftAndTide, NouveauRiche |
| C | `faee47e1-a0fe-4d53-8d0f-57aa27528276` (new) | 13:30 | 7200s | Feanatic, BelroShop, HausOfMode |
| D | `05acdb9e-dae7-43b6-8fcf-7d0e87e41488` (edited, catch-all `--include-ungrouped`) | 15:30 | 7200s | BreuerMode, RisoraShop, RedlichBecker, JesseLondon, LaLunaMelbourne, Drune, LozendaFashion, TessaBayside |

All four verified via a fresh, separately-issued `openclaw cron get <id>` after every edit/create
(never inferred from the edit/create command's own output). Zero cron jobs were deleted — both
pre-existing jobs (`34357ef3`, `05acdb9e`) were repurposed in place, two new jobs created. This is
why advisor checkpoint 2 ("before deleting/replacing an existing cron job") never fired this
session — there was no delete or replace, only edits and additions.

## Rollback commands (post-implementation)

**Config + code (scout-scripts repo):**
```
cd ~/scripts/scout-competitor-tracker
git fetch origin
git reset --hard pre-batch-restructure-and-cap-raise-20260807-082239
```
This reverts `config.json`, `competitors.js`, `SKILL.md` to session-start state — including
`maxCompetitors` back to 15 and `batch` fields back to the old A/B split. It does **not** remove
TessaBayside (added after the tag) — `--disable "TessaBayside"` then `--remove "TessaBayside"`
separately if a full rollback including that add is wanted (its Sheet tab and snapshot would
survive that, per `--remove`'s own guarantee).

**Workspace docs (no remote — local revert only):**
```
cd ~/.openclaw/agents/scout/workspace
git log --oneline -5   # find the commit before this session's AGENTS.md/TOOLS.md edits
git revert <that-session's-commit-sha>   # or git reset --hard <sha-before> if no later commits depend on it
```

**Cron jobs (not covered by git — revert manually):**
```
openclaw cron edit 34357ef3-6885-4d40-a406-b3b16a46a92e --cron "30 10 * * 1" --timeout-seconds 7200 \
  --command "node /home/chris/scripts/scout-competitor-tracker/index.js --group A --wait-for-lock 600" \
  --description "Scout competitor tracker — BATCH A (CristalliSchwiiz, ByEmiliaRose, Gartenort, DriftAndTide, NouveauRiche). Mon 10:30 Manila. Self-delivers this batch's Discord report. \$0 tokens."
openclaw cron edit 05acdb9e-dae7-43b6-8fcf-7d0e87e41488 --cron "0 12 * * 1" --name "scout-competitor-tracker-weekly-batch-b" \
  --command "node /home/chris/scripts/scout-competitor-tracker/index.js --group B --include-ungrouped --wait-for-lock 1800" \
  --description "Scout competitor tracker — BATCH B (HausOfMode, Feanatic, BelroShop, LozendaFashion, RisoraShop, BreuerMode, JenniferJohnCharleston, Drune + any ungrouped). Mon 12:00 Manila, staggered 90m after Batch A. Self-delivers this batch's Discord report. \$0 tokens."
# Then disable the two new jobs rather than delete (safer, reversible):
openclaw cron edit 95657ebe-99b6-4266-80f2-f94f1ec14c04 --disable
openclaw cron edit faee47e1-a0fe-4d53-8d0f-57aa27528276 --disable
```

## What to check after Monday 2026-08-10's real run

For each of the four jobs, a **fresh** `openclaw cron get <id>` (not `cron list` — it doesn't
expose `timeoutSeconds`, and diagnostics need the real per-job detail):

- `lastRunStatus: "ok"` on all four. An `ok` status does **not** mean clean — always read
  `state.lastDiagnostics` too; a run that lost most competitors to 429s/500s still exits `ok`
  (this happened for real on 2026-07-27's Batch A).
- `lastDurationMs` per batch — this is the **first real current-code measurement** at the batch
  level (everything in this session's runtime table was either a single-store measurement
  extrapolated to other stores, or pre-dated the 2026-08-05 redirect-port/grid-scoping fixes).
  Compare against this session's planning figures: A ≈ 65–78 min clean, B ≈ 4–8 min, C ≈ 17–35
  min (upper-bound, HausOfMode-calibrated), D ≈ 9–19 min. A large deviation either way means the
  estimates need revisiting, not that something is broken.
- Per-competitor tier/coverage in the diagnostics summary — specifically whether BelroShop (Batch
  C) and DriftAndTide (Batch B) came back clean or hit 429s, since those are the two stores this
  session reasoned about explicitly for throttle exposure.
- HausOfMode specifically: `gridScoped: true` should persist; this is its first real
  cron-triggered run since the 2026-08-07 manual recapture.
- TessaBayside (Batch D): should show a normal WoW comparison against its 2026-08-07 baseline —
  first batch run it participates in.
- If any batch times out or gets SIGTERM'd: check the `[rate-limit]` console lines in its
  diagnostics per the 2026-07-29 primer entry, and re-derive whether the historical vs.
  current-code timing gap this session flagged was underestimated.
- **Cheap to revise:** if Batch C's margin (the tightest of the four at design time) looks thin
  in the real run, rebalancing one store to Batch D is a one-line `config.json` edit — no cron
  changes needed unless the schedule itself needs to move.

---

## 2026-10-10 — all four batches moved to early Monday (00:05–~04:25 Manila)

**Why:** a long `--command` job holds the OpenClaw scheduler tick for every agent while it runs
(found 2026-09-14, seen again 2026-10-05). The Mon 11:30–17:00 Scout window delayed fleet jobs into
same-second bursts (shared Sheets service-account 429s) and dropped image-translate queue slots,
on the day Chris builds most. Overnight, the only other job due is the 15-min image queue (stalling
it at night is accepted). Zero code changes; only `schedule.expr` + `description` per job.

| Batch | job | before | after | expected end | max-measured end | ceiling end |
|---|---|---|---|---|---|---|
| B | 95657ebe-99b6-4266-80f2-f94f1ec14c04 | `30 11 * * 1` | `5 0 * * 1` (00:05) | ~00:09 (1 store) | 00:14 (8.8 min, 4 stores) | 02:05 |
| A | 34357ef3-6885-4d40-a406-b3b16a46a92e | `0 12 * * 1` | `30 0 * * 1` (00:30) | ~01:27 | 01:28 (57.1 min) | 03:30 |
| C | faee47e1-a0fe-4d53-8d0f-57aa27528276 | `30 13 * * 1` | `50 1 * * 1` (01:50) | ~02:31 | 02:33 (42.7 min) | 03:50 |
| D | 05acdb9e-dae7-43b6-8fcf-7d0e87e41488 | `30 15 * * 1` | `0 3 * * 1` (03:00) | ~04:10 | 04:23 (82.9 min, 12 stores) | 05:00 |

All `tz: Asia/Manila`. Max-measured = last 9 Mondays from `openclaw cron runs`. Gaps after each
predecessor's max-measured end: B→A 16 min, A→C 22, C→D 27, D→Palantir 06:00 97 min (60 min even
at D's timeout). On a measured week no batch is ever due while another runs. Overrun behaviour:
the scheduler-tick stall makes a due batch fire late (after the running one exits), and
`.run.lock` makes a batch that does start early sleep-poll every 15 s up to `--wait-for-lock`
(1800 s; **300 s for A**) and then exit 3 (cron `error` + failureAlert DM) — never a concurrent
second scrape. Only A hitting its 3 h ceiling (3× anything recorded) pushes the chain far right.
Run date is unaffected: `localDate()` formats `new Date()` in Asia/Manila (`index.js:110-112`,
`:265-266`), so 00:05 Manila is a Monday snapshot even though the host (CEST) says Sunday.

Before/after cron JSON: `~/scout-archive/cron-pre-earlymonday-20261010/` (`cron-all-before.json`,
`cron-all-after.json`, `cron-scout-*.json`, `fleet-diff.txt`).

**Rollback (paste as-is; restores the schedule, the descriptions stay new):**
```
openclaw cron edit 95657ebe-99b6-4266-80f2-f94f1ec14c04 --cron "30 11 * * 1" --tz Asia/Manila
openclaw cron edit 34357ef3-6885-4d40-a406-b3b16a46a92e --cron "0 12 * * 1" --tz Asia/Manila
openclaw cron edit faee47e1-a0fe-4d53-8d0f-57aa27528276 --cron "30 13 * * 1" --tz Asia/Manila
openclaw cron edit 05acdb9e-dae7-43b6-8fcf-7d0e87e41488 --cron "30 15 * * 1" --tz Asia/Manila
```

**Monday-morning checklist (first run Mon 2026-10-12; check after ~06:00 Manila):**
1. `openclaw cron runs --id <id> --limit 1` for each of the 4 → `status: ok`, `runAtMs` at
   00:05 / 00:30 / 01:50 / 03:00 Manila (±a few min), durations ≈ B ≤10, A ~57, C ~41, D ≤83 min,
   and the summary says `run date 2026-10-12 (Asia/Manila)`. Read the diagnostics too: `ok`
   alone doesn't mean every store came back clean.
2. Discord channel: 4 reports (Batch B, A, C, D) covering 14 stores (1+1+3+9).
3. Palantir `competitor-tracker-weekly` started at 06:00 on time (`openclaw cron runs --id
   <its id> --limit 1`) and its Belro/storefront coverage looks normal (Scout's crawl now ends
   ~1.5 h before it instead of starting 5 h after it).
4. `osvelten-image-translate-queue` resumed on its :07/:22/:37/:52 rhythm by ~04:37 at the
   latest (it is stalled while each batch runs; that is expected at night).
5. No failureAlert DM from the Palantir Telegram account overnight.

## 2026-10-13 — Batch D timeout 7200 → 9000 after the Oct 12 adds (cron edit, zero code, zero roster change)

**Why.** Michaël added 6 stores from Discord on Mon 2026-10-12 (Clarendale, SageSydney, Solvena,
Voranos, CocoSydney ~03:51–05:04 Manila; VelareehHaus 15:40). All landed in D via
`defaultBatch: "D"`. Roster is now **20/20 enabled (cap full)**. D on Oct 19 = 15 stores.

**Runtime model** (measured Mon 2026-10-12, first early-Monday run, all 4 batches `ok`).
Cost per HTTP request (rank pages + catalog pages at 250/page):

| Batch | requests | seconds | s/req | products/min |
|---|---|---|---|---|
| A | 1,803 | 3,424 | 1.90 | 361 |
| B | 37 | 134 | 3.61 | 596 |
| C | 968 | 2,571 | 2.66 | 541 |
| D | 1,650 | 4,564 | 2.77 | 408 |

New stores add 389 requests → ~18 min (page model) / ~24 min (product model). **D expected
~100 min** (40,937 products ÷ 408/min). Scout's `--add` hint said 117 (350/min constant).
Slow-week multiplier 1.25× (largest week-to-week swing on a stable roster: C 9%).

**Roster per batch (unchanged by this edit):**
- B (00:05): ByEmiliaRose
- A (00:30): CristalliSchwiiz
- C (01:50): Feanatic, BelroShop, HausOfMode
- D (03:00): LozendaFashion, RisoraShop, HarperWears, LeonBoutique, ShopWecro, KarlsonBerlin,
  NordheimMode, FalkenhofMode, SarandoShop, Clarendale, SageSydney, Solvena, Voranos,
  CocoSydney, VelareehHaus

**Oct 19 projection after the edit (Manila):**

| Batch | start | expected end | 1.25× end | ceiling end |
|---|---|---|---|---|
| B | 00:05 | 00:07 | 00:08 | 02:05 |
| A | 00:30 | 01:27 | 01:41 | 03:30 |
| C | 01:50 | 02:33 | 02:44 | 03:50 |
| D | 03:00 | ~04:40 | ~05:05 | **05:30** (was 05:00) |

Before the edit, D's 1.25× end (05:05) was past its 05:00 ceiling. Now D is killed only at 1.5×,
and even a kill ends the chain at 05:30, 30 min before Palantir's 06:00.
**What a D kill costs** (`index.js:300`, `:410`, `:424-427`): finished stores keep their snapshot
and Sheet tab; the in-flight and later stores (the 6 new ones run last) lose the week; the
**whole D Discord report is lost** (it is sent only after the loop); failureAlert DMs Chris.

**Rejected:** D→C (C's 1.25× end 02:44 leaves no room before 03:00); D→B (5 small stores fit
B by ~00:25, but exposes the Batch A trap: A's `--wait-for-lock 300` gives up at 00:35 →
Cristalli's week lost).

**Edit (one job, one field):**
```
openclaw cron edit 05acdb9e-dae7-43b6-8fcf-7d0e87e41488 --timeout-seconds 9000
```
Verified: fleet before/after (45 jobs) differ only in this job's `payload.timeoutSeconds`
(7200 → 9000) + `updatedAtMs`; argv, schedule (`0 3 * * 1` Asia/Manila), `noOutputTimeoutSeconds`
1200 identical; `nextRunAtMs` 1792350000000 = Mon 2026-10-19 03:00 Manila.
Before/after JSON + untouched config.json copy: `~/scout-archive/config-pre-rebalance-20261012/`.

**Rollback (paste as-is):**
```
openclaw cron edit 05acdb9e-dae7-43b6-8fcf-7d0e87e41488 --timeout-seconds 7200
```

**Not changed (code, Chris's call):** `competitors.js` `BATCH_TIMEOUT_SECONDS.D` still 7200 and
`CAPACITY_HINT_PRODUCTS_PER_MINUTE` still 350, so `--add` keeps printing "vs a 60 min budget"
for D. AGENTS.md now tells Scout to relay that line as an FYI for Chris only.

**Oct 19 checklist (check after ~06:00 Manila):**
1. `openclaw cron runs --id <id> --limit 1` for the 4 → `ok`, runAt 00:05 / 00:30 / 01:50 /
   03:00, durations ≈ B ~2, A ~57, C ~43, **D 94–100 (alarm > 125)**, summary `run date
   2026-10-19`. Read diagnostics for blocked/partial/capped/phantom/collapse.
2. D's summary lists **15** competitors and ends "Discord report sent."; the 6 new stores show
   their first `new | removed | …` WoW line.
3. Discord: 4 reports covering 20 stores (1+1+3+15).
4. Palantir `competitor-tracker-weekly` (67553e4c…) ran at 06:00 on time.
5. No failureAlert DM overnight.
6. If D > 110 min: re-run this projection before anyone adds/swaps a store into D.

## 2026-12-29 — four stores moved out of Batch D (config.json only) + daily health check

**Why:** MebleZPasja and VogueWelt (added Dec 7) and Majska (Dec 11) landed in D. D needed about
183 min against its 150 min timeout and was killed on Dec 14, 21 and 28. The 2026-10-13 model
above (15 stores, ~100 min) is history.

**Applied (Chris's go):** `config.json` `batch`: MebleZPasja, VogueWelt, Majska D → A;
HausOfModeCo D → C. No timeout, schedule or code change.

| Batch | Start (Manila) | Stores | Expected | Timeout | Share |
|---|---|---|---|---|---|
| B | 00:05 | 1 | ~2 min (measured Dec 28) | 120 min | 2% |
| A | 00:30 | 3 | 80 min (measured Dec 29 catch-up) | 180 min | 44% |
| C | 01:50 | 3 | ~41 min (estimate) | 120 min | ~34% |
| D | 03:00 | 13 | ~88 min (estimate) | 150 min | ~59% |

A ends about 01:50, when C starts; C's 1800 s lock wait covers a slow A week.

**Watchdog:** `health-check.js`, cron `scout-health-check-daily`
(`e729ea10-2ec3-40d7-9d7a-0d2d932ef649`, 05:45 Manila daily), Telegram to Chris. Alerts on a
stale store, a batch not ok, a run over 75% of its timeout, or new adds projected past 75%.
`node health-check.js --dry-run` prints without sending.

**Rollback:** set the four `batch` fields back to `"D"`, or restore
`~/scout-archive/config-pre-rebalance-20261229/config.json.before`. Tag
`pre-batch-rebalance-2026-12-29` (c35676f). Health check off:
`openclaw cron edit e729ea10-2ec3-40d7-9d7a-0d2d932ef649 --disabled`.

**Check after Mon 2027-01-04:** all four jobs `ok`; C and D durations against the estimates
above; four Discord reports covering 20 stores (1+3+3+13); no health-check alert other than
SarandoShop (over 25,000 products, cannot be saved, still enabled).
Report: `~/reports/Scout-BatchD-Rebalance-Catchup-HealthCheck-2026-12-30.md`.
