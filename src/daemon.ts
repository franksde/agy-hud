import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";

export const defaultDaemonIdleMs = 30 * 60 * 1000;
const maxPayloadBytes = 256 * 1024;

export interface DaemonOptions {
  socketPath: string;
  renderRequest: (raw: string, cwd?: string) => Promise<string>;
  idleMs?: number;
  maxBytes?: number;
  bundlePath?: string;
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
  return quotaCachePath ? path.join(path.dirname(quotaCachePath), "statusline.sock") : "";
}

function probeLiveSocket(socketPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const conn = net.createConnection(socketPath);
    const done = (alive: boolean) => { conn.destroy(); resolve(alive); };
    conn.setTimeout(300, () => done(false));
    conn.once("connect", () => done(true));
    conn.once("error", () => done(false));
  });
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

  fs.mkdirSync(path.dirname(socketPath), { recursive: true, mode: 0o700 });
  if (fs.existsSync(socketPath)) {
    if (await probeLiveSocket(socketPath)) return null;
    try { fs.unlinkSync(socketPath); } catch { /* ignore race */ }
  }

  let idleTimer: NodeJS.Timeout | undefined;
  let closing = false;
  let resolveClosed!: () => void;
  const closed = new Promise<void>((r) => { resolveClosed = r; });

  const close = (): Promise<void> => {
    if (closing) return closed;
    closing = true;
    if (idleTimer) clearTimeout(idleTimer);
    // Node unlinks the socket itself when closing; unlinking here could remove a successor's socket.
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
    bumpIdle();
    if (req.url !== "/statusline") { res.statusCode = 404; res.end(); return; }
    if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }

    const cwdHeader = typeof req.headers["x-agy-hud-cwd"] === "string"
      ? Buffer.from(req.headers["x-agy-hud-cwd"], "latin1").toString("utf8").trim() || undefined
      : undefined;

    readBody(req, limit)
      .then(async (raw) => {
        if (raw === null) { res.statusCode = 413; res.end(); return; }
        const out = await opts.renderRequest(raw, cwdHeader);
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(out);
        if (initialMtime !== null && mtimeMs(opts.bundlePath) !== initialMtime) {
          void close();
        }
      })
      .catch(() => { if (!res.headersSent) res.statusCode = 500; res.end(); });
  });

  const started = await new Promise<boolean>((resolve, reject) => {
    const onError = (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE") resolve(false);
      else reject(err);
    };
    server.once("error", onError);
    server.listen(socketPath, () => {
      server.removeListener("error", onError);
      try { fs.chmodSync(socketPath, 0o600); } catch { /* best effort inside 0700 dir */ }
      bumpIdle();
      resolve(true);
    });
  });

  return started ? { socketPath, close, closed } : null;
}
