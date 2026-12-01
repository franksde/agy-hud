import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { strip, visibleLen } from "../src/ansi";
import { defaultConfig, parseConfig } from "../src/config";
import { renderStatusline, runCli } from "../src/main";
import { Payload, render } from "../src/statusline";
import {
  clearCustomTitle,
  extractUserRequest,
  getCustomTitle,
  listCustomTitles,
  readFirstUserPrompt,
  resolveTitle,
  sanitizeTitleText,
  setCustomTitle,
  titlesFilePath
} from "../src/summary";

function mkTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-summary-"));
}

test("extractUserRequest extracts <USER_REQUEST>, strips metadata, and compacts URLs", () => {
  const raw =
    "<USER_REQUEST>\n帮我给 agy 安装这个 https://github.com/franksde/agy-hud\n</USER_REQUEST>\n" +
    "<ADDITIONAL_METADATA>\nThe current local time is: 2026-12-01\n</ADDITIONAL_METADATA>";
  assert.equal(extractUserRequest(raw), "帮我给 agy 安装这个 github.com/franksde/agy-hud");

  const plain = "Check https://www.example.com/docs\n<ADDITIONAL_METADATA>ignored</ADDITIONAL_METADATA>";
  assert.equal(extractUserRequest(plain), "Check example.com/docs");
});

test("readFirstUserPrompt reads the first USER_INPUT from transcript.jsonl", () => {
  const brainDir = mkTempDir();
  const convId = "conv-abc-123";
  const logsDir = path.join(brainDir, convId, ".system_generated", "logs");
  fs.mkdirSync(logsDir, { recursive: true });
  fs.writeFileSync(
    path.join(logsDir, "transcript.jsonl"),
    [
      JSON.stringify({ step_index: 0, type: "SYSTEM", content: "ignored" }),
      JSON.stringify({
        step_index: 1,
        type: "USER_INPUT",
        content: "<USER_REQUEST>\nFix login timeout on Safari\n</USER_REQUEST>"
      }),
      JSON.stringify({
        step_index: 2,
        type: "USER_INPUT",
        content: "<USER_REQUEST>\nFollow-up question\n</USER_REQUEST>"
      })
    ].join("\n")
  );

  assert.equal(readFirstUserPrompt(convId, { brainDir }), "Fix login timeout on Safari");
  assert.equal(readFirstUserPrompt("missing-id", { brainDir }), "");
  assert.equal(readFirstUserPrompt("../escape", { brainDir }), "");
});

test("readFirstUserPrompt extracts prefix when first prompt exceeds the read buffer", () => {
  const brainDir = mkTempDir();
  const convId = "conv-large";
  const logsDir = path.join(brainDir, convId, ".system_generated", "logs");
  fs.mkdirSync(logsDir, { recursive: true });
  const bigPrompt = "Investigate memory leak in worker pool " + "x".repeat(20000);
  fs.writeFileSync(
    path.join(logsDir, "transcript.jsonl"),
    JSON.stringify({
      step_index: 0,
      type: "USER_INPUT",
      content: `<USER_REQUEST>\n${bigPrompt}\n</USER_REQUEST>`
    })
  );

  const got = readFirstUserPrompt(convId, { brainDir, maxBytes: 512 });
  assert.ok(got.startsWith("Investigate memory leak in worker pool"), got);
});

test("custom titles support set, get, list, clear, and sanitization", () => {
  const dir = mkTempDir();
  const filePath = path.join(dir, "titles.json");

  assert.equal(getCustomTitle("conv-1", filePath), "");
  assert.deepEqual(listCustomTitles(filePath), []);

  const saved = setCustomTitle("conv-1", "Fix\nauth\x1b[31m timeout", filePath);
  assert.equal(saved, "Fix auth [31m timeout");
  assert.equal(getCustomTitle("conv-1", filePath), "Fix auth [31m timeout");

  setCustomTitle("conv-2", "Refactor quota probe", filePath);
  assert.deepEqual(listCustomTitles(filePath), [
    ["conv-1", "Fix auth [31m timeout"],
    ["conv-2", "Refactor quota probe"]
  ]);

  assert.equal(clearCustomTitle("conv-1", filePath), true);
  assert.equal(clearCustomTitle("conv-1", filePath), false);
  assert.equal(getCustomTitle("conv-1", filePath), "");
  assert.deepEqual(listCustomTitles(filePath), [["conv-2", "Refactor quota probe"]]);

  assert.throws(() => setCustomTitle("../bad", "hello", filePath));
  assert.throws(() => setCustomTitle("conv-1", "   \n\t  ", filePath));
});

test("titlesFilePath honors AGY_HUD_TITLES and absolute XDG_CONFIG_HOME", () => {
  assert.equal(titlesFilePath({ AGY_HUD_TITLES: "/tmp/custom-titles.json" }, "/home/u"), "/tmp/custom-titles.json");
  assert.equal(
    titlesFilePath({ XDG_CONFIG_HOME: "/home/u/.xdg" }, "/home/u"),
    path.join("/home/u/.xdg", "agy-hud", "titles.json")
  );
  assert.equal(
    titlesFilePath({ XDG_CONFIG_HOME: "relative/dir" }, "/home/u"),
    path.join("/home/u", ".config", "agy-hud", "titles.json")
  );
});

test("resolveTitle enforces override precedence and title_source modes", () => {
  assert.equal(
    resolveTitle({
      envTitle: "Env label",
      customTitle: "Custom label",
      conversationTitle: "CLI title",
      firstPrompt: "First prompt",
      source: "first_prompt"
    }),
    "Env label"
  );
  assert.equal(
    resolveTitle({
      customTitle: "Custom label",
      conversationTitle: "CLI title",
      firstPrompt: "First prompt",
      source: "first_prompt"
    }),
    "Custom label"
  );
  assert.equal(
    resolveTitle({ conversationTitle: "CLI title", firstPrompt: "First prompt", source: "title" }),
    "CLI title"
  );
  assert.equal(
    resolveTitle({ conversationTitle: "", firstPrompt: "First prompt", source: "title" }),
    ""
  );
  assert.equal(
    resolveTitle({ conversationTitle: "", firstPrompt: "First prompt", source: "auto" }),
    "First prompt"
  );
  assert.equal(
    resolveTitle({ conversationTitle: "CLI title", firstPrompt: "First prompt", source: "first_prompt" }),
    "First prompt"
  );
  assert.equal(
    resolveTitle({ conversationTitle: "CLI title", firstPrompt: "", source: "first_prompt" }),
    "CLI title"
  );
  assert.equal(
    resolveTitle({ conversationTitle: "CLI title", firstPrompt: "First prompt", source: "both" }),
    "CLI title · First prompt"
  );
  assert.equal(
    resolveTitle({ conversationTitle: "Same", firstPrompt: "Same", source: "both" }),
    "Same"
  );
});

test("config parses title_source, title_max_columns, and title_priority with safe defaults", () => {
  const def = defaultConfig();
  assert.equal(def.titleSource, "title");
  assert.equal(def.titleMaxColumns, 24);
  assert.equal(def.titlePriority, "low");

  const parsed = parseConfig(
    JSON.stringify({
      show_title: true,
      title_source: "first_prompt",
      title_max_columns: 48,
      title_priority: "high"
    })
  );
  assert.equal(parsed.showTitle, true);
  assert.equal(parsed.titleSource, "first_prompt");
  assert.equal(parsed.titleMaxColumns, 48);
  assert.equal(parsed.titlePriority, "high");

  const invalid = parseConfig(
    JSON.stringify({
      title_source: "bogus",
      title_max_columns: 2,
      title_priority: "extreme"
    })
  );
  assert.equal(invalid.titleSource, "title");
  assert.equal(invalid.titleMaxColumns, 24);
  assert.equal(invalid.titlePriority, "low");
});

test("high-priority titles keep summary visible on narrow terminals and use custom width", () => {
  const payload: Payload = {
    model: { display_name: "Gemini 4 Neon (High)" },
    cwd: "/workspace/very-long-workspace-folder",
    plan_tier: "Pro",
    agent_state: "idle",
    cost: { total_usd: 0.42 },
    terminal_width: 140,
    conversation_title: "Investigate multi-window statusline summary display"
  };
  const config = {
    ...defaultConfig(),
    color: false,
    showIcons: false,
    showTitle: true,
    titleMaxColumns: 48,
    titlePriority: "high" as const
  };

  const wide = render(payload, { config, gitBranch: "main" }).split("\n")[0];
  assert.match(wide, /Investigate multi-window statusline summary dis…/);
  assert.ok(wide.includes("$0.42"));

  // Narrower width drops cost and cwd before dropping the summary.
  const narrow = render({ ...payload, terminal_width: 72 }, { config, gitBranch: "main" }).split("\n")[0];
  assert.ok(visibleLen(narrow) <= 72);
  assert.match(narrow, /Investigate multi-window/);
  assert.ok(!narrow.includes("$0.42"));

  // Colored high-priority mode highlights title with bold bright white.
  const colored = render(payload, { config: { ...config, color: true, showIcons: true }, gitBranch: "main" }).split("\n")[0];
  assert.ok(colored.includes("\x1b[1;97m "));
  assert.ok(strip(colored).includes(" Investigate multi-window"));
});

test("renderStatusline resolves custom title over first prompt and respects title_source", () => {
  const dir = mkTempDir();
  const brainDir = path.join(dir, "brain");
  const titlesPath = path.join(dir, "titles.json");
  const convId = "conv-render-1";
  const logsDir = path.join(brainDir, convId, ".system_generated", "logs");
  fs.mkdirSync(logsDir, { recursive: true });
  fs.writeFileSync(
    path.join(logsDir, "transcript.jsonl"),
    JSON.stringify({
      step_index: 0,
      type: "USER_INPUT",
      content: "<USER_REQUEST>\nInitial task prompt\n</USER_REQUEST>"
    })
  );

  const payload = JSON.stringify({
    conversation_id: convId,
    conversation_title: "Generated title",
    model: { display_name: "Gemini 3.5 Flash" },
    cwd: "/workspace/app",
    plan_tier: "Pro",
    agent_state: "idle",
    terminal_width: 140
  });
  const cfg = {
    ...defaultConfig(),
    color: false,
    showIcons: false,
    showTitle: true,
    titleSource: "first_prompt" as const,
    titleMaxColumns: 48
  };

  const fromFirstPrompt = renderStatusline(payload, cfg, null, null, { titlesPath, brainDir, envTitle: "" });
  assert.ok(fromFirstPrompt.includes("Initial task prompt"), fromFirstPrompt);

  setCustomTitle(convId, "User custom summary", titlesPath);
  const fromCustom = renderStatusline(payload, cfg, null, null, { titlesPath, brainDir, envTitle: "" });
  assert.ok(fromCustom.includes("User custom summary"), fromCustom);
  assert.ok(!fromCustom.includes("Initial task prompt"), fromCustom);
});

test("CLI title subcommand sets, gets, lists, clears, and defaults to active conversation", async () => {
  const dir = mkTempDir();
  const titlesPath = path.join(dir, "titles.json");
  const cachePath = path.join(dir, "quota_cache.json");
  fs.writeFileSync(`${cachePath}.statusline.json`, JSON.stringify({ conversationId: "active-conv-99", agentState: "idle" }));

  const prevCache = process.env.AGY_HUD_QUOTA_CACHE;
  process.env.AGY_HUD_QUOTA_CACHE = cachePath;
  try {
    const run = async (args: string[]) => {
      let out = "";
      let err = "";
      const code = await runCli(args, {
        stdin: Readable.from([]),
        stdout: chunk => { out += chunk; },
        stderr: chunk => { err += chunk; },
        titlesPath
      });
      return { code, out, err };
    };

    // Default target uses active conversation from statusline state file
    const setRes = await run(["title", "set", "Debug", "OAuth", "callback"]);
    assert.equal(setRes.code, 0, setRes.err);
    assert.equal(setRes.out.trim(), "active-conv-99\tDebug OAuth callback");

    const getRes = await run(["summary", "get"]);
    assert.equal(getRes.code, 0);
    assert.equal(getRes.out.trim(), "Debug OAuth callback");

    const setExplicit = await run(["title", "set", "--id", "other-conv", "Release checklist"]);
    assert.equal(setExplicit.code, 0);

    const listRes = await run(["title", "list"]);
    assert.equal(listRes.code, 0);
    assert.ok(listRes.out.includes("active-conv-99\tDebug OAuth callback"));
    assert.ok(listRes.out.includes("other-conv\tRelease checklist"));

    const clearRes = await run(["title", "clear"]);
    assert.equal(clearRes.code, 0);
    assert.equal((await run(["title", "get"])).code, 1);

    assert.equal(sanitizeTitleText("ok"), "ok");
  } finally {
    if (prevCache === undefined) delete process.env.AGY_HUD_QUOTA_CACHE;
    else process.env.AGY_HUD_QUOTA_CACHE = prevCache;
  }
});

test("hud-summary skill manifest exists and is staged by release workflow and READMEs", () => {
  const root = path.join(__dirname, "..", "..");
  const skillPath = path.join(root, "skills", "hud-summary", "SKILL.md");
  const skill = fs.readFileSync(skillPath, "utf8");
  assert.match(skill, /^---\r?\n(?:[\s\S]*?\r?\n)?name:\s*hud-summary\r?\n(?:[\s\S]*?\r?\n)?description:/);

  for (const file of [".github/workflows/release.yml", "README.md", "README.zh-CN.md"]) {
    const content = fs.readFileSync(path.join(root, file), "utf8");
    assert.ok(
      content.includes("skills/hud-summary/SKILL.md"),
      `${file} should reference skills/hud-summary/SKILL.md`
    );
  }
});

