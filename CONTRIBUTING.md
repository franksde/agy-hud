# Contributing

Thanks for helping improve `agy-hud`.

Before opening a pull request:

- Run `npm ci` if dependencies are not installed.
- Run `npm run build`.
- Run `npm test`.
- Commit `dist/agy-hud.js` when TypeScript source changes.
- Do not commit local config, cache files, logs, probe outputs, secrets, or agent scratch directories.
- Keep status-line rendering fast; `statusline` reads stdin, local config and cache files, and cheap local Git metadata. The optional token line also reads the conversation database.
- Keep direct quota requests confined to local Antigravity loopback services. Where loopback is refused, the official `agy -p /usage` process handles external requests. Write only sanitized quota cache data.
