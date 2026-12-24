import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defaultConfig, loadFromPaths, parseConfig, parseJsonc } from "../src/config";

test("default config matches open-source defaults", () => {
  const got = defaultConfig();
  assert.equal(got.showModel, true);
  assert.equal(got.showProgressBar, true);
  assert.equal(got.multiline, true);
  assert.equal(got.color, true);
  assert.equal(got.showGitBranch, true);
  assert.equal(got.showCWD, true);
  assert.equal(got.showAgentState, true);
  assert.equal(got.showCost, true);
  assert.equal(got.showIcons, true);
  assert.equal(got.debug, false);
  assert.equal(got.contextValue, "percent");
  assert.equal(got.usageValue, "remaining");
});

test("load merges partial overrides", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const configPath = path.join(dir, "config.json");
  fs.writeFileSync(configPath, `{"color":false,"multiline":false,"debug":true,"show_agent_state":false,"show_icons":false,"context_value":"both","usage_value":"percent"}`);

  const got = loadFromPaths([configPath]);

  assert.equal(got.color, false);
  assert.equal(got.multiline, false);
  assert.equal(got.debug, true);
  assert.equal(got.showAgentState, false);
  assert.equal(got.showIcons, false);
  assert.equal(got.contextValue, "both");
  assert.equal(got.usageValue, "percent");
  assert.equal(got.showModel, true);
  assert.equal(got.showProgressBar, true);
  assert.equal(got.showGitBranch, true);
  assert.equal(got.showCWD, true);
});

test("load falls back on invalid JSON", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const configPath = path.join(dir, "config.json");
  fs.writeFileSync(configPath, "not json");

  assert.deepEqual(loadFromPaths([configPath]), defaultConfig());
});

test("show_cost false is honored from config JSON", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const configPath = path.join(dir, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({ show_cost: false }));
  assert.equal(loadFromPaths([configPath]).showCost, false);
});

test("load uses first existing path", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const first = path.join(dir, "missing.json");
  const second = path.join(dir, "config.json");
  fs.writeFileSync(second, `{"show_cwd":false}`);

  assert.equal(loadFromPaths([first, second]).showCWD, false);
});

test("show_title is off by default and honored from config JSON", () => {
  assert.equal(defaultConfig().showTitle, false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const configPath = path.join(dir, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({ show_title: true }));
  assert.equal(loadFromPaths([configPath]).showTitle, true);
});

test("show_mode is on by default and honored from config JSON", () => {
  assert.equal(defaultConfig().showMode, true);
  assert.equal(parseConfig(JSON.stringify({ show_mode: false })).showMode, false);
});

test("token metrics options default to off and honor boolean overrides", () => {
  const defaults = defaultConfig();
  assert.equal(defaults.showTokens, false);
  assert.equal(defaults.showTokenSpeed, false);

  const enabled = parseConfig(JSON.stringify({
    show_tokens: true,
    show_token_speed: true
  }));
  assert.equal(enabled.showTokens, true);
  assert.equal(enabled.showTokenSpeed, true);

  const partial = parseConfig(JSON.stringify({
    show_tokens: true,
    show_token_speed: "yes"
  }));
  assert.equal(partial.showTokens, true);
  assert.equal(partial.showTokenSpeed, false);
});

test("show_quota_labels defaults to off and honors boolean overrides", () => {
  assert.equal(defaultConfig().showQuotaLabels, false);
  assert.equal(parseConfig(JSON.stringify({ show_quota_labels: true })).showQuotaLabels, true);
  assert.equal(parseConfig(JSON.stringify({ show_quota_labels: "yes" })).showQuotaLabels, false);
});

test("wide_layout defaults to off and honors boolean overrides", () => {
  assert.equal(defaultConfig().wideLayout, false);
  assert.equal(parseConfig(JSON.stringify({ wide_layout: true })).wideLayout, true);
  assert.equal(parseConfig(JSON.stringify({ wide_layout: "yes" })).wideLayout, false);
});

test("show_conversation_id defaults to off and honors boolean overrides", () => {
  assert.equal(defaultConfig().showConversationId, false);
  assert.equal(parseConfig(JSON.stringify({ show_conversation_id: true })).showConversationId, true);
  assert.equal(parseConfig(JSON.stringify({ show_conversation_id: "yes" })).showConversationId, false);
});

// Notepad and Windows PowerShell's Set-Content -Encoding utf8 write a UTF-8 BOM. JSON.parse rejects
// it, which used to drop the whole file silently and render with the defaults.
test("a config file that starts with a UTF-8 byte order mark is still read", () => {
  assert.equal(parseConfig("\uFEFF" + JSON.stringify({ show_icons: false })).showIcons, false);
});

// The CLI reads its settings.json as JSON with comments and trailing commas (hujson), so users can
// write them. Only text outside strings is a comment or a trailing comma.
test("parseJsonc accepts comments and trailing commas, and leaves strings alone", () => {
  const uri = "gemini-api://host/models/gemini-4-hydrogen-low";
  const text = [
    "\uFEFF// leading line comment",
    "{",
    "  /* block",
    "     comment */ \"orchestrator\": {",
    `    "executor": "${uri}", // after a value`,
    "    \"planner\": \"Gemini 4 Neon (Low)\",",
    "    \"note\": \"a /* not */ b // not ,} ,] \\\"q\\\" \\\\\",",
    "    \"list\": [1, 2, /* c */ ],",
    "  },",
    "}",
    ""
  ].join("\n");
  assert.deepEqual(parseJsonc(text), {
    orchestrator: {
      executor: uri,
      planner: "Gemini 4 Neon (Low)",
      note: 'a /* not */ b // not ,} ,] "q" \\',
      list: [1, 2]
    }
  });
  // Plain JSON goes through unchanged, comment-like text in strings included.
  assert.deepEqual(parseJsonc(JSON.stringify({ a: "x//y/*z*/,}" })), { a: "x//y/*z*/,}" });
  assert.deepEqual(parseJsonc("[1,\n\t]"), [1]);
  // Still not JSON after the cleanup: it throws, and the caller treats it as no setting.
  for (const bad of ["{\"a\": 1 /* unterminated", "{\"a\": }", "{,}", "[1,,]", "{\"a\": \"open}", "/ {}", "{\"a\": 1} // ok\n x"]) {
    assert.throws(() => parseJsonc(bad), bad);
  }
});
