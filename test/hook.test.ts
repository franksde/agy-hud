import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { writeFakeExecutable } from "./fakeExecutable";

const root = path.join(__dirname, "..", "..");
const hook = path.join(root, "hooks", "status-line.sh");
const bundle = path.join(root, "dist", "agy-hud.js");

// Directories the hook checks last, outside any home directory. A test cannot fake them, so every
// case below puts its node in front of them, and AGY_HUD_NO_SYSTEM_NODE takes them out of the
// search for the case that needs nothing to be found.
const systemNodeDirs = ["/opt/homebrew/bin", "/usr/local/bin", "/home/linuxbrew/.linuxbrew/bin", "/usr/bin", "/snap/bin"];

function isRunnableFile(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

// The hook declares `sh`, which is dash on Debian and Ubuntu and bash in POSIX mode on macOS.
// Running under dash as well catches a bashism on a machine whose `sh` would let it through.
// Absolute paths, because the hook runs with a PATH that holds neither.
const shells = ["sh", "dash"]
  .map((shell) => ["/bin", "/usr/bin"].map((dir) => path.join(dir, shell)).find((candidate) => fs.existsSync(candidate)))
  .filter((shell): shell is string => shell !== undefined);

interface Sandbox {
  home: string;
  bin: string;
}

function sandbox(): Sandbox {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hud-hook-"));
  const home = path.join(dir, "home");
  const bin = path.join(dir, "bin");
  fs.mkdirSync(home);
  // The hook's PATH is this empty directory: no real node can be found through it, and the hook
  // has to get by on shell builtins.
  fs.mkdirSync(bin);
  return { home, bin };
}

// A stand-in for node that reports which copy ran, the arguments it got and the PATH it saw.
function fakeNode(binDir: string, label: string): void {
  writeFakeExecutable(binDir, "node", `echo "${label}|$*|$PATH"`);
}

function write(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function runHook(shell: string, box: Sandbox, env: Record<string, string> = {}) {
  return spawnSync(shell, [hook], { encoding: "utf8", input: "", env: { HOME: box.home, PATH: box.bin, ...env } });
}

function assertRan(shell: string, box: Sandbox, label: string, env: Record<string, string> = {}): string {
  const result = runHook(shell, box, env);
  assert.equal(result.stderr, "");
  assert.equal(result.status, 0);
  const [ran, args, seenPath] = result.stdout.trimEnd().split("|");
  assert.equal(ran, label);
  assert.equal(args, `${bundle} statusline`);
  return seenPath;
}

interface Case {
  name: string;
  expect: string;
  env?: (box: Sandbox) => Record<string, string>;
  setup: (box: Sandbox) => void;
}

const cases: Case[] = [
  {
    name: "uses the node already on PATH without consulting a version manager",
    expect: "path",
    setup: ({ home, bin }) => {
      fakeNode(bin, "path");
      fakeNode(path.join(home, ".nvm/versions/node/v22.11.0/bin"), "nvm");
    }
  },
  {
    name: "nvm: default alias holding a full version",
    expect: "v20.18.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v20.18.0/bin"), "v20.18.0");
      fakeNode(path.join(home, ".nvm/versions/node/v22.11.0/bin"), "v22.11.0");
      write(path.join(home, ".nvm/alias/default"), "v20.18.0\n");
    }
  },
  {
    name: "nvm: default alias holding a major picks the highest matching install numerically",
    expect: "v22.11.0",
    setup: ({ home }) => {
      for (const version of ["v22.3.0", "v22.11.0", "v24.1.0", "v2.0.0"]) {
        fakeNode(path.join(home, ".nvm/versions/node", version, "bin"), version);
      }
      write(path.join(home, ".nvm/alias/default"), "22\n");
    }
  },
  {
    name: "nvm: default alias without a trailing newline",
    expect: "v20.18.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v20.18.0/bin"), "v20.18.0");
      fakeNode(path.join(home, ".nvm/versions/node/v22.11.0/bin"), "v22.11.0");
      write(path.join(home, ".nvm/alias/default"), "20");
    }
  },
  {
    name: "nvm: default alias follows lts aliases to a version",
    expect: "v22.11.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v22.11.0/bin"), "v22.11.0");
      fakeNode(path.join(home, ".nvm/versions/node/v25.0.0/bin"), "v25.0.0");
      write(path.join(home, ".nvm/alias/default"), "lts/*\n");
      write(path.join(home, ".nvm/alias/lts/*"), "lts/jod\n");
      write(path.join(home, ".nvm/alias/lts/jod"), "v22.11.0\n");
    }
  },
  {
    name: "nvm: an alias that names no installed version falls back to the highest install",
    expect: "v20.10.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v20.9.0/bin"), "v20.9.0");
      fakeNode(path.join(home, ".nvm/versions/node/v20.10.0/bin"), "v20.10.0");
      write(path.join(home, ".nvm/alias/default"), "node\n");
    }
  },
  {
    name: "nvm: an alias loop ends instead of hanging",
    expect: "v22.11.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v22.11.0/bin"), "v22.11.0");
      write(path.join(home, ".nvm/alias/default"), "a\n");
      write(path.join(home, ".nvm/alias/a"), "default\n");
    }
  },
  {
    name: "nvm: skips install names that are not three-part versions or overflow shell arithmetic",
    expect: "v22.11.0",
    setup: ({ home }) => {
      for (const version of ["v22.11.0", "v22.11.0.9", "v23.0.0.1", "v99999999999999999999.0.0"]) {
        fakeNode(path.join(home, ".nvm/versions/node", version, "bin"), version);
      }
    }
  },
  {
    name: "nvm: a default alias older than Node 18 gives way to an install that can run the bundle",
    expect: "v22.11.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v16.20.2/bin"), "v16.20.2");
      fakeNode(path.join(home, ".nvm/versions/node/v22.11.0/bin"), "v22.11.0");
      write(path.join(home, ".nvm/alias/default"), "16\n");
    }
  },
  {
    name: "a manager holding only installs older than Node 18 gives way to the next one",
    expect: "asdf",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v14.21.3/bin"), "nvm");
      fakeNode(path.join(home, ".asdf/installs/nodejs/20.18.0/bin"), "asdf");
    }
  },
  {
    name: "nvm: no alias file picks the highest install",
    expect: "v20.10.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v20.9.0/bin"), "v20.9.0");
      fakeNode(path.join(home, ".nvm/versions/node/v20.10.0/bin"), "v20.10.0");
    }
  },
  {
    name: "nvm: NVM_DIR overrides ~/.nvm",
    expect: "custom",
    env: ({ home }) => ({ NVM_DIR: path.join(home, "tools/nvm dir") }),
    setup: ({ home }) => {
      fakeNode(path.join(home, "tools/nvm dir/versions/node/v22.11.0/bin"), "custom");
      fakeNode(path.join(home, ".nvm/versions/node/v24.0.0/bin"), "home");
    }
  },
  {
    name: "fnm: default alias under the macOS data directory",
    expect: "fnm-default",
    setup: ({ home }) => {
      const fnm = path.join(home, "Library/Application Support/fnm");
      fakeNode(path.join(fnm, "node-versions/v20.18.0/installation/bin"), "fnm-default");
      fakeNode(path.join(fnm, "node-versions/v22.11.0/installation/bin"), "fnm-newest");
      fs.mkdirSync(path.join(fnm, "aliases"), { recursive: true });
      fs.symlinkSync(path.join(fnm, "node-versions/v20.18.0/installation"), path.join(fnm, "aliases/default"));
    }
  },
  {
    name: "fnm: no default alias picks the highest install under XDG_DATA_HOME",
    expect: "v22.11.0",
    env: ({ home }) => ({ XDG_DATA_HOME: path.join(home, "data") }),
    setup: ({ home }) => {
      fakeNode(path.join(home, "data/fnm/node-versions/v22.11.0/installation/bin"), "v22.11.0");
      fakeNode(path.join(home, "data/fnm/node-versions/v18.20.4/installation/bin"), "v18.20.4");
    }
  },
  {
    name: "fnm: FNM_DIR overrides the default locations",
    expect: "custom",
    env: ({ home }) => ({ FNM_DIR: path.join(home, "fnm-here") }),
    setup: ({ home }) => {
      fakeNode(path.join(home, "fnm-here/node-versions/v22.11.0/installation/bin"), "custom");
      fakeNode(path.join(home, ".local/share/fnm/node-versions/v24.0.0/installation/bin"), "home");
    }
  },
  {
    name: "nvm: default alias with surrounding blanks and a CRLF line ending",
    expect: "v20.18.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v20.18.0/bin"), "v20.18.0");
      fakeNode(path.join(home, ".nvm/versions/node/v22.11.0/bin"), "v22.11.0");
      write(path.join(home, ".nvm/alias/default"), " 20 \t\r\n");
    }
  },
  {
    name: "volta: highest installed image rather than the shim, which may have no default to run",
    expect: "22.11.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".volta/bin"), "volta-shim");
      fakeNode(path.join(home, ".volta/tools/image/node/22.11.0/bin"), "22.11.0");
      fakeNode(path.join(home, ".volta/tools/image/node/18.20.4/bin"), "18.20.4");
    }
  },
  {
    name: "volta: a shim with no node installed behind it does not hide a usable nvm install",
    expect: "nvm",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".volta/bin"), "volta");
      fakeNode(path.join(home, ".nvm/versions/node/v22.11.0/bin"), "nvm");
    }
  },
  {
    name: "mise: an install rather than the shim, which may have no version configured",
    expect: "mise-install",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".local/share/mise/shims"), "mise-shim");
      fakeNode(path.join(home, ".local/share/mise/installs/node/22.11.0/bin"), "mise-install");
    }
  },
  {
    name: "mise: highest install, ignoring the non-version entries mise keeps beside them",
    expect: "22.11.0",
    setup: ({ home }) => {
      const installs = path.join(home, ".local/share/mise/installs/node");
      fakeNode(path.join(installs, "22.11.0/bin"), "22.11.0");
      fakeNode(path.join(installs, "20.18.0/bin"), "20.18.0");
      fs.symlinkSync(path.join(installs, "20.18.0"), path.join(installs, "lts"));
    }
  },
  {
    name: "asdf: highest nodejs install",
    expect: "22.11.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".asdf/installs/nodejs/22.11.0/bin"), "22.11.0");
      fakeNode(path.join(home, ".asdf/installs/nodejs/18.20.4/bin"), "18.20.4");
    }
  },
  {
    name: "nodenv: global version file",
    expect: "20.18.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nodenv/versions/20.18.0/bin"), "20.18.0");
      fakeNode(path.join(home, ".nodenv/versions/22.11.0/bin"), "22.11.0");
      write(path.join(home, ".nodenv/version"), "20.18.0\n");
    }
  },
  {
    name: "nodenv: global version file written with a leading v",
    expect: "20.18.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nodenv/versions/20.18.0/bin"), "20.18.0");
      fakeNode(path.join(home, ".nodenv/versions/22.11.0/bin"), "22.11.0");
      write(path.join(home, ".nodenv/version"), "v20.18.0\n");
    }
  },
  {
    name: "n: N_PREFIX",
    expect: "n-prefix",
    env: ({ home }) => ({ N_PREFIX: path.join(home, "tools/n") }),
    setup: ({ home }) => fakeNode(path.join(home, "tools/n/bin"), "n-prefix")
  },
  {
    name: "n: ~/n, where n-install puts it",
    expect: "n-home",
    setup: ({ home }) => fakeNode(path.join(home, "n/bin"), "n-home")
  },
  {
    name: "n: ~/.n",
    expect: "n-dot",
    setup: ({ home }) => fakeNode(path.join(home, ".n/bin"), "n-dot")
  },
  {
    name: "homebrew: HOMEBREW_PREFIX/bin",
    expect: "brew",
    env: ({ home }) => ({ HOMEBREW_PREFIX: path.join(home, "brew") }),
    setup: ({ home }) => fakeNode(path.join(home, "brew/bin"), "brew")
  },
  {
    name: "homebrew: highest keg-only node@N formula",
    expect: "node@22",
    env: ({ home }) => ({ HOMEBREW_PREFIX: path.join(home, "brew") }),
    setup: ({ home }) => {
      fakeNode(path.join(home, "brew/opt/node@22/bin"), "node@22");
      fakeNode(path.join(home, "brew/opt/node@18/bin"), "node@18");
      fakeNode(path.join(home, "brew/opt/nodenv/bin"), "nodenv");
    }
  },
  {
    name: "skips an install directory whose node is not executable",
    expect: "v20.18.0",
    setup: ({ home }) => {
      fakeNode(path.join(home, ".nvm/versions/node/v20.18.0/bin"), "v20.18.0");
      write(path.join(home, ".nvm/versions/node/v22.11.0/bin/node"), "half-finished download\n");
    }
  }
];

for (const shell of shells) {
  for (const item of cases) {
    test(`status-line.sh (${path.basename(shell)}) ${item.name}`, { skip: process.platform === "win32" }, () => {
      const box = sandbox();
      item.setup(box);
      assertRan(shell, box, item.expect, item.env?.(box));
    });
  }

  test(`status-line.sh (${path.basename(shell)}) keeps the caller's PATH ahead of the node it found`, { skip: process.platform === "win32" }, () => {
    const box = sandbox();
    const nodeDir = path.join(box.home, ".nvm/versions/node/v22.11.0/bin");
    fakeNode(nodeDir, "nvm");
    assert.equal(assertRan(shell, box, "nvm"), `${box.bin}:${nodeDir}`);
  });

  test(`status-line.sh (${path.basename(shell)}) does not take a Volta or mise shim that has no install behind it`, { skip: process.platform === "win32" }, () => {
    const box = sandbox();
    fakeNode(path.join(box.home, ".volta/bin"), "volta-shim");
    fakeNode(path.join(box.home, ".local/share/mise/shims"), "mise-shim");
    const result = runHook(shell, box, { AGY_HUD_NO_SYSTEM_NODE: "1" });
    assert.equal(result.status, 127);
    assert.equal(result.stdout, "");
  });

  // The `agy -p /usage` a quota refresh starts redraws its own status line several times, and print
  // mode never shows it, so the hook drains the payload and leaves before looking for node at all.
  test(`status-line.sh (${path.basename(shell)}) exits without starting node for the nested /usage agy`, { skip: process.platform === "win32" }, () => {
    const box = sandbox();
    fakeNode(box.bin, "path");
    const result = spawnSync(shell, [hook], {
      encoding: "utf8",
      input: '{"agent_state":"idle"}\n{"agent_state":"idle"}',
      env: { HOME: box.home, PATH: box.bin, AGY_HUD_NESTED: "1" }
    });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
  });

  test(`status-line.sh (${path.basename(shell)}) says so and exits 127 when no node is found`, { skip: process.platform === "win32" }, () => {
    const box = sandbox();
    const result = runHook(shell, box, { AGY_HUD_NO_SYSTEM_NODE: "1" });
    assert.equal(result.status, 127);
    assert.match(result.stderr, /^agy-hud: node not found/);
    assert.equal(result.stdout, "");
  });

  // Whether this machine has a system node is not the test's to decide, so this one only runs
  // where it does. It is the one case that starts a real node.
  const systemNode = systemNodeDirs.some((dir) => isRunnableFile(path.join(dir, "node")));
  test(`status-line.sh (${path.basename(shell)}) without a version manager uses a system node`, { skip: process.platform === "win32" || !systemNode }, () => {
    const box = sandbox();
    const result = runHook(shell, box);
    assert.equal(result.status, 0);
    assert.equal(result.stdout, "agy-hud\n");
  });

  test(`status-line.sh (${path.basename(shell)}) uses direct Node when daemon helpers are missing`, () => {
    const box = sandbox();
    fakeNode(box.bin, "direct");
    writeFakeExecutable(box.bin, "curl", "exit 1");
    assertRan(shell, box, "direct", { AGY_HUD_DAEMON: "1" });
  });

  test(`status-line.sh (${path.basename(shell)}) with AGY_HUD_DAEMON=1 falls back to node when curl is unavailable`, { skip: process.platform === "win32" }, () => {
    const box = sandbox();
    fakeNode(box.bin, "direct-node");
    const result = spawnSync(shell, [hook], {
      encoding: "utf8",
      input: '{"agent_state":"idle"}\n',
      env: { HOME: box.home, PATH: box.bin, AGY_HUD_DAEMON: "1", AGY_HUD_NO_SYSTEM_CURL: "1" }
    });
    assert.equal(result.status, 0);
    assert.equal(result.stderr, "");
    const [ran, args] = result.stdout.trimEnd().split("|");
    assert.equal(ran, "direct-node");
    assert.equal(args, `${bundle} statusline`);
  });

  for (const [name, dir, custom] of [["on PATH", "bin"], ["under ~/.bun", "home/.bun/bin"], ["under BUN_INSTALL", "custom/bin", "custom"]]) {
    for (const daemon of ["", "1"]) {
      test(`status-line.sh (${path.basename(shell)}) runs Bun ${name} without Node${daemon && ", daemon helpers missing"}`, { skip: process.platform === "win32" }, () => {
        const box = sandbox();
        const base = path.dirname(box.home);
        writeFakeExecutable(path.join(base, dir), "bun", `echo "bun|$*"`);
        const result = runHook(shell, box, {
          AGY_HUD_RUNTIME: "bun", AGY_HUD_DAEMON: daemon, AGY_HUD_NO_SYSTEM_NODE: "1",
          ...(custom ? { BUN_INSTALL: path.join(base, custom) } : {})
        });
        assert.equal(result.stderr, "");
        assert.equal(result.status, 0);
        assert.equal(result.stdout.trimEnd(), `bun|--config=${path.join(root, "bunfig.toml")} ${bundle} statusline`);
      });
    }
  }

  // The hook starts in the user's workspace, so a relative directory would name a program there.
  test(`status-line.sh (${path.basename(shell)}) never runs a workspace Bun through a relative BUN_INSTALL`, { skip: process.platform === "win32" }, () => {
    const box = sandbox();
    const workspace = path.join(path.dirname(box.home), "workspace");
    writeFakeExecutable(path.join(workspace, "tools/bin"), "bun", "echo workspace");
    const run = () => spawnSync(shell, [hook], {
      encoding: "utf8", input: "", cwd: workspace,
      env: { HOME: box.home, PATH: box.bin, BUN_INSTALL: "tools", AGY_HUD_RUNTIME: "bun", AGY_HUD_NO_SYSTEM_NODE: "1" }
    });
    const missing = run();
    assert.equal(missing.stdout, "");
    assert.equal(missing.status, 127);
    writeFakeExecutable(path.join(box.home, ".bun/bin"), "bun", "echo installed");
    assert.equal(run().stdout, "installed\n");
  });

  test(`status-line.sh (${path.basename(shell)}) says so and exits 127 when the chosen Bun is not found`, { skip: process.platform === "win32" }, () => {
    const box = sandbox();
    fakeNode(box.bin, "path");
    const result = runHook(shell, box, { AGY_HUD_RUNTIME: "bun", AGY_HUD_NO_SYSTEM_NODE: "1" });
    assert.equal(result.status, 127);
    assert.match(result.stderr, /^agy-hud: bun not found/);
    assert.equal(result.stdout, "");
  });

  // Real curl, startup and replay are exercised in daemonHook.test.ts.

  test(`status-line.sh (${path.basename(shell)}) with AGY_HUD_DAEMON=1 does not wait for stdin to close`, { skip: process.platform === "win32" }, async () => {
    const box = sandbox();
    writeFakeExecutable(box.bin, "curl", "exit 7");
    writeFakeExecutable(box.bin, "node", `
[ "$2" = statusline ] || exit 0
IFS= read -r line || :
printf 'direct|%s\\n' "$line"
`);
    // macOS temporary paths are too long for a socket, and then the hook leaves stdin to node.
    const cache = fs.mkdtempSync("/tmp/ah-");
    const child = spawn(shell, [hook], {
      env: { HOME: box.home, XDG_CACHE_HOME: cache, PATH: box.bin + ":/usr/bin:/bin", AGY_HUD_DAEMON: "1" }
    });
    const guard = setTimeout(() => child.kill("SIGKILL"), 10_000);
    let stdout = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stdin.write('{"a":1}'); // no newline, and stdin stays open
    const code = await new Promise((resolve) => child.on("close", resolve));
    clearTimeout(guard);
    child.stdin.destroy();
    fs.rmSync(cache, { recursive: true, force: true });
    assert.equal(code, 0);
    assert.equal(stdout, 'direct|{"a":1}\n');
  });

  test(`status-line.sh (${path.basename(shell)}) with AGY_HUD_DAEMON=1 bypasses daemon for per-session env overrides`, { skip: process.platform === "win32" }, async () => {
    const box = sandbox();
    fakeNode(box.bin, "direct-node");
    writeFakeExecutable(box.bin, "curl", "printf 'from-daemon\\n'");
    const sockDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hs-"));
    const sock = path.join(sockDir, "s.sock");
    const srv = net.createServer();
    await new Promise<void>((resolve) => srv.listen(sock, resolve));
    try {
      for (const override of [{ AGY_HUD_TITLE: "custom" }, { AGY_HUD_GIT_BRANCH: "feat" }]) {
        const result = spawnSync(shell, [hook], {
          encoding: "utf8",
          input: '{"agent_state":"idle"}\n',
          env: { HOME: box.home, PATH: box.bin, AGY_HUD_DAEMON: "1", AGY_HUD_DAEMON_SOCKET: sock, ...override }
        });
        assert.equal(result.status, 0);
        assert.equal(result.stderr, "");
        assert.equal(result.stdout.trimEnd().split("|")[0], "direct-node");
      }
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
      fs.rmSync(sockDir, { recursive: true, force: true });
    }
  });
}

test("status-line.sh is exercised by at least one shell", { skip: process.platform === "win32" }, () => {
  assert.ok(shells.length > 0);
});

// The release archive and the READMEs' local staging list their files by hand, so a hook missing
// from any of them ships nowhere: hooks/status-line.cmd was once left out of the release archive.
test("every hook is copied into hooks/ by the release workflow and both READMEs' staging steps", () => {
  const hooks = fs.readdirSync(path.join(root, "hooks"));
  assert.ok(hooks.includes("status-line.sh") && hooks.includes("status-line.cmd"));
  for (const file of [".github/workflows/release.yml", "README.md", "README.zh-CN.md"]) {
    // A copy counts only when its last argument, the destination, is hooks/ in the staged plugin root.
    const copies = fs.readFileSync(path.join(root, file), "utf8").split("\n")
      .filter(line => /^\s*cp\s/.test(line) && /\s"?(\$stage|release\/\$\{package\})\/hooks\/"?\s*$/.test(line));
    for (const name of hooks) {
      assert.ok(copies.some(line => line.split(/\s+/).includes(`hooks/${name}`)), `${file} does not copy hooks/${name} into hooks/`);
    }
  }
});

// The READMEs also list the archive's contents for readers, by hand.
test("both READMEs list every hook in the release archive's contents", () => {
  const hooks = fs.readdirSync(path.join(root, "hooks"));
  for (const [file, heading] of [["README.md", "### Expected release install shape"], ["README.zh-CN.md", "### Release 归档内容"]]) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    const start = text.indexOf(heading);
    assert.ok(start >= 0, `${file} is missing heading ${heading}`);
    const rest = text.slice(start + heading.length);
    const next = rest.search(/\n#{2,3} /);
    const section = next === -1 ? text.slice(start) : text.slice(start, start + heading.length + next);
    for (const name of hooks) {
      assert.ok(section.includes(`\`hooks/${name}\``), `${file} does not list hooks/${name}`);
    }
  }
});

// cmd.exe looks for a bare command name in the current directory before PATH, and the status line runs
// in the user's workspace, so a node.bat, where.exe or more.com that a repository ships would run on
// every redraw. No cmd.exe here to run the hook, so its text is checked: every program is reached by a
// full path or through %~$PATH:, which searches PATH alone.
// The commands of a batch script, comments and echoed text left out. A line can hold several joined
// by & && | ||, but not where the operator is escaped with ^, quoted, or part of a redirection (>&2).
function cmdCommands(script: string): string[] {
  const commands: string[] = [];
  for (const line of script.split(/\r?\n/)) {
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (char === "^" && !quoted && i + 1 < line.length) {
        current += char + line[i + 1];
        i += 1;
      } else if (char === '"') {
        quoted = !quoted;
        current += char;
      } else if ((char === "&" || char === "|") && !quoted && line[i - 1] !== ">") {
        commands.push(current);
        current = "";
        if (line[i + 1] === char) i += 1;
      } else {
        current += char;
      }
    }
    commands.push(current);
  }
  return commands
    .map(command => command.trim().replace(/^[@(]\s*/, ""))
    .filter(command => command !== "" && !/^(rem\b|::|echo\b|setlocal$|\)$)/i.test(command));
}

function bareProgramRuns(script: string): string[] {
  // The for loop names node.exe as the word %~$PATH: looks up; that is not a run.
  return cmdCommands(script).filter(command => {
    const scanned = command.replace(/\bin \(node\.exe\)/i, "");
    return /(^|[^\w%\\/.-])(node|where|more)(\.(exe|com|cmd|bat))?(?![\w.-])/i.test(scanned) ||
      /(^|[\s"'(=])\.\.?[\\/]/.test(scanned);
  });
}

test("the bare-name check catches the forms a bare run can take", () => {
  for (const bad of ["node x", "@node x", "node.cmd x", "node.bat x", "node>nul", 'call "node" x', "start node",
    "echo x & node x", "where node", ".\\node.exe x", "for /f %%i in ('more') do rem", "(node x)"]) {
    assert.deepEqual(bareProgramRuns(bad), [bad.replace(/^[@(]\s*/, "").replace(/^echo x & /, "")], bad);
  }
  for (const fine of ["@rem node", ":: node", "echo node not found>&2", "echo a ^& node", 'echo "a & node"', "x 2>&1",
    '"C:/Program Files/nodejs/node.exe" x', '"%SystemRoot%\\System32\\more.com" >nul',
    'set "AGY_HUD_NODE="', 'for %%i in (node.exe) do set "AGY_HUD_NODE=%%~$PATH:i"', '"%AGY_HUD_NODE%" "%~dp0..\\dist\\agy-hud.js" statusline']) {
    assert.deepEqual(bareProgramRuns(fine), [], fine);
  }
});

test("status-line.cmd never runs a program by a bare name", () => {
  const script = fs.readFileSync(path.join(root, "hooks", "status-line.cmd"), "utf8");
  assert.deepEqual(bareProgramRuns(script), []);
  // Checked on the commands, so a comment that mentions the lookup cannot stand in for it.
  assert.ok(cmdCommands(script).some(command => /^for %%(\w) in \(node\.exe\) do set "AGY_HUD_NODE=%%~\$PATH:\1"$/i.test(command)),
    "node must be resolved through %~$PATH:");
});

// cmd.exe misparses some batch files with bare LF line endings, so the hook is checked out with CRLF
// wherever it is built, the Linux release runner included (see .gitattributes).
test("status-line.cmd is checked out with CRLF line endings", () => {
  const text = fs.readFileSync(path.join(root, "hooks", "status-line.cmd"), "utf8");
  assert.ok(text.includes("\r\n"));
  assert.doesNotMatch(text, /[^\r]\n/);
});
