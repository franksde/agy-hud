import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import test, { TestContext } from "node:test";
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
  setCustomTitle,
  titlesDir
} from "../src/summary";

function mkTempDir(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-summary-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("extractUserRequest extracts <USER_REQUEST>, strips metadata, and compacts URLs", () => {
  const raw =
    "<USER_REQUEST>\n帮我给 agy 安装这个 https://github.com/franksde/agy-hud\n</USER_REQUEST>\n" +
    "<ADDITIONAL_METADATA>\nThe current local time is: 2026-12-01\n</ADDITIONAL_METADATA>";
  assert.equal(extractUserRequest(raw), "帮我给 agy 安装这个 github.com/franksde/agy-hud");

  const plain = "Check https://www.example.com/docs\n<ADDITIONAL_METADATA>ignored</ADDITIONAL_METADATA>";
  assert.equal(extractUserRequest(plain), "Check example.com/docs");
});

test("readFirstUserPrompt reads the first USER_INPUT from transcript.jsonl", t => {
  const brainDir = mkTempDir(t);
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

test("readFirstUserPrompt extracts prefix when first prompt exceeds the read buffer", t => {
  const brainDir = mkTempDir(t);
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

test("custom titles support set, get, list, clear, and sanitization", t => {
  const dir = path.join(mkTempDir(t), "agy-hud", "titles");

  assert.equal(getCustomTitle("conv-1", dir), "");
  assert.deepEqual(listCustomTitles(dir), { titles: [], errors: [] });

  const saved = setCustomTitle("conv-1", "Fix\nauth\x1b[31m timeout", dir);
  assert.equal(saved, "Fix auth [31m timeout");
  assert.equal(getCustomTitle("conv-1", dir), "Fix auth [31m timeout");

  setCustomTitle("conv-2", "Refactor quota probe", dir);
  assert.deepEqual(listCustomTitles(dir).titles, [
    ["conv-1", "Fix auth [31m timeout"],
    ["conv-2", "Refactor quota probe"]
  ]);

  assert.equal(clearCustomTitle("conv-1", dir), true);
  assert.equal(clearCustomTitle("conv-1", dir), false);
  assert.equal(getCustomTitle("conv-1", dir), "");
  assert.deepEqual(listCustomTitles(dir).titles, [["conv-2", "Refactor quota probe"]]);

  assert.throws(() => setCustomTitle("../bad", "hello", dir));
  assert.throws(() => setCustomTitle("conv-1", "   \n\t  ", dir));
});

test("each conversation has its own private file, so one set cannot touch another's", t => {
  const dir = path.join(mkTempDir(t), "titles");
  setCustomTitle("conv-1", "First", dir);
  fs.writeFileSync(path.join(dir, "conv-2.txt"), Buffer.from([0xff, 0xfe, 0x00]));
  setCustomTitle("conv-3", "Third", dir);
  setCustomTitle("conv-1", "First, again", dir);

  assert.deepEqual(fs.readFileSync(path.join(dir, "conv-2.txt")), Buffer.from([0xff, 0xfe, 0x00]));
  assert.deepEqual(fs.readdirSync(dir).sort(), ["conv-1.txt", "conv-2.txt", "conv-3.txt"]);
  assert.equal(getCustomTitle("conv-1", dir), "First, again");
  assert.equal(getCustomTitle("conv-3", dir), "Third");
  if (process.platform !== "win32") {
    assert.equal(fs.statSync(path.join(dir, "conv-1.txt")).mode & 0o777, 0o600);
    assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
  }
});

test("constructor is an ordinary title ID", t => {
  const dir = mkTempDir(t);
  assert.equal(getCustomTitle("constructor", dir), "");
  setCustomTitle("constructor", "Constructor title", dir);
  assert.equal(getCustomTitle("constructor", dir), "Constructor title");
});

test("listing ignores files that are not custom titles", t => {
  const dir = mkTempDir(t);
  setCustomTitle("conv-1", "First", dir);
  fs.writeFileSync(path.join(dir, ".conv-2.123.tmp"), "half");
  fs.writeFileSync(path.join(dir, "note.md"), "not a title");
  fs.writeFileSync(path.join(dir, "blank.txt"), "\n");
  assert.deepEqual(listCustomTitles(dir), { titles: [["conv-1", "First"]], errors: [] });
});

test("a failed save reports the error and leaves no temporary file", t => {
  const dir = mkTempDir(t);
  fs.mkdirSync(path.join(dir, "conv-1.txt"));
  assert.throws(() => setCustomTitle("conv-1", "Title", dir));
  assert.deepEqual(fs.readdirSync(dir), ["conv-1.txt"]);
});

test("titlesDir honors AGY_HUD_TITLES_DIR and absolute XDG_CONFIG_HOME", () => {
  const home = path.join(os.tmpdir(), "test-home");
  const explicit = path.join(home, "custom-titles");
  assert.equal(titlesDir({ AGY_HUD_TITLES_DIR: explicit }, home), explicit);
  const xdg = path.join(home, ".xdg");
  assert.equal(titlesDir({ XDG_CONFIG_HOME: xdg }, home), path.join(xdg, "agy-hud", "titles"));
  assert.equal(
    titlesDir({ XDG_CONFIG_HOME: path.join("relative", "dir") }, home),
    path.join(home, ".config", "agy-hud", "titles")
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

test("renderStatusline resolves custom title over first prompt and respects title_source", t => {
  const dir = mkTempDir(t);
  const brainDir = path.join(dir, "brain");
  const titlesDir = path.join(dir, "titles");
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

  const fromFirstPrompt = renderStatusline(payload, cfg, null, null, { titlesDir, brainDir, envTitle: "" });
  assert.ok(fromFirstPrompt.includes("Initial task prompt"), fromFirstPrompt);

  setCustomTitle(convId, "User custom summary", titlesDir);
  const fromCustom = renderStatusline(payload, cfg, null, null, { titlesDir, brainDir, envTitle: "" });
  assert.ok(fromCustom.includes("User custom summary"), fromCustom);
  assert.ok(!fromCustom.includes("Initial task prompt"), fromCustom);
});

async function runTitle(args: string[], dir: string | undefined, env: Record<string, string> = {}) {
  let out = "";
  let err = "";
  const keys = ["ANTIGRAVITY_CONVERSATION_ID", "AGY_HUD_QUOTA_CACHE", "AGY_HUD_TITLES_DIR"];
  const saved = keys.map(key => process.env[key]);
  for (const key of keys) delete process.env[key];
  Object.assign(process.env, env);
  try {
    const code = await runCli(args, {
      stdin: Readable.from([]),
      stdout: chunk => { out += chunk; },
      stderr: chunk => { err += chunk; },
      titlesDir: dir
    });
    return { code, out: out.trim(), err };
  } finally {
    keys.forEach((key, i) => {
      if (saved[i] === undefined) delete process.env[key];
      else process.env[key] = saved[i];
    });
  }
}

test("CLI title subcommand sets, gets, lists, and clears by --id", async t => {
  const dir = path.join(mkTempDir(t), "titles");
  const set = await runTitle(["title", "set", "--id", "conv-1", "Debug", "OAuth", "callback"], dir);
  assert.deepEqual([set.code, set.out], [0, "conv-1\tDebug OAuth callback"], set.err);
  await runTitle(["title", "set", "--id=conv-2", "Release checklist"], dir);

  assert.equal((await runTitle(["summary", "get", "--id", "conv-1"], dir)).out, "Debug OAuth callback");
  assert.equal((await runTitle(["title", "list"], dir)).out, "conv-1\tDebug OAuth callback\nconv-2\tRelease checklist");

  assert.equal((await runTitle(["title", "clear", "--id", "conv-1"], dir)).code, 0);
  assert.equal((await runTitle(["title", "get", "--id", "conv-1"], dir)).code, 1);
  assert.equal((await runTitle(["title", "get", "--id", "conv-2"], dir)).out, "Release checklist");
});

test("CLI title subcommand uses the conversation agy runs the command in, and --id over it", async t => {
  const dir = path.join(mkTempDir(t), "titles");
  const env = { ANTIGRAVITY_CONVERSATION_ID: "conv-here" };
  assert.equal((await runTitle(["title", "set", "Here"], dir, env)).out, "conv-here\tHere");
  assert.equal((await runTitle(["title", "set", "--id", "conv-there", "There"], dir, env)).out, "conv-there\tThere");
  assert.equal((await runTitle(["title", "get"], dir, env)).out, "Here");
  assert.equal((await runTitle(["title", "clear"], dir, env)).code, 0);
  assert.equal((await runTitle(["title", "list"], dir, env)).out, "conv-there\tThere");
});

test("CLI title subcommand never falls back to the window that redrew last", async t => {
  const root = mkTempDir(t);
  const dir = path.join(root, "titles");
  const cachePath = path.join(root, "quota_cache.json");
  fs.writeFileSync(`${cachePath}.statusline.json`, JSON.stringify({ conversationId: "other-window", agentState: "idle" }));
  setCustomTitle("other-window", "Keep me", dir);
  for (const args of [["title", "set", "Oops"], ["title", "clear"], ["title", "get"]]) {
    const res = await runTitle(args, dir, { AGY_HUD_QUOTA_CACHE: cachePath });
    assert.equal(res.code, 2, args.join(" "));
    assert.equal(res.out, "");
    assert.match(res.err, /--id/);
  }
  assert.deepEqual(listCustomTitles(dir).titles, [["other-window", "Keep me"]]);
});

test("CLI title subcommand reports an unreadable title instead of calling it unset", async t => {
  const dir = mkTempDir(t);
  fs.mkdirSync(path.join(dir, "conv-1.txt"));
  const id = ["--id", "conv-1"];
  for (const args of [["list"], ["set", ...id, "Title"], ["get", ...id], ["clear", ...id]]) {
    const res = await runTitle(["title", ...args], dir);
    assert.equal(res.code, 2, args.join(" "));
    assert.notEqual(res.err, "");
  }
});

test("title errors sanitize control characters from the titles directory path", async t => {
  const dir = path.join(os.tmpdir(), "titles\x1b[31m");
  const env = { AGY_HUD_TITLES_DIR: dir };
  const id = ["--id", "conv-1"];
  // Inject filesystem failures so Windows need not create a path containing ESC.
  const fail = (file: fs.PathLike) => {
    throw new Error(`EACCES: permission denied, '${String(file)}'`);
  };
  t.mock.method(fs, "readdirSync", () => ["conv-1.txt"]);
  t.mock.method(fs, "readFileSync", fail);
  t.mock.method(fs, "mkdirSync", fail);
  t.mock.method(fs, "unlinkSync", fail);

  for (const args of [["list"], ["get", ...id], ["set", ...id, "Title"], ["clear", ...id]]) {
    await t.test(args[0], async () => {
      const result = await runTitle(["title", ...args], undefined, env);
      assert.equal(result.code, 2);
      assert.equal(result.out, "");
      assert.match(result.err, /EACCES: .*titles \[31m/);
      assert.equal(result.err.endsWith("\n"), true);
      assert.doesNotMatch(result.err.slice(0, -1), /\p{Cc}/u);
      if (args[0] === "list") assert.match(result.err, /^conv-1: /);
    });
  }
});

test("an unreadable custom title does not break rendering", t => {
  const dir = mkTempDir(t);
  fs.mkdirSync(path.join(dir, "conv-1.txt"));
  const payload = JSON.stringify({ conversation_id: "conv-1", conversation_title: "Generated title", terminal_width: 140 });
  const cfg = { ...defaultConfig(), color: false, showTitle: true };
  assert.ok(renderStatusline(payload, cfg, null, null, { titlesDir: dir, envTitle: "" }).includes("Generated title"));
});

test("a blank AGY_HUD_TITLE does not hide the custom title", t => {
  const dir = mkTempDir(t);
  setCustomTitle("conv-1", "User custom summary", dir);
  const payload = JSON.stringify({ conversation_id: "conv-1", conversation_title: "Generated title", terminal_width: 140 });
  const cfg = { ...defaultConfig(), color: false, showTitle: true };
  assert.ok(renderStatusline(payload, cfg, null, null, { titlesDir: dir, envTitle: " \u200b " }).includes("User custom summary"));
});

test("a first prompt cut by the read buffer is unescaped like JSON", t => {
  const brainDir = mkTempDir(t);
  const logsDir = path.join(brainDir, "conv-cut", ".system_generated", "logs");
  fs.mkdirSync(logsDir, { recursive: true });
  const request = `Open C:\\new\\table "now"\tthen \u0001 wait ${"x".repeat(400)}\\`;
  const line = JSON.stringify({ type: "USER_INPUT", content: `<USER_REQUEST>\n${request}` });
  fs.writeFileSync(path.join(logsDir, "transcript.jsonl"), line);
  for (let maxBytes = 120; maxBytes < line.length; maxBytes += 1) {
    const got = readFirstUserPrompt("conv-cut", { brainDir, maxBytes });
    assert.match(got, /^Open C:\\new\\table "now" then wait x*\\?$/, `maxBytes ${maxBytes}`);
  }
});

const highConfig = { ...defaultConfig(), color: false, showIcons: false, showTitle: true, titlePriority: "high" as const };

test("title commands reject noncanonical IDs without touching the lowercase title", async t => {
  const dir = mkTempDir(t);
  setCustomTitle("conva", "Keep me", dir);
  for (const id of ["ConvA", "__proto__", "_conv", "a".repeat(129), " conva "]) {
    for (const sub of ["get", "clear", "set"]) {
      const args = ["title", sub, "--id", id, ...(sub === "set" ? ["Replacement"] : [])];
      assert.deepEqual(await runTitle(args, dir), { code: 2, out: "", err: "Invalid conversation ID.\n" });
    }
  }
  assert.equal(getCustomTitle("conva", dir), "Keep me");
  assert.deepEqual(fs.readdirSync(dir), ["conva.txt"]);
});

test("title list ignores invalid title IDs and still lists valid ones", async t => {
  const dir = mkTempDir(t);
  setCustomTitle("healthy", "Keep me", dir);
  fs.writeFileSync(path.join(dir, "Foo.txt"), "Do not list");
  if (process.platform !== "win32") {
    fs.writeFileSync(path.join(dir, "bad\x1b[31m.txt"), "Do not list");
  }
  assert.deepEqual(await runTitle(["title", "list"], dir), {
    code: 0, out: "healthy\tKeep me", err: ""
  });
});

function writeTranscript(brainDir: string, id: string, contents: string): string {
  const logs = path.join(brainDir, id, ".system_generated", "logs");
  fs.mkdirSync(logs, { recursive: true });
  const file = path.join(logs, "transcript.jsonl");
  fs.writeFileSync(file, contents);
  return file;
}

test("rendering skips invalid custom title IDs but still reads their transcripts", t => {
  const dir = mkTempDir(t);
  const id = "ConvA";
  fs.writeFileSync(path.join(dir, id + ".txt"), "Invalid custom title");
  writeTranscript(dir, id, JSON.stringify({ type: "USER_INPUT", content: "Actual question" }));
  const payload = JSON.stringify({ conversation_id: id, conversation_title: "CLI title", terminal_width: 140 });
  const cfg = { ...highConfig, showGitBranch: false, titleSource: "first_prompt" as const };
  const rendered = renderStatusline(payload, cfg, null, null, { titlesDir: dir, brainDir: dir, envTitle: "" });
  assert.match(rendered, /Actual question/);
});

for (const flags of [["--id", "--"], ["--id", "--other"], ["--id=-x"]]) {
  test("title set treats " + flags.join(" ") + " as missing an ID", async t => {
    const dir = mkTempDir(t);
    const env = { ANTIGRAVITY_CONVERSATION_ID: "current" };
    const result = await runTitle(["title", "set", ...flags, "Unscoped title"], dir, env);
    assert.match(result.err, /^Missing value for --id\.\n/);
    assert.equal(result.code, 2);
    assert.equal(result.out, "");
    assert.deepEqual(fs.readdirSync(dir), []);
  });
}

test("auto opens the transcript only when the cleaned CLI title is empty", t => {
  const dir = mkTempDir(t);
  const transcript = writeTranscript(dir, "conv-auto", JSON.stringify({ type: "USER_INPUT", content: "Actual question" }));
  const openSync = t.mock.method(fs, "openSync");
  const cfg = { ...highConfig, showGitBranch: false, titleSource: "auto" as const };
  const draw = (title: string) => renderStatusline(
    JSON.stringify({ conversation_id: "conv-auto", conversation_title: title, terminal_width: 140 }),
    cfg, null, null, { titlesDir: dir, brainDir: dir, envTitle: "" }
  );
  const transcriptOpens = () => openSync.mock.calls.filter(call => call.arguments[0] === transcript).length;
  assert.match(draw(" \u200b CLI title "), /CLI title/);
  assert.equal(transcriptOpens(), 0);
  assert.match(draw(" \u200b "), /Actual question/);
  assert.equal(transcriptOpens(), 1);
});

test("title list prints all healthy titles and reports each unreadable entry", async t => {
  const dir = mkTempDir(t);
  setCustomTitle("a-healthy", "First", dir);
  setCustomTitle("z-healthy", "Last", dir);
  for (const id of ["broken-a", "broken-b"]) fs.mkdirSync(path.join(dir, id + ".txt"));
  const result = await runTitle(["title", "list"], dir);
  assert.equal(result.out, "a-healthy\tFirst\nz-healthy\tLast");
  assert.equal(result.code, 2);
  const errors = result.err.trimEnd().split("\n");
  assert.equal(errors.length, 2);
  assert.match(errors[0], /^broken-a: .+/);
  assert.match(errors[1], /^broken-b: .+/);
});

test("title list reports a listed file whose read returns ENOENT", async t => {
  const dir = mkTempDir(t);
  setCustomTitle("healthy", "Keep me", dir);
  t.mock.method(fs, "readdirSync", () => ["healthy.txt", "missing.txt"], { times: 1 });
  const result = await runTitle(["title", "list"], dir);
  assert.equal(result.out, "healthy\tKeep me");
  assert.equal(result.code, 2);
  assert.match(result.err, /^missing: ENOENT/);
  assert.equal((await runTitle(["title", "get", "--id", "missing"], dir)).code, 1);
});

test("readFirstUserPrompt skips a malformed line followed by a newline", t => {
  const brainDir = mkTempDir(t);
  const malformed = '{"type":"USER_INPUT","content":"Wrong question"';
  const valid = JSON.stringify({ type: "USER_INPUT", content: "Actual question" });
  writeTranscript(brainDir, "conv-cut", malformed + "\r\n" + valid);
  assert.equal(readFirstUserPrompt("conv-cut", { brainDir }), "Actual question");
});

test("readFirstUserPrompt skips malformed data at EOF when the buffer was not filled", t => {
  const brainDir = mkTempDir(t);
  writeTranscript(brainDir, "conv-cut", '{"type":"USER_INPUT","content":"Wrong question');
  assert.equal(readFirstUserPrompt("conv-cut", { brainDir }), "");
});

test("readFirstUserPrompt requires a top-level USER_INPUT type in the cut line", t => {
  const brainDir = mkTempDir(t);
  const record = { type: "SYSTEM", detail: { type: "USER_INPUT" }, content: "Wrong question ".repeat(100) };
  writeTranscript(brainDir, "conv-cut", JSON.stringify(record));
  assert.equal(readFirstUserPrompt("conv-cut", { brainDir, maxBytes: 120 }), "");
});

test("setting a zero-column title fails without creating a file", async t => {
  const dir = mkTempDir(t);
  const result = await runTitle(["title", "set", "--id", "conv-1", "\u200d"], dir);
  assert.deepEqual(result, { code: 2, out: "", err: "Summary text must not be empty.\n" });
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.equal(setCustomTitle("conv-1", "👩\u200d💻", dir), "👩\u200d💻");
});

for (const candidate of ["envTitle", "customTitle", "conversationTitle", "firstPrompt"] as const) {
  test("resolveTitle falls back when " + candidate + " has zero columns", () => {
    const input = candidate === "conversationTitle"
      ? { firstPrompt: "Fallback", source: "auto" as const }
      : { conversationTitle: "Fallback", source: "first_prompt" as const };
    assert.equal(resolveTitle({ ...input, [candidate]: "\u200d" }), "Fallback");
  });
}

test("a title save respects an existing temporary file", t => {
  const dir = mkTempDir(t);
  const now = 123456789;
  const tmp = path.join(dir, [".conv-1", process.pid, now, "tmp"].join("."));
  fs.writeFileSync(tmp, "Owned by another save");
  t.mock.method(Date, "now", () => now);
  assert.throws(() => setCustomTitle("conv-1", "Replacement", dir), { code: "EEXIST" });
  assert.equal(fs.readFileSync(tmp, "utf8"), "Owned by another save");
  assert.deepEqual(fs.readdirSync(dir), [path.basename(tmp)]);
});

test("a high-priority title on the single line never pushes out Context or Usage", () => {
  const payload: Payload = {
    model: { display_name: "Gemini 4 Neon (High)" },
    plan_tier: "Pro",
    agent_state: "idle",
    cost: { total_usd: 0.42 },
    context_window: { used_percentage: 41, context_window_size: 1000000 },
    quota: { "gemini-5h": { remaining_fraction: 0.62, reset_time: "2026-12-01T16:00:00Z" } },
    conversation_title: "Investigate multi-window statusline summary display regression"
  };
  const now = new Date("2026-12-01T12:00:00Z");
  const config = { ...highConfig, multiline: false, titleMaxColumns: 60 };
  for (let width = 30; width <= 220; width += 1) {
    const sized = { ...payload, terminal_width: width };
    const high = render(sized, { config, now });
    const low = render(sized, { config: { ...config, titlePriority: "low" }, now });
    assert.ok(visibleLen(high) <= width, `${width}: ${high}`);
    for (const part of ["Ctx", "Usage"]) {
      assert.equal(high.includes(part), low.includes(part), `${part} at ${width}\n${high}\n${low}`);
    }
  }
  assert.match(render({ ...payload, terminal_width: 100 }, { config, now }), /Investigate .*…/);
});

test("a short high-priority title stays wherever it fits beside the model", () => {
  const payload: Payload = {
    model: { display_name: "Gemini 4 Neon (High)" },
    cwd: "/workspace/very-long-workspace-folder",
    agent_state: "idle",
    conversation_title: "Fix login"
  };
  const fits = visibleLen("4 Neon High | Plan ? │ Fix login");
  for (let width = fits; width <= 120; width += 1) {
    const line1 = render({ ...payload, terminal_width: width }, { config: highConfig, gitBranch: "main" }).split("\n")[0];
    assert.ok(visibleLen(line1) <= width, `${width}: ${line1}`);
    assert.ok(line1.includes("Fix login"), `${width}: ${line1}`);
  }
});
