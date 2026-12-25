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
  async function run(input = payload, extra = {}, open = false, split = false, timeout = 2500, cwd = home, script = hook) {
    const start = performance.now();
    const child = spawn(shell, [script], { env: { ...env, ...extra }, cwd, detached: true });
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
  test(shell + " resident hook", { concurrency: 3 }, async t => {
    await Promise.all([
      ...["ps", "lsof"].map(slow => t.test("two idle redraws with stalled " + slow, async t => {
        const box = fixture(t, shell);
        const cache = box.home + "/quota";
        const preload = box.home + "/background.cjs";
        const probes = box.home + "/probes";
        fs.writeFileSync(probes, "");
        // Observe the actual detached child before it could run discovery or contact agy.
        fs.writeFileSync(preload, `
if (process.argv[2] === "quota") {
  require("node:fs").appendFileSync("${probes}", process.argv.slice(2, 4).join(" ") + " " + process.argv.includes("--background") + "\\n");
  process.exit(0);
}`);
        writeFakeExecutable(box.home, "agy", "exit 1");
        writeFakeExecutable(box.home, "ps", `
[ "$1" = auxww ] || exit 1
echo ps >> "${probes}"
${slow === "ps" ? "/bin/sleep 0.6" : ""}
for pid in 91001 91002 91003 91004 91005; do echo "user $pid 0.0 /opt/bin/agy"; done`);
        writeFakeExecutable(box.home, "lsof", `echo lsof >> "${probes}"\n/bin/sleep 2`);
        const env = { AGY_HUD_QUOTA_CACHE: cache, NODE_OPTIONS: "--require=" + preload };
        fs.writeFileSync(cache, JSON.stringify({
          timestamp: new Date().toISOString(), models: { Fixture: { remainingFraction: 0.8 } }
        }));
        fs.writeFileSync(cache + ".lock", "setup");
        await box.run('{"agent_state":"working","model":{"display_name":"Fixture"}}', env);
        fs.unlinkSync(cache + ".lock");
        const state = cache + ".statusline.json";
        assert.equal(JSON.parse(fs.readFileSync(state, "utf8")).agentState, "working");
        fs.writeFileSync(state, JSON.stringify({ agentState: "working" }));
        const started = performance.now();
        const results = await Promise.all(["1.6.3", "1.6.4"].map(version =>
          box.run(JSON.stringify({ version, agent_state: "idle", model: { display_name: "Fixture" } }), env)));
        const elapsed = performance.now() - started;
        await until(() => fs.readFileSync(probes, "utf8").includes("quota refresh true"));
        const calls = fs.readFileSync(probes, "utf8").trim().split("\n");
        t.diagnostic(`${slow}: ${Math.round(elapsed)} ms, ${calls.join(", ")}`);
        for (const result of results) assert.match(result.output, /Fixture/);
        // On a loaded machine one redraw can record "idle" before the other reads the state.
        assert.ok([1, 2].includes(calls.filter(call => call === slow).length));
        assert.equal(calls.filter(call => call === "quota refresh true").length, 1);
        assert.equal(box.starts().length, 1, box.starts().join(", "));
        assert.ok(elapsed < 1000, "two concurrent redraws exceeded the shared wall-clock bound");
      })),
      t.test("slow renderer with a responsive health endpoint avoids relaunch", async t => {
        const box = fixture(t, shell);
        await box.run();
        const sock = box.sockets()[0];
        process.kill(box.pids()[0], "SIGKILL");
        await until(() => !alive(box.pids()[0]));
        fs.unlinkSync(sock);
        const server = http.createServer((req, res) => {
          req.resume();
          if (req.url === "/health") res.end("agy-hud");
          else setTimeout(() => res.end("late"), 600);
        });
        await new Promise<void>(resolve => server.listen(sock, resolve));
        t.after(() => { server.close(); });
        assert.match((await box.run()).output, /Fixture/);
        assert.equal(box.pids().length, 1);
        assert.equal(fs.existsSync(sock + ".start"), false);
      }),
    ]);
    // Keep the paired idle measurements independent of the six-way startup stress below.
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
      t.test("relative payload paths resolve in the session's own directory", async t => {
        const box = fixture(t, shell);
        const input = '{"cwd":"repo","model":{"display_name":"Fixture"}}';
        for (const name of ["one", "two", "two\u00a0"]) {
          const cwd = path.join(box.home, name);
          fs.mkdirSync(path.join(cwd, "repo/.git"), { recursive: true });
          fs.writeFileSync(path.join(cwd, "repo/.git/HEAD"), `ref: refs/heads/from-${name.replace("\u00a0", "-nbsp")}\n`);
          assert.match((await box.run(input, {}, false, false, 2500, cwd)).output, new RegExp("from-" + name.replace("\u00a0", "-nbsp") + "\\b(?!-)"));
        }
        assert.equal(box.pids().length, 1);
      }),
      t.test("a background refresh uses the PATH of the session that asked for it", async t => {
        const box = fixture(t, shell);
        const seen = box.home + "/seen";
        const preload = box.home + "/path.cjs";
        fs.writeFileSync(preload, `
if (process.argv[2] === "quota") {
  require("node:fs").writeFileSync("${seen}", process.env.PATH);
  process.exit(0);
}`);
        const cache = box.home + "/quota";
        const env = { AGY_HUD_QUOTA_CACHE: cache, NODE_OPTIONS: "--require=" + preload };
        fs.writeFileSync(cache + ".lock", "setup");
        await box.run(payload, env);
        fs.unlinkSync(cache + ".lock");
        const own = box.env.PATH + ":/会话" + ":/filler".repeat(3000);
        await box.run(payload, { ...env, PATH: own });
        await until(() => fs.existsSync(seen) && fs.readFileSync(seen, "utf8") !== "");
        assert.equal(fs.readFileSync(seen, "utf8"), own);
        assert.equal(box.pids().length, 1);
      }),
      t.test("setup before the first read counts toward the budget", async t => {
        const box = fixture(t, shell);
        const reached = box.home + "/reached";
        writeFakeExecutable(box.home, "cksum", "/bin/sleep 0.8\necho '123 456'");
        writeFakeExecutable(box.home, "node", `/bin/date +%s >/dev/null; : > "${reached}"; echo agy-hud`);
        const started = performance.now();
        const running = box.run("", {}, true);
        await until(() => fs.existsSync(reached));
        const ms = performance.now() - started;
        await running;
        assert.ok(ms < 1500, Math.round(ms) + "ms before direct Node");
      }),
      t.test("a timer signal between the check and the wait does not leave the hook waiting", async t => {
        const box = fixture(t, shell);
        writeFakeExecutable(box.home, "node", "echo agy-hud");
        // Too narrow to hit by timing, so a copy of the hook raises the signal exactly there. Its own
        // timer is pushed out, or its signal would end the wait and hide the problem.
        const source = fs.readFileSync(hook, "utf8");
        const wait = '    if ! wait "$dm_reader"';
        assert.equal(source.split(wait).length, 2);
        assert.equal(source.split("(sleep 1;").length, 2);
        const copy = path.join(box.home, "plugin/hooks/status-line.sh");
        fs.mkdirSync(path.dirname(copy), { recursive: true });
        fs.writeFileSync(copy, source.replace("(sleep 1;", "(sleep 9;").replace(wait, () => '    kill -USR1 "$$"\n' + wait));
        for (let round = 0; round < 5; round++) {
          const result = await box.run("", {}, true, false, 2500, box.home, copy);
          assert.equal(result.output, "agy-hud\n");
        }
      }),
      t.test("a renderer still starting survives a kill of the hook's group", async t => {
        const box = fixture(t, shell, "/bin/sleep 0.7");
        const child = spawn(shell, [hook], {
          env: box.env, cwd: box.home, detached: true, stdio: ["pipe", "ignore", "ignore"]
        });
        const closed = new Promise(resolve => child.on("close", resolve));
        child.stdin.on("error", () => {});
        child.stdin.end(payload);
        await until(() => box.pids().length > 0);
        assert.equal(child.exitCode, null);
        assert.deepEqual(box.sockets(), []);
        process.kill(-child.pid!, "SIGKILL");
        await closed;
        await until(() => box.sockets().length === 1);
        assert.ok(alive(box.pids()[0]));
        // A hard kill cannot clean up. SECURITY.md documents the file it leaves.
        for (const name of fs.readdirSync(box.dir)) {
          if (name.startsWith(".input.")) fs.unlinkSync(path.join(box.dir, name));
        }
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
        const socket = box.sockets()[0];
        const original = fs.statSync(socket).ino;
        process.kill(pid, "SIGSTOP");
        const result = await box.run(payload, {}, true, true);
        assert.match(result.output, /Fixture/);
        assert.ok(result.ms < 1950);
        // The replacement may still be starting after the hook falls back. Keep
        // the old server stopped through its health check and socket publication.
        await until(() => fs.statSync(socket).ino !== original);
        assert.equal(box.pids().length, 2);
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
      t.test("Bun gets its own renderer and also runs the direct path", async t => {
        const box = fixture(t, shell);
        // CI has no Bun: this stand-in checks the config argument and runs the bundle with Node.
        writeFakeExecutable(path.join(box.home, ".bun/bin"), "bun", `
[ "$1" = "--config=${path.resolve("bunfig.toml")}" ] || exit 9
echo "$3 $$ bun" >> "${box.home}/starts"
shift
exec "${process.execPath}" "$@"`);
        const kinds = () => box.starts().map(line => line.replace(/ \d+/, ""));
        const env = { AGY_HUD_RUNTIME: "bun", BUN_INSTALL: "" };
        assert.match((await box.run(payload, env)).output, /Fixture/);
        await until(() => box.sockets().length === 1);
        const cold = kinds();
        assert.equal(cold[0], "daemon bun");
        assert.ok(cold.every(kind => kind.endsWith(" bun")), "Node must not start: " + cold.join(", "));
        assert.match((await box.run(payload, env)).output, /Fixture/);
        assert.deepEqual(kinds(), cold);
        // A per-session override skips the renderer and stays on Bun.
        assert.match((await box.run(payload, { ...env, AGY_HUD_TITLE: "own" })).output, /Fixture/);
        assert.deepEqual(kinds(), [...cold, "statusline bun"]);
        // Switching the runtime must not keep using the other runtime's renderer.
        await box.run();
        await until(() => box.sockets().length === 2);
        assert.ok(kinds().includes("daemon"));
      }),
      t.test("different configs and stop all", async t => {
        const box = fixture(t, shell);
        const file = box.home + "/config";
        fs.writeFileSync(file, '{"show_model":false}');
        assert.match((await box.run()).output, /Fixture/);
        assert.doesNotMatch((await box.run(payload, { AGY_HUD_CONFIG: file })).output, /Fixture/);
        assert.equal(box.sockets().length, 2);
        // One of them dies the way a reboot leaves it: the socket stays and nothing listens.
        process.kill(box.pids()[0], "SIGKILL");
        await until(() => !alive(box.pids()[0]));
        const stop = spawnSync(process.execPath, [bundle, "daemon", "stop"], { env: box.env, timeout: 2000 });
        assert.equal(stop.status, 0, stop.stderr.toString());
        await until(() => !box.pids().some(alive));
        assert.deepEqual(box.sockets(), []);
      }),
      t.test("the renderer removes input files of killed hooks, but not one in use", async t => {
        const box = fixture(t, shell);
        const [left, busy] = [".input.1", ".input.2"].map(name => path.join(box.dir, name));
        const age = (file: string) => { fs.writeFileSync(file, "{}"); fs.utimesSync(file, 1, 1); };
        age(left);
        fs.writeFileSync(busy, "{}");
        await box.run();
        assert.equal(fs.existsSync(left), false);
        assert.equal(fs.existsSync(busy), true);
        age(busy);
        process.kill(box.pids()[0], "SIGTERM");
        await until(() => !alive(box.pids()[0]));
        assert.equal(fs.existsSync(busy), false);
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
