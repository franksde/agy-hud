import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { daemonSocketPath, startStatuslineDaemon } from "../src/daemon";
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

test("daemonSocketPath honours AGY_HUD_DAEMON_SOCKET and defaults beside quota cache", () => {
  assert.equal(daemonSocketPath("/tmp/c/quota_cache.json", { AGY_HUD_DAEMON_SOCKET: "/tmp/x.sock" }), "/tmp/x.sock");
  assert.equal(daemonSocketPath("/tmp/c/quota_cache.json", {}), path.join("/tmp/c", "statusline.sock"));
  assert.equal(daemonSocketPath("", {}), "");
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
  await new Promise<void>((r) => stale.listen(sock, r));
  await new Promise<void>((r) => stale.close(() => r()));
  if (!fs.existsSync(sock)) fs.writeFileSync(sock, "");

  const first = await startStatuslineDaemon({
    socketPath: sock,
    idleMs: 60_000,
    bundlePath: fakeBundle,
    renderRequest: async () => "live\n"
  });
  assert.ok(first);
  assert.equal(await startStatuslineDaemon({ socketPath: sock, idleMs: 60_000, renderRequest: async () => "dup\n" }), null);

  const future = new Date(Date.now() + 5000);
  fs.utimesSync(fakeBundle, future, future);
  assert.equal((await unixRequest(sock, "POST", "/statusline", "{}")).body, "live\n");
  await first.closed;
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
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
