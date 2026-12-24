import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Readable } from "node:stream";
import { strip, visibleLen } from "../src/ansi";
import { defaultConfig } from "../src/config";
import { runCli } from "../src/main";
import { Payload, render } from "../src/statusline";
import { collectTokenMetrics, decodeGenMetadata, defaultLoadSqlite, immutableUri, resolveConversationDbPath, sqliteSupported, SqliteModule, TokenMetrics } from "../src/tokenMetrics";
import { spawnSync } from "node:child_process";

// Every temp dir a test makes is removed when the file finishes.
const tmpDirs: string[] = [];
after(() => { for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true }); });
const tempDir = (prefix: string): string => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tmpDirs.push(d);
  return d;
};

const encVarint = (v: bigint | number): Buffer => {
  let n = typeof v === "bigint" ? v : BigInt(v);
  const out: number[] = [];
  do { let b = Number(n & 0x7fn); n >>= 7n; if (n > 0n) b |= 0x80; out.push(b); } while (n > 0n);
  return Buffer.from(out);
};
const fVarint = (f: number, v: bigint | number) => Buffer.concat([encVarint((f << 3) | 0), encVarint(v)]);
const fBytes = (f: number, b: Buffer) => Buffer.concat([encVarint((f << 3) | 2), encVarint(b.length), b]);
const encDur = ([s, ns]: [number, number]) => Buffer.concat([fVarint(1, s), fVarint(2, ns)]);

function encRow(o: { inp: number; out: number; cache?: number; ttft?: [number, number]; gen?: [number, number]; maxU64?: boolean; model?: string }): Buffer {
  const usage = [fVarint(1, 1535), fVarint(2, o.inp), fVarint(3, o.out)];
  if (o.cache !== undefined) usage.push(fVarint(5, o.cache));
  const f1 = [fBytes(4, Buffer.concat(usage))];
  if (o.maxU64) f1.push(fBytes(9, fVarint(2, 18446744073709551615n)));
  if (o.ttft) f1.push(fBytes(11, encDur(o.ttft)));
  if (o.gen) f1.push(fBytes(12, encDur(o.gen)));
  if (o.model !== undefined) f1.push(fBytes(21, Buffer.from(o.model, "utf8")));
  return fBytes(1, Buffer.concat(f1));
}

function makeStubDb(id = "conv-1"): string {
  const convDir = tempDir("agy-hud-tok-");
  // agy keeps a live conversation DB in WAL mode, so its -wal and -shm sidecars exist.
  for (const suffix of [".db", ".db-wal", ".db-shm"]) fs.writeFileSync(path.join(convDir, `${id}${suffix}`), "stub", "utf8");
  return convDir;
}

const fakeSqlite = (rows: unknown[], sqls: string[] = []): SqliteModule => ({
  DatabaseSync: class { prepare(sql: string) { sqls.push(sql); return { all: () => rows }; } close() {} }
});

test("decodeGenMetadata decodes valid rows (including uint64 max sibling) and rejects corrupt blobs", () => {
  const got = decodeGenMetadata(encRow({
    inp: 15303, out: 1106, cache: 18886, ttft: [5, 880_081_800], gen: [7, 263_687_200], maxU64: true
  }));
  assert.ok(got);
  assert.equal(got.inputTokens, 15303);
  assert.equal(got.outputTokens, 1106);
  assert.equal(got.cacheReadTokens, 18886);
  assert.ok(Math.abs((got.ttftSeconds ?? 0) - 5.8800818) < 1e-4);
  assert.ok(Math.abs((got.genDurationSeconds ?? 0) - 7.2636872) < 1e-4);
  for (const bad of [new Uint8Array(0), new Uint8Array([0xff, 0xff, 0xff]), Buffer.from([0x0a, 0x7f, 0x01])]) {
    assert.equal(decodeGenMetadata(bad), null);
  }
});

test("collectTokenMetrics splits the current context and takes last-row TTFT and decode speed", () => {
  const convDir = makeStubDb("conv-ctx");
  const rows = [
    { data: encRow({ inp: 100_000, cache: 0, out: 4_000, ttft: [2, 0], gen: [8, 0] }) },
    { data: Buffer.from([0xff, 0xff]) },
    { data: "not-a-blob" },
    { data: encRow({ inp: 7_000, cache: 117_000, out: 1_000, ttft: [3, 900_000_000], gen: [5, 700_000_000] }) }
  ];
  const payload: Payload = { conversation_id: "conv-ctx" };
  const run = (includeCounts: boolean, includeSpeed: boolean) => collectTokenMetrics(payload, { includeCounts, includeSpeed, conversationsDir: convDir, loadSqlite: () => fakeSqlite(rows) });
  const got = run(true, true);
  assert.ok(got);
  // The latest prompt (124k) plus its reply (1k); 5k of those 125k were generated in this conversation.
  assert.equal(got.inputTokens, 120_000);
  assert.equal(got.outputTokens, 5_000);
  assert.equal(got.cacheHitRatio, 117_000 / 124_000); // of the latest prompt, the only thing a cache read can be part of
  assert.ok(Math.abs((got.ttftSeconds ?? 0) - 3.9) < 0.01);
  assert.ok(Math.abs((got.tokensPerSecond ?? 0) - 149.25) < 0.05); // 1000 / (5.7 + 1), without the 3.9 s before the first token

  const countsOnly = run(true, false);
  assert.equal(countsOnly?.inputTokens, 120_000);
  assert.equal(countsOnly?.tokensPerSecond, undefined);
  assert.equal(countsOnly?.ttftSeconds, undefined);

  const speedOnly = run(false, true);
  assert.equal(speedOnly?.inputTokens, 0);
  assert.equal(speedOnly?.cacheHitRatio, undefined);
  assert.ok(Math.abs((speedOnly?.tokensPerSecond ?? 0) - 149.25) < 0.05);
});

test("context counts never accumulate across requests and restart after a compaction", () => {
  const convDir = makeStubDb("conv-long");
  const run = (reqs: Array<Parameters<typeof encRow>[0]>) => {
    const got = collectTokenMetrics({ conversation_id: "conv-long" }, { includeCounts: true, includeSpeed: false, conversationsDir: convDir, loadSqlite: () => fakeSqlite(reqs.map(o => ({ data: encRow(o) }))) });
    return got && [got.inputTokens, got.cacheHitRatio, got.outputTokens];
  };
  // 200 requests resend the conversation 200 times; the context is still only the last one.
  const many = Array.from({ length: 200 }, (_, i) => ({ inp: 1_000, cache: 100_000 + i * 1_000, out: 100 }));
  assert.deepEqual(run(many), [300_100 - 20_000, 299_000 / 300_000, 20_000]);
  // A compaction replaces the conversation with a summary, so earlier output is no longer in context.
  const full = { inp: 10_000, cache: 490_000, out: 5_000 };
  assert.deepEqual(run([full, { inp: 60_000, out: 300 }]), [60_000, 0, 300]);
  assert.deepEqual(run([full, { inp: 60_000, out: 300 }, { inp: 1_000, cache: 60_000, out: 200 }]), [60_700, 60_000 / 61_000, 500]);
  // Anything short of half is not a compaction. Output is capped, so input cannot go negative.
  assert.deepEqual(run([full, { inp: 10_000, cache: 440_000, out: 100 }]), [445_000, 440_000 / 450_000, 5_100]);
  assert.deepEqual(run([{ inp: 1_000, out: 900 }, { inp: 600, out: 100 }]), [0, 0, 700]);
  // Exactly half is not below half; one token less is.
  assert.deepEqual(run([{ inp: 120, out: 30 }, { inp: 60, out: 5 }]), [30, 0, 35]);
  assert.deepEqual(run([{ inp: 120, out: 30 }, { inp: 59, out: 5 }]), [59, 0, 5]);
  // A total past 2^53 is dropped rather than rounded.
  assert.equal(run([{ inp: Number.MAX_SAFE_INTEGER, out: 1 }]), null);
  // The same for the generated count alone, with a small total.
  assert.equal(run([{ inp: 1_000, out: Number.MAX_SAFE_INTEGER }, { inp: 1_000, out: 1 }]), null);
  // An all-zero row carries no prompt, so it neither resets nor replaces the context.
  assert.deepEqual(run([full, { inp: 0, cache: 0, out: 0 }]), [500_000, 0.98, 5_000]);
});

test("collectTokenMetrics omits speed for short/implausible durations and guards TTFT bounds", () => {
  const convDir = makeStubDb("conv-bounds");
  const run = (o: Parameters<typeof encRow>[0]) => collectTokenMetrics(
    { conversation_id: "conv-bounds" },
    { includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => fakeSqlite([{ data: encRow(o) }]) }
  );
  const shortDur = run({ inp: 1000, out: 100, ttft: [0, 150_000_000], gen: [0, 50_000_000] });
  assert.equal(shortDur?.tokensPerSecond, undefined);
  assert.ok(Math.abs((shortDur?.ttftSeconds ?? 0) - 0.15) < 0.001);
  assert.equal(run({ inp: 1000, out: 10_000, ttft: [0, 500_000_000], gen: [0, 0] })?.tokensPerSecond, undefined);
  assert.equal(run({ inp: 1000, out: 100, ttft: [0, 0], gen: [1, 0] })?.ttftSeconds, undefined);
  assert.equal(run({ inp: 1000, out: 100, ttft: [601, 0], gen: [1, 0] })?.ttftSeconds, undefined);
});

test("collectTokenMetrics guards flags, unsafe IDs, missing DB, null loader, and sqlite throws", () => {
  const convDir = makeStubDb("conv-guard");
  let loads = 0;
  const loader = () => { loads += 1; return fakeSqlite([]); };

  assert.equal(collectTokenMetrics({ conversation_id: "conv-guard" }, { includeCounts: false, includeSpeed: false, conversationsDir: convDir, loadSqlite: loader }), null);
  for (const badId of ["", "../etc", "a/b", "a\\b", "has space", "a".repeat(129), 42, null]) {
    assert.equal(resolveConversationDbPath(badId, "/home/u"), null);
    assert.equal(collectTokenMetrics({ conversation_id: badId as string, transcript_path: "/any/path" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: loader }), null);
  }
  assert.equal(resolveConversationDbPath("conv-1", "/home/u"), path.join("/home/u", ".gemini", "antigravity-cli", "conversations", "conv-1.db"));
  assert.equal(collectTokenMetrics({ conversation_id: "missing-id" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: loader }), null);
  assert.equal(loads, 0);

  assert.equal(collectTokenMetrics({ conversation_id: "conv-guard" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => null }), null);
  assert.equal(collectTokenMetrics({ conversation_id: "conv-guard" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => { throw new Error("boom"); } }), null);
  const throwing: SqliteModule = { DatabaseSync: class { constructor() { throw new Error("locked"); } prepare() { return { all: () => [] }; } close() {} } };
  assert.equal(collectTokenMetrics({ conversation_id: "conv-guard" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => throwing }), null);
});

test("sqliteSupported only accepts Node versions whose node:sqlite is unflagged and honours readOnly", () => {
  for (const v of ["18.20.8", "20.19.0", "22.5.0", "22.12.0", "23.3.0"]) assert.equal(sqliteSupported(v), false, v);
  for (const v of ["22.13.0", "22.20.1", "23.4.0", "24.0.0", "25.1.0"]) assert.equal(sqliteSupported(v), true, v);
});

test("collectTokenMetrics opens a DB without sidecars immutable, and never opens a half-present pair", () => {
  const convDir = makeStubDb("conv-state");
  const file = (suffix: string) => path.join(convDir, `conv-state.db${suffix}`);
  const opened: string[] = [];
  let onRead = () => {};
  const sqlite: SqliteModule = {
    DatabaseSync: class {
      constructor(location: string, options?: { readOnly?: boolean }) { opened.push(`${location} ${options?.readOnly}`); }
      prepare() { return { all: () => { onRead(); return [{ data: encRow({ inp: 10, out: 1 }) }]; } }; }
      close() {}
    }
  };
  const read = () => collectTokenMetrics({ conversation_id: "conv-state" }, { includeCounts: true, includeSpeed: false, conversationsDir: convDir, loadSqlite: () => sqlite });
  const immutable = `${pathToFileURL(file("")).href}?immutable=1 true`;

  assert.equal(read()?.inputTokens, 10);
  assert.deepEqual(opened.splice(0), [`${file("")} true`]);

  fs.rmSync(file("-wal"));
  assert.equal(read(), null);
  fs.rmSync(file("-shm"));
  fs.writeFileSync(file("-wal"), "stub");
  assert.equal(read(), null);
  assert.deepEqual(opened, []);

  // agy 1.5.20 closes the database about 30 s after a turn, which removes both files.
  fs.rmSync(file("-wal"));
  assert.equal(read()?.inputTokens, 10);
  assert.deepEqual(opened.splice(0), [immutable]);

  // agy reopens it mid-read. The main file is untouched, so the rows are a whole snapshot and stand;
  // falling back to a plain open here could recreate the sidecars if agy closed again in between.
  onRead = () => { for (const x of ["-wal", "-shm"]) fs.writeFileSync(file(x), "stub"); };
  assert.equal(read()?.inputTokens, 10);
  assert.deepEqual(opened.splice(0), [immutable]);

  // The main file changes under the immutable read (a checkpoint): no rows, and no second open.
  for (const x of ["-wal", "-shm"]) fs.rmSync(file(x));
  onRead = () => fs.appendFileSync(file(""), "x");
  assert.equal(read(), null);
  assert.deepEqual(opened.splice(0), [immutable]);

  // Same size, only the time moves: still a change.
  onRead = () => fs.utimesSync(file(""), new Date(), new Date(Date.now() + 5_000));
  assert.equal(read(), null);

  // Same size and time, another file: a replacement between the stamps is a change too.
  onRead = () => {
    const { size, atime, mtime } = fs.statSync(file(""));
    fs.writeFileSync(file(".new"), "y".repeat(size));
    fs.utimesSync(file(".new"), atime, mtime);
    fs.utimesSync(file(""), atime, mtime);
    fs.renameSync(file(".new"), file(""));
  };
  fs.utimesSync(file(""), 1_000, 1_000);
  assert.equal(read(), null);

  // agy reopens it and is halfway through a checkpoint by the time the sidecars have been looked for.
  // The stamp has to predate both looks, or the half-written file compares equal to itself.
  onRead = () => {};
  const patchable = fs as unknown as { statSync: (...a: unknown[]) => unknown };
  const statSync = patchable.statSync;
  for (const suffix of ["-wal", "-shm"]) {
    let probed = false;
    patchable.statSync = (p, ...rest) => {
      try { return statSync(p, ...rest); }
      finally { if (p === file(suffix) && !probed) { probed = true; fs.appendFileSync(file(""), "x"); } }
    };
    try { assert.equal(read(), null, suffix); } finally { patchable.statSync = statSync; }
    assert.ok(probed, suffix);
    assert.equal(read()?.inputTokens, 10);
  }
  opened.length = 0;

  // An open that fails is not retried in another mode.
  onRead = () => { throw new Error("busy"); };
  assert.equal(read(), null);
  assert.deepEqual(opened, [immutable]);
});

test("a closed database's URI keeps a UNC path in the path, where SQLite accepts it", () => {
  // SQLite rejects any authority but localhost: file://server/share fails with "invalid uri authority".
  assert.equal(immutableUri("file://server/share/a%20b/c.db"), "file:////server/share/a%20b/c.db?immutable=1");
  assert.equal(immutableUri("file:///C:/Users/me/c.db"), "file:///C:/Users/me/c.db?immutable=1");
  assert.equal(immutableUri("file:///Users/me/c.db"), "file:///Users/me/c.db?immutable=1");
});

test("speed leaves out the wait for the first token and accounts for the first chunk", () => {
  const convDir = makeStubDb("conv-decode");
  const speed = (o: Parameters<typeof encRow>[0]) => collectTokenMetrics({ conversation_id: "conv-decode" }, {
    includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => fakeSqlite([{ data: encRow(o) }])
  })?.tokensPerSecond;
  // A real reply on CLI 1.5.20: 440 tokens, 5.33 s to the first one, 3.86 s of output -> 440 / (3.86 + 1).
  assert.ok(Math.abs((speed({ inp: 2_673, cache: 29_169, out: 440, ttft: [5, 330_000_000], gen: [3, 860_000_000] }) ?? 0) - 90.53) < 0.05);
  // Short fast-model reply: 597 tokens in 1.65 s -> 597 / (1.65 + 1) ≈ 225.3 tok/s.
  assert.ok(Math.abs((speed({ inp: 1_000, out: 597, ttft: [1, 0], gen: [1, 650_000_000] }) ?? 0) - 597 / 2.65) < 0.01);
  // However long the wait, or if it is missing, the speed is the same.
  for (const ttft of [[0, 500_000_000], [60, 0], [601, 0], undefined] as Array<[number, number] | undefined>) {
    assert.equal(speed({ inp: 1_000, out: 500, ttft, gen: [4, 0] }), 100, String(ttft));
  }
});

// The first chunk brings about one second of tokens at once; replies under 0.5 s are still too noisy to time.
test("a reply too short to time shows the same model's latest timed speed, or none", () => {
  const convDir = makeStubDb("conv-short");
  const collect = (rows: Array<Parameters<typeof encRow>[0]>) => collectTokenMetrics({ conversation_id: "conv-short" }, {
    includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => fakeSqlite(rows.map(o => ({ data: encRow(o) })))
  });
  const row = (model: string | undefined, out: number, gen: [number, number] | undefined, ttft: [number, number] = [3, 0]) => ({ inp: 1_000, out, gen, ttft, model });
  const neon = "Gemini 4 Neon (Low)", hydrogen = "Gemini 4 Hydrogen (Low)";
  assert.equal(collect([row(neon, 300, [0, 500_000_000])])?.tokensPerSecond, 200);
  assert.equal(collect([row(neon, 300, [0, 499_000_000])])?.tokensPerSecond, undefined);
  assert.equal(collect([row(neon, 49, undefined)])?.tokensPerSecond, undefined);
  // Under 0.5 s falls back to the same model's latest timed speed, while TTFT stays the latest reply's own.
  const after = collect([row(neon, 1_000, [10, 0]), row(neon, 600, [4, 0]), row(neon, 49, [0, 400_000_000], [2, 0])]);
  assert.deepEqual([after?.tokensPerSecond, after?.ttftSeconds], [120, 2]);
  // Another model's speed is never borrowed, nor one whose name cannot be read.
  assert.equal(collect([row(neon, 600, [4, 0]), row(hydrogen, 49, [0, 400_000_000])])?.tokensPerSecond, undefined);
  assert.equal(collect([row(neon, 600, [4, 0]), row(hydrogen, 49, [0, 400_000_000]), row(neon, 49, [0, 400_000_000])])?.tokensPerSecond, 120);
  assert.equal(collect([row(undefined, 600, [4, 0]), row(undefined, 49, [0, 400_000_000])])?.tokensPerSecond, undefined);
  assert.equal(collect([row(undefined, 600, [4, 0])])?.tokensPerSecond, 120);
  // An implausible reading is neither shown nor remembered.
  assert.equal(collect([row(neon, 600, [4, 0]), row(neon, 20_000, [2, 0])])?.tokensPerSecond, 120);
});

test("speed needs a generation duration and skips trailing zero-output rows", () => {
  const convDir = makeStubDb("conv-speed");
  const one = (o: Parameters<typeof encRow>[0], sqls: string[] = [], includeCounts = true) => collectTokenMetrics(
    { conversation_id: "conv-speed" },
    { includeCounts, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => fakeSqlite([{ data: encRow(o) }], sqls) }
  );
  assert.equal(one({ inp: 1000, out: 500, ttft: [2, 0] })?.tokensPerSecond, undefined);
  // 13 of 565 real conversation DBs end with an all-zero row; the latest real response still counts.
  const rows = [
    { data: encRow({ inp: 1000, out: 500, ttft: [2, 0], gen: [5, 0] }) },
    { data: encRow({ inp: 0, out: 0, cache: 0, ttft: [0, 0], gen: [0, 0] }) }
  ];
  for (const includeCounts of [true, false]) {
    const got = collectTokenMetrics({ conversation_id: "conv-speed" }, { includeCounts, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => fakeSqlite(rows) });
    assert.ok(Math.abs((got?.tokensPerSecond ?? 0) - 500 / 6) < 0.01, `includeCounts=${includeCounts}`);
    assert.equal(got?.ttftSeconds, 2);
  }
  // A row without a prompt is not a response (0 of 17,999 real rows have output alone), so it moves
  // neither the counts nor the speed.
  const stray = [rows[0], { data: encRow({ inp: 0, out: 8, ttft: [1, 0], gen: [1, 0] }) }];
  const kept = collectTokenMetrics({ conversation_id: "conv-speed" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => fakeSqlite(stray) });
  assert.deepEqual([kept?.inputTokens, kept?.outputTokens, kept?.ttftSeconds], [1000, 500, 2]);
  assert.equal(collectTokenMetrics({ conversation_id: "conv-speed" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => fakeSqlite([stray[1]]) }), null);
  const countsOnly = collectTokenMetrics({ conversation_id: "conv-speed" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => fakeSqlite([{ data: encRow({ inp: 900, out: 0, cache: 100 }) }]) });
  assert.equal(countsOnly?.inputTokens, 1000);
  assert.equal(countsOnly?.tokensPerSecond, undefined);
});

test("counts that are out of range or of the wrong wire type reject the row, and unsafe sums are dropped", () => {
  assert.equal(decodeGenMetadata(encRow({ inp: 2 ** 60, out: 1, cache: 5 })), null);
  const wrongType = fBytes(1, fBytes(4, Buffer.concat([fBytes(2, Buffer.from([1])), fVarint(3, 1), fVarint(5, 9)])));
  assert.equal(decodeGenMetadata(wrongType), null);
  const overlong = Buffer.from([0x08, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02]);
  assert.equal(decodeGenMetadata(fBytes(1, fBytes(4, overlong))), null);
  const convDir = makeStubDb("conv-huge");
  const rows = [{ data: encRow({ inp: Number.MAX_SAFE_INTEGER, out: 1, cache: 1 }) }, { data: encRow({ inp: 10, out: 1, cache: 1 }) }];
  assert.equal(collectTokenMetrics({ conversation_id: "conv-huge" }, { includeCounts: true, includeSpeed: false, conversationsDir: convDir, loadSqlite: () => fakeSqlite(rows) }), null);
});

test("loading node:sqlite prints nothing to stderr", { skip: !sqliteSupported() }, () => {
  const mod = path.join(__dirname, "..", "src", "tokenMetrics.js");
  const r = spawnSync(process.execPath, ["-e", `const m = require(${JSON.stringify(mod)}); if (!m.defaultLoadSqlite()) process.exit(3);`], { encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
});

const realSqlite = defaultLoadSqlite();
// node:sqlite accepts file: URIs from 22.15 / 23.10; before that the closed-database read finds nothing.
const [nodeMajor, nodeMinor] = process.versions.node.split(".").map(Number);
const uriSupported = nodeMajor > 23 || (nodeMajor === 23 && nodeMinor >= 10) || (nodeMajor === 22 && nodeMinor >= 15);

test("reads a real WAL-mode SQLite DB end-to-end", { skip: realSqlite === null }, () => {
  const convDir = tempDir("agy-hud-wal-");
  const writer = new realSqlite!.DatabaseSync(path.join(convDir, "conv-live.db"));
  writer.exec?.("PRAGMA journal_mode=WAL; CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);");
  const ins = writer.prepare("INSERT INTO gen_metadata (idx, data) VALUES (?, ?)");
  ins.run?.(0, encRow({ inp: 5_000, cache: 10_000, out: 200, ttft: [1, 0], gen: [1, 0] }));
  ins.run?.(1, encRow({ inp: 12_000, cache: 24_000, out: 800, ttft: [4, 0], gen: [4, 0] }));
  try {
    const got = collectTokenMetrics({ conversation_id: "conv-live" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir });
    assert.ok(got);
    assert.equal(got.inputTokens, 35_800);
    assert.equal(got.cacheHitRatio, 24_000 / 36_000);
    assert.equal(got.outputTokens, 1_000);
    assert.ok(Math.abs((got.tokensPerSecond ?? 0) - 160) < 0.01); // 800 / (4 + 1)
    assert.ok(Math.abs((got.ttftSeconds ?? 0) - 4) < 0.01);
  } finally {
    writer.close();
  }
});

test("reads a closed WAL-mode DB without creating sidecars", { skip: !uriSupported }, () => {
  const convDir = tempDir("agy-hud-closed #%-");
  const writer = new realSqlite!.DatabaseSync(path.join(convDir, "conv-closed.db"));
  writer.exec?.("PRAGMA journal_mode=WAL; CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);");
  writer.prepare("INSERT INTO gen_metadata (idx, data) VALUES (?, ?)").run?.(0, encRow({ inp: 5_000, cache: 10_000, out: 200, ttft: [1, 0], gen: [1, 0] }));
  writer.close();
  assert.deepEqual(fs.readdirSync(convDir), ["conv-closed.db"]);
  const got = collectTokenMetrics({ conversation_id: "conv-closed" }, { includeCounts: true, includeSpeed: true, conversationsDir: convDir });
  assert.equal(got?.inputTokens, 15_000);
  assert.equal(got?.cacheHitRatio, 10_000 / 15_000);
  assert.deepEqual(fs.readdirSync(convDir), ["conv-closed.db"]);
});

test("renderer formats line 3, hit colors, toggles, width degradation, and single-line mode", () => {
  const basePayload: Payload = {
    cwd: "/work/agy-hud", model: { display_name: "Gemini 4 Neon (High)" },
    context_window: { used_percentage: 12 }, agent_state: "idle", plan_tier: "Ultra", terminal_width: 120
  };
  const metrics: TokenMetrics = { inputTokens: 83_170, cacheHitRatio: 95_692 / 99_449, outputTokens: 16_666, ttftSeconds: 3.9, tokensPerSecond: 104.2 };
  const cfg = { ...defaultConfig(), color: false, showTokens: true, showTokenSpeed: true };

  const full = render(basePayload, { config: cfg, tokenMetrics: metrics }).split("\n");
  assert.equal(full.length, 3);
  assert.equal(full[2], "Tokens 100k [in 83k (96% cached) · out 17k] │ TTFT 3.9s │ 104 tok/s");

  const colored = render(basePayload, { config: { ...cfg, color: true }, tokenMetrics: { ...metrics, tokensPerSecond: 9.44 } }).split("\n")[2];
  assert.ok(colored.includes("\x1b[32m(96% cached)\x1b[0m"));
  assert.ok(colored.includes("\x1b[90mTTFT 3.9s\x1b[0m"));
  assert.ok(colored.includes("\x1b[36m9.4 tok/s\x1b[0m"));
  assert.ok(render(basePayload, { config: { ...cfg, color: true }, tokenMetrics: { inputTokens: 99_000, cacheHitRatio: 0.5, outputTokens: 1000 } }).split("\n")[2].includes("\x1b[33m(50% cached)\x1b[0m"));
  assert.ok(render(basePayload, { config: { ...cfg, color: true }, tokenMetrics: { inputTokens: 99_000, cacheHitRatio: 0.1, outputTokens: 1000 } }).split("\n")[2].includes("\x1b[90m(10% cached)\x1b[0m"));

  assert.equal(render(basePayload, { config: { ...cfg, showTokens: false }, tokenMetrics: metrics }).split("\n")[2], "TTFT 3.9s │ 104 tok/s");
  assert.equal(render(basePayload, { config: { ...cfg, showTokenSpeed: false }, tokenMetrics: metrics }).split("\n")[2], "Tokens 100k [in 83k (96% cached) · out 17k]");
  assert.equal(render(basePayload, { config: { ...cfg, showTokens: false, showTokenSpeed: false }, tokenMetrics: metrics }).split("\n").length, 2);

  const atWidth = (w: number) => render({ ...basePayload, terminal_width: w }, { config: cfg, tokenMetrics: metrics }).split("\n")[2];
  assert.equal(atWidth(60), "Tokens 100k (96% hit) │ TTFT 3.9s │ 104 tok/s");
  assert.equal(atWidth(40), "Tokens 100k (96% hit) │ 104 tok/s");
  assert.equal(atWidth(25), "Tokens 100k (96% hit)");
  assert.equal(atWidth(15), "Tokens 100k");
  assert.equal(visibleLen(atWidth(8)), 8);

  const singleWide = render({ ...basePayload, terminal_width: 140 }, { config: { ...cfg, multiline: false, showIcons: false }, tokenMetrics: metrics });
  assert.doesNotMatch(singleWide, /\n/);
  assert.match(singleWide, /Tokens 100k \(96% hit\)  104 tok\/s/);
  const singleNarrow = render({ ...basePayload, terminal_width: 55 }, { config: { ...cfg, multiline: false, showIcons: false }, tokenMetrics: metrics });
  assert.ok(visibleLen(singleNarrow) <= 55);
  assert.doesNotMatch(singleNarrow, /Tokens 100k/);
  assert.match(singleNarrow, /Ctx 12%.*Idle/);
  // Speed is dropped before the token segment, as on the multiline token line.
  const singleMid = render({ ...basePayload, terminal_width: 79 }, { config: { ...cfg, multiline: false, showIcons: false }, tokenMetrics: metrics });
  assert.ok(visibleLen(singleMid) <= 79);
  assert.match(singleMid, /Tokens 100k \(96% hit\)/);
  assert.doesNotMatch(singleMid, /tok\/s/);

  // 999,999 rounds to 1M, never "1000k".
  const nearMillion = render(basePayload, { config: cfg, tokenMetrics: { inputTokens: 999_999, cacheHitRatio: 0, outputTokens: 0 } }).split("\n")[2];
  assert.match(nearMillion, /^Tokens 1M /);
});

test("an Orchestrator session names the model the token line is about", () => {
  const convDir = makeStubDb("conv-orch");
  const collect = (rows: Array<Parameters<typeof encRow>[0]>, includeCounts = true) => collectTokenMetrics({ conversation_id: "conv-orch" }, {
    includeCounts, includeSpeed: true, conversationsDir: convDir, loadSqlite: () => fakeSqlite(rows.map(o => ({ data: encRow(o) })))
  });
  const neon = { inp: 5_000, cache: 95_000, out: 50, model: "Gemini 4 Neon (Medium)", ttft: [1, 0] as [number, number], gen: [2, 0] as [number, number] };
  const hydrogen = { ...neon, model: "Gemini 4 Hydrogen (High)" };
  assert.equal(collect([hydrogen, neon])?.model, "Gemini 4 Neon (Medium)");
  assert.equal(collect([neon, hydrogen])?.model, "Gemini 4 Hydrogen (High)");
  assert.equal(collect([neon, hydrogen], false)?.model, "Gemini 4 Hydrogen (High)");
  // A row without a prompt moves nothing, and neither does its model.
  assert.equal(collect([neon, { inp: 0, out: 0, model: "Gemini 4 Hydrogen (High)" }])?.model, "Gemini 4 Neon (Medium)");
  // TTFT and speed come from the latest row with output. A newer row without any would put its own
  // name on the older row's speed, so then there is no name.
  for (const includeCounts of [true, false]) {
    const mixed = collect([neon, { ...hydrogen, out: 0 }], includeCounts);
    assert.equal(mixed?.model, undefined);
    assert.equal(mixed?.tokensPerSecond, 50 / 3);
  }
  assert.equal(collect([neon, { ...hydrogen, out: 0 }, neon])?.model, "Gemini 4 Neon (Medium)");
  // Protobuf: the last occurrence of a field wins, also when it is no usable name.
  const twice = (a: string, b: string) => fBytes(1, Buffer.concat([
    fBytes(4, Buffer.concat([fVarint(2, 10), fVarint(3, 5)])), fBytes(21, Buffer.from(a)), fBytes(21, Buffer.from(b))
  ]));
  assert.equal(decodeGenMetadata(twice("Gemini 4 Neon (Low)", "Gemini 4 Hydrogen (High)"))?.model, "Gemini 4 Hydrogen (High)");
  assert.equal(decodeGenMetadata(twice("Gemini 4 Neon (Low)", "\x1b[31m"))?.model, undefined);
  // The latest response without a usable name shows none rather than an older one. The name is read
  // from a database, so anything but short printable ASCII never reaches the terminal.
  for (const model of [undefined, "", "\x1b]0;pwned\x07", "Gemini\n4", "Gemini 4\x7f", "Gemini 4 \u202eNeon", "x".repeat(65)]) {
    assert.equal(collect([neon, { ...hydrogen, model }])?.model, undefined, JSON.stringify(model));
    assert.equal(collect([neon, { ...hydrogen, model }])?.outputTokens, 100);
  }

  const metrics: TokenMetrics = { inputTokens: 83_170, cacheHitRatio: 95_692 / 99_449, outputTokens: 16_666, ttftSeconds: 3.9, tokensPerSecond: 104.2, model: "Gemini 4 Hydrogen (High)" };
  const payload: Payload = { cwd: "/work/agy-hud", model: { display_name: "Orchestrator (Neon)" }, context_window: { used_percentage: 12 }, agent_state: "idle", plan_tier: "Pro", terminal_width: 120 };
  const cfg = { ...defaultConfig(), color: false, showTokens: true, showTokenSpeed: true };
  const line = (p: Partial<Payload> = {}, m: Partial<TokenMetrics> = {}, c: Partial<typeof cfg> = {}) =>
    render({ ...payload, ...p }, { config: { ...cfg, ...c }, tokenMetrics: { ...metrics, ...m } }).split("\n")[2];
  const rest = "Tokens 100k [in 83k (96% cached) · out 17k] │ TTFT 3.9s │ 104 tok/s";
  assert.equal(line(), `4 Hydrogen High │ ${rest}`);
  assert.equal(line({ model: { id: "gemini-pro-orchestrator-neon", display_name: "" } }), `4 Hydrogen High │ ${rest}`);
  assert.ok(line({}, {}, { color: true }).startsWith("\x1b[34m4 Hydrogen High\x1b[0m │ Tokens 100k "));
  assert.equal(line({}, {}, { showTokens: false }), "4 Hydrogen High │ TTFT 3.9s │ 104 tok/s");
  // Only an Orchestrator hides which model answered; everywhere else the badge above already says it.
  assert.equal(line({ model: { display_name: "Gemini 4 Neon (High)" } }), rest);
  assert.equal(line({}, { model: undefined }), rest);
  assert.equal(line({}, {}, { showModel: false }), rest);
  // It is the first thing a narrow terminal gives up, and on its own it is not a line.
  const labelled = visibleLen(`4 Hydrogen High │ ${rest}`);
  assert.equal(line({ terminal_width: labelled }), `4 Hydrogen High │ ${rest}`);
  assert.equal(line({ terminal_width: labelled - 1 }), rest);
  assert.equal(line({ terminal_width: 60 }), "Tokens 100k (96% hit) │ TTFT 3.9s │ 104 tok/s");
  assert.equal(line({}, { inputTokens: 0, outputTokens: 0, ttftSeconds: undefined, tokensPerSecond: undefined }), undefined);
  for (let w = 1; w <= 130; w++) assert.ok(visibleLen(line({ terminal_width: w })) <= w, `width ${w}`);
});

test("runCli keeps defaults off and tolerates malformed payload types", async () => {
  const convDir = makeStubDb("conv-cli");
  const rows = [{ data: encRow({ inp: 107_000, cache: 317_000, out: 5_000, ttft: [3, 900_000_000], gen: [44, 100_000_000] }) }];
  let sqliteLoads = 0;

  const run = async (cfgObj: Record<string, unknown>, payloadObj: Record<string, unknown>) => {
    const dir = tempDir("agy-hud-cli-");
    const cfgPath = path.join(dir, "cfg.json"), cachePath = path.join(dir, "cache.json");
    fs.writeFileSync(cfgPath, JSON.stringify(cfgObj));
    fs.writeFileSync(cachePath, JSON.stringify({ timestamp: new Date().toISOString(), models: {} }));
    // A background quota refresh would start a real `node quota refresh` against the live agy and
    // write into this temp dir after it is removed; point the spawn at a no-op script instead.
    const noop = path.join(dir, "noop.sh");
    fs.writeFileSync(noop, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const prevCfg = process.env.AGY_HUD_CONFIG, prevCache = process.env.AGY_HUD_QUOTA_CACHE, prevArgv0 = process.argv[0];
    process.env.AGY_HUD_CONFIG = cfgPath;
    process.env.AGY_HUD_QUOTA_CACHE = cachePath;
    process.argv[0] = noop;
    let out = "";
    try {
      const code = await runCli(["statusline"], {
        stdin: Readable.from([JSON.stringify(payloadObj)]),
        stdout: s => { out += s; }, stderr: () => {},
        tokenMetricsConversationsDir: convDir,
        loadSqlite: () => { sqliteLoads += 1; return fakeSqlite(rows); }
      });
      assert.equal(code, 0);
    } finally {
      process.argv[0] = prevArgv0;
      if (prevCfg === undefined) delete process.env.AGY_HUD_CONFIG; else process.env.AGY_HUD_CONFIG = prevCfg;
      if (prevCache === undefined) delete process.env.AGY_HUD_QUOTA_CACHE; else process.env.AGY_HUD_QUOTA_CACHE = prevCache;
    }
    return strip(out).trimEnd();
  };

  const payload = { cwd: "agy-hud", conversation_id: "conv-cli", model: { display_name: "Gemini 4 Neon" }, context_window: { used_percentage: 10 }, agent_state: "idle", terminal_width: 120 };
  assert.equal((await run({ color: false }, payload)).split("\n").length, 2);
  assert.equal(sqliteLoads, 0);

  const on = (await run({ color: false, show_tokens: true, show_token_speed: true }, payload)).split("\n");
  assert.equal(on.length, 3);
  assert.equal(on[2], "Tokens 429k [in 424k (75% cached) · out 5k] │ TTFT 3.9s │ 111 tok/s");
  assert.equal(sqliteLoads, 1);

  const malformed = await run({ color: false, show_tokens: true, show_token_speed: true }, { ...payload, agent_state: 123, conversation_id: { bad: true } });
  assert.equal(malformed.split("\n").length, 2);
});

test("wide_layout merges token metrics onto line 2 when wide and falls back cleanly when narrow", () => {
  const now = new Date("2026-12-24T00:00:00Z");
  const basePayload: Payload = {
    cwd: "/work/agy-hud",
    model: { display_name: "Orchestrator (Neon)" },
    context_window: {
      used_percentage: 47,
      total_input_tokens: 243_000,
      context_window_size: 1_000_000
    },
    quota: {
      "gemini-5h": { remaining_fraction: 0.97, reset_in_seconds: 3 * 3600 + 18 * 60 },
      "gemini-weekly": { remaining_fraction: 0.89, reset_in_seconds: 3 * 86400 + 21 * 3600 }
    },
    agent_state: "idle",
    plan_tier: "Ultra",
    cycle_mode: "auto",
    version: "1.5.30"
  };
  const metrics: TokenMetrics = {
    inputTokens: 151_000,
    cacheHitRatio: 0.99,
    outputTokens: 81_000,
    ttftSeconds: 3.2,
    tokensPerSecond: 198,
    model: "Gemini 4 Hydrogen (High)"
  };
  const cfg = {
    ...defaultConfig(),
    color: false,
    showIcons: false,
    showTokens: true,
    showTokenSpeed: true,
    contextValue: "both",
    showQuotaLabels: true,
    wideLayout: true
  };
  const orch = { planner: "Gemini 4 Neon", executor: "Gemini 4 Hydrogen" };
  const atWidth = (width: number, overrideCfg: Partial<typeof cfg> = {}) =>
    render({ ...basePayload, terminal_width: width }, {
      config: { ...cfg, ...overrideCfg },
      tokenMetrics: metrics,
      orchestrator: orch,
      now
    }).split("\n");

  // 1. Wide terminal merges full token line with Orchestrator role & model onto line 2 -> 2 lines.
  const wide = atWidth(200);
  assert.equal(wide.length, 2);
  assert.match(wide[1], /^Context .*Usage 5h .* \| 7d .* │ ↳ Exec · 4 Hydrogen High │ Tokens 232k \[in 151k \(99% cached\) · out 81k\] │ TTFT 3\.2s │ 198 tok\/s$/);

  // 2. Medium-wide terminal (~165 cols) merges compact token summary onto line 2 while keeping TTFT & speed.
  const med = atWidth(165);
  assert.equal(med.length, 2);
  assert.match(med[1], /^Context .*Usage 5h .* \| 7d .* │ .*Tokens 232k \(99% hit\) │ TTFT 3\.2s │ 198 tok\/s$/);

  // 3. Narrow terminal (115 cols) falls back to 3 lines without dropping bars, quota labels, or TTFT.
  const narrow = atWidth(115);
  assert.equal(narrow.length, 3);
  assert.match(narrow[1], /^Context [█░]{10} 47% \(243k\/1M raw\) │ Usage 5h [█░]{10} 97% \(3h 18m\) \| 7d [█░]{10} 89% \(3d 21h\)$/);
  assert.match(narrow[2], /TTFT 3\.2s │ 198 tok\/s$/);

  // 4. Degraded line 2 (bars dropped at 80 cols) never merges token metrics onto line 2.
  const degraded = atWidth(80);
  assert.equal(degraded.length, 3);
  assert.doesNotMatch(degraded[1], /Tokens|TTFT|tok\/s/);

  // 5. wide_layout false (default) stays 3 lines even at 220 cols.
  const disabled = atWidth(220, { wideLayout: false });
  assert.equal(disabled.length, 3);

  // 6. Width sweep 20..220: no line ever exceeds its terminal_width.
  for (let w = 20; w <= 220; w++) {
    for (const line of atWidth(w)) {
      assert.ok(visibleLen(line) <= w, `width ${w}: "${line}" (${visibleLen(line)})`);
    }
  }
});
