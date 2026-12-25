# Agent Instructions

This repository is the TypeScript source for the `agy-hud` Antigravity CLI status-line plugin.

## Project Rules

- Reply to the user in Chinese unless they explicitly ask otherwise.
- Keep edits narrowly scoped to the requested change.
- Do not commit local runtime data, probe output, caches, secrets, or agent scratch files.
- Use `git pull --rebase` when synchronizing with a remote. Do not create merge commits.
- Prefer conventional commit messages, for example `fix(hud): prefer the current worktree branch`.

## Development Workflow

Before changing code, inspect the relevant source and tests. Use TDD for behavior changes:

1. Add or update a focused test that captures the desired behavior.
2. Run the target test and confirm it fails for the expected reason.
3. Make the minimal source change.
4. Run the target test again.
5. Run the full test suite before reporting completion.

The full suite is:

```sh
npm test
```

`npm test` runs `npm run build`, `npm run build:test`, and then the compiled Node test suite. Because the plugin ships its bundled runtime, source changes that affect runtime behavior must include the rebuilt `dist/agy-hud.js`.

## Review Across Environments

The HUD runs on macOS, Linux and Windows, under Node and Bun, often with several agy sessions open
at once. A review that only reads the diff on one Mac misses bugs that depend on the environment.
#22 is an example. 0.1.15 gave each `lsof` its own 1 s limit and tested a single hanging candidate.
Review round 2 noted that the limits add up across candidates. The finding was marked pre-existing,
was not fixed, and was recorded only in the release notes. On a Linux host with a large
`ulimit -n`, every `lsof` hit the limit, and five sessions took more than 5 s, which defeated the 2 s
same-frame budget. Rules:

- **List the environment assumptions.** Every review of a change to quota, spawning, timing, caches
  or markers states what the change assumes about: platform; runtime; how many agy sessions or
  candidate processes there are; whether open sessions run different CLI versions (an auto-update
  leaves old sessions on the previous version); how long external commands (`ps`, `lsof`, `agy`)
  take, and whether they exist at all; and concurrent writers to the shared cache files. For each
  assumption, say whether a test covers it or why it does not apply.
- **Test budgets and timeouts at the worst case.** A limit per call is not a limit on the total.
  Test the total wall-clock time with several candidates that all stall, not one call being cut off.
- **A timer cannot interrupt synchronous work.** Anything inside a `setTimeout` budget that calls
  `execFileSync` or another blocking API is not bounded by that budget.
- **Check every failure path for a way out.** When a discovery step fails, by timeout or because a
  command is missing, check where the result goes next. It must not land in a state that no
  fallback, marker or backoff covers. Otherwise the same expensive work repeats on every refresh
  that the triggers allow, and quota may never update.
- **Shared state keyed by one value must survive mixed sessions.** Markers and backoff state are
  shared by every open session. Test them with two sessions that disagree, such as two CLI versions.
- **Pre-existing is not a reason to defer.** Before deferring a finding, judge its impact on the
  environments above, not only on the machine that ran the review. If it can kill the status line
  or stop quota updates for some users, fix it now. Otherwise open a GitHub issue for it; a note in
  the release notes is not enough.

## Local Plugin Verification

Antigravity runs the installed plugin copy, not necessarily this working tree. After changing HUD rendering or quota behavior, rebuild and sync the bundle before asking the user to verify in the live CLI:

Sync the bundle to the file the CLI actually runs, which is whatever `statusLine.command` points at in `$HOME/.gemini/antigravity-cli/settings.json`. Do not assume it is the current plugin directory:

```sh
npm test
grep -A2 '"statusLine"' "$HOME/.gemini/antigravity-cli/settings.json"
```

The command points either at `<plugin-root>/hooks/status-line.sh` (`hooks\status-line.cmd` on Windows) or at `<plugin-root>/dist/agy-hud.js`, run by Node or Bun. The plugin root is the `agy-hud` directory in that path, not `hooks/` and not `dist/`. Sync the bundle into that root:

```sh
cp dist/agy-hud.js <plugin-root>/dist/agy-hud.js
# Required for Bun wiring.
cp bunfig.toml <plugin-root>/bunfig.toml
node <plugin-root>/dist/agy-hud.js version    # must report the version you just built
node <plugin-root>/dist/agy-hud.js statusline < testdata/statusline_payload.json
```

`agy plugin install` places plugins under `$HOME/.gemini/config/plugins`, but it does NOT update `statusLine.command`. A user who installed before the Antigravity CLI 1.1.0 config migration can still be wired to `$HOME/.gemini/antigravity-cli/plugins/agy-hud`, so installing a new version there changes nothing and the CLI keeps running the old bundle without any error.

Never pass a git clone to `agy plugin install`: it copies the whole directory, including `.git/`, and aborts outright when fsmonitor's `.git/fsmonitor--daemon.ipc` socket is present. Stage the release file set first, as `README.md` describes.

If the live CLI still shows old output, first check that this installed bundle was updated. Do not assume the user is testing the working-tree `dist/agy-hud.js`.

## HUD Behavior Notes

- `statusline` must stay fast. It should only read stdin, local config, local cache, and cheap local git metadata. The one exception is the optional token line; see [Token Metrics](#token-metrics).
- Quota probing must write sanitized cache data and send direct requests only to local Antigravity loopback services. Where loopback is refused, the official `agy usage --json` or legacy `agy -p /usage` process handles external requests (see below).
- The quota cache path defaults to `$XDG_CACHE_HOME/agy-hud/quota_cache.json`, falling back to `$HOME/.cache/agy-hud/quota_cache.json`. Writes always go there. Reads fall back to the pre-0.1.8 path under `$HOME/.gemini/antigravity-cli/scratch/agy-hud/` when no new cache exists yet, so upgrades are seamless.
- Quota reset comes from the local API `quotaInfo.resetTime`. Display it as an absolute local clock time, not as a live countdown, because a status-line hook cannot update already-rendered text without a redraw.
- The quota bar is a continuous progress bar derived from the exact quota fraction, 8 cells for a single window and 10 per window when both are shown (`usageBar` in `src/statusline.ts`). It is not five discrete 20% cells; an earlier revision of this file said otherwise, and that never matched the code, the tests, or the READMEs.
- The context bar is likewise continuous, based on a precise context percentage.
- `wide_layout` joins the token line to line 2 only when both fit in full. Do not merge a shortened
  token line: in PR #29 a wider terminal then showed less than a narrower one.
- `show_conversation_id` only takes spare columns, after the Orchestrator badge. Output with it on is
  the output with it off, plus the ID when it fits. Do not shrink or drop other fields for it: in
  PR #30 the cost or title disappeared at widths where the ID did not fit either.

## Token Metrics

`show_tokens` / `show_token_speed` (both off by default) read the current conversation's SQLite
database, `~/.gemini/antigravity-cli/conversations/<conversation_id>.db`, table `gen_metadata`
(`src/tokenMetrics.ts`). Rules that are easy to undo by accident:

- **Stateless and read-only.** One read-only open per redraw. agy-hud reads all rows and saves no
  token data. While the CLI has the database open, SQLite can update the existing `-shm` shared
  index. On macOS on 2026-12-01, Bun 1.4.0 and Node 24.22.1 each did 21 live reads. Each read
  changed the `-shm` mtime, and one per runtime changed its bytes. The main database and `-wal`
  kept their bytes, size, and mtime. Reads after close changed no files. The largest of 565 local
  databases had 287 rows and read in about 1.4 ms, which is why the earlier transcript cursor
  and state file were removed. Do not bring back a token state file.
- **Keep the Node version gate (`sqliteSupported`).** Node 22.5–22.11 with
  `--experimental-sqlite` ignores `readOnly`; a review measured one HUD read checkpointing and
  removing a live database's WAL. Only 22.13+ / 23.4+ / 24+ may load `node:sqlite`.
- **Pick the open mode by the sidecars (`readRows`).** Both `-wal` and `-shm` present: plain
  read-only. Both absent: `file:…?immutable=1`. Only one present: do not open. A plain read-only
  open of a WAL database creates missing sidecars and leaves them behind, and `immutable=1` ignores
  a WAL that exists, so neither mode works for both states. CLI 1.5.20 closes the database about
  30 s after a turn, which removes both files while the conversation is still on screen; requiring
  them made the token line vanish on the next idle redraw. Do not infer what agy does from
  a snapshot of the sidecars: all 565 local databases had a `-wal` on 2026-11-26, one of 568 did at
  midday on 2026-11-29, and 569 did for a few seconds that afternoon. The cause is unknown, and
  other programs read these files too. File URIs need Node 22.15+ / 23.10+; 22.13–22.14 and 23.4–23.9
  fail to open the URI, create nothing, and show no token line while the database is closed.
- **The immutable read takes no locks: keep the stamps of the main file, keep the first one ahead of
  the sidecar check, and do not add a retry.** agy writes the main file only in a checkpoint, which
  keeps the `-wal` in place until it is done, so a checkpoint under way is either seen as a sidecar
  or moves the stamp. With the stamp taken after the check, a half-written file compared equal to
  itself (review, 2026-11-29). Sidecars that appear after the check do not matter: while
  the stamp holds, the rows are a whole snapshot, at worst one frame old. The stamp is only as good
  as the file time: one too coarse to move (old Linux kernels, Windows before the writer closes its
  handle; neither run here) could accept a torn read, if agy also reopened and checkpointed within it. A retry through the plain open recreated the sidecars when
  agy closed again in between. The plain open keeps a window of its own: if agy closes between the
  check and the end of the read, both files stay, the `-wal` possibly with agy's data, until the
  database is next queried and closed normally.
- **Counts describe the current context, never session totals.** Every request resends the whole
  conversation, so summing rows counts the same text once per request: one 27-request session at
  10% of the window read as 2M cached tokens. Total = latest prompt (input + cache read) + its
  reply; `out` = output since the last compaction (a prompt below half the previous one); `in` is
  the rest. Across 17,431 consecutive requests in 553 local databases the prompt grew by at least
  the previous output 99.7% of the time, and 44 of the 45 shrinks were by more than half.
- **`f2` input excludes the cache; the percentage is the latest prompt's hit rate**, cache read ÷
  (input + cache read). Only input can be read from cache, so it stands beside `in`. Print no
  absolute cache count: earlier output is resent as input, so the count can exceed `in`.
- **Orchestrator alternates two models, and each has its own cache and prompt size.** After a
  switch the hit rate drops (0–95% over four switches in one session, usually back to about 98% on
  the next request) and the total can move by about 10% either way; neither is a HUD bug. So an
  Orchestrator session puts the answering model (`f1` → `f21`, on all 18,077 local rows) ahead of
  the line. Take the name only as short printable ASCII, and only from a row with output: TTFT comes
  from the latest such row and speed from it or its model, so any other name could sit beside another model's speed. Do not smooth
  the rate: only 3 of 554 local conversations have a switch, too few to tune a rule on.
  `f21` names the model, not its role. `↳ Plan` / `↳ Exec` comes only from `orchestrator.planner` and
  `orchestrator.executor` in the CLI settings. The line-1 badge (`Orch (Neon/Hydro)`) needs both set,
  both valid model names, and of different families (effort ignored, one normalizer for labels, IDs
  and URIs: `modelFamily`); it describes the settings, not the answer, and only takes spare columns,
  with no width cap of its own. Families compare case-insensitively, but the badge shows a display
  name in its own case (only a lowercase ID or URI is title-cased) and keeps versions when the short
  names collide (`3.1 Pro/3.5 Pro`). The settings are parsed as JSON with comments and trailing
  commas (`parseJsonc`), as the CLI reads them. The line-3 role requires exactly one matching family.
  On 2026-12-24, CLI 1.6.4 recorded `Gemini Neon` instead of `Gemini 4 Neon` while IDs kept the version.
  For both the badge and the role, equal names match if either version is absent or both versions agree.
  Without a badge (same family included), line 1 and line 3 render as without settings; with a badge
  but no role (an answer of neither family or of both, or no token metrics), line 3 does. Do not guess a pair
  from the preset name (no default executor) and do not read the settings outside an Orchestrator
  session (`display_name || id`, as on main) or from an empty or relative home.
- The total runs below the Context segment, which uses the CLI's own count (about 11–12k higher in
  four payloads on CLI 1.5.20).
- **The protobuf mapping is reverse-engineered** (f1 → f4: f2 input, f3 output, f5 cache read;
  f11 TTFT, f12 generation duration). Before changing it, check per-conversation totals against
  the `PLANNER_RESPONSE` lines of
  `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl` on real data;
  on CLI 1.5.17 they matched exactly.
- **Speed excludes TTFT and divides all of `f3` by generation time (`f12`) plus `firstChunkSeconds` (Frank, 2026-12-01; updated 2026-12-08).**
  It used to divide by TTFT + generation, on the premise that thinking comes before the first token.
  That holds only for Gemini 3.8 Flash, which `agy models` no longer lists: across 18,111 local
  responses the TTFT of Gemini 4 models does not grow with thinking (Neon High: about 6 s from 50
  to 5,000 thinking tokens) and the generation time does. `f12` therefore covers thinking and text,
  so divide all of `f3` (= `f9` thinking + `f10` text on every row), never the text alone. Against
  the arrival times of `agy -p --output-format stream-json` in 13 replies, output ÷ `f12` was
  0.81–1.35 of the measured speed, the old formula 0.35–0.79. Tool runs fall between rows and are
  not in `f12`.
- **Divide by `f12 + firstChunkSeconds` (1 s) and time responses from `minTimedSeconds = 0.5` s
  (Frank, 2026-12-08).** The first streamed chunk delivers a batch of tokens whose time is not in
  `f12` (fencepost error). Fitting `out = B + r·gen` across 18,177 local `gen_metadata` rows (592
  conversations) put the first chunk at roughly 1 s of each model's output (Hydrogen High ~237 tok
  at ~222 tok/s, Hydrogen Medium ~180 at ~232, Neon High ~143 at ~130, Carbon High ~145 at ~90), so
  `out / (gen + 1.0)` applies `(tokens − first chunk) / decode-time` without a per-model table.
  Relative to each model's fitted decode rate (medians, with p10–p90 for the new formula),
  `out / gen` vs `out / (gen + 1.0)` was: 3.05 vs 0.77 (0.33–1.14) at 0.2–0.5 s, 2.23 vs 0.95
  (0.69–1.37) at 0.5–1 s, 1.70 vs 0.99 (0.78–1.23) at 1–2 s, 1.39 vs 1.02 (0.82–1.24) at 2–4 s,
  1.21 vs 1.02 (0.86–1.22) at 4–8 s, and 1.01 vs 0.96 (0.80–1.16) at 8 s+. A per-conversation
  regression was evaluated and was no more accurate; do not add one or a per-model table. Replies
  under 0.5 s fall back to the latest timed speed of the same named model in the conversation, or
  none; another model's speed is never borrowed.
- **Locate the database by `conversation_id`, not `transcript_path`.** CLI 1.5.17 on macOS reports
  a `transcript_path` under `~/.gemini/antigravity/`, which does not exist.
- Tests that call `runCli statusline` must point `process.argv[0]` at a no-op script, as
  `test/main.test.ts` does: otherwise a background quota refresh starts a real `quota refresh`
  against the user's running agy and writes into the test's temp directory after cleanup.

## Font Detection Is A Hint, Not A Test

`doctor` (`src/doctor.ts`) scans font directories and prints an icon probe. The scan is deliberately
reported as a heuristic in both directions, and that wording is not hedging:

- An installed Nerd Font is not necessarily the family the terminal draws with. That choice lives in
  the terminal's own profile (iTerm2 plist, `terminal.integrated.fontFamily`, a ghostty config line),
  not in the system font list.
- Ghostty, WezTerm and kitty ship their own Nerd Font symbol fallback. A scan that finds nothing on
  those terminals still renders every icon. This machine is such a case: the scan reports
  `not-found` while the HUD icons render correctly.

There is no protocol path to a real test. A terminal never reports back which glyph it drew, and a
tofu box occupies the same single column as the glyph it replaces, so `ESC[6n` cursor-position
probing cannot separate them either. The icon probe needs a human to read it, and every code path
and doc sentence around it must keep saying so. Do not promote the scan to a verdict, do not gate
`show_icons` on it automatically, and do not add font installation to any install flow: installing a
font changes nothing without the terminal's own font setting, and over SSH the glyphs are drawn on
the user's local machine, where a remote install cannot reach at all.

## Do Not "Optimize Away" The Quota Probe

On CLI 1.0.8+ the payload carries official quota and the HUD renders from it, so the background probe
looks like pure waste: it spawns a process to write a cache that, seemingly, nothing reads. It is not
waste. **The two quota sources lag in opposite windows, and they cover for each other:**

- Right after a turn settles from working to idle, the **official payload is behind**. The probe is
  ahead. `test/main.test.ts` pins this: official reports `29% left` while the probe returns
  `3% left`, and the HUD must render 3%. This is what 0.1.6's same-frame refresh exists for.
- After an idle stretch, the **loopback API is behind**. The payload is ahead. Measured on CLI 1.1.2:
  loopback still said `remainingFraction: 1` for every model while the payload already reported
  `gemini-5h: 0.9826359`; the loopback caught up about ten minutes later.

`mergeFreshCacheQuota` (`src/statusline.ts`) is what reconciles the first case, and it needs a cache
younger than five minutes to do it — which is exactly what the background refresh maintains. Suppress
the probe and that correction silently dies.

Two further traps, if you are tempted anyway. `mergeFreshCacheQuota` only corrects the **5h** window,
never weekly, so "some bucket shows consumption" is not a safe signal that official quota is healthy.
And the cache is **shared across all models** with one timestamp (`buildQuotaCache` in
`src/quotaProbe.ts`), so gating refreshes on the *current* model's quota lets the whole cache age out
and breaks the next model switch.

Also note that `statusline` only runs when the CLI redraws. There is no such thing as a refresh
during genuine idleness; the background refresh fires while the CLI is *busy*, which is what keeps
quota moving in the HUD during a long task. Lengthening its TTL trades away exactly that. CLI 1.4.5
pauses screen refreshes while nothing on screen changes, and an idle session measured no status-line
call at all over 90 s.

From Antigravity CLI 1.2.2 on (verified on 1.2.11, 1.2.14, 1.2.16, 1.3.5, 1.4.5 and 1.5.14), the interactive `agy` loopback server answers `GetUserStatus`
with `401 missing CSRF token`, and nothing the CLI hands a plugin carries that token: not the
status-line environment, not hook environments or hook stdin (both measured 2026-09-25). The refusal
is recorded per CLI version in `<cache>.auth-rejected.d/`, and refreshes for that version run the
official `agy usage --json` (PATH CLI 1.5.22+) or `agy -p /usage --output-format json` instead (`src/usageCommand.ts`). The design and the
measurements behind it are in `docs/superpowers/specs/2026-09-25-usage-command-quota-refresh-design.md`.

- Use the session payload version for the context percentage (1.5.30+ uses the compaction
  ceiling). The raw model capacity remains the token denominator. Use the PATH binary version
  for quota command selection. Never try a second quota command after failure.
- An undated session reading is usable. A shared undated reading is for the manual summary
  and pacing only. Hide expired windows after merging, even with a stale positive countdown.
- All background paths share the lock. Keep synchronous creation, takeover, publication and
  release under the same short guard. Never hold the guard across a probe or child process.
- Legacy `/usage` spends no quota but starts a whole `agy` for about 7 s. Keep it out of every redraw path,
  keep the single global lock, and keep its floors (60 s active, 5 minutes idle) and backoff. They
  are the answer to "not too often, but never frozen through a long task".
- On CLI 1.2.2–1.4.6, the `agy` it starts renders the status line as well, several times per run
  (nine measured on 1.3.5); CLI 1.4.7+ stopped starting custom status-line commands in `-p` print
  mode. Keep `AGY_HUD_NESTED=1` for older CLIs and as a safeguard: it stops any nested render from
  refreshing again or overwriting the session's refresh state. `hooks/status-line.sh` exits on it
  before starting Node, and the bundle prints nothing on it for a status line wired straight to
  `dist/agy-hud.js`. Never drop either.
- The `/usage` child also gets `AGY_CLI_DISABLE_AUTO_UPDATE=true`. Without it, once agy's last update
  check is 15 minutes old the child spawns `agy --bg-updater`, which runs `agy --version`, and on
  Windows that grandchild flashes a terminal window (#19). agy reads only `true`: on CLI 1.5.3, `1`
  still spawned the updater. Do not replace this with touching `last_check.timestamp` in the user's
  profile, as dsh-agy-link does; the variable reaches only this run.
- Fall back to `/usage` on only two results. The first is an authentication refusal, which is a
  lasting entry for that CLI version. The second is a discovery failure: candidates were found, but
  `lsof` timed out, was killed or could not start for every one of them (#22). An `lsof` that exits
  normally counts as success. The real `lsof` exits 1 when a process has no TCP socket or is gone,
  and that means no ports, not a failure. Without an entry for the version, these keep their old
  behavior: no ports found, a failed `ps`, any other loopback error, and a same-frame refresh cut
  off by its budget.
- A version with an entry never probes loopback in the same frame. Its background refreshes follow
  the `/usage` schedule. When a `discovery` entry is 30 minutes old, that refresh tries loopback
  first. Success deletes the entry and skips `/usage`. A refusal turns the entry into `auth`. Any
  other result pushes the next try back 30 minutes and still runs `/usage`, so quota keeps moving.
  While another version keeps the shared cache fresh, the retry can wait; the quota shown is fresh.
- Entries live one file per CLI version in `<cache>.auth-rejected.d/`. The file name is the
  version's bytes in lowercase hex, so versions that differ only in case stay apart on
  case-insensitive disks and no version can form a reserved or traversing name. Sessions on two
  versions stay open after an auto-update, and with one file per version there is no cross-version
  read-modify-write, so there is no lock. Writes go through a temporary file and a rename. A lost
  write costs only an extra probe or `/usage` run. Removing the oldest files by mtime above eight is
  best effort: concurrent writers can leave a few more or fewer for a while.
- The released single-version `<cache>.auth-rejected.json` is still read as an `auth` entry until
  that version's first new write removes it. A manual `quota refresh` names no version; when its
  loopback probe succeeds, it deletes the directory and the old file as an explicit reset and
  reports any file it could not remove. A manual refresh that falls back to `/usage` clears
  nothing.
- Stamp the `/usage` cache with the query start time (`startedAt` before `queryUsage()`), not
  completion time. On CLI 1.5.15+, untouched buckets report Unix epoch 0 (`1970-01-01T00:00:00Z`),
  and `mergeQuotaBuckets` checks `payloadReset <= cacheTime <= now` before letting an untouched
  sentinel cache replace an ended payload window. For two live consumed percentages or two live absolute
  balances, preserve the session reading when positive resets differ by more than 60 seconds
  in either direction. Keep the lower balance at exactly 60 seconds. Untouched percentages
  can have floating deadlines. Reset times alone cannot identify the account.
- Do not scrape the token from the CLI binary, its memory or another process's environment. CodexBar
  and its community looked hard for a sanctioned route (steipete/CodexBar#3586) and found none.

Make each probe cheaper rather than rarer. Since 0.1.9, a credential-free `.server.json` hint can
reuse a loopback port after a targeted `ps` check verifies the same PID, start time and executable.
Hints expire after five minutes; failed or malformed replies fall back to `ps auxww` / `lsof`
discovery in the same refresh. Do not cache legacy CSRF tokens or relax this identity check.
Discovery and hint validation skip `agy acp`, which can answer without a token and may run under a different account.
Only the first argument identifies the `acp` subcommand, since later arguments can contain prompt text such as `agy -i fix acp bug`.

## The Hook Finds Node Itself

Antigravity can start `hooks/status-line.sh` without the user's shell profile, so `node` from a
version manager may be missing from `PATH`. Since 0.1.12 the hook looks for it (README, "Node Is Not
Found"). `test/hook.test.ts` runs the hook under `sh` and `dash` against a sandboxed `HOME`. Rules
that are easy to undo by accident:

- **Shell builtins only, strict POSIX.** No `cat`, `find`, `sort`, `dirname`, no `local`, no
  `sort -V`. A `PATH` without node is often missing other tools, and `sh` is dash on Debian and
  Ubuntu. The tests give the hook an empty `PATH`, so an external command fails them.
- **The lookup runs only when `command -v node` fails.** The status line is redrawn often; do not
  add work to the normal path.
- **Do not use Volta or mise shims.** A shim exists before any Node is installed and fails when no
  version is configured, and that cannot be told without running it. Two review rounds landed on
  this; the hook takes an installed Node instead.
- **Append to `PATH`, never prepend.** Prepending could change which `git` or `agy` the bundle
  resolves.
- **Keep the Node 18 floor** (`MIN_NODE_MAJOR`). A stale nvm with Node 14 would otherwise win over a
  usable install further down the list.
- `AGY_HUD_NO_SYSTEM_NODE` exists for the tests: it skips the fixed system directories so the
  not-found branch can be reached on a machine that has a system node. It is not a user setting
  and stays out of the READMEs.

## Resident renderer

- **How agy runs the command** (measured on CLI 1.6.4, macOS arm64, 2026-12-25, without sending a prompt): in
  the background, so typing and drawing never wait for it. Redraws come at most every 300 ms, and a new one
  SIGKILLs a command that is still running. One left alone is killed after 5 s. So a command slower than
  300 ms does not only lag: while redraws keep coming it never shows anything. With a 3 s Node start and a
  redraw every 300 ms, direct Node rendered 0 of 27 redraws in 8 s; the renderer was up after 3.4 s. Expect
  the hook to be killed at any point, and keep the renderer out of its process group.
- Only the opt-in Unix hook may use external helpers. Bound stdin and all retries together.
  Keep the payload for fallback even when the CLI leaves stdin open. Test sh and dash without a tty.
- Only the hook starts a renderer and picks its key and socket name. A second naming scheme for manual
  starts left two renderers for one environment. Resolve every path from a payload against the
  request's cwd, and run quota commands with the request's PATH: the renderer keeps the directory
  and environment of whichever session started it.
- Check the socket even during startup cooldown. A successful connect alone says nothing about a stopped server.
- Bind a unique name before renaming. Node unlinks the original bind name on close. Check ownership
  before removing the published socket. Stop renderers only over their private sockets.
- **It is for hosts that scan every program start, not a general speed option.** The PR #31 reporter measured
  `0eea445` on macOS 14.6, M3 Pro, CLI 1.6.4 with Sangfor endpoint security (2026-12-25). Medians per redraw:
  Node 551 ms, Bun 1.5.0 589 ms, a compiled Bun executable 297 ms (8 of 20 over 300 ms), warm renderer 30 ms.
  With a redraw about every 450 ms, direct Node finished 2 of 15 and the renderer 27 of 27. So do not suggest
  Bun alone as the fix. No scanned Linux host has been measured.
- On an unscanned Apple silicon Mac (2026-12-25, load 8, 40 redraws, two rounds), CPU time per redraw was about
  75 ms with direct Node, 37 ms with direct Bun, and 29 ms plus about 2 ms in the renderer with either runtime.
  The renderer holds 45–70 MB between redraws; direct wiring holds nothing.

## Bun

Bun is an opt-in runtime for the same bundle, wired straight to `dist/agy-hud.js`. `hooks/status-line.sh`
starts it only with `AGY_HUD_RUNTIME=bun`, which exists for the resident renderer; `status-line.cmd` starts
Node only. The runtime is part of the renderer key, so switching it never reuses the other one's renderer.
Cold start, warm redraw, a non-ASCII workspace and `daemon stop` worked on macOS with Bun 1.0.36, 1.1.45,
1.2.23, 1.3.3, 1.3.14, 1.4.0, 1.4.5 and 1.5.0 (2026-12-25).
Rules that are easy to undo by accident:

- **1.4+ is a recommendation, not a floor (Frank, 2026-12-01).** Do not reject an older Bun or call it
  unsupported, in doctor or the docs. On macOS, 1.0.36, 1.1.45, 1.2.23, 1.3.0, 1.3.2, 1.3.3, 1.3.4,
  1.3.14, 1.4.0 and 1.4.5 all rendered the HUD. For SQLite side effects, see Token Metrics above.
  Before 1.4 there is no `node:sqlite` (1.3.14 is the newest 1.3 tested), so only the token line is
  missing; before 1.3.3 `env = false` is ignored and the workspace's `.env` is loaded.
- **Never drop `--config=<plugin-root>/bunfig.toml`**, neither from the wiring command nor from the
  background refresh (`spawnQuotaRefresh`). The status line starts in the user's workspace, and
  without the flag Bun 1.4.0 ran that workspace's `bunfig.toml` preload and loaded its `.env`, which
  changed the branch the HUD printed (measured 2026-12-01).
- **Ship `bunfig.toml` beside `dist/`.** It belongs in the release archive, in both READMEs' staging
  steps and in their upgrade steps. With the file missing, Bun exits 1: the HUD is blank, or, if only
  the background refresh passes it, the quota cache silently stops updating.
- **`runsInstalledCopy` matches entry files, not the root.** The `--config` path lies under the
  installed root whatever bundle the command runs.
- **`sqliteSupported` passes on Bun through its Node compatibility version** (26.3.0 on Bun 1.4.0), not
  through a check of Bun itself. On 1.0.36–1.3.14 the module is missing and nothing is opened, even
  where that version passes the gate. On 1.4.0 and 1.4.5, against a closed and a live WAL database,
  20 reads each left the main file and the `-wal` unchanged and created no sidecars, and `readOnly`
  and `immutable=1` rejected writes. Repeat that if a Bun release changes `node:sqlite`.
- `npm test` runs on Node only. After a change to spawning, SQLite or doctor, run the bundle under Bun
  by hand.

## Windows

Windows support came from PR #17 and is verified by hand on a Windows machine only; CI runs on
Linux. Rules that are easy to break from macOS:

- **`hooks/status-line.cmd` is CRLF.** `.gitattributes` checks it out that way on every platform,
  the Linux release runner included, and `test/hook.test.ts` fails if it is not. Edit it with an
  editor that keeps CRLF.
- **Every file in `hooks/` must be in the release archive and in both READMEs' staging steps.**
  These lists are written by hand; `test/hook.test.ts` checks them.
- **No bare program names in `status-line.cmd`.** cmd.exe searches the current directory, the
  user's workspace, before PATH. Find node with `%%~$PATH:`, which searches PATH alone (a `.` in PATH still counts), and name
  every other program by its full path; `test/hook.test.ts` checks the text.
- **No quotes in a `/statusline` command on Windows.** The CLI changelog lists a fix in 1.6.2,
  unverified here on Windows. Older CLIs still need this rule because they escape quotes to `\"`, which cmd.exe
  does not read (tightship#89); a path with a space takes its 8.3 short form.
- **No loopback probe on Windows.** `refreshQuota` reports the loopback as refused there without
  running `ps` or `lsof`, which do not exist, so refreshes take the `/usage` route with its pacing.
- **Do not detach a console program on Windows; give it `windowsHide: true`.** Detached on Windows
  means `DETACHED_PROCESS`: the child has no console, `windowsHide`'s `CREATE_NO_WINDOW` is ignored,
  and every console program the child starts opens a visible window (#19). Attached with
  `windowsHide` and no inherited stdio, the child gets a console with no window and its children
  inherit it. `runAgy` therefore detaches agy only off Windows. The background `node` refresh stays
  detached so it outlives the status line; it opens no window of its own.
- **doctor paths go through the platform.** Compare with `fold` in `runsInstalledCopy`, shorten
  with `abbreviate`, join with `separator`. A template string with `/` produces mixed separators
  on Windows that neither the comparison nor the abbreviation matches.

## Release And CI

- CI expects `npm test` to pass.
- Keep `README.md` and `README.zh-CN.md` in sync when user-facing behavior changes.
- Keep `dist/agy-hud.js` in sync with TypeScript changes.
- Do not edit files under `$HOME/.gemini/config/plugins/agy-hud` except as a local verification sync step. Those installed-plugin files are not the source of truth.
