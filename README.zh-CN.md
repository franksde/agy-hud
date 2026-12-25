# agy-hud: Antigravity CLI 状态栏 HUD 插件

[English](README.md) | **简体中文**

`agy-hud` 是为 Antigravity CLI 编写的状态栏 HUD 插件。它从标准输入读取状态栏 JSON,渲染 1 到 2 行紧凑终端 HUD;开启可选的 token 指标后最多 3 行。

<img src="docs/hud-preview.png" alt="agy-hud 状态栏 HUD 预览" width="700">

它会显示以下信息:

- 当前模型、套餐档位和 agent 模式(`Plan`、`Accept Edits`、`Auto`)
- 当前工作目录和 git 分支
- 上下文进度条
- 5 小时和周配额进度条及重置时间
- Agent 状态(`Idle`、`Working`、`Tool`、`Reviewing`、`Thinking`、`Initializing`、`Auth` 或红色 `Error`)
- 可选的会话费用、会话标题,以及显示当前上下文构成和回复速度的一行

在 Orchestrator 会话中，首行显示选中的 Orchestrator 模型。如果 `~/.gemini/antigravity-cli/settings.json` 同时设置了 `orchestrator.planner` 和 `orchestrator.executor`，且两者模型家族不同，首行会改为显示这对家族，例如 `Orch (Neon/Hydro)`，但只占用这一行原本空着的列；终端较窄时保留原来的短名称。显示名保留原有写法，例如 `GPT-OSS 20B`；两个家族去掉版本号后同名时保留版本号，例如 `Orch (3.1 Pro/3.5 Pro)`。任一项缺失或无效，或两者家族相同时，首行与没有这两项设置时相同。开启可选的 token 行且终端足够宽时，token 行行首会标出实际作答的模型。会话在规划模型和执行模型之间切换时，这个名称也会更新，例如从 `Neon High` 切换到 `Hydrogen High`；两项设置都在时还会标出角色，例如 `↳ Plan · Neon High`（见[配置项细节](#配置项细节)中的 `show_tokens`）。

终端较窄时,低优先级字段会按固定顺序省略以保持版面整洁,详情见[标准输入时序与布局宽度](#标准输入时序与布局宽度)。

## 面向 AI Agent

1. 读取 `~/.gemini/antigravity-cli/settings.json` 里的 `statusLine.command`。如果已指向 agy-hud，按[升级](#升级)操作，并保留用户已选的运行时。全新安装前，运行 `node --version` 和 `bun --version`，让用户选择运行时。如果两者都没有，让用户自行选择并安装 [Node.js](https://nodejs.org/en/download) 或 [Bun](https://bun.com/docs/installation)（启动更快）。等选定的运行时可用后再继续，勿代装。
2. 全新安装时,把下面两种预览都发给用户,让用户选一个作为起点。说明其中的模型和套餐、目录、分支、agent 状态、会话费用、上下文条,以及带重置时间的配额条。完整版会在上下文条后附上 token 数,并多出第三行,显示当前上下文的输入与输出、缓存命中率、首 token 延迟和输出速度。在同一条消息里附上图标探针并等待用户答复。

   默认版:
   ```text
    3.5 Flash High |  Pro │  agy-hud │  main │ Idle │ $0.42
   Context █░░░░░░░░░ 12% │ Usage ████████░░ 82% (↻ 1h 52m) |  █░░░░░░░░░ 13% (↻ 4d 21h)
   ```
   完整版（`context_value: both`，打开 `show_tokens` 和 `show_token_speed`，第三行需要支持只读 `node:sqlite` 的 Bun 或 Node，例如 Bun 1.4）：
   ```text
    3.5 Flash High |  Pro │  agy-hud │  main │ Idle │ $0.42
   Context █░░░░░░░░░ 12% (125k/1M) │ Usage ████████░░ 82% (↻ 1h 52m) |  █░░░░░░░░░ 13% (↻ 4d 21h)
   Tokens 114k [in 95k (96% cached) · out 19k] │ TTFT 3.9s │ 104 tok/s
   ```
   图标探针:
   ```text
    model     plan     branch     folder
   ```
   > 上面这四个标签,每一个前面是不是都有一个各不相同的图标?还是你看到的是方块、`[?]` 或空白?

   只有当输出显示在用户运行 Antigravity CLI 的同一终端里,探针才作数。如果用户是在网页或另一个终端里和你对话,请如实说明,并请用户在第 5 步之后去 CLI 终端自行运行 `doctor`。
3. 如果用户看到的是方块、`[?]` 或空白,在安装前先把 `{"show_icons": false}` 写入 `~/.config/agy-hud/config.json`,保证首次渲染就正常。Windows 上使用[图标显示成方块](#图标显示成方块)里的 PowerShell 命令。如果 `doctor` 报的 `configPath` 在别处,请改写那个文件。如果用户希望保留图标,把[图标显示成方块](#图标显示成方块)里的两步操作交给用户自己完成。
4. 按用户的选择写配置。选完整版时，把 `"context_value": "both"`、`"show_tokens": true` 和 `"show_token_speed": true` 合并进第 3 步用的同一个配置文件。如果用户选择了 Node，告知低于 22.13 或介于 23.0 和 23.3 的版本会省略第三行。如果用户选择了低于 1.4 的 Bun，同样告知；用户可以继续用，1.4+ 只是推荐。另外询问用户是否要调整 `multiline` 或 `usage_value`。
5. 下载 `https://github.com/franksde/agy-hud/releases/latest/download/agy-hud.tar.gz`，解压后运行 `agy plugin install <解压目录>`，再[接入用户选择的运行时](#选择运行时)。命令报错时直接展示错误，勿静默重试。
6. 按[CLI 命令](#cli-命令)章节用选定的运行时执行 `doctor --json`，对照[doctor JSON 字段参考](#doctor-json-字段参考)完成验收。不带 `--json` 的 `doctor` 还会输出图标探针。

规则:

- 不要静默安装 `agy-hud`,也不要假定图标一定能正常显示。图标变方块是 agent 代装后最常见的问题,纯字符流里看不出用户终端字体实际画出了什么。
- 未经要求不要代装字体。只装字体不改终端 profile 不会生效,SSH 下字形由本地终端负责绘制。
- 不要把 git clone 目录直接传给 `agy plugin install`(见[从本地路径安装](#从本地路径安装))。
- 在 CLI 1.5.10+ 的终端沙箱中,默认禁止读取 `~/.config`、`XDG_CONFIG_HOME` 和 Windows `AppData\Roaming`。读取被拒时要向用户申请批准,不要当成文件不存在直接覆盖。
- 配置文件已存在时务必合并键值,不要整文件覆盖。
- `doctor` 输出里的 `nerdFont` 只是提示,不能作为开关图标的依据。

## 安装

### 运行要求

- Antigravity CLI 1.1.0 或更高版本。
- Bun（推荐 1.4+）或 Node.js 18+（使用 Node 时，可选的 token 行需要 22.13+ 或 23.4+）。
- macOS、Linux 或 Windows。
- 可选的 Nerd Font 终端字体;不装也能以纯文本正常使用。

### 从 GitHub Release 安装

从[最新 release](https://github.com/franksde/agy-hud/releases/latest)下载并安装归档包。归档包已内置打包好的 `dist/agy-hud.js`,无需运行 `npm install`。

```sh
# macOS / Linux
curl -fsSL -o agy-hud.tar.gz https://github.com/franksde/agy-hud/releases/latest/download/agy-hud.tar.gz
tar -xzf agy-hud.tar.gz && agy plugin install ./agy-hud
```

在 Windows PowerShell 中请使用 `curl.exe`,因为 `curl` 是 `Invoke-WebRequest` 的别名。Windows 10 及更高版本已自带 `curl.exe` 和 `tar`。

```powershell
curl.exe -fsSL -o agy-hud.tar.gz https://github.com/franksde/agy-hud/releases/latest/download/agy-hud.tar.gz
tar -xzf agy-hud.tar.gz
agy plugin install .\agy-hud
```

### 选择运行时

在 Antigravity CLI 内接线启用。Windows 上不要加引号，路径含空格时请使用 8.3 短路径（见[Windows 注意事项](#windows-注意事项)）。

**Node.js** 使用随包提供的 hook。

```text
# macOS / Linux
/statusline ~/.gemini/config/plugins/agy-hud/hooks/status-line.sh
# Windows
/statusline %USERPROFILE%\.gemini\config\plugins\agy-hud\hooks\status-line.cmd
```

**Bun** 直接启动同一个 bundle。使用包含 `bunfig.toml` 的发布包，或[从本地构建安装](#从本地路径安装)。在 macOS/Linux 用 `command -v bun` 查找可执行文件，在 PowerShell 用 `(Get-Command bun.exe).Source`。把下面的占位路径替换为绝对路径。插件自带的 `bunfig.toml` 让 HUD 及其后台刷新跳过工作区的 `.env` 文件和 `bunfig.toml` 预加载脚本。推荐 Bun 1.4+，但不强制。在 macOS 上测过 1.0.36 到 1.4.5 的多个版本，HUD 都能渲染，差别有两处：1.4 之前省略 token 行，1.3.3 之前仍会加载工作区的 `.env`。

```text
# macOS / Linux
/statusline "/path/to/bun" --config="/path/to/agy-hud/bunfig.toml" "/path/to/agy-hud/dist/agy-hud.js" statusline
# Windows
/statusline <path-to-bun.exe> --config=<插件根目录>\bunfig.toml <插件根目录>\dist\agy-hud.js statusline
```

### 升级

`agy plugin install` 不会更新 `statusLine.command`。先查出当前运行的 `<插件根目录>`（路径里的 `agy-hud` 目录），按上文下载并解压最新归档，再更新两个 hook、bundle 和 Bun 配置。保留 shell hook 的执行权限和 Windows hook 的 CRLF 换行。

```sh
grep -A2 '"statusLine"' ~/.gemini/antigravity-cli/settings.json
cp agy-hud/dist/agy-hud.js <插件根目录>/dist/agy-hud.js
cp agy-hud/bunfig.toml <插件根目录>/bunfig.toml
cp -p agy-hud/hooks/status-line.sh agy-hud/hooks/status-line.cmd <插件根目录>/hooks/
```

升级完成后，用当前运行时执行下文的 `version` 命令。切换运行时时，按[选择运行时](#选择运行时)重新接线。如果配置文件放在插件目录内,重装前请先把它迁到 `~/.config/agy-hud/config.json`(见[Git 分支与配置查找](#git-分支与配置查找))。

### 卸载

先在 Antigravity CLI 内运行 `/statusline delete` 清除状态栏设置,再执行 `agy plugin uninstall agy-hud`。

## 配置

将配置文件放在 `~/.config/agy-hud/config.json` 或 `$XDG_CONFIG_HOME/agy-hud/config.json`。可以通过 `AGY_HUD_CONFIG` 指定其他路径。完整查找顺序见[Git 分支与配置查找](#git-分支与配置查找)。

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `show_model` | `true` | 显示当前模型名、可用的推理档位和套餐徽标。 |
| `show_mode` | `true` | 显示当前的 `Shift+Tab` agent 模式。 |
| `show_cwd` | `true` | 显示当前工作目录名。 |
| `show_git_branch` | `true` | 显示当前 git 分支。 |
| `show_title` | `false` | 在首行显示会话摘要/标题。 |
| `title_source` | `"title"` | 摘要来源：`title`、`auto`、`first_prompt` 或 `both`。 |
| `title_max_columns` | `24` | 会话摘要的最大显示宽度（8–200 列）。 |
| `title_priority` | `"low"` | `low` 窄终端最先省略摘要。`high` 高亮显示,窄终端下先缩短摘要并省略其他段,最后才省略它。 |
| `show_agent_state` | `true` | 显示当前 agent 状态。 |
| `show_cost` | `true` | 在首行末尾显示估算的会话费用。 |
| `show_conversation_id` | `false` | 首行或单行有足够空位时,才在末尾显示完整的 `conversation_id`,永不截断。用 `agy -r <id>` 恢复会话。摘要太长挤不下 ID 时,可调低 `title_max_columns`。 |
| `show_icons` | `true` | 显示 Nerd Font 图标而非纯文本标签。 |
| `show_progress_bar` | `true` | 显示上下文与配额的连续进度条。 |
| `multiline` | `true` | 使用 2 行布局,可另加一行 token 信息。设为 `false` 时使用单行布局。 |
| `wide_layout` | `false` | 多行模式下,仅当第 2 行和 token 行能完整放在同一行时才合并,否则保留 3 行。接近宽度上限时,数字变化可能使布局在 2 行和 3 行之间切换。 |
| `color` | `true` | 启用 ANSI 终端着色。 |
| `context_value` | `"percent"` | 设置上下文显示格式为 `percent`、`tokens` 或 `both`。 |
| `usage_value` | `"remaining"` | 设置配额显示方式为 `remaining` 或 `percent`。 |
| `show_quota_labels` | `false` | 空间允许时在配额窗口前显示短标签（`5h`、`7d`）。单行模式仅用剩余空间显示标签，原有倒计时规则不变。 |
| `show_tokens` | `false` | 添加一行显示当前上下文的构成。 |
| `show_token_speed` | `false` | 显示最近一次有输出的回复的首 token 延迟，以及该模型最近一次可用的生成速度。 |
| `debug` | `false` | 输出调试信息,日常使用保持关闭。 |

各字段的格式化规则、CLI 版本下限、token 行说明,以及 `settings.json` 中的 `stack_with_default` 等开关,见[配置项细节](#配置项细节)与[CLI 版本历史与接线方式](#cli-版本历史与接线方式)。

## 工作原理

每次重绘时,`statusline` 从标准输入读取 Antigravity CLI 传来的 JSON payload,结合本地配置和缓存渲染出状态栏。

在 CLI 1.0.8 及更高版本上,`agy-hud` 优先读取 payload 中的官方 5 小时和周配额字段,并显示实时重置倒计时。符合下文合并规则时,新鲜的本地缓存可更新滞后的 payload 读数。CLI 1.1.x 及更早版本直接查询本地 loopback 服务来刷新缓存;CLI 1.2.2 起,交互式 CLI 的 loopback 会因缺少 CSRF token 拒答;Windows 上 agy-hud 不探测 loopback。这两种情况下,HUD 在后台执行 `agy usage --json`(CLI 1.5.22+)或 `agy -p /usage --output-format json`(旧版或版本未知)。配额桶选择与合并规则见[配额缓存](#配额缓存)。

后台刷新只在 Antigravity CLI 重绘状态栏时触发,真正空闲时不会运行。`/usage` 回退在活跃或刚结束时最多每 60 秒执行一次,空闲时最多每 5 分钟执行一次,通过全局锁防止并发,失败时按指数退避。

`agy-hud` 从 `~/.config/agy-hud/config.json` 读取配置,把配额缓存写入 `$XDG_CACHE_HOME/agy-hud/quota_cache.json`(未设置时回退到 `$HOME/.cache/agy-hud/quota_cache.json`),也可通过 `AGY_HUD_QUOTA_CACHE` 指定路径。缓存旁还会保存几个很小的辅助文件,用于记录锁、服务提示和 loopback 拒答状态。可选的 token 行读取当前会话数据库，`agy-hud` 不保存 token 数据。SQLite 对共享索引的处理见[隐私与安全](#隐私与安全)。

## 隐私与安全

- 渲染读取标准输入、本地配置与缓存、Git 元数据,开启 token 行时还会读取会话数据库。在显示模型的 Orchestrator 会话中，还会读取 `~/.gemini/antigravity-cli/settings.json`（只读普通文件，最多 256 KiB），只使用 `orchestrator.planner` 和 `orchestrator.executor`。每项只以模型家族的形式显示，且只接受纯模型名称、CLI ID 或 `gemini-api://…/models/<id>` URI（只取其中的 ID）。路径、邮箱、其他 URL 和控制字符一律忽略。
- `agy-hud` 只直接请求本机 Antigravity loopback 服务。回退到 `/usage` 时,由官方 `agy` 进程使用你自己的登录态对外请求。`agy-hud` 不保存 loopback CSRF token,也不打印 token、cookie、原始探测响应或 `/usage` 错误文本。
- 渲染器不会输出邮箱、session ID、transcript 路径、token、CSRF 值、cookie、密钥或完整工作区路径。会话 ID 默认不显示,只有打开 `show_conversation_id` 才会输出;打开后,终端截图和录屏里也会带上它。获取 git 分支时直接读取 `.git/HEAD`,不调用 `git`。
- 默认模式下，`PATH` 里找不到 `node` 时，`hooks/status-line.sh` 只读取版本管理器目录名、nvm alias 和 nodenv `version` 文件。它只启动找到的 Node，不写磁盘。
- `doctor` 读取本地文件并运行 `agy plugin list --json`,在 Linux 上还会运行 `fc-list` 查找字体,不写文件也不外传数据。普通 `doctor` 会把家目录下的路径缩写为 `~/…`,其他绝对路径会保留。分享纯文本或 JSON 输出前都请检查其中的本机路径。
- `show_tokens` 和 `show_token_speed` 通过 Bun 或支持只读 `node:sqlite` 的 Node，以只读方式打开 `~/.gemini/antigravity-cli/conversations/<id>.db`。CLI 开着数据库时，`-wal` 和 `-shm` 文件都在，SQLite 以普通只读方式打开，可能更新已有 `-shm` 共享索引的修改时间和字节，主库和 `-wal` 的内容保持不变。回合结束约 30 秒后 CLI 会关闭数据库，这时用 SQLite 的 `immutable=1` 打开，读取不会修改或创建文件。使用 Node 时，后一种情况需要 Node 22.15+、23.10+ 或 24+，更早的受支持 Node 版本会把这一行隐藏到下一轮。如果 CLI 恰好在检查之后、普通只读读取结束之前关库,SQLite 会留下这两个文件,直到 CLI 下次使用并关闭该数据库;数据不会丢。它们只解码 `gen_metadata` 中的 token 数、耗时和模型名，不读消息正文。`agy-hud` 不保存 token 数据。
- 没有标题覆盖值时,`first_prompt` 和 `both` 会读取 `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl` 的前 16 KB,以显示首条提问的开头。`auto` 只有在还没有标题时才读取 transcript 并显示首条提问。默认的 `title` 不会打开 transcript。`title set` 保存的摘要是明文,在 macOS 和 Linux 上只有你自己可读。
- 请勿在 issue 或 PR 中粘贴原始 probe 负载、日志、cookie、token、邮箱或本机路径。

## CLI 命令

安装插件不会把 `agy-hud` 加入 `PATH`。请用所选的运行时启动 bundle，其中 `<插件根目录>` 取自 `statusLine.command`(通常为 `~/.gemini/config/plugins/agy-hud`):

```sh
node <插件根目录>/dist/agy-hud.js statusline < statusline_payload.json  # 从 stdin 渲染 HUD
node <插件根目录>/dist/agy-hud.js daemon stop                           # 停止当前缓存目录内的常驻渲染进程（macOS / Linux）
node <插件根目录>/dist/agy-hud.js quota refresh                         # 刷新本地配额缓存(不可达时非零退出)
node <插件根目录>/dist/agy-hud.js title set [--id <id>] <文本>          # 设置会话的自定义摘要
node <插件根目录>/dist/agy-hud.js title get [--id <id>]                 # 查看会话的自定义摘要
node <插件根目录>/dist/agy-hud.js title clear [--id <id>]               # 清除自定义摘要并恢复 title_source
node <插件根目录>/dist/agy-hud.js title list                            # 列出所有自定义摘要
node <插件根目录>/dist/agy-hud.js doctor                                # 只读自检与图标探针
node <插件根目录>/dist/agy-hud.js doctor --json                         # 机器可读报告
node <插件根目录>/dist/agy-hud.js version                               # 输出 bundle 版本
```

使用 Bun 时，把这些命令里的 `node` 换成 `bun --config=<插件根目录>/bunfig.toml`。

## 开发

```sh
npm ci && npm run build && npm test
```

`npm run build` 会将 `src/main.ts` 打包为 `dist/agy-hud.js`。修改源码后请一并提交重新构建的 `dist/agy-hud.js`,让插件无需构建即可运行。

## 故障排查

### 图标显示成方块

HUD 的四个图标使用 Nerd Font 私有区码位:模型(`U+EE9C`)、套餐(`U+F0A3`)、git 分支(`U+E725`)和目录(`U+F07C`)。重置符号 `↻` 属于标准 Unicode(`U+21BB`)。因此如果看到 `[?] 3.8 Flash High | [?] Pro | [?] dev` 而 `↻` 显示正常,说明是终端字体缺少对应字形,不是插件损坏。

按[CLI 命令](#cli-命令)用所选运行时执行不带 `--json` 的 `doctor`,在运行 Antigravity CLI 的终端里查看图标探针。终端不会回传自己画了什么字形。如果看到方块,二选一处理:

A. 关闭图标。下次重绘会切为纯文本 `3.8 Flash High | Pro | dev`。如果 `doctor` 的 `config` 行已经指向别处的文件(例如插件目录内),请修改那一个文件,避免它压住 `~/.config`。

```sh
# macOS / Linux(config.json 已存在时请合并该键)
mkdir -p ~/.config/agy-hud && echo '{"show_icons": false}' > ~/.config/agy-hud/config.json
```

```powershell
# Windows PowerShell(cmd 没有 mkdir -p,PowerShell 5.1 的 '>' 会写出 UTF-16)
New-Item -ItemType Directory -Force -Path "~\.config\agy-hud" | Out-Null
Set-Content -Encoding ascii -Path "~\.config\agy-hud\config.json" -Value '{"show_icons": false}'
```

B. 保留图标,需要同时完成两步。第一步是安装 Nerd Font,例如在 macOS 上运行 `brew install --cask font-hack-nerd-font`,或在 Windows 上从 <https://www.nerdfonts.com> 下载 Hack Nerd Font。第二步是在终端 profile 里选中该字体:iTerm2 在 Settings → Profiles → Text → Font,VS Code 在 `terminal.integrated.fontFamily`,Ghostty 在 `~/.config/ghostty/config` 的 `font-family`,Windows Terminal 在 Settings → Profiles → Defaults → Appearance → Font face。`doctor` 会给出当前终端的配置位置。只装字体不改终端配置不会生效。

`doctor` 的字体扫描只是启发式提示,不能作为最终判断。系统里装了 Nerd Font 不代表终端正在用它;反过来,Ghostty、WezTerm 和 kitty 自带 Nerd Font 字形回退,即使扫描报 `not-found` 也能正常显示。通过 SSH 连接时,字形由本地终端绘制,因此请在本地执行方案 B 或在远端执行方案 A。

### 找不到 Node

Antigravity CLI 启动状态栏时可能不加载 `.zshrc` 或 `.bashrc`,导致版本管理器里的 `node` 不在 `PATH` 中。0.1.12 之前遇到这种情况会让状态栏保持空白。

从 0.1.12 起,当 `PATH` 里没有 `node` 时,`hooks/status-line.sh` 会按下表顺序查找常见安装目录,跳过低于 Node 18 的版本,并把命中的目录追加到 `PATH`。对于 Volta 和 mise,脚本直接使用已安装的二进制而不是 shim,因此会选出已安装的最高版本,而不是默认配置。对于核心 HUD 而言,任意 Node 18 及以上版本行为一致。

如果 hook 找不到 Node，会报错并以退出码 127 退出。使用此 hook 需要自行安装 Node，也可以[选择 Bun](#选择运行时)。

| 来源 | 选取规则 |
| --- | --- |
| Volta | 已安装的最高版本(直接使用二进制) |
| nvm | `default` alias(支持 `lts/*` 以及 `22` 等部分版本号),否则选最高已装版本 |
| fnm | `default` alias,否则选最高已装版本 |
| mise、asdf | 已安装的最高版本(mise 直接使用二进制) |
| nodenv | 全局 `version` 文件,否则选最高已装版本 |
| n | `$N_PREFIX/bin`、`~/n/bin`、`~/.n/bin` |
| Homebrew | `<prefix>/bin`,随后查找 `node@22` 等 keg-only formula |
| 系统目录 | `~/.local/bin`、`/usr/bin`、`/snap/bin` |

可以用精简 `PATH` 测试查找逻辑:

```sh
env -i HOME="$HOME" PATH=/usr/bin:/bin <插件根目录>/hooks/status-line.sh < /dev/null; echo "exit $?"
```

如果输出 `agy-hud` 且 `exit 0`,说明脚本找到了 Node。如果输出 `agy-hud: node not found on PATH or in a known version-manager directory` 且 `exit 127`,说明没有找到。此时用 `command -v node` 查出完整路径,再直接接线:`/statusline /full/path/to/node <插件根目录>/dist/agy-hud.js statusline`。Windows 下的 `node.exe` 处理见[Windows 注意事项](#windows-注意事项)。

### Node 启动慢导致状态栏被 `signal: killed` 终止（macOS / Linux）

若安全软件的实时扫描拖慢每次程序启动，可在 macOS/Linux 的 hook 中开启常驻模式。它让一个 Node 或 Bun 进程一直运行，重绘时不再重新启动运行时。需要支持 Unix socket 的 curl 和常用 shell 工具。运行 `AGY_HUD_DAEMON=1 node <插件根目录>/dist/agy-hud.js doctor` 可列出缺少的命令。

```text
# Node
/statusline AGY_HUD_DAEMON=1 ~/.gemini/config/plugins/agy-hud/hooks/status-line.sh
# Bun，不需要安装 Node
/statusline AGY_HUD_DAEMON=1 AGY_HUD_RUNTIME=bun ~/.gemini/config/plugins/agy-hud/hooks/status-line.sh
```

直接用 Bun 接线避不开扫描。在一台有扫描的 Mac（M3 Pro）上，每次重绘的中位耗时：Node 551 毫秒，Bun 589 毫秒，Node 常驻模式 30 毫秒。如果 HUD 本来就显示正常，不需要开启：常驻进程在两次重绘之间一直占用约 45 到 70 MB 内存，直接接线则不占。

设置 `AGY_HUD_RUNTIME=bun` 后，hook 依次在 `PATH`、`$BUN_INSTALL/bin`、`~/.bun/bin` 和 Homebrew 目录里查找 `bun`，找不到时以退出码 127 退出。

hook 等待约 1.5 秒（含读取输入），超时就直接启动运行时。慢启动可在后台完成，服务不可用期间每分钟最多尝试启动一次。工具缺失或 socket 路径过长时也会直接启动。

每轮任务结束时，常驻进程等待额度刷新的时间比直接启动更短。刷新较慢时，这一帧先显示旧额度，下次重绘再显示新额度。

不同插件根目录和渲染环境各用一个私有 socket，保存在 `$XDG_CACHE_HOME/agy-hud/d`（默认 `~/.cache/agy-hud/d`）。常驻进程空闲 30 分钟或 bundle 变更后退出。运行 `node <插件根目录>/dist/agy-hud.js daemon stop` 可停止该缓存目录内所有能响应的常驻进程。下次重绘会重新启动，移除 `AGY_HUD_DAEMON=1` 即可禁用。

### HUD 不显示或仍显示旧版本

先运行 `grep -A2 '"statusLine"' ~/.gemini/antigravity-cli/settings.json`。其中的 `statusLine.command` 要么指向 `<插件根目录>/hooks/status-line.sh`(Windows 为 `.cmd`),要么用 Node 或 Bun 运行 `<插件根目录>/dist/agy-hud.js statusline`,这里的 `<插件根目录>` 是路径中的 `agy-hud` 目录。

- 如果看到 `"enabled": false`,说明之前执行过 `/statusline off`,在 CLI 里运行 `/statusline enable` 即可恢复。
- 如果 `doctor` 报 `statuslineRunsInstalled: false`，说明 `statusLine.command` 指向另一份副本。可用 `installedPlugin.path` 按[选择运行时](#选择运行时)重新接线，或按[升级](#升级)更新正在运行的副本。
- 如果 `doctor` 检查通过但 HUD 依然空白,使用 Node hook 时请看[找不到 Node](#找不到-node)。使用 Bun 时，检查[选择运行时](#选择运行时)中的三个绝对路径。

### 从本地路径安装

不要把 git clone 目录直接传给 `agy plugin install`。该命令会把 `.git/`、`src/` 和 `test/` 一并拷走,如果仓库开启了 git fsmonitor,还会在 `.git/fsmonitor--daemon.ipc` 这个 socket 上直接失败。请先暂存 release 文件集再校验和安装,然后运行 `/statusline`:

```sh
npm ci && npm run build && npm test
stage=$(mktemp -d)/agy-hud
mkdir -p "$stage/hooks" "$stage/dist" "$stage/docs"
cp plugin.json config.example.json bunfig.toml README.md README.zh-CN.md LICENSE THIRD_PARTY_NOTICES.md SECURITY.md CONTRIBUTING.md CHANGELOG.md "$stage/"
cp hooks/status-line.sh hooks/status-line.cmd "$stage/hooks/"
cp dist/agy-hud.js "$stage/dist/"
cp docs/hud-preview.png "$stage/docs/"
agy plugin validate "$stage" && agy plugin install "$stage"
```

### Release 归档内容

GitHub release 发布的是单一平台无关插件归档包 `agy-hud.tar.gz`,而不是 npm 包。包内包含 `plugin.json`、`hooks/status-line.sh`、`hooks/status-line.cmd`、`dist/agy-hud.js`、`bunfig.toml`、`config.example.json`、`README.md`、`README.zh-CN.md`、`LICENSE`、`THIRD_PARTY_NOTICES.md` 以及配套文档。运行依赖已全部打包进 `dist/agy-hud.js`。

### doctor JSON 字段参考

`doctor --json` 会输出 `version`、`homedir`、`nodeVersion`、`nodeOk`、`platform`、`statuslineCommand`、`statuslineEnabled`、`statuslineWired`、`configPath`、`suggestedConfigPath`、`userConfigPath`、`configInPluginDir`、`showIcons`、`terminal`、`remoteSession`、`nerdFont`、`nerdFontMatches`、`installedPlugin`(`{ version, path, enabled }`)、`installedPluginStatus` 和 `statuslineRunsInstalled`。用 Bun 运行时，还会输出 `bunVersion`。环境变量或状态栏命令里有 `AGY_HUD_DAEMON=1` 时，还会输出 `daemonMissing`。

| 字段 / 取值 | 处理方式 |
| --- | --- |
| `nodeOk: false` | 使用 Node 时，低于 18 的版本无法运行 HUD。该字段描述运行 `doctor` 的运行时。若 Node hook 仍然空白，请排查[找不到 Node](#找不到-node)。 |
| `bunVersion` | 当前使用 Bun 运行 `doctor`。推荐 1.4+，低于它时告知用户 token 行会省略。此时 `nodeVersion` 是 Bun 的 Node 兼容版本。 |
| `nodeVersion` | 使用 Node 时，token 行需要 22.13+ 或 23.4+。低于该版本时告知用户只会跳过 token 行。该行在首次模型回复之前也不会显示。 |
| `statuslineWired: false` | 如果 `statuslineEnabled` 为 `false`,请让用户运行 `/statusline enable`。否则按[选择运行时](#选择运行时)配置。如果已有启用的 `statuslineCommand` 属于其他工具,先说明情况,不要覆盖。 |
| `showIcons` | 确认当前生效的图标开关。 |
| `configInPluginDir: true` | CLI 1.1.28+ 重跑 `agy plugin install` 时会删除插件目录里的配置。征得用户同意后合并迁至 `userConfigPath`,再删掉插件目录副本,免得它继续压住新配置。 |
| `statuslineRunsInstalled: false` | 状态栏当前运行的不是 `installedPlugin.path` 里的副本。用 `installedPlugin.path` 和选定的运行时重新接线。取值为 `null` 表示未接线,或者 `installedPluginStatus` 不是 `found`(CLI 1.3.4 之前为 `unknown`)。 |
| `daemonMissing` | 常驻模式需要、但 `PATH` 里没有的命令。列表非空时，hook 每次重绘都直接运行 Node。 |
| `nerdFont` | 只是提示,不能作为判据。不要仅凭这一字段关闭图标或建议安装字体,以用户答复或普通 `doctor` 的探针为准。 |

### 配额缓存

标为 `disabled` 的配额桶会隐藏。CLI 提供 `remaining_amount` 且没有有限比例值时，HUD 会显示 `12.5 left` 这样的数值，省略进度条，最多保留两位小数，从一百万起用 `M`、`B`、`T` 缩写。只放得下一个窗口时，已耗尽的窗口优先，并列时按原顺序选择。

#### 配额桶选择

在 CLI 1.0.8 及更高版本上,payload 中的官方 `quota` 字段同时提供 5 小时和周窗口的实时 `reset_in_seconds` 倒计时。本地 loopback 缓存则用 `resetTime` 显示本地时钟时间。没有任何配额数据时,HUD 会省略配额段。

Gemini 模型读取 Gemini 桶,Claude 和 GPT-OSS 模型读取第三方桶。`Orchestrator (X)` 使用 Gemini 4 X 规划、交给 Gemini 4 Hydrogen 执行,即使 planner 是 Argon 也读取 Gemini 桶。这一点已在 Ultra CLI 1.5.14 上实测确认;如果套餐为 Argon 设了单独的周额度,HUD 不会另行显示 planner 的份额。

CLI 1.5.15 上当前的 Pro 和 Ultra 套餐已将 Gemini 4 Argon 并入共享 Gemini 桶。来自 CLI 1.4.x Pro 的旧版独立 Argon 周桶 `gemini-argon-wtu-weekly` 仍保持兼容,在 payload 携带该桶或不含任何 Gemini 配额时生效。只要 payload 含有共享 Gemini 桶且不含 Argon 桶,它就会优先于旧的 `/usage` 缓存。

如果官方配额桶看起来尚未消耗,而新鲜的 active-model 缓存已经记录到消耗,HUD 会采用新鲜缓存,避免读数卡在 `100% left`。

#### Loopback 刷新与 `/usage` 回退

在 CLI 1.1.x 及更早版本上,`agent_state` 从活跃回到 `idle` 时,可能在状态栏重绘前触发一次 loopback `quota refresh`。刷新先尝试 `agy` loopback 服务,再尝试旧版 `language_server --csrf_token`,单次请求上限为 1.5 秒。查找时异步执行 `ps` 和 `lsof`,每条命令上限为 1 秒。刷新达到 2 秒的重绘等待上限时会取消,状态栏先用现有缓存渲染。缓存缺失、过期或全部显示 `100% left` 时,新会话或状态变化也会触发去抖后台刷新。

从 0.1.9 起,`quota_cache.json.server.json`(或 `<AGY_HUD_QUOTA_CACHE>.server.json`)会缓存 loopback 服务的 PID、端口、进程启动时间、可执行路径和发现时间,有效期 5 分钟。复用前会用定向 `ps` 校验进程身份,从而跳过全量进程扫描和 `lsof`。校验失败或响应异常时自动回退到全量发现,需要 CSRF 的旧服务不会被缓存。

从 CLI 1.2.2 起,交互式 CLI 的 loopback 接口会返回 `401 missing CSRF token`。编辑器等宿主启动的 `agy acp` 可以免 token 应答,也可能属于另一个账号。`agy-hud` 会跳过它,在交互式接口拒绝探测时改用 `/usage`。查找 loopback 服务需要 `ps` 和 `lsof`,所以 `agy-hud` 在 Windows 上直接使用 `/usage`。[CodexBar](https://github.com/steipete/CodexBar/pull/3685) 测得 1.2.2+ 的边界,本项目在 1.2.11、1.2.14、1.2.16、1.3.5、1.4.5、1.5.1 和 1.5.14 上验证了拒答,并验证 `/usage` 输出与渲染至 1.5.21。

如果对所有候选进程执行的 `lsof` 都超时、被终止或无法启动,`agy-hud` 也会回退到 `/usage`。`lsof` 正常退出却未找到监听端口时,仍按没有端口处理。30 分钟后,该版本下一次按计划进行的后台 `/usage` 刷新会先重试 loopback。

由于 payload 在轮次内和空闲后会滞后(在 1.2.11 上实测落后过 25 分钟),拒答和查找失败记录按 CLI 版本保存在 `quota_cache.json.auth-rejected.d/`(或 `<AGY_HUD_QUOTA_CACHE>.auth-rejected.d/`),每个版本一个文件。旧的 `quota_cache.json.auth-rejected.json` 文件(或 `<AGY_HUD_QUOTA_CACHE>.auth-rejected.json`)仍可读取。CLI 升级后,新版本在需要刷新时会尝试 loopback。记录仅适用于带有 CLI 版本号的 payload。手动执行 `quota refresh` 始终先试 loopback,探测成功后会清空全部拒绝记录。

需要调用 CLI 刷新配额时,后台先用 `agy --version` 检查 PATH 上的实际版本(超时 2 秒),它可能比打开的会话更新。CLI 1.5.22+ 使用无需启动会话的 [`agy usage --json`](https://antigravity.google/docs/cli/commands/usage/),旧版或无法识别版本时使用 `agy -p /usage --output-format json`。每次刷新只调用一条配额命令,失败也不再换另一条重试。刷新节流为活跃或刚结束时每 60 秒一次、空闲时每 5 分钟一次,由带持有者标记的全局锁防并发,超过 2 分钟允许接管。连续失败时退避间隔从 60 秒翻倍至 10 分钟。首次探测和已回退的会话使用同一把锁。开始查询前刷新锁的时间，失去锁的后台进程不能写回额度。

`/usage` 子进程会设置 `AGY_HUD_NESTED=1`,让 CLI 1.2.2 至 1.4.6 中被嵌套触发的状态栏直接退出,不启动 Node 也不输出任何内容。CLI 1.4.7 及更高版本在 `-p` 模式下已不再调用自定义状态栏。子进程还会设置 `AGY_CLI_DISABLE_AUTO_UPDATE=true`,跳过 `agy` 的 15 分钟更新检查,防止 `agy --bg-updater` 在 Windows 上闪出终端窗口。正常的 `agy` 会话和 `agy update` 不受影响。

#### 缓存路径与升级兼容

默认缓存路径是 `$XDG_CACHE_HOME/agy-hud/quota_cache.json`,未设置 `XDG_CACHE_HOME` 时使用 `$HOME/.cache/agy-hud/quota_cache.json`。设置 `AGY_HUD_QUOTA_CACHE` 可独占覆盖这一路径。

从 0.1.8 之前升级时,如果新缓存还不存在,`agy-hud` 会回退读取旧路径 `$HOME/.gemini/antigravity-cli/scratch/agy-hud/quota_cache.json`(该目录在 CLI 1.1.0 中已弃用),直到首次刷新写入新路径。旧文件会保留以便降级。如果新缓存文件损坏,`agy-hud` 会回退读旧文件并强制触发一次刷新。

#### Payload 与 `/usage` 缓存合并规则

当前会话直接提供的余量即使没有 `reset_time` 也会显示。后台查询会保留这些读数，供手动 `quota refresh` 摘要和刷新节流使用。缓存由多个账号共享，HUD 不会用缺少重置时间的缓存余量补缺或覆盖当前会话。切换账号后可用 `/usage` 核对余量。

以下百分比规则分别应用于 5 小时和周窗口:

- 已过期的正 `reset_time` 在缓存侧会被忽略。在 payload 侧,只要存在有效缓存就会让位;如果该缓存是带占位时间戳的未消耗桶,则还要求缓存的查询开始时间 `timestamp` 落在已结束窗口的 `reset_time` 与当前时间之间。没有有效替代读数时，隐藏已过期的窗口，另一窗口照常显示。
- 未消耗的 `100%` 缓存桶如果携带 Unix epoch 0(`1970-01-01T00:00:00Z`,CLI 1.5.15+)或 Go 零时间(`0001-01-01T00:00:00Z`),会保留为有效的 `100%` 读数且不显示倒计时。已消耗桶如果只带占位时间戳,在缓存侧会被丢弃,在 payload 侧会让位给有效缓存。
- 当两边的余量均低于 `100%`、窗口均有效且两个正 `reset_time` 相差超过 60 秒时，采用当前会话的读数，无论哪边的重置时间更晚。共享缓存没有账号标识，重置时间相近时仍可能混入其他账号的余量。
- 其余情况下把两边有效读数视为同一窗口,取剩余更低的一方。因为未消耗桶的 `reset_time` 会随查询浮动或停在 epoch 0,重置后刚回到 `100%` 的读数不会在旧窗口过期或缓存刷新前盖掉更低的有效读数。

payload 标为 `disabled` 的桶即使有缓存读数也会隐藏。缓存中的禁用状态不会覆盖 payload 的有效读数。两边都是有效绝对余量时取较低值,但如果两边的正重置时间相差超过 60 秒,或 payload 有重置时间或有效倒计时而缓存只有占位时间戳,则采用 payload。两边有效读数分别为绝对余量和百分比时,采用 payload。已过期的 payload 窗口可以让位给有效缓存,带占位时间戳的缓存仍需满足上面的时间检查。

Loopback 缓存 JSON 结构:

```json
{ "timestamp": "2026-05-19T12:00:00Z", "plan_name": "Pro",
  "models": { "Gemini 3.5 Flash (Medium)": { "remainingFraction": 0.2, "resetTime": "2026-05-19T12:44:00Z" } } }
```

`/usage` 缓存 JSON 结构:

```json
{ "timestamp": "2026-09-25T14:20:28Z", "source": "usage", "models": {},
  "quota": { "gemini-5h": { "remaining_fraction": 0.867, "reset_time": "2026-09-25T14:51:03Z" },
             "gemini-weekly": { "remaining_fraction": 0.853, "reset_time": "2026-09-30T06:16:21Z" } } }
```

### Windows 注意事项

- Antigravity CLI 必须通过 `cmd.exe` 而不是 `sh -c` 运行状态栏。该问题在 [antigravity-cli#344](https://github.com/google-antigravity/antigravity-cli/issues/344)(2026-07-11 关闭)中修复,之后的首个版本大约是 1.1.2。
- Windows 上不要在 `/statusline` 命令里加引号。旧版 CLI 会把引号转义为 `\"`,`cmd.exe` 无法识别并会反复失败,直到 CLI 自动禁用状态栏([tightship#89](https://github.com/ATNexusLab/tightship/issues/89))。CLI 更新日志列出 1.6.2 已修复带引号的命令,本项目尚未在 Windows 上验证。不带引号的命令适用于所有版本。如果路径含空格(如 `C:\Users\Jane Doe`、`%USERPROFILE%`、`C:\Program Files\nodejs\node.exe`),请在 `cmd.exe` 中执行 `for %I in ("C:\Users\Jane Doe") do @echo %~sI` 获取不带引号的 8.3 短路径。对应磁盘卷必须启用了 8.3 短名,否则命令会原样输出长路径。
- `hooks/status-line.cmd` 不会查找版本管理器,只运行 `PATH` 上第一个 Node 18+ 的 `node.exe`。它会忽略裸 `node.cmd` shim,也会跳过工作区当前目录(除非 `PATH` 中明确包含 `.` 或相对路径项)。找不到时会输出 `agy-hud: node not found on PATH` 并以 127 退出。要直接指定 Node,请运行 `/statusline <node.exe 路径> <插件根目录>\dist\agy-hud.js statusline`。在 PowerShell 中可以用 `(Get-Command node.exe).Source` 查路径;在 `cmd.exe` 中 `where node` 会先搜索当前目录,因此请只在可信目录里运行它。
- `doctor` 按纯文本比对路径,因此 8.3 短路径会被判成和 `installedPlugin.path` 不一致。超时或超输出上限的 `/usage` 进程通过 `taskkill /T` 结束,`agy` 运行期间可以一并终止其辅助子进程,但 `agy` 退出后遗留的孤儿进程无法被回收。
- CI 目前仅在 Linux 上运行。贡献者提供的 hook 在 Windows 11 + CLI 1.4.4 上做过手动验证;后续 Windows 改动(`/usage` 路由、子进程启停与清理、`doctor` 的 Windows 路径处理以及 hook 加固)仅由 Linux 和 macOS 测试覆盖,token 行尚未在 Windows 上实跑。

### 限制说明

- 配额字段依赖正在运行的 Antigravity 实例或兼容的本地缓存。实例停止或 `GetUserStatus` 接口变动时,配额段会被省略。
- 在 CLI 1.2.2 至 1.4.6 上,后台的 `agy -p /usage` 会触发自定义状态栏。两个 hook 都会读完 stdin 后直接退出,不启动 Node;如果旧版 CLI 不关闭管道([antigravity-cli#698](https://github.com/google-antigravity/antigravity-cli/issues/698)),hook 会等到 CLI 终止它。print 模式本身不会展示状态栏。
- token 行解码的是 CLI 会话数据库中未公开的内部格式,已在 CLI 1.5.17 和 1.5.20 上与 transcript 总数核对一致。如果后续 CLI 更新改变了内部格式,该行可能消失或数字不准,直到 `agy-hud` 跟进适配。另外,CLI 1.5.17 在 macOS 上给出的 `transcript_path` 指向不存在的 `~/.gemini/antigravity/`,这也是 `agy-hud` 改用会话 ID 定位数据库的原因之一。该功能尚未在 Windows 上测试。

### 详细说明

#### CLI 版本历史与接线方式

- 安装、接线、渲染和 `/usage` 回退均已验证至 Antigravity CLI 1.5.21。loopback 探测验证至 1.1.26,从 1.2.2 起交互式接口拒绝探测。另在 macOS 上用 Bun 1.4.0 验证了 CLI 1.5.31 的 `agy usage --json` 后台查询。在 macOS 上用 CLI 1.6.4 验证了 `agy usage --json` 后台刷新和 token 行读取会话数据库的功能。
- `agy-hud` 0.1.8 及更高版本通过 `/statusline` 接线,移除了 CLI 1.1.x 不再识别的旧版 `components` hook。如果还在使用 CLI 1.0.x,请留在 `agy-hud` 0.1.7 或升级 CLI。
- 如果将 CLI 升级到 1.1.x 后 HUD 消失(因为不再有写 `statusLine.command` 的 install hook),安装最新归档包后执行一次 `/statusline` 即可恢复。
- 在 CLI 1.3.4 及更高版本上,`doctor` 会对比 `statusLine.command` 与 `agy plugin install` 安装的副本,不一致时会给出警告。
- 自定义状态栏默认替换内置状态栏。在 `~/.gemini/antigravity-cli/settings.json` 的 `statusLine` 下加上 `"stack_with_default": true` 可将其叠加在内置栏下方。执行 `/statusline off`(写入 `"enabled": false`)和 `/statusline enable` 可随时暂停和恢复。

#### 标准输入时序与布局宽度

- `statusline` 一旦从标准输入读到完整 JSON 对象就会立即渲染,不会等待 EOF,超过 1 秒未读完则直接放弃。这是因为 Antigravity CLI 有时会保持管道打开([antigravity-cli#698](https://github.com/google-antigravity/antigravity-cli/issues/698)),同时会杀掉响应过慢的状态栏进程。
- 终端较窄时,各段按固定顺序省略:先省会话标题,再省费用,最后省其余细节。`title_priority: "high"` 时先省费用。多行模式下目录、分支和状态可为标题让位,单行模式下 token 数、速度和上下文进度条可为标题让位。标题段最短可缩到 12 列,原显示宽度不足 12 列时按原宽度。连这个宽度也放不下时,省略标题。Context 和 Usage 不会为它让位。
- 中文、emoji 和组合字符均按终端显示列宽计算,截断时不会拆断字素簇。emoji 的实际显示效果仍取决于所用终端和字体。

#### Git 分支与配置查找

- `show_git_branch` 优先读取工作区或 worktree 的 `.git/HEAD`,读不到时再回退到 payload 里的 VCS branch。当 Antigravity 未提供分支且 hook 无法访问工作区时,可设置 `AGY_HUD_GIT_BRANCH` 显式指定分支名。
- 配置文件按以下顺序查找,首个存在的文件生效:`AGY_HUD_CONFIG`、位于 `dist/agy-hud.js` 旁或插件根目录的 `config.json`、`$XDG_CONFIG_HOME/agy-hud/config.json`、`$HOME/.config/agy-hud/config.json`。
- 请避免把 `config.json` 放在插件目录内。在 CLI 1.1.28 及更高版本上,`agy plugin install` 会整体替换插件目录并删掉里面的配置,`doctor` 也会对此发出警告。重装前请先把插件目录内的配置迁到 `~/.config/agy-hud/config.json`。配额缓存在插件目录之外,无需处理。

#### 配置项细节

- `show_model` 显示模型名与套餐徽标,包括 `Pro`、`Ultra`、`Free`、`Google AI` 前缀,未知时显示 `Plan ?`。
- `show_mode` 需要 CLI 1.3.5+,显示在模型与目录之间:`Plan` 为青色、`Accept Edits` 为黄色、`Auto` 为橙色,`default` 隐藏。从 CLI 1.5.7 起,支持 Auto 的会话默认以 `auto` 启动,因此在切换到 `default` 之前会一直显示 `Auto`。
- `show_title` 在分支与状态之间以单行纯文本显示会话摘要,去掉控制字符,长度上限为 `title_max_columns`。按以下顺序取第一个有值的:
  1. 运行 `agy` 的终端里的 `AGY_HUD_TITLE` 环境变量;
  2. 用 `title set` 为该会话保存的摘要,每个会话一个文本文件,放在 `~/.config/agy-hud/titles`(或 `$XDG_CONFIG_HOME/agy-hud/titles`,也可用 `AGY_HUD_TITLES_DIR` 指定目录);
  3. `title_source` 选定的来源:`title` 为 CLI 1.1.27+ 的 `conversation_title`;`first_prompt` 为你的首条提问,没有时用标题;`auto` 为标题,还没有标题时用首条提问;`both` 按「标题 · 首问」拼接,拼接后的文本一起受 `title_max_columns` 限制,标题较长时可能完全看不到首问。
- `title set`、`get`、`clear` 作用于 `--id` 指定的会话(ID 可用 `agy conversations list` 查看)。不带 `--id` 时使用 `ANTIGRAVITY_CONVERSATION_ID`,`agy` 会为 agent 执行的命令设置它,所以可以直接让 agent 为当前会话执行 `title set <文本>`。你自己输入的命令(包括 `!` 命令)没有这个变量,必须带 `--id`。终端沙箱(`agy --sandbox`)不允许写 `~/.config`,此时命令会报错且不保存任何内容(CLI 1.5.21、macOS 实测)。
- `show_agent_state` 将 `agent_state` 显示为 `Idle`、`Working`、`Tool`、`Reviewing`、`Thinking`、`Initializing`、`Auth` 或红色 `Error`。
- `show_cost` 读取 CLI 1.1.21+ 的 `cost.total_usd`,显示在首行或单行末尾,同时显示会话 ID 时排在它前面。估算值带波浪号如 `~$0.02`,零值显示 `$0.00`,低于 `$0.001` 显示 `<$0.001`。字段缺失、为负数或非有限数值时自动隐藏。该数值不累加 `subagent_usd`,不计算订阅费用,也不作为账单依据。
- [CLI 1.5.30+](https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.30) 的上下文进度条与百分比采用官方 `used_percentage`,以实际自动压缩阈值为准。`50% (400k/1M raw)` 中的 1M 是模型原始容量,不是压缩阈值。旧会话或官方百分比缺失、无效时,有 token 计数就按 `total_input_tokens / context_window_size` 计算。双窗口配额会分开显示各自的倒计时,例如 `Usage ████████░░ 82% (↻ 1h 52m) |  █░░░░░░░░░ 13% (↻ 4d 21h)`。例如已用 400k、原始容量 1M、压缩阈值 800k 时，新会话显示 50%，旧版会话显示 40%。
- `show_tokens` 和 `show_token_speed` 通过 `node:sqlite` 支持 Bun 1.4+、Node 22.13+ 或 23.4+，更旧的 Bun 或 Node 只会跳过这一行。使用 Node 时，要在会话空闲时显示这一行，需要 Node 22.15+、23.10+ 或 24+。输出示例为 `Tokens 100k [in 83k (96% cached) · out 17k]` 接 `TTFT 3.9s │ 104 tok/s`。总量是最近一次回复之后的上下文大小。`out` 是其中由模型生成的部分,从上次上下文压缩之后算起;`in` 是其余内容,例如你的消息、文件和工具结果。百分比是最近一次请求的缓存命中率,即它发送的输入有多少是从提示缓存读取的(70% 及以上为绿色,30% 及以上为黄色)。使用 Orchestrator 模型时,在规划模型和执行模型之间切换会让命中率和总量跳动,因为两个模型各有自己的缓存和提示词;这时行首会标出作答的模型,例如 `Hydrogen High │ Tokens …`(终端足够宽时)。如果 `~/.gemini/antigravity-cli/settings.json` 同时设置了 `orchestrator.planner` 和 `orchestrator.executor`，且两者模型家族不同，模型名前还会标出角色：作答模型与规划模型同一家族时为 `↳ Plan · Neon High`，与执行模型同一家族时为 `↳ Exec · Hydrogen High`。比较时忽略 effort，所以规划模型设为 `Gemini 4 Neon (Low)` 也能匹配 `Neon High` 的回答；同一模型的显示名、CLI ID（如 `gemini-4-neon-low`）和 `gemini-api://…/models/<id>` URI 互相匹配。CLI 1.6 显示的无版本号名称（如 `Gemini Neon`）也能匹配带版本号的 `Gemini 4 Neon`。任一项缺失或不是纯模型名、两者家族相同，或作答模型与两者都不匹配或同时匹配时，不标角色。HUD 只读这个文件，用 `agy --settings` 给单个会话传入的设置它看不到。文件可以含注释和尾逗号，与 CLI 一致。HUD 每次重绘都按文件当前内容判断：会话打开期间修改 planner 或 executor，若 CLI 没有在该会话里应用新设置，角色可能与实际不符，重开会话即可。这些数不跨请求累加。输入与输出的划分由每次请求的大小推算,回退或小幅压缩之后 `out` 可能偏大。总量可能比 Context 那一段略小,因为后者用的是 CLI 自己的计数。输出速度是纯吐字速度:输出 token(含思考 token)除以生成耗时加 1 秒,不含 TTFT 和工具执行。多加的 1 秒折算首个流式分块一次带来、生成耗时里没有计入的那批 token。生成不足 0.5 秒的回复太短,测不准,这时沿用本会话里同一模型最近一次测到的速度,没有就不显示。速度放在行尾以免宽度变化挤动其他字段。终端较窄时,先去掉角色后面的模型名、保留角色(如 `↳ Exec │ Tokens …`),再去掉角色,再去掉 Orchestrator 的模型名,再把计数缩短为 `Tokens 100k (96% hit)`,然后依次省略 TTFT 和速度。单行模式使用这个短写法,带速度、不带 TTFT,空间不够时先省略速度再省略计数。这两个选项在首次模型回复后出现，读取 `~/.gemini/antigravity-cli/conversations/<conversation_id>.db`，`agy-hud` 不保存 token 数据。SQLite 可能更新已有的共享索引，见[隐私与安全](#隐私与安全)。
