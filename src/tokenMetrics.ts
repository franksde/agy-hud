import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Payload } from "./statusline";

// The counts describe the current context, never session totals: inputTokens + outputTokens is the
// context after the latest response, and cacheHitRatio the share of the latest prompt read from cache.
export interface TokenMetrics {
  inputTokens: number;
  cacheHitRatio?: number;
  outputTokens: number;
  tokensPerSecond?: number;
  ttftSeconds?: number;
  model?: string;
}

export interface DecodedGenMetadata { inputTokens: number; outputTokens: number; cacheReadTokens: number; ttftSeconds?: number; genDurationSeconds?: number; model?: string; }
export interface SqliteDatabase { prepare(sql: string): { all(...args: unknown[]): unknown[]; run?(...args: unknown[]): unknown }; exec?(sql: string): void; close(): void; }
export interface SqliteModule { DatabaseSync: new (location: string, options?: { readOnly?: boolean }) => SqliteDatabase; }

export interface CollectTokenMetricsOptions {
  includeCounts: boolean;
  includeSpeed: boolean;
  homedir?: string;
  conversationsDir?: string;
  loadSqlite?: () => SqliteModule | null;
}

const safeConversationId = /^[0-9A-Za-z_-]{1,128}$/;
let cachedSqlite: SqliteModule | null | undefined;

// node:sqlite is unflagged from 22.13 / 23.4. Earlier releases need --experimental-sqlite, and
// before 22.12 that build ignores readOnly and opens the CLI's live DB read-write, so the version
// gate, not the module's presence, decides whether it is safe to use.
export function sqliteSupported(version = process.versions.node): boolean {
  const [major, minor] = version.split(".").map(Number);
  return major > 23 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
}

export function defaultLoadSqlite(): SqliteModule | null {
  if (cachedSqlite !== undefined) return cachedSqlite;
  if (!sqliteSupported()) return (cachedSqlite = null);
  const orig = process.emitWarning;
  process.emitWarning = ((w: string | Error, ...rest: unknown[]) => {
    if ((typeof w === "string" ? w : w?.message ?? "").includes("SQLite")) return;
    return (orig as (...a: unknown[]) => void).call(process, w, ...rest);
  }) as typeof process.emitWarning;
  try {
    // Required lazily: the version gate above keeps older Node, where it does not exist, away.
    const mod = require("node:sqlite") as Partial<SqliteModule>;
    cachedSqlite = typeof mod?.DatabaseSync === "function" ? (mod as SqliteModule) : null;
  } catch { cachedSqlite = null; } finally { process.emitWarning = orig; }
  return cachedSqlite;
}

export function resolveConversationDbPath(id: unknown, homedir = os.homedir(), conversationsDir?: string): string | null {
  if (typeof id !== "string" || !safeConversationId.test(id)) return null;
  const dir = conversationsDir || (homedir ? path.join(homedir, ".gemini", "antigravity-cli", "conversations") : "");
  return dir ? path.join(dir, `${id}.db`) : null;
}

export function collectTokenMetrics(payload: Payload | null, opts: CollectTokenMetricsOptions): TokenMetrics | null {
  if (!payload || (!opts.includeCounts && !opts.includeSpeed)) return null;
  const dbPath = resolveConversationDbPath(payload.conversation_id, opts.homedir, opts.conversationsDir);
  if (!dbPath || !isFile(dbPath)) return null;

  let prompt = 0, reply = 0, cacheRead = 0, generated = 0;
  let last: DecodedGenMetadata | null = null, decoded = false, model: string | undefined;
  const speeds = new Map<string, number>();
  try {
    const sqlite = (opts.loadSqlite ?? defaultLoadSqlite)();
    const rows = sqlite && readRows(sqlite, dbPath);
    if (!rows) return null;
    for (const row of rows) {
      const data = typeof row === "object" && row !== null ? (row as Record<string, unknown>).data : null;
      const d = data instanceof Uint8Array ? decodeGenMetadata(data) : null;
      if (!d) continue;
      // Each request resends the whole conversation, so its prompt is the context, not an addition to it.
      const size = d.inputTokens + d.cacheReadTokens;
      if (!Number.isSafeInteger(size)) return null;
      if (size > 0) {
        // A compaction replaces the conversation with a summary; output from before it is gone.
        if (size < prompt / 2) generated = 0;
        generated += d.outputTokens;
        prompt = size;
        reply = d.outputTokens;
        cacheRead = d.cacheReadTokens;
        // Only a row with output, so the name, the counts and the speed below are all from the same one.
        model = d.outputTokens > 0 ? d.model : undefined;
        decoded = true;
        // TTFT and speed come from the latest response with output; some conversations end with an all-zero row.
        if (d.outputTokens > 0) {
          last = d;
          const speed = decodeSpeed(d);
          if (speed !== undefined && d.model !== undefined) speeds.set(d.model, speed);
        }
      }
    }
  } catch { return null; }
  const total = prompt + reply;
  if (!decoded || ![total, generated].every(Number.isSafeInteger)) return null;
  const outputTokens = Math.min(generated, total), inputTokens = total - outputTokens;

  let ttftSeconds: number | undefined, tokensPerSecond: number | undefined;
  if (opts.includeSpeed && last) {
    const ttft = last.ttftSeconds;
    if (ttft !== undefined && ttft > 0 && ttft <= 600) ttftSeconds = ttft;
    // A response too short to time shows the latest speed timed for the same model.
    tokensPerSecond = decodeSpeed(last) ?? (last.model === undefined ? undefined : speeds.get(last.model));
  }
  const hasCounts = opts.includeCounts && total > 0;
  if (!hasCounts && ttftSeconds === undefined && tokensPerSecond === undefined) return null;
  return {
    inputTokens: opts.includeCounts ? inputTokens : 0,
    cacheHitRatio: hasCounts ? cacheRead / prompt : undefined,
    outputTokens: opts.includeCounts ? outputTokens : 0,
    ttftSeconds,
    tokensPerSecond,
    model
  };
}

// Decode speed: output over generation time plus firstChunkSeconds, without the wait for the first
// token or for tools. The first streamed chunk carries about one second of output whose time is not
// in genDurationSeconds, so adding firstChunkSeconds is the standard (tokens - first chunk) / decode-time
// correction without a per-model table. Replies under minTimedSeconds are still too noisy to time.
const firstChunkSeconds = 1;
const minTimedSeconds = 0.5;

function decodeSpeed(d: DecodedGenMetadata): number | undefined {
  const gen = d.genDurationSeconds;
  if (gen === undefined || gen < minTimedSeconds) return undefined;
  const tps = d.outputTokens / (gen + firstChunkSeconds);
  return tps > 0 && tps <= 5000 ? tps : undefined;
}

// A UNC path becomes file://server/share, and SQLite rejects that authority; file:////server/share works.
export function immutableUri(href: string): string {
  return `${href.replace(/^file:\/\/(?=[^/])/, "file:////")}?immutable=1`;
}

// A plain read-only open of a WAL database creates missing -wal/-shm files, so it is used only while
// both exist. agy closes the database about 30 s after a turn (seen on CLI 1.5.20), which moves
// everything into the main file and removes both; `immutable=1` then reads it all and creates nothing.
// It takes no locks, so its rows count only if the main file did not change around the read. The first
// stamp comes before the look for sidecars: agy writes the main file only in a checkpoint, which keeps
// the -wal in place until it is done, so one under way is either seen there or moves the stamp. (A file
// time too coarse to move, as on old Linux kernels or on Windows before the writer closes its handle,
// could hide a write, but only if agy also reopened the database and checkpointed within the read.)
// There is no retry: a plain open then could recreate the sidecars if agy closed again in between. The
// plain open keeps a window of its own, if agy closes between the check and the end of the read: both
// files then stay until the database is next used and closed normally.
function readRows(sqlite: SqliteModule, dbPath: string): unknown[] | null {
  const stamp = () => {
    const { size, mtimeNs, ino } = fs.statSync(dbPath, { bigint: true });
    return [size, mtimeNs, ino].join();
  };
  const before = stamp();
  const live = isFile(`${dbPath}-wal`);
  if (live !== isFile(`${dbPath}-shm`)) return null;
  let db: SqliteDatabase | undefined;
  try {
    db = new sqlite.DatabaseSync(live ? dbPath : immutableUri(pathToFileURL(dbPath).href), { readOnly: true });
    const rows = db.prepare("SELECT data FROM gen_metadata ORDER BY idx").all();
    return live || stamp() === before ? rows : null;
  } finally { try { db?.close(); } catch { /* ignore */ } }
}

// Protobuf wire decoder for agy's `gen_metadata` blobs:
// f1 -> f4 (f2=input, f3=output, f5=cache_read), f11 (Duration TTFT), f12 (Duration gen),
// f21 (model display name).
export function decodeGenMetadata(bytes: Uint8Array): DecodedGenMetadata | null {
  if (bytes.length === 0) return null;
  let inner: Uint8Array | null = null;
  if (!scanProto(bytes, (f, w, _v, s) => { if (f === 1 && w === 2 && s) inner = s; }) || !inner) return null;
  let usage: Uint8Array | null = null, ttft: Uint8Array | null = null, gen: Uint8Array | null = null, name = "";
  if (!scanProto(inner, (f, w, _v, s) => {
    if (w !== 2 || !s) return;
    if (f === 4) usage = s; else if (f === 11) ttft = s; else if (f === 12) gen = s;
    else if (f === 21) name = Buffer.from(s).toString("utf8");
  }) || !usage) return null;
  let inputTokens = 0, outputTokens = 0, cacheReadTokens = 0, valid = true;
  if (!scanProto(usage, (f, w, v) => {
    if (f !== 2 && f !== 3 && f !== 5) return;
    // A count of the wrong wire type or beyond 2^53 rejects the whole row rather than skewing totals.
    const n = w === 0 && v !== undefined ? safeNonNeg(v) : null;
    if (n === null) { valid = false; return; }
    if (f === 2) inputTokens = n; else if (f === 3) outputTokens = n; else cacheReadTokens = n;
  }) || !valid) return null;
  return {
    inputTokens, outputTokens, cacheReadTokens,
    ttftSeconds: ttft ? decodeDuration(ttft) : undefined,
    genDurationSeconds: gen ? decodeDuration(gen) : undefined,
    // It ends up in the terminal, so only short printable ASCII is taken as a name.
    model: /^[\x20-\x7e]{1,64}$/.test(name) ? name : undefined
  };
}

function decodeDuration(bytes: Uint8Array): number | undefined {
  let seconds = 0, nanos = 0, valid = true;
  const ok = scanProto(bytes, (f, w, v) => {
    if (w !== 0 || v === undefined || (f !== 1 && f !== 2)) return;
    const n = safeNonNeg(v);
    if (n === null) { valid = false; return; }
    if (f === 1) seconds = n; else nanos = n;
  });
  return ok && valid && nanos < 1_000_000_000 ? seconds + nanos / 1e9 : undefined;
}

function scanProto(bytes: Uint8Array, onField: (f: number, w: number, v?: bigint, s?: Uint8Array) => void): boolean {
  let off = 0;
  while (off < bytes.length) {
    const key = readVarint(bytes, off);
    if (!key) return false;
    off = key.next;
    const f = Number(key.val >> 3n), w = Number(key.val & 7n);
    if (f <= 0 || !Number.isSafeInteger(f)) return false;
    if (w === 0) {
      const v = readVarint(bytes, off);
      if (!v) return false;
      off = v.next;
      onField(f, 0, v.val);
    } else if (w === 1 || w === 5) {
      const step = w === 1 ? 8 : 4;
      if (off + step > bytes.length) return false;
      off += step;
    } else if (w === 2) {
      const len = readVarint(bytes, off), size = len ? safeNonNeg(len.val) : null;
      if (!len || size === null || len.next + size > bytes.length) return false;
      off = len.next;
      onField(f, 2, undefined, bytes.subarray(off, off + size));
      off += size;
    } else return false;
  }
  return true;
}

function readVarint(bytes: Uint8Array, off: number): { val: bigint; next: number } | null {
  let val = 0n, shift = 0n;
  while (off < bytes.length) {
    const b = bytes[off++];
    if (shift === 63n && b > 1) return null; // more than 64 bits
    val |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return { val, next: off };
    if ((shift += 7n) > 63n) return null;
  }
  return null;
}

function isFile(p: string): boolean {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

const safeNonNeg = (v: bigint): number | null =>
  v >= 0n && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : null;
