import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { strip, visibleLen } from "../src/ansi";
import { defaultConfig, Config } from "../src/config";
import { Cache } from "../src/quota";
import { OrchestratorConfig, Payload, render, shortModelName, formatCost } from "../src/statusline";

function fixturePayload(): Payload {
  return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "testdata", "statusline_payload.json"), "utf8"));
}

function renderFixture(config: Config, cache: Cache | null = null): string {
  return render(fixturePayload(), {
    config,
    quota: cache,
    gitBranch: "main",
    now: new Date("2026-05-19T12:00:00Z")
  });
}

test("short model name strips Gemini and compacts tier", () => {
  const cases: Record<string, string> = {
    "Gemini 3.8 Flash (High)": "3.8 Flash High",
    "Gemini 3.7 Flash (Medium)": "3.7 Flash Med",
    "Gemini 3.6 Flash (Low)": "3.6 Flash Low",
    "GPT-OSS 120B (Medium)": "GPT-OSS 120B Med",
    "Gemini 3.5 Flash (High)": "3.5 Flash High",
    "Gemini 3.1 Pro (High)": "3.1 Pro High",
    "Gemini 3.5 Flash (Medium)": "3.5 Flash Med",
    "Claude Sonnet 4.6 (Thinking)": "Sonnet 4.6",
    "Claude Opus 4.6 (Thinking)": "Opus 4.6",
    "Gemini 4 Neon (High)": "4 Neon High",
    "Gemini 4 Neon (XHigh)": "4 Neon XHigh",
    "Gemini 4 Hydrogen (XHigh)": "4 Hydrogen XHigh",
    "Orchestrator (Carbon)": "Orch Carbon",
    "Orchestrator (Argon)": "Orch Argon",
    "Orchestrator (Neon)": "Orch Neon",
    "Orchestrator": "Orch"
  };
  for (const [input, want] of Object.entries(cases)) {
    assert.equal(shortModelName(input), want);
  }
  // Keeps the 18-column cap intact.
  const long = shortModelName("Orchestrator (Very Long Planner Name)");
  assert.equal(visibleLen(long), 18);
  assert.ok(long.endsWith("..."));
});

test("combined model plan badge and no duplicate model", () => {
  const out = strip(renderFixture(defaultConfig()));
  assert.match(out, / 3\.5 Flash Med \|  Pro/);
  assert.equal((out.match(/3\.5 Flash Med/g) ?? []).length, 1);
});

test("uses structured model effort as a fallback and keeps it visible on long model names", () => {
  const payload = { ...fixturePayload(), terminal_width: 150 };
  const config = { ...defaultConfig(), color: false, showIcons: false };
  const line = (display_name: string, effort: string) => {
    const model = { display_name, effort };
    return render({ ...payload, model }, { config }).split("\n")[0];
  };
  assert.match(line("Custom", "max"), /^Custom Max \|/);
  assert.match(line("Very long custom model", "xhigh"), /^Very long\.\.\. XHigh \|/);
  assert.match(line("Gemini 4 Neon (Extra High)", "xhigh"), /^4 Neon Extra High \|/);
  assert.match(line("Custom", "\x1b[31m"), /^Custom \|/);
});

test("disabled payload buckets block structured and legacy cached quota", () => {
  const now = new Date("2026-05-19T12:00:00Z");
  const disabled = { remaining_fraction: 0.4, disabled: true };
  const reset_time = "2026-05-19T13:00:00Z";
  const payload = { ...fixturePayload(), terminal_width: 150, quota: {
    "gemini-5h": disabled,
    "gemini-weekly": { remaining_fraction: 0.8, reset_time }
  } };
  const config = { ...defaultConfig(), color: false, showIcons: false, showProgressBar: false };
  const models = { "Gemini 3.5 Flash (Medium)": { remainingFraction: 0.1, resetTime: reset_time } };
  for (const quota of [null, { models, timestamp: now.toISOString() }, {
    models: {}, quota: { "gemini-5h": { remaining_fraction: 0.1, reset_time } }
  }]) {
    const line = render(payload, { config, quota, now }).split("\n")[1];
    assert.match(line, /Usage 80% left/);
    assert.doesNotMatch(line, /(?:10|40)%/);
  }
});

test("cached disabled buckets stay hidden without masking a live payload", () => {
  const now = new Date("2026-05-19T12:00:00Z");
  const reset_time = "2026-05-19T13:00:00Z";
  const disabled = { disabled: true, remaining_fraction: 0, reset_time };
  const quota: Cache = {
    timestamp: now.toISOString(), models: {},
    quota: { "gemini-5h": disabled }
  };
  const payload = { ...fixturePayload(), terminal_width: 150 };
  const config = { ...defaultConfig(), color: false, showIcons: false, showProgressBar: false };
  assert.doesNotMatch(render(payload, { config, quota, now }), /Usage/);
  assert.match(render({ ...payload, quota: { "gemini-5h": { remaining_fraction: 0.7, reset_time } } }, { config, quota, now }), /Usage 70% left/);
});

test("absolute quota is rendered as a remaining amount in every layout and never becomes a percentage", () => {
  const now = new Date("2026-05-19T12:00:00Z");
  const reset_time = "2026-05-19T13:00:00Z";
  const payload = { ...fixturePayload(), terminal_width: 150, quota: {
    "gemini-5h": { remaining_amount: 12.5, reset_time, reset_in_seconds: 3600 }
  } };
  const config = { ...defaultConfig(), color: false, showIcons: false };
  const quota = { models: {}, quota: { "gemini-5h": { remaining_fraction: 0.1, reset_time } } };
  assert.match(render(payload, { config, quota, now }), /Usage 12\.5 left Reset 1h 0m/);
  assert.match(render({ ...payload, terminal_width: 24 }, { config, quota, now }), /Use 12\.5 left/);
  assert.match(render(payload, { config: { ...config, multiline: false, usageValue: "used" }, quota, now }), /Usage 12\.5 left/);
  const mixed = { ...payload.quota, "gemini-weekly": { remaining_fraction: 0.7, reset_time } };
  assert.match(render({ ...payload, quota: mixed }, { config, now }), /12\.5 left.+70%/);
  const cachedAmount = { models: {}, quota: { "gemini-5h": { remaining_amount: 0, reset_time } } };
  assert.match(render(fixturePayload(), { config, quota: cachedAmount, now }), /Usage 0 left/);
});

test("absolute quota stays short and readable over its whole range", () => {
  const now = new Date("2026-05-19T12:00:00Z");
  const config = { ...defaultConfig(), color: false, showIcons: false };
  const cases: Array<[number, string]> = [
    [0, "0"], [1e-7, "<0.01"], [0.0099, "<0.01"], [0.01, "0.01"], [0.1 + 0.2, "0.3"],
    [12.5, "12.5"], [12.3456789, "12.35"], [99.999, "100"], [1500, "1500"],
    [999_999.99, "999999.99"], [999_999.999, "1M"], [1_234_567.891, "1.23M"],
    [999_994_000, "999.99M"], [999_999_000, "1B"], [2.5e12, "2.5T"], [999.999e12, ">999T"], [1e21, ">999T"]
  ];
  for (const [remaining_amount, want] of cases) {
    const payload = { ...fixturePayload(), terminal_width: 150, quota: { "gemini-5h": { remaining_amount } } };
    assert.equal(render(payload, { config, now }).split("\n")[1].split("│ ")[1], `Usage ${want} left`, String(remaining_amount));
  }
});

test("a narrow terminal shows a used-up absolute window ahead of a percentage", () => {
  const now = new Date("2026-05-19T12:00:00Z");
  const reset_time = "2026-05-19T13:00:00Z";
  const config = { ...defaultConfig(), color: false, showIcons: false };
  const line = (fiveHour: object, weekly: object) => render({
    ...fixturePayload(), terminal_width: 24, quota: { "gemini-5h": fiveHour, "gemini-weekly": weekly }
  }, { config, now }).split("\n")[1];
  const percent = { remaining_fraction: 0.7, reset_time, reset_in_seconds: 3600 };
  const amount = (remaining_amount: number) => ({ remaining_amount, reset_time, reset_in_seconds: 3600 });
  assert.match(line(amount(0), percent), /Use 0 left$/);
  assert.match(line(percent, amount(0)), /Use 0 left$/);
  assert.match(line(amount(12), amount(0)), /Use 0 left$/);
  assert.match(line(amount(12), percent), /Use 70% left$/);
});

test("an absolute payload reading is reconciled with the cache like a percentage", () => {
  const now = new Date("2026-05-19T12:00:00Z");
  const config = { ...defaultConfig(), color: false, showIcons: false, showProgressBar: false };
  const usage = (payloadBucket: object, cacheBucket: object) => render(
    { ...fixturePayload(), terminal_width: 150, quota: { "gemini-5h": payloadBucket } },
    { config, now, quota: { timestamp: now.toISOString(), models: {}, quota: { "gemini-5h": cacheBucket } } }
  ).split("\n")[1].split("│ ")[1];
  const ended = "2026-05-19T11:00:00Z", current = "2026-05-19T16:00:00Z", next = "2026-05-19T17:00:00Z";
  const live = { reset_time: current, reset_in_seconds: 14_400 };
  // A window that has already reset yields to a live cached reading, whichever kind either one is.
  assert.equal(usage({ remaining_amount: 0, reset_time: ended }, { remaining_amount: 50, reset_time: current }), "Usage 50 left Reset 4h 0m");
  assert.equal(usage({ remaining_amount: 0, reset_time: ended }, { remaining_fraction: 0.6, reset_time: current }), "Usage 60% left Reset 4h 0m");
  assert.equal(usage({ remaining_fraction: 0.1, reset_time: ended }, { remaining_amount: 50, reset_time: current }), "Usage 50 left Reset 4h 0m");
  // Within one window the lower amount is the newer one.
  assert.equal(usage({ remaining_amount: 100, ...live }, { remaining_amount: 20, reset_time: current }), "Usage 20 left Reset 4h 0m");
  assert.equal(usage({ remaining_amount: 20, ...live }, { remaining_amount: 100, reset_time: current }), "Usage 20 left Reset 4h 0m");
  // A payload from a later window is not pulled back to the earlier one.
  assert.equal(usage({ remaining_amount: 100, reset_time: next, reset_in_seconds: 18_000 }, { remaining_amount: 20, reset_time: current }), "Usage 100 left Reset 5h 0m");
  // Live readings of different kinds cannot be compared, so the payload stands.
  assert.equal(usage({ remaining_amount: 100, ...live }, { remaining_fraction: 0.1, reset_time: current }), "Usage 100 left Reset 4h 0m");
  assert.equal(usage({ remaining_fraction: 0.9, ...live }, { remaining_amount: 0, reset_time: current }), "Usage 90% left Reset 4h 0m");
});

test("a cached bucket without a reset time keeps only the reading it was accepted for", () => {
  const now = new Date("2026-05-19T12:00:00Z");
  const config = { ...defaultConfig(), color: false, showIcons: false, showProgressBar: false };
  const usage = (bucket: object, payloadQuota?: Payload["quota"]) => render(
    { ...fixturePayload(), terminal_width: 150, quota: payloadQuota },
    { config, now, quota: { timestamp: now.toISOString(), models: {}, quota: { "gemini-5h": { reset_time: "1970-01-01T00:00:00Z", ...bucket } } } }
  ).split("\n")[1].split("│ ")[1];
  for (const remaining_fraction of [2, -1]) {
    assert.equal(usage({ remaining_fraction, remaining_amount: 12.5 }), "Usage 12.5 left", String(remaining_fraction));
  }
  // With both, the fraction counts: an untouched window replaces a payload window that has ended.
  const ended = { "gemini-5h": { remaining_fraction: 0.2, reset_time: "2026-05-19T11:00:00Z" } };
  assert.equal(usage({ remaining_fraction: 1, remaining_amount: 50 }, ended), "Usage 100% left");
});

function renderUsageWithCachedAmount(
  payloadBucket: NonNullable<Payload["quota"]>[string] | undefined,
  cacheReset: string | undefined,
  timestamp = "2026-12-01T11:58:00Z"
): string {
  const now = new Date("2026-12-01T12:00:00Z");
  const config = { ...defaultConfig(), color: false, showIcons: false, showProgressBar: false };
  const quota: Cache = {
    models: {},
    source: "usage",
    timestamp,
    quota: { "gemini-5h": { remaining_amount: 0, reset_time: cacheReset } }
  };
  const payload = {
    ...fixturePayload(),
    model: { display_name: "Gemini 4 Neon" },
    terminal_width: 150,
    quota: payloadBucket && { "gemini-5h": payloadBucket }
  };
  return render(payload, { config, quota, now }).split("\n")[1].split("│ ")[1];
}

const amountCacheResets = ["1970-01-01T00:00:00Z", "0001-01-01T00:00:00Z"];

test("an absolute cache without a live reset cannot override a live absolute payload", () => {
  const reset_time = "2026-12-01T16:59:30Z";
  const reset_in_seconds = 17_970;
  for (const cacheReset of [...amountCacheResets, undefined]) {
    assert.equal(renderUsageWithCachedAmount({ remaining_amount: 100, reset_time, reset_in_seconds }, cacheReset), "Usage 100 left Reset 4h 59m", cacheReset);
    assert.match(renderUsageWithCachedAmount({ remaining_amount: 100, reset_time }, cacheReset), /^Usage 100 left Reset \d{2}:\d{2}$/, cacheReset);
    assert.equal(renderUsageWithCachedAmount({ remaining_amount: 100, reset_in_seconds }, cacheReset), "Usage 100 left Reset 4h 59m", cacheReset);
  }
});

test("an absolute sentinel cache still shows by itself or wins a comparison without a live payload reset", () => {
  for (const cacheReset of amountCacheResets) {
    assert.equal(renderUsageWithCachedAmount(undefined, cacheReset), "Usage 0 left");
    assert.equal(renderUsageWithCachedAmount(undefined, cacheReset, "2026-12-01T12:01:00Z"), undefined);
    assert.equal(renderUsageWithCachedAmount({ remaining_amount: 100 }, cacheReset), "Usage 0 left");
  }
});

test("an absolute sentinel cache can replace an ended payload only if sampled after its reset", () => {
  const ended = { remaining_amount: 100, reset_time: "2026-12-01T11:57:00Z" };
  for (const cacheReset of amountCacheResets) {
    assert.equal(renderUsageWithCachedAmount(ended, cacheReset), "Usage 0 left");
    assert.equal(renderUsageWithCachedAmount(ended, cacheReset, "2026-12-01T11:56:00Z"), undefined);
    assert.equal(renderUsageWithCachedAmount(ended, cacheReset, "2026-12-01T12:01:00Z"), undefined);
  }
});

test("a missing model name gets no effort level", () => {
  assert.equal(shortModelName("Gemini", "high"), "");
  const config = { ...defaultConfig(), color: false, showIcons: false };
  assert.match(render({ model: { effort: "high" }, plan_tier: "Pro", terminal_width: 100 }, { config }), /^Pro Tier │/);
});

test("multiline default shape uses context and quota", () => {
  const cache: Cache = {
    models: {
      "Gemini 3.5 Flash (Medium)": {
        remainingFraction: 0.20,
        resetTime: "2026-05-19T12:44:00Z"
      }
    }
  };
  const out = strip(renderFixture(defaultConfig(), cache));
  const lines = out.split("\n");
  assert.equal(lines.length, 2);
  assert.match(lines[0], / 3\.5 Flash Med \|  Pro/);
  assert.match(lines[0], / agy-hud/);
  assert.match(lines[0], / main/);
  assert.match(lines[0], /Idle/);
  assert.doesNotMatch(lines[0], /  \|  |  │  /);
  assert.match(lines[1], /Context/);
  assert.match(lines[1], /12%/);
  assert.doesNotMatch(lines[1], /  \|  |  │  /);
  assert.match(lines[1], /Usage/);
  assert.match(lines[1], /20% left/);
  assert.match(lines[1], /Usage ██░░░░░░ 20% left ↻ Reset \d\d:\d\d/);
  assert.doesNotMatch(lines[1], /↻ 00:44/);
  assert.doesNotMatch(lines[1], /resets/);
  assert.doesNotMatch(lines[1], /Idle/);
});

test("remaining quota renders as a context-style bar from precise fraction", () => {
  const cache: Cache = {
    models: {
      "Gemini 3.5 Flash (Medium)": {
        remainingFraction: 0.8475794,
        resetTime: "2026-05-19T14:04:00Z"
      }
    }
  };
  const config = defaultConfig();
  config.color = false;

  const out = strip(renderFixture(config, cache));

  assert.match(out, /Usage ███████░ 85% left ↻ Reset \d\d:\d\d/);
  assert.doesNotMatch(out, /\u2009/);
  assert.doesNotMatch(out, /↻ 02:04/);
});

test("official quota payload renders five-hour and weekly windows over stale quota cache", () => {
  const payload = fixturePayload();
  payload.terminal_width = 160;
  payload.quota = {
    "gemini-5h": {
      remaining_fraction: 0.8423024,
      reset_time: "2026-06-15T08:21:23Z",
      reset_in_seconds: 16151
    },
    "gemini-weekly": {
      remaining_fraction: 0.90918493,
      reset_time: "2026-06-19T01:21:19Z",
      reset_in_seconds: 336547
    }
  };
  const staleCache: Cache = {
    models: {
      "Gemini 3.5 Flash (Medium)": {
        remainingFraction: 0.2,
        resetTime: "2026-05-19T12:44:00Z"
      }
    }
  };
  const config = defaultConfig();
  config.color = false;

  const out = strip(render(payload, {
    config,
    quota: staleCache,
    gitBranch: "main",
    now: new Date("2026-06-15T03:52:00Z")
  }));

  assert.match(out, /Usage ████████░░ 84% \(↻ 4h 29m\) \|  █████████░ 91% \(↻ 3d 21h\)/);
  assert.doesNotMatch(out, /20% left/);
});

test("untouched official third-party quota does not override consumed active-model cache", () => {
  const payload = fixturePayload();
  payload.model = { display_name: "Claude Opus 4.6 (Thinking)" };
  payload.quota = {
    "3p-5h": {
      remaining_fraction: 1,
      reset_time: "2026-06-27T09:48:56Z"
    }
  };
  const cache: Cache = {
    timestamp: "2026-06-27T04:51:30Z",
    models: {
      "Claude Opus 4.6 (Thinking)": {
        remainingFraction: 0.92,
        resetTime: "2026-06-27T09:48:56Z"
      }
    }
  };
  const config = defaultConfig();
  config.color = false;
  config.contextValue = "both";

  const out = strip(render(payload, {
    config,
    quota: cache,
    gitBranch: "main",
    now: new Date("2026-06-27T04:52:00Z")
  }));

  assert.match(out, /Usage ███████░ 92% left ↻ Reset \d\d:\d\d/);
  assert.doesNotMatch(out, /100% left/);
});

test("fresh active-model cache can override stale official third-party quota with higher remaining value", () => {
  const payload = fixturePayload();
  payload.model = { display_name: "Claude Opus 4.6 (Thinking)" };
  payload.quota = {
    "3p-5h": {
      remaining_fraction: 0.29,
      reset_time: "2026-06-27T09:48:56Z"
    }
  };
  const cache: Cache = {
    timestamp: "2026-06-27T05:08:37Z",
    models: {
      "Claude Opus 4.6 (Thinking)": {
        remainingFraction: 0.1661196,
        resetTime: "2026-06-27T09:48:56Z"
      }
    }
  };
  const config = defaultConfig();
  config.color = false;

  const out = strip(render(payload, {
    config,
    quota: cache,
    gitBranch: "main",
    now: new Date("2026-06-27T05:09:00Z")
  }));

  assert.match(out, /Usage █░░░░░░░ 17% left ↻ Reset \d\d:\d\d/);
  assert.doesNotMatch(out, /29% left/);
});

test("official quota uses third-party buckets for Claude and GPT models", () => {
  const payload = fixturePayload();
  payload.model = { display_name: "Claude Sonnet 4.6 (Thinking)" };
  payload.quota = {
    "3p-5h": {
      remaining_fraction: 0.48,
      reset_time: "2026-06-15T08:52:11Z"
    },
    "gemini-5h": {
      remaining_fraction: 0.84,
      reset_time: "2026-06-15T08:21:23Z"
    }
  };
  const config = defaultConfig();
  config.color = false;

  const out = strip(render(payload, {
    config,
    gitBranch: "main",
    now: new Date("2026-06-15T03:52:00Z")
  }));

  assert.match(out, /Sonnet 4\.6/);
  assert.match(out, /Usage ████░░░░ 48% left ↻ Reset \d\d:\d\d/);
});

test("agent state can be hidden", () => {
  const config = defaultConfig();
  config.showAgentState = false;
  assert.doesNotMatch(strip(renderFixture(config)), /Idle/);
});

test("current Gemini, Claude and GPT labels select the matching dual quota windows", () => {
  for (const [label, wantFiveHour, wantWeekly] of [
    ["Gemini 3.8 Flash (High)", "42%", "81%"],
    ["Claude Sonnet 4.6 (Thinking)", "13%", "67%"],
    ["GPT-OSS 120B (Medium)", "13%", "67%"]
  ]) {
    const payload = { ...fixturePayload(), terminal_width: 180, model: { display_name: label }, quota: {
      "gemini-5h": { remaining_fraction: 0.42 }, "gemini-weekly": { remaining_fraction: 0.81 },
      "3p-5h": { remaining_fraction: 0.13 }, "3p-weekly": { remaining_fraction: 0.67 }
    } };
    const usage = render(payload, { config: { ...defaultConfig(), color: false } }).split("\n")[1];
    assert.match(usage, new RegExp(wantFiveHour));
    assert.match(usage, new RegExp(wantWeekly));
  }
});

// A real Antigravity CLI 1.4.5 payload (sanitized) with Gemini 4 Argon selected on a Pro plan. /usage
// lists Argon as its own group there, with a weekly limit and no 5-hour one, so neither Gemini bucket
// applies: here they read 100% and 39% left while Argon itself has nothing left.
test("Gemini 4 Argon reads its own weekly bucket from a real 1.4.5 payload", () => {
  const payload = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "testdata", "statusline_payload_1.4.5.json"), "utf8"));
  const out = strip(render(payload, { config: defaultConfig(), quota: null, gitBranch: "main", now: new Date("2026-10-22T13:06:20Z") }));
  const [line1, line2] = out.split("\n");
  assert.match(line1, /4 Argon Med/);
  assert.match(line2, /Usage \S+ 0% left ↻ Reset 1d 13h/);
  assert.doesNotMatch(line2, /39%|100%/);
});

test("Gemini 4 Argon falls back to the Gemini buckets when it has no bucket of its own", () => {
  // Ultra plans count Argon against the larger Gemini bucket, so the payload has no Argon entry.
  const payload = { ...fixturePayload(), terminal_width: 180, model: { display_name: "Gemini 4 Argon (Medium)" }, quota: {
    "gemini-5h": { remaining_fraction: 0.42 }, "gemini-weekly": { remaining_fraction: 0.81 }
  } };
  const usage = render(payload, { config: { ...defaultConfig(), color: false } }).split("\n")[1];
  assert.match(usage, /42%.*81%/);
});

test("Gemini 4 Argon reads its weekly bucket from a usage cache when the payload has no quota", () => {
  const payload = fixturePayload();
  payload.model = { display_name: "Gemini 4 Argon (Medium)" };
  payload.quota = undefined;
  const config = defaultConfig();
  config.color = false;
  const cache: Cache = { timestamp: "2026-06-15T03:51:00Z", source: "usage", models: {},
    quota: { "gemini-argon-wtu-weekly": { remaining_fraction: 0.25, reset_time: weeklyReset } } };
  const out = strip(render(payload, { config, quota: cache, gitBranch: "main", now: new Date("2026-06-15T03:52:00Z") }));
  assert.match(out, /Usage \S+ 25% left ↻ Reset 3d 21h/);
});

// Whether Argon has a bucket of its own is a fact about the plan, and the payload states it for the
// current session. A /usage cache read on a Pro plan must not keep Argon off the Gemini buckets once
// the payload, as on an Ultra plan, carries none.
test("an Argon bucket only in the usage cache does not override a payload without one", () => {
  const payload = fixturePayload();
  payload.terminal_width = 180;
  payload.model = { display_name: "Gemini 4 Argon (Medium)" };
  payload.quota = {
    "gemini-5h": { remaining_fraction: 0.7, reset_time: fiveHourReset, reset_in_seconds: 16151 },
    "gemini-weekly": { remaining_fraction: 0.8, reset_time: weeklyReset, reset_in_seconds: 336547 }
  };
  const config = defaultConfig();
  config.color = false;
  const cache: Cache = { timestamp: "2026-06-15T03:51:00Z", source: "usage", models: {},
    quota: { "gemini-argon-wtu-weekly": { remaining_fraction: 0, reset_time: weeklyReset } } };
  const line = strip(render(payload, { config, quota: cache, gitBranch: "main", now: new Date("2026-06-15T03:52:00Z") })).split("\n")[1];
  assert.match(line, /70%.*80%/);
  assert.doesNotMatch(line, /0% left/);
});

// Only Gemini buckets say anything about how the plan treats Argon. A payload carrying nothing but
// third-party quota is silent on it, so the cache still decides.
test("a payload with only third-party quota leaves the Argon decision to the usage cache", () => {
  const payload = fixturePayload();
  payload.model = { display_name: "Gemini 4 Argon (Medium)" };
  payload.quota = { "3p-5h": { remaining_fraction: 0.9, reset_time: fiveHourReset } };
  const config = defaultConfig();
  config.color = false;
  const cache: Cache = { timestamp: "2026-06-15T03:51:00Z", source: "usage", models: {},
    quota: { "gemini-argon-wtu-weekly": { remaining_fraction: 0.25, reset_time: weeklyReset } } };
  const out = strip(render(payload, { config, quota: cache, gitBranch: "main", now: new Date("2026-06-15T03:52:00Z") }));
  assert.match(out, /Usage \S+ 25% left/);
});

test("Gemini models other than Argon ignore the Argon bucket", () => {
  const payload = { ...fixturePayload(), terminal_width: 180, model: { display_name: "Gemini 3.8 Flash (High)" }, quota: {
    "gemini-5h": { remaining_fraction: 0.42 }, "gemini-weekly": { remaining_fraction: 0.81 },
    "gemini-argon-wtu-weekly": { remaining_fraction: 0 }
  } };
  const usage = render(payload, { config: { ...defaultConfig(), color: false } }).split("\n")[1];
  assert.match(usage, /42%.*81%/);
});

// Orchestrator (X) plans with Gemini 4 X and hands execution to Gemini 4 Hydrogen, which draws on the
// Gemini buckets. Measured on Ultra (CLI 1.5.14): an Orchestrator run moved only gemini-5h and
// gemini-weekly. With an Argon planner the Gemini buckets still apply, not Argon's own weekly one.
test("Orchestrator (Argon) reads the Gemini buckets, not Argon's own", () => {
  const payload = { ...fixturePayload(), terminal_width: 180, model: { display_name: "Orchestrator (Argon)" }, quota: {
    "gemini-5h": { remaining_fraction: 0.42 }, "gemini-weekly": { remaining_fraction: 0.81 },
    "gemini-argon-wtu-weekly": { remaining_fraction: 0 }
  } };
  const usage = render(payload, { config: { ...defaultConfig(), color: false } }).split("\n")[1];
  assert.match(usage, /42%.*81%/);
});

test("Orchestrator (Argon) reads the Gemini buckets from a usage cache that also holds Argon's", () => {
  const payload = fixturePayload();
  payload.terminal_width = 180;
  payload.model = { display_name: "Orchestrator (Argon)" };
  payload.quota = undefined;
  const config = defaultConfig();
  config.color = false;
  const cache: Cache = { timestamp: "2026-06-15T03:51:00Z", source: "usage", models: {},
    quota: {
      "gemini-5h": { remaining_fraction: 0.7, reset_time: fiveHourReset },
      "gemini-weekly": { remaining_fraction: 0.8, reset_time: weeklyReset },
      "gemini-argon-wtu-weekly": { remaining_fraction: 0.25, reset_time: weeklyReset }
    } };
  const line = strip(render(payload, { config, quota: cache, gitBranch: "main", now: new Date("2026-06-15T03:52:00Z") })).split("\n")[1];
  assert.match(line, /70%.*80%/);
  assert.doesNotMatch(line, /75%|25%/);
});

test("context value formats", () => {
  const cases: Record<string, string> = {
    percent: "Context █░░░░░░░░░ 12%",
    tokens: "Context █░░░░░░░░░ 125k/1M",
    both: "Context █░░░░░░░░░ 12% (125k/1M)"
  };
  for (const [value, want] of Object.entries(cases)) {
    const config = defaultConfig();
    config.color = false;
    config.contextValue = value;
    assert.match(renderFixture(config), new RegExp(want.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
});

test("context percent ignores volatile output token count", () => {
  const payload = fixturePayload();
  payload.context_window = {
    total_input_tokens: 60_000,
    total_output_tokens: 40_000,
    context_window_size: 1_000_000,
    used_percentage: 10
  };
  const config = defaultConfig();
  config.color = false;
  config.contextValue = "both";

  const out = strip(render(payload, {
    config,
    gitBranch: "main",
    now: new Date("2026-05-19T12:00:00Z")
  }));

  assert.match(out, /Context .* 6%/);
  assert.match(out, /\(60k\/1M\)/);
  assert.doesNotMatch(out, /Context .* 10%/);
  assert.doesNotMatch(out, /\(100k\/1M\)/);
});

test("usage value can show percent used", () => {
  const cache: Cache = {
    models: {
      "Gemini 3.5 Flash (Medium)": {
        remainingFraction: 0.20,
        resetTime: "2026-05-19T12:44:00Z"
      }
    }
  };
  const config = defaultConfig();
  config.color = false;
  config.usageValue = "percent";
  assert.match(renderFixture(config, cache), /Usage ██████░░ 80% ↻ Reset \d\d:\d\d/);
  assert.doesNotMatch(renderFixture(config, cache), /↻ 00:44/);
});

test("header uses theme palette ANSI colors", () => {
  const out = renderFixture(defaultConfig());
  const lines = out.split("\n");
  assert.match(lines[0], /\x1b\[34m 3\.5 Flash Med \|  Pro\x1b\[0m/);
  assert.match(lines[0], /\x1b\[33m agy-hud\x1b\[0m/);
  assert.match(lines[0], /\x1b\[35m main\x1b\[0m/);
});

test("remaining usage bar color reflects used percentage", () => {
  const cache: Cache = {
    models: {
      "Gemini 3.5 Flash (Medium)": {
        remainingFraction: 0.40,
        resetTime: "2026-05-19T12:44:00Z"
      }
    }
  };
  const out = renderFixture(defaultConfig(), cache);
  assert.match(out, /Usage \x1b\[33m███░░░░░\x1b\[0m/);
  assert.match(strip(out), /40% left/);
});

test("quota miss omits usage without fake limit", () => {
  const out = strip(renderFixture(defaultConfig()));
  assert.doesNotMatch(out, /Limit --/);
  assert.doesNotMatch(out, /Usage/);
  assert.doesNotMatch(out, /weekly/);
});

test("full remaining quota hides inactive reset countdown", () => {
  const cache: Cache = {
    models: {
      "Gemini 3.5 Flash (Medium)": {
        remainingFraction: 1,
        resetTime: "2026-05-19T14:44:00Z"
      }
    }
  };
  const out = strip(renderFixture(defaultConfig(), cache));
  assert.match(out, /Usage/);
  assert.match(out, /100% left/);
  assert.doesNotMatch(out, /↻/);
  assert.doesNotMatch(out, /02:44/);
});

test("payload model wins over stale cache active model", () => {
  const payload = fixturePayload();
  payload.model = { display_name: "Claude Sonnet 4.6 (Thinking)" };
  const cache: Cache = {
    models: {
      "Gemini 3.5 Flash (High)": {
        remainingFraction: 0.8,
        resetTime: "2026-05-19T12:44:00Z"
      },
      "Claude Sonnet 4.6 (Thinking)": {
        remainingFraction: 1,
        resetTime: "2026-05-19T16:44:00Z"
      }
    }
  };

  const out = strip(render(payload, {
    config: defaultConfig(),
    quota: { ...cache, active_model: "Gemini 3.5 Flash (High)" } as Cache,
    gitBranch: "main",
    now: new Date("2026-05-19T12:00:00Z")
  }));

  assert.match(out, /Sonnet 4\.6/);
  assert.match(out, /100% left/);
  assert.doesNotMatch(out, /3\.5 Flash High/);
});

test("single-line can show token detail only when it fits", () => {
  const config = defaultConfig();
  config.multiline = false;
  config.showProgressBar = false;
  const out = strip(renderFixture(config));
  assert.doesNotMatch(out, /\n/);
  assert.match(out, /\(125k\/1M\)/);

  const payload = fixturePayload();
  payload.terminal_width = 35;
  const narrow = render(payload, {
    config,
    gitBranch: "main",
    now: new Date("2026-05-19T12:00:00Z")
  });
  assert.doesNotMatch(strip(narrow), /\(125k\/1M\)/);
  assert.ok(visibleLen(narrow) <= 35);
});

test("color can be disabled", () => {
  const config = defaultConfig();
  config.color = false;
  assert.doesNotMatch(renderFixture(config), /\x1b\[/);
});

test("icons can be disabled", () => {
  const config = defaultConfig();
  config.showIcons = false;
  const out = strip(renderFixture(config));
  for (const icon of ["", "", "", "", "↻"]) {
    assert.doesNotMatch(out, new RegExp(icon));
  }
  assert.match(out, /3\.5 Flash Med \| Pro/);
  assert.match(out, /agy-hud/);
  assert.match(out, /main/);
});

test("sensitive payload fields never leak", () => {
  const payload = fixturePayload();
  payload.email = "private-email-value";
  payload.session_id = "private-session-value";
  payload.conversation_id = "private-conversation-value";
  payload.transcript_path = "private-transcript-location";
  const out = render(payload, {
    config: defaultConfig(),
    quota: { email: "private-cache-email-value", models: {} },
    now: new Date("2026-05-19T12:00:00Z")
  });
  const lower = strip(out).toLowerCase();
  for (const forbidden of ["private-email-value", "private-session-value", "private-conversation-value", "private-transcript-location", "csrf", "cookie", "token", "key"]) {
    assert.doesNotMatch(lower, new RegExp(forbidden));
  }
});

test("width degradation keeps every line within terminal width", () => {
  for (const width of [10, 20, 30, 40, 60, 80]) {
    const payload = fixturePayload();
    payload.terminal_width = width;
    const out = render(payload, {
      config: defaultConfig(),
      gitBranch: "main",
      now: new Date("2026-05-19T12:00:00Z")
    });
    for (const line of out.split("\n")) {
      assert.ok(visibleLen(line) <= width, `width ${width} exceeded by line ${JSON.stringify(line)}`);
    }
  }
});

test("formatCost formats USD values cleanly", () => {
  assert.equal(formatCost(0), "$0.00");
  assert.equal(formatCost(-1), "$0.00");
  assert.equal(formatCost(Number.NaN), "$0.00");
  assert.equal(formatCost(0.0004), "<$0.001");
  assert.equal(formatCost(0.0042), "$0.004");
  assert.equal(formatCost(0.012), "$0.01");
  assert.equal(formatCost(0.158), "$0.16");
  assert.equal(formatCost(1.25), "$1.25");
  assert.equal(formatCost(12.5), "$12.50");
});

test("renders cost at the end of line 1 when available", () => {
  const payload = fixturePayload();
  payload.cost = {
    total_usd: 0.0345
  };
  const out = strip(render(payload, {
    config: defaultConfig(),
    gitBranch: "main",
    now: new Date("2026-05-19T12:00:00Z")
  }));
  const line1 = out.split("\n")[0];
  assert.match(line1, /Idle │ \$0\.03$/);

  // Can be disabled via showCost
  const noCostConfig = defaultConfig();
  noCostConfig.showCost = false;
  const noCostOut = strip(render(payload, {
    config: noCostConfig,
    gitBranch: "main",
    now: new Date("2026-05-19T12:00:00Z")
  }));
  assert.doesNotMatch(noCostOut.split("\n")[0], /\$0\.03/);
});

test("single-line renders cost at the end when it fits", () => {
  const payload = fixturePayload();
  payload.cost = {
    total_usd: 0.12
  };
  const config = defaultConfig();
  config.multiline = false;
  const out = strip(render(payload, {
    config,
    gitBranch: "main",
    now: new Date("2026-05-19T12:00:00Z")
  }));
  assert.doesNotMatch(out, /\n/);
  assert.match(out, /Idle  \$0\.12$/);
});

test("multiline drops cost before directory or branch at boundary widths", () => {
  const payload: Payload = {
    model: { display_name: "Claude Sonnet 4.6" }, cwd: "/workspace/project",
    plan_tier: "Google AI Pro", agent_state: "idle", cost: { total_usd: 0 }
  };
  const config = { ...defaultConfig(), color: false, showIcons: false };
  const cases = [
    [40, "Sonnet 4.6 | Pro │ project │ main │ Idle"],
    [32, "Sonnet 4.6 | Pro │ main │ Idle"]
  ] as const;
  for (const [width, want] of cases) {
    assert.equal(render({ ...payload, terminal_width: width }, { config, gitBranch: "main" }).split("\n")[0], want);
  }
});

test("single-line drops cost before quota at boundary width", () => {
  const payload: Payload = {
    model: { display_name: "Claude Sonnet 4.6" }, plan_tier: "Google AI Pro",
    terminal_width: 50, agent_state: "idle", context_window: { used_percentage: 12 },
    quota: { "3p-5h": { remaining_fraction: 0.01 } }, cost: { total_usd: 0 }
  };
  const config = { ...defaultConfig(), multiline: false, color: false, showIcons: false };
  assert.equal(render(payload, { config }), "Sonnet 4.6 | Pro  Ctx 12%  Usage 1% left  Idle");
});

test("cost estimates are marked in both layouts using the provided total", () => {
  for (const multiline of [true, false]) {
    const config = { ...defaultConfig(), multiline, color: false };
    const payload = { ...fixturePayload(), terminal_width: 180, cost: { total_usd: 1.25, subagent_usd: 0.25, estimated: true } };
    assert.match(render(payload, { config }).split("\n")[0], /~\$1\.25$/);
    payload.cost.estimated = false;
    assert.match(render(payload, { config }).split("\n")[0], /[^~]\$1\.25$/);
  }
});

test("invalid cost is omitted rather than reported as zero spend", () => {
  for (const multiline of [true, false]) {
    for (const total_usd of [NaN, Infinity, -1]) {
      const out = render({ ...fixturePayload(), cost: { total_usd }, terminal_width: 180 }, {
        config: { ...defaultConfig(), multiline, color: false }
      });
      assert.doesNotMatch(out, /\$/);
    }
  }
});

test("plan badges normalize known tiers and do not call unknown paid plans Free", () => {
  const cases = [
    ["Pro", "Pro"], ["Google AI Pro", "Pro"], [" pro ", "Pro"],
    ["Ultra", "Ultra"], ["Google AI Ultra", "Ultra"], ["Free", "Free"],
    ["Google AI Free", "Free"], ["Enterprise", "Plan ?"], ["", "Plan ?"],
    ["\x1b]0;untrusted title\x07", "Plan ?"]
  ];
  for (const [plan_tier, want] of cases) {
    const out = render({ model: { display_name: "Claude Sonnet 4.6" }, plan_tier, terminal_width: 100 }, {
      config: { ...defaultConfig(), color: false, showIcons: false }
    });
    assert.equal(out.split("\n")[0], `Sonnet 4.6 | ${want} │ Idle`);
  }
});

test("narrow CJK model headers are clipped to columns without splitting graphemes", () => {
  for (const [display_name, width, want] of [["中文模型", 3, "中"], ["👩‍💻abc", 2, "👩‍💻"], ["e\u0301abc", 1, "e\u0301"]] as const) {
    const out = render({ model: { display_name }, terminal_width: width }, {
      config: { ...defaultConfig(), color: false, showIcons: false, showAgentState: false }
    });
    assert.equal(out.split("\n")[0], want);
  }
});

test("recent emoji headers neither overflow nor disappear at two columns", () => {
  for (const model of ["🫨", "🧑🏽‍💻"]) {
    const out = render({ model: { display_name: `${model}abc` }, terminal_width: 2 }, {
      config: { ...defaultConfig(), color: false, showIcons: false, showAgentState: false }
    });
    assert.equal(out.split("\n")[0], model);
  }
});

test("cost and wide workspace labels obey both layout width limits", () => {
  for (const multiline of [true, false]) {
    for (const width of [10, 20, 30, 40, 60, 80]) {
      for (const total_usd of [0, 0.0001, 0.01, 1.25]) {
        const payload = { ...fixturePayload(), cwd: "/workspace/中文目录👩‍💻", terminal_width: width, cost: { total_usd, estimated: true } };
        const out = render(payload, { config: { ...defaultConfig(), multiline }, gitBranch: "main" });
        for (const line of out.split("\n")) assert.ok(visibleLen(line) <= width);
      }
    }
  }
});

// Antigravity CLI 1.1.27 added conversation_title to the status-line payload.
function titled(title: unknown, width = 120): Payload {
  return {
    model: { display_name: "Claude Sonnet 4.6" }, cwd: "/workspace/project",
    plan_tier: "Google AI Pro", agent_state: "idle", terminal_width: width,
    conversation_title: title as string
  };
}

test("conversation title stays hidden unless show_title is enabled", () => {
  const config = { ...defaultConfig(), color: false, showIcons: false };
  assert.equal(defaultConfig().showTitle, false);
  assert.doesNotMatch(render(titled("Fix login"), { config, gitBranch: "main" }), /Fix login/);
});

test("multiline shows the conversation title between branch and state", () => {
  const config = { ...defaultConfig(), color: false, showIcons: false, showTitle: true };
  const line1 = render(titled("Fix login"), { config, gitBranch: "main" }).split("\n")[0];
  assert.equal(line1, "Sonnet 4.6 | Pro │ project │ main │ Fix login │ Idle");
});

test("conversation title cannot inject control sequences or break the layout", () => {
  const config = { ...defaultConfig(), color: false, showIcons: false, showTitle: true };
  const out = render(titled("Fix\nlogin\x1b]0;pwned\x07 \u202Eflow\t"), { config, gitBranch: "main" });
  assert.equal(out.split("\n").length, 2, "a newline in the title must not add a HUD line");
  assert.doesNotMatch(out.split("\n")[0], /[\x00-\x1f\x7f\u202e]/);
  assert.match(out.split("\n")[0], /│ Fix login ?\]0;pwned flow │ Idle$/);
});

test("long conversation titles are clipped to a bounded width", () => {
  const config = { ...defaultConfig(), color: false, showIcons: false, showTitle: true };
  const line1 = render(titled("Refactor the quota probe discovery and hint cache"), { config, gitBranch: "main" }).split("\n")[0];
  const segment = line1.split(" │ ")[3];
  assert.ok(segment.endsWith("…"), segment);
  assert.equal(visibleLen(segment), 24);
});

test("empty or non-string conversation titles are omitted", () => {
  const config = { ...defaultConfig(), color: false, showIcons: false, showTitle: true };
  for (const title of ["", "   ", 42, null]) {
    assert.equal(render(titled(title), { config, gitBranch: "main" }).split("\n")[0], "Sonnet 4.6 | Pro │ project │ main │ Idle");
  }
});

test("multiline drops the conversation title before cost", () => {
  const config = { ...defaultConfig(), color: false, showIcons: false, showTitle: true };
  const payload = { ...titled("Fix login", 50), cost: { total_usd: 0 } };
  assert.equal(render(payload, { config, gitBranch: "main" }).split("\n")[0], "Sonnet 4.6 | Pro │ project │ main │ Idle │ $0.00");
});

test("single-line shows the conversation title before state and drops it first", () => {
  const config = { ...defaultConfig(), multiline: false, color: false, showIcons: false, showTitle: true };
  const payload: Payload = { ...titled("Fix login", 120), context_window: { used_percentage: 12 } };
  assert.equal(render(payload, { config }), "Sonnet 4.6 | Pro  Ctx 12%  █░░░░░░░░░  Fix login  Idle");
  assert.equal(render({ ...payload, terminal_width: 45 }, { config }), "Sonnet 4.6 | Pro  Ctx 12%  █░░░░░░░░░  Idle");
});

// The payload and cache carry the same bucket shape. Compare each window independently.
function bucketRender(
  payloadQuota: Payload["quota"],
  cacheQuota: Cache["quota"],
  now = "2026-06-15T03:52:00Z",
  cacheTimestamp = "2026-06-15T03:51:00Z"
): string {
  const payload = fixturePayload();
  payload.terminal_width = 160;
  payload.quota = payloadQuota;
  const config = defaultConfig();
  config.color = false;
  const cache: Cache = { timestamp: cacheTimestamp, source: "usage", models: {}, quota: cacheQuota };
  return strip(render(payload, { config, quota: cache, gitBranch: "main", now: new Date(now) })).split("\n")[1];
}

const fiveHourReset = "2026-06-15T08:21:23Z";
const weeklyReset = "2026-06-19T01:21:19Z";

test("a usage cache with less left in the same window wins, for the weekly window too", () => {
  const line = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.84, reset_time: fiveHourReset, reset_in_seconds: 16151 },
      "gemini-weekly": { remaining_fraction: 0.91, reset_time: weeklyReset, reset_in_seconds: 336547 } },
    { "gemini-5h": { remaining_fraction: 0.8, reset_time: fiveHourReset },
      "gemini-weekly": { remaining_fraction: 0.88, reset_time: weeklyReset } }
  );
  assert.match(line, /Usage \S+ 80% \(↻ 4h 29m\) \| .*88% \(↻ 3d 21h\)/, "cached windows show the same countdown style");
});

test("the payload wins a window where it already shows less left", () => {
  const line = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.7, reset_time: fiveHourReset, reset_in_seconds: 16151 },
      "gemini-weekly": { remaining_fraction: 0.85, reset_time: weeklyReset, reset_in_seconds: 336547 } },
    { "gemini-5h": { remaining_fraction: 0.8, reset_time: fiveHourReset },
      "gemini-weekly": { remaining_fraction: 0.88, reset_time: weeklyReset } }
  );
  assert.match(line, /Usage \S+ 70% \(↻ 4h 29m\) \| .*85% \(↻ 3d 21h\)/);
});

test("an expired payload window yields to the live cached one", () => {
  const line = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.3, reset_time: "2026-06-15T03:00:00Z" },
      "gemini-weekly": { remaining_fraction: 0.85, reset_time: weeklyReset } },
    { "gemini-5h": { remaining_fraction: 0.95, reset_time: fiveHourReset },
      "gemini-weekly": { remaining_fraction: 0.85, reset_time: weeklyReset } },
    "2026-06-15T03:30:00Z"
  );
  assert.match(line, /Usage \S+ 95% /);
});

// An untouched bucket has no window yet, so its reset_time floats with the query time. Two live
// readings of one bucket are always the same window, whatever their reset times say.
test("an untouched bucket whose reset floats later never erases usage in the live window", () => {
  const floating = "2026-06-15T08:40:00Z";
  const cacheUntouched = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.85, reset_time: fiveHourReset, reset_in_seconds: 16151 } },
    { "gemini-5h": { remaining_fraction: 1, reset_time: floating } }
  );
  assert.match(cacheUntouched, /Usage \S+ 85% /);
  const payloadUntouched = bucketRender(
    { "gemini-5h": { remaining_fraction: 1, reset_time: floating, reset_in_seconds: 17280 } },
    { "gemini-5h": { remaining_fraction: 0.85, reset_time: fiveHourReset } }
  );
  assert.match(payloadUntouched, /Usage \S+ 85% /);
});

test("a cached bucket whose window has already reset is ignored", () => {
  const line = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.84, reset_time: fiveHourReset, reset_in_seconds: 16151 } },
    { "gemini-5h": { remaining_fraction: 0.1, reset_time: "2026-06-15T03:00:00Z" } }
  );
  assert.match(line, /84%/);
  assert.doesNotMatch(line, /10%/);
});

test("a usage cache renders both windows when the payload has no quota", () => {
  const line = bucketRender(undefined, {
    "gemini-5h": { remaining_fraction: 0.6, reset_time: fiveHourReset },
    "gemini-weekly": { remaining_fraction: 0.75, reset_time: weeklyReset }
  });
  assert.match(line, /Usage \S+ 60% .*\| .*75%/);
});

test("third-party models read the third-party buckets of a usage cache", () => {
  const payload = fixturePayload();
  payload.model = { display_name: "Claude Sonnet 4.6 (Thinking)" };
  payload.quota = { "3p-5h": { remaining_fraction: 0.9, reset_time: fiveHourReset } };
  const config = defaultConfig();
  config.color = false;
  const cache: Cache = { timestamp: "2026-06-15T03:51:00Z", source: "usage", models: {},
    quota: { "3p-5h": { remaining_fraction: 0.5, reset_time: fiveHourReset }, "gemini-5h": { remaining_fraction: 0.2, reset_time: fiveHourReset } } };
  const out = strip(render(payload, { config, quota: cache, gitBranch: "main", now: new Date("2026-06-15T03:52:00Z") }));
  assert.match(out, /50% left/);
});

test("a title made only of invisible format characters is omitted", () => {
  const config = { ...defaultConfig(), color: false, showIcons: false, showTitle: true };
  const payload: Payload = {
    model: { display_name: "Claude Sonnet 4.6" }, cwd: "/workspace/project",
    plan_tier: "Google AI Pro", agent_state: "idle", terminal_width: 120,
    conversation_title: "\u200B\u200D\uFEFF\u2060"
  };
  assert.equal(render(payload, { config, gitBranch: "main" }).split("\n")[0], "Sonnet 4.6 | Pro │ project │ main │ Idle");
});

test("titles keep joiners and tag characters that form visible glyphs", () => {
  const config = { ...defaultConfig(), color: false, showIcons: false, showTitle: true };
  const payload: Payload = {
    model: { display_name: "Claude Sonnet 4.6" }, cwd: "/workspace/project",
    plan_tier: "Google AI Pro", agent_state: "idle", terminal_width: 120,
    conversation_title: "\u{1F468}\u200D\u{1F469}\u200D\u{1F467} Trip \u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F} \u0645\u06CC\u200C\u062E"
  };
  const line = render(payload, { config, gitBranch: "main" }).split("\n")[0];
  assert.ok(line.includes("\u{1F468}\u200D\u{1F469}\u200D\u{1F467} Trip"), "a ZWJ family emoji stays one glyph");
  assert.ok(line.includes("\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}"), "a tag-sequence flag stays intact");
  assert.ok(line.includes("\u0645\u06CC\u200C\u062E"), "ZWNJ keeps its word shaping");
});

test("on equal remainders the cached reading wins, so the countdown is live", () => {
  const line = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.85, reset_time: fiveHourReset, reset_in_seconds: 16151 + 1500 } },
    { "gemini-5h": { remaining_fraction: 0.85, reset_time: fiveHourReset } }
  );
  assert.match(line, /85% left ↻ Reset 4h 29m/);
});

// A real Antigravity CLI 1.3.5 payload (sanitized). 1.3.x sends model.id equal to display_name rather
// than a slug, and adds model.effort, cycle_mode, sandbox and exceeds_200k_tokens. Only cycle_mode
// shows; the rest must not disturb the HUD.
test("renders a real Antigravity CLI 1.3.5 payload", () => {
  const payload = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "testdata", "statusline_payload_1.3.5.json"), "utf8"));
  const out = strip(render(payload, { config: defaultConfig(), quota: null, gitBranch: "main", now: new Date("2026-10-15T08:38:00Z") }));
  const [line1, line2] = out.split("\n");
  assert.match(line1, /3\.8 Flash High/);
  assert.match(line1, /Pro \| Auto/);
  assert.match(line1, /Idle/);
  assert.match(line2, /^Context .* 0%/);
  // usage_value defaults to "remaining".
  assert.match(line2, /Usage .* 100% \|.* 98% \(↻ 5d 21h\)/);
  for (const line of out.split("\n")) {
    assert.ok(visibleLen(line) <= 140);
  }
});

// Antigravity CLI 1.3.5 sends the Shift+Tab agent mode as cycle_mode and omits it in the default mode.
// It is a session setting, so it rides with the model and plan, before the directory.
function renderMode(mode: unknown, overrides: Partial<Config> = {}, extra: Record<string, unknown> = {}): string {
  const payload = { ...fixturePayload(), ...extra } as Payload & Record<string, unknown>;
  if (mode !== undefined) payload.cycle_mode = mode;
  return render(payload, {
    config: { ...defaultConfig(), showIcons: false, ...overrides },
    quota: null,
    gitBranch: "main",
    now: new Date("2026-05-19T12:00:00Z")
  });
}

test("shows the agent mode after the plan tier and before the directory", () => {
  const line1 = strip(renderMode("auto")).split("\n")[0];
  assert.match(line1, /^3\.5 Flash Med \| Pro \| Auto │ agy-hud │ main │ /);
});

test("labels each known agent mode", () => {
  assert.match(strip(renderMode("plan")), /\| Pro \| Plan │/);
  assert.match(strip(renderMode("accept-edits")), /\| Pro \| Accept Edits │/);
  assert.match(strip(renderMode("auto")), /\| Pro \| Auto │/);
});

test("renders the default mode exactly as before", () => {
  const before = renderMode(undefined);
  for (const mode of ["", "default", "DEFAULT"]) {
    assert.equal(renderMode(mode), before, `cycle_mode ${JSON.stringify(mode)}`);
  }
});

test("title-cases an unknown but plain mode and never prints an unsafe one", () => {
  assert.match(strip(renderMode("review-only")), /\| Pro \| Review Only │/);
  // Inherited object keys are plain unknown modes, never a lookup hit that prints "undefined".
  assert.match(strip(renderMode("constructor")), /\| Pro \| Constructor │/);
  assert.doesNotMatch(strip(renderMode("toString")), /undefined/);
  const before = renderMode(undefined);
  for (const mode of ["__proto__", "\x1b]0;pwned\x07", "auto mode", "a".repeat(25), "-auto", 42, null, { x: 1 }]) {
    assert.equal(renderMode(mode), before, `cycle_mode ${JSON.stringify(mode)}`);
  }
});

test("show_mode false hides the agent mode", () => {
  assert.equal(renderMode("auto", { showMode: false }), renderMode(undefined));
});

test("colors the agent mode by how much it approves on its own", () => {
  assert.ok(renderMode("auto", { color: true }).includes("\x1b[38;5;208mAuto\x1b[0m"));
  assert.ok(renderMode("accept-edits", { color: true }).includes("\x1b[33mAccept Edits\x1b[0m"));
  assert.ok(renderMode("plan", { color: true }).includes("\x1b[36mPlan\x1b[0m"));
  assert.ok(!renderMode("auto", { color: false }).includes("\x1b["));
});

test("keeps the agent mode in the single-line layout and on a narrow terminal", () => {
  assert.match(strip(renderMode("auto", { multiline: false })), /^3\.5 Flash Med \| Pro \| Auto /);
  const narrow = strip(renderMode("auto", {}, { terminal_width: 30 })).split("\n")[0];
  assert.match(narrow, /Auto/);
});

test("renders current CLI agent states cleanly with expected colors", () => {
  const cases: Array<[string, string, string]> = [
    ["idle", "Idle", "\x1b[32m"],
    ["thinking", "Thinking", "\x1b[33m"],
    ["working", "Working", "\x1b[33m"],
    ["tool_use", "Tool", "\x1b[33m"],
    ["reviewing", "Reviewing", "\x1b[33m"],
    ["initializing", "Initializing", "\x1b[36m"],
    ["authenticating", "Auth", "\x1b[36m"],
    ["error", "Error", "\x1b[31m"],
    ["custom_state", "Custom State", "\x1b[36m"]
  ];
  for (const [raw, label, color] of cases) {
    const payload: Payload = { ...fixturePayload(), agent_state: raw, terminal_width: 140 };
    const out = render(payload, { config: { ...defaultConfig(), showIcons: false }, gitBranch: "main" });
    const line1 = out.split("\n")[0];
    assert.ok(line1.includes(`${color}${label}\x1b[0m`), `state ${raw} expected ${label} with color, got ${JSON.stringify(line1)}`);
    assert.doesNotMatch(strip(line1), /_/);
  }
});

// A real Antigravity CLI 1.5.14 payload (sanitized) with Gemini 4 Neon (High) on Google AI Ultra
// and Auto mode active (the default startup mode since CLI 1.5.7).
test("renders a real Antigravity CLI 1.5.14 payload", () => {
  const payload = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "testdata", "statusline_payload_1.5.14.json"), "utf8"));
  const out = strip(render(payload, { config: defaultConfig(), quota: null, gitBranch: "main", now: new Date("2026-11-21T15:02:16Z") }));
  const [line1, line2] = out.split("\n");
  assert.match(line1, /4 Neon High \| Ultra \| Auto/);
  assert.match(line1, /Idle/);
  assert.match(line2, /^Context .* 0%/);
  assert.match(line2, /Usage .* 97% \(↻ 3h 46m\) \|.* 99% \(↻ 6d 17h\)/);
  for (const line of out.split("\n")) {
    assert.ok(visibleLen(line) <= 140);
  }
});

// Antigravity CLI 1.5.15+ returns "1970-01-01T00:00:00Z" (Unix epoch 0) for untouched buckets
// (remaining_fraction: 1) in `/usage` instead of a floating future reset timestamp.
test("untouched usage-cache buckets with epoch-0 reset_time still render when payload has no quota", () => {
  const payload = fixturePayload();
  payload.terminal_width = 160;
  payload.model = { display_name: "Claude Opus 5.5 (High)" };
  payload.quota = undefined;
  const config = { ...defaultConfig(), color: false };
  const cache: Cache = {
    timestamp: "2026-11-23T20:42:46Z",
    source: "usage",
    models: {},
    quota: {
      "3p-5h": { remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" },
      "3p-weekly": { remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" }
    }
  };
  const line = strip(render(payload, { config, quota: cache, gitBranch: "main", now: new Date("2026-11-23T20:43:00Z") })).split("\n")[1];
  assert.match(line, /Usage \S+ 100% \|  \S+ 100%/);
  assert.doesNotMatch(line, /↻/);
});

test("an untouched epoch-0 cached bucket replaces an ended payload window only when sampled after reset", () => {
  // Fresh untouched epoch-0 cache sampled after the old window ended replaces the ended payload.
  const afterReset = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.2, reset_time: "2026-06-15T03:00:00Z" } },
    { "gemini-5h": { remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" } },
    "2026-06-15T03:30:00Z",
    "2026-06-15T03:20:00Z"
  );
  assert.match(afterReset, /Usage \S+ 100% left$/);

  // An older epoch-0 snapshot captured before the payload window ended cannot masquerade as post-reset.
  const staleBeforeReset = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.2, reset_time: "2026-06-15T03:00:00Z" } },
    { "gemini-5h": { remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" } },
    "2026-06-15T03:30:00Z",
    "2026-06-14T21:00:00Z"
  );
  assert.doesNotMatch(staleBeforeReset, /Usage/);
  assert.doesNotMatch(staleBeforeReset, /100%/);

  // A future cache timestamp (> now) is untrustworthy and must not replace an ended payload either.
  const futureCacheTimestamp = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.2, reset_time: "2026-06-15T03:00:00Z" } },
    { "gemini-5h": { remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" } },
    "2026-06-15T03:30:00Z",
    "2026-06-15T04:00:00Z"
  );
  assert.doesNotMatch(futureCacheTimestamp, /Usage/);
  assert.doesNotMatch(futureCacheTimestamp, /100%/);

  // Live consumed payload window must not be overwritten by an older untouched epoch-0 cache.
  const livePayload = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.85, reset_time: fiveHourReset, reset_in_seconds: 16151 } },
    { "gemini-5h": { remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" } }
  );
  assert.match(livePayload, /Usage \S+ 85% left ↻ Reset 4h 29m/);

  // Conversely, a live consumed cache reading still overrides an untouched epoch-0 payload.
  const liveCache = bucketRender(
    { "gemini-5h": { remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z", reset_in_seconds: 0 } },
    { "gemini-5h": { remaining_fraction: 0.85, reset_time: fiveHourReset } }
  );
  assert.match(liveCache, /Usage \S+ 85% left ↻ Reset 4h 29m/);
});

// A server-side mid-window global quota reset starts a new window whose reset_time is materially
// later than the old window's, even while the old window's reset_time is still in the future.
// Only a newer payload may override a lower-remaining cache; a cache with a later reset_time and
// higher remaining must not override the active session's payload, because the shared /usage cache
// carries no account identity across account switches.
test("a live consumed payload with a materially later reset_time beats a stale cache, while a later cache cannot raise a live payload", () => {
  const oldWeeklyReset = "2026-11-27T10:00:00Z";
  const newWeeklyReset = "2026-11-30T20:12:30Z";
  const now = "2026-11-23T20:43:00Z";
  const cacheTime = "2026-11-23T20:42:00Z";

  // Payload already reflects the post-reset window (98% left); cache still holds pre-reset 15% left.
  const payloadNewer = bucketRender(
    { "gemini-weekly": { remaining_fraction: 0.98, reset_time: newWeeklyReset, reset_in_seconds: 602970 } },
    { "gemini-weekly": { remaining_fraction: 0.15, reset_time: oldWeeklyReset } },
    now,
    cacheTime
  );
  assert.match(payloadNewer, /Usage \S+ 98% left ↻ Reset 6d 23h/);
  assert.doesNotMatch(payloadNewer, /15%/);

  // Account-switch safety: a shared cache from another account (98% left, later reset) must not
  // overwrite the active account's lower live payload (15% left, earlier reset).
  const cacheHigherLater = bucketRender(
    { "gemini-weekly": { remaining_fraction: 0.15, reset_time: oldWeeklyReset, reset_in_seconds: 307020 } },
    { "gemini-weekly": { remaining_fraction: 0.98, reset_time: newWeeklyReset } },
    now,
    cacheTime
  );
  assert.match(cacheHigherLater, /Usage \S+ 15% left ↻ Reset 3d 13h/);
  assert.doesNotMatch(cacheHigherLater, /98%/);

  // Exact 60 s drift boundary: 60 s stays same-window (lower cache wins); 61 s treats payload as newer.
  const atBoundary = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.9, reset_time: "2026-06-15T08:22:23Z", reset_in_seconds: 16223 } },
    { "gemini-5h": { remaining_fraction: 0.8, reset_time: fiveHourReset } }
  );
  assert.match(atBoundary, /Usage \S+ 80% left/);

  const pastBoundary = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.9, reset_time: "2026-06-15T08:22:24Z", reset_in_seconds: 16224 } },
    { "gemini-5h": { remaining_fraction: 0.8, reset_time: fiveHourReset } }
  );
  assert.match(pastBoundary, /Usage \S+ 90% left/);
});

test("a live consumed cache with a materially later reset_time never lowers a live payload across accounts", () => {
  const now = "2026-12-15T03:43:00Z";
  const cacheTime = "2026-12-15T03:39:08Z";

  // Mirror of account-switch safety: cache belongs to another account whose 5h reset is 108 s later
  // with a lower remaining fraction (50% vs 96%) and whose weekly window is 24 h earlier (79% vs 99%).
  // Neither window may bleed from the stale cache into the active account's live payload.
  const dual = bucketRender(
    {
      "gemini-5h": { remaining_fraction: 0.9571, reset_time: "2026-12-15T04:06:29Z", reset_in_seconds: 1409 },
      "gemini-weekly": { remaining_fraction: 0.9893, reset_time: "2026-12-21T23:06:29Z", reset_in_seconds: 588209 }
    },
    {
      "gemini-5h": { remaining_fraction: 0.5035, reset_time: "2026-12-15T04:08:17Z" },
      "gemini-weekly": { remaining_fraction: 0.7865, reset_time: "2026-12-20T23:05:15Z" }
    },
    now,
    cacheTime
  );
  assert.match(dual, /96% \(↻ 23m\)/);
  assert.match(dual, /99% \(↻ 6d 19h\)/);
  assert.doesNotMatch(dual, /50%|79%/);

  // Exact 60 s drift boundary in the reverse direction: +60 s stays same-window (lower cache wins);
  // +61 s treats cache as a different window and keeps the live payload.
  const atReverseBoundary = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.9, reset_time: fiveHourReset, reset_in_seconds: 16163 } },
    { "gemini-5h": { remaining_fraction: 0.5, reset_time: "2026-06-15T08:22:23Z" } }
  );
  assert.match(atReverseBoundary, /Usage \S+ 50% left/);

  const pastReverseBoundary = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.9, reset_time: fiveHourReset, reset_in_seconds: 16163 } },
    { "gemini-5h": { remaining_fraction: 0.5, reset_time: "2026-06-15T08:22:24Z" } }
  );
  assert.match(pastReverseBoundary, /Usage \S+ 90% left/);
  assert.doesNotMatch(pastReverseBoundary, /50%/);

  // Absolute amounts follow the same symmetric drift rule.
  const absLaterCache = bucketRender(
    { "gemini-5h": { remaining_amount: 100, reset_time: fiveHourReset, reset_in_seconds: 16163 } },
    { "gemini-5h": { remaining_amount: 20, reset_time: "2026-06-15T08:22:24Z" } }
  );
  assert.match(absLaterCache, /Usage 100 left/);
  assert.doesNotMatch(absLaterCache, /20 left/);
});

test("epoch-0 and Go zero reset_time on a consumed payload never render fake clock times and yield to a live cache", () => {
  for (const sentinel of ["1970-01-01T00:00:00Z", "0001-01-01T00:00:00Z"]) {
    const payload = fixturePayload();
    payload.quota = {
      "gemini-5h": { remaining_fraction: 0.5, reset_time: sentinel, reset_in_seconds: 0 }
    };
    const out = strip(render(payload, { config: { ...defaultConfig(), color: false }, gitBranch: "main", now: new Date("2026-11-23T20:43:00Z") }));
    const line2 = out.split("\n")[1];
    assert.match(line2, /Usage \S+ 50% left$/);
    assert.doesNotMatch(line2, /Reset|↻|\d\d:\d\d/);

    // A consumed payload with only a sentinel reset_time yields to a cache that has a valid live window.
    const merged = bucketRender(
      { "gemini-5h": { remaining_fraction: 0.15, reset_time: sentinel, reset_in_seconds: 0 } },
      { "gemini-5h": { remaining_fraction: 0.98, reset_time: "2026-11-24T01:40:00Z" } },
      "2026-11-23T20:43:00Z",
      "2026-11-23T20:42:00Z"
    );
    assert.match(merged, /Usage \S+ 98% left ↻ Reset 4h 57m/);
  }
});

test("liveCachedBuckets rejects consumed sentinel buckets, arbitrary negative timestamps, and out-of-range fractions", () => {
  const now = "2026-11-23T20:43:00Z";
  const cacheTime = "2026-11-23T20:42:00Z";
  const futureReset = "2026-11-24T01:40:00Z";
  for (const badBucket of [
    { remaining_fraction: 0.4, reset_time: "1970-01-01T00:00:00Z" },
    { remaining_fraction: 1, reset_time: "1969-12-31T23:59:59Z" },
    { remaining_fraction: 1.01, reset_time: "1970-01-01T00:00:00Z" },
    { remaining_fraction: -0.01, reset_time: futureReset },
    { remaining_fraction: 1.01, reset_time: futureReset }
  ]) {
    const dropped = bucketRender(undefined, { "gemini-5h": badBucket }, now, cacheTime);
    assert.doesNotMatch(dropped, /Usage/);
  }

  // Go zero time on an untouched bucket (remaining_fraction === 1) is accepted alongside Unix epoch 0.
  const goZero = bucketRender(undefined, { "gemini-5h": { remaining_fraction: 1, reset_time: "0001-01-01T00:00:00Z" } }, now, cacheTime);
  assert.match(goZero, /Usage \S+ 100% left$/);
});

test("malformed non-string cache timestamp never crashes rendering, and negative payload reset_time does not bypass live countdown", () => {
  const payload = fixturePayload();
  payload.terminal_width = 160;
  payload.quota = { "gemini-5h": { remaining_fraction: 0.2, reset_time: fiveHourReset, reset_in_seconds: 16151 } };
  const malformedCache = {
    timestamp: { toString: null },
    source: "usage",
    models: {},
    quota: { "gemini-5h": { remaining_fraction: 0.5, reset_time: fiveHourReset } }
  } as unknown as Cache;
  const line = strip(render(payload, {
    config: { ...defaultConfig(), color: false },
    quota: malformedCache,
    gitBranch: "main",
    now: new Date("2026-06-15T03:52:00Z")
  })).split("\n")[1];
  assert.match(line, /Usage \S+ 20% left ↻ Reset 4h 29m/);

  // Non-sentinel negative reset_time on payload with positive reset_in_seconds stays live instead of triggering payloadEnded.
  const negResetWithSeconds = bucketRender(
    { "gemini-5h": { remaining_fraction: 0.15, reset_time: "1969-12-31T23:59:59Z", reset_in_seconds: 1800 } },
    { "gemini-5h": { remaining_fraction: 0.98, reset_time: "2026-11-24T01:40:00Z" } },
    "2026-11-23T20:43:00Z",
    "2026-11-23T20:42:00Z"
  );
  assert.match(negResetWithSeconds, /Usage \S+ 15% left ↻ Reset 30m/);

  // Non-string payload reset_time (e.g. JSON number or array) and negative reset_time without countdown
  // must neither throw nor render a fake local clock time.
  for (const badReset of [2020, ["1970-01-01T00:00:00Z"], "1969-12-31T23:59:59Z"] as unknown[]) {
    const out = bucketRender(
      { "gemini-5h": { remaining_fraction: 0.2, reset_time: badReset as string } },
      { "gemini-5h": { remaining_fraction: 0.98, reset_time: "2026-11-24T01:40:00Z" } },
      "2026-11-23T20:43:00Z",
      "2026-11-23T20:42:00Z"
    );
    assert.match(out, /Usage \S+ 20% left$/);
    assert.doesNotMatch(out, /Reset|↻|\d\d:\d\d/);
  }
});

test("show_quota_labels prefixes 5h and 7d labels in dual, single, and single-line layouts and degrades cleanly", () => {
  const now = new Date("2026-06-15T03:52:00Z");
  const dualQuota = {
    "gemini-5h": { remaining_fraction: 0.82, reset_time: fiveHourReset, reset_in_seconds: 6720 },
    "gemini-weekly": { remaining_fraction: 0.99, reset_time: weeklyReset, reset_in_seconds: 421200 }
  };

  // Default remains unchanged (no 5h / 7d prefixes).
  const defaultOut = render({ ...fixturePayload(), terminal_width: 150, quota: dualQuota }, {
    config: { ...defaultConfig(), color: false, showIcons: false },
    now
  }).split("\n")[1];
  assert.doesNotMatch(defaultOut, /\b5h\b|\b7d\b/);

  // Enabled in multiline layout with bars.
  const labeledConfig = { ...defaultConfig(), color: false, showIcons: false, showQuotaLabels: true };
  const dualWithBars = render({ ...fixturePayload(), terminal_width: 150, quota: dualQuota }, {
    config: labeledConfig,
    now
  }).split("\n")[1];
  assert.match(dualWithBars, /Usage 5h [█░]{10} 82% \(1h 52m\) \| 7d [█░]{10} 99% \(4d 21h\)$/);

  // Enabled in multiline layout without progress bars.
  const dualNoBars = render({ ...fixturePayload(), terminal_width: 150, quota: dualQuota }, {
    config: { ...labeledConfig, showProgressBar: false },
    now
  }).split("\n")[1];
  assert.match(dualNoBars, /Usage 5h 82% \(1h 52m\) \| 7d 99% \(4d 21h\)$/);

  // Single weekly-only window gets the 7d prefix; legacy unlabeled cache omits prefix cleanly.
  const singleWeekly = render({ ...fixturePayload(), terminal_width: 150, quota: { "gemini-weekly": dualQuota["gemini-weekly"] } }, {
    config: { ...labeledConfig, showProgressBar: false },
    now
  }).split("\n")[1];
  assert.match(singleWeekly, /Usage 7d 99% left Reset 4d 21h$/);

  const legacyCache: Cache = {
    timestamp: now.toISOString(),
    models: { "Gemini 3.5 Flash (Medium)": { remainingFraction: 0.7, resetTime: fiveHourReset } }
  };
  const legacyLine = render({ ...fixturePayload(), terminal_width: 150 }, {
    config: { ...labeledConfig, showProgressBar: false },
    quota: legacyCache,
    now
  }).split("\n")[1];
  assert.match(legacyLine, /Usage 70% left/);
  assert.doesNotMatch(legacyLine, /Usage\s{2,}/);

  // Single-line layout includes 5h / 7d when it fits and drops labels before dropping Usage.
  const singleWide = render({ ...fixturePayload(), terminal_width: 160, quota: dualQuota }, {
    config: { ...labeledConfig, multiline: false },
    now
  });
  assert.match(singleWide, /Usage 5h 82% \(1h 52m\) \| 7d 99% \(4d 21h\)/);

  // Width degradation in multiline drops window labels before dropping progress bars.
  const fullWidth = visibleLen(dualWithBars);
  const droppedLabelsKeepBars = render({ ...fixturePayload(), terminal_width: fullWidth - 1, quota: dualQuota }, {
    config: labeledConfig,
    now
  }).split("\n")[1];
  assert.ok(visibleLen(droppedLabelsKeepBars) <= fullWidth - 1);
  assert.match(droppedLabelsKeepBars, /[█░]{10}/);
  assert.doesNotMatch(droppedLabelsKeepBars, /\b5h\b|\b7d\b/);

  // Width degradation in single-line drops window labels before dropping Usage.
  const noTokenPayload = { ...fixturePayload(), context_window: { used_percentage: 12 }, quota: dualQuota };
  const singleCompactNoLabels = render({ ...noTokenPayload, terminal_width: 160 }, {
    config: { ...defaultConfig(), color: false, showIcons: false, multiline: false, showProgressBar: false, showCost: false },
    now
  });
  const boundaryWidth = visibleLen(singleCompactNoLabels);
  const singleDegraded = render({ ...noTokenPayload, terminal_width: boundaryWidth }, {
    config: { ...labeledConfig, multiline: false, showProgressBar: false, showCost: false },
    now
  });
  assert.ok(visibleLen(singleDegraded) <= boundaryWidth);
  assert.match(singleDegraded, /Usage 82% \(1h 52m\) \|  99% \(4d 21h\)/);
  assert.doesNotMatch(singleDegraded, /\b5h\b|\b7d\b/);
});

test("CLI 1.5.30+ follows the auto-compaction percentage, keeping the raw token denominator explicit", () => {
  const show = (version: string | undefined, used_percentage: number | undefined, multiline = true, contextValue = "both") =>
    render({
      version, terminal_width: 170,
      context_window: { total_input_tokens: 400_000, context_window_size: 1_000_000, used_percentage }
    }, { config: { ...defaultConfig(), multiline, contextValue, color: false } });
  assert.match(show("1.5.30", 50), /Context █████░░░░░ 50% \(400k\/1M raw\)/);
  assert.match(show("1.5.31", 100), /Context ██████████ 100%/);
  assert.match(show("1.6.0", 0), /Context ░░░░░░░░░░ 0%/);
  assert.match(show("2.0.0", 49.6, false, "percent"), /Ctx 50%\s+\(400k\/1M raw\)/);
  assert.match(show("1.5.30", 50, false, "tokens"), /Ctx 400k\/1M raw/);
  for (const v of ["1.5.29", "1.5.9", undefined, "unknown"]) {
    assert.match(show(v, 50), /40% \(400k\/1M\)/);
  }
  for (const pct of [undefined, NaN, -1, 101]) {
    assert.match(show("1.5.30", pct), /40% \(400k\/1M\)/);
  }
});

test("undated shared readings cannot fill gaps after an account switch", () => {
  const now = new Date("2026-12-13T22:00:00Z");
  const view = (age: number | null, quota?: Payload["quota"]) => render({
    model: { display_name: "Claude Sonnet" }, quota, terminal_width: 170
  }, {
    config: { ...defaultConfig(), showProgressBar: false, color: false }, now,
    quota: { timestamp: age === null ? undefined : new Date(+now - age).toISOString(), models: {}, source: "usage",
      quota: { "3p-5h": { remaining_fraction: 0.15 }, "3p-weekly": { remaining_amount: 0 } } }
  });
  for (const quota of [undefined, {}, { "3p-5h": {} }] as Payload["quota"][]) assert.doesNotMatch(view(5_000, quota), /Usage/);
  assert.match(view(0, { "3p-weekly": { remaining_amount: 0 } }), /Usage 0 left$/);
  for (const age of [300_001, -1, null]) assert.doesNotMatch(view(age), /Usage/);
  assert.match(view(0, { "3p-5h": { remaining_fraction: 0.6 }, "3p-weekly": { disabled: true } }), /Usage 60% left$/);
  assert.match(view(0, { "3p-5h": { remaining_fraction: 0.6, reset_time: "2026-12-13T23:00:00Z", reset_in_seconds: 3600 } }), /Usage 60% left .*1h 0m$/);
  assert.doesNotMatch(view(0, { "3p-5h": { disabled: true }, "3p-weekly": { disabled: true } }), /Usage/);
});

test("hide an ended payload even with no cache and keep its live sibling", () => {
  const now = new Date("2026-12-15T00:00:00Z");
  for (const reset_in_seconds of [undefined, 0, 90]) {
    const view = render({ model: { display_name: "Claude Sonnet" }, terminal_width: 180,
      quota: { "3p-5h": { remaining_fraction: 0.09, reset_time: now.toISOString(), reset_in_seconds },
        "3p-weekly": { remaining_fraction: 0.72 } }
    }, { now, config: { ...defaultConfig(), color: false, showProgressBar: false } });
    assert.match(view, /Usage 72% left$/);
  }
});

test("an expired or undated loopback reading cannot supply or lower session quota", () => {
  const config = { ...defaultConfig(), color: false, showProgressBar: false };
  const now = new Date("2026-12-15T00:00:00Z");
  const model = { display_name: "Claude Sonnet" };
  const quota = { timestamp: now.toISOString(), models: {
    "Claude Sonnet": { remainingFraction: 0.09, resetTime: "2026-12-14T23:59:59Z" }
  }};
  for (const resetTime of ["", "bad", "2026-12-14T23:59:59Z"]) {
    quota.models["Claude Sonnet"].resetTime = resetTime;
    assert.doesNotMatch(render({ model }, { config, now, quota }), /Usage/);
  }
  assert.match(render({ model, quota: { "3p-5h": { remaining_fraction: 0.72 } } }, { config, now, quota }), /72% left/);
});

test("single-line labels yield to a high-priority title without losing either countdown", () => {
  const now = new Date("2026-06-15T03:52:00Z");
  const config = { ...defaultConfig(), multiline: false, color: false, showIcons: false, showTitle: true,
    titlePriority: "high" as const, showProgressBar: false };
  const payload = { ...fixturePayload(), conversation_title: "Fix login", context_window: { used_percentage: 12 },
    quota: {
      "gemini-5h": { remaining_fraction: 0.82, reset_time: fiveHourReset, reset_in_seconds: 6720 },
      "gemini-weekly": { remaining_fraction: 0.99, reset_time: weeklyReset, reset_in_seconds: 421200 }
    } };
  const wide = render({ ...payload, terminal_width: 180 }, { config, now });
  assert.match(wide, /Usage 82% \(1h 52m\).*99% \(4d 21h\).*Fix login/);
  const labeled = { ...config, showQuotaLabels: true };
  assert.equal(render({ ...payload, terminal_width: visibleLen(wide) }, { config: labeled, now }), wide);
  assert.match(render({ ...payload, terminal_width: 180 }, { config: labeled, now }), /Usage 5h .*7d .*Fix login/);
});

test("reset drift compares exact timestamps per window and preserves an untouched payload correction", () => {
  const at = (delta: number) => new Date(Date.parse(fiveHourReset) + delta).toISOString();
  for (const direction of [-1, 1]) {
    for (const delta of [60000, 60001]) {
      const out = bucketRender(
        { "gemini-5h": { remaining_amount: 12, reset_time: fiveHourReset },
          "gemini-weekly": { remaining_fraction: 1, reset_time: weeklyReset } },
        { "gemini-5h": { remaining_amount: 0, reset_time: at(direction * delta) },
          "gemini-weekly": { remaining_fraction: 0.71, reset_time: at(3600000) } }
      );
      assert.match(out, delta === 60000 ? /Usage 0 left/ : /Usage 12 left/);
      assert.match(out, /71%/);
    }
  }
});

test("single-line labels never shorten a priority title or displace a progress bar", () => {
  const now = new Date("2026-06-15T03:52:00Z");
  const payload = { ...fixturePayload(), conversation_title: "Fix login timeout", context_window: { used_percentage: 12 },
    quota: { "gemini-5h": { remaining_fraction: 0.82 }, "gemini-weekly": { remaining_fraction: 0.99 } } };
  for (const showTitle of [true, false]) {
    const config = { ...defaultConfig(), color: false, multiline: false, showTitle, titlePriority: "high" as const };
    const wide = render({ ...payload, terminal_width: 180 }, { config, now });
    assert.match(wide, /[█░]{10}/);
    if (showTitle) assert.match(wide, /Fix login timeout/);
    const labeled = { ...config, showQuotaLabels: true };
    assert.equal(render({ ...payload, terminal_width: visibleLen(wide) }, { config: labeled, now }), wide);
  }
});

test("multiline labels yield to token detail and both countdowns after bars disappear", () => {
  const now = new Date("2026-06-15T03:52:00Z");
  const payload = { ...fixturePayload(), quota: {
    "gemini-5h": { remaining_fraction: 0.82, reset_in_seconds: 6720 },
    "gemini-weekly": { remaining_fraction: 0.99, reset_in_seconds: 421200 }
  } };
  const config = { ...defaultConfig(), color: false, showIcons: false, contextValue: "both" };
  for (const contextValue of ["both", "percent"]) {
    const expected = render({ ...payload, terminal_width: 180 }, {
      config: { ...config, showProgressBar: false, contextValue }, now
    }).split("\n")[1];
    assert.match(expected, /82% \(1h 52m\).*99% \(4d 21h\)/);
    if (contextValue === "both") assert.match(expected, /\//);
    const actual = render({ ...payload, terminal_width: visibleLen(expected) }, {
      config: { ...config, showQuotaLabels: true }, now
    }).split("\n")[1];
    assert.equal(actual, expected);
  }
});

test("single-line labels preserve token details with used percentages and absolute balances", () => {
  const config = { ...defaultConfig(), multiline: false, color: false, showIcons: false,
    showTokens: true, showTokenSpeed: true, usageValue: "percent" };
  const tokenMetrics = { inputTokens: 90000, outputTokens: 10000, cacheHitRatio: 0.96, tokensPerSecond: 104 };
  const payload = { ...fixturePayload(), quota: {
    "gemini-5h": { remaining_fraction: 0.82, reset_in_seconds: 6720 },
    "gemini-weekly": { remaining_amount: 12.5, reset_in_seconds: 421200 }
  } };
  const show = (width: number, showQuotaLabels: boolean) => render(
    { ...payload, terminal_width: width }, { config: { ...config, showQuotaLabels }, tokenMetrics });
  const full = show(200, false);
  assert.match(full, /Tokens 100k \(96% hit\).*104 tok\/s/);
  assert.equal(show(visibleLen(full), true), full);
  assert.match(show(200, true), /Usage 5h 18% \(1h 52m\) \| 7d 12\.5 left \(4d 21h\).*104 tok\/s/);
});


const orchMetrics = { inputTokens: 191_000, cacheHitRatio: 0.99, outputTokens: 74_000, ttftSeconds: 4.1, tokensPerSecond: 102 };
const orchRest = "Tokens 265k [in 191k (99% cached) · out 74k] │ TTFT 4.1s │ 102 tok/s";
const neonHydro: OrchestratorConfig = { planner: "Gemini 4 Neon (Low)", executor: "Gemini 4 Hydrogen (Low)" };

function renderOrch(
  orchestrator: OrchestratorConfig | null | undefined,
  answered = "Gemini 4 Hydrogen (High)",
  model: Payload["model"] = { display_name: "Orchestrator (Neon)" },
  extra: Partial<Config> = {},
  width = 160
): string {
  const config = { ...defaultConfig(), color: false, showIcons: false, showTokens: true, showTokenSpeed: true, ...extra };
  return render(
    { ...fixturePayload(), terminal_width: width, plan_tier: "Ultra", model },
    { config, gitBranch: "main", orchestrator, tokenMetrics: { ...orchMetrics, model: answered } }
  );
}

test("Orchestrator role comes from the configured model families only", () => {
  const lines = (cfg: OrchestratorConfig, answered: string) => renderOrch(cfg, answered).split("\n");
  // Effort is ignored: the config says Neon Low, the answer Neon High, and it is still the planner.
  const plan = lines(neonHydro, "Gemini 4 Neon (High)");
  assert.equal(plan[0], "Orch (Neon/Hydro) | Ultra │ agy-hud │ main │ Idle");
  assert.equal(plan[2], `↳ Plan · 4 Neon High │ ${orchRest}`);
  assert.equal(lines(neonHydro, "Gemini 4 Hydrogen (Low)")[2], `↳ Exec · 4 Hydrogen Low │ ${orchRest}`);
  // A family that is neither side gets no role and no arrow on line 3, exactly as main renders it.
  // The badge describes the settings, not the answer, so line 1 keeps it.
  const neither = lines(neonHydro, "Gemini 4 Carbon (High)");
  assert.equal(neither[0], "Orch (Neon/Hydro) | Ultra │ agy-hud │ main │ Idle");
  assert.equal(neither[2], `4 Carbon High │ ${orchRest}`);
  // Without token metrics there is no answering model and no line 3; the badge still shows.
  const config = { ...defaultConfig(), color: false, showIcons: false, showTokens: true, showTokenSpeed: true };
  const noMetrics = render(
    { ...fixturePayload(), terminal_width: 160, plan_tier: "Ultra", model: { display_name: "Orchestrator (Neon)" } },
    { config, gitBranch: "main", orchestrator: neonHydro, tokenMetrics: null }
  );
  assert.equal(noMetrics, "Orch (Neon/Hydro) | Ultra │ agy-hud │ main │ Idle\nContext █░░░░░░░░░ 12%");

  // CLI IDs, gemini-api URIs and display labels of the same model meet in one normalizer.
  const ids: OrchestratorConfig = {
    planner: "gemini-4-carbon-high",
    executor: "gemini-api://internal.example.com/models/gemini-4-neon-high"
  };
  const idExec = renderOrch(ids, "Gemini 4 Neon (High)");
  assert.equal(idExec.split("\n")[0], "Orch (Carbon/Neon) | Ultra │ agy-hud │ main │ Idle");
  assert.equal(idExec.split("\n")[2], `↳ Exec · 4 Neon High │ ${orchRest}`);
  assert.doesNotMatch(idExec, /internal|example/);
  const claude: OrchestratorConfig = { planner: "claude-sonnet-4-6", executor: "Gemini 4 Hydrogen (High)" };
  assert.equal(lines(claude, "Claude Sonnet 4.6 (Thinking)")[2], `↳ Plan · Sonnet 4.6 │ ${orchRest}`);

  // One family on both sides is no pair: lines 1 and 3 are exactly what main renders, whatever the efforts.
  for (const same of [
    { planner: "Gemini 4 Neon (XHigh)", executor: "Gemini 4 Neon (Medium)" },
    { planner: "claude-opus-5.5-thinking", executor: "Claude Opus 5.5 (Thinking)" }
  ]) {
    for (const answered of ["Gemini 4 Neon (XHigh)", "Claude Opus 5.5 (Thinking)"]) {
      assert.equal(renderOrch(same, answered), renderOrch(undefined, answered), JSON.stringify(same));
      assert.equal(renderOrch(same, answered, undefined, { multiline: false }), renderOrch(undefined, answered, undefined, { multiline: false }));
    }
  }

  // Narrow terminals drop the model after the role first, then the role, then fall back to main's order.
  const at = (answered: string, width: number) => renderOrch(neonHydro, answered, undefined, {}, width).split("\n")[2];
  for (const [answered, role, name] of [
    ["Gemini 4 Hydrogen (High)", "Exec", "4 Hydrogen High"],
    ["Gemini 4 Neon (Low)", "Plan", "4 Neon Low"]
  ]) {
    const roleWidth = visibleLen(`↳ ${role} · ${name} │ ${orchRest}`);
    const roleOnlyWidth = visibleLen(`↳ ${role} │ ${orchRest}`);
    assert.equal(at(answered, roleWidth), `↳ ${role} · ${name} │ ${orchRest}`);
    assert.equal(at(answered, roleWidth - 1), `↳ ${role} │ ${orchRest}`);
    assert.equal(at(answered, 80), `↳ ${role} │ ${orchRest}`);
    assert.equal(at(answered, roleOnlyWidth), `↳ ${role} │ ${orchRest}`);
    // Below that, line 3 is whatever main renders for the same width.
    for (const width of [roleOnlyWidth - 1, visibleLen(orchRest), 60, 30]) {
      assert.equal(at(answered, width), renderOrch(undefined, answered, undefined, {}, width).split("\n")[2], `${role} ${width}`);
    }
    assert.equal(at(answered, roleOnlyWidth - 1), orchRest);
  }
  // show_model off hides the answering model on line 3, and the role with it.
  const hidden = renderOrch(neonHydro, "Gemini 4 Neon (Low)", undefined, { showModel: false }, 160).split("\n")[2];
  assert.equal(hidden, orchRest);
});

for (const [side, role, name] of [["planner", "Plan", "Neon"], ["executor", "Exec", "Hydrogen"]] as const) {
  const forms = [`Gemini 4 ${name} (Low)`, `Gemini ${name} (Low)`, `gemini-4-${name.toLowerCase()}-high`];
  for (const setting of forms) {
    for (const answer of forms) {
      test(`Orchestrator ${side} ${setting} matches ${answer}`, () => {
        const line = renderOrch({ ...neonHydro, [side]: setting }, answer).split("\n")[2];
        assert.ok(line.startsWith(`↳ ${role} · `), line);
      });
    }
  }
}

test("Orchestrator hides the badge and role for one family with and without a version", () => {
  const pair = { planner: "Gemini Neon", executor: "gemini-4-neon-high" };
  assert.equal(renderOrch(pair, "Gemini Neon"), renderOrch(undefined, "Gemini Neon"));
  const swapped = { planner: pair.executor, executor: pair.planner };
  assert.equal(renderOrch(swapped, "Gemini Neon"), renderOrch(undefined, "Gemini Neon"));
});

test("Orchestrator shows no role for an answer of another version", () => {
  assert.equal(renderOrch(neonHydro, "Gemini 3 Neon").split("\n")[2], renderOrch(undefined, "Gemini 3 Neon").split("\n")[2]);
});

test("Orchestrator keeps the badge but omits the role when an unversioned answer matches both sides", () => {
  const pair = { planner: "Gemini 3.1 Pro", executor: "Gemini 3.5 Pro" };
  const lines = renderOrch(pair, "Gemini Pro").split("\n");
  assert.match(lines[0], /^Orch \(3\.1 Pro\/3\.5 Pro\)/);
  assert.equal(lines[2], renderOrch(undefined, "Gemini Pro").split("\n")[2]);
});

test("Orchestrator without a usable planner/executor pair renders exactly as before", () => {
  // Captured from main (ae0b41b) for the same payloads; no setting may change these bytes.
  const before: Array<[Payload["model"], number, string, string]> = [
    [{ display_name: "Orchestrator (Neon)" }, 160,
      `Orch Neon | Ultra │ agy-hud │ main │ Idle\nContext █░░░░░░░░░ 12%\n4 Hydrogen High │ ${orchRest}`,
      "Orch Neon | Ultra  Ctx 12%  (125k/1M)  █░░░░░░░░░  Tokens 265k (99% hit)  102 tok/s  Idle"],
    [{ display_name: "Orchestrator (Neon)" }, 60,
      "Orch Neon | Ultra │ agy-hud │ main │ Idle\nContext █░░░░░░░░░ 12%\nTokens 265k (99% hit) │ TTFT 4.1s │ 102 tok/s",
      "Orch Neon | Ultra  Ctx 12%  (125k/1M)  █░░░░░░░░░  Idle"],
    [{ display_name: "Orchestrator" }, 160,
      `Orch | Ultra │ agy-hud │ main │ Idle\nContext █░░░░░░░░░ 12%\n4 Hydrogen High │ ${orchRest}`,
      "Orch | Ultra  Ctx 12%  (125k/1M)  █░░░░░░░░░  Tokens 265k (99% hit)  102 tok/s  Idle"],
    [{ id: "gemini-pro-orchestrator-neon", display_name: "" }, 160,
      `gemini-pro-orch... | Ultra │ agy-hud │ main │ Idle\nContext █░░░░░░░░░ 12%\n4 Hydrogen High │ ${orchRest}`,
      "gemini-pro-orch... | Ultra  Ctx 12%  (125k/1M)  █░░░░░░░░░  Tokens 265k (99% hit)  102 tok/s  Idle"],
    // main reads display_name || id: a named model is not an Orchestrator whatever its id says.
    [{ display_name: "Automatic", id: "gemini-pro-orchestrator-neon" }, 160,
      `Automatic | Ultra │ agy-hud │ main │ Idle\nContext █░░░░░░░░░ 12%\n${orchRest}`,
      "Automatic | Ultra  Ctx 12%  (125k/1M)  █░░░░░░░░░  Tokens 265k (99% hit)  102 tok/s  Idle"]
  ];
  const hydro = "Gemini 4 Hydrogen (Low)";
  const unusable: Array<OrchestratorConfig | null | undefined> = [
    undefined,
    null,
    {},
    { planner: "Gemini 4 Neon (Low)" },
    { executor: hydro },
    { planner: 4 as unknown as string, executor: hydro },
    { planner: "   ", executor: hydro },
    ...["user@example.com", "/Users/alice/secret", "https://internal.corp/model", "gemini-api://bad-host/no-models-slug",
      "Carbon\x1b[31mEvil", "\nCarbon", "Carbon\n", "Gemini 4 Carbon (High)".padEnd(65, "x")].flatMap((bad) => [
      { planner: bad, executor: hydro },
      { planner: "Gemini 4 Neon (Low)", executor: bad }
    ]),
    { planner: "Gemini 4 Neon (Low)", executor: 4 as unknown as string },
    { planner: "Gemini 4 Neon (Low)", executor: "   " }
  ];
  for (const orchestrator of unusable) {
    for (const [model, width, multi, single] of before) {
      const label = `${JSON.stringify(orchestrator)} ${JSON.stringify(model)} ${width}`;
      assert.equal(renderOrch(orchestrator, undefined, model, {}, width), multi, label);
      assert.equal(renderOrch(orchestrator, undefined, model, { multiline: false }, width), single, label);
    }
  }
  // A usable pair changes nothing for a session main does not treat as an Orchestrator.
  const [automatic, autoWidth, autoMulti, autoSingle] = before[before.length - 1];
  assert.equal(renderOrch(neonHydro, undefined, automatic, {}, autoWidth), autoMulti);
  assert.equal(renderOrch(neonHydro, undefined, automatic, { multiline: false }, autoWidth), autoSingle);
});

test("Orchestrator badge keeps display names as written and versions when short names collide", () => {
  const badge = (planner: string, executor: string, answered = "Gemini 4 Hydrogen (High)") =>
    renderOrch({ planner, executor }, answered).split("\n");
  // A display name keeps its own case; only a lowercase ID or URI is title-cased.
  assert.equal(badge("GPT-OSS 20B", "Gemini 4 Neon (High)")[0], "Orch (GPT-OSS 20B/Neon) | Ultra │ agy-hud │ main │ Idle");
  assert.equal(badge("gpt-oss-20b", "gemini-4-neon-high")[0], "Orch (Gpt Oss 20b/Neon) | Ultra │ agy-hud │ main │ Idle");
  // Matching stays case-insensitive across labels, IDs and URIs.
  assert.equal(badge("GPT-OSS 20B", "Gemini 4 Neon (High)", "gpt-oss-20b")[2], `↳ Plan · gpt-oss-20b │ ${orchRest}`);
  assert.equal(badge("GPT-OSS 20B", "gemini-api://host/models/gemini-4-neon-high", "Gemini 4 Neon (Low)")[2],
    `↳ Exec · 4 Neon Low │ ${orchRest}`);
  assert.equal(badge("GPT-OSS 20B", "gpt-oss-20b-high")[0], renderOrch(undefined).split("\n")[0]);
  // Two families whose short names are equal keep their versions; Hydrogen is still abbreviated.
  assert.equal(badge("Gemini 3.1 Pro", "Gemini 3.5 Pro (High)")[0], "Orch (3.1 Pro/3.5 Pro) | Ultra │ agy-hud │ main │ Idle");
  assert.equal(badge("gemini-3-1-pro", "Gemini 3.5 PRO")[0], "Orch (3.1 Pro/3.5 PRO) | Ultra │ agy-hud │ main │ Idle");
  assert.equal(badge("Gemini 4 Hydrogen (Low)", "gemini-5-hydrogen-high")[0], "Orch (4 Hydro/5 Hydro) | Ultra │ agy-hud │ main │ Idle");
  assert.equal(badge("Gemini 4 Neon (Low)", "Gemini 4 Hydrogen (Low)")[0], "Orch (Neon/Hydro) | Ultra │ agy-hud │ main │ Idle");
  assert.equal(badge("Gemini 3.1 Pro", "Gemini 3.5 Pro (High)", "Gemini 3.5 Pro (Low)")[2], `↳ Exec · 3.5 Pro Low │ ${orchRest}`);
});

test("Orchestrator pair badge only takes spare columns", () => {
  const payload = (width: number): Payload => ({
    ...fixturePayload(),
    terminal_width: width,
    cwd: "/work/agent-forum",
    plan_tier: "Ultra",
    conversation_title: "Fix login timeout",
    model: { display_name: "Orchestrator (Neon)" },
    cost: { total_usd: 0.42 },
    quota: {
      "gemini-5h": { remaining_fraction: 0.82, reset_in_seconds: 6720 },
      "gemini-weekly": { remaining_fraction: 0.99, reset_in_seconds: 421200 }
    }
  });
  const tokenMetrics = { ...orchMetrics, model: "Gemini 4 Hydrogen (High)" };
  // Long family names have no cap of their own: only the line's spare columns decide.
  for (const [pair, badge] of [
    [neonHydro, "Orch (Neon/Hydro)"],
    [{ planner: "Claude Sonnet 4.6", executor: "Claude Opus 5.5" }, "Orch (Sonnet 4.6/Opus 5.5)"]
  ] as const) {
    let expanded = 0;
    for (const multiline of [true, false]) {
      for (const titlePriority of ["low", "high"] as const) {
        for (const showQuotaLabels of [false, true]) {
          const config = { ...defaultConfig(), multiline, titlePriority, showQuotaLabels, showTitle: true, showTokens: true, showTokenSpeed: true, showIcons: false };
          for (let width = 1; width <= 220; width++) {
            const plain = render(payload(width), { config, gitBranch: "main", tokenMetrics }).split("\n");
            const paired = render(payload(width), { config, gitBranch: "main", tokenMetrics, orchestrator: pair }).split("\n");
            const label = `multiline=${multiline} ${titlePriority} labels=${showQuotaLabels} width=${width}`;
            assert.ok(visibleLen(paired[0]) <= width, label);
            if (paired[0] !== plain[0]) expanded++;
            // Undo the badge and the rest of the line is what main chose: nothing was given up for it.
            assert.equal(paired[0].replace(badge, "Orch Neon"), plain[0], label);
            assert.equal(paired[1], plain[1], label);
            // Line 3 either carries the role ahead of main's full token line, or is main's line 3.
            if (multiline) {
              assert.ok(visibleLen(paired[2]) <= width, label);
              const line3 = strip(paired[2]);
              const rest = line3.replace(/^↳ Exec(?: · 4 Hydrogen High)? │ /, "");
              if (rest === line3) assert.equal(paired[2], plain[2], label);
              else assert.equal(rest, orchRest, label);
            }
          }
        }
      }
    }
    assert.ok(expanded > 0, badge);
  }
  // The Claude pair shows on a wide terminal and falls back to the compact name on a narrow one.
  const claudePair = { planner: "Claude Sonnet 4.6", executor: "Claude Opus 5.5" };
  const wide = renderOrch(claudePair, "Claude Opus 5.5 (Thinking)", undefined, {}, 160).split("\n");
  assert.equal(wide[0], "Orch (Sonnet 4.6/Opus 5.5) | Ultra │ agy-hud │ main │ Idle");
  assert.equal(wide[2], `↳ Exec · Opus 5.5 │ ${orchRest}`);
  const fits = visibleLen(wide[0]);
  assert.equal(renderOrch(claudePair, undefined, undefined, {}, fits).split("\n")[0], wide[0]);
  assert.equal(renderOrch(claudePair, undefined, undefined, {}, fits - 1).split("\n")[0],
    renderOrch(undefined, undefined, undefined, {}, fits - 1).split("\n")[0]);
});

test("show_conversation_id uses only spare columns after the title, cost and pair badge", () => {
  const id = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
  const title = "Refactor session lookup and improve status line rendering across wide screens";
  const payload = { ...fixturePayload(), conversation_id: id, conversation_title: title, cost: { total_usd: 1.25 } };
  const config = { ...defaultConfig(), color: true, showIcons: false, showTitle: true, titleMaxColumns: 120 };
  const orchestrator = { planner: "Gemini 4 Neon", executor: "Gemini 4 Hydrogen" };
  const wide = render({ ...payload, terminal_width: 260 }, { config: { ...config, showConversationId: true }, gitBranch: "main" });
  assert.equal(strip(wide.split("\n")[0]), "3.5 Flash Med | Pro │ agy-hud │ main │ " + title + " │ Idle │ $1.25 │ " + id);

  for (const titlePriority of ["high", "low"] as const) {
    for (const multiline of [true, false]) {
      const suffix = (multiline ? " │ " : "  ") + "\x1b[90m" + id + "\x1b[0m";
      for (const model of [payload.model, { display_name: "Orchestrator (Neon)" }]) {
        for (let w = 20; w <= 260; w++) {
          const at = (showConversationId: boolean) => render({ ...payload, model, terminal_width: w }, {
            config: { ...config, titlePriority, multiline, showConversationId }, gitBranch: "main", orchestrator
          }).split("\n");
          const expected = at(false);
          if (visibleLen(expected[0] + suffix) <= w) expected[0] += suffix;
          const on = at(true);
          assert.deepEqual(on, expected, [titlePriority, multiline, model?.display_name, w].join(" "));
          assert.ok(on.every(line => visibleLen(line) <= w));
        }
      }
    }
  }
});

test("show_conversation_id ignores unsafe IDs", () => {
  const config = { ...defaultConfig(), showConversationId: true };
  const at = (id: unknown) => render({ terminal_width: 260, conversation_id: id as string }, { config });
  for (const id of ["bad id", "\x1b[31mabc", "abc\ndef", "a".repeat(129), "-abc", " abc", "abc\n", 123]) {
    assert.equal(at(id), at(undefined), JSON.stringify(id));
  }
});
