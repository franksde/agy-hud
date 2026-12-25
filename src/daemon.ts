import fs from "node:fs";
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";

export const defaultDaemonIdleMs = 30 * 60 * 1000;
const maxPayloadBytes = 256 * 1024;

export interface DaemonOptions {
  socketPath: string;
  renderRequest: (raw: string, cwd?: string) => Promise<string>;
  idleMs?: number;
  maxBytes?: number;
  bundlePath?: string;
  environmentKey?: string;
}

export interface DaemonHandle {
  socketPath: string;
  close: () => Promise<void>;
  closed: Promise<void>;
}

export function daemonSocketPath(
  quotaCachePath: string,
  env: Record<string, string | undefined> = process.env
): string {
  const explicit = env.AGY_HUD_DAEMON_SOCKET?.trim();
  if (explicit) return explicit;
  if (!quotaCachePath) return "";
  const base = env.XDG_CACHE_HOME && path.isAbsolute(env.XDG_CACHE_HOME)
    ? env.XDG_CACHE_HOME : path.join(env.HOME ?? "", ".cache");
  const id = createHash("sha256").update(daemonEnvironmentKey(env)).digest("hex").slice(0, 16);
  return path.join(base, "agy-hud", "d", id + ".sock");
}

// Manual starts publish the same lookup key as the hook. A checksum is only a
// filename hint. Verify the full key on every request before rendering.
export function daemonEnvironmentKey(env: NodeJS.ProcessEnv): string {
  const paths = [path.dirname(__dirname), env.HOME, env.XDG_CONFIG_HOME, env.XDG_CACHE_HOME,
    env.AGY_HUD_CONFIG, env.AGY_HUD_QUOTA_CACHE, env.AGY_HUD_TITLES_DIR];
  const relative = paths.some(value => value && !path.isAbsolute(value));
  return [...paths, env.TZ, env.LANG, env.LC_ALL, env.LC_CTYPE, env.LC_TIME,
    relative ? env.PWD : "", ""].join("|");
}

function control(socketPath: string, action: "health" | "stop"): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.request({
      socketPath, method: action === "health" ? "GET" : "POST", path: "/" + action, agent: false
    });
    const timer = setTimeout(() => finish(false), 300);
    function finish(ok: boolean) {
      clearTimeout(timer);
      req.destroy();
      resolve(ok);
    }
    req.once("error", () => finish(false));
    req.once("response", res => {
      let body = "";
      res.on("data", chunk => {
        body += chunk;
        if (body.length > 7) finish(false);
      });
      res.once("error", () => finish(false));
      res.once("end", () => finish(res.statusCode === 200 && body === "agy-hud"));
    });
    req.end();
  });
}

function privateDirectory(dir: string): boolean {
  const info = fs.lstatSync(dir);
  return info.isDirectory() && info.uid === process.getuid?.() && (info.mode & 0o777) === 0o700;
}

export async function stopDaemons(cachePath: string): Promise<void> {
  const explicit = process.env.AGY_HUD_DAEMON_SOCKET;
  const socket = daemonSocketPath(cachePath);
  if (!socket || process.platform === "win32") throw new Error("Unix socket required");
  const dir = path.dirname(socket);
  if (!fs.existsSync(dir)) return;
  if (!privateDirectory(dir)) throw new Error("Expected a private daemon directory");
  const sockets = explicit ? [socket] : fs.readdirSync(dir)
    .filter(name => /^(?:[0-9]{1,10}|[a-f0-9]{16})\.sock$/.test(name))
    .map(name => path.join(dir, name));
  const results = await Promise.all(sockets.map(async file => {
    const info = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!info?.isSocket() || info.uid !== process.getuid?.()) return true;
    return await control(file, "health") && await control(file, "stop");
  }));
  if (results.includes(false)) throw new Error("Some daemon sockets did not respond");
}

function readBody(req: http.IncomingMessage, limit: number): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        req.removeAllListeners("data");
        req.resume();
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => { if (size <= limit) resolve(Buffer.concat(chunks).toString("utf8")); });
    req.on("error", reject);
  });
}

function mtimeMs(filePath?: string): number | null {
  if (!filePath) return null;
  try { return fs.statSync(filePath).mtimeMs; } catch { return null; }
}

// User-private HTTP-over-Unix-socket daemon keeping Node/V8 warm across status-line redraws.
// Returns null if another live daemon already owns the socket.
export async function startStatuslineDaemon(opts: DaemonOptions): Promise<DaemonHandle | null> {
  if (process.platform === "win32") {
    throw new Error("agy-hud daemon requires POSIX Unix domain sockets and is not supported on Windows.");
  }
  const { socketPath } = opts;
  if (!socketPath) throw new Error("Could not determine a socket path for agy-hud daemon.");

  const idleMs = opts.idleMs ?? defaultDaemonIdleMs;
  const limit = opts.maxBytes ?? maxPayloadBytes;
  const initialMtime = mtimeMs(opts.bundlePath);

  const dir = path.dirname(socketPath);
  const temporary = path.join(dir, "." + randomBytes(6).toString("hex"));
  if (Math.max(Buffer.byteLength(temporary), Buffer.byteLength(socketPath)) > 103) {
    throw new Error("Socket path too long");
  }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!privateDirectory(dir)) throw new Error("Expected a private daemon directory");
  const previous = fs.lstatSync(socketPath, { throwIfNoEntry: false });
  if (previous && !previous.isSocket()) throw new Error("Expected a socket");
  const finishLaunch = () => {
    try { fs.rmdirSync(socketPath + ".start"); } catch { /* manual or concurrent start */ }
  };
  if (previous && await control(socketPath, "health")) {
    finishLaunch();
    return null;
  }
  let inode: number;
  let monitor: NodeJS.Timeout;
  const ownsSocket = () => fs.lstatSync(socketPath, { throwIfNoEntry: false })?.ino === inode;

  let idleTimer: NodeJS.Timeout | undefined;
  let closing = false;
  let resolveClosed!: () => void;
  const closed = new Promise<void>((r) => { resolveClosed = r; });

  const close = (): Promise<void> => {
    if (closing) return closed;
    closing = true;
    if (idleTimer) clearTimeout(idleTimer);
    clearInterval(monitor);
    // Node automatically unlinks its original listen path, hence the unique bind name.
    try {
      if (ownsSocket()) {
        if (opts.environmentKey) fs.rmSync(socketPath + ".key", { force: true });
        fs.unlinkSync(socketPath);
      }
    } catch { /* stale socket on next start */ }
    server.close(() => resolveClosed());
    server.closeIdleConnections?.();
    return closed;
  };

  const bumpIdle = () => {
    if (closing) return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { void close(); }, idleMs);
  };

  const server = http.createServer((req, res) => {
    if (req.url === "/health" && req.method === "GET") {
      res.end("agy-hud");
      return;
    }
    if (req.url === "/stop" && req.method === "POST") {
      res.end("agy-hud");
      void close();
      return;
    }
    bumpIdle();
    if (req.url !== "/statusline") { res.statusCode = 404; res.end(); return; }
    if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }
    const key = req.headers["x-agy-hud-key"];
    if (typeof key === "string" && Buffer.from(key, "latin1").toString("utf8") !== opts.environmentKey) {
      res.writeHead(409).end();
      return;
    }

    const cwdHeader = typeof req.headers["x-agy-hud-cwd"] === "string"
      ? Buffer.from(req.headers["x-agy-hud-cwd"], "latin1").toString("utf8").trim() || undefined
      : undefined;

    readBody(req, limit)
      .then(async (raw) => {
        if (raw === null) { res.statusCode = 413; res.end(); return; }
        if (key) {
          try { JSON.parse(raw); } catch { res.writeHead(422).end(); return; }
        }
        const out = await opts.renderRequest(raw, cwdHeader);
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(out);
        if (initialMtime !== null && mtimeMs(opts.bundlePath) !== initialMtime) {
          void close();
        }
      })
      .catch(() => { if (!res.headersSent) res.statusCode = 500; res.end(); });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(temporary, () => {
      server.removeListener("error", reject);
      resolve();
    });
  });
  try {
    fs.chmodSync(temporary, 0o600);
    inode = fs.lstatSync(temporary).ino;
    if (fs.lstatSync(socketPath, { throwIfNoEntry: false })?.ino !== previous?.ino) {
      server.close();
      return null;
    }
    fs.renameSync(temporary, socketPath);
    if (opts.environmentKey) {
      fs.writeFileSync(temporary + ".key", opts.environmentKey + "\n", { mode: 0o600, flag: "wx" });
      fs.renameSync(temporary + ".key", socketPath + ".key");
    }
    finishLaunch();
  } catch (error) {
    server.close();
    throw error;
  }
  monitor = setInterval(() => {
    try {
      if (ownsSocket() && mtimeMs(opts.bundlePath) === initialMtime) return;
    } catch { /* directory no longer accessible */ }
    void close();
  }, 500);
  bumpIdle();
  return { socketPath, close, closed };
}
