# agy-hud: Antigravity CLI Status-Line HUD Plugin

**English** | [简体中文](README.zh-CN.md)

`agy-hud` is a status-line HUD plugin for Antigravity CLI. It reads status-line JSON from stdin and renders a compact 1 or 2 line terminal HUD, or up to 3 lines when the optional token line is enabled.

<img src="docs/hud-preview.png" alt="agy-hud status-line HUD preview" width="700">

What it shows:

- Current model, plan tier, and agent mode (`Plan`, `Accept Edits`, `Auto`)
- Working directory and git branch
- Context bar
- 5-hour and weekly quota bars with reset times
- Agent state (`Idle`, `Working`, `Tool`, `Reviewing`, `Thinking`, `Initializing`, `Auth`, or red `Error`)
- Optional session cost, conversation title, and a line showing what the current context is made of and how fast the model replies

In an Orchestrator session, the header shows the selected Orchestrator model. When `orchestrator.planner` and `orchestrator.executor` are both set in `~/.gemini/antigravity-cli/settings.json` and name different model families, it shows the pair instead, such as `Orch (Neon/Hydro)`, but only in columns the line would otherwise leave empty; on a narrower terminal it keeps the short name. A display name keeps its own spelling, such as `GPT-OSS 20B`, and two families whose short names match keep their versions, as in `Orch (3.1 Pro/3.5 Pro)`. If either is missing or invalid, or both have the same family, the header is the same as without the settings. With the optional token line enabled and enough terminal width, that line starts with the model that answered. The label updates as the session switches between the planner and executor, for example from `Neon High` to `Hydrogen High`, and with both settings present it names the role, as in `↳ Plan · Neon High` (see `show_tokens` under [Config field details](#config-field-details)).

On narrow terminals, lower-priority segments drop in order so the bar still fits. See [Stdin timing and layout width](#stdin-timing-and-layout-width) for layout details.

## For AI Agents

1. Check for an existing install by reading `statusLine.command` in `~/.gemini/antigravity-cli/settings.json`. If it already points to agy-hud, follow [Upgrade](#upgrade) and keep the user's runtime choice unless they ask to switch. For a new install, check `node --version` and `bun --version` and ask which runtime the user wants. If neither is available, let the user choose and install [Node.js](https://nodejs.org/en/download) or [Bun](https://bun.com/docs/installation) (faster startup). Wait until their chosen runtime is available. Never install either runtime on the user's behalf.
2. For a new install, show both previews below and let the user choose a starting point. Explain the elements: model and plan, folder, branch, agent state, session cost, context bar, and quota bars with reset times. The full version adds token detail on the context bar and a third line with the current context split into input and output, cache hit rate, time to first token, and output speed. In the same message, send the icon probe and wait for the reply.

   Default:
   ```text
    3.5 Flash High |  Pro │  agy-hud │  main │ Idle │ $0.42
   Context █░░░░░░░░░ 12% │ Usage ████████░░ 82% (↻ 1h 52m) |  █░░░░░░░░░ 13% (↻ 4d 21h)
   ```
   Full (`context_value: both`, `show_tokens` and `show_token_speed` on; the third line needs a Bun or Node version with read-only `node:sqlite`, such as Bun 1.4):
   ```text
    3.5 Flash High |  Pro │  agy-hud │  main │ Idle │ $0.42
   Context █░░░░░░░░░ 12% (125k/1M) │ Usage ████████░░ 82% (↻ 1h 52m) |  █░░░░░░░░░ 13% (↻ 4d 21h)
   Tokens 114k [in 95k (96% cached) · out 19k] │ TTFT 3.9s │ 104 tok/s
   ```
   Icon probe:
   ```text
    model     plan     branch     folder
   ```
   > Does each of those four labels have its own distinct icon in front of it, or do you see boxes, `[?]`, or blanks?

   The probe only counts inside the terminal where the user runs Antigravity CLI. If they read you in a web UI or another terminal, tell them and have them run `doctor` in their CLI terminal after step 5.
3. If the user sees boxes, `[?]`, or blanks, write `{"show_icons": false}` to `~/.config/agy-hud/config.json` before installing so the first render works. On Windows, use the PowerShell commands in [Icons render as boxes](#icons-render-as-boxes). If `doctor` reports a different `configPath`, edit that file instead. If they want icons, give them the two steps in [Icons render as boxes](#icons-render-as-boxes).
4. Apply the user's choice. For the full version, merge `"context_value": "both"`, `"show_tokens": true` and `"show_token_speed": true` into the same config file as step 3. If they picked Node, tell them that Node older than 22.13 or 23.0 to 23.3 omits the third line. If they picked a Bun older than 1.4, tell them the same; they can keep it, 1.4+ is only recommended. Also ask whether they want to change `multiline` or `usage_value`.
5. Download `https://github.com/franksde/agy-hud/releases/latest/download/agy-hud.tar.gz`, extract it, and run `agy plugin install <extracted-dir>`. Wire [the chosen runtime](#choose-a-runtime). If anything fails, show the error instead of retrying silently.
6. Run `doctor --json` with the chosen runtime as shown in [CLI commands](#cli-commands), and follow the [Doctor JSON reference](#doctor-json-reference). Plain `doctor` prints the same checks along with the icon probe.

Rules:

- Never install `agy-hud` silently or assume icons will render. Icons turning into boxes is the top complaint after an agent install, and a text stream cannot show what the user's font draws.
- Never install fonts unless asked. Installing a font does nothing until the terminal profile changes, and over SSH glyphs render on the local machine.
- Never pass a git clone to `agy plugin install` (see [Install from local path](#install-from-local-path)).
- In the CLI 1.5.10+ terminal sandbox, reading `~/.config`, `XDG_CONFIG_HOME`, or Windows `AppData\Roaming` is blocked by default. Ask for approval to read the file instead of treating a blocked read as missing.
- Always merge into an existing config file instead of overwriting it.
- Treat `nerdFont` in `doctor` output as a hint only, never a decision.

## Install

### Requirements

- Antigravity CLI 1.1.0 or newer.
- Bun (1.4+ recommended) or Node.js 18+ (on Node, the optional token line requires 22.13+ or 23.4+).
- macOS, Linux, or Windows.
- Optional Nerd Font in your terminal profile for icons; plain text works without one.

### Install from GitHub Release

Download and install the archive from the [latest release](https://github.com/franksde/agy-hud/releases/latest). The archive bundles `dist/agy-hud.js`, so you do not run `npm install`.

```sh
# macOS / Linux
curl -fsSL -o agy-hud.tar.gz https://github.com/franksde/agy-hud/releases/latest/download/agy-hud.tar.gz
tar -xzf agy-hud.tar.gz && agy plugin install ./agy-hud
```

On Windows PowerShell, use `curl.exe` because `curl` aliases `Invoke-WebRequest`. Windows 10 and newer ship both `curl.exe` and `tar`.

```powershell
curl.exe -fsSL -o agy-hud.tar.gz https://github.com/franksde/agy-hud/releases/latest/download/agy-hud.tar.gz
tar -xzf agy-hud.tar.gz
agy plugin install .\agy-hud
```

### Choose a runtime

Wire the HUD inside Antigravity CLI. On Windows, omit quotes and use 8.3 short paths if any directory has spaces (see [Windows notes](#windows-notes)).

**Node.js** uses the bundled hooks.

```text
# macOS / Linux
/statusline ~/.gemini/config/plugins/agy-hud/hooks/status-line.sh
# Windows
/statusline %USERPROFILE%\.gemini\config\plugins\agy-hud\hooks\status-line.cmd
```

**Bun** starts the same bundle directly. Use a release that includes `bunfig.toml` or [install from a local build](#install-from-local-path). Find the absolute executable path with `command -v bun` on macOS/Linux or `(Get-Command bun.exe).Source` in PowerShell. Replace the placeholders below with absolute paths. The shipped `bunfig.toml` keeps workspace `.env` files and `bunfig.toml` preloads out of the HUD and its background refresh. Bun 1.4+ is recommended, not required. In tests on macOS, releases from 1.0.36 to 1.4.5 all rendered the HUD, with two differences: those before 1.4 omit the token line, and those before 1.3.3 still load the workspace's `.env`.

```text
# macOS / Linux
/statusline "/path/to/bun" --config="/path/to/agy-hud/bunfig.toml" "/path/to/agy-hud/dist/agy-hud.js" statusline
# Windows
/statusline <path-to-bun.exe> --config=<plugin-root>\bunfig.toml <plugin-root>\dist\agy-hud.js statusline
```

### Upgrade

`agy plugin install` does not update `statusLine.command`. Find the active `<plugin-root>` (the `agy-hud` directory in `statusLine.command`), download and extract the latest archive as above, and update both hooks, the bundle and Bun configuration. Preserve the executable bit on the shell hook and the CRLF line endings on the Windows hook.

```sh
grep -A2 '"statusLine"' ~/.gemini/antigravity-cli/settings.json
cp agy-hud/dist/agy-hud.js <plugin-root>/dist/agy-hud.js
cp agy-hud/bunfig.toml <plugin-root>/bunfig.toml
cp -p agy-hud/hooks/status-line.sh agy-hud/hooks/status-line.cmd <plugin-root>/hooks/
```

Verify with the `version` command for your current runtime. To switch runtimes, follow [Choose a runtime](#choose-a-runtime). If your config file lives inside the plugin directory, move it to `~/.config/agy-hud/config.json` before reinstalling (see [Git branch and config lookup](#git-branch-and-config-lookup)).

### Uninstall

Run `/statusline delete` inside Antigravity CLI to clear the status-line setting, then run `agy plugin uninstall agy-hud`.

## Config

Put your settings in `~/.config/agy-hud/config.json`, or `$XDG_CONFIG_HOME/agy-hud/config.json`. You can override the path with `AGY_HUD_CONFIG`. See [Git branch and config lookup](#git-branch-and-config-lookup) for the full lookup order.

| Option | Default | What it does |
| --- | --- | --- |
| `show_model` | `true` | Shows the model name, reasoning effort when available, and plan badge. |
| `show_mode` | `true` | Shows the active `Shift+Tab` agent mode. |
| `show_cwd` | `true` | Shows the current working directory name. |
| `show_git_branch` | `true` | Shows the current git branch. |
| `show_title` | `false` | Shows the conversation summary/title on the top line. |
| `title_source` | `"title"` | Sets summary source: `title`, `auto`, `first_prompt`, or `both`. |
| `title_max_columns` | `24` | Max display width (8–200 columns) for the conversation summary. |
| `title_priority` | `"low"` | `low` drops the summary first. `high` highlights it, and on narrow terminals shortens it and drops other segments before it. |
| `show_agent_state` | `true` | Shows the current agent state. |
| `show_cost` | `true` | Shows the estimated session cost on the top line. |
| `show_conversation_id` | `false` | Appends the full `conversation_id` to the end of the top or single line, only if space remains. The ID is never truncated. Use `agy -r <id>` to resume the session. If a long title leaves no room, lower `title_max_columns`. |
| `show_icons` | `true` | Shows Nerd Font icons instead of plain text. |
| `show_progress_bar` | `true` | Shows continuous progress bars for context and quota. |
| `multiline` | `true` | Uses two lines, plus an optional token line. Set to `false` for a single line. |
| `wide_layout` | `false` | In multiline mode, joins the token line to line 2 only when both fit in full. Otherwise the HUD keeps all three lines. Near the width limit, changing numbers can switch the layout between two and three lines. |
| `color` | `true` | Enables ANSI terminal colors. |
| `context_value` | `"percent"` | Sets the context readout to `percent`, `tokens`, or `both`. |
| `usage_value` | `"remaining"` | Sets the quota readout to `remaining` or `percent`. |
| `show_quota_labels` | `false` | Prefixes quota windows with short labels (`5h`, `7d`) when space permits. Single-line mode uses only spare columns for labels. Countdown rules stay unchanged. |
| `show_tokens` | `false` | Adds a line showing what the current context is made of. |
| `show_token_speed` | `false` | Shows TTFT for the latest response with output and the latest valid decode speed for that model, when available. |
| `debug` | `false` | Prints debug output; keep off in normal use. |

For field formatting, CLI version minimums, token line behavior, and Antigravity `settings.json` flags such as `stack_with_default`, see [Config field details](#config-field-details) and [CLI version history and wiring](#cli-version-history-and-wiring).

## How it works

On each redraw, `statusline` reads the JSON payload from Antigravity CLI on stdin, combines it with local config and cache files, and prints the HUD.

On CLI 1.0.8 and newer, `agy-hud` reads the official 5-hour and weekly quota fields from the payload first and shows live reset countdowns. A fresh local cache can update a lagging payload reading under the merge rules below. On CLI 1.1.x and earlier, quota refreshes query the local loopback server directly. On CLI 1.2.2 and newer the interactive CLI’s loopback server refuses requests without a CSRF token, and on Windows agy-hud does not probe it. In both cases the HUD refreshes quota in the background with `agy usage --json` (CLI 1.5.22+) or `agy -p /usage --output-format json` (older or unknown CLI). See [Quota cache](#quota-cache) for bucket and merge rules.

Background refreshes only fire when Antigravity CLI redraws the status line, never while a session is genuinely idle. The `/usage` fallback runs at most once every 60 seconds while active or just settled, and once every 5 minutes when idle, protected by a global lock and exponential backoff on failures.

`agy-hud` reads config from `~/.config/agy-hud/config.json` and writes quota cache data to `$XDG_CACHE_HOME/agy-hud/quota_cache.json`, falling back to `$HOME/.cache/agy-hud/quota_cache.json`. You can override the cache path with `AGY_HUD_QUOTA_CACHE`. Small sidecar files next to the cache track the lock, server hint, and loopback refusal state. The optional token line reads the active conversation database without saving any token data. See [Privacy and security](#privacy-and-security) for how SQLite handles the shared index.

## Privacy and security

- Rendering reads stdin, local config and cache files, local Git metadata, and the conversation database when the token line is enabled. In an Orchestrator session with the model shown, it also reads `~/.gemini/antigravity-cli/settings.json` (a regular file of at most 256 KiB) and uses only `orchestrator.planner` and `orchestrator.executor`. Each is shown only as a model family, and only when it is a plain model name, a CLI ID, or a `gemini-api://…/models/<id>` URI, of which only the ID is used. Paths, emails, other URLs and control characters are ignored.
- `agy-hud` sends requests directly only to local Antigravity loopback services. For the `/usage` fallback, the official `agy` process makes the external request using your existing sign-in. `agy-hud` never stores loopback CSRF tokens or prints tokens, cookies, raw probe replies, or `/usage` error text.
- The renderer never prints emails, session IDs, transcript paths, tokens, CSRF values, cookies, keys, or full workspace paths. It prints the conversation ID only when you turn on `show_conversation_id`, which is off by default. With it on, the ID also appears in screenshots and recordings of your terminal. Git branch detection reads `.git/HEAD` directly without running `git`.
- In default mode, when `node` is missing from `PATH`, `hooks/status-line.sh` reads only version-manager directory names, nvm aliases, and the nodenv `version` file. It writes nothing and launches only that Node binary.
- `doctor` reads local files and runs `agy plugin list --json` and, on Linux, `fc-list` for font discovery. It writes and sends nothing. Plain `doctor` abbreviates paths under your home directory to `~/…`. Other absolute paths are retained. Check both plain and JSON output for local paths before sharing.
- `show_tokens` and `show_token_speed` open `~/.gemini/antigravity-cli/conversations/<id>.db` read-only, using Bun or a Node version that honors read-only `node:sqlite`. While the CLI has the database open, its `-wal` and `-shm` files exist and a plain read-only open is used. SQLite may update the existing `-shm` shared index, including its modification time and bytes, while leaving the database and `-wal` contents unchanged. Once the CLI closes the database, about 30 seconds after a turn, SQLite opens it with `immutable=1` without changing or creating files. On Node that needs 22.15+, 23.10+ or 24+, and older supported Node versions hide the line until the next turn. If the CLI closes the database in the instant between that check and the end of a plain read, SQLite leaves the two files in place, until the CLI next uses and closes that database; no data is lost. They decode only token counts, timings and the model's name in `gen_metadata`, and never read message content. `agy-hud` saves no token data.
- When no title override is set, `first_prompt` and `both` can show the start of your first prompt by reading the first 16 KB of `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl`. With `auto`, the HUD reads the transcript and shows the first prompt only when there is no title. The default `title` leaves the transcript unopened. Summaries saved with `title set` are stored as plain text, readable only by you on macOS and Linux.
- Do not paste raw probe payloads, logs, cookies, tokens, emails, or local paths into issues or pull requests.

## CLI commands

Installing the plugin does not add `agy-hud` to `PATH`. Run the bundle with your chosen runtime, using `<plugin-root>` from `statusLine.command` (usually `~/.gemini/config/plugins/agy-hud`):

```sh
node <plugin-root>/dist/agy-hud.js statusline < statusline_payload.json  # render HUD from stdin
node <plugin-root>/dist/agy-hud.js daemon stop                           # stop resident renderers in this cache (macOS / Linux)
node <plugin-root>/dist/agy-hud.js quota refresh                         # refresh local quota cache (non-zero if unreachable)
node <plugin-root>/dist/agy-hud.js title set [--id <id>] <text>          # set this conversation's summary
node <plugin-root>/dist/agy-hud.js title get [--id <id>]                 # print the custom summary
node <plugin-root>/dist/agy-hud.js title clear [--id <id>]               # remove it and go back to title_source
node <plugin-root>/dist/agy-hud.js title list                            # list saved summaries
node <plugin-root>/dist/agy-hud.js doctor                                # read-only check + icon probe
node <plugin-root>/dist/agy-hud.js doctor --json                         # machine-readable report
node <plugin-root>/dist/agy-hud.js version                               # print bundle version
```

For Bun, replace `node` in these commands with `bun --config=<plugin-root>/bunfig.toml`.

## Development

```sh
npm ci && npm run build && npm test
```

`npm run build` bundles `src/main.ts` into `dist/agy-hud.js`. Commit the rebuilt `dist/agy-hud.js` alongside any source change so the plugin runs without a build step.

## Troubleshooting

### Icons render as boxes

The four HUD icons use Nerd Font Private Use Area codepoints: model (`U+EE9C`), plan (`U+F0A3`), git branch (`U+E725`), and folder (`U+F07C`). The reset symbol `↻` is standard Unicode (`U+21BB`). Seeing `[?] 3.8 Flash High | [?] Pro | [?] dev` next to a normal `↻` means your terminal font lacks those glyphs, not that the plugin is broken.

Run plain `doctor` with your chosen runtime as shown in [CLI commands](#cli-commands), and read the icon probe in the terminal where you run Antigravity CLI. Terminals never report which glyph they drew. If you see boxes, pick one option:

A. Turn icons off. The next redraw switches to plain text (`3.8 Flash High | Pro | dev`). If `doctor`'s `config` line names an existing file in another location, such as inside the plugin directory, edit that file so it does not shadow `~/.config`.

```sh
# macOS / Linux (merge the key if config.json already exists)
mkdir -p ~/.config/agy-hud && echo '{"show_icons": false}' > ~/.config/agy-hud/config.json
```

```powershell
# Windows PowerShell (cmd lacks mkdir -p, and PowerShell 5.1 '>' writes UTF-16)
New-Item -ItemType Directory -Force -Path "~\.config\agy-hud" | Out-Null
Set-Content -Encoding ascii -Path "~\.config\agy-hud\config.json" -Value '{"show_icons": false}'
```

B. Keep icons by completing both steps. First, install a Nerd Font, such as `brew install --cask font-hack-nerd-font` on macOS or Hack Nerd Font from <https://www.nerdfonts.com> on Windows. Second, select that font in your terminal profile: iTerm2 (Settings → Profiles → Text → Font), VS Code (`terminal.integrated.fontFamily`), Ghostty (`font-family` in `~/.config/ghostty/config`), or Windows Terminal (Settings → Profiles → Defaults → Appearance → Font face). `doctor` prints the config location for your current terminal. Installing the font without changing the terminal profile does nothing.

`doctor`'s font scan is only a heuristic. An installed Nerd Font may not be the font your terminal uses, and Ghostty, WezTerm, and kitty ship built-in Nerd Font fallback so icons can render even when the scan reports `not-found`. Over SSH, glyphs render on your local terminal, so do option B locally or option A on the remote machine.

### Node is not found

Antigravity CLI can launch the status line without loading `.zshrc` or `.bashrc`, which leaves a version-manager `node` off `PATH`. Before version 0.1.12, the status line stayed blank in that case.

Since 0.1.12, when `node` is not on `PATH`, `hooks/status-line.sh` checks common installation directories in order, skips any Node older than 18, and appends the matching directory to `PATH`. For Volta and mise, the hook uses installed binaries directly rather than shims, so it picks the highest installed version instead of a configured default. Any Node 18 or newer works the same for the core HUD.

If the hook cannot find Node, it reports an error and exits with code 127. Install Node separately to use this hook, or [choose Bun](#choose-a-runtime).

| Source | Selection |
| --- | --- |
| Volta | Highest installed version (direct binary) |
| nvm | `default` alias (including `lts/*` and partial versions like `22`), else highest installed |
| fnm | `default` alias, else highest installed |
| mise, asdf | Highest installed version (mise uses direct binary) |
| nodenv | Global `version` file, else highest installed |
| n | `$N_PREFIX/bin`, `~/n/bin`, `~/.n/bin` |
| Homebrew | `<prefix>/bin`, then keg-only formulas such as `node@22` |
| System | `~/.local/bin`, `/usr/bin`, `/snap/bin` |

Test the lookup with a minimal `PATH`:

```sh
env -i HOME="$HOME" PATH=/usr/bin:/bin <plugin-root>/hooks/status-line.sh < /dev/null; echo "exit $?"
```

Output of `agy-hud` with `exit 0` means the hook found Node. Output of `agy-hud: node not found on PATH or in a known version-manager directory` with `exit 127` means it did not. In that case, find your Node path with `command -v node` and wire the bundle directly with `/statusline /full/path/to/node <plugin-root>/dist/agy-hud.js statusline`. For Windows `node.exe`, see [Windows notes](#windows-notes).

### Status line killed with `signal: killed` on slow Node startups (macOS / Linux)

If endpoint scanning slows every program start, enable the resident renderer in the macOS/Linux hook. It keeps one Node or Bun process running, so a redraw does not start the runtime again. It needs curl with Unix sockets and standard shell utilities. `AGY_HUD_DAEMON=1 node <plugin-root>/dist/agy-hud.js doctor` lists the ones you are missing.

```text
# Node
/statusline AGY_HUD_DAEMON=1 ~/.gemini/config/plugins/agy-hud/hooks/status-line.sh
# Bun, Node not required
/statusline AGY_HUD_DAEMON=1 AGY_HUD_RUNTIME=bun ~/.gemini/config/plugins/agy-hud/hooks/status-line.sh
```

Wiring Bun directly does not avoid the scan. On one scanned Mac (M3 Pro), a redraw took a median of 551 ms with Node, 589 ms with Bun and 30 ms with the resident renderer on Node. If your HUD already renders reliably, you do not need this mode: the renderer keeps about 45 to 70 MB of memory in use between redraws, while direct wiring uses none.

With `AGY_HUD_RUNTIME=bun`, the hook looks for `bun` on `PATH`, then in `$BUN_INSTALL/bin`, `~/.bun/bin` and the Homebrew directories. It exits with code 127 if there is none.

The hook gives the daemon about 1.5 seconds including input, then starts the runtime directly. A slow start can finish in the background. Further starts are limited to one per minute while it is unavailable. Missing tools or an overly long socket path also select the direct start.

The renderer spends less time than a direct start on refreshing quota when a turn ends. If the refresh is slow, that frame shows the previous quota and the next redraw shows the new one.

Each plugin root and rendering environment gets a private socket in `$XDG_CACHE_HOME/agy-hud/d` (default `~/.cache/agy-hud/d`). A renderer exits after 30 minutes idle or a bundle change. Run `node <plugin-root>/dist/agy-hud.js daemon stop` to stop all responsive renderers in that cache. The next enabled redraw starts one again. Remove `AGY_HUD_DAEMON=1` to disable it.

### HUD does not appear or still shows the old version

Run `grep -A2 '"statusLine"' ~/.gemini/antigravity-cli/settings.json`. The `statusLine.command` field points either to `<plugin-root>/hooks/status-line.sh` (`.cmd` on Windows) or runs `<plugin-root>/dist/agy-hud.js statusline` with Node or Bun, where `<plugin-root>` is the `agy-hud` directory.

- If `"enabled": false` is set because `/statusline off` was run, run `/statusline enable` inside the CLI.
- If `doctor` reports `statuslineRunsInstalled: false`, `statusLine.command` points to a different copy. Use `installedPlugin.path` when following [Choose a runtime](#choose-a-runtime), or update the active copy as shown in [Upgrade](#upgrade).
- If `doctor` passes but the HUD stays blank with the Node hook, check [Node is not found](#node-is-not-found). If you use Bun, verify the three absolute paths in [Choose a runtime](#choose-a-runtime).

### Install from local path

Never pass a git clone directly to `agy plugin install`. It copies `.git/`, `src/`, and `test/`, and aborts on `.git/fsmonitor--daemon.ipc` when git fsmonitor is enabled. Stage the release file set first, validate and install it, then run `/statusline`:

```sh
npm ci && npm run build && npm test
stage=$(mktemp -d)/agy-hud
mkdir -p "$stage/hooks" "$stage/dist" "$stage/docs"
cp plugin.json config.example.json bunfig.toml README.md README.zh-CN.md LICENSE THIRD_PARTY_NOTICES.md SECURITY.md CONTRIBUTING.md CHANGELOG.md "$stage/"
cp hooks/status-line.sh hooks/status-line.cmd "$stage/hooks/"
cp dist/agy-hud.js "$stage/dist/"
cp docs/hud-preview.png "$stage/docs/"
agy plugin validate "$stage" && agy plugin install "$stage"
```

### Expected release install shape

GitHub releases publish a single platform-independent plugin archive, `agy-hud.tar.gz`, rather than an npm package. It contains `plugin.json`, `hooks/status-line.sh`, `hooks/status-line.cmd`, `dist/agy-hud.js`, `bunfig.toml`, `config.example.json`, `README.md`, `README.zh-CN.md`, `LICENSE`, `THIRD_PARTY_NOTICES.md`, and supporting docs. Runtime dependencies are bundled inside `dist/agy-hud.js`.

### Doctor JSON reference

`doctor --json` outputs `version`, `homedir`, `nodeVersion`, `nodeOk`, `platform`, `statuslineCommand`, `statuslineEnabled`, `statuslineWired`, `configPath`, `suggestedConfigPath`, `userConfigPath`, `configInPluginDir`, `showIcons`, `terminal`, `remoteSession`, `nerdFont`, `nerdFontMatches`, `installedPlugin` (`{ version, path, enabled }`), `installedPluginStatus`, and `statuslineRunsInstalled`. When run with Bun it also includes `bunVersion`. With `AGY_HUD_DAEMON=1` in its environment or in the status-line command it also includes `daemonMissing`.

| Field / value | Action |
| --- | --- |
| `nodeOk: false` | When using Node, a version below 18 cannot run the HUD. This field describes the runtime running `doctor`. If the Node hook still shows a blank HUD, check [Node is not found](#node-is-not-found). |
| `bunVersion` | Bun is running `doctor`. 1.4+ is recommended; on an older one, tell the user that the token line is omitted. `nodeVersion` then reports Bun's Node compatibility version. |
| `nodeVersion` | When using Node, the token line needs 22.13+ or 23.4+. Below that, tell the user only the token line is omitted. The line also stays hidden until the first model response. |
| `statuslineWired: false` | If `statuslineEnabled` is `false`, tell the user to run `/statusline enable`. Otherwise follow [Choose a runtime](#choose-a-runtime). If another tool owns an enabled `statuslineCommand`, report it instead of overwriting. |
| `showIcons` | Confirms the active icon setting. |
| `configInPluginDir: true` | CLI 1.1.28+ deletes configs inside the plugin directory during `agy plugin install`. Ask to merge the file into `userConfigPath` and remove the plugin-directory copy so it stops shadowing. |
| `statuslineRunsInstalled: false` | The status line runs a copy other than `installedPlugin.path`. Rewire using `installedPlugin.path` and the chosen runtime. A `null` value means the status line is unwired or `installedPluginStatus` is not `found` (it is `unknown` before CLI 1.3.4). |
| `daemonMissing` | Commands the resident renderer needs and `PATH` lacks. If the list is not empty, the hook runs Node directly on every redraw. |
| `nerdFont` | Hint only, never a decision. Do not disable icons or suggest installing fonts from this field alone; rely on the user's answer or plain `doctor`'s probe. |

### Quota cache

Buckets marked `disabled` are hidden. When the CLI reports `remaining_amount` without a finite fraction, the HUD displays it as `12.5 left`, without a progress bar, with at most two decimals and `M`, `B` or `T` from a million on. Where only one window fits, exhausted windows take priority, with ties keeping the original order.

#### Bucket selection

On CLI 1.0.8 and newer, official `quota` fields in the payload provide live `reset_in_seconds` countdowns for both 5-hour and weekly windows. Loopback caches use local clock `resetTime` values instead. When no quota data is available, the quota segment is omitted.

Gemini models read Gemini buckets, while Claude and GPT-OSS models read third-party buckets. `Orchestrator (X)` plans with Gemini 4 X and executes on Gemini 4 Hydrogen, so it reads Gemini buckets even when the planner is Argon. This was verified on Ultra CLI 1.5.14; on plans with a separate Argon weekly limit, the planner's share is not shown separately.

Current Pro and Ultra plans on CLI 1.5.15 fold Gemini 4 Argon into the shared Gemini buckets. The legacy `gemini-argon-wtu-weekly` bucket from Pro on CLI 1.4.x stays supported when the payload carries it, or when the payload carries no Gemini quota. A payload that contains Gemini buckets without Argon takes precedence over an older `/usage` cache.

When an official payload bucket looks untouched while a fresh active-model cache shows consumption, the fresh cache wins.

#### Loopback refresh and `/usage` fallback

On CLI 1.1.x and earlier, settling from active work to `idle` can trigger a loopback `quota refresh` before the status line is drawn. The refresh tries the `agy` loopback server first and then legacy `language_server --csrf_token`, with a 1.5-second cap per request. Discovery runs `ps` and `lsof` asynchronously, with a 1-second limit per command. If the refresh reaches the 2-second redraw limit, it is cancelled and the status line renders from the existing cache. Missing, stale, or all-`100% left` caches also trigger debounced background refreshes on new conversations or state changes.

Since 0.1.9, `quota_cache.json.server.json` (or `<AGY_HUD_QUOTA_CACHE>.server.json`) stores the loopback server's PID, port, process start time, executable path, and timestamp for 5 minutes. Targeted `ps` checks verify the hint before reuse, avoiding full process scans and `lsof`. Failed or malformed replies fall back to discovery, and legacy CSRF servers are never cached.

From CLI 1.2.2 on, the interactive CLI’s loopback endpoint returns `401 missing CSRF token`. An `agy acp` process started by an editor or another host can answer without a token and may belong to another account. `agy-hud` skips it and uses `/usage` when the interactive endpoint refuses the probe. On Windows, `agy-hud` goes straight to `/usage` because loopback discovery requires `ps` and `lsof`. [CodexBar](https://github.com/steipete/CodexBar/pull/3685) identified the 1.2.2+ boundary, and this project verified the refusal on 1.2.11, 1.2.14, 1.2.16, 1.3.5, 1.4.5, 1.5.1, and 1.5.14. `/usage` output and rendering are verified through 1.5.21.

`agy-hud` also falls back to `/usage` if `lsof` times out, is killed, or fails to start for every candidate. A normal `lsof` exit with no listening ports still counts as no ports. After 30 minutes, the next scheduled background `/usage` refresh for that version tries loopback first.

Because the payload lags during turns and idle gaps (measured 25 minutes stale on 1.2.11), refusals and discovery failures are recorded in `quota_cache.json.auth-rejected.d/` (or `<AGY_HUD_QUOTA_CACHE>.auth-rejected.d/`), with one file per CLI version. `agy-hud` can still read the old `quota_cache.json.auth-rejected.json` file (or `<AGY_HUD_QUOTA_CACHE>.auth-rejected.json`). A new CLI version tries loopback when a refresh is due. These records apply only to payloads that identify a CLI version. A manual `quota refresh` always tries loopback first and clears all refusal records when that probe succeeds.

Each background quota refresh that needs the CLI checks `agy --version` on PATH (2-second timeout). The binary may be newer than the open session. CLI 1.5.22+ uses [`agy usage --json`](https://antigravity.google/docs/cli/commands/usage/) without starting a conversation. Older or unrecognized versions use `agy -p /usage --output-format json`. Only one quota command runs per refresh, even on failure. Runs are paced to 60 seconds while active or just settled and 5 minutes when idle, coordinated by an owner-tagged global lock that another run can take over after 2 minutes. Failure backoff doubles from 60 seconds up to 10 minutes. First probes and subsequent fallbacks share the lock. The owner renews it before the CLI query. A displaced background process cannot publish its quota result.

The `/usage` child sets `AGY_HUD_NESTED=1` so nested status-line renders on CLI 1.2.2 through 1.4.6 exit without starting Node or printing anything. CLI 1.4.7 and newer stopped invoking custom status lines in `-p` mode. The child also sets `AGY_CLI_DISABLE_AUTO_UPDATE=true` to skip `agy`'s 15-minute update check so `agy --bg-updater` does not flash a terminal window on Windows. Normal `agy` sessions and `agy update` are unaffected.

#### Cache paths and upgrade fallback

By default, caches live at `$XDG_CACHE_HOME/agy-hud/quota_cache.json`, or `$HOME/.cache/agy-hud/quota_cache.json` when `XDG_CACHE_HOME` is unset. Setting `AGY_HUD_QUOTA_CACHE` overrides the path exclusively.

When upgrading from pre-0.1.8 versions, `agy-hud` reads the legacy cache at `$HOME/.gemini/antigravity-cli/scratch/agy-hud/quota_cache.json` (a path abandoned in CLI 1.1.0) until the first refresh writes the new location. The old file stays in place for downgrades. If the new cache file is corrupt, `agy-hud` falls back to the old file and forces a refresh.

#### Payload and `/usage` cache merge rules

The HUD can show a reading without `reset_time` directly from the current session. Quota queries keep these readings for the manual `quota refresh` summary and refresh pacing. Because accounts share the cache, the HUD ignores undated cached readings even when the session supplies no quota. After switching accounts, check `/usage` to confirm the balance.

These percentage rules apply independently to the 5-hour and weekly windows:

- An expired positive `reset_time` is ignored on the cache side. On the payload side, it yields to a live cache. For an untouched sentinel cache, that replacement happens only when the cache's query-start `timestamp` falls between the ended window's `reset_time` and now. If no valid replacement exists, the expired window disappears and any live sibling stays visible.
- Untouched cached buckets at `100%` carrying Unix epoch 0 (`1970-01-01T00:00:00Z`, CLI 1.5.15+) or Go zero time (`0001-01-01T00:00:00Z`) stay live at `100%` without a countdown. Consumed buckets carrying only a sentinel timestamp are dropped on the cache side and yield to a live cache on the payload side.
- When both windows are live and below `100%`, the session wins if the two positive `reset_time` values differ by more than 60 seconds in either direction. The shared cache has no account identifier, so similar reset times can still mix readings across accounts.
- Otherwise, the HUD treats both live readings as belonging to the same window and the lower remaining fraction wins. Because untouched `reset_time` floats or sits at epoch 0, a post-reset `100%` reading does not override a lower live reading until the old window expires or the cache refreshes.

A payload bucket marked `disabled` stays hidden even when the cache has a reading. A cached disabled bucket cannot override a live payload reading. For two live absolute amounts, the lower amount wins unless the two positive reset times differ by more than 60 seconds or the payload has a reset time or live countdown and the cache has only a sentinel reset. When one live reading is an amount and the other a percentage, the payload wins. An expired payload window can yield to a live cache, subject to the timestamp check above for sentinel resets.

Loopback cache JSON shape:

```json
{ "timestamp": "2026-05-19T12:00:00Z", "plan_name": "Pro",
  "models": { "Gemini 3.5 Flash (Medium)": { "remainingFraction": 0.2, "resetTime": "2026-05-19T12:44:00Z" } } }
```

`/usage` cache JSON shape:

```json
{ "timestamp": "2026-09-25T14:20:28Z", "source": "usage", "models": {},
  "quota": { "gemini-5h": { "remaining_fraction": 0.867, "reset_time": "2026-09-25T14:51:03Z" },
             "gemini-weekly": { "remaining_fraction": 0.853, "reset_time": "2026-09-30T06:16:21Z" } } }
```

### Windows notes

- Antigravity CLI must run status lines through `cmd.exe` rather than `sh -c`. This was fixed in [antigravity-cli#344](https://github.com/google-antigravity/antigravity-cli/issues/344) (closed 2026-07-11), making 1.1.2 the likely first supported release.
- Never put quotes in a `/statusline` command on Windows. Older CLI versions escape them to `\"`, which `cmd.exe` rejects until the CLI disables the status line ([tightship#89](https://github.com/ATNexusLab/tightship/issues/89)). The CLI changelog lists a fix for quoted commands in 1.6.2, but we have not verified it on Windows. Unquoted commands work on every version. When paths contain spaces, such as `C:\Users\Jane Doe`, `%USERPROFILE%`, or `C:\Program Files\nodejs\node.exe`, convert them to unquoted 8.3 short paths in `cmd.exe` with `for %I in ("C:\Users\Jane Doe") do @echo %~sI`. The volume must have 8.3 names enabled, otherwise the command prints the long path unchanged.
- `hooks/status-line.cmd` does not search version managers. It runs the first Node 18+ `node.exe` on `PATH`, skipping bare `node.cmd` shims and the workspace directory unless `PATH` includes `.` or a relative entry. If none is found, it prints `agy-hud: node not found on PATH` and exits 127. To wire Node directly, run `/statusline <path-to-node.exe> <plugin-root>\dist\agy-hud.js statusline`. Find the path in PowerShell with `(Get-Command node.exe).Source`. In `cmd.exe`, `where node` checks the current directory first, so run it only from a trusted folder.
- `doctor` compares paths as plain text, so an 8.3 short path looks different from `installedPlugin.path`. Timed-out or over-cap `/usage` runs stop with `taskkill /T`, which stops child helpers while `agy` is running but cannot reach helpers orphaned after `agy` exits.
- CI runs on Linux only. The contributed hook was hand-verified on Windows 11 with CLI 1.4.4. Later Windows changes (`/usage` routing, process spawning and cleanup, `doctor` Windows paths, and hook hardening) are covered by Linux and macOS tests only, and the token line has not been run on Windows.

### Limitations

- Quota fields require a running Antigravity instance or a compatible cache. If Antigravity is stopped or `GetUserStatus` changes, quota is omitted.
- On CLI 1.2.2 through 1.4.6, background `agy -p /usage` invokes custom status lines. Both hooks drain stdin and exit without starting Node, so if an older CLI holds the pipe open ([antigravity-cli#698](https://github.com/google-antigravity/antigravity-cli/issues/698)), the hook waits until the CLI terminates it. Print mode never shows a status line.
- The token line decodes an undocumented internal format in the CLI's conversation database, verified against transcripts on CLI 1.5.17 and 1.5.20. Format changes in a CLI update can hide the line or produce wrong numbers until `agy-hud` updates. CLI 1.5.17 on macOS reports a nonexistent `transcript_path` under `~/.gemini/antigravity/`, which is one reason `agy-hud` locates the database by conversation ID instead. The token line has not been tested on Windows.

### Details

#### CLI version history and wiring

- Install, wiring, rendering, and `/usage` fallback are verified through Antigravity CLI 1.5.21. Loopback probing is verified through 1.1.26, and the interactive endpoint refuses it from 1.2.2 on. The background `agy usage --json` query was also verified with CLI 1.5.31 and Bun 1.4.0 on macOS. On macOS with CLI 1.6.4, we checked the background `agy usage --json` refresh and the token line’s database reads.
- `agy-hud` 0.1.8 and newer wire the HUD through `/statusline` and drop the legacy `components` hook, which CLI 1.1.x ignores. On CLI 1.0.x, stay on `agy-hud` 0.1.7 or update the CLI.
- If your HUD disappeared after updating CLI to 1.1.x because no install hook wrote `statusLine.command`, install the latest archive and run `/statusline` once.
- On CLI 1.3.4 and newer, `doctor` compares `statusLine.command` against the `agy plugin install` copy and warns when they differ.
- Custom status lines replace the built-in bar by default. Add `"stack_with_default": true` under `statusLine` in `~/.gemini/antigravity-cli/settings.json` to stack below it. Use `/statusline off` (which sets `"enabled": false`) and `/statusline enable` to pause and resume the HUD.

#### Stdin timing and layout width

- `statusline` starts rendering as soon as stdin holds a complete JSON object, without waiting for EOF, and gives up after 1 second. Antigravity CLI can hold the pipe open ([antigravity-cli#698](https://github.com/google-antigravity/antigravity-cli/issues/698)) and kills slow status lines.
- Narrow terminals drop segments in a fixed order: conversation title first, then cost, then remaining details. With `title_priority: "high"` the cost goes first, and the folder, branch and state can make room for the title in multiline mode, as can the token counts, speed and context bar on the single line. The title segment can shrink to 12 columns, or keep its original displayed width if shorter. If even that width cannot fit, the title is omitted. Context and Usage are never dropped for it.
- CJK characters, emoji, and combining marks are measured in terminal columns without splitting grapheme clusters. Emoji appearance still depends on your terminal and font.

#### Git branch and config lookup

- `show_git_branch` reads the workspace or worktree `.git/HEAD` first, then falls back to the payload's VCS branch. Set `AGY_HUD_GIT_BRANCH` to override the branch when Antigravity omits it and the hook cannot read the workspace.
- Config lookup checks these locations in order, using the first existing file: `AGY_HUD_CONFIG`, `config.json` next to `dist/agy-hud.js` or in the plugin root, `$XDG_CONFIG_HOME/agy-hud/config.json`, and `$HOME/.config/agy-hud/config.json`.
- Avoid putting `config.json` inside the plugin directory. On CLI 1.1.28 and newer, `agy plugin install` replaces the plugin directory and deletes any config file inside it, and `doctor` warns when it finds one. Move any existing plugin-directory config to `~/.config/agy-hud/config.json` before reinstalling. Quota caches live outside the plugin directory and need no action.

#### Config field details

- `show_model` prints the model name and plan badge: `Pro`, `Ultra`, `Free`, `Google AI` prefixes, or `Plan ?` when unknown.
- `show_mode` requires CLI 1.3.5+ and appears between model and folder: `Plan` in cyan, `Accept Edits` in yellow, and `Auto` in orange. `default` is hidden. Since CLI 1.5.7, sessions with Auto available start in `auto`, so `Auto` stays visible until you switch to `default`.
- `show_title` places the conversation summary between branch and agent state, stripped to one plain line and capped at `title_max_columns`. The first of these that is set is shown:
  1. the `AGY_HUD_TITLE` environment variable of the terminal `agy` runs in;
  2. the summary saved for the conversation with `title set`, one text file per conversation in `~/.config/agy-hud/titles` (`$XDG_CONFIG_HOME/agy-hud/titles`, or the directory in `AGY_HUD_TITLES_DIR`);
  3. what `title_source` selects: `title`, the CLI 1.1.27+ `conversation_title`; `first_prompt`, your first prompt, or the title when there is none; `auto`, the title, or your first prompt until there is one; `both`, `title · first prompt`. The combined text is capped at `title_max_columns`, so a long title can hide the first prompt entirely.
- `title set`, `get` and `clear` act on the conversation given with `--id` (`agy conversations list` shows the IDs). Without it they use `ANTIGRAVITY_CONVERSATION_ID`, which `agy` sets for the commands the agent runs, so you can ask the agent to run `title set <text>` for the conversation you are in. Commands you type yourself, including `!` ones, do not get that variable and need `--id`. The terminal sandbox (`agy --sandbox`) refuses the write to `~/.config`, and the command then fails and saves nothing (measured on CLI 1.5.21, macOS).
- `show_agent_state` renders `agent_state` as `Idle`, `Working`, `Tool`, `Reviewing`, `Thinking`, `Initializing`, `Auth`, or red `Error`.
- `show_cost` reads CLI 1.1.21+ `cost.total_usd` and places it at the end of the top or single line, before the conversation ID if that is shown. Estimated values carry a tilde like `~$0.02`, zero renders as `$0.00`, and values below `$0.001` render as `<$0.001`. Missing, negative, or non-finite values are hidden. It does not add `subagent_usd`, does not compute subscription charges, and is not an invoice.
- On [CLI 1.5.30+](https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.30) the context bar and percentage follow `used_percentage` relative to the active auto-compaction ceiling. In `50% (400k/1M raw)`, 1M is the model capacity, not the compaction ceiling. Older sessions or missing or invalid percentages fall back to `total_input_tokens / context_window_size` when available. Dual-window quota shows both reset durations separately, for example `Usage ████████░░ 82% (↻ 1h 52m) |  █░░░░░░░░░ 13% (↻ 4d 21h)`. With 400k used, 1M raw capacity and an 800k ceiling, a 1.5.30 session shows 50% and an older session shows 40%.
- `show_tokens` and `show_token_speed` work on Bun 1.4+ and on Node 22.13+ or 23.4+ through `node:sqlite`. Older versions of either omit only this line. On Node, showing it while the session is idle needs 22.15+, 23.10+ or 24+. Example output is `Tokens 100k [in 83k (96% cached) · out 17k]` followed by `TTFT 3.9s │ 104 tok/s`. The total is the context after the latest response. `out` is the part the model generated since the last compaction, and `in` is everything else, such as your messages, files and tool results. The percentage is the cache hit rate of the last request, meaning how much of the input it sent was read from the prompt cache (green at 70% or higher, yellow at 30% or higher). With an Orchestrator model the rate and the total jump when it switches between planner and executor, because each model has its own cache and prompt; the line then starts with the model that answered, such as `Hydrogen High │ Tokens …`, where the terminal is wide enough. When `orchestrator.planner` and `orchestrator.executor` are both set in `~/.gemini/antigravity-cli/settings.json` and name different model families, the role comes first: `↳ Plan · Neon High` when the answering model has the planner's family, `↳ Exec · Hydrogen High` when it has the executor's. Effort is not compared, so a `Gemini 4 Neon (Low)` planner matches a `Neon High` answer, and a display name, a CLI ID such as `gemini-4-neon-low` and a `gemini-api://…/models/<id>` URI of one model match each other. A name without a version, such as `Gemini Neon` in CLI 1.6, matches `Gemini 4 Neon`. The role is left out when either setting is missing or is not a plain model name, when both have the same family, or when the answering model matches neither or both. The HUD reads only that file, so settings given to one session with `agy --settings` are not visible to it. The file may contain comments and trailing commas, as the CLI allows. The HUD judges by the file's current content on every redraw: if you change the planner or executor while a session is open and the CLI does not apply the new settings to that session, the role can be wrong until you reopen the session. Counts do not add up across requests. The split is worked out from the size of each request, so after a rewind or a mild compaction `out` can read high. The total can be lower than the Context segment, which uses the CLI's own count. Speed is the decode speed: output tokens (including thinking) divided by the generation time plus 1 second, without TTFT or tool runs. The extra second stands in for the first streamed chunk, which brings a batch of tokens whose time the generation time does not include. A reply generated in under 0.5 seconds is too short to time, so it shows the latest timed speed of the same model in this conversation, or none. Speed sits last so width changes do not shift other segments. A narrow terminal first drops the model name after the role, keeping `↳ Exec │ Tokens …`, then the role, then the Orchestrator model, then shortens the counts to `Tokens 100k (96% hit)`, then drops TTFT, then speed. Single-line mode uses that short form with the speed and no TTFT, and drops the speed before the counts. Both options appear after the first model response and read `~/.gemini/antigravity-cli/conversations/<conversation_id>.db` without saving token data. SQLite can update the existing shared index as described in [Privacy and security](#privacy-and-security).
