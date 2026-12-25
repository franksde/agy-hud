import test, { TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { writeFakeExecutable } from "./fakeExecutable";

const hook = path.resolve("hooks/status-line.sh");
const bundle = path.resolve("dist/agy-hud.js");
const payload = '{"model":{"display_name":"Fixture"}}';

function alive(pid: number) {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

async function until(check: () => boolean) {
  const end = Date.now() + 3000;
  while (!check() && Date.now() < end) await delay(30);
  assert.ok(check());
}

function fixture(t: TestContext, shell: string, startup = "") {
  const home = fs.mkdtempSync("/tmp/ah-");
  const dir = path.join(home, ".cache/agy-hud/d");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const log = path.join(home, "starts");
  fs.writeFileSync(log, "");
  fs.writeFileSync(path.join(home, ".curlrc"), "invalid-option\n");
  const env = {
    HOME: home, PATH: home + ":/usr/bin:/bin", AGY_HUD_DAEMON: "1",
    // A regular file as parent prevents taking the background refresh lock.
    AGY_HUD_QUOTA_CACHE: log + "/quota"
  };
  writeFakeExecutable(home, "node", `
echo "$2 $$" >> "${log}"
${startup}
exec "${process.execPath}" "$@"`);
  const starts = () => fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
  const pids = () => starts().filter(s => s.startsWith("daemon ")).map(s => Number(s.split(" ")[1]));
  const sockets = () => fs.readdirSync(dir).filter(s => s.endsWith(".sock")).map(s => path.join(dir, s));
  t.after(async () => {
    for (const pid of pids().filter(alive)) {
      try { process.kill(pid, "SIGKILL"); } catch { /* already exited */ }
    }
    await until(() => !pids().some(alive));
    const leftovers = fs.readdirSync(dir).filter(name => name.startsWith(".input."));
    fs.rmSync(home, { recursive: true, force: true });
    assert.deepEqual(leftovers, []);
  });
  async function run(input = payload, extra = {}, open = false, split = false, timeout = 2500) {
    const start = performance.now();
    const child = spawn(shell, [hook], { env: { ...env, ...extra }, cwd: home, detached: true });
    let output = "";
    let errors = "";
    child.stdout.on("data", b => output += b);
    child.stderr.on("data", b => errors += b);
    child.stdin.on("error", () => {});
    const timer = setTimeout(() => {
      try { process.kill(-child.pid!, "SIGKILL"); } catch { /* exited */ }
    }, timeout);
    const done = new Promise(resolve => child.on("close", resolve));
    if (split) {
      child.stdin.write('{"nested":{"text":"}"}');
      await delay(65);
      child.stdin.write(',\n"model":');
      await delay(65);
      child.stdin.write(input.slice(9));
    } else if (input) child.stdin.write(input);
    if (!open) child.stdin.end();
    const code = await done;
    clearTimeout(timer);
    const ms = Math.round(performance.now() - start);
    t.diagnostic(shell + " " + ms + "ms " + starts().join(", "));
    assert.equal(code, 0, errors || "hook timed out");
    assert.equal(errors, "");
    return { output, ms, group: child.pid! };
  }
  return { home, dir, env, starts, pids, sockets, run };
}

for (const shell of ["/bin/sh", "/bin/dash"].filter(file => fs.existsSync(file))) {
  test(shell + " resident hook", { concurrency: true }, async t => {
    await Promise.all([
      t.test("warm hook uses at most four programs without timeout, nanosecond date or openssl", async t => {
        const box = fixture(t, shell);
        const log = box.home + "/tools";
        const tools = ["curl", "dd", "sleep", "stat", "mkdir", "rmdir", "rm", "cksum", "awk", "setsid"];
        for (const name of tools) {
          const exe = ["/usr/bin/", "/bin/"].map(dir => dir + name).find(file => fs.existsSync(file));
          if (exe) writeFakeExecutable(box.home, name, `echo ${name} >> "${log}"\nexec "${exe}" "$@"`);
        }
        writeFakeExecutable(box.home, "date", `echo date >> "${log}"\necho 1798202303N`);
        const extra = { PATH: box.home };
        assert.match((await box.run(payload, extra)).output, /Fixture/);
        assert.equal(box.pids().length, 1);
        fs.writeFileSync(log, "");
        assert.match((await box.run(payload, extra)).output, /Fixture/);
        const programs = fs.readFileSync(log, "utf8").trim().split("\n");
        assert.ok(programs.includes("curl") && programs.length <= 4, programs.join(" "));
        assert.equal(box.starts().length, 1);
      }),
      t.test("doctor reports absent daemon prerequisites", t => {
        const box = fixture(t, shell);
        const result = spawnSync(process.execPath, [bundle, "doctor"], {
          env: { ...box.env, PATH: box.home }, encoding: "utf8"
        });
        assert.match(result.stdout, /daemon.*dd/i);
      }),
      t.test("a checksum collision cannot render with another environment", async t => {
        const box = fixture(t, shell);
        writeFakeExecutable(box.home, "cksum", "echo '123 456'");
        const file = box.home + "/config";
        fs.writeFileSync(file, '{"show_model":false}');
        assert.match((await box.run()).output, /Fixture/);
        const other = await box.run(payload, { AGY_HUD_CONFIG: file });
        assert.doesNotMatch(other.output, /Fixture/);
        assert.match((await box.run()).output, /Fixture/);
        assert.equal(box.pids().length, 1);
      }),
      ...["open", "newline", "split", "empty"].map(kind => t.test(kind, async t => {
        const box = fixture(t, shell);
        const input = kind === "empty" ? "" : payload + (kind === "newline" ? "\n" : "");
        const result = await box.run(input, {}, true, kind === "split");
        assert.match(result.output, kind === "empty" ? /^agy-hud\n$/ : /Fixture/);
        assert.ok(result.ms < (kind === "empty" ? 1900 : 950));
      })),
      t.test("failed launch replays split bytes including final newlines", async t => {
        const box = fixture(t, shell, 'if [ "$2" = daemon ]; then exit 1; fi\nexec /bin/cat');
        const result = await box.run(payload + "\n\n", {}, true, true);
        assert.equal(result.output, '{"nested":{"text":"}"},\n"model":{"display_name":"Fixture"}}\n\n');
      }),
      t.test("hung listener is replaced within one budget", async t => {
        const box = fixture(t, shell);
        await box.run();
        const pid = box.pids()[0];
        process.kill(pid, "SIGSTOP");
        const result = await box.run(payload, {}, true, true);
        assert.match(result.output, /Fixture/);
        assert.ok(result.ms < 1950);
        await until(() => box.pids().length === 2);
        process.kill(pid, "SIGCONT");
        await until(() => !alive(pid));
        const calls = box.starts().length;
        assert.match((await box.run()).output, /Fixture/);
        assert.equal(box.starts().length, calls);
      }),
      t.test("oversize and long path bypass startup", async t => {
        const box = fixture(t, shell);
        const large = '{"pad":"' + "a".repeat(262145) + '",' + payload.slice(1);
        const a = await box.run(large, {}, true);
        const b = await box.run(payload, { XDG_CACHE_HOME: box.home + "/界".repeat(40) });
        for (const result of [a, b]) {
          assert.match(result.output, /Fixture/);
          assert.ok(result.ms < 900);
        }
        assert.equal(box.pids().length, 0);
      }),
      t.test("3s cold start survives group kill and becomes warm during cooldown", async t => {
        const box = fixture(t, shell, "/bin/sleep 3");
        const cold = box.run(payload, {}, false, false, 6500);
        await until(() => box.pids().length > 0);
        const next = box.run(payload, {}, false, false, 6500);
        const [a, b] = await Promise.all([cold, next]);
        assert.ok(a.ms < 5100 && b.ms < 4100);
        assert.equal(box.pids().length, 1);
        try { process.kill(-a.group, "SIGKILL"); } catch (error) {
          assert.equal((error as NodeJS.ErrnoException).code, "ESRCH");
        }
        process.kill(box.pids()[0], "SIGHUP");
        await delay(80);
        const warm = await box.run();
        assert.match(warm.output, /Fixture/);
        assert.ok(warm.ms < 800);
        assert.equal(box.pids().length, 1);
      }),
      t.test("different configs and stop all", async t => {
        const box = fixture(t, shell);
        const file = box.home + "/config";
        fs.writeFileSync(file, '{"show_model":false}');
        assert.match((await box.run()).output, /Fixture/);
        assert.doesNotMatch((await box.run(payload, { AGY_HUD_CONFIG: file })).output, /Fixture/);
        assert.equal(box.sockets().length, 2);
        const stop = spawnSync(process.execPath, [bundle, "daemon", "stop"], { env: box.env, timeout: 2000 });
        assert.equal(stop.status, 0, stop.stderr.toString());
        await until(() => !box.pids().some(alive));
        assert.deepEqual(box.sockets(), []);
      }),
      t.test("six simultaneous hooks over a stale socket", async t => {
        const box = fixture(t, shell);
        await box.run();
        process.kill(box.pids()[0], "SIGKILL");
        await until(() => !alive(box.pids()[0]));
        const results = await Promise.all(Array.from({ length: 6 }, () => box.run()));
        for (const r of results) assert.match(r.output, /Fixture/);
        await delay(350);
        assert.equal(box.pids().filter(alive).length, 1);
        assert.equal(box.pids().length, 2);
        const count = box.starts().length;
        await box.run();
        assert.equal(box.starts().length, count);
      }),
      t.test("failed startup cools down", async t => {
        const box = fixture(t, shell, 'if [ "$2" = daemon ]; then exit 2; fi');
        assert.match((await box.run()).output, /Fixture/);
        assert.ok((await box.run()).ms < 800);
        assert.equal(box.pids().length, 1);
      }),
      t.test("HTTP 500 renders directly once", async t => {
        const box = fixture(t, shell);
        await box.run();
        const sock = box.sockets()[0];
        process.kill(box.pids()[0], "SIGKILL");
        await until(() => !alive(box.pids()[0]));
        fs.unlinkSync(sock);
        let calls = 0;
        const server = http.createServer((req, res) => {
          calls++;
          req.resume();
          res.writeHead(500).end("discard");
        });
        await new Promise<void>(resolve => server.listen(sock, resolve));
        t.after(() => { server.close(); });
        const r = await box.run(payload, {}, true, true);
        assert.match(r.output, /Fixture/);
        assert.doesNotMatch(r.output, /discard/);
        assert.ok(r.ms < 900);
        assert.equal(calls, 1);
      })
    ]);
  });
}
