import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { PassThrough, Readable } from "node:stream";
import { strip } from "../src/ansi";
import { defaultConfig } from "../src/config";
import { RefreshResult, refreshQuota } from "../src/quotaProbe";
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
import childProcess, { execFileSync, spawnSync } from "node:child_process";
import { captureSpawn, fakeChild } from "./spawnCapture";
import { writeFakeExecutable } from "./fakeExecutable";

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
        resetTime: new Date(Date.now() + 3600000).toISOString()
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
      assert.equal(fs.existsSync(authRejectedDirPath(fixture)), false, "a timeout must not create a per-version marker");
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

test("renderStatusline survives process.cwd() EPERM and falls back to env branch", t => {
  // An existing directory outside any repository, so the payload cwd yields no branch and the
  // process.cwd() comparison is reached.
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-project-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  t.mock.method(process, "cwd", () => {
    throw Object.assign(new Error("EPERM: operation not permitted, uv_cwd"), { code: "EPERM" });
  });
  const payload = JSON.stringify({
    cwd,
    model: { display_name: "Gemini 3.5 Flash (High)" },
    context_window: { used_percentage: 12 },
    agent_state: "idle",
    plan_tier: "Google AI Pro",
    terminal_width: 120
  });

  withEnv({ AGY_HUD_GIT_BRANCH: undefined }, () => {
    const out = strip(renderStatusline(payload, defaultConfig(), null));
    assert.match(out, /3\.5 Flash High/);
    assert.doesNotMatch(out, //);
  });

  withEnv({ AGY_HUD_GIT_BRANCH: "main" }, () => {
    const out = strip(renderStatusline(payload, defaultConfig(), null));
    assert.match(out, / main/);
  });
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
        resetTime: new Date(Date.now() + 3600000).toISOString()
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
          reset_time: new Date(Date.now() + 3600000).toISOString()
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
              resetTime: new Date(Date.now() + 3600000).toISOString()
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

function authRejectedDirPath(fixture: HomeFixture): string {
  return `${fixture.writePath}.auth-rejected.d`;
}

function authRejectedVersionPath(fixture: HomeFixture, cliVersion: string): string {
  return path.join(authRejectedDirPath(fixture), `${Buffer.from(cliVersion, "utf8").toString("hex")}.json`);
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
  const versionPath = authRejectedVersionPath(fixture, "1.2.11");
  const entry = JSON.parse(fs.readFileSync(versionPath, "utf8")) as { rejectedAt: string; reason: string };
  assert.equal(entry.reason, "auth");
  assert.equal(Number.isNaN(Date.parse(entry.rejectedAt)), false);
  assert.equal(fs.statSync(authRejectedDirPath(fixture)).mode & 0o777, 0o700, "the marker dir must be 0700");
  assert.equal(fs.statSync(versionPath).mode & 0o077, 0, "the marker must stay private like the cache");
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

function readMarker(fixture: HomeFixture, cliVersion = "1.2.11"): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(authRejectedVersionPath(fixture, cliVersion), "utf8")) as Record<string, unknown>;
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
  assert.equal(fs.existsSync(authRejectedDirPath(fixture)), false, "without a version there is nothing to key the rejection on");

  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected)).code, 0);
  assert.equal(typeof readMarker(fixture, "1.2.11").rejectedAt, "string");

  assert.equal((await runQuotaRefresh(fixture, [], { ok: true, message: "refreshed" })).code, 0);
  assert.equal(fs.existsSync(authRejectedPath(fixture)), false, "a successful loopback probe proves the rejection no longer holds");
  assert.equal(fs.existsSync(authRejectedDirPath(fixture)), false, "a manual loopback success must remove the marker directory");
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

  fs.writeFileSync(authRejectedVersionPath(fixture, "1.2.11"), JSON.stringify({ ...readMarker(fixture, "1.2.11"), usageFailures: 6 }));
  await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected, usageFail);
  assert.ok(Math.abs(retryIn() - 600_000) < 5_000, String(retryIn()));

  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected, usageOk)).code, 0);
  const marker = readMarker(fixture, "1.2.11");
  assert.equal(typeof marker.rejectedAt, "string");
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
  fs.mkdirSync(path.dirname(fixture.writePath), { recursive: true });
  fs.writeFileSync(fixture.writePath + ".lock", "owner");
  const result = await runQuotaRefresh(fixture, ["--background", "--lock-token", "owner"], rejected);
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

// A failed spawn (ENOENT, EACCES) reports through an asynchronous "error" event. Without a listener
// that event is an uncaught exception, which would kill the status-line process before it prints.
test("a background refresh that fails to spawn does not throw", async t => {
  const child = fakeChild();
  const calls = captureSpawn(t, () => child);
  const fixture = homeFixture();
  t.after(() => fs.rmSync(fixture.home, { recursive: true, force: true }));
  writeCache(fixture.writePath, 0.4, 10 * 60_000);
  writeRefreshState(fixture.writePath, "working");
  writeAuthRejected(fixture, "1.2.11");
  await runStatuslineInHome(fixture, versionedPayload("1.2.11", "working"));
  assert.equal(calls.length, 1);
  assert.doesNotThrow(() => child.emit("error", Object.assign(new Error("spawn EACCES"), { code: "EACCES" })));
});

test("a /usage success whose cache write fails still backs off", async () => {
  const fixture = homeFixture();
  writeAuthRejected(fixture, "1.2.11");
  fs.mkdirSync(fixture.writePath, { recursive: true });
  const result = await runQuotaRefresh(fixture, ["--cli-version", "1.2.11"], rejected, usageOk);
  assert.equal(result.code, 2);
  assert.equal(readMarker(fixture).usageFailures, 1);
});

// A child can start after its lock has already been taken over.
test("a background refresh runs /usage only while it still owns the lock", async () => {
  const fixture = homeFixture();
  const lockPath = `${fixture.writePath}.lock`;
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const args = ["--cli-version", "1.2.11", "--background", "--lock-token", "token-a"];

  fs.writeFileSync(lockPath, "token-b");
  const displaced = await runQuotaRefresh(fixture, args, rejected);
  assert.deepEqual(displaced.calls, { loopback: 0, usage: 0 }, "a refresh whose lock was taken over must not run /usage");
  assert.equal(fs.readFileSync(lockPath, "utf8"), "token-b", "and must leave the new owner's lock alone");

  fs.writeFileSync(lockPath, "token-a");
  assert.deepEqual((await runQuotaRefresh(fixture, args, rejected)).calls, { loopback: 1, usage: 1 });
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

test("statusline stays within the same-frame budget and leaves no orphan lsof leader or helper when 5 candidates block lsof", { skip: process.platform === "win32" }, async () => {
  const fixture = homeFixture();
  writeCache(fixture.writePath, 0.4, 10_000);
  writeRefreshState(fixture.writePath, "working");
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-e2e-bin-"));
  const pidsFile = path.join(binDir, "lsof.pids");
  writeFakeExecutable(binDir, "ps", [
    'if [ "$1" = "auxww" ]; then',
    '  printf "user 91001 0.0 /opt/bin/agy\\nuser 91002 0.0 /opt/bin/agy\\nuser 91003 0.0 /opt/bin/agy\\nuser 91004 0.0 /opt/bin/agy\\nuser 91005 0.0 /opt/bin/agy\\n"',
    "else",
    '  echo "Tue May 19 12:00:00 2026 /opt/bin/agy"',
    "fi"
  ].join("\n"));
  writeFakeExecutable(binDir, "lsof", `/bin/sleep 5 &\nchild=$!\nprintf "%s %s\\n" "$$" "$child" >> "${pidsFile}"\nwait "$child"`);

  const recordedPids = (): number[] => fs.existsSync(pidsFile)
    ? fs.readFileSync(pidsFile, "utf8").trim().split(/\s+/).filter(Boolean).map(Number)
    : [];

  const savedPath = process.env.PATH;
  process.env.PATH = `${binDir}${path.delimiter}${savedPath ?? ""}`;
  try {
    let out = "";
    const started = performance.now();
    await runInHome(fixture, async () => {
      const code = await runCli(["statusline"], {
        stdin: Readable.from([versionedPayload("1.5.21", "idle")]),
        stdout: chunk => { out += chunk; },
        stderr: () => {}
      });
      assert.equal(code, 0);
    });
    const elapsed = performance.now() - started;
    assert.match(strip(out), /40% left/, "must still render existing cache after budget abort");
    assert.ok(
      elapsed <= sameFrameRefreshBudgetMs + 500,
      `statusline must finish within sameFrameRefreshBudgetMs + 500 ms, took ${Math.round(elapsed)} ms`
    );
    assert.equal(fs.existsSync(authRejectedPath(fixture)), false, "a same-frame budget timeout must not write a rejection marker");
    assert.equal(fs.existsSync(authRejectedDirPath(fixture)), false, "a same-frame budget timeout must not write a per-version marker");

    const pids = recordedPids();
    assert.ok(pids.length >= 2, "expected fake lsof leader and helper pids");
    const alive = await waitForPidsEnded(pids);
    assert.deepEqual(alive, [], "orphan lsof leader and helper pids must exit or become zombies");
  } finally {
    process.env.PATH = savedPath;
    for (const pid of recordedPids()) {
      try { process.kill(pid, "SIGKILL"); } catch {}
    }
    fs.rmSync(binDir, { recursive: true, force: true });
  }
});

async function waitForPidsEnded(pids: number[], timeoutMs = 1000): Promise<Array<{ pid: number; state: string }>> {
  const psBin = fs.existsSync("/bin/ps") ? "/bin/ps" : "/usr/bin/ps";
  const deadline = performance.now() + timeoutMs;
  while (true) {
    const alive = pids
      .map(pid => ({
        pid,
        state: (spawnSync(psBin, ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" }).stdout ?? "").trim()
      }))
      .filter(({ state }) => state !== "" && !state.startsWith("Z"));
    if (alive.length === 0 || performance.now() >= deadline) {
      return alive;
    }
    await new Promise(resolve => setTimeout(resolve, 25));
  }
}

test("when lsof fails for every candidate, quota refresh falls back to /usage and suppresses future same-frame probes", async () => {
  const fixture = homeFixture();
  const failingLsofProbe = (cachePath: string, signal?: AbortSignal) => refreshQuota(cachePath, {
    ps: async () => "user 111 0.0 /opt/bin/agy\nuser 222 0.0 /opt/bin/agy",
    lsof: async () => { throw new Error("lsof timed out"); },
    request: async () => null,
    now: () => new Date("2026-05-20T04:00:00Z"),
    writeFile: () => {},
    mkdir: () => {}
  }, signal);

  let usageCalls = 0;
  const code = await runInHome(fixture, () => runCli(["quota", "refresh", "--cli-version", "1.5.21"], {
    stdout: () => {},
    stderr: () => {},
    refreshQuota: failingLsofProbe,
    usageQuota: async () => { usageCalls += 1; return usageOk; }
  }));
  assert.equal(code, 0, "quota refresh must fall back to /usage when every candidate's lsof fails");
  assert.equal(usageCalls, 1);
  assert.equal(fs.existsSync(authRejectedVersionPath(fixture, "1.5.21")), true, "discovery failure must record the CLI version marker");

  writeCache(fixture.writePath, 0.4, 10_000);
  writeRefreshState(fixture.writePath, "working");
  const sameFrameCalls = await runIdleTransition(fixture, versionedPayload("1.5.21"), { ok: true, message: "refreshed" });
  assert.equal(sameFrameCalls, 0, "same CLI version must skip same-frame loopback probe after lsof discovery failure");

  const recovered = await runQuotaRefresh(fixture, [], { ok: true, message: "refreshed" });
  assert.equal(recovered.code, 0);
  assert.equal(fs.existsSync(authRejectedDirPath(fixture)), false, "a subsequent manual loopback success must clear all markers");
});

test("rejection markers and /usage backoff are stored independently per CLI version without overwriting", async () => {
  const fixture = homeFixture();
  // 1.5.21 is rejected and fails /usage once (enters backoff).
  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.21"], rejected, usageFail)).code, 2);
  // 1.5.22 is rejected and succeeds /usage.
  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.22"], rejected, usageOk)).code, 0);
  assert.equal(fs.statSync(authRejectedVersionPath(fixture, "1.5.21")).mode & 0o077, 0, "marker file must stay 0600");
  assert.equal(fs.statSync(authRejectedVersionPath(fixture, "1.5.22")).mode & 0o077, 0, "marker file must stay 0600");

  // Both 1.5.21 and 1.5.22 skip loopback on subsequent runs; 1.5.23 still probes loopback.
  const lockPath = `${fixture.writePath}.lock`;
  writeUsageCache(fixture.writePath, 10 * 60_000);
  fs.writeFileSync(lockPath, "tok-1");
  const v21Bg = await runQuotaRefresh(fixture, ["--cli-version", "1.5.21", "--background", "--lock-token", "tok-1"], rejected, usageOk);
  assert.deepEqual(v21Bg.calls, { loopback: 0, usage: 0 }, "1.5.21 must retain its rejection and backoff after 1.5.22 wrote");

  fs.writeFileSync(lockPath, "tok-2");
  const v22Bg = await runQuotaRefresh(fixture, ["--cli-version", "1.5.22", "--background", "--lock-token", "tok-2"], rejected, usageOk);
  assert.deepEqual(v22Bg.calls, { loopback: 0, usage: 1 }, "1.5.22 must not be blocked by 1.5.21's backoff");

  const v23 = await runQuotaRefresh(fixture, ["--cli-version", "1.5.23"], rejected, usageOk);
  assert.deepEqual(v23.calls, { loopback: 1, usage: 1 }, "an unrecorded version must still probe loopback");

  // statusline's own background /usage scheduler must also read backoff per version.
  writeCache(fixture.writePath, 0.4, 10 * 60_000);
  writeRefreshState(fixture.writePath, "working");
  fs.rmSync(fixture.markerPath, { force: true });
  await runStatuslineInHome(fixture, versionedPayload("1.5.21", "working"));
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(fs.existsSync(fixture.markerPath), false, "statusline for 1.5.21 must wait out 1.5.21's backoff");

  await runStatuslineInHome(fixture, versionedPayload("1.5.22", "working"));
  assert.equal(await waitForSpawn(fixture.markerPath), true, "statusline for 1.5.22 must still spawn /usage");
});

test("legacy single-version rejection marker is read and preserved when migrating to multi-version storage", async () => {
  const fixture = homeFixture();
  const future = new Date(Date.now() + 5 * 60_000).toISOString();
  fs.mkdirSync(path.dirname(fixture.writePath), { recursive: true });
  fs.writeFileSync(authRejectedPath(fixture), JSON.stringify({
    cliVersion: "1.5.21",
    rejectedAt: "2026-12-01T00:00:00.000Z",
    usageFailures: 2,
    usageRetryAt: future
  }), "utf8");

  // Adding 1.5.22 creates its own file without losing 1.5.21's legacy rejection or backoff.
  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.22"], rejected, usageOk)).code, 0);
  assert.equal(fs.statSync(authRejectedVersionPath(fixture, "1.5.22")).mode & 0o077, 0);

  writeUsageCache(fixture.writePath, 10 * 60_000);
  fs.writeFileSync(`${fixture.writePath}.lock`, "tok-legacy");
  const v21Bg = await runQuotaRefresh(fixture, ["--cli-version", "1.5.21", "--background", "--lock-token", "tok-legacy"], rejected, usageOk);
  assert.deepEqual(v21Bg.calls, { loopback: 0, usage: 0 }, "migrated 1.5.21 must keep its rejection and pending backoff");
});

test("rejection marker caps stored versions to the most recent 8", async () => {
  const fixture = homeFixture();
  const baseSec = Math.floor(Date.now() / 1000) - 20;
  for (let i = 1; i <= 10; i += 1) {
    assert.equal((await runQuotaRefresh(fixture, ["--cli-version", `1.5.${i}`], rejected, usageOk)).code, 0);
    // Stamp distinct monotonic mtimes so pruning is deterministic even on coarse filesystems.
    const t = new Date((baseSec + i) * 1000);
    fs.utimesSync(authRejectedVersionPath(fixture, `1.5.${i}`), t, t);
  }
  // Oldest 2 (1.5.1, 1.5.2) should have been evicted so they probe loopback again.
  assert.deepEqual((await runQuotaRefresh(fixture, ["--cli-version", "1.5.1"], { ok: false, message: "nope" }, usageOk)).calls, { loopback: 1, usage: 0 });
  assert.deepEqual((await runQuotaRefresh(fixture, ["--cli-version", "1.5.2"], { ok: false, message: "nope" }, usageOk)).calls, { loopback: 1, usage: 0 });
  // Recent 8 (1.5.3 .. 1.5.10) should still be remembered and skip loopback.
  for (let i = 3; i <= 10; i += 1) {
    assert.deepEqual(
      (await runQuotaRefresh(fixture, ["--cli-version", `1.5.${i}`], rejected, usageOk)).calls,
      { loopback: 0, usage: 1 },
      `version 1.5.${i} must still be retained`
    );
  }
});

test("quota refresh does not write a marker or run /usage when lsof exits 1 with no ports", { skip: process.platform === "win32" }, async () => {
  const fixture = homeFixture();
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-exit1-bin-"));
  writeFakeExecutable(binDir, "ps", [
    'if [ "$1" = "auxww" ]; then',
    '  echo "user 4242 0.0 /opt/bin/agy"',
    "else",
    '  echo "Tue May 19 12:00:00 2026 /opt/bin/agy"',
    "fi"
  ].join("\n"));
  writeFakeExecutable(binDir, "lsof", "exit 1");
  const savedPath = process.env.PATH;
  process.env.PATH = `${binDir}${path.delimiter}${savedPath ?? ""}`;
  try {
    let usageCalls = 0;
    let err = "";
    const code = await runInHome(fixture, () => runCli(["quota", "refresh", "--cli-version", "1.5.21"], {
      stdout: () => {},
      stderr: chunk => { err += chunk; },
      usageQuota: async () => { usageCalls += 1; return usageOk; }
    }));
    assert.equal(code, 2, "lsof exiting 1 with empty stdout must stay a normal no-ports failure");
    assert.match(err, /No listening ports/);
    assert.equal(usageCalls, 0, "must not fall back to /usage");
    assert.equal(fs.existsSync(authRejectedPath(fixture)), false, "must not write a legacy rejection marker");
    assert.equal(fs.existsSync(authRejectedDirPath(fixture)), false, "must not write a per-version rejection marker");
  } finally {
    process.env.PATH = savedPath;
    fs.rmSync(binDir, { recursive: true, force: true });
  }
});

test("discovery failure marker expires after 30 minutes for background re-probe while same-frame keeps skipping", async () => {
  const fixture = homeFixture();
  const lockPath = `${fixture.writePath}.lock`;
  const v21Path = authRejectedVersionPath(fixture, "1.5.21");
  const discoveryFail: RefreshResult = { ok: false, discoveryFailed: true, message: "lsof timed out" };

  // 1. Initial discovery failure records reason="discovery" with ~30m retryLoopbackAt.
  const first = await runInHome(fixture, () => {
    let calls = 0;
    return runCli(["quota", "refresh", "--cli-version", "1.5.21"], {
      stdout: () => {},
      stderr: () => {},
      refreshQuota: async () => { calls += 1; return discoveryFail; },
      usageQuota: async () => usageOk
    }).then(code => ({ code, calls }));
  });
  assert.equal(first.code, 0);
  const entry1 = JSON.parse(fs.readFileSync(v21Path, "utf8")) as { reason?: string; retryLoopbackAt?: string };
  assert.equal(entry1.reason, "discovery");
  const retryInMs = Date.parse(entry1.retryLoopbackAt ?? "") - Date.now();
  assert.ok(Math.abs(retryInMs - 30 * 60_000) < 10_000, `expected ~30m retryLoopbackAt, got ${retryInMs} ms`);

  // 2. Within 30 minutes, background quota refresh skips loopback and goes straight to /usage.
  writeUsageCache(fixture.writePath, 10 * 60_000);
  fs.writeFileSync(lockPath, "tok-fresh");
  const withinWindow = await runQuotaRefresh(
    fixture,
    ["--cli-version", "1.5.21", "--background", "--lock-token", "tok-fresh"],
    { ok: true, message: "refreshed" },
    usageOk
  );
  assert.deepEqual(withinWindow.calls, { loopback: 0, usage: 1 }, "must skip loopback before 30m expiry");

  // 3. Expire retryLoopbackAt -> same-frame statusline must STILL skip loopback.
  const expireDiscovery = () => {
    const item = JSON.parse(fs.readFileSync(v21Path, "utf8")) as { retryLoopbackAt?: string };
    item.retryLoopbackAt = new Date(Date.now() - 1_000).toISOString();
    fs.writeFileSync(v21Path, JSON.stringify(item), "utf8");
  };
  expireDiscovery();
  writeCache(fixture.writePath, 0.4, 10_000);
  writeRefreshState(fixture.writePath, "working");
  assert.equal(await runIdleTransition(fixture, versionedPayload("1.5.21"), { ok: true, message: "refreshed" }), 0, "same-frame must still skip even after discovery entry expires");

  // 4. Expired discovery + still failing discovery -> re-probes loopback, refreshes retryLoopbackAt to +30m, continues to /usage.
  writeUsageCache(fixture.writePath, 10 * 60_000);
  fs.writeFileSync(lockPath, "tok-still-fail");
  let stillFailLoopback = 0;
  let stillFailUsage = 0;
  const stillFailCode = await runInHome(fixture, () => runCli(["quota", "refresh", "--cli-version", "1.5.21", "--background", "--lock-token", "tok-still-fail"], {
    stdout: () => {},
    stderr: () => {},
    refreshQuota: async () => { stillFailLoopback += 1; return discoveryFail; },
    usageQuota: async () => { stillFailUsage += 1; return usageOk; }
  }));
  assert.equal(stillFailCode, 0);
  assert.deepEqual({ loopback: stillFailLoopback, usage: stillFailUsage }, { loopback: 1, usage: 1 });
  const refreshedEntry = JSON.parse(fs.readFileSync(v21Path, "utf8")) as { reason?: string; retryLoopbackAt?: string };
  assert.equal(refreshedEntry.reason, "discovery");
  assert.ok(Date.parse(refreshedEntry.retryLoopbackAt ?? "") - Date.now() > 25 * 60_000, "retryLoopbackAt must be refreshed to +30m");

  // 5. Expired discovery + loopback succeeds -> entry file is deleted!
  expireDiscovery();
  fs.writeFileSync(lockPath, "tok-recover");
  const recovered = await runQuotaRefresh(
    fixture,
    ["--cli-version", "1.5.21", "--background", "--lock-token", "tok-recover"],
    { ok: true, message: "refreshed" },
    usageOk
  );
  assert.equal(recovered.code, 0);
  assert.deepEqual(recovered.calls, { loopback: 1, usage: 0 });
  assert.equal(fs.existsSync(v21Path), false, "successful loopback re-probe must remove the version entry");

  // 6. Expired discovery + authRejected -> upgrades reason to "auth" and drops retryLoopbackAt.
  await runInHome(fixture, () => runCli(["quota", "refresh", "--cli-version", "1.5.21"], {
    stdout: () => {}, stderr: () => {}, refreshQuota: async () => discoveryFail, usageQuota: async () => usageOk
  }));
  expireDiscovery();
  writeUsageCache(fixture.writePath, 10 * 60_000);
  fs.writeFileSync(lockPath, "tok-upgrade-auth");
  const upgraded = await runQuotaRefresh(
    fixture,
    ["--cli-version", "1.5.21", "--background", "--lock-token", "tok-upgrade-auth"],
    rejected,
    usageOk
  );
  assert.deepEqual(upgraded.calls, { loopback: 1, usage: 1 });
  const authEntry = JSON.parse(fs.readFileSync(v21Path, "utf8")) as { reason?: string; retryLoopbackAt?: string };
  assert.equal(authEntry.reason, "auth");
  assert.equal(authEntry.retryLoopbackAt, undefined);
});

test("rejection marker evicts oldest version by mtime even for numeric version strings", async () => {
  const fixture = homeFixture();
  const baseSec = Math.floor(Date.now() / 1000) - 20;
  const versions = ["100", "99", "98", "97", "96", "95", "94", "93", "1.5.21"];
  for (let i = 0; i < versions.length; i += 1) {
    const ver = versions[i];
    assert.equal((await runQuotaRefresh(fixture, ["--cli-version", ver], rejected, usageOk)).code, 0);
    const t = new Date((baseSec + i) * 1000);
    fs.utimesSync(authRejectedVersionPath(fixture, ver), t, t);
  }
  assert.deepEqual(
    (await runQuotaRefresh(fixture, ["--cli-version", "100"], { ok: false, message: "nope" }, usageOk)).calls,
    { loopback: 1, usage: 0 },
    "oldest numeric version 100 must be evicted"
  );
  for (const ver of ["99", "98", "97", "96", "95", "94", "93", "1.5.21"]) {
    assert.deepEqual(
      (await runQuotaRefresh(fixture, ["--cli-version", ver], rejected, usageOk)).calls,
      { loopback: 0, usage: 1 },
      `recent version ${ver} must be retained`
    );
  }
});

test("concurrent quota refreshes writing rejection markers do not overwrite each other", { skip: process.platform === "win32" }, async () => {
  const fixture = homeFixture();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-marker-race-"));
  const binDir = path.join(root, "bin");
  const preload = path.join(root, "barrier.cjs");
  writeFakeExecutable(binDir, "ps", [
    'if [ "$1" = "auxww" ]; then',
    '  echo "user 4242 0.0 /opt/bin/agy"',
    "else",
    '  echo "Tue May 19 12:00:00 2026 /opt/bin/agy"',
    "fi"
  ].join("\n"));
  // Both children synchronize in fake lsof, then die by SIGKILL (discoveryFailed) at the same time;
  // slot 1 pauses 15 ms so slot 0 enters the marker read/rename first while slot 0 holds rename for 60 ms.
  writeFakeExecutable(binDir, "lsof", [
    `touch "${root}/ready-$RACE_SLOT"`,
    'i=0',
    `while [ ! -f "${root}/ready-0" ] || [ ! -f "${root}/ready-1" ]; do`,
    '  i=$((i + 1))',
    '  [ "$i" -gt 200 ] && break',
    '  sleep 0.01',
    'done',
    'if [ "$RACE_SLOT" = "1" ]; then sleep 0.02; fi',
    'kill -9 $$'
  ].join("\n"));
  writeFakeExecutable(binDir, "agy", `printf '%s' '{"command":{"data":{"groups":[{"buckets":[{"id":"gemini-5h","remaining_fraction":0.5,"reset_time":"2099-01-01T00:00:00Z"}]}]}}}'`);
  fs.writeFileSync(preload, [
    'const fs = require("node:fs");',
    'const origRename = fs.renameSync;',
    'const gate = new Int32Array(new SharedArrayBuffer(4));',
    'let delayed = false;',
    'fs.renameSync = (from, to) => {',
    '  const dest = String(to);',
    '  if (!delayed && process.env.RACE_SLOT === "0" && (dest.endsWith(".auth-rejected.json") || dest.includes(".auth-rejected.d"))) {',
    '    delayed = true;',
    '    Atomics.wait(gate, 0, 0, 80);',
    '  }',
    '  return origRename(from, to);',
    '};'
  ].join("\n"), "utf8");

  const entry = path.join(__dirname, "..", "src", "main.js");
  fs.mkdirSync(path.dirname(fixture.writePath), { recursive: true });
  // Race the marker writers directly. Only one background child can own the lock.
  const spawnChild = (ver: string, slot: string) => new Promise<number | null>((resolve, reject) => {
    const child = childProcess.spawn(
      process.execPath,
      ["--require", preload, entry, "quota", "refresh", "--cli-version", ver],
      {
        env: {
          ...process.env,
          HOME: fixture.home,
          AGY_HUD_QUOTA_CACHE: fixture.writePath,
          PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`,
          RACE_SLOT: slot
        },
        stdio: "ignore"
      }
    );
    child.on("error", reject);
    child.on("close", code => resolve(code));
  });

  try {
    await Promise.all([spawnChild("1.5.21", "0"), spawnChild("1.5.22", "1")]);
    // Verify BOTH versions are present by checking neither probes loopback.
    writeUsageCache(fixture.writePath, 10 * 60_000);
    for (const ver of ["1.5.21", "1.5.22"]) {
      const check = await runQuotaRefresh(fixture, ["--cli-version", ver], rejected, usageOk);
      assert.deepEqual(check.calls, { loopback: 0, usage: 1 }, `version ${ver} must not be lost during concurrent writes`);
    }
    assert.equal(fs.statSync(authRejectedDirPath(fixture)).mode & 0o777, 0o700, "marker dir must stay 0700");
    assert.equal(fs.statSync(authRejectedVersionPath(fixture, "1.5.21")).mode & 0o077, 0, "1.5.21 marker file must stay 0600");
    assert.equal(fs.statSync(authRejectedVersionPath(fixture, "1.5.22")).mode & 0o077, 0, "1.5.22 marker file must stay 0600");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("per-version marker files use auth-rejected.d with 0700/0600 perms, reject unsafe version names, and clean up legacy file on write", async () => {
  const fixture = homeFixture();
  const dir = `${fixture.writePath}.auth-rejected.d`;
  // Path-traversal / dot / separator version names must be rejected without creating any file.
  for (const bad of [".", "..", "../escape", "1.2/3", "1.2\\3"]) {
    await runQuotaRefresh(fixture, ["--cli-version", bad], rejected, usageOk);
  }
  assert.equal(fs.existsSync(dir), false, "unsafe version names must never create marker files");

  // Unpublished round-1/2 formats in legacy path must not crash and are treated as absent.
  fs.mkdirSync(path.dirname(fixture.writePath), { recursive: true });
  fs.writeFileSync(authRejectedPath(fixture), JSON.stringify({ versions: [{ cliVersion: "1.5.21", reason: "auth" }] }), "utf8");
  assert.deepEqual(
    (await runQuotaRefresh(fixture, ["--cli-version", "1.5.21"], { ok: false, message: "nope" }, usageOk)).calls,
    { loopback: 1, usage: 0 },
    "unpublished array format in legacy file must be treated as absent without crashing"
  );

  // Published legacy single-version file is read as auth and removed on first new-file write for that version.
  const future = new Date(Date.now() + 5 * 60_000).toISOString();
  fs.writeFileSync(authRejectedPath(fixture), JSON.stringify({
    cliVersion: "1.5.21",
    rejectedAt: "2026-12-01T00:00:00.000Z",
    usageFailures: 2,
    usageRetryAt: future
  }), "utf8");
  // Writing 1.5.22 creates its own file in .d/ with 0700/0600 and leaves 1.5.21's legacy file intact.
  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.22"], rejected, usageOk)).code, 0);
  assert.equal(fs.statSync(dir).mode & 0o777, 0o700, "auth-rejected.d must be 0700");
  assert.equal(fs.statSync(authRejectedVersionPath(fixture, "1.5.22")).mode & 0o777, 0o600, "per-version file must be 0600");
  assert.equal(fs.existsSync(authRejectedPath(fixture)), true, "writing another version must not remove 1.5.21's legacy file");

  // Once 1.5.21 writes its new file (e.g. manual /usage run updates outcome), legacy file is deleted.
  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.21"], rejected, usageOk)).code, 0);
  assert.equal(fs.existsSync(authRejectedVersionPath(fixture, "1.5.21")), true, "1.5.21 must now have its per-version file");
  assert.equal(fs.existsSync(authRejectedPath(fixture)), false, "legacy file must be removed once that version writes its new file");
});

test("three consecutive real statusline runs with expired discovery and lsof exit 1 run /usage every time and renew retryLoopbackAt", { skip: process.platform === "win32" }, async () => {
  const fixture = homeFixture();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-statusline-reprobe-"));
  const binDir = path.join(root, "bin");
  const lsofLog = path.join(root, "lsof.calls");
  const agyLog = path.join(root, "agy.calls");
  writeFakeExecutable(binDir, "ps", [
    'if [ "$1" = "auxww" ]; then',
    '  echo "user 4242 0.0 /opt/bin/agy"',
    "else",
    '  echo "Tue May 19 12:00:00 2026 /opt/bin/agy"',
    "fi"
  ].join("\n"));
  writeFakeExecutable(binDir, "lsof", `echo "$*" >> "${lsofLog}"\nexit 1`);
  writeFakeExecutable(binDir, "agy", `if [ "$1" = "--version" ]; then echo 1.5.30; exit 0; fi\necho "$*" >> "${agyLog}"\nprintf '%s' '{"command":{"data":{"groups":[{"buckets":[{"id":"gemini-5h","remaining_fraction":0.55,"reset_time":"2099-01-01T00:00:00Z"}]}]}}}'`);

  const dir = authRejectedDirPath(fixture);
  const v21File = authRejectedVersionPath(fixture, "1.5.21");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(v21File, JSON.stringify({
    cliVersion: "1.5.21",
    reason: "discovery",
    rejectedAt: "2026-12-01T00:00:00.000Z",
    retryLoopbackAt: new Date(Date.now() - 60_000).toISOString()
  }), { encoding: "utf8", mode: 0o600 });

  const entry = path.join(__dirname, "..", "src", "main.js");
  const lockPath = `${fixture.writePath}.lock`;
  const countLines = (file: string) => fs.existsSync(file)
    ? fs.readFileSync(file, "utf8").trim().split(/\r?\n/).filter(Boolean).length
    : 0;

  try {
    for (let round = 1; round <= 3; round += 1) {
      writeUsageCache(fixture.writePath, 10 * 60_000);
      writeRefreshState(fixture.writePath, "working");
      const res = spawnSync(process.execPath, [entry, "statusline"], {
        input: versionedPayload("1.5.21", "working"),
        encoding: "utf8",
        env: {
          ...process.env,
          HOME: fixture.home,
          AGY_HUD_QUOTA_CACHE: fixture.writePath,
          PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`
        }
      });
      assert.equal(res.status, 0, `round ${round} statusline exited ${res.status}: ${res.stderr}`);
      // Wait for the spawned background quota refresh to finish and release the lock.
      for (let i = 0; i < 120 && (fs.existsSync(lockPath) || countLines(agyLog) < round); i += 1) {
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      assert.equal(countLines(agyLog), round, `round ${round} must run /usage`);
      // The still-open 1.5.21 session has a newer binary on PATH.
      assert.equal(fs.readFileSync(agyLog, "utf8").trim().split("\n").at(-1), "usage --json");
      assert.equal(countLines(lsofLog), 1, `round ${round}: lsof must run only once until the renewed 30m window expires`);
    }
    const updated = JSON.parse(fs.readFileSync(v21File, "utf8")) as { reason: string; rejectedAt: string; retryLoopbackAt?: string };
    assert.equal(updated.reason, "discovery");
    assert.equal(updated.rejectedAt, "2026-12-01T00:00:00.000Z");
    assert.ok(Date.parse(updated.retryLoopbackAt ?? "") - Date.now() > 25 * 60_000, "retryLoopbackAt must be renewed to +30m");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("successful loopback re-probe deletes only that version's marker file and leaves other versions untouched", async () => {
  const fixture = homeFixture();
  const dir = authRejectedDirPath(fixture);
  const v21File = authRejectedVersionPath(fixture, "1.5.21");
  const v22File = authRejectedVersionPath(fixture, "1.5.22");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(v21File, JSON.stringify({
    cliVersion: "1.5.21",
    reason: "discovery",
    rejectedAt: "2026-12-01T00:00:00.000Z",
    retryLoopbackAt: new Date(Date.now() - 1_000).toISOString()
  }), { encoding: "utf8", mode: 0o600 });
  const v22Raw = `${JSON.stringify({
    cliVersion: "1.5.22",
    reason: "auth",
    rejectedAt: "2026-12-02T00:00:00.000Z",
    usageFailures: 2,
    usageRetryAt: "2099-01-01T00:00:00.000Z"
  })}\n`;
  fs.writeFileSync(v22File, v22Raw, { encoding: "utf8", mode: 0o600 });

  fs.writeFileSync(`${fixture.writePath}.lock`, "tok-v21");
  const recovered = await runQuotaRefresh(
    fixture,
    ["--cli-version", "1.5.21", "--background", "--lock-token", "tok-v21"],
    { ok: true, message: "refreshed" },
    usageOk
  );
  assert.equal(recovered.code, 0);
  assert.deepEqual(recovered.calls, { loopback: 1, usage: 0 });
  assert.equal(fs.existsSync(v21File), false, "recovered version's marker file must be removed");
  assert.equal(fs.readFileSync(v22File, "utf8"), v22Raw, "other versions' marker files must remain untouched");
});

test("three consecutive real statusline runs when expired re-probe throws on unwritable 0400 cache still renew retryLoopbackAt and enter /usage", { skip: process.platform === "win32" }, async () => {
  const fixture = homeFixture();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-unwritable-reprobe-"));
  const binDir = path.join(root, "bin");
  const agyLog = path.join(root, "agy.calls");
  let httpRequests = 0;
  const server = http.createServer((_req, res) => {
    httpRequests += 1;
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      userStatus: {
        planStatus: { planInfo: { planName: "Pro" } },
        cascadeModelConfigData: {
          clientModelConfigs: [
            { label: "Gemini 3.5 Flash (High)", quotaInfo: { remainingFraction: 0.5, resetTime: "2099-01-01T00:00:00Z" } }
          ]
        }
      }
    }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;

  writeFakeExecutable(binDir, "ps", [
    'if [ "$1" = "auxww" ]; then',
    '  echo "user 4242 0.0 /opt/bin/agy"',
    "else",
    '  echo "Tue May 19 12:00:00 2026 /opt/bin/agy"',
    "fi"
  ].join("\n"));
  writeFakeExecutable(binDir, "lsof", `echo "agy 4242 user 9u IPv4 0 TCP 127.0.0.1:${port} (LISTEN)"`);
  writeFakeExecutable(binDir, "agy", `if [ "$1" = "--version" ]; then echo 1.5.21; exit 0; fi\necho "$*" >> "${agyLog}"\nprintf '%s' '{"command":{"data":{"groups":[{"buckets":[{"id":"gemini-5h","remaining_fraction":0.55,"reset_time":"2099-01-01T00:00:00Z"}]}]}}}'`);

  // Seed an expired discovery entry for 1.5.21 through the real CLI path.
  await runInHome(fixture, () => runCli(["quota", "refresh", "--cli-version", "1.5.21"], {
    stdout: () => {},
    stderr: () => {},
    refreshQuota: async () => ({ ok: false, discoveryFailed: true, message: "lsof timed out" }),
    usageQuota: async () => usageOk
  }));
  const dir = authRejectedDirPath(fixture);
  const markerFiles = fs.readdirSync(dir).filter(n => n.endsWith(".json"));
  assert.equal(markerFiles.length, 1);
  const markerFile = path.join(dir, markerFiles[0]);
  const seeded = JSON.parse(fs.readFileSync(markerFile, "utf8")) as Record<string, unknown>;
  seeded.retryLoopbackAt = new Date(Date.now() - 60_000).toISOString();
  fs.writeFileSync(markerFile, JSON.stringify(seeded), "utf8");

  // Make the quota cache old AND read-only (0400) so loopback cache write throws EACCES.
  writeUsageCache(fixture.writePath, 10 * 60_000);
  fs.chmodSync(fixture.writePath, 0o400);

  const entry = path.join(__dirname, "..", "src", "main.js");
  const lockPath = `${fixture.writePath}.lock`;
  const countLines = (file: string) => fs.existsSync(file)
    ? fs.readFileSync(file, "utf8").trim().split(/\r?\n/).filter(Boolean).length
    : 0;

  try {
    for (let round = 1; round <= 3; round += 1) {
      writeRefreshState(fixture.writePath, "working");
      const res = spawnSync(process.execPath, [entry, "statusline"], {
        input: versionedPayload("1.5.21", "working"),
        encoding: "utf8",
        env: {
          ...process.env,
          HOME: fixture.home,
          AGY_HUD_QUOTA_CACHE: fixture.writePath,
          PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`
        }
      });
      assert.equal(res.status, 0, `round ${round} statusline exited ${res.status}: ${res.stderr}`);
      // Wait for spawned background refresh (round 1 runs loopback + /usage; rounds 2-3 skip via backoff).
      if (round === 1) {
        for (let i = 0; i < 120 && (fs.existsSync(lockPath) || countLines(agyLog) < 1); i += 1) {
          await new Promise(resolve => setTimeout(resolve, 25));
        }
      } else {
        for (let i = 0; i < 40 && fs.existsSync(lockPath); i += 1) {
          await new Promise(resolve => setTimeout(resolve, 25));
        }
      }
    }
    assert.equal(httpRequests, 1, "loopback must only be probed once across 3 rounds when cache write throws");
    assert.equal(countLines(agyLog), 1, "round 1 must still enter /usage (which then backs off after 0400 write failure)");
    assert.match(fs.readFileSync(agyLog, "utf8"), /^-p \/usage /);
    const updated = JSON.parse(fs.readFileSync(markerFile, "utf8")) as {
      reason?: string;
      retryLoopbackAt?: string;
      usageFailures?: number;
      usageRetryAt?: string;
    };
    assert.equal(updated.reason, "discovery");
    assert.ok(Date.parse(updated.retryLoopbackAt ?? "") - Date.now() > 25 * 60_000, "retryLoopbackAt must be renewed to +30m");
    assert.equal(updated.usageFailures, 1, "/usage write failure must record failure backoff");
    assert.ok(Date.parse(updated.usageRetryAt ?? "") > Date.now(), "usageRetryAt must be in the future");
  } finally {
    try { fs.chmodSync(fixture.writePath, 0o600); } catch {}
    await new Promise<void>(resolve => server.close(() => resolve()));
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("case-differing CLI versions do not collide on case-insensitive filesystems and mismatched cliVersion inside file is ignored", async () => {
  const fixture = homeFixture();
  // Record auth rejection + backoff for lowercase version.
  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.21-beta"], rejected, usageFail)).code, 2);

  // Uppercase variant must NOT inherit the lowercase marker.
  assert.deepEqual(
    (await runQuotaRefresh(fixture, ["--cli-version", "1.5.21-BETA"], { ok: false, message: "nope" }, usageOk)).calls,
    { loopback: 1, usage: 0 },
    "1.5.21-BETA must not collide with 1.5.21-beta"
  );

  // Record rejection for uppercase too; both must live in distinct hex-encoded files.
  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.21-BETA"], rejected, usageOk)).code, 0);
  const files = fs.readdirSync(authRejectedDirPath(fixture)).filter(n => n.endsWith(".json"));
  assert.equal(files.length, 2, "beta and BETA must occupy two separate hex files");
  const betaHex = `${Buffer.from("1.5.21-beta", "utf8").toString("hex")}.json`;
  const upperHex = `${Buffer.from("1.5.21-BETA", "utf8").toString("hex")}.json`;
  assert.ok(files.includes(betaHex), `expected ${betaHex}`);
  assert.ok(files.includes(upperHex), `expected ${upperHex}`);

  // Deleting uppercase via loopback success must leave lowercase untouched.
  const upperPath = path.join(authRejectedDirPath(fixture), upperHex);
  const betaPath = path.join(authRejectedDirPath(fixture), betaHex);
  fs.writeFileSync(upperPath, JSON.stringify({
    cliVersion: "1.5.21-BETA",
    reason: "discovery",
    rejectedAt: "2026-12-01T00:00:00.000Z",
    retryLoopbackAt: new Date(Date.now() - 1_000).toISOString()
  }), "utf8");
  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.21-BETA"], { ok: true, message: "refreshed" }, usageOk)).code, 0);
  assert.equal(fs.existsSync(upperPath), false);
  assert.equal(fs.existsSync(betaPath), true, "removing 1.5.21-BETA must leave 1.5.21-beta intact");

  // Mismatched cliVersion inside a hex file must be treated as absent.
  fs.writeFileSync(betaPath, JSON.stringify({
    cliVersion: "other-version",
    reason: "auth",
    rejectedAt: "2026-12-01T00:00:00.000Z"
  }), "utf8");
  assert.deepEqual(
    (await runQuotaRefresh(fixture, ["--cli-version", "1.5.21-beta"], { ok: false, message: "nope" }, usageOk)).calls,
    { loopback: 1, usage: 0 },
    "file whose embedded cliVersion does not match must be ignored"
  );
});

test("manual reset reports cleanup failure to stderr and still deletes the other marker location", async t => {
  const fixture = homeFixture();
  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.21"], rejected, usageOk)).code, 0);
  writeAuthRejected(fixture, "1.5.20");
  assert.equal(fs.existsSync(authRejectedDirPath(fixture)), true);
  assert.equal(fs.existsSync(authRejectedPath(fixture)), true);

  const realRmSync = fs.rmSync.bind(fs);
  const targetDir = authRejectedDirPath(fixture);
  t.mock.method(fs, "rmSync", (target: fs.PathLike, options?: fs.RmOptions) => {
    if (String(target) === targetDir) {
      throw new Error("EACCES: permission denied");
    }
    return realRmSync(target, options);
  });

  let err = "";
  const code = await runInHome(fixture, () => runCli(["quota", "refresh"], {
    stdout: () => {},
    stderr: chunk => { err += chunk; },
    refreshQuota: async () => ({ ok: true, message: "Successfully cached processed quota data" })
  }));
  assert.equal(code, 0, "exit code must remain 0 when quota was saved");
  assert.match(err, /could not clear refusal records:.*EACCES/, "stderr must report the reset cleanup error");
  assert.equal(fs.existsSync(authRejectedPath(fixture)), false, "legacy file must still be deleted when directory removal fails");
  assert.equal(fs.existsSync(targetDir), true);
});

test("pruning auth-rejected.d removes stale .tmp-* files older than 1 hour while keeping fresh ones", async () => {
  const fixture = homeFixture();
  const dir = authRejectedDirPath(fixture);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const staleTmp = path.join(dir, ".tmp-leftover-old");
  const freshTmp = path.join(dir, ".tmp-inflight-new");
  fs.writeFileSync(staleTmp, "{partial", "utf8");
  fs.writeFileSync(freshTmp, "{partial", "utf8");
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  fs.utimesSync(staleTmp, twoHoursAgo, twoHoursAgo);

  assert.equal((await runQuotaRefresh(fixture, ["--cli-version", "1.5.21"], rejected, usageOk)).code, 0);
  assert.equal(fs.existsSync(staleTmp), false, "stale .tmp-* older than 1 hour must be swept");
  assert.equal(fs.existsSync(freshTmp), true, "fresh .tmp-* must not be touched");
});

test("future cache timestamps cannot postpone discovery or either usage gate", async () => {
  assert.equal(quotaCacheNeedsRefresh({ timestamp: new Date(Date.now() + 3600000).toISOString(), models: {} }), true);
  assert.equal(await usageModeSpawns("idle", "idle", -3600000), true);
  const f = homeFixture();
  writeUsageCache(f.writePath, -3600000);
  fs.writeFileSync(f.writePath + ".lock", "owner");
  const result = await runQuotaRefresh(f, ["--background", "--cli-version", "1.5.31", "--lock-token", "owner"], rejected);
  assert.equal(result.calls.usage, 1);
});

test("first discovery in a second CLI version respects the active fallback lock", async t => {
  const calls = captureSpawn(t, () => fakeChild());
  const f = homeFixture();
  writeUsageCache(f.writePath, 600000);
  writeAuthRejected(f, "1.5.30");
  await runStatuslineInHome(f, versionedPayload("1.5.30", "working"));
  const lock = f.writePath + ".lock";
  const owner = fs.readFileSync(lock, "utf8");
  for (const age of [6100, 31000]) {
    const when = new Date(Date.now() - age);
    fs.utimesSync(lock, when, when);
    writeRefreshState(f.writePath, "working");
    const probes = await runIdleTransition(f, versionedPayload("1.5.31", "idle"), { ok: false, message: "no ports" });
    assert.equal(probes, 1);
    assert.equal(fs.existsSync(authRejectedVersionPath(f, "1.5.31")), false);
    assert.equal(calls.filter(call => call.args.includes("--background")).length, 1);
    assert.equal(fs.readFileSync(lock, "utf8"), owner);
  }
});

test("a late usage result cannot overwrite a successor's cache or release its lock", async () => {
  const f = homeFixture();
  writeUsageCache(f.writePath, 600000);
  const lock = f.writePath + ".lock";
  fs.writeFileSync(lock, "old");
  await runInHome(f, () => runCli(["quota", "refresh", "--background", "--cli-version", "1.5.30", "--lock-token", "old"], {
    stdout: () => {}, stderr: () => {}, refreshQuota: async () => rejected,
    usageQuota: async () => {
      fs.writeFileSync(lock, "new");
      fs.writeFileSync(f.writePath, '{"models":{},"quota":{}}');
      return usageOk;
    }
  }));
  assert.equal(fs.readFileSync(f.writePath, "utf8"), '{"models":{},"quota":{}}');
  assert.equal(fs.readFileSync(lock, "utf8"), "new");
});

test("a stale-lock contender cannot displace a fresh owner after observing the old lock", async t => {
  const f = homeFixture();
  writeUsageCache(f.writePath, 600000);
  writeAuthRejected(f, "1.5.31");
  const lock = f.writePath + ".lock";
  fs.writeFileSync(lock, "old");
  const then = new Date(Date.now() - 180000);
  fs.utimesSync(lock, then, then);
  const stat = fs.statSync;
  let replaced = false;
  t.mock.method(fs, "statSync", (name: string, options: fs.StatOptions) => {
    const result = stat(name, options);
    if (name === lock && !replaced) {
      replaced = true;
      fs.unlinkSync(lock);
      fs.writeFileSync(lock, "successor");
    }
    return result;
  });
  await runStatuslineInHome(f, versionedPayload("1.5.31", "working"));
  assert.equal(replaced, true);
  assert.equal(fs.readFileSync(lock, "utf8"), "successor");
});

test("clock rollback and abandoned cleanup guards cannot strand background refreshes", async t => {
  const calls = captureSpawn(t, () => fakeChild());
  for (const offset of [-180000, 3600000]) {
    const f = homeFixture();
    writeUsageCache(f.writePath, 600000);
    writeAuthRejected(f, "1.5.31");
    const lock = f.writePath + ".lock";
    const guard = lock + ".reaping";
    const redraw = () => runStatuslineInHome(f, versionedPayload("1.5.31", "working"));
    const before = calls.length;
    fs.writeFileSync(lock, "old");
    const when = new Date(Date.now() + offset);
    fs.utimesSync(lock, when, when);
    fs.mkdirSync(guard);
    await redraw();
    assert.equal(fs.existsSync(guard), true);
    assert.equal(calls.length, before);
    fs.utimesSync(guard, when, when);
    await redraw();
    assert.equal(fs.existsSync(guard), false);
    await redraw();
    assert.equal(calls.length, before + 1);
    assert.notEqual(fs.readFileSync(lock, "utf8"), "old");
    assert.equal(fs.existsSync(guard), false);
  }
});

test("a new background owner cannot enter during the stale unlink window", async t => {
  const f = homeFixture();
  writeUsageCache(f.writePath, 600000);
  writeAuthRejected(f, "1.5.31");
  const guard = f.writePath + ".lock.reaping";
  // Old owner has released the file after the reaper's last stat.
  fs.mkdirSync(guard);
  const calls = captureSpawn(t, () => fakeChild());
  await runStatuslineInHome(f, versionedPayload("1.5.31", "working"));
  assert.equal(calls.length, 0);
  assert.equal(fs.existsSync(f.writePath + ".lock"), false);
  fs.rmdirSync(guard);
  await runStatuslineInHome(f, versionedPayload("1.5.31", "working"));
  assert.equal(calls.length, 1);
});

test("a displaced loopback response cannot overwrite the next owner's cache", { skip: process.platform === "win32" }, async t => {
  const f = homeFixture();
  const lock = f.writePath + ".lock";
  writeUsageCache(f.writePath, 600000);
  fs.writeFileSync(lock, "old");
  const server = http.createServer((_req, res) => {
    fs.writeFileSync(lock, "successor");
    fs.writeFileSync(f.writePath, '{"models":{}}');
    res.end(JSON.stringify({ userStatus: { cascadeModelConfigData: { clientModelConfigs: [
      { label: "Gemini", quotaInfo: { remainingFraction: 0.4, resetTime: "2099-01-01T00:00:00Z" } }
    ] } } }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.close(); });
  const port = (server.address() as AddressInfo).port;
  writeFakeExecutable(f.home, "ps", 'echo "user 4242 0.0 /opt/bin/agy"');
  writeFakeExecutable(f.home, "lsof", `echo "agy 4242 user 9u IPv4 0 TCP 127.0.0.1:${port} (LISTEN)"`);
  const saved = process.env.PATH;
  process.env.PATH = f.home;
  try {
    const code = await runInHome(f, () => runCli(["quota", "refresh", "--cli-version", "1.5.31", "--background", "--lock-token", "old"], {
      stdout: () => {}, stderr: () => {}, usageQuota: async () => usageOk
    }));
    assert.equal(fs.readFileSync(lock, "utf8"), "successor");
    assert.equal(fs.readFileSync(f.writePath, "utf8"), '{"models":{}}');
    assert.equal(code, 2);
  } finally {
    process.env.PATH = saved;
  }
});

test("a slow discovery renews ownership before starting the quota command", async () => {
  const f = homeFixture();
  writeUsageCache(f.writePath, 600000);
  const lock = f.writePath + ".lock";
  fs.writeFileSync(lock, "owner");
  let age = Infinity;
  const code = await runInHome(f, () => runCli(["quota", "refresh", "--background", "--cli-version", "1.5.31", "--lock-token", "owner"], {
    stdout: () => {}, stderr: () => {},
    refreshQuota: async () => {
      const old = new Date(Date.now() - 115000);
      fs.utimesSync(lock, old, old);
      return rejected;
    },
    usageQuota: async () => {
      age = Date.now() - fs.statSync(lock).mtimeMs;
      return usageOk;
    }
  }));
  assert.equal(code, 0);
  assert.ok(age < 5000, `lock still ${age} ms old at usage start`);
});

test("Orchestrator settings are read once, bounded, and only for Orchestrator sessions", (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-orch-"));
  const cliDir = path.join(home, ".gemini", "antigravity-cli");
  const settings = path.join(cliDir, "settings.json");
  fs.mkdirSync(cliDir, { recursive: true });
  const cfg = { ...defaultConfig(), color: false, showIcons: false, showGitBranch: false, showTokens: true };
  const metrics = { inputTokens: 90_000, outputTokens: 10_000, model: "Gemini 4 Hydrogen (High)" };
  const open = t.mock.method(fs, "openSync");
  // Node 18's writeFileSync opens through fs.openSync with "w"; only the HUD's reads count.
  const settingsOpens = () => open.mock.calls.filter((call) => String(call.arguments[0]) === settings && call.arguments[1] !== "w").length;
  const run = (model: unknown, config = cfg) =>
    renderStatusline(JSON.stringify({ terminal_width: 160, plan_tier: "Ultra", model }), config, null, metrics, { homedir: home }).split("\n");
  const write = (orchestrator: unknown, padding = "") =>
    fs.writeFileSync(settings, `\uFEFF${JSON.stringify({ model: "Orchestrator (Neon)", orchestrator, padding })}`);
  try {
    write({ planner: "Gemini 4 Neon (Low)", executor: "Gemini 4 Hydrogen (Low)" });
    let out = run({ display_name: "Orchestrator (Neon)" });
    assert.match(out[0], /^Orch \(Neon\/Hydro\) \| Ultra/);
    assert.match(out[2], /^↳ Exec · 4 Hydrogen High │ Tokens 100k/);
    assert.equal(settingsOpens(), 1);
    // As on main, the name is display_name || id: the id counts only when display_name is missing or
    // empty, and the same predicate gates the read and the render.
    assert.match(run({ id: "gemini-pro-orchestrator-neon" })[2], /^↳ Exec · /);
    assert.match(run({ display_name: "", id: "gemini-pro-orchestrator-neon" })[2], /^↳ Exec · /);
    assert.equal(settingsOpens(), 3);
    out = run({ display_name: "Automatic", id: "gemini-pro-orchestrator-neon" });
    assert.match(out[0], /^Automatic \| Ultra/);
    assert.match(out[2], /^Tokens 100k/);
    assert.equal(settingsOpens(), 3);
    // No settings I/O for other models, or when the model is hidden.
    run({ display_name: "Gemini 4 Neon (High)", id: "gemini-4-neon-high" });
    run({ display_name: "Orchestrator (Neon)" }, { ...cfg, showModel: false });
    assert.equal(settingsOpens(), 3);
    // Non-string names neither throw nor read.
    assert.doesNotThrow(() => run({ display_name: { toString: null }, id: ["orchestrator"] }));
    assert.equal(settingsOpens(), 3);

    // An empty or relative home, given or from os.homedir(), would resolve against the workspace:
    // no settings file is opened at all.
    const anySettingsOpens = () => open.mock.calls.filter((call) => String(call.arguments[0]).endsWith("settings.json")).length;
    const before = anySettingsOpens();
    for (const bad of ["", "relative/home"]) {
      const viaArg = renderStatusline(JSON.stringify({ terminal_width: 160, plan_tier: "Ultra", model: { display_name: "Orchestrator (Neon)" } }),
        cfg, null, metrics, { homedir: bad }).split("\n");
      assert.match(viaArg[0], /^Orch Neon \| Ultra/, bad);
      const homedir = t.mock.method(os, "homedir", () => bad);
      const viaOs = renderStatusline(JSON.stringify({ terminal_width: 160, plan_tier: "Ultra", model: { display_name: "Orchestrator (Neon)" } }),
        cfg, null, metrics, {}).split("\n");
      homedir.mock.restore();
      assert.match(viaOs[0], /^Orch Neon \| Ultra/, bad);
    }
    assert.equal(anySettingsOpens(), before);

    // Exactly at the cap is read; one byte over is refused, not cut.
    const pair = { planner: "Gemini 4 Neon (Low)", executor: "Gemini 4 Hydrogen (Low)" };
    const cap = 256 * 1024;
    const pad = cap - Buffer.byteLength(`\uFEFF${JSON.stringify({ model: "Orchestrator (Neon)", orchestrator: pair, padding: "" })}`);
    write(pair, "x".repeat(pad));
    assert.equal(fs.statSync(settings).size, cap);
    assert.match(run({ display_name: "Orchestrator (Neon)" })[0], /^Orch \(Neon\/Hydro\) \| Ultra/);
    write(pair, "x".repeat(pad + 1));
    assert.equal(fs.statSync(settings).size, cap + 1);
    out = run({ display_name: "Orchestrator (Neon)" });
    assert.match(out[0], /^Orch Neon \| Ultra/);
    assert.match(out[2], /^4 Hydrogen High │ /);

    // The CLI accepts comments and trailing commas in settings.json; so does the HUD. A URI's "//"
    // is not a comment, and an escaped quote does not end a string.
    fs.writeFileSync(settings, [
      "// user notes",
      "{",
      "  \"note\": \"say \\\"hi\\\" // not a comment\",",
      "  /* the pair */",
      "  \"orchestrator\": {",
      "    \"planner\": \"Gemini 4 Neon (Low)\", // cheap",
      "    \"executor\": \"gemini-api://host/models/gemini-4-hydrogen-low\",",
      "  },",
      "}"
    ].join("\n"));
    assert.match(run({ display_name: "Orchestrator (Neon)" })[0], /^Orch \(Neon\/Hydro\) \| Ultra/);
    // Still invalid after the cleanup: no setting.
    fs.writeFileSync(settings, "{ \"orchestrator\": { \"planner\": \"Gemini 4 Neon (Low)\", \"executor\": \"Gemini 4 Hydrogen (Low)\" /* open");
    assert.match(run({ display_name: "Orchestrator (Neon)" })[0], /^Orch Neon \| Ultra/);
    fs.writeFileSync(settings, "{ \"orchestrator\": { \"planner\": \"Gemini 4 Neon (Low)\",, \"executor\": \"Gemini 4 Hydrogen (Low)\" } }");
    assert.match(run({ display_name: "Orchestrator (Neon)" })[0], /^Orch Neon \| Ultra/);

    // A directory or a FIFO: the header stays as it was, and nothing blocks.
    fs.rmSync(settings);
    fs.mkdirSync(settings);
    assert.match(run({ display_name: "Orchestrator (Neon)" })[0], /^Orch Neon \| Ultra/);
    fs.rmdirSync(settings);
    if (process.platform !== "win32") {
      execFileSync("mkfifo", [settings]);
      assert.match(run({ display_name: "Orchestrator (Neon)" })[0], /^Orch Neon \| Ultra/);
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
