import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { daemonDirectory, startStatuslineDaemon } from "../src/daemon";
import { runCli } from "../src/main";

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "agy-d-"));
}

function unixRequest(
  socketPath: string,
  method: string,
  reqPath: string,
  body?: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ socketPath, method, path: reqPath, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

test("daemon stop looks where the hook puts its sockets", () => {
  assert.equal(daemonDirectory({ HOME: "/tmp" }), "/tmp/.cache/agy-hud/d");
  assert.equal(daemonDirectory({ HOME: "/tmp", XDG_CACHE_HOME: "/c" }), "/c/agy-hud/d");
  assert.equal(daemonDirectory({ HOME: "/tmp", XDG_CACHE_HOME: "relative" }), "/tmp/.cache/agy-hud/d");
});

test("only the hook starts a daemon, so socket names have one source", { skip: process.platform === "win32" }, async () => {
  const previous = process.env.AGY_HUD_DAEMON_SOCKET;
  delete process.env.AGY_HUD_DAEMON_SOCKET;
  let errors = "";
  try {
    assert.equal(await runCli(["daemon"], { stderr: chunk => { errors += chunk; } }), 2);
    assert.match(errors, /AGY_HUD_DAEMON=1/);
  } finally {
    if (previous !== undefined) process.env.AGY_HUD_DAEMON_SOCKET = previous;
  }
});

test("daemon serves POST /statusline over 0600 socket, isolates per-request cwd, and enforces bounds", { skip: process.platform === "win32" }, async () => {
  const dir = makeTempDir();
  const sock = path.join(dir, "s.sock");
  const handle = await startStatuslineDaemon({
    socketPath: sock,
    idleMs: 60_000,
    maxBytes: 64,
    renderRequest: async (raw, cwd) => `ok:${cwd ?? ""}:${raw.trim()}\n`
  });
  assert.ok(handle);
  try {
    assert.equal(fs.statSync(sock).mode & 0o777, 0o600);
    const [r1, r2] = await Promise.all([
      unixRequest(sock, "POST", "/statusline", '{"a":1}', { "X-Agy-Hud-Cwd": "/work/a" }),
      unixRequest(sock, "POST", "/statusline", '{"b":2}', { "X-Agy-Hud-Cwd": "/work/b" })
    ]);
    assert.equal(r1.status, 200);
    assert.equal(r1.body, 'ok:/work/a:{"a":1}\n');
    assert.equal(r2.status, 200);
    assert.equal(r2.body, 'ok:/work/b:{"b":2}\n');

    // Non-ASCII UTF-8 bytes in X-Agy-Hud-Cwd (as sent by curl) are decoded as UTF-8, not latin1.
    const rawUtf8Res = await new Promise<string>((resolve, reject) => {
      const conn = net.createConnection(sock);
      const chunks: Buffer[] = [];
      conn.on("data", (chunk: Buffer) => chunks.push(chunk));
      conn.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      conn.on("error", reject);
      conn.end(Buffer.from(
        "POST /statusline HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n" +
        "X-Agy-Hud-Cwd: /work/中文目录\r\nContent-Length: 2\r\n\r\n{}",
        "utf8"
      ));
    });
    assert.ok(rawUtf8Res.includes("ok:/work/中文目录:{}\n"), rawUtf8Res);

    assert.equal((await unixRequest(sock, "POST", "/statusline", "x".repeat(128))).status, 413);
    assert.equal((await unixRequest(sock, "GET", "/other")).status, 404);
    assert.equal((await unixRequest(sock, "GET", "/statusline")).status, 405);
  } finally {
    await handle.close();
    assert.equal(fs.existsSync(sock), false);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("daemon replaces stale socket, yields to live daemon, and auto-exits on idle or bundle mtime change", { skip: process.platform === "win32" }, async () => {
  const dir = makeTempDir();
  const sock = path.join(dir, "s.sock");
  const fakeBundle = path.join(dir, "agy-hud.js");
  fs.writeFileSync(fakeBundle, "// v1\n");

  const stale = net.createServer();
  const temporary = path.join(dir, "stale");
  await new Promise<void>((r) => stale.listen(temporary, r));
  fs.renameSync(temporary, sock);
  await new Promise<void>((r) => stale.close(() => r()));

  const first = await startStatuslineDaemon({
    socketPath: sock,
    idleMs: 60_000,
    bundlePath: fakeBundle,
    renderRequest: async () => "live\n"
  });
  assert.ok(first);
  fs.mkdirSync(sock + ".start");
  assert.equal(await startStatuslineDaemon({ socketPath: sock, idleMs: 60_000, renderRequest: async () => "dup\n" }), null);
  const leftStartMarker = fs.existsSync(sock + ".start");

  const future = new Date(Date.now() + 5000);
  fs.utimesSync(fakeBundle, future, future);
  assert.equal((await unixRequest(sock, "POST", "/statusline", "{}")).body, "live\n");
  await first.closed;
  assert.equal(leftStartMarker, false);
  assert.equal(fs.existsSync(sock), false);

  const idle = await startStatuslineDaemon({ socketPath: sock, idleMs: 60, renderRequest: async () => "ok\n" });
  assert.ok(idle);
  await idle.closed;
  assert.equal(fs.existsSync(sock), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("closing a draining daemon does not unlink a successor daemon's socket", { skip: process.platform === "win32" }, async () => {
  const dir = makeTempDir();
  const sock = path.join(dir, "s.sock");
  let startedInFlight!: () => void;
  let releaseInFlight!: () => void;
  const inFlightEntered = new Promise<void>((r) => { startedInFlight = r; });
  const inFlightGate = new Promise<void>((r) => { releaseInFlight = r; });

  const first = await startStatuslineDaemon({
    socketPath: sock,
    idleMs: 60_000,
    renderRequest: async () => {
      startedInFlight();
      await inFlightGate;
      return "first\n";
    }
  });
  assert.ok(first);
  let second: Awaited<ReturnType<typeof startStatuslineDaemon>> = null;
  try {
    const pendingReq = unixRequest(sock, "POST", "/statusline", "{}");
    await inFlightEntered;

    const closing = first.close();
    second = await startStatuslineDaemon({
      socketPath: sock,
      idleMs: 60_000,
      renderRequest: async () => "second\n"
    });
    assert.ok(second);

    releaseInFlight();
    assert.equal((await pendingReq).body, "first\n");
    await closing;

    assert.equal(fs.existsSync(sock), true);
    assert.equal((await unixRequest(sock, "POST", "/statusline", "{}")).body, "second\n");
  } finally {
    releaseInFlight();
    await first.close();
    if (second) await second.close();
    assert.equal(fs.existsSync(sock), false);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("runCli daemon serves statusline and exits cleanly on idle", { skip: process.platform === "win32" }, async () => {
  const dir = makeTempDir();
  const sock = path.join(dir, "cli.sock");
  const prev = process.env.AGY_HUD_DAEMON_SOCKET;
  const oldCache = process.env.AGY_HUD_QUOTA_CACHE;
  process.env.AGY_HUD_QUOTA_CACHE = path.join(dir, "file", "quota");
  fs.writeFileSync(path.join(dir, "file"), "");
  process.env.AGY_HUD_DAEMON_SOCKET = sock;
  try {
    const running = runCli(["daemon"], { daemonIdleMs: 120, stdout: () => {}, stderr: () => {} });
    const deadline = Date.now() + 2000;
    while (!fs.existsSync(sock) && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 10));
    }
    const res = await unixRequest(sock, "POST", "/statusline", '{"model":{"display_name":"Test"}}\n');
    assert.equal(res.status, 200);
    assert.match(res.body, /Test/);
    assert.equal(await running, 0);
    assert.equal(fs.existsSync(sock), false);
  } finally {
    if (prev === undefined) delete process.env.AGY_HUD_DAEMON_SOCKET;
    else process.env.AGY_HUD_DAEMON_SOCKET = prev;
    if (oldCache === undefined) delete process.env.AGY_HUD_QUOTA_CACHE;
    else process.env.AGY_HUD_QUOTA_CACHE = oldCache;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a listener that accepts but never responds yields to a single healthy owner", { skip: process.platform === "win32" }, async t => {
  const dir = makeTempDir();
  const sock = path.join(dir, "statusline.sock");
  const stalled = net.createServer(client => client.resume());
  await new Promise<void>(resolve => stalled.listen(sock, resolve));
  const options = { socketPath: sock, renderRequest: async () => "ok" };
  const handles = await Promise.all(Array.from({ length: 6 }, () => startStatuslineDaemon(options)));
  t.after(async () => {
    await Promise.all(handles.map(handle => handle?.close()));
    stalled.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await new Promise(resolve => setTimeout(resolve, 650));
  const live = new Set(handles.filter(Boolean));
  for (const handle of live) void handle!.closed.then(() => live.delete(handle));
  await Promise.resolve();
  assert.equal(live.size, 1);
  assert.equal((await unixRequest(sock, "GET", "/health")).body, "agy-hud");
  assert.equal((await unixRequest(sock, "POST", "/statusline", "{}")).body, "ok");
});

test("daemon stop shuts down the selected socket", { skip: process.platform === "win32" }, async () => {
  const dir = makeTempDir();
  const sock = path.join(dir, "cli.sock");
  const handle = await startStatuslineDaemon({ socketPath: sock, renderRequest: async () => "ok" });
  const previous = process.env.AGY_HUD_DAEMON_SOCKET;
  process.env.AGY_HUD_DAEMON_SOCKET = sock;
  try {
    assert.equal(await runCli(["daemon", "stop"], { stderr: () => {} }), 0);
    assert.equal(fs.existsSync(sock), false);
  } finally {
    if (previous === undefined) delete process.env.AGY_HUD_DAEMON_SOCKET;
    else process.env.AGY_HUD_DAEMON_SOCKET = previous;
    await handle?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
