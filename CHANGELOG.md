# Changelog

## Unreleased

- Added opt-in `AGY_HUD_DAEMON=1` for the macOS/Linux hook on hosts where a security scanner slows every program start (#31, by @SijiaCui). The hook reuses a local renderer, falls back to a direct start after about 1.5 seconds and limits failed launches to once per minute. Add `AGY_HUD_RUNTIME=bun` to run the renderer and the fallback on Bun, without Node. Update both hooks when upgrading. Use `agy-hud daemon stop` to stop responsive renderers in the active cache.

## 0.1.25 — 2026-12-24

- New `wide_layout` option, off by default, puts the optional token line on line 2 when the terminal is wide enough (#29, by @jiangwenhan). It joins the two only when both fit in full, with progress bars, quota labels, the Orchestrator role and the token detail. Otherwise the HUD keeps three lines. Near the width limit, changing numbers can switch the layout between two and three lines.
- New `show_conversation_id` option, off by default, shows the full conversation ID at the end of the top or single line, for example to resume with `agy -r <id>` (#30, by @jiangwenhan). It uses only columns the line would otherwise leave empty and is never truncated. If a long title leaves no room, lower `title_max_columns`. With the option on, the ID also appears in screenshots and recordings.
- The Orchestrator role `↳ Plan` / `↳ Exec` shows again on Antigravity CLI 1.6. That CLI dropped the version from Gemini 4 display names, so an answer from `Gemini Neon (Low)` no longer matched a planner set as `Gemini 4 Neon (Low)`. A name without a version now matches the same name with one; two different versions still do not match.

## 0.1.24 — 2026-12-16

- Orchestrator sessions can show the planner and executor (#27, by @lnuygah). When `orchestrator.planner` and `orchestrator.executor` are both set in `~/.gemini/antigravity-cli/settings.json` and name different model families, line 1 shows the pair, such as `Orch (Neon/Hydro)`, but only in columns the line would otherwise leave empty. The optional token line then marks the answering model's role, such as `↳ Plan · 4 Neon High` or `↳ Exec · 4 Hydrogen High`; effort is ignored when matching. With either setting missing or invalid, or one family on both sides, the output is the same as before. The HUD reads that file only in an Orchestrator session with the model shown, only as a regular file of at most 256 KiB, and uses only those two keys. The file may contain comments and trailing commas, as the CLI allows. A display name keeps its own spelling, such as `GPT-OSS 20B`, and two families whose short names match keep their versions, as in `Orch (3.1 Pro/3.5 Pro)`. Settings passed to a single session with `agy --settings` are not visible to it. The HUD reads the file's current content on every redraw, so changing the planner or executor in an open session that does not apply the new settings can mislabel the role until the session is reopened.
- New `show_quota_labels` option, off by default, prefixes the quota windows with `5h` and `7d` (#26, by @lnuygah): `Usage 5h ████████░░ 82% (↻ 1h 52m) | 7d █░░░░░░░░░ 13% (↻ 4d 21h)`. On a narrow terminal the labels are dropped before anything else in the quota segment. Single-line mode shows them only in spare columns and does not drop the token speed to make room.
- When the session and the shared `/usage` cache both report a consumed quota window and their reset times differ by more than 60 seconds, the session's reading now wins in either direction (#25, by @lnuygah). Before, a cached window with a later reset time could replace the session's reading, so a cache written under another account could show that account's lower balance. The cache still carries no account identity, so readings with close reset times can still mix.
- The status line no longer fails when its working directory cannot be read, for example a workspace on an external volume after a remount, one macOS denies access to, or a deleted directory (#28, by @jiangwenhan). `process.cwd()` threw `EPERM` or `ENOENT` and the render exited with status 1. The Git branch now falls back to `AGY_HUD_GIT_BRANCH` or is left out.
- A background quota refresh that fails to start, for example with `ENOENT` or `EACCES`, no longer raises an uncaught error in the status-line process. The refresh lock expires after two minutes and a later redraw tries again.

## 0.1.23 — 2026-12-15

- On Antigravity CLI 1.5.30+, the context percentage follows the session’s auto-compaction ceiling. Token counts label raw capacity separately, for example `50% (400k/1M raw)`. Older sessions retain the previous calculation.
- Background refreshes select `agy usage --json` on CLI 1.5.22+ and the legacy print command on older or unrecognized binaries. A failed query never triggers a second quota command.
- Undated balances can appear from the current session only. Shared cache readings without a reset cannot fill missing balances. Expired windows disappear unless a valid replacement exists.
- Mixed-version sessions now coordinate discovery and quota queries through one lock. Displaced background processes cannot overwrite a successor’s quota. Refresh scheduling recovers from future cache timestamps and abandoned locks after clock rollback.

## 0.1.22 — 2026-12-08

- Token decode speed now divides output tokens by `generation time + 1 s` instead of generation time alone, and times replies from 0.5 s instead of 2 s (#24). The first streamed chunk carries roughly one second of tokens whose time is not in `gen_metadata`'s generation duration, so short replies read too fast and fast models whose replies finish under 2 s showed no `tok/s`. Across 18,177 local `gen_metadata` rows (592 conversations), median speed relative to each model's fitted decode rate moves from 2.23× to 0.95× at 0.5–1 s, 1.70× to 0.99× at 1–2 s, and 1.39× to 1.02× at 2–4 s. Replies under 0.5 s continue to show the same model's latest timed speed in the conversation, or none.
- The conversation title can come from elsewhere than the CLI (#21, by @jiangwenhan). `title_source` selects `title` (default), `first_prompt`, `auto` or `both`; `title set|get|clear|list` saves a summary per conversation; `AGY_HUD_TITLE` sets one for a terminal. `title_max_columns` changes the 24-column cap, and `title_priority: "high"` highlights the title and shortens the segment down to 12 columns (or its full width if shorter). It is omitted when even that width cannot fit, and never pushes out Context or Usage. With none of these set, nothing changes. Without `--id`, `title` uses the conversation whose agent runs the command, from `ANTIGRAVITY_CONVERSATION_ID`, and otherwise stops with an error. Measured on macOS with Antigravity CLI 1.5.21; not run on Windows.
- Fixed status-line redraws being stopped by the CLI with `signal: killed` when several `agy` sessions are open on Linux with a high `ulimit -n` (#23, fixes #22 reported by @laolongboy). Each `lsof` could take more than a second, and the time spent in synchronous `ps` and `lsof` calls added up past the 2-second redraw budget. Discovery now runs asynchronously, kills the entire process group on timeout, and uses cached quota when the redraw budget runs out. If `lsof` times out, is killed, or fails to start for every candidate, quota now refreshes through `/usage`. After 30 minutes, the next scheduled background `/usage` refresh tries loopback first. A normal `lsof` exit with no listening ports still counts as no ports. Records now live one per CLI version in `quota_cache.json.auth-rejected.d/`, with a retention limit of eight, so old and new sessions after an auto-update keep their own refusal state and backoff. The old `quota_cache.json.auth-rejected.json` file is still read and migrates on the first write for its version. Verification used macOS with Node 24, Node 18 (compiled tests), and Bun 1.4.0. The slow Linux case was simulated with five candidates and a fake `lsof` that takes 1.2 seconds per call.
- Live verification used macOS and Antigravity CLI 1.5.21. Windows and Linux were not tested on real machines.

## 0.1.21 — 2026-12-01

- Bun can run the HUD in place of Node (1.4+ recommended): `/statusline` starts the same bundle with `bun --config=<plugin-root>/bunfig.toml`. The release archive now carries that `bunfig.toml`, which keeps a workspace's `.env` files and `bunfig.toml` preloads out of the HUD and its background refresh. Existing Node hook and direct Node wiring commands continue to work after upgrading. On 2026-12-01, start-up was retimed with the release bundle on macOS at a system load of about 8–9. The commands were alternated over two rounds, with 60 runs per command. Median start-up was 47 ms on Bun 1.4.0 with `--config`, 69 ms on direct Node 24.22.1, and 81 ms through the Node hook. On macOS, Bun 1.0.36, 1.1.45, 1.2.23, 1.3.14, 1.4.0 and 1.4.5 all rendered the HUD. Before 1.4 there is no `node:sqlite`, so the token line is omitted, and before 1.3.3 the workspace's `.env` is still loaded. While the CLI has the database open, SQLite may update the existing `-shm` shared index. The database and `-wal` contents stay unchanged, and agy-hud saves no token data. CI does not run Bun.
- The token line's speed is now the decode speed: output ÷ generation time, without TTFT. Dividing by TTFT + generation counted the wait for the first token, so a 440-token reply that took 5.3 s to start and 3.9 s to write read 48 tok/s; it now reads 114. In 13 streamed replies of 270 tokens or more (Gemini 4 Neon, Hydrogen and Carbon, Claude Sonnet 5.5) it was 0.81–1.35 times the speed measured from the text as it arrived, against 0.35–0.79 before. A reply generated in under 2 s shows the same model's latest timed speed in the conversation instead, or none.
- Fixed quota from a potentially different account appearing when an editor or another host runs `agy acp` and the current CLI version has no recorded loopback refusal yet, such as just after an upgrade.
- `doctor` reports the Bun version it runs on (`bunVersion` in `--json`) and recommends 1.4+ on an older one. When run with Bun, plain `doctor` gives Bun commands when it suggests wiring or rewiring.
- `statuslineRunsInstalled` looks for the full path of the installed bundle or hook as a separate argument in the command text. Any path under the installed root used to be enough, so a Bun command with the installed `bunfig.toml` and an old bundle would have passed as current.
- The HUD appends a recognized `model.effort` when the shortened model name lacks a recognized effort suffix.
- Quota buckets the CLI marks `disabled` are hidden. A bucket with an absolute `remaining_amount` instead of a fraction shows as `12.5 left` without a bar, with at most two decimals and `M`, `B` or `T` from a million on. Where only one window fits, exhausted windows take priority, with ties keeping the original order. The `quota refresh` summary now also prints `disabled` and absolute amounts for those buckets. Neither bucket kind was present on the account used for testing, so these rest on constructed payloads. A cached amount with only a sentinel reset can no longer make a live payload window with a reset time or countdown appear exhausted.
- Release verification used macOS and Antigravity CLI 1.5.21. Windows and Linux were not tested on real machines.

## 0.1.20 — 2026-11-29

- Added an optional token line (#20, by @Samael-Z): `Tokens 100k [in 83k (96% cached) · out 17k] │ TTFT 3.9s │ 104 tok/s`, on a third line in multiline mode and shortened to `Tokens 100k (96% hit)` on a narrow terminal and the single line. `show_tokens` turns on the counts and cache hit rate, `show_token_speed` the latest response's time to first token and output speed. Both are off by default and need Node 22.13+ or 23.4+; on an older Node only this line is left out.
- The counts describe the current context and never add up across requests. Every request resends the conversation, so session totals counted the same text once per request, and a session at 10% of a 1M window read as 2M cached tokens. The total is the context after the latest response; `out` is what the model generated since the last compaction, `in` is everything else, and the percentage is the last request's cache hit rate. The split is worked out from the size of each request, so after a rewind or a mild compaction `out` can read high.
- With an Orchestrator model the line starts with the model that answered, such as `4 Hydrogen High │ Tokens …`, where the terminal is wide enough. Planner and executor each have their own cache and prompt, so the hit rate and the total jump when it switches.
- The line reads the conversation's database under `~/.gemini/antigravity-cli/conversations/` read-only on each redraw, decodes only token counts, timings and the model's name, and keeps no state. While the CLI has the database open it is read through its write-ahead log; Antigravity CLI 1.5.20 closes it about 30 seconds after a turn, and it is then opened with SQLite's `immutable=1`, so the line stays and that read creates no file. That needs Node 22.15+, 23.10+ or 24+; older supported versions hide the line until the next turn. The record format is internal to the CLI and may change in an update.
- Restructured both READMEs: a short overview and the agent install come first, troubleshooting and internals last.
- CI also runs on Node 24, where the tests that use the real `node:sqlite` are not skipped.
- Measured on macOS with Antigravity CLI 1.5.20: install, `agy plugin validate --strict`, the token line through live turns and idle redraws, and the `/usage` quota fallback. Not run on Windows here.

## 0.1.19 — 2026-11-24

- `Orchestrator (Argon)` now reads the shared Gemini 5h and weekly buckets instead of Argon's standalone weekly bucket on plans that still report one. `Orchestrator (X)` plans with Gemini 4 X and executes with Gemini 4 Hydrogen, which draws on the Gemini buckets (measured on Ultra with Antigravity CLI 1.5.14).
- Untouched `/usage` cache buckets carrying Unix epoch 0 (`1970-01-01T00:00:00Z`, observed on Antigravity CLI 1.5.15) or Go's zero time (`0001-01-01T00:00:00Z`) are kept as live `100%` readings without a countdown instead of being dropped as expired. Consumed buckets carrying only a sentinel timestamp are dropped on the cache side, yield to a live cache on the payload side, and never render fake local clock times (such as `08:00`) or crash on malformed non-string timestamps.
- `/usage` caches now record the query start time (`startedAt`) rather than completion time, and an untouched sentinel cache reading replaces an ended payload window only when `payloadReset <= cacheTime <= now`, preventing stale pre-reset or future-dated snapshots from masquerading as post-reset readings.
- After a mid-window server-side global quota reset, a live consumed payload whose positive `reset_time` is more than 60 seconds later than the cache's beats the stale pre-reset cache instead of being overridden by its lower remaining fraction. The guard is one-way so a shared `/usage` cache from another account cannot raise the active account's live payload.
- Updated `README.md`, `README.zh-CN.md`, and `docs/hud-preview.png` for Antigravity CLI 1.5.15: Pro plans now fold Gemini 4 Argon into the shared `Gemini Models` quota pool (backward compatibility with CLI 1.4.x's `gemini-argon-wtu-weekly` bucket is retained), and the preview screenshot reflects CLI 1.5.15 with Gemini 4 Neon, Auto mode, and dual-window usage.

## 0.1.18 — 2026-11-21

- `doctor` reads `statusLine.enabled`. `/statusline off` keeps the command in `settings.json` and sets `"enabled": false`, and the CLI then shows its built-in status line instead; `doctor` used to report that as wired. It now reports `statuslineWired: false` with a new `statuslineEnabled: false`, and tells you to run `/statusline enable` when the disabled command is agy-hud's.
- Orchestrator models show as `Orch Carbon`, `Orch Argon` and so on. `Orchestrator (Carbon)` came to 19 columns and was cut to `Orchestrator Ca...` by the 18-column model limit, which stays as it was.
- Agent states follow the CLI's documented values: `tool_use` shows as `Tool` rather than `Tool_use`, `working` and `reviewing` show in yellow like `Thinking`, `initializing` in cyan like `Auth`, and `error` shows as `Error` in red. An unknown state has its underscores turned into spaces.
- README: since Antigravity CLI 1.5.7 sessions start in Auto mode wherever it is available, so `show_mode` shows `Auto` from the start; `statusLine.stack_with_default` stacks the HUD under the built-in status line; CLI 1.4.7+ no longer runs the status-line command inside `agy -p`, so the `AGY_HUD_NESTED` guard now only matters on older CLIs. For AI agents: the CLI 1.5.10+ terminal sandbox blocks reads of `~/.config` by default, so a failed read of an existing `config.json` must not be taken for a missing file.
- Measured on Antigravity CLI 1.5.14: rendering of a real payload (added, sanitized, to the test data), install, `agy plugin validate --strict`, and the `/usage` quota fallback. Which quota group Orchestrator models count against was not verified; they read the Gemini buckets, or Argon's weekly one for `Orchestrator (Argon)` when the payload has it.

## 0.1.17 — 2026-11-07

- Quota refreshes no longer start agy's background updater, which on Windows briefly flashed a terminal window (#19). Once agy's last update check is 15 minutes old, the `agy -p /usage` run that a refresh starts spawns `agy --bg-updater`, which runs `agy --version`, and that grandchild showed a window that no option on the `/usage` run can hide. The run now gets `AGY_CLI_DISABLE_AUTO_UPDATE=true`, which agy checks before it considers updating. Only that run skips the check: your own `agy` sessions keep updating automatically, and `agy update` is unaffected. agy reads only `true`; on Antigravity CLI 1.5.3 a value of `1` still started the updater, so agy-hud sets `true` even when `1` is already in the environment.
- Measured on Antigravity CLI 1.5.3: the `/usage` run logs `Auto-update disabled via environment variable AGY_CLI_DISABLE_AUTO_UPDATE` and starts no updater; install and the `/usage` quota fallback work. Not run on Windows here; the updater chain was captured on Windows by the reporter.

## 0.1.16 — 2026-11-06

- On Windows, quota refreshes no longer open console windows (#19). The `agy -p /usage` run was started detached, which on Windows leaves it with no console at all. `windowsHide` cannot take effect then, so each console program `agy` started in turn, such as `cmd.exe` or an MCP server, opened a visible window of its own. On Windows `agy` now starts attached, with a console that has no window, and the programs it starts inherit that console. 0.1.14 said the refresh no longer opened a console window: that held for `agy` itself, not for what it started. A program that asks for a new console of its own can still show one.
- On Windows, a `/usage` run that times out or exceeds its output cap now ends `agy` together with the processes it started (`taskkill /T`), so an MCP server no longer outlives the refresh. Scratch directories that a busy process kept from being removed are swept by a later run once they are an hour old.
- `doctor` runs `agy plugin list` hidden and outside the current directory, so on Windows an `agy.exe` in the workspace is no longer run in place of the one on `PATH`.
- Not run on Windows here. The fix follows the reporter's isolation of the spawn option and the process-creation flags documented for Node, libuv and Windows; the tests pin the spawn options and the taskkill call on Linux and macOS.

## 0.1.15 — 2026-11-05

- The status line is no longer killed when a turn settles to idle (#18). That redraw now waits at most 2 seconds for the quota refresh it runs first; past that it renders the cached quota, cancels the loopback probe and leaves the refresh to the background. A loopback port that accepted the connection but never answered used to hold the redraw for 10 seconds per port (5 s over HTTPS, then 5 s over HTTP), which reached the CLI's status-line timeout on Antigravity CLI 1.5.0, and because the killed run never saved its state, the next idle redraw tried again. Each loopback request is now abandoned 1.5 seconds after it starts, measured as elapsed time rather than socket inactivity, which let a stalled TLS handshake run about twice as long. The `ps` and `lsof` calls that find the server, which run synchronously and so cannot be interrupted by that wait, are each stopped after 1 second.
- The status line no longer waits for the CLI to close stdin. It renders as soon as a complete JSON payload has arrived, and gives up after 1 second on a stdin that has produced none. Antigravity CLI can hold the pipe open ([antigravity-cli#698](https://github.com/google-antigravity/antigravity-cli/issues/698)); a status line waiting for end of input was then killed, and 30 kills in a row turn the status line off. Wired directly to the bundle, the nested `/usage` status line stops waiting the same way; through `hooks/status-line.sh` or `hooks/status-line.cmd` it is still drained to end of input without starting Node, as before.
- Measured on Antigravity CLI 1.5.1: the loopback server still refuses `GetUserStatus` on every port, the `/usage` quota fallback works, and `agy plugin validate --strict` and install pass on the release file set. Rendering stays verified through 1.4.5.

## 0.1.14 — 2026-10-22

- Added Windows support (#17, by @avometre): `hooks/status-line.cmd` starts the bundle with the first `node.exe` on `PATH`, exits without starting Node inside the nested `agy -p /usage` run, and exits 127 when there is no `node.exe`. It finds node through `PATH` alone and names every other program by its full path, because `cmd.exe` would otherwise run a `node.bat` or `more.com` from the current directory, which is the user's workspace. It does not search version-manager directories as `hooks/status-line.sh` does. The release archive now ships it, checked out with CRLF line endings, and both READMEs give the Windows `/statusline`, install and icons-off commands, and how to wire a path that contains a space.
- On Windows, quota refreshes go straight to `/usage`. Finding the loopback server takes `ps` and `lsof`, which Windows does not have; the missing `ps` used to fail every refresh before the `/usage` fallback could run, leaving only the payload quota. The detached refresh and the `agy` it starts no longer open a console window there.
- `doctor` on Windows compares the status-line command with the installed plugin regardless of separators and case and with `%USERPROFILE%` or `~` expanded, abbreviates `C:\Users\<name>\` and a home on a share to `~\`, and gives a rewire command with backslashes. It scans the system and per-user font folders, recognises Windows Terminal and names its font setting, and gives the icons-off fix as PowerShell that writes plain ASCII, because `mkdir -p` fails in cmd and Windows PowerShell 5.1 writes UTF-16 through `>`.
- Gemini 4 Argon reads its own weekly limit. On a Pro plan, Antigravity CLI 1.4.x lists Argon in `/usage` as a group of its own with a weekly limit (`gemini-argon-wtu-weekly`) and no 5-hour one, so the HUD shows that single window instead of the Gemini Flash and Pro buckets, which do not apply to it. A payload with Gemini buckets but no Argon bucket, as on Ultra plans where Argon counts against the Gemini quota, still reads the Gemini buckets, even while a `/usage` cache from a Pro plan still holds an Argon one; a payload without Gemini quota leaves that to the cache.
- Updated verified compatibility with Antigravity CLI through 1.4.5, covering install, status-line wiring, rendering and the `/usage` quota fallback. The loopback server still refuses `GetUserStatus` on 1.4.5, and `agy plugin validate --strict` passes on the release file set. Added a sanitized 1.4.5 payload, with Argon selected, to the test data.
- A `config.json` or the CLI's `settings.json` that starts with a UTF-8 byte order mark, as Notepad and Windows PowerShell's `Set-Content -Encoding utf8` write them, is read instead of being ignored as invalid JSON.

## 0.1.13 — 2026-10-15

- Added `show_mode`, on by default, to show the agent mode Antigravity CLI 1.3.5 cycles with `Shift+Tab` (`cycle_mode` in the payload): `Plan`, `Accept Edits` or `Auto`, closing the model segment before the directory. It sits with the model and plan because it is a session setting, away from the agent state that changes every turn. The default mode shows nothing, so the line is unchanged there. The CLI's prompt placeholder drops the mode as soon as you type, and a custom status line replaces the built-in one that keeps it, so without this agy-hud users had no persistent indicator. An unknown mode is shown only when it is a plain identifier.
- `doctor` reports the installed plugin and whether the status line runs it. On Antigravity CLI 1.3.4+ it reads `agy plugin list --json` and prints an `installed` row with the version, enabled state and path. When `statusLine.command` runs agy-hud from somewhere else, which is how an upgrade silently fails to reach the HUD, it says so and gives the `/statusline` command that rewires it. `doctor --json` adds `installedPlugin`, `installedPluginStatus` and `statuslineRunsInstalled`. On older CLIs these read as unknown. Nothing else runs the command.
- `hooks/status-line.sh` exits without starting Node inside the `agy -p /usage` run that a quota refresh starts, and the bundle, when wired directly, prints nothing there instead of rendering. That child redraws its own status line several times per run (nine measured on 1.3.5), and print mode never shows it, so each redraw used to start Node for nothing.
- Updated verified compatibility with Antigravity CLI through 1.3.5, covering install, status-line wiring, rendering and the `/usage` quota fallback. The loopback server still refuses `GetUserStatus` on 1.3.5. Added a sanitized 1.3.5 status-line payload to the test data; 1.3.x sends `model.id` equal to `display_name` and adds `model.effort`, `cycle_mode`, `sandbox` and `exceeds_200k_tokens`. Only `cycle_mode` is used (see `show_mode` above).
- Documented the Node lookup added in 0.1.12: both READMEs gain a "Node Is Not Found" section with the search order, a command to check the hook under a bare `PATH`, and the full-path `/statusline` wiring to use when nothing is found. `SECURITY.md` and the privacy section state what the hook reads.

## 0.1.12 — 2026-10-03

- `hooks/status-line.sh` finds Node when it is not on the `PATH` the CLI starts the status line with, which happens when a version manager is set up only in a shell profile the CLI does not load (#15). It checks Volta, nvm (following the `default` alias through `lts/*` and partial versions such as `22`), fnm, mise, asdf, nodenv, n (`N_PREFIX`, `~/n`, `~/.n`), Homebrew including keg-only `node@N` formulas, and the common system directories, and appends the directory it finds to `PATH`. For Volta and mise it uses an installed Node directly instead of the manager's shim, because a shim only runs when a version is configured. The lookup runs only when the plain lookup fails, compares versions numerically, and skips installs older than Node 18. The hook no longer calls `dirname` or any other external command before starting Node. When nothing is found it says so and exits 127.
- Updated verified compatibility with Antigravity CLI through 1.2.14, covering install, status-line wiring, rendering and the `/usage` quota fallback. The loopback server still refuses `GetUserStatus` on 1.2.14. No code change.

## 0.1.11 — 2026-09-25

- Added `show_title`, off by default, to show the `conversation_title` that Antigravity CLI 1.1.27+ passes to status-line scripts. The title is reduced to one plain line with control characters and bidi overrides removed, so it cannot break the layout or send sequences to the terminal, is clipped to 24 columns, and is the first segment dropped on a narrow terminal.
- Quota refreshes fall back to the official `agy -p /usage` command when the loopback server refuses them. From Antigravity CLI 1.2.2 on (verified on 1.2.11), the `agy` server answers `GetUserStatus` with `401 missing CSRF token`, and the status line is never given that token; `quota refresh` used to fail with a generic "Failed to query GetUserStatus", leaving only the payload quota, which does not move during a turn and was measured 25 minutes stale while idle. `/usage` starts no agent turn and spends no quota, but it starts a separate `agy` process for about 7 s, so it runs only in the background: at most every 60 s while a turn runs or has just settled, every 5 minutes while idle, one at a time across sessions, backing off from 60 s to 10 minutes after failures. The refusal is recorded per CLI version in `quota_cache.json.auth-rejected.json`; an update retries loopback. Other loopback failures never fall back, so older CLIs are unchanged. The nested `agy` marks its status line with `AGY_HUD_NESTED=1`, which renders without refreshing.
- Cached quota is merged with the payload per window, weekly included: a reading whose window has reset yields, and of two live readings the lower remainder is the newer one.
- `doctor` warns when the config in effect lives inside the plugin directory. Antigravity CLI 1.1.28 made `agy plugin install` replace a plugin's directory exactly, so a `config.json` next to the bundle or in the plugin root is deleted by the next reinstall. The human report names the user-level path to move it to; `doctor --json` adds `configInPluginDir` and `userConfigPath`. Both READMEs recommend the user-level config path and warn about reinstalls.

## 0.1.10 — 2026-09-04

- Updated verified compatibility with Antigravity CLI through 1.1.26, covering install, status-line wiring, rendering and the loopback quota probe.
- Added `doctor`, a read-only self-check: Node version, the command the CLI has wired to its status line, the config file in effect and the resolved `show_icons`, the detected terminal, whether the session is remote, a heuristic Nerd Font scan, and an icon probe. `doctor --json` prints the same report machine-readably for agents verifying an install they just performed.
- The font scan is reported as a hint and never as a verdict, in both directions: an installed Nerd Font is not necessarily the family the terminal draws with, and Ghostty, WezTerm and kitty ship their own glyph fallback, so a scan that finds nothing can still render every icon. Nothing in the HUD can observe what a terminal actually drew, so the probe needs a person to read it.
- `doctor` names the config file already in effect when it suggests turning icons off. A `config.json` next to the bundle outranks the one under `~/.config`, so suggesting the home path while such a file exists would have handed users an edit the HUD never reads. Both READMEs carry the same warning.
- Home-path abbreviation covers a path embedded in a command, so a status line wired as `node <path> statusline` no longer prints the account name, and is skipped when the home directory is `/`, which would otherwise rewrite every absolute path on the system.
- `doctor`'s human output abbreviates home paths to `~/…`, since that report is what a user pastes into a bug report and the README already asks them not to include local machine paths. `--json` keeps absolute paths for an agent acting on the same machine.
- `doctor` recognizes kitty and Alacritty, which deliberately do not set `TERM_PROGRAM`, from the variables they do export. Their font-setting hints were previously unreachable.
- The Nerd Font name pattern matches hyphenated forms such as `Hack-Nerd-Font-Regular.ttf`, which a whitespace-only separator missed.
- `fc-list` is queried for family names with a raised output limit. The unbounded default could exceed the 1 MB buffer on a font-heavy machine, and that failure would have been reported as "could not scan".
- Documented that icons rendering as boxes is a terminal font condition, not a plugin fault (#13). The four HUD icons live in the Nerd Font Private Use Area, while the quota reset arrow is standard Unicode and keeps rendering, which is what makes a broken status line look half-working.
- Rewrote the AI agent install flow around that: send the icon probe with the preview and ask the user what they see, write `show_icons: false` before installing when they report boxes, and verify with `doctor --json` afterwards. Agents are told not to install fonts on the user's behalf, since a font install alone changes nothing without the terminal's own font setting, and cannot change anything at all over SSH.

## 0.1.9 — 2026-09-02

- Updated verified compatibility with Antigravity CLI through 1.1.24.
- Added session token-cost display from CLI 1.1.21+ (`cost.total_usd`), enabled by default with `show_cost`. Estimates carry `~`; invalid values are omitted. The HUD displays the supplied total without adding subagent cost separately or calculating subscription charges.
- Cost is the first segment hidden on narrow terminals, preserving directory, branch and quota information that already fits.
- Recognize both short and `Google AI`-prefixed Pro, Ultra and Free tiers. Unrecognized tiers display `Plan ?` instead of incorrectly claiming Free.
- Measure terminal columns for CJK, current emoji sequences and combining marks; truncate on grapheme boundaries and strip ANSI/OSC sequences when clipping.
- Reuse a short-lived, credential-free local `agy` server hint after checking its PID, start time and executable path. Failed, expired or malformed hints fall back to discovery in the same refresh. Quota refresh frequency and same-frame correction are unchanged.
- Continue discovery when a listener returns unrelated JSON instead of quota data.
- Added regression coverage for current Gemini, Claude and GPT labels, dual quota windows, config overrides, cost degradation, Unicode width and server-hint recovery.
- Updated esbuild to 0.28.2, retaining Node.js 18 support and removing the development-server advisory. Runtime dependencies are bundled; their licenses ship in `THIRD_PARTY_NOTICES.md`.

## 0.1.8

- Moved the quota cache to `$XDG_CACHE_HOME/agy-hud/` (or `$HOME/.cache/agy-hud/`), out of the `~/.gemini/antigravity-cli/` tree that the Antigravity CLI abandoned in 1.1.0.
- Upgrades are seamless and need no action: the HUD still reads the old cache until the first refresh writes the new one, and the old file is left in place so downgrades keep working.
- Force a refresh when the new cache exists but cannot be parsed, so a truncated file cannot be masked indefinitely by a fresh legacy cache.
- Fixed the subprocess tests writing state and lock files into the real home directory, where they could spawn a detached refresh or unlink a live lock.
- Documented upgrading, which is not the same as installing: `agy plugin install` does not update `statusLine.command`, so a new version can sit unused while the CLI keeps running the old bundle without any error.
- Fixed the local-path install instructions. Passing a git clone to `agy plugin install` copies the entire repository into the plugin directory, and fails outright when git's fsmonitor socket is present.
- The cache directory is now created with mode `0700` and its files with `0600`. They carry a masked email, plan name, and conversation id, and previously inherited the default umask, leaving them readable by other local accounts.
- Ignore a relative `XDG_CACHE_HOME`, as the XDG spec requires. It would otherwise put a separate cache, lock, and refresh probe inside every project directory the HUD rendered in.
- A same-frame refresh that repairs a corrupt cache no longer also spawns a background refresh for damage it just fixed.
- Release builds now verify that the git tag matches `package.json`, `plugin.json`, and the built bundle, and re-check that the committed `dist/` is current. A mistyped tag previously published a release whose archive reported a different version.
- Documented that installing the plugin does not put an `agy-hud` command on `PATH`. The CLI examples now run the bundle with `node`.
- Requirements now state Antigravity CLI 1.1.0+ explicitly, since dropping the `components` hook leaves no way to activate the HUD on a CLI without `/statusline`.

## 0.1.7

- Adapted to the Antigravity CLI native status-line architecture: removed the `components` hook block from `plugin.json`, which newer CLI versions no longer honor.
- Documented the `/statusline <plugin-dir>/hooks/status-line.sh` command needed to enable the HUD after install, for both release and local-path installs.
- Updated the local plugin verification path to `$HOME/.gemini/config/plugins/agy-hud`, where `agy plugin install` now places plugins.
- Thanks to @lbwds for reporting and fixing the plugin manifest and install docs.

## 0.1.6

- Show both 5-hour and weekly quota windows when Antigravity provides both buckets.
- Refresh quota once before rendering when active work settles back to idle, so the next HUD redraw is not one turn behind.
- Prefer the current `agy` loopback server over stale `language_server` quota data.
- Fixed `agy` process detection when the process has no extra arguments.
- Fixed context token detail to match the input-token basis used by the context percentage.
- Updated English and Chinese docs for dual-window quota display and refresh behavior.
- Documented that Windows is not currently supported.

## 0.1.5

- Fixed git branch display when Antigravity is operating inside a linked worktree.
- Prefer the current workspace directory over stale VCS payload branches and project-root fallbacks.
- Added regression coverage for stale payload branch data and worktree project/current directory mismatches.

## 0.1.4

- Prefer official Antigravity CLI 1.0.8+ status-line quota payloads over the local fallback cache.
- Render quota usage with the same continuous progress bar style as context usage.
- Added regression coverage for official Gemini and third-party quota buckets.
- Updated English and Chinese docs for official quota payload support and fallback cache behavior.

## 0.1.3

- Fixed active-model quota refresh when switching to a model whose cached quota still looked untouched inside an otherwise used mixed-model cache.
- Added regression coverage for switching to `Claude Opus 4.6 (Thinking)` with stale `100% left` cache data.
- Synchronized the Antigravity plugin manifest version with the bundled CLI version.

## 0.1.2

- Added activity-triggered quota refresh when a live status-line payload arrives while cached quota still looks untouched.
- Added a lightweight status-line refresh state file and debounce so full placeholder quota can recover without waiting for the normal stale-cache window.
- Added regression coverage for a new live conversation starting with a fresh `100% left` quota cache.
- Updated docs for activity-triggered background quota refresh behavior.

## 0.1.1

- Fixed status-line model display after switching to Claude models.
- Shortened Claude model labels to `Sonnet 4.6` and `Opus 4.6`.
- Added non-blocking background quota cache refresh for stale or missing cache files.
- Updated English and Chinese docs for the Node.js runtime requirement and background quota refresh behavior.

## 0.1.0

- Initial TypeScript/Node.js implementation of the Antigravity CLI status-line HUD.
- Added renderer, config loading, quota cache reading, local quota refresh, fast git branch detection, bundled plugin packaging, and CI/release workflows.
- Added configurable agent state, context value format, and quota remaining/used display.
- Added quota refresh fallback for the current `agy` loopback server when the older `language_server --csrf_token` process is not present.
- Omitted fake quota placeholders when usage data is missing and hid reset countdowns for untouched `100% left` quota.
