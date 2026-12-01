---
name: hud-summary
description: >-
  Set, update, auto-summarize, inspect, or clear the agy-hud status-line
  conversation summary directly from chat. Use when the user asks to rename or
  customize the HUD summary/title for the current conversation, summarize the
  current conversation into the HUD, list custom HUD summaries, or clear a
  custom HUD summary (e.g., /hud-summary, "把 HUD 摘要改成 ...", "总结当前对话更新到 HUD",
  "set hud summary", "clear hud summary").
---

# HUD Conversation Summary (`agy-hud`)

Update or inspect the per-conversation custom summary displayed in the `agy-hud`
status line directly from inside an Antigravity CLI conversation.

## How It Works

`agy-hud` reads per-conversation custom overrides from the first resolved path:

- `$AGY_HUD_TITLES` (if set)
- `$XDG_CONFIG_HOME/agy-hud/titles.json` (when `XDG_CONFIG_HOME` is an absolute path)
- `~/.config/agy-hud/titles.json` (default)

The file is a flat JSON object mapping each `conversation_id` to its custom
one-line summary string:

```json
{
  "<conversation_id>": "Fix OAuth callback timeout"
}
```

Custom entries take precedence over `title_source` (`conversation_title` and
`first_prompt`) as long as `"show_title": true` is enabled in
`~/.config/agy-hud/config.json`.

## Workflow

1. **Identify the target `conversation_id`**:
   - Read the exact `Conversation ID` of the current chat from
     `<user_information>` unless the user explicitly provides another ID.
   - This guarantees multi-window / parallel sessions always update the right
     window.

2. **Resolve the `titles.json` path and perform the requested action**:
   - **Set custom summary** (user gives text, e.g., `/hud-summary Fix login` or
     "把 HUD 摘要改成 排查登录超时"):
     - Sanitize the text to a single plain line (collapse whitespace, strip
       newlines and control characters).
     - Read `~/.config/agy-hud/titles.json` (or `$AGY_HUD_TITLES` /
       `$XDG_CONFIG_HOME/agy-hud/titles.json`) if it exists (otherwise start from
       `{}`), set `titles[conversationId] = "<summary>"`, and write the updated
       JSON back using file read/write tools so it works smoothly inside the
       terminal sandbox without extra approval prompts.
     - Fallback CLI command:
       `node ~/.gemini/config/plugins/agy-hud/dist/agy-hud.js title set --id <conversation_id> "<summary>"`
   - **Auto-summarize current conversation** (user asks to summarize the
     current conversation into the HUD, or invokes `/hud-summary` with no text):
     - Condense the current conversation's main goal into a crisp single-line
       phrase (~10–20 CJK characters or 4–8 English words, matching the user's
       language) and save it using the step above.
   - **Clear custom summary** (user asks to clear/reset the custom summary, e.g.,
     `/hud-summary clear` or "清除自定义摘要"):
     - Read `titles.json`, delete the `conversationId` key if present, and write
       the updated JSON back. The HUD will immediately revert to `title_source`
       (`first_prompt` or `conversation_title`).
   - **Inspect / list** (user asks to check current summary or list all custom
     summaries):
     - Read `titles.json` and display the override for the current
       `conversation_id` (or all saved entries if asked to list).

3. **Verify `show_title` is enabled**:
   - Check `~/.config/agy-hud/config.json` (or `$XDG_CONFIG_HOME/agy-hud/config.json`).
   - If `"show_title"` is not `true`, inform the user and offer to enable
     `"show_title": true` so the summary renders on the next HUD redraw.

4. **Confirm concisely**:
   - Reply with the saved summary (or cleared status). The HUD updates on the
     next redraw without restarting `agy`.
