# Security Policy

Please do not report secrets, raw Antigravity probe payloads, cookies, CSRF tokens, emails, session IDs, transcript paths, or local absolute paths in public issues.

For sensitive reports, use a private disclosure channel provided by the project maintainers.

`agy-hud statusline` renders sanitized HUD fields using stdin, local config and caches, local Git metadata, and the conversation database when the token line is enabled. In an Orchestrator session with the model shown, it also reads `~/.gemini/antigravity-cli/settings.json` (a regular file of at most 256 KiB) and uses only `orchestrator.planner` and `orchestrator.executor`, shown as model families. The conversation ID is shown only with `show_conversation_id`, which is off by default, and only if it matches a plain-character allowlist. If the quota cache is stale or missing, it may start a detached background refresh. Direct quota requests go only to the local Antigravity loopback server. The refresh can use the official read-only `agy usage --json` command (legacy fallback `agy -p /usage`) when loopback is refused, on Windows, or when `lsof` times out, is killed, or cannot start for every candidate. The official `agy` process talks to Google with your own sign-in. Its output is parsed for quota buckets only, and its error text is never printed. Discovery and hint reuse skip `agy acp` servers, which can answer without a token and may belong to another account.

`hooks/status-line.sh` starts that renderer with `node`. When `node` is not on `PATH`, the hook reads directory names under the usual version-manager locations in your home directory and the Homebrew prefix, plus nvm's alias files and nodenv's `version` file, to find one. It uses shell builtins only, writes nothing, and runs no program other than the Node it finds. Inside the `agy -p /usage` run that a quota refresh starts (`AGY_HUD_NESTED=1`, for CLI 1.2.2–1.4.6 where `-p` still invokes custom status-line commands; CLI 1.4.7+ no longer runs them in print mode), it reads and discards its input and exits without starting Node. On Windows, `hooks/status-line.cmd` does the same for the nested run, and otherwise looks up `node.exe` in the `PATH` directories alone and starts it. It names every other program by its full path, so unlike a bare command in `cmd.exe` it does not run a program from the current directory, which is your workspace, unless `PATH` itself lists that directory as `.` or another relative entry.

The optional token line reads counts, timings and the model name from the conversation database in read-only mode. SQLite may update an existing `-shm` shared index while the conversation database is open. agy-hud saves no token data.

`agy-hud doctor` reads local files and runs `agy plugin list --json` to find the installed copy of the plugin. On Linux it also runs `fc-list` for font discovery. Doctor sends no data.

## Local Files

`agy-hud` writes local files under its cache directory (`$XDG_CACHE_HOME/agy-hud/`, or `$HOME/.cache/agy-hud/`):

- `quota_cache.json` holds a masked email, the plan name, and per-model quota; after a `/usage` refresh it holds only the quota buckets (remaining fraction or absolute amount with optional reset time, or disabled status per window) and a timestamp.
- `quota_cache.json.statusline.json` holds the current conversation id and agent state, used to debounce refreshes.
- `quota_cache.json.server.json` is an optional discovery hint containing only a PID, loopback port, process start time/executable path and discovery timestamp. No CSRF token or credential is cached; reuse requires the same live `agy` process identity and a hint younger than five minutes.
- `quota_cache.json.auth-rejected.d/` holds one JSON file per CLI version, with the version, refusal or discovery failure reason, timestamps, and any `/usage` failure count. The legacy `quota_cache.json.auth-rejected.json` is still read for its version until the first new write for that version.
- A transient `quota_cache.json.lock` coordinates background refreshes. It holds a random owner token. An empty `quota_cache.json.lock.reaping` directory briefly serializes changes to the lock and guarded writes. The CLI quota cache contains no account identifier. Undated cached readings cannot supply or override a session balance.

These files are not secrets in the credential sense — there are no tokens, cookies, or CSRF values — but they describe your account, activity and local machine. Since 0.1.8 the directory is created with mode `0700` and the data files with `0600`, so newly created files are not readable by other local accounts on a shared machine. Existing permissions are not changed automatically. Before 0.1.8 they inherited the default umask, typically leaving them world-readable at `0755`/`0644`.

`title set` saves the supplied title as a local text file for the selected conversation. The default directory is `~/.config/agy-hud/titles/`. An absolute `$XDG_CONFIG_HOME` puts it under `$XDG_CONFIG_HOME/agy-hud/titles/`, and `$AGY_HUD_TITLES_DIR` can override it. The directory is created with mode `0700` and the title files with `0600`.
