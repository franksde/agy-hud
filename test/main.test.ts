import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough, Readable } from "node:stream";
import { strip } from "../src/ansi";
import { defaultConfig } from "../src/config";
import { RefreshResult } from "../src/quotaProbe";
import {
  doctorDepsFromEnv,
  quotaCacheNeedsRefresh,
  quotaCacheReadCandidates,
  quotaCacheWritePath,
  renderStatusline,
  runCli,
  sameFrameRefreshBudgetMs,
  stdinTimeoutMs,
  version
} from "../src/main";
import childProcess, { execFileSync } from "node:child_process";
import { captureSpawn } from "./spawnCapture";

function withEnv(overrides: Record<string, string | undefined>, run: () => void): void {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(overrides)) {
    saved[key] = process.env[key];
    const value = overrides[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  try {
    run();
  } finally {
    for (const key of Object.keys(saved)) {
      const value = saved[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

const legacyCacheRelative = path.join(".gemini", "antigravity-cli", "scratch", "agy-hud", "quota_cache.json");

interface HomeFixture {
  home: string;
  writePath: string;
  legacyPath: string;
  probePath: string;
  markerPath: string;
}

function homeFixture(): HomeFixture {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-home-"));
  const writePath = path.join(home, ".cache", "agy-hud", "quota_cache.json");
  const legacyPath = path.join(home, legacyCacheRelative);
  const probePath = path.join(home, "spawn-probe.sh");
  const markerPath = path.join(home, "spawned.txt");
  fs.writeFileSync(probePath, `#!/bin/sh\necho "$@" >> "${markerPath}"\n`, { encoding: "utf8", mode: 0o755 });
  return { home, writePath, legacyPath, probePath, markerPath };
}

function writeCache(cachePath: string, remainingFraction: number, ageMs: number): void {
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify({
    timestamp: new Date(Date.now() - ageMs).toISOString(),
    models: {
      "Gemini 3.5 Flash (High)": {
        remainingFraction,
        resetTime: "2026-05-20T08:00:00Z"
      }
    }
  }), "utf8");
}

function statuslinePayload(agentState = "idle"): string {
  return JSON.stringify({
    cwd: "agy-hud",
    conversation_id: "conv-1",
    model: { display_name: "Gemini 3.5 Flash (High)" },
    context_window: { used_percentage: 12 },
    agent_state: agentState,
    plan_tier: "Google AI Pro",
    terminal_width: 120
  });
}

async function runStatuslineInHome(fixture: HomeFixture, payload: string): Promise<string> {
  const saved = {
    home: process.env.HOME,
    xdg: process.env.XDG_CACHE_HOME,
    explicit: process.env.AGY_HUD_QUOTA_CACHE,
    argv0: process.argv[0]
  };
  process.env.HOME = fixture.home;
  delete process.env.XDG_CACHE_HOME;
  delete process.env.AGY_HUD_QUOTA_CACHE;
  process.argv[0] = fixture.probePath;

  let out = "";
  try {
    const code = await runCli(["statusline"], {
      stdin: Readable.from([payload]),
      stdout: chunk => {
        out += chunk;
      },
      stderr: () => {}
    });
    assert.equal(code, 0);
  } finally {
    process.argv[0] = saved.argv0;
    if (saved.home === undefined) delete process.env.HOME;
    else process.env.HOME = saved.home;
    if (saved.xdg === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = saved.xdg;
    if (saved.explicit === undefined) delete process.env.AGY_HUD_QUOTA_CACHE;
    else process.env.AGY_HUD_QUOTA_CACHE = saved.explicit;
  }
  return strip(out);
}

async function waitForSpawn(markerPath: string): Promise<boolean> {
  for (let i = 0; i < 20 && !fs.existsSync(markerPath); i += 1) {
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  return fs.existsSync(markerPath);
}

test("statusline renders usage from the legacy cache when only the legacy cache exists", async () => {
  const fixture = homeFixture();
  writeCache(fixture.legacyPath, 0.4, 10_000);

  const out = await runStatuslineInHome(fixture, statuslinePayload());

  assert.match(out, /40% left/);
});

test("statusline prefers the new cache when both caches parse", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10_000);
  writeCache(fixture.legacyPath, 0.9, 10_000);

  const out = await runStatuslineInHome(fixture, statuslinePayload());

  assert.match(out, /40% left/);
});

test("statusline falls back to a valid legacy cache when the new cache is corrupt, and forces a repair refresh", async () => {
  const fixture = homeFixture();
  fs.mkdirSync(path.dirname(fixture.writePath), { recursive: true });
  fs.writeFileSync(fixture.writePath, "{ truncated", "utf8");
  writeCache(fixture.legacyPath, 0.4, 10_000);

  const out = await runStatuslineInHome(fixture, statuslinePayload());

  assert.match(out, /40% left/);
  assert.equal(await waitForSpawn(fixture.markerPath), true, "a corrupt primary cache must force a repair refresh");
});

test("statusline omits usage when neither cache exists", async () => {
  const fixture = homeFixture();

  const out = await runStatuslineInHome(fixture, statuslinePayload());

  assert.doesNotMatch(out, /Usage/);
});

function writeRefreshState(cachePath: string, agentState: string, ageMs = 60_000): void {
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(`${cachePath}.statusline.json`, JSON.stringify({
    conversationId: "conv-1",
    agentState,
    lastActivityAt: new Date(Date.now() - ageMs).toISOString()
  }), "utf8");
}

async function runInHome<T>(fixture: HomeFixture, run: () => Promise<T>): Promise<T> {
  const saved = {
    home: process.env.HOME,
    xdg: process.env.XDG_CACHE_HOME,
    explicit: process.env.AGY_HUD_QUOTA_CACHE,
    argv0: process.argv[0]
  };
  process.env.HOME = fixture.home;
  delete process.env.XDG_CACHE_HOME;
  delete process.env.AGY_HUD_QUOTA_CACHE;
  process.argv[0] = fixture.probePath;
  try {
    return await run();
  } finally {
    process.argv[0] = saved.argv0;
    if (saved.home === undefined) delete process.env.HOME;
    else process.env.HOME = saved.home;
    if (saved.xdg === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = saved.xdg;
    if (saved.explicit === undefined) delete process.env.AGY_HUD_QUOTA_CACHE;
    else process.env.AGY_HUD_QUOTA_CACHE = saved.explicit;
  }
}

test("same-frame idle refresh targets the write path and reloads from it", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10_000);
  writeRefreshState(fixture.writePath, "working");
  const seen: string[] = [];

  const out = await runInHome(fixture, async () => {
    let captured = "";
    await runCli(["statusline"], {
      stdin: Readable.from([statuslinePayload("idle")]),
      stdout: chunk => {
        captured += chunk;
      },
      stderr: () => {},
      refreshQuota: async (cachePath: string) => {
        seen.push(cachePath);
        writeCache(cachePath, 0.1, 0);
        return { ok: true, message: "refreshed" };
      }
    });
    return strip(captured);
  });

  assert.deepEqual(seen, [fixture.writePath]);
  assert.match(out, /10% left/, "the HUD must render the cache reloaded from the write path");
});

test("same-frame refresh defaults to a 2000 ms budget", () => {
  assert.equal(sameFrameRefreshBudgetMs, 2000);
});

test("a stalled same-frame refresh aborts within budget and the next idle frame renders without probing", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10_000);
  const originalCache = fs.readFileSync(fixture.writePath, "utf8");
  writeRefreshState(fixture.writePath, "working");
  const signals: (AbortSignal | undefined)[] = [];
  const refresh = async (_cachePath: string, signal?: AbortSignal): Promise<RefreshResult> => {
    signals.push(signal);
    return new Promise(resolve => {
      signal?.addEventListener("abort", () => resolve({ ok: false, message: "aborted" }), { once: true });
    });
  };

  await runInHome(fixture, async () => {
    let out = "";
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const started = performance.now();
    try {
      const code = await Promise.race([
        runCli(["statusline"], {
          stdin: Readable.from([versionedPayload("1.5.0")]),
          stdout: chunk => { out += chunk; },
          stderr: () => {},
          refreshQuota: refresh,
          sameFrameRefreshBudgetMs: 30
        }),
        new Promise<string>(resolve => { watchdog = setTimeout(() => resolve("deadline missed"), 1000); })
      ]);
      assert.equal(code, 0, "statusline must finish within the injected budget plus a small margin");
      assert.ok(performance.now() - started < 1000);
      assert.equal(signals.length, 1);
      assert.equal(signals[0]?.aborted, true, "the in-flight probe must receive cancellation");
      assert.match(strip(out), /40% left/, "render the pre-existing cache after timeout");
      assert.equal(fs.readFileSync(fixture.writePath, "utf8"), originalCache);
      assert.equal(fs.existsSync(authRejectedPath(fixture)), false, "a timeout is not an authentication rejection");
      assert.equal(JSON.parse(fs.readFileSync(`${fixture.writePath}.statusline.json`, "utf8")).agentState, "idle");
      assert.equal(await waitForSpawn(fixture.markerPath), true, "a timed-out same-frame refresh must still allow background refresh");

      await runCli(["statusline"], {
        stdin: Readable.from([statuslinePayload("idle")]),
        stdout: () => {}, stderr: () => {}, refreshQuota: refresh,
        sameFrameRefreshBudgetMs: 30
      });
      assert.equal(signals.length, 1, "the next idle frame must not repeat the synchronous refresh");
    } finally {
      clearTimeout(watchdog);
    }
  });
});

test("background refresh writes lock and state under the new path only", async () => {
  const fixture = homeFixture();
  writeCache(fixture.legacyPath, 0.4, 60_000);

  await runStatuslineInHome(fixture, statuslinePayload());

  assert.equal(fs.existsSync(`${fixture.writePath}.lock`), true);
  assert.equal(fs.existsSync(`${fixture.writePath}.statusline.json`), true);
  assert.equal(fs.existsSync(`${fixture.legacyPath}.lock`), false);
  assert.equal(fs.existsSync(`${fixture.legacyPath}.statusline.json`), false);
});

test("background refresh starts when the new cache directory does not exist yet", async () => {
  const fixture = homeFixture();
  writeCache(fixture.legacyPath, 0.4, 60_000);
  assert.equal(fs.existsSync(path.dirname(fixture.writePath)), false);

  await runStatuslineInHome(fixture, statuslinePayload());

  assert.equal(await waitForSpawn(fixture.markerPath), true);
});

test("upgrade on a working-to-idle transition still refreshes using the legacy debounce state", async () => {
  const fixture = homeFixture();
  writeCache(fixture.legacyPath, 0.4, 10_000);
  writeRefreshState(fixture.legacyPath, "working", 60_000);
  const seen: string[] = [];

  await runInHome(fixture, async () => {
    await runCli(["statusline"], {
      stdin: Readable.from([statuslinePayload("idle")]),
      stdout: () => {},
      stderr: () => {},
      refreshQuota: async (cachePath: string) => {
        seen.push(cachePath);
        writeCache(cachePath, 0.1, 0);
        return { ok: true, message: "refreshed" };
      }
    });
  });

  assert.deepEqual(seen, [fixture.writePath], "the legacy working state must drive the same-frame refresh");
});

test("a corrupt primary debounce state does not resurrect the legacy state", async () => {
  const fixture = homeFixture();
  writeCache(fixture.legacyPath, 0.4, 10_000);
  writeRefreshState(fixture.legacyPath, "working", 60_000);
  fs.mkdirSync(path.dirname(fixture.writePath), { recursive: true });
  fs.writeFileSync(`${fixture.writePath}.statusline.json`, "{ truncated", "utf8");
  const seen: string[] = [];

  await runInHome(fixture, async () => {
    await runCli(["statusline"], {
      stdin: Readable.from([statuslinePayload("idle")]),
      stdout: () => {},
      stderr: () => {},
      refreshQuota: async (cachePath: string) => {
        seen.push(cachePath);
        return { ok: true, message: "refreshed" };
      }
    });
  });

  assert.deepEqual(seen, [], "a corrupt primary state must read as null, not fall back to a stale working state");
});

test("background refresh reads the debounce state through the fallback independently of the same-frame path", async () => {
  const fixture = homeFixture();
  writeCache(fixture.legacyPath, 0.4, 10_000);
  // lastActivityAt inside the 5s window suppresses the same-frame refresh, so only the background
  // trigger can act on this state. It can only see "working" through the fallback.
  writeRefreshState(fixture.legacyPath, "working", 1_000);
  const seen: string[] = [];

  await runInHome(fixture, async () => {
    await runCli(["statusline"], {
      stdin: Readable.from([statuslinePayload("idle")]),
      stdout: () => {},
      stderr: () => {},
      refreshQuota: async (cachePath: string) => {
        seen.push(cachePath);
        return { ok: true, message: "refreshed" };
      }
    });
  });

  assert.deepEqual(seen, [], "the same-frame refresh must stay suppressed by the 5s debounce");
  assert.equal(await waitForSpawn(fixture.markerPath), true, "the background trigger must see the fallback state");
});

test("the post-refresh state is rebuilt from the payload and never inherits legacy fields", async () => {
  const fixture = homeFixture();
  writeCache(fixture.legacyPath, 0.4, 10_000);
  fs.mkdirSync(path.dirname(fixture.legacyPath), { recursive: true });
  fs.writeFileSync(`${fixture.legacyPath}.statusline.json`, JSON.stringify({
    conversationId: "old-conv",
    agentState: "working",
    lastActivityAt: new Date(Date.now() - 60_000).toISOString()
  }), "utf8");

  await runInHome(fixture, async () => {
    await runCli(["statusline"], {
      stdin: Readable.from([statuslinePayload("idle")]),
      stdout: () => {},
      stderr: () => {},
      refreshQuota: async (cachePath: string) => {
        writeCache(cachePath, 0.1, 0);
        return { ok: true, message: "refreshed" };
      }
    });
  });

  const written = JSON.parse(fs.readFileSync(`${fixture.writePath}.statusline.json`, "utf8"));
  assert.equal(written.conversationId, "conv-1");
  assert.equal(written.agentState, "idle");
  assert.ok(
    Date.now() - new Date(written.lastActivityAt).getTime() < 5_000,
    "lastActivityAt must be stamped fresh, not inherited from the legacy companion"
  );
});

test("the cache directory and state file are not world-readable", async () => {
  const fixture = homeFixture();
  writeCache(fixture.legacyPath, 0.4, 60_000);

  await runStatuslineInHome(fixture, statuslinePayload());

  const dirMode = fs.statSync(path.dirname(fixture.writePath)).mode & 0o777;
  const stateMode = fs.statSync(`${fixture.writePath}.statusline.json`).mode & 0o777;
  assert.equal(dirMode, 0o700, "the cache dir holds quota and conversation state, so it must be private");
  assert.equal(stateMode, 0o600, "the state file records the conversation id and agent state");
});

test("a same-frame repair does not also spawn a background refresh", async () => {
  const fixture = homeFixture();
  fs.mkdirSync(path.dirname(fixture.writePath), { recursive: true });
  fs.writeFileSync(fixture.writePath, "{ truncated", "utf8");
  writeCache(fixture.legacyPath, 0.4, 10_000);
  writeRefreshState(fixture.legacyPath, "working", 60_000);
  const seen: string[] = [];

  await runInHome(fixture, async () => {
    await runCli(["statusline"], {
      stdin: Readable.from([statuslinePayload("idle")]),
      stdout: () => {},
      stderr: () => {},
      refreshQuota: async (cachePath: string) => {
        seen.push(cachePath);
        writeCache(cachePath, 0.1, 0);
        return { ok: true, message: "refreshed" };
      }
    });
  });

  assert.deepEqual(seen, [fixture.writePath], "the same-frame refresh already rewrote the corrupt cache");
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(
    fs.existsSync(fixture.markerPath),
    false,
    "the repair was already done in-frame, so no second probe should be spawned"
  );
});

test("quota refresh targets the write path and leaves a legacy lock alone", async () => {
  const fixture = homeFixture();
  fs.mkdirSync(path.dirname(fixture.legacyPath), { recursive: true });
  fs.writeFileSync(`${fixture.legacyPath}.lock`, new Date().toISOString(), "utf8");
  const seen: string[] = [];

  await runInHome(fixture, async () => {
    const code = await runCli(["quota", "refresh"], {
      stdout: () => {},
      stderr: () => {},
      refreshQuota: async (cachePath: string) => {
        seen.push(cachePath);
        return { ok: true, message: "refreshed" };
      }
    });
    assert.equal(code, 0);
  });

  assert.deepEqual(seen, [fixture.writePath], "quota refresh must write the cache to the write path");
  assert.equal(fs.existsSync(`${fixture.legacyPath}.lock`), true, "a legacy lock must never be unlinked");
});

function worktreeFixture(): { repo: string; worktree: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const repo = path.join(root, "repo");
  const worktree = path.join(root, "wt");
  fs.mkdirSync(repo);
  execFileSync("git", ["init", "-q"], { cwd: repo });
  execFileSync("git", ["config", "user.email", "agy-hud@example.invalid"], { cwd: repo });
  execFileSync("git", ["config", "user.name", "agy-hud"], { cwd: repo });
  fs.writeFileSync(path.join(repo, "file.txt"), "x\n");
  execFileSync("git", ["add", "file.txt"], { cwd: repo });
  execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: repo });
  execFileSync("git", ["branch", "-m", "main"], { cwd: repo });
  execFileSync("git", ["branch", "wt-branch"], { cwd: repo });
  execFileSync("git", ["worktree", "add", "-q", worktree, "wt-branch"], { cwd: repo });
  return { repo, worktree };
}

function detachedRepoFixture(): string {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
  fs.writeFileSync(path.join(repo, ".git", "HEAD"), "abcdef1234567890\n");
  return repo;
}

test("renderStatusline uses payload VCS branch", () => {
  const payload = `{
    "cwd": "agy-hud",
    "model": {"display_name": "Gemini 3.5 Flash (High)"},
    "context_window": {"used_percentage": 12},
    "agent_state": "idle",
    "plan_tier": "Google AI Pro",
    "terminal_width": 120,
    "vcs": {"type": "git", "branch": "main"}
  }`;

  const out = renderStatusline(payload, defaultConfig(), null);
  assert.match(strip(out), / main/);
  assert.match(out, /\x1b\[35m main/);
});

test("renderStatusline finds git branch from workspace project dir", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  fs.mkdirSync(path.join(repo, ".git"));
  fs.writeFileSync(path.join(repo, ".git", "HEAD"), "ref: refs/heads/main\n");
  const payload = `{
    "cwd": "agy-hud",
    "workspace": {"project_dir": "${repo}"},
    "model": {"display_name": "Gemini 3.5 Flash (High)"},
    "context_window": {"used_percentage": 12},
    "agent_state": "idle",
    "plan_tier": "Google AI Pro",
    "terminal_width": 120,
    "vcs": {"type": "git"}
  }`;

  assert.match(strip(renderStatusline(payload, defaultConfig(), null)), / main/);
});

test("renderStatusline prefers current worktree over stale payload VCS branch", () => {
  const { repo, worktree } = worktreeFixture();
  const payload = JSON.stringify({
    cwd: worktree,
    workspace: { project_dir: repo, current_dir: worktree },
    model: { display_name: "Gemini 3.5 Flash (High)" },
    context_window: { used_percentage: 12 },
    agent_state: "idle",
    plan_tier: "Google AI Pro",
    terminal_width: 120,
    vcs: { type: "git", branch: "main", root: repo }
  });

  assert.match(strip(renderStatusline(payload, defaultConfig(), null)), / wt-branch/);
});

test("renderStatusline prefers workspace current dir over project dir for worktrees", () => {
  const { repo, worktree } = worktreeFixture();
  const payload = JSON.stringify({
    cwd: worktree,
    workspace: { project_dir: repo, current_dir: worktree },
    model: { display_name: "Gemini 3.5 Flash (High)" },
    context_window: { used_percentage: 12 },
    agent_state: "idle",
    plan_tier: "Google AI Pro",
    terminal_width: 120,
    vcs: { type: "git" }
  });

  assert.match(strip(renderStatusline(payload, defaultConfig(), null)), / wt-branch/);
});

test("renderStatusline uses payload VCS branch before detached process cwd fallback", () => {
  const repo = detachedRepoFixture();
  const old = process.cwd();
  process.chdir(repo);
  try {
    const payload = JSON.stringify({
      cwd: path.basename(repo),
      model: { display_name: "Gemini 3.5 Flash (High)" },
      context_window: { used_percentage: 12 },
      agent_state: "idle",
      plan_tier: "Google AI Pro",
      terminal_width: 120,
      vcs: { type: "git", branch: "main" }
    });

    assert.match(strip(renderStatusline(payload, defaultConfig(), null)), / main/);
  } finally {
    process.chdir(old);
  }
});

test("renderStatusline uses workspace project dir before detached process cwd fallback", () => {
  const detachedRepo = detachedRepoFixture();
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  fs.mkdirSync(path.join(project, ".git"));
  fs.writeFileSync(path.join(project, ".git", "HEAD"), "ref: refs/heads/main\n");
  const old = process.cwd();
  process.chdir(detachedRepo);
  try {
    const payload = JSON.stringify({
      cwd: path.basename(detachedRepo),
      workspace: { project_dir: project },
      model: { display_name: "Gemini 3.5 Flash (High)" },
      context_window: { used_percentage: 12 },
      agent_state: "idle",
      plan_tier: "Google AI Pro",
      terminal_width: 120,
      vcs: { type: "git" }
    });

    assert.match(strip(renderStatusline(payload, defaultConfig(), null)), / main/);
  } finally {
    process.chdir(old);
  }
});

test("renderStatusline uses process cwd when payload cwd basename matches", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  fs.mkdirSync(path.join(repo, ".git"));
  fs.writeFileSync(path.join(repo, ".git", "HEAD"), "ref: refs/heads/main\n");
  const old = process.cwd();
  process.chdir(repo);
  try {
    const payload = `{
      "cwd": "${path.basename(repo)}",
      "model": {"display_name": "Gemini 3.5 Flash (High)"},
      "context_window": {"used_percentage": 12},
      "agent_state": "idle",
      "plan_tier": "Google AI Pro",
      "terminal_width": 120
    }`;
    assert.match(strip(renderStatusline(payload, defaultConfig(), null)), / main/);
  } finally {
    process.chdir(old);
  }
});

test("renderStatusline uses explicit git branch env", () => {
  const old = process.env.AGY_HUD_GIT_BRANCH;
  process.env.AGY_HUD_GIT_BRANCH = "main";
  try {
    const payload = `{
      "cwd": "not-a-repo",
      "model": {"display_name": "Gemini 3.5 Flash (High)"},
      "context_window": {"used_percentage": 12},
      "agent_state": "idle",
      "plan_tier": "Google AI Pro",
      "terminal_width": 120
    }`;
    assert.match(strip(renderStatusline(payload, defaultConfig(), null)), / main/);
  } finally {
    if (old === undefined) delete process.env.AGY_HUD_GIT_BRANCH;
    else process.env.AGY_HUD_GIT_BRANCH = old;
  }
});

test("renderStatusline does not show git segment when branch cannot be resolved", () => {
  const payload = `{
    "cwd": "not-a-repo",
    "model": {"display_name": "Gemini 3.5 Flash (High)"},
    "context_window": {"used_percentage": 12},
    "agent_state": "idle",
    "plan_tier": "Google AI Pro",
    "terminal_width": 120
  }`;

  assert.doesNotMatch(strip(renderStatusline(payload, defaultConfig(), null)), //);
});

test("renderStatusline fallbacks for empty and malformed input", () => {
  for (const input of ["", "not json", "{'bad':"]) {
    assert.equal(renderStatusline(input, defaultConfig(), null), "agy-hud");
  }
});

const packageVersion = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8")
).version as string;

test("quota cache write path honors XDG_CACHE_HOME", () => {
  withEnv({ AGY_HUD_QUOTA_CACHE: undefined, XDG_CACHE_HOME: "/tmp/xdg-cache", HOME: "/tmp/home" }, () => {
    assert.equal(quotaCacheWritePath(), path.join("/tmp/xdg-cache", "agy-hud", "quota_cache.json"));
  });
});

test("quota cache write path falls back to ~/.cache when XDG_CACHE_HOME is unset", () => {
  withEnv({ AGY_HUD_QUOTA_CACHE: undefined, XDG_CACHE_HOME: undefined, HOME: "/tmp/home" }, () => {
    assert.equal(quotaCacheWritePath(), path.join("/tmp/home", ".cache", "agy-hud", "quota_cache.json"));
  });
});

test("AGY_HUD_QUOTA_CACHE overrides the write path and is the only read candidate", () => {
  withEnv({ AGY_HUD_QUOTA_CACHE: "/tmp/explicit/quota_cache.json", XDG_CACHE_HOME: undefined, HOME: "/tmp/home" }, () => {
    assert.equal(quotaCacheWritePath(), "/tmp/explicit/quota_cache.json");
    assert.deepEqual(quotaCacheReadCandidates(), ["/tmp/explicit/quota_cache.json"]);
  });
});

test("a relative XDG_CACHE_HOME is ignored, per the XDG spec", () => {
  // A relative value would make the cache follow the working directory: one cache, lock, and probe
  // per project, written into whatever tree the CLI happens to be rendering in.
  withEnv({ AGY_HUD_QUOTA_CACHE: undefined, XDG_CACHE_HOME: ".cache", HOME: "/tmp/home" }, () => {
    assert.equal(quotaCacheWritePath(), path.join("/tmp/home", ".cache", "agy-hud", "quota_cache.json"));
  });
});

test("quota cache read candidates list the new path before the legacy path", () => {
  withEnv({ AGY_HUD_QUOTA_CACHE: undefined, XDG_CACHE_HOME: undefined, HOME: "/tmp/home" }, () => {
    assert.deepEqual(quotaCacheReadCandidates(), [
      path.join("/tmp/home", ".cache", "agy-hud", "quota_cache.json"),
      path.join("/tmp/home", legacyCacheRelative)
    ]);
  });
});

// These run the CLI in a subprocess, which walks the real statusline path: it loads the cache,
// writes the debounce state and the lock, and can spawn a detached refresh. Without an override it
// would do all of that against the developer's real home directory.
function sandboxedEnv(): NodeJS.ProcessEnv {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-sandbox-"));
  return { ...process.env, AGY_HUD_QUOTA_CACHE: path.join(dir, "quota_cache.json") };
}

test("CLI version prints package version and empty stdin prints agy-hud", () => {
  const entry = path.join(__dirname, "..", "src", "main.js");
  const env = sandboxedEnv();
  assert.equal(execFileSync(process.execPath, [entry, "version"], { encoding: "utf8", env }), `${packageVersion}\n`);
  assert.equal(execFileSync(process.execPath, [entry, "statusline"], { input: "", encoding: "utf8", env }), "agy-hud\n");
});

test("dist bundle CLI smoke test", () => {
  const entry = path.join(__dirname, "..", "..", "dist", "agy-hud.js");
  const env = sandboxedEnv();
  assert.equal(execFileSync(process.execPath, [entry, "version"], { encoding: "utf8", env }), `${packageVersion}\n`);
  assert.equal(execFileSync(process.execPath, [entry, "statusline"], { input: "", encoding: "utf8", env }), "agy-hud\n");
});

// Antigravity CLI can leave the status line's stdin open after writing the payload, or never write
// it at all (antigravity-cli#698). A status line that waits for EOF is then killed and, after 30
// kills in a row, switched off. These run the real entry point with the pipe held open.
async function runWithStdinHeldOpen(
  input: string,
  env: NodeJS.ProcessEnv
): Promise<{ exited: boolean; code: number | null; stdout: string; elapsedMs: number }> {
  const entry = path.join(__dirname, "..", "src", "main.js");
  const child = childProcess.spawn(process.execPath, [entry, "statusline"], { env, stdio: ["pipe", "pipe", "ignore"] });
  let stdout = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", chunk => { stdout += chunk; });
  const started = performance.now();
  if (input !== "") child.stdin.write(input);
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  try {
    const exited = await Promise.race([
      // "close", not "exit": only then has all of the child's stdout been delivered.
      new Promise<true>(resolve => child.once("close", () => resolve(true))),
      new Promise<false>(resolve => { watchdog = setTimeout(() => resolve(false), 4000); })
    ]);
    return { exited, code: child.exitCode, stdout, elapsedMs: performance.now() - started };
  } finally {
    clearTimeout(watchdog);
    child.stdin.destroy();
    if (child.exitCode === null) child.kill("SIGKILL");
  }
}

test("statusline renders and exits when the CLI keeps stdin open after the payload", async () => {
  const result = await runWithStdinHeldOpen(statuslinePayload("idle"), sandboxedEnv());
  assert.equal(result.exited, true, "the status line must not wait for an EOF that never comes");
  assert.equal(result.code, 0);
  assert.match(strip(result.stdout), /3\.5 Flash High/, "the payload that did arrive must be rendered");
  assert.ok(result.elapsedMs < 2000, `took ${Math.round(result.elapsedMs)} ms`);
});

test("statusline gives up on stdin that stays open and empty", async () => {
  const result = await runWithStdinHeldOpen("", sandboxedEnv());
  assert.equal(result.exited, true, "an open, silent stdin must not hold the status line until it is killed");
  assert.equal(result.code, 0);
  assert.equal(result.stdout, "agy-hud\n");
});

test("the nested /usage status line also stops waiting on an open stdin", async () => {
  const result = await runWithStdinHeldOpen("", { ...sandboxedEnv(), AGY_HUD_NESTED: "1" });
  assert.equal(result.exited, true);
  assert.equal(result.code, 0);
  assert.equal(result.stdout, "");
});

test("statusline waits for a payload that arrives in pieces", { timeout: 3000 }, async () => {
  const fixture = homeFixture();
  const payload = statuslinePayload("idle");
  const stdin = new PassThrough();
  stdin.write(payload.slice(0, 20));
  setTimeout(() => stdin.write(payload.slice(20)), 30);
  let out = "";
  await runInHome(fixture, async () => {
    const code = await runCli(["statusline"], { stdin, stdout: chunk => { out += chunk; }, stderr: () => {}, stdinTimeoutMs: 500 });
    assert.equal(code, 0);
  });
  assert.match(strip(out), /3\.5 Flash High/, "a partial payload must not be rendered as if it were complete");
});

test("statusline stdin wait defaults to one second", () => {
  assert.equal(stdinTimeoutMs, 1000);
});

test("CLI quota refresh does not fall through to usage", async () => {
  let stdout = "";
  let stderr = "";

  // Without an override, the lock cleanup in the quota refresh command would unlink a lock at the
  // real default cache path, which may belong to a live refresh on the developer's machine.
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-sandbox-"));
  const oldCacheEnv = process.env.AGY_HUD_QUOTA_CACHE;
  process.env.AGY_HUD_QUOTA_CACHE = path.join(sandbox, "quota_cache.json");

  const code = await runCli(["quota", "refresh"], {
    stdout: chunk => {
      stdout += chunk;
    },
    stderr: chunk => {
      stderr += chunk;
    },
    refreshQuota: async () => ({
      ok: true,
      message: "Successfully cached processed quota data to /tmp/quota_cache.json",
      summary: "- Gemini 3.5 Flash (High)     : Usage  58% | Reset 2026-05-20T08:00:00Z"
    })
  }).finally(() => {
    if (oldCacheEnv === undefined) delete process.env.AGY_HUD_QUOTA_CACHE;
    else process.env.AGY_HUD_QUOTA_CACHE = oldCacheEnv;
  });

  assert.equal(code, 0);
  assert.match(stdout, /Gemini 3\.5 Flash \(High\)/);
  assert.match(stderr, /\[quota_probe\] Successfully cached processed quota data/);
  assert.doesNotMatch(stderr, /usage:/);
});

test("quota cache refresh detects stale and legacy cache shapes", () => {
  const now = new Date("2026-05-20T04:10:00Z");

  assert.equal(quotaCacheNeedsRefresh(null, now), true);
  assert.equal(quotaCacheNeedsRefresh({ timestamp: "not-a-date", models: {} }, now), true);
  assert.equal(quotaCacheNeedsRefresh({ timestamp: "2026-05-20T04:00:00Z", models: {} }, now), true);
  assert.equal(quotaCacheNeedsRefresh({
    timestamp: "2026-05-20T04:09:40Z",
    models: {
      "Gemini 3.5 Flash (High)": {
        remainingFraction: 0.8,
        resetTime: "2026-05-20T05:00:00Z"
      }
    }
  }, now), true);

  assert.equal(quotaCacheNeedsRefresh({
    timestamp: "2026-05-20T04:09:50Z",
    models: {
      "Gemini 3.5 Flash (High)": {
        remainingFraction: 0.8,
        resetTime: "2026-05-20T05:00:00Z"
      }
    }
  }, now), false);

  // Untouched quota (all 1.0) should refresh after 30 seconds
  const untouchedCache = {
    timestamp: "2026-05-20T04:09:00Z", // 1 minute ago
    models: {
      "Gemini 3.5 Flash (High)": {
        remainingFraction: 1.0,
        resetTime: "2026-05-20T05:00:00Z"
      }
    }
  };
  assert.equal(quotaCacheNeedsRefresh(untouchedCache, now), true); // 1 min > 30s -> true

  const untouchedFreshCache = {
    timestamp: "2026-05-20T04:09:45Z", // 15 seconds ago
    models: {
      "Gemini 3.5 Flash (High)": {
        remainingFraction: 1.0,
        resetTime: "2026-05-20T05:00:00Z"
      }
    }
  };
  assert.equal(quotaCacheNeedsRefresh(untouchedFreshCache, now), false); // 15s < 30s -> false
});

test("statusline triggers immediate refresh after live conversation starts with untouched fresh cache", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const cachePath = path.join(dir, "quota_cache.json");
  const probePath = path.join(dir, "spawn-probe.sh");
  const markerPath = path.join(dir, "spawned.txt");
  const oldCacheEnv = process.env.AGY_HUD_QUOTA_CACHE;
  const oldArgv0 = process.argv[0];

  fs.writeFileSync(cachePath, JSON.stringify({
    timestamp: new Date(Date.now() - 10_000).toISOString(),
    models: {
      "Gemini 3.5 Flash (High)": {
        remainingFraction: 1,
        resetTime: "2026-05-20T08:00:00Z"
      }
    }
  }), "utf8");
  fs.writeFileSync(probePath, `#!/bin/sh
echo "$@" >> "${markerPath}"
`, { encoding: "utf8", mode: 0o755 });

  process.env.AGY_HUD_QUOTA_CACHE = cachePath;
  process.argv[0] = probePath;

  try {
    const payload = JSON.stringify({
      cwd: "agy-hud",
      conversation_id: "conv-1",
      model: { display_name: "Gemini 3.5 Flash (High)" },
      context_window: { used_percentage: 12 },
      agent_state: "thinking",
      plan_tier: "Google AI Pro",
      terminal_width: 120
    });

    const code = await runCli(["statusline"], {
      stdin: Readable.from([payload]),
      stdout: () => {},
      stderr: () => {}
    });

    assert.equal(code, 0);

    for (let i = 0; i < 20 && !fs.existsSync(markerPath); i += 1) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }

    assert.equal(fs.existsSync(markerPath), true);
  } finally {
    process.argv[0] = oldArgv0;
    if (oldCacheEnv === undefined) delete process.env.AGY_HUD_QUOTA_CACHE;
    else process.env.AGY_HUD_QUOTA_CACHE = oldCacheEnv;
  }
});

test("statusline refreshes when active model has untouched quota in mixed cache", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const cachePath = path.join(dir, "quota_cache.json");
  const probePath = path.join(dir, "spawn-probe.sh");
  const markerPath = path.join(dir, "spawned.txt");
  const oldCacheEnv = process.env.AGY_HUD_QUOTA_CACHE;
  const oldArgv0 = process.argv[0];

  fs.writeFileSync(cachePath, JSON.stringify({
    timestamp: new Date(Date.now() - 10_000).toISOString(),
    models: {
      "Gemini 3.5 Flash (High)": {
        remainingFraction: 0.4,
        resetTime: "2026-05-20T05:00:00Z"
      },
      "Claude Opus 4.6 (Thinking)": {
        remainingFraction: 1,
        resetTime: "2026-05-20T08:00:00Z"
      }
    }
  }), "utf8");
  fs.writeFileSync(probePath, `#!/bin/sh
echo "$@" >> "${markerPath}"
`, { encoding: "utf8", mode: 0o755 });

  process.env.AGY_HUD_QUOTA_CACHE = cachePath;
  process.argv[0] = probePath;

  try {
    const payload = JSON.stringify({
      cwd: "agy-hud",
      conversation_id: "conv-opus",
      model: { display_name: "Claude Opus 4.6 (Thinking)" },
      context_window: { used_percentage: 12 },
      agent_state: "thinking",
      plan_tier: "Google AI Pro",
      terminal_width: 120
    });

    const code = await runCli(["statusline"], {
      stdin: Readable.from([payload]),
      stdout: () => {},
      stderr: () => {}
    });

    assert.equal(code, 0);

    for (let i = 0; i < 20 && !fs.existsSync(markerPath); i += 1) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }

    assert.equal(fs.existsSync(markerPath), true);
  } finally {
    process.argv[0] = oldArgv0;
    if (oldCacheEnv === undefined) delete process.env.AGY_HUD_QUOTA_CACHE;
    else process.env.AGY_HUD_QUOTA_CACHE = oldCacheEnv;
  }
});

test("statusline refreshes when conversation settles after active work even with fresh consumed cache", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const cachePath = path.join(dir, "quota_cache.json");
  const markerPath = path.join(dir, "spawned.txt");
  const oldCacheEnv = process.env.AGY_HUD_QUOTA_CACHE;

  fs.writeFileSync(cachePath, JSON.stringify({
    timestamp: new Date().toISOString(),
    models: {
      "Claude Opus 4.6 (Thinking)": {
        remainingFraction: 0.52,
        resetTime: "2026-05-20T08:00:00Z"
      }
    }
  }), "utf8");
  fs.writeFileSync(`${cachePath}.statusline.json`, JSON.stringify({
    conversationId: "conv-opus",
    agentState: "working",
    lastActivityAt: new Date(Date.now() - 10_000).toISOString()
  }), "utf8");

  process.env.AGY_HUD_QUOTA_CACHE = cachePath;

  try {
    const payload = JSON.stringify({
      cwd: "agy-hud",
      conversation_id: "conv-opus",
      model: { display_name: "Claude Opus 4.6 (Thinking)" },
      context_window: { used_percentage: 12 },
      agent_state: "idle",
      plan_tier: "Google AI Pro",
      terminal_width: 120
    });

    const code = await runCli(["statusline"], {
      stdin: Readable.from([payload]),
      stdout: () => {},
      stderr: () => {},
      refreshQuota: async () => {
        fs.writeFileSync(markerPath, "refreshed\n", "utf8");
        return { ok: true, message: "refreshed" };
      }
    });

    assert.equal(code, 0);
    assert.equal(fs.existsSync(markerPath), true);
  } finally {
    if (oldCacheEnv === undefined) delete process.env.AGY_HUD_QUOTA_CACHE;
    else process.env.AGY_HUD_QUOTA_CACHE = oldCacheEnv;
  }
});

test("statusline renders refreshed quota on the same idle transition", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-"));
  const cachePath = path.join(dir, "quota_cache.json");
  const oldCacheEnv = process.env.AGY_HUD_QUOTA_CACHE;
  let stdout = "";

  fs.writeFileSync(cachePath, JSON.stringify({
    timestamp: new Date().toISOString(),
    models: {
      "Claude Opus 4.6 (Thinking)": {
        remainingFraction: 0.29,
        resetTime: "2026-06-27T09:48:56Z"
      }
    }
  }), "utf8");
  fs.writeFileSync(`${cachePath}.statusline.json`, JSON.stringify({
    conversationId: "conv-opus",
    agentState: "working",
    lastActivityAt: new Date(Date.now() - 10_000).toISOString()
  }), "utf8");

  process.env.AGY_HUD_QUOTA_CACHE = cachePath;

  try {
    const payload = JSON.stringify({
      cwd: "agy-hud",
      conversation_id: "conv-opus",
      model: { display_name: "Claude Opus 4.6 (Thinking)" },
      context_window: { used_percentage: 12 },
      agent_state: "idle",
      plan_tier: "Google AI Pro",
      terminal_width: 120,
      quota: {
        "3p-5h": {
          remaining_fraction: 0.29,
          reset_time: "2026-06-27T09:48:56Z"
        }
      }
    });

    const code = await runCli(["statusline"], {
      stdin: Readable.from([payload]),
      stdout: chunk => {
        stdout += chunk;
      },
      stderr: () => {},
      refreshQuota: async refreshPath => {
        fs.writeFileSync(refreshPath, JSON.stringify({
          timestamp: new Date().toISOString(),
          models: {
            "Claude Opus 4.6 (Thinking)": {
              remainingFraction: 0.03,
              resetTime: "2026-06-27T09:48:56Z"
            }
          }
        }), "utf8");
        return { ok: true, message: "refreshed" };
      }
    });

    assert.equal(code, 0);
    assert.match(strip(stdout), /3% left/);
    assert.doesNotMatch(strip(stdout), /29% left/);
  } finally {
    if (oldCacheEnv === undefined) delete process.env.AGY_HUD_QUOTA_CACHE;
    else process.env.AGY_HUD_QUOTA_CACHE = oldCacheEnv;
  }
});

test("doctor prints a human report and exits zero", async () => {
  let out = "";
  let err = "";
  const code = await runCli(["doctor"], {
    stdout: chunk => {
      out += chunk;
    },
    stderr: chunk => {
      err += chunk;
    },
    doctorDeps: {
      homedir: "/home/u",
      env: { TERM_PROGRAM: "iTerm.app" },
      configPaths: [],
      readFile: () => null,
      listDir: () => [],
      pluginList: () => null
    }
  });
  assert.equal(code, 0);
  assert.equal(err, "");
  assert.match(out, /agy-hud doctor/);
  assert.match(out, /Icon probe/);
  assert.match(out, /"show_icons": false/);
});

test("doctor --json emits a machine-readable report for agents", async () => {
  let out = "";
  const code = await runCli(["doctor", "--json"], {
    stdout: chunk => {
      out += chunk;
    },
    stderr: () => {},
    doctorDeps: {
      homedir: "/home/u",
      env: { SSH_CONNECTION: "10.0.0.2 51000 10.0.0.9 22" },
      configPaths: ["/home/u/.config/agy-hud/config.json"],
      readFile: p => (p === "/home/u/.config/agy-hud/config.json" ? '{"show_icons": false}' : null),
      listDir: () => [],
      pluginList: () => null
    }
  });
  assert.equal(code, 0);
  const report = JSON.parse(out);
  assert.equal(report.showIcons, false);
  assert.equal(report.remoteSession, true);
  assert.equal(report.configPath, "/home/u/.config/agy-hud/config.json");
  assert.equal(report.version, version);
});

test("doctor rejects unknown flags instead of silently ignoring them", async () => {
  let err = "";
  const code = await runCli(["doctor", "--nope"], {
    stdout: () => {},
    stderr: chunk => {
      err += chunk;
    }
  });
  assert.equal(code, 2);
  assert.match(err, /usage/);
});

test("usage lists doctor so it is discoverable", async () => {
  let err = "";
  await runCli(["help"], {
    stdout: () => {},
    stderr: chunk => {
      err += chunk;
    }
  });
  assert.match(err, /doctor/);
});

test("doctorDepsFromEnv reads the real environment without throwing", () => {
  const deps = doctorDepsFromEnv();
  assert.equal(deps.version, version);
  assert.equal(deps.nodeVersion, process.version);
  assert.ok(deps.configPaths.length > 0);
  // The plugin-directory candidates are exactly the bundle-relative entries the loader tries.
  assert.equal(deps.pluginConfigPaths.length, 2);
  for (const candidate of deps.pluginConfigPaths) {
    assert.ok(deps.configPaths.includes(candidate), `${candidate} must be a loader candidate`);
  }
  assert.deepEqual(deps.listDir("/definitely/not/a/font/dir"), []);
  assert.equal(deps.readFile("/definitely/not/a/file.json"), null);
});

// doctor runs in the user's workspace. On Windows a bare program name is looked up in the current
// directory before PATH, so a repository could ship an agy.exe that doctor would run; and a console
// program started from a host without a console opens a window unless hidden.
test("agy plugin list runs hidden and outside the current directory", t => {
  const seen: Array<{ file: string; options: childProcess.ExecFileSyncOptions }> = [];
  t.mock.method(childProcess, "execFileSync", (file: string, _args: string[], options: childProcess.ExecFileSyncOptions) => {
    seen.push({ file, options });
    return "[]";
  });
  assert.equal(doctorDepsFromEnv().pluginList?.(), "[]");
  assert.equal(seen.length, 1);
  assert.equal(seen[0].file, "agy");
  assert.equal(seen[0].options.windowsHide, true);
  assert.equal(seen[0].options.cwd, os.tmpdir());
});

test("doctorDepsFromEnv lists installed plugins through agy plugin list --json", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-plugin-list-"));
  const fake = path.join(dir, "agy");
  fs.writeFileSync(fake, '#!/bin/sh\nprintf \'[{"name":"agy-hud","version":"%s","path":"/p","enabled":true}]\' "$*"\n');
  fs.chmodSync(fake, 0o755);
  const oldPath = process.env.PATH;
  try {
    process.env.PATH = dir;
    const listed = doctorDepsFromEnv().pluginList?.() ?? null;
    assert.notEqual(listed, null);
    assert.equal(JSON.parse(listed!)[0].version, "plugin list --json");
    process.env.PATH = path.join(dir, "missing");
    assert.equal(doctorDepsFromEnv().pluginList?.() ?? null, null);
  } finally {
    if (oldPath === undefined) delete process.env.PATH;
    else process.env.PATH = oldPath;
  }
});

// Antigravity CLI 1.2.x rejects the loopback probe as unauthenticated. The rejection is recorded
// per CLI version so the HUD stops paying for a probe that cannot succeed, and retries on upgrade.
function versionedPayload(version: string | undefined, agentState = "idle"): string {
  const payload = JSON.parse(statuslinePayload(agentState)) as Record<string, unknown>;
  if (version !== undefined) payload.version = version;
  return JSON.stringify(payload);
}

function authRejectedPath(fixture: HomeFixture): string {
  return `${fixture.writePath}.auth-rejected.json`;
}

function writeAuthRejected(fixture: HomeFixture, cliVersion: string): void {
  fs.mkdirSync(path.dirname(fixture.writePath), { recursive: true });
  fs.writeFileSync(authRejectedPath(fixture), JSON.stringify({ cliVersion, rejectedAt: new Date().toISOString() }), "utf8");
}

async function runIdleTransition(fixture: HomeFixture, payload: string, result: { ok: boolean; message: string; authRejected?: boolean }): Promise<number> {
  let calls = 0;
  await runInHome(fixture, async () => {
    await runCli(["statusline"], {
      stdin: Readable.from([payload]),
      stdout: () => {},
      stderr: () => {},
      refreshQuota: async () => {
        calls += 1;
        return result;
      }
    });
  });
  return calls;
}

test("a same-frame auth rejection is recorded against the CLI version", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10_000);
  writeRefreshState(fixture.writePath, "working");

  const calls = await runIdleTransition(fixture, versionedPayload("1.2.11"), { ok: false, message: "rejected", authRejected: true });

  assert.equal(calls, 1);
  const marker = JSON.parse(fs.readFileSync(authRejectedPath(fixture), "utf8"));
  assert.equal(marker.cliVersion, "1.2.11");
  assert.equal(Number.isNaN(Date.parse(marker.rejectedAt)), false);
  assert.equal(fs.statSync(authRejectedPath(fixture)).mode & 0o077, 0, "the marker must stay private like the cache");
});

test("a recorded rejection moves the running CLI version to background /usage refreshes", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 24 * 60 * 60 * 1000);
  writeRefreshState(fixture.writePath, "working");
  writeAuthRejected(fixture, "1.2.11");

  const calls = await runIdleTransition(fixture, versionedPayload("1.2.11"), { ok: true, message: "refreshed" });

  assert.equal(calls, 0, "the same-frame loopback probe must be skipped");
  assert.equal(await waitForSpawn(fixture.markerPath), true, "the stale cache must start a background refresh");
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.match(fs.readFileSync(fixture.markerPath, "utf8"), /quota refresh --cli-version 1\.2\.11/);
});

test("a CLI upgrade retries the probe despite a rejection recorded for the old version", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10_000);
  writeRefreshState(fixture.writePath, "working");
  writeAuthRejected(fixture, "1.2.10");

  assert.equal(await runIdleTransition(fixture, versionedPayload("1.2.11"), { ok: true, message: "refreshed" }), 1);
});

test("a payload without a CLI version is never treated as rejected", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10_000);
  writeRefreshState(fixture.writePath, "working");
  writeAuthRejected(fixture, "1.2.11");

  assert.equal(await runIdleTransition(fixture, versionedPayload(undefined), { ok: true, message: "refreshed" }), 1);
});

test("the background probe is told which CLI version it is probing for", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 24 * 60 * 60 * 1000);

  await runStatuslineInHome(fixture, versionedPayload("1.2.11"));

  assert.equal(await waitForSpawn(fixture.markerPath), true);
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.match(fs.readFileSync(fixture.markerPath, "utf8"), /quota refresh --cli-version 1\.2\.11/);
});

test("an unsafe CLI version is not passed to the background probe", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 24 * 60 * 60 * 1000);

  await runStatuslineInHome(fixture, versionedPayload("1.2.11; rm -rf /"));

  assert.equal(await waitForSpawn(fixture.markerPath), true);
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.doesNotMatch(fs.readFileSync(fixture.markerPath, "utf8"), /--cli-version/);
});

type Outcome = { ok: boolean; message: string; authRejected?: boolean };
type UsageOutcomeStub = { ok: true; quota: Record<string, { remaining_fraction: number; reset_time: string }> } | { ok: false; message: string };

const usageOk: UsageOutcomeStub = { ok: true, quota: { "gemini-5h": { remaining_fraction: 0.7, reset_time: "2099-01-01T00:00:00Z" } } };
const usageFail: UsageOutcomeStub = { ok: false, message: "agy /usage failed: exit 1." };

async function runQuotaRefresh(fixture: HomeFixture, args: string[], loopback: Outcome, usage: UsageOutcomeStub = usageOk) {
  const calls = { loopback: 0, usage: 0 };
  const code = await runInHome(fixture, () => runCli(["quota", "refresh", ...args], {
    stdout: () => {}, stderr: () => {},
    refreshQuota: async () => { calls.loopback += 1; return loopback; },
    usageQuota: async () => { calls.usage += 1; return usage; }
  }));
  return { code, calls };
}

function readMarker(fixture: HomeFixture): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(authRejectedPath(fixture), "utf8"));
}

const rejected: Outcome = { ok: false, message: "rejected", authRejected: true };

test("quota refresh falls back to /usage after a rejection and records it only for a known CLI version", async () => {
  const fixture = homeFixture();

  const manual = await runQuotaRefresh(fixture, [], rejected);
  assert.equal(manual.code, 0);
  assert.deepEqual(manual.calls, { loopback: 1, usage: 1 });
  const cache = JSON.parse(fs.readFileSync(fixture.writePath, "utf8"));
  assert.equal(cache.source, "usage");
  assert.equal(cache.quota["gemini-5h"].remaining_fraction, 0.7);
  assert.equal(fs.statSync(fixture.writePath).mode & 0o077, 0, "the cache must stay private");
  assert.equal(fs.existsSync(authRejectedPath(fixture)), false, "without a version there is nothing to key the rejection on");

  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected)).code, 0);
  assert.equal(readMarker(fixture).cliVersion, "1.2.11");

  assert.equal((await runQuotaRefresh(fixture, [], { ok: true, message: "refreshed" })).code, 0);
  assert.equal(fs.existsSync(authRejectedPath(fixture)), false, "a successful loopback probe proves the rejection no longer holds");
});

test("a recorded rejection sends quota refresh straight to /usage, but only for that CLI version", async () => {
  const fixture = homeFixture();
  writeAuthRejected(fixture, "1.2.11");
  assert.deepEqual((await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected)).calls, { loopback: 0, usage: 1 });
  assert.deepEqual((await runQuotaRefresh(fixture, ["--cli-version", "1.2.12"], rejected)).calls, { loopback: 1, usage: 1 });
  assert.deepEqual((await runQuotaRefresh(fixture, [], { ok: true, message: "refreshed" })).calls, { loopback: 1, usage: 0 });
});

test("a loopback failure other than a rejection does not fall back to /usage", async () => {
  const fixture = homeFixture();
  const result = await runQuotaRefresh(fixture, ["--cli-version", "1.1.26"], { ok: false, message: "No running language_server or agy quota server found." });
  assert.equal(result.code, 2);
  assert.deepEqual(result.calls, { loopback: 1, usage: 0 });
});

test("quota refresh prints absolute amounts the way the HUD does", async () => {
  const fixture = homeFixture();
  let out = "";
  const code = await runInHome(fixture, () => runCli(["quota", "refresh"], {
    stdout: chunk => { out += chunk; },
    stderr: () => {},
    refreshQuota: async () => rejected,
    usageQuota: async () => ({ ok: true, quota: { "gemini-5h": { remaining_amount: 0.1 + 0.2, reset_time: "2099-01-01T00:00:00Z" } } })
  }));
  assert.equal(code, 0);
  assert.match(out, /gemini-5h 0\.3 left/);
});

test("quota refresh stamps the /usage cache with the query start time, not the later write time", async () => {
  const fixture = homeFixture();
  let duringQueryMs = 0;
  const code = await runInHome(fixture, () => runCli(["quota", "refresh"], {
    stdout: () => {},
    stderr: () => {},
    refreshQuota: async () => rejected,
    usageQuota: async () => {
      await new Promise(resolve => setTimeout(resolve, 40));
      duringQueryMs = Date.now();
      return usageOk;
    }
  }));
  assert.equal(code, 0);
  const cache = JSON.parse(fs.readFileSync(fixture.writePath, "utf8"));
  const writtenMs = Date.parse(cache.timestamp);
  assert.ok(Number.isFinite(writtenMs));
  assert.ok(writtenMs < duringQueryMs, `expected cache timestamp (${writtenMs}) before query completion (${duringQueryMs})`);
});

test("a failing /usage keeps the cache and backs off from 60 s, doubling to a 10-minute cap", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10_000);
  const before = fs.readFileSync(fixture.writePath, "utf8");
  writeAuthRejected(fixture, "1.2.11");
  const retryIn = () => Date.parse(String(readMarker(fixture).usageRetryAt)) - Date.now();

  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected, usageFail)).code, 2);
  assert.equal(fs.readFileSync(fixture.writePath, "utf8"), before);
  assert.equal(readMarker(fixture).usageFailures, 1);
  assert.ok(Math.abs(retryIn() - 60_000) < 5_000, String(retryIn()));

  await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected, usageFail);
  assert.equal(readMarker(fixture).usageFailures, 2);
  assert.ok(Math.abs(retryIn() - 120_000) < 5_000, String(retryIn()));

  fs.writeFileSync(authRejectedPath(fixture), JSON.stringify({ ...readMarker(fixture), usageFailures: 6 }));
  await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected, usageFail);
  assert.ok(Math.abs(retryIn() - 600_000) < 5_000, String(retryIn()));

  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected, usageOk)).code, 0);
  const marker = readMarker(fixture);
  assert.equal(marker.cliVersion, "1.2.11");
  assert.equal(marker.usageFailures, undefined);
  assert.equal(marker.usageRetryAt, undefined);
});

// agy renders the status line in print mode too, so the /usage child runs agy-hud several times per
// run. Print mode never shows it, so the bundle prints nothing, like hooks/status-line.sh, and must
// never start a refresh or disturb the interactive session's state.
test("a nested status line prints nothing and neither refreshes nor writes state", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 24 * 60 * 60 * 1000);
  writeRefreshState(fixture.writePath, "working");
  const stateBefore = fs.readFileSync(`${fixture.writePath}.statusline.json`, "utf8");
  process.env.AGY_HUD_NESTED = "1";
  let calls = 0;
  let out = "";
  try {
    await runInHome(fixture, () => runCli(["statusline"], {
      stdin: Readable.from([versionedPayload("1.2.11")]),
      stdout: chunk => { out += chunk; }, stderr: () => {},
      refreshQuota: async () => { calls += 1; return { ok: true, message: "refreshed" }; }
    }));
  } finally {
    delete process.env.AGY_HUD_NESTED;
  }
  assert.equal(calls, 0);
  assert.equal(out, "");
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(fs.existsSync(fixture.markerPath), false, "no background refresh");
  assert.equal(fs.readFileSync(`${fixture.writePath}.statusline.json`, "utf8"), stateBefore);
});

async function usageModeSpawns(prevState: string, agentState: string, cacheAgeMs: number, setup: (fixture: HomeFixture) => void = () => {}): Promise<boolean> {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, cacheAgeMs);
  writeRefreshState(fixture.writePath, prevState);
  writeAuthRejected(fixture, "1.2.11");
  setup(fixture);
  await runStatuslineInHome(fixture, versionedPayload("1.2.11", agentState));
  await new Promise(resolve => setTimeout(resolve, 250));
  return fs.existsSync(fixture.markerPath);
}

test("/usage refreshes follow the 60-second active and 5-minute idle floors", async () => {
  assert.equal(await usageModeSpawns("working", "working", 90_000), true, "working, cache 90 s old");
  assert.equal(await usageModeSpawns("working", "working", 30_000), false, "working, cache 30 s old");
  assert.equal(await usageModeSpawns("working", "idle", 90_000), true, "turn settled, cache 90 s old");
  assert.equal(await usageModeSpawns("working", "idle", 30_000), false, "turn settled, cache 30 s old");
  assert.equal(await usageModeSpawns("idle", "idle", 3 * 60_000), false, "idle, cache 3 min old");
  assert.equal(await usageModeSpawns("idle", "idle", 6 * 60_000), true, "idle, cache 6 min old");
  assert.equal(await usageModeSpawns("idle", "", 90_000), false, "no agent state reads as idle, not active");
});

test("/usage refreshes wait out the backoff", async () => {
  const future = new Date(Date.now() + 5 * 60_000).toISOString();
  assert.equal(await usageModeSpawns("working", "working", 10 * 60_000, fixture => {
    fs.writeFileSync(authRejectedPath(fixture), JSON.stringify({ cliVersion: "1.2.11", usageFailures: 2, usageRetryAt: future }));
  }), false);
});

test("/usage refreshes respect a live lock and take over a stale one", async () => {
  const lock = (ageMs: number) => (fixture: HomeFixture) => {
    const lockPath = `${fixture.writePath}.lock`;
    fs.writeFileSync(lockPath, new Date().toISOString());
    const when = new Date(Date.now() - ageMs);
    fs.utimesSync(lockPath, when, when);
  };
  assert.equal(await usageModeSpawns("working", "working", 10 * 60_000, lock(90_000)), false, "a 90 s old lock is live");
  assert.equal(await usageModeSpawns("working", "working", 10 * 60_000, lock(3 * 60_000)), true, "a 3 min old lock is stale");
});

function writeUsageCache(cachePath: string, ageMs: number): void {
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify({
    timestamp: new Date(Date.now() - ageMs).toISOString(), source: "usage", models: {},
    quota: { "gemini-5h": { remaining_fraction: 0.9, reset_time: "2099-01-01T00:00:00Z" } }
  }), "utf8");
}

test("a background refresh without a CLI version never falls back to /usage", async () => {
  const fixture = homeFixture();
  const result = await runQuotaRefresh(fixture, ["--background"], rejected);
  assert.equal(result.code, 2);
  assert.deepEqual(result.calls, { loopback: 1, usage: 0 });
});

test("a background refresh paces /usage itself: a fresh /usage cache or a pending backoff skips it", async () => {
  const fixture = homeFixture();
  writeAuthRejected(fixture, "1.2.11");
  writeUsageCache(fixture.writePath, 20_000);
  const holdLock = () => fs.writeFileSync(`${fixture.writePath}.lock`, "token-a");
  const background = ["--cli-version", "1.2.11", "--background", "--lock-token", "token-a"];
  holdLock();
  const fresh = await runQuotaRefresh(fixture, background, rejected);
  assert.equal(fresh.code, 0);
  assert.deepEqual(fresh.calls, { loopback: 0, usage: 0 });

  writeUsageCache(fixture.writePath, 10 * 60_000);
  fs.writeFileSync(authRejectedPath(fixture), JSON.stringify({ cliVersion: "1.2.11", usageFailures: 1, usageRetryAt: new Date(Date.now() + 60_000).toISOString() }));
  holdLock();
  assert.deepEqual((await runQuotaRefresh(fixture, background, rejected)).calls, { loopback: 0, usage: 0 });

  assert.deepEqual((await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected)).calls, { loopback: 0, usage: 1 }, "a manual refresh is not paced");
});

test("only the refresh holding the lock token removes the lock", async () => {
  const fixture = homeFixture();
  const lockPath = `${fixture.writePath}.lock`;
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  fs.writeFileSync(lockPath, "token-a");
  const ok: Outcome = { ok: true, message: "refreshed" };

  await runQuotaRefresh(fixture, [], ok);
  assert.equal(fs.existsSync(lockPath), true, "a manual refresh holds no lock and must not remove one");
  await runQuotaRefresh(fixture, ["--background", "--lock-token", "token-b"], ok);
  assert.equal(fs.existsSync(lockPath), true, "a refresh must not remove a lock another refresh took over");
  await runQuotaRefresh(fixture, ["--background", "--lock-token", "token-a"], ok);
  assert.equal(fs.existsSync(lockPath), false);
});

test("the background refresh is spawned with its lock token", async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10 * 60_000);
  writeRefreshState(fixture.writePath, "working");
  writeAuthRejected(fixture, "1.2.11");
  await runStatuslineInHome(fixture, versionedPayload("1.2.11", "working"));
  assert.equal(await waitForSpawn(fixture.markerPath), true);
  await new Promise(resolve => setTimeout(resolve, 50));
  const token = fs.readFileSync(`${fixture.writePath}.lock`, "utf8");
  assert.match(fs.readFileSync(fixture.markerPath, "utf8"), new RegExp(`--background --lock-token ${token}`));
  assert.equal(fs.statSync(`${fixture.writePath}.lock`).mode & 0o077, 0);
});

test("a Bun HUD starts the background refresh with the plugin's Bun configuration", async t => {
  const calls = captureSpawn(t);
  Object.defineProperty(process.versions, "bun", { value: "1.4.0", configurable: true });
  t.after(() => Reflect.deleteProperty(process.versions, "bun"));
  const fixture = homeFixture();
  t.after(() => fs.rmSync(fixture.home, { recursive: true, force: true }));
  writeCache(fixture.writePath, 0.4, 10 * 60_000);
  writeRefreshState(fixture.writePath, "working");
  writeAuthRejected(fixture, "1.2.11");
  await runStatuslineInHome(fixture, versionedPayload("1.2.11", "working"));
  assert.equal(await waitForSpawn(fixture.markerPath), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].file, fixture.probePath);
  const entry = path.resolve(__dirname, "../src/main.js");
  assert.deepEqual(calls[0].args.slice(0, 4), [
    `--config=${path.resolve(path.dirname(entry), "../bunfig.toml")}`, entry, "quota", "refresh"
  ]);
});

// The background refresh is detached, so it outlives the status-line run. windowsHide is a guard against
// a console window on Windows; agy's own console is handled in runAgy.
test("the background refresh is spawned without a console window", async t => {
  const calls = captureSpawn(t);
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10 * 60_000);
  writeRefreshState(fixture.writePath, "working");
  writeAuthRejected(fixture, "1.2.11");
  await runStatuslineInHome(fixture, versionedPayload("1.2.11", "working"));
  assert.equal(await waitForSpawn(fixture.markerPath), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.detached, true);
  assert.equal(calls[0].options.windowsHide, true);
});

test("a /usage success whose cache write fails still backs off", async () => {
  const fixture = homeFixture();
  writeAuthRejected(fixture, "1.2.11");
  fs.mkdirSync(fixture.writePath, { recursive: true });
  const result = await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected, usageOk);
  assert.equal(result.code, 2);
  assert.equal(readMarker(fixture).usageFailures, 1);
});

// On the first refusal of a version, the loopback path's lock is not exclusive, so two background
// children can both reach /usage. Only the one whose token is still in the lock may run it.
test("a background refresh runs /usage only while it still owns the lock", async () => {
  const fixture = homeFixture();
  const lockPath = `${fixture.writePath}.lock`;
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const args = ["--cli-version", "1.2.11", "--background", "--lock-token", "token-a"];

  fs.writeFileSync(lockPath, "token-b");
  const displaced = await runQuotaRefresh(fixture, args, rejected);
  assert.deepEqual(displaced.calls, { loopback: 1, usage: 0 }, "a refresh whose lock was taken over must not run /usage");
  assert.equal(fs.readFileSync(lockPath, "utf8"), "token-b", "and must leave the new owner's lock alone");

  fs.writeFileSync(lockPath, "token-a");
  assert.deepEqual((await runQuotaRefresh(fixture, args, rejected)).calls, { loopback: 0, usage: 1 });
  assert.equal(fs.existsSync(lockPath), false);

  // The winner of a first refusal: no marker yet, so it probes loopback, is refused, still owns the
  // lock, and falls through to /usage.
  const first = homeFixture();
  const firstLock = `${first.writePath}.lock`;
  fs.mkdirSync(path.dirname(firstLock), { recursive: true });
  fs.writeFileSync(firstLock, "token-a");
  const winner = await runQuotaRefresh(first, args, rejected);
  assert.deepEqual(winner.calls, { loopback: 1, usage: 1 });
  assert.equal(winner.code, 0);
  assert.equal(fs.existsSync(firstLock), false);
});
