import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { spawn } from "node:child_process";

// Wall-clock limit for one loopback request, from connect to the end of the reply. A socket
// inactivity timeout is not enough: a TLS handshake that stalls is measured at about twice it.
export const loopbackRequestTimeoutMs = 1500;
// Wall-clock limit for each ps or lsof invocation during discovery, even when no caller AbortSignal
// is provided (such as in a background refresh).
export const discoveryCommandTimeoutMs = 1000;
const discoveryMaxBytes = 4 * 1024 * 1024;

export interface LanguageServerInfo {
  pid: string;
  csrfToken: string;
  kind?: string;
}

export interface ProbeRuntime {
  ps(signal?: AbortSignal): Promise<string>;
  lsof(pid: string, signal?: AbortSignal): Promise<string>;
  request(port: number, csrfToken: string, signal?: AbortSignal): Promise<unknown | null>;
  now(): Date;
  writeFile(filePath: string, data: string): void;
  mkdir(dirPath: string): void;
  readFile?(filePath: string): string;
  processIdentity?(pid: string, signal?: AbortSignal): Promise<string | null>;
  processCommand?(pid: string, signal?: AbortSignal): Promise<string>;
  platform?: string;
}

interface ServerHint {
  pid: string;
  port: number;
  identity: string;
  discoveredAt: string;
}

// A listener that answered GetUserStatus with HTTP 401. Antigravity CLI 1.2.x (seen on 1.2.11)
// requires a CSRF token on its agy loopback ports, and the status line is never given it.
export const probeAuthRejected: unique symbol = Symbol("agy-hud.probeAuthRejected");

export interface RefreshResult {
  ok: boolean;
  message: string;
  cachePath?: string;
  summary?: string;
  // Every listener that answered refused the probe as unauthenticated; see probeAuthRejected.
  authRejected?: boolean;
  // Candidates were found, but lsof failed for every one of them (timeout, missing binary, etc.).
  discoveryFailed?: boolean;
}

export function parseLanguageServerInfo(psOutput: string): LanguageServerInfo | null {
  for (const line of psOutput.split(/\r?\n/)) {
    if (!line.includes("language_server") || !line.includes("--csrf_token")) {
      continue;
    }
    const parts = line.trim().split(/\s+/);
    const pid = parts.length > 1 ? parts[1] : "";
    const tokenMatch = line.match(/--csrf_token\s+([a-zA-Z0-9-]+)/);
    if (pid !== "" && /^\d+$/.test(pid) && tokenMatch) {
      return { pid, csrfToken: tokenMatch[1] };
    }
  }
  return null;
}

const agyCommand = /(?:^|\s)(?:\/\S+\/)?agy(?=\s|$)(?:\s+(\S+))?/;

export function parseAgyServerInfos(psOutput: string): LanguageServerInfo[] {
  const infos: LanguageServerInfo[] = [];
  for (const line of psOutput.split(/\r?\n/)) {
    const row = line.match(/^\s*\S+\s+(\d+)\s+(.+)$/);
    if (!row) continue;
    const command = row[2].match(agyCommand);
    if (command && command[1] !== "acp") {
      infos.push({ pid: row[1], csrfToken: "", kind: "agy" });
    }
  }
  return infos;
}

export function parseListeningPorts(lsofOutput: string): number[] {
  const ports = new Set<number>();
  for (const line of lsofOutput.split(/\r?\n/)) {
    if (!line.includes("LISTEN")) {
      continue;
    }
    const match = line.match(/(?:127\.0\.0\.1|localhost|\*|\[::1\]):(\d+)\b/);
    if (match) {
      ports.add(Number(match[1]));
    }
  }
  return [...ports];
}

export function buildQuotaCache(rawResponse: unknown, now: Date): { cache: unknown; summary: string } | null {
  if (!isRecord(rawResponse)) {
    return null;
  }
  const userStatus = asRecord(rawResponse.userStatus);
  const email = typeof userStatus.email === "string" ? maskEmail(userStatus.email) : "masked@email.com";
  const planStatus = asRecord(userStatus.planStatus);
  const planInfo = asRecord(planStatus.planInfo);
  const planName = typeof planInfo.planName === "string" ? planInfo.planName : "Free";
  const cascade = asRecord(userStatus.cascadeModelConfigData);
  const configs = Array.isArray(cascade.clientModelConfigs) ? cascade.clientModelConfigs : [];
  const models: Record<string, { remainingFraction: number; resetTime: string }> = {};

  for (const item of configs) {
    const model = asRecord(item);
    const label = typeof model.label === "string" ? model.label : "";
    const quotaInfo = asRecord(model.quotaInfo);
    if (label === "" || Object.keys(quotaInfo).length === 0) {
      continue;
    }
    const resetTime = typeof quotaInfo.resetTime === "string" ? quotaInfo.resetTime : "";
    const remainingFraction = typeof quotaInfo.remainingFraction === "number" ? quotaInfo.remainingFraction : resetTime === "" ? 1.0 : 0.0;
    models[label] = { remainingFraction, resetTime };
  }
  if (Object.keys(models).length === 0) {
    return null;
  }

  const cache = {
    timestamp: now.toISOString().replace(".000Z", "Z"),
    email,
    plan_name: planName,
    models
  };
  const lines = ["=== QUOTA SUMMARY ===", `Plan: ${planName}`, `Cache Timestamp: ${cache.timestamp}`];
  for (const [model, quota] of Object.entries(models)) {
    const usedPct = Math.trunc((1 - quota.remainingFraction) * 100 + 0.5);
    let line = `- ${model.padEnd(30, " ")} : Usage ${String(usedPct).padStart(3, " ")}%`;
    if (usedPct > 0 && quota.resetTime !== "") {
      line += ` | Reset ${quota.resetTime}`;
    }
    lines.push(line);
  }
  lines.push("=====================");
  return { cache, summary: lines.join("\n") };
}

export async function refreshQuota(
  cachePath: string, runtime: ProbeRuntime = defaultRuntime(), signal?: AbortSignal,
  commit: (save: () => RefreshResult) => RefreshResult = save => save()
): Promise<RefreshResult> {
  const aborted: RefreshResult = { ok: false, message: "Quota refresh aborted." };
  if (signal?.aborted) return aborted;
  // Discovery reads the process list with ps and the listening ports with lsof, neither of which
  // Windows has. From CLI 1.2.2 on the loopback refuses the status line on every platform anyway, so
  // this is reported as that refusal, which routes the refresh to /usage with its pacing and backoff.
  if ((runtime.platform ?? process.platform) === "win32") {
    return {
      ok: false,
      authRejected: true,
      message: "Loopback quota discovery needs ps and lsof, which Windows does not have, so quota comes from agy /usage."
    };
  }
  const hint = await loadServerHint(cachePath, runtime, signal);
  if (signal?.aborted) return aborted;
  if (hint) {
    const raw = await tryRequest(runtime, hint.port, "", signal);
    if (signal?.aborted) return aborted;
    const built = buildQuotaCache(raw, runtime.now());
    if (built) return commit(() => saveQuotaCache(cachePath, built, runtime));
    // This is a disposable discovery hint, never quota or credentials. A concurrent replacement
    // lost here only costs another discovery; it cannot suppress or corrupt the quota refresh.
    saveServerHint(cachePath, null, runtime);
  }
  let psOutput: string;
  try {
    psOutput = await runtime.ps(signal);
  } catch (error) {
    if (signal?.aborted) return aborted;
    return { ok: false, message: `Could not list running processes: ${error instanceof Error ? error.message : String(error)}` };
  }
  if (signal?.aborted) return aborted;
  const languageServer = parseLanguageServerInfo(psOutput);
  const candidates = [...parseAgyServerInfos(psOutput), ...(languageServer ? [languageServer] : [])];
  if (candidates.length === 0) {
    return { ok: false, message: "No running language_server or agy quota server found." };
  }

  let sawPort = false;
  let sawLsofSuccess = false;
  let sawResponse = false;
  let sawAuthRejection = false;
  for (const info of candidates) {
    if (signal?.aborted) return aborted;
    // Identity is required only for hint reuse. If targeted inspection fails, full discovery
    // must remain available; the optional optimization must never disable quota refreshes.
    const identity = info.kind === "agy" ? await processIdentity(runtime, info.pid, signal) : null;
    if (signal?.aborted) return aborted;
    let ports: number[];
    try {
      ports = parseListeningPorts(await runtime.lsof(info.pid, signal));
    } catch {
      if (signal?.aborted) return aborted;
      continue;
    }
    if (signal?.aborted) return aborted;
    sawLsofSuccess = true;
    if (ports.length > 0) {
      sawPort = true;
    }
    for (const port of ports) {
      if (signal?.aborted) return aborted;
      const rawResponse = await tryRequest(runtime, port, info.csrfToken, signal);
      if (signal?.aborted) return aborted;
      if (rawResponse === probeAuthRejected) {
        sawAuthRejection = true;
        continue;
      }
      if (rawResponse) sawResponse = true;
      const built = buildQuotaCache(rawResponse, runtime.now());
      if (built) {
        return commit(() => {
          const result = saveQuotaCache(cachePath, built, runtime);
          if (identity) {
            saveServerHint(cachePath, { pid: info.pid, port, identity, discoveredAt: runtime.now().toISOString() }, runtime);
          }
          return result;
        });
      }
    }
  }
  if (!sawPort) {
    if (!sawLsofSuccess) {
      return {
        ok: false,
        discoveryFailed: true,
        message: "Could not inspect listening ports with lsof; falling back to agy /usage."
      };
    }
    return { ok: false, message: "No listening ports found on quota server." };
  }
  if (!sawResponse && sawAuthRejection) {
    return {
      ok: false,
      authRejected: true,
      message: "The quota server rejected GetUserStatus as unauthenticated (missing CSRF token). " +
        "Newer Antigravity CLI releases require a token the status line does not receive, " +
        "so the HUD shows the quota from the status-line payload only."
    };
  }
  if (!sawResponse) {
    return { ok: false, message: "Failed to query GetUserStatus from all identified ports." };
  }
  return { ok: false, message: "GetUserStatus returned malformed quota data." };
}

function saveQuotaCache(cachePath: string, built: NonNullable<ReturnType<typeof buildQuotaCache>>, runtime: ProbeRuntime): RefreshResult {
  runtime.mkdir(path.dirname(cachePath));
  runtime.writeFile(cachePath, `${JSON.stringify(built.cache, null, 2)}\n`);
  return {
    ok: true,
    message: `Successfully cached processed quota data to ${cachePath}`,
    cachePath,
    summary: built.summary
  };
}

async function loadServerHint(cachePath: string, runtime: ProbeRuntime, signal?: AbortSignal): Promise<ServerHint | null> {
  try {
    const raw = runtime.readFile?.(`${cachePath}.server.json`);
    if (!raw || raw.length > 4096) return null;
    const hint = JSON.parse(raw) as ServerHint | null;
    if (!hint || typeof hint.pid !== "string" || !/^[1-9]\d{0,9}$/.test(hint.pid) || Number(hint.pid) > 2147483647 ||
      !Number.isInteger(hint.port) || hint.port < 1 || hint.port > 65535 ||
      typeof hint.identity !== "string" || hint.identity === "" || typeof hint.discoveredAt !== "string") return null;
    const age = runtime.now().getTime() - Date.parse(hint.discoveredAt);
    if (!Number.isFinite(age) || age < 0 || age >= 5 * 60 * 1000) return null;
    if (await processIdentity(runtime, hint.pid, signal) !== hint.identity) return null;
    if (signal?.aborted) return null;
    const command = (await runtime.processCommand?.(hint.pid, signal))?.trim().match(agyCommand);
    return command?.index === 0 && command[1] !== "acp" ? hint : null;
  } catch {
    return null;
  }
}

async function processIdentity(runtime: ProbeRuntime, pid: string, signal?: AbortSignal): Promise<string | null> {
  try {
    return (await runtime.processIdentity?.(pid, signal)) || null;
  } catch {
    return null;
  }
}

function saveServerHint(cachePath: string, hint: ServerHint | null, runtime: ProbeRuntime): void {
  try {
    runtime.writeFile(`${cachePath}.server.json`, `${JSON.stringify(hint)}\n`);
  } catch {
    // A missing, truncated or unwritable hint only disables this optimization.
  }
}

async function tryRequest(runtime: ProbeRuntime, port: number, csrfToken: string, signal?: AbortSignal): Promise<unknown | null> {
  try {
    return await runtime.request(port, csrfToken, signal);
  } catch {
    return null;
  }
}

function runDiscoveryCommand(
  file: string,
  args: string[],
  options: { timeoutMs?: number; env?: NodeJS.ProcessEnv; signal?: AbortSignal; acceptNonZeroExit?: boolean } = {}
): Promise<string> {
  const { timeoutMs = discoveryCommandTimeoutMs, env, signal, acceptNonZeroExit = false } = options;
  if (signal?.aborted) {
    return Promise.reject(new Error(`${file} aborted`));
  }
  return new Promise((resolve, reject) => {
    const detached = process.platform !== "win32";
    const child = spawn(file, args, {
      env,
      stdio: ["ignore", "pipe", "ignore"],
      detached,
      windowsHide: true
    });
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;

    const killChild = () => {
      if (child.pid === undefined) return;
      if (detached) {
        try {
          process.kill(-child.pid, "SIGKILL");
          return;
        } catch {
          // Fall back to direct kill if the process group is gone or unavailable.
        }
      }
      try {
        child.kill("SIGKILL");
      } catch {
        // Already exited.
      }
    };

    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      killChild();
      child.stdout?.destroy();
      if (child.pid !== undefined) {
        child.unref();
      }
      reject(error);
    };

    const onAbort = () => {
      fail(new Error(`${file} aborted`));
    };

    const timer = setTimeout(() => {
      fail(new Error(`${file} timed out after ${timeoutMs} ms`));
    }, timeoutMs);

    signal?.addEventListener("abort", onAbort, { once: true });

    child.stdout?.on("data", (chunk: Buffer) => {
      if (settled) return;
      if (size + chunk.length > discoveryMaxBytes) {
        fail(new Error(`${file} output exceeded ${discoveryMaxBytes} bytes`));
        return;
      }
      chunks.push(chunk);
      size += chunk.length;
    });

    child.on("error", error => {
      fail(error instanceof Error ? error : new Error(String(error)));
    });

    child.on("close", (code, sig) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (sig === null && (code === 0 || (acceptNonZeroExit && code !== null))) {
        resolve(Buffer.concat(chunks).toString("utf8"));
      } else {
        reject(new Error(`${file} failed (${sig ? `signal ${sig}` : `exit ${code}`})`));
      }
    });
  });
}

function defaultRuntime(): ProbeRuntime {
  return {
    ps: signal => runDiscoveryCommand("ps", ["auxww"], { signal }),
    // lsof exits 1 both when a process has no matching TCP sockets and when a pid disappears.
    // Treat any normal exit as a completed lookup (parsing stdout, empty = no ports), and only
    // classify timeouts, aborts, spawn errors (e.g. ENOENT), or signal kills as discovery failures.
    lsof: (pid: string, signal?: AbortSignal) =>
      runDiscoveryCommand("lsof", ["-nP", "-iTCP", "-a", "-p", pid], { signal, acceptNonZeroExit: true }),
    request: queryLanguageServer,
    now: () => new Date(),
    readFile: filePath => fs.readFileSync(filePath, "utf8"),
    processIdentity: async (pid, signal) => {
      const identity = (await runDiscoveryCommand("ps", ["-p", pid, "-o", "lstart=", "-o", "comm="], {
        env: { ...process.env, LC_ALL: "C" },
        signal
      })).trim();
      const match = identity.match(/^\w{3}\s+\w{3}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\s+\d{4}\s+(.+)$/);
      return match && path.basename(match[1]) === "agy" ? identity : null;
    },
    processCommand: (pid, signal) => runDiscoveryCommand("ps", ["-ww", "-p", pid, "-o", "args="], { signal }),
    // The cache carries a masked email, plan name, and per-model quota, so keep it private instead
    // of leaving it world-readable under the default umask.
    writeFile: (filePath: string, data: string) =>
      fs.writeFileSync(filePath, data, { encoding: "utf8", mode: 0o600 }),
    mkdir: (dirPath: string) => fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 })
  };
}

export async function queryLanguageServer(
  port: number,
  csrfToken: string,
  signal?: AbortSignal,
  timeoutMs = loopbackRequestTimeoutMs
): Promise<unknown | null> {
  if (signal?.aborted) return null;
  const endpoint = `/exa.language_server_pb.LanguageServerService/GetUserStatus`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Connect-Protocol-Version": "1"
  };
  if (csrfToken !== "") {
    headers["X-Codeium-Csrf-Token"] = csrfToken;
  }
  const httpsResult = await requestJson(https, {
    protocol: "https:",
    hostname: "127.0.0.1",
    port,
    path: endpoint,
    method: "POST",
    headers,
    rejectUnauthorized: false,
    signal
  }, timeoutMs);
  if (signal?.aborted) return null;
  if (httpsResult !== null) {
    return httpsResult;
  }
  return requestJson(http, {
    protocol: "http:",
    hostname: "127.0.0.1",
    port,
    path: endpoint,
    method: "POST",
    headers,
    signal
  }, timeoutMs);
}

function requestJson(
  mod: typeof http | typeof https,
  options: http.RequestOptions & { rejectUnauthorized?: boolean },
  timeoutMs: number
): Promise<unknown | null> {
  return new Promise(outerResolve => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const resolve = (value: unknown | null) => {
      clearTimeout(timer);
      outerResolve(value);
    };
    const req = mod.request(options, res => {
      const chunks: Buffer[] = [];
      // A reply cut off mid-body ends the request without "end" or a request "error"; settle it here
      // so the timer does not keep a finished process alive.
      res.on("close", () => {
        if (!res.complete) resolve(null);
      });
      res.on("error", () => resolve(null));
      res.on("data", chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      res.on("end", () => {
        if (res.statusCode === 401) {
          resolve(probeAuthRejected);
          return;
        }
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          resolve(null);
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        } catch {
          resolve(null);
        }
      });
    });
    timer = setTimeout(() => {
      req.destroy();
      resolve(null);
    }, timeoutMs);
    req.on("error", () => resolve(null));
    req.write("{}");
    req.end();
  });
}

function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at < 0) {
    return "masked@email.com";
  }
  return `${email.slice(0, 3)}***${email.slice(at)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}
