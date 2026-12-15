import { cliAtLeast } from "./cliVersion";
import { Config } from "./config";
import { truncateColumns, visibleLen } from "./ansi";
import { Cache, CachedQuotaBucket, formatQuotaAmount, isUnsetResetTime, matchModel, usagePercent as quotaUsagePercent, validQuotaAmount } from "./quota";
import { sanitizeTitleText } from "./summary";
import type { TokenMetrics } from "./tokenMetrics";
import path from "node:path";

const colorReset = "\x1b[0m";
const colorBlue = "\x1b[34m";
const colorGreen = "\x1b[32m";
const colorYellow = "\x1b[33m";
const colorCyan = "\x1b[36m";
const colorMagenta = "\x1b[35m";
const colorRed = "\x1b[31m";
const colorOrange = "\x1b[38;5;208m";
const colorMuted = "\x1b[90m";
const colorTitleHighlight = "\x1b[1;97m";

export interface Payload {
  cwd?: string;
  session_id?: string;
  conversation_id?: string;
  conversation_title?: string;
  version?: string;
  transcript_path?: string;
  email?: string;
  model?: {
    id?: string;
    display_name?: string;
    effort?: string;
  };
  context_window?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    context_window_size?: number;
    used_percentage?: number;
    remaining_percentage?: number;
    current_usage?: unknown;
  };
  quota?: Record<string, OfficialQuotaBucket>;
  agent_state?: string;
  // The Shift+Tab agent mode, Antigravity CLI 1.3.5+. Absent in the default mode.
  cycle_mode?: unknown;
  plan_tier?: string;
  terminal_width?: number;
  vcs?: {
    type?: string;
    branch?: string;
    root?: string;
  };
  workspace?: {
    current_dir?: string;
    project_dir?: string;
  };
  cost?: {
    total_usd?: number;
    subagent_usd?: number;
    estimated?: boolean;
  };
}

interface OfficialQuotaBucket extends CachedQuotaBucket {
  reset_in_seconds?: number;
}

type QuotaWindowDisplay = {
  label: string;
  reset: string;
} & ({ usagePct: number; remainingAmount?: never } | { usagePct?: never; remainingAmount: number });

interface QuotaDisplay {
  selected: QuotaWindowDisplay | null;
  windows: QuotaWindowDisplay[];
}

export interface OrchestratorConfig {
  planner?: string;
  executor?: string;
}

export interface RenderOptions {
  config: Config;
  quota?: Cache | null;
  tokenMetrics?: TokenMetrics | null;
  gitBranch?: string;
  resolvedTitle?: string;
  orchestrator?: OrchestratorConfig | null;
  now?: Date;
}

const effortLabels = new Map([["low", "Low"], ["medium", "Med"], ["high", "High"], ["xhigh", "XHigh"], ["max", "Max"]]);

export function shortModelName(display: string, effort?: string): string {
  let short = display.split("Gemini").join("");
  short = short.split("Claude").join("");
  short = short.split("Thinking").join("");
  short = short.split("Orchestrator").join("Orch");
  short = short.split("(").join("");
  short = short.split(")").join("");
  short = short.split("Medium").join("Med");
  short = short.trim().split(/\s+/).filter(Boolean).join(" ");
  const suffix = short !== "" && effort !== undefined && !/(?:^|[\s_-])(?:low|med(?:ium)?|(?:extra[ -]?)?high|x[ -]?high|max|extra)$/i.test(short)
    ? effortLabels.get(effort) : undefined;
  const nameWidth = suffix === undefined ? 18 : 17 - suffix.length;
  if (visibleLen(short) > nameWidth) {
    short = `${truncateColumns(short, nameWidth - 3)}...`;
  }
  return suffix === undefined ? short : `${short} ${suffix}`;
}

export function formatCost(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) {
    return "$0.00";
  }
  if (usd >= 0.01) {
    return `$${usd.toFixed(2)}`;
  }
  if (usd >= 0.001) {
    return `$${usd.toFixed(3)}`;
  }
  return "<$0.001";
}

const titleColumns = 24;

function renderTitle(raw: unknown, config: Config, maxColsOverride?: number): string {
  if (!config.showTitle || typeof raw !== "string") return "";
  const text = sanitizeTitleText(raw);
  if (visibleLen(text) === 0) return "";
  const highPriority = config.titlePriority === "high";
  const prefix = highPriority ? withIcon(config, " ", "") : "";
  const prefixLen = visibleLen(prefix);
  const maxCols = maxColsOverride ?? config.titleMaxColumns ?? titleColumns;
  const limit = Math.max(2, maxCols - prefixLen);
  const clipped = visibleLen(text) > limit ? `${truncateColumns(text, Math.max(1, limit - 1))}…` : text;
  return colorize(prefix + clipped, highPriority ? colorTitleHighlight : colorMuted, config.color);
}

function fitTitleWithParts(
  baseParts: string[],
  rawTitle: unknown,
  config: Config,
  width: number,
  trailingParts: string[],
  minCols: number
): string {
  const natural = visibleLen(renderTitle(rawTitle, config));
  if (natural === 0) return "";
  const nonEmptyBase = baseParts.filter(Boolean);
  const nonEmptyTrailing = trailingParts.filter(Boolean);
  const withoutTitle = joinHeader(...nonEmptyBase, ...nonEmptyTrailing);
  const sepLen = withoutTitle ? 3 : 0;
  const avail = width - visibleLen(withoutTitle) - sepLen;
  if (avail < Math.min(minCols, natural)) return "";
  const cap = Math.min(config.titleMaxColumns ?? titleColumns, avail);
  const rendered = renderTitle(rawTitle, config, cap);
  if (!rendered) return "";
  const candidate = joinHeader(...nonEmptyBase, rendered, ...nonEmptyTrailing);
  return visibleLen(candidate) <= width ? candidate : "";
}

function renderCost(cost: Payload["cost"], config: Config): string {
  const usd = cost?.total_usd;
  if (!config.showCost || typeof usd !== "number" || !Number.isFinite(usd) || usd < 0) return "";
  return colorize(`${cost?.estimated === true ? "~" : ""}${formatCost(usd)}`, colorCyan, config.color);
}

interface RoleModelSpec {
  short: string;
  family: string;
  effort?: string;
}

interface OrchestratorRoles {
  fullBadge: string;
  compactBadge: string;
  plannerSpec: RoleModelSpec | null;
  executorSpec: RoleModelSpec | null;
  plannerFamily: string;
  executorFamily: string;
}

function isOrchestratorSession(modelDisplay: string, modelId?: string): boolean {
  return /orchestrator/i.test(modelDisplay) || /orchestrator/i.test(modelId ?? "");
}

function defaultOrchestratorPreset(modelDisplay: string, modelId?: string): { plannerFamily: string; executorFamily: string } | null {
  const fromDisplay = modelDisplay.match(/orchestrator\s*\(([^)]+)\)/i);
  if (fromDisplay) {
    const family = sanitizeTitleText(fromDisplay[1]).trim();
    if (family !== "" && /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,31}$/.test(family)) {
      return { plannerFamily: family, executorFamily: "Hydrogen" };
    }
  }
  const id = (modelId ?? "").trim().toLowerCase();
  if (id === "gemini-pro-orchestrator") {
    return { plannerFamily: "Carbon", executorFamily: "Hydrogen" };
  }
  const fromId = id.match(/^gemini-pro-orchestrator-([a-z0-9]+)$/);
  if (fromId) {
    return { plannerFamily: title(fromId[1]), executorFamily: "Hydrogen" };
  }
  return null;
}

function extractFamily(base: string): string {
  const trimmed = base.trim();
  const gemini4 = trimmed.match(/^4\s+(.+)$/);
  return gemini4 ? gemini4[1].trim() : trimmed;
}

function parseRoleModelSpec(raw: string | undefined): RoleModelSpec | null {
  if (typeof raw !== "string" || /[\x00-\x1f\x7f]/.test(raw)) return null;
  let candidate = raw.trim();
  if (candidate === "") return null;

  if (/^gemini-api:\/\//i.test(candidate)) {
    const uriMatch = candidate.match(/^gemini-api:\/\/[^?#\s]+\/models\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})$/i);
    if (!uriMatch) return null;
    candidate = uriMatch[1];
  }

  // Only accept plain model labels or IDs; never print paths, URLs, emails, or arbitrary text.
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(candidate)) {
    return null;
  }

  if (/^[a-z0-9][a-z0-9._-]*$/i.test(candidate) && candidate.includes("-")) {
    let parts = candidate.split("-").filter(Boolean);
    if (parts.length > 1 && /^(?:gemini|claude)$/i.test(parts[0])) {
      parts = parts.slice(1);
    }
    let effort: string | undefined;
    if (parts.length > 1) {
      const tail = parts[parts.length - 1].toLowerCase();
      const mapped = tail === "med" ? "Med" : effortLabels.get(tail);
      if (mapped !== undefined) {
        effort = mapped;
        parts = parts.slice(0, -1);
      }
    }
    const words: string[] = [];
    for (let i = 0; i < parts.length; i++) {
      const cur = parts[i].toLowerCase();
      if (cur === "gpt" && parts[i + 1]?.toLowerCase() === "oss") {
        words.push("GPT-OSS");
        i += 1;
        continue;
      }
      if (/^[0-9.]+$/.test(parts[i])) {
        words.push(parts[i]);
      } else if (cur === "gpt" || cur === "oss") {
        words.push(cur.toUpperCase());
      } else {
        words.push(title(parts[i]));
      }
    }
    const base = words.join(" ").trim();
    if (base === "") return null;
    const short = effort ? `${base} ${effort}` : base;
    return { short, family: extractFamily(base), effort };
  }

  const short = shortModelName(candidate);
  if (short === "") return null;
  const effortMatch = short.match(/^(.*?)\s+(Low|Med|High|XHigh|Max)$/);
  const base = effortMatch ? effortMatch[1].trim() : short;
  const effort = effortMatch ? effortMatch[2] : undefined;
  return { short, family: extractFamily(base), effort };
}

function compactFamilyName(family: string): string {
  return /^hydrogen$/i.test(family.trim()) ? "Hydro" : family.trim();
}

function boundOrchBadge(badge: string): string {
  return visibleLen(badge) <= 22 ? badge : `${truncateColumns(badge, 20)}…)`;
}

function boundCompactOrchBadge(badge: string): string {
  return visibleLen(badge) <= 18 ? badge : `${truncateColumns(badge, 15)}...`;
}

function resolveOrchestratorRoles(modelDisplay: string, modelId: string | undefined, cfg?: OrchestratorConfig | null): OrchestratorRoles {
  const plannerSpec = parseRoleModelSpec(cfg?.planner);
  const executorSpec = parseRoleModelSpec(cfg?.executor);
  const preset = defaultOrchestratorPreset(modelDisplay, modelId);
  const plannerFamily = plannerSpec?.family || preset?.plannerFamily || "";
  const executorFamily = executorSpec?.family || preset?.executorFamily || "";

  let fullBadge = "Orch";
  if (plannerFamily !== "" || executorFamily !== "") {
    if (plannerFamily !== "" && executorFamily !== "" && plannerFamily.toLowerCase() === executorFamily.toLowerCase()) {
      const fam = compactFamilyName(plannerFamily);
      if (plannerSpec?.effort && executorSpec?.effort && plannerSpec.effort !== executorSpec.effort) {
        fullBadge = boundOrchBadge(`Orch (${fam} ${plannerSpec.effort}/${executorSpec.effort})`);
      } else {
        fullBadge = boundOrchBadge(`Orch (${fam})`);
      }
    } else {
      const p = compactFamilyName(plannerFamily || "?");
      const e = compactFamilyName(executorFamily || "Hydrogen");
      fullBadge = boundOrchBadge(`Orch (${p}/${e})`);
    }
  }

  const compactBadge = plannerFamily !== ""
    ? boundCompactOrchBadge(`Orch ${compactFamilyName(plannerFamily)}`)
    : "Orch";

  return { fullBadge, compactBadge, plannerSpec, executorSpec, plannerFamily, executorFamily };
}

function resolveSubmodelLabels(answeredModel: string, roles: OrchestratorRoles | null): { fullLabel: string; arrowLabel: string; plainLabel: string } {
  const answered = parseRoleModelSpec(answeredModel);
  const plainLabel = answered?.short || shortModelName(answeredModel);
  let role: "Plan" | "Exec" | null = null;
  if (roles && answered) {
    if (roles.plannerSpec && roles.executorSpec) {
      const ansShort = answered.short.toLowerCase();
      const matchesPlan = ansShort === roles.plannerSpec.short.toLowerCase();
      const matchesExec = ansShort === roles.executorSpec.short.toLowerCase();
      if (matchesPlan && !matchesExec) {
        role = "Plan";
      } else if (matchesExec && !matchesPlan) {
        role = "Exec";
      } else if (
        !matchesPlan &&
        !matchesExec &&
        roles.plannerFamily !== "" &&
        roles.executorFamily !== "" &&
        roles.plannerFamily.toLowerCase() !== roles.executorFamily.toLowerCase()
      ) {
        if (answered.family.toLowerCase() === roles.plannerFamily.toLowerCase()) {
          role = "Plan";
        } else if (answered.family.toLowerCase() === roles.executorFamily.toLowerCase()) {
          role = "Exec";
        }
      }
    } else if (
      roles.plannerFamily !== "" &&
      roles.executorFamily !== "" &&
      roles.plannerFamily.toLowerCase() !== roles.executorFamily.toLowerCase()
    ) {
      if (answered.family.toLowerCase() === roles.plannerFamily.toLowerCase()) {
        role = "Plan";
      } else if (answered.family.toLowerCase() === roles.executorFamily.toLowerCase()) {
        role = "Exec";
      }
    }
  }
  const arrowLabel = `↳ ${plainLabel}`;
  const fullLabel = role ? `↳ ${role} · ${plainLabel}` : arrowLabel;
  return { fullLabel, arrowLabel, plainLabel };
}

export function render(payload: Payload, opts: RenderOptions): string {
  const config = opts.config;
  const width = (payload.terminal_width ?? 0) <= 0 ? 80 : payload.terminal_width!;
  const modelDisplay = payload.model?.display_name || payload.model?.id || "Gemini";
  const isOrch = isOrchestratorSession(modelDisplay, payload.model?.id);
  const orchRoles = isOrch ? resolveOrchestratorRoles(modelDisplay, payload.model?.id, opts.orchestrator) : null;
  const modeSuffix = renderMode(payload.cycle_mode, config);
  const compactModelSegment = renderModelSegment(
    orchRoles ? orchRoles.compactBadge : shortModelName(modelDisplay, payload.model?.effort),
    payload.plan_tier ?? "",
    config
  ) + modeSuffix;
  const fullModelSegment = orchRoles && orchRoles.fullBadge !== orchRoles.compactBadge
    ? renderModelSegment(orchRoles.fullBadge, payload.plan_tier ?? "", config) + modeSuffix
    : compactModelSegment;
  const ctxPct = contextPercent(payload);
  const stateLabel = state(payload.agent_state ?? "");
  const quota = quotaInfo(opts.quota, modelDisplay, payload.quota, opts.now ?? new Date());
  const rawTitle = opts.resolvedTitle !== undefined ? opts.resolvedTitle : payload.conversation_title;
  if (config.multiline) {
    return renderMultiline(payload, config, width, compactModelSegment, fullModelSegment, ctxPct, quota, opts.gitBranch ?? "", stateLabel, opts.tokenMetrics ?? null, rawTitle, orchRoles);
  }
  return renderSingleLine(payload, config, width, compactModelSegment, fullModelSegment, ctxPct, quota, stateLabel, opts.tokenMetrics ?? null, rawTitle);
}

function renderMultiline(payload: Payload, config: Config, width: number, compactModelSegment: string, fullModelSegment: string, ctxPct: number, quota: QuotaDisplay, branch: string, stateLabel: string, tokenMetrics: TokenMetrics | null, rawTitle: unknown, orchRoles: OrchestratorRoles | null): string {
  const modelPart = colorize(compactModelSegment, colorBlue, config.color);
  const fullModelPart = fullModelSegment !== compactModelSegment ? colorize(fullModelSegment, colorBlue, config.color) : modelPart;
  const cwdPart = config.showCWD && payload.cwd ? colorize(withIcon(config, " ", "") + path.basename(payload.cwd), colorYellow, config.color) : "";
  const gitPart = config.showGitBranch && branch !== "" ? colorize(renderGitSegment(branch, config), colorMagenta, config.color) : "";
  const line1Parts = [modelPart, cwdPart, gitPart].filter(Boolean);
  const stateText = config.showAgentState ? colorize(stateLabel, stateColor(stateLabel), config.color) : "";
  const titleText = renderTitle(rawTitle, config);
  const costText = renderCost(payload.cost, config);
  let line1 = joinHeader(...line1Parts, titleText, stateText, costText);
  if (config.titlePriority === "high" && titleText !== "") {
    // High-priority summaries stay visible across narrow windows: drop cost first, then shrink the
    // summary dynamically, then give up cwd and branch before ever dropping the summary itself.
    if (visibleLen(line1) > width) {
      line1 = joinHeader(...line1Parts, titleText, stateText);
    }
    if (visibleLen(line1) > width) {
      const fitted = fitTitleWithParts(line1Parts, rawTitle, config, width, [stateText], 18);
      if (fitted) line1 = fitted;
    }
    if (visibleLen(line1) > width) {
      const noCwd = [modelPart, gitPart].filter(Boolean);
      const fullNoCwd = joinHeader(...noCwd, titleText, stateText);
      line1 = visibleLen(fullNoCwd) <= width ? fullNoCwd : (fitTitleWithParts(noCwd, rawTitle, config, width, [stateText], 12) || line1);
    }
    if (visibleLen(line1) > width) {
      const fitted = fitTitleWithParts([modelPart], rawTitle, config, width, [stateText], 12);
      if (fitted) line1 = fitted;
    }
    if (visibleLen(line1) > width) {
      const fitted = fitTitleWithParts([modelPart], rawTitle, config, width, [], 12);
      if (fitted) line1 = fitted;
    }
    if (visibleLen(line1) > width) {
      line1 = joinHeader(modelPart, stateText);
    }
    if (visibleLen(line1) > width) {
      line1 = modelPart;
    }
  } else {
    // The title is the first thing given up, then cost, then the rest in their existing order.
    line1Parts.push(stateText);
    if (visibleLen(line1) > width) {
      line1 = joinHeader(...line1Parts, costText);
    }
    if (visibleLen(line1) > width) {
      line1 = joinHeader(...line1Parts);
    }
    if (visibleLen(line1) > width) {
      line1 = joinHeader(modelPart, gitPart, stateText);
    }
    if (visibleLen(line1) > width) {
      line1 = joinHeader(modelPart, stateText);
    }
    if (visibleLen(line1) > width) {
      line1 = modelPart;
    }
  }
  // The expanded Orchestrator pair badge only uses spare columns, never
  // displacing title, cost, cwd, or branch on narrower terminals.
  if (fullModelPart !== modelPart && line1.startsWith(modelPart)) {
    const upgraded = fullModelPart + line1.slice(modelPart.length);
    if (visibleLen(upgraded) <= width) {
      line1 = upgraded;
    }
  }
  line1 = fit(line1, width);

  let ctx = "Context ";
  if (config.showProgressBar) {
    ctx += `${progressBar(ctxPct, 10, config.color)} `;
  }
  ctx += contextValue(config, payload, ctxPct);

  let line2 = joinHeader(ctx, usageLabel(config, quota, true));
  if (config.showQuotaLabels && visibleLen(line2) > width) {
    line2 = joinHeader(ctx, usageLabel(config, quota, true, false));
  }
  if (visibleLen(line2) > width) {
    const usageNoBar = usageLabel(config, quota, false);
    const usageNoBarNoLabels = config.showQuotaLabels ? usageLabel(config, quota, false, false) : usageNoBar;
    line2 = joinHeader(`Context ${contextValue(config, payload, ctxPct)}`, usageNoBar);
    if (config.showQuotaLabels && visibleLen(line2) > width) {
      line2 = joinHeader(`Context ${contextValue(config, payload, ctxPct)}`, usageNoBarNoLabels);
    }
    if (visibleLen(line2) > width) {
      line2 = joinHeader(`Context ${formatInt(ctxPct)}%`, usageNoBar);
    }
    if (config.showQuotaLabels && visibleLen(line2) > width) {
      line2 = joinHeader(`Context ${formatInt(ctxPct)}%`, usageNoBarNoLabels);
    }
  }
  if (visibleLen(line2) > width) {
    let coreUsage = "";
    if (quota.selected) {
      coreUsage = `Use ${usageValue(config, quota.selected)}`;
    }
    line2 = join(`Ctx ${formatInt(ctxPct)}%`, coreUsage);
  }
  if (visibleLen(line2) > width) {
    line2 = `${formatInt(ctxPct)}%`;
  }
  line2 = fit(line2, width);
  const line3 = renderTokenLine(tokenMetrics, config, width, payload.model?.display_name || payload.model?.id || "", orchRoles);
  return line3 !== "" ? `${line1}\n${line2}\n${line3}` : `${line1}\n${line2}`;
}

function renderSingleLine(payload: Payload, config: Config, width: number, compactModelSegment: string, fullModelSegment: string, ctxPct: number, quota: QuotaDisplay, stateLabel: string, tokenMetrics: TokenMetrics | null, rawTitle: unknown): string {
  const coloredBadge = colorize(compactModelSegment, colorBlue, config.color);
  const fullColoredBadge = fullModelSegment !== compactModelSegment ? colorize(fullModelSegment, colorBlue, config.color) : coloredBadge;
  const ctx = `Ctx ${contextValue(config, payload, ctxPct)}`;
  let tokens = tokenDetail(payload);
  if (tokens !== "" && config.contextValue === "percent") {
    tokens = colorize(tokens, colorMuted, config.color);
  } else {
    tokens = "";
  }
  // Choose the normal layout first. Labels and expanded Orchestrator pairs may use spare columns,
  // never columns reserved for the title, bar, token details, speed, or countdowns.
  const usage = colorize(usageLabel(config, quota, false, false), colorMuted, config.color);
  const fitUsage = (parts: string[]): string | null => {
    let line = join(...parts);
    if (visibleLen(line) > width) return null;
    const next = [...parts];
    if (config.showQuotaLabels && usage) {
      const index = next.indexOf(usage);
      if (index >= 0) {
        const candidateParts = [...next];
        candidateParts[index] = colorize(usageLabel(config, quota, false), colorMuted, config.color);
        const labeled = join(...candidateParts);
        if (visibleLen(labeled) <= width) {
          next[index] = candidateParts[index];
          line = labeled;
        }
      }
    }
    if (fullColoredBadge !== coloredBadge && next[0] === coloredBadge) {
      const candidateParts = [...next];
      candidateParts[0] = fullColoredBadge;
      const expanded = join(...candidateParts);
      if (visibleLen(expanded) <= width) {
        line = expanded;
      }
    }
    return line;
  };
  const stateText = config.showAgentState ? colorize(stateLabel, stateColor(stateLabel), config.color) : "";
  const costText = renderCost(payload.cost, config);
  const titleText = renderTitle(rawTitle, config);
  const { single: tokText, speed: speedText } = tokenParts(tokenMetrics, config);
  let bar = "";
  if (config.showProgressBar) {
    bar = progressBar(ctxPct, 10, config.color);
  }
  if (config.titlePriority === "high" && titleText !== "") {
    // Cost goes first, then the title shrinks, then the details go. Context and Usage outrank the
    // title: where it does not fit beside them, the levels below leave it out.
    const natural = visibleLen(titleText);
    const high: Array<[number, string[], string[]]> = [
      [natural, [coloredBadge, ctx, tokens, bar, usage, tokText, speedText], [stateText, costText]],
      [18, [coloredBadge, ctx, tokens, bar, usage, tokText, speedText], [stateText]],
      [18, [coloredBadge, ctx, tokens, bar, usage, tokText], [stateText]],
      [18, [coloredBadge, ctx, tokens, bar, usage], [stateText]],
      [18, [coloredBadge, ctx, bar, usage], [stateText]],
      [12, [coloredBadge, ctx, usage], [stateText]]
    ];
    for (const [minCols, before, after] of high) {
      const avail = width - visibleLen(join(...before, ...after)) - 2;
      if (avail < Math.min(minCols, natural)) continue;
      const line = fitUsage([...before, renderTitle(rawTitle, config, Math.min(config.titleMaxColumns, avail)), ...after]);
      if (line !== null) return line;
    }
  }
  const levels = [
    [coloredBadge, ctx, tokens, bar, usage, tokText, speedText, config.titlePriority === "high" ? "" : titleText, stateText, costText],
    [coloredBadge, ctx, tokens, bar, usage, tokText, speedText, stateText, costText],
    [coloredBadge, ctx, tokens, bar, usage, tokText, stateText, costText],
    [coloredBadge, ctx, tokens, bar, usage, stateText, costText],
    [coloredBadge, ctx, tokens, bar, usage, stateText],
    [coloredBadge, ctx, bar, usage, stateText],
    [coloredBadge, ctx, usage, stateText],
    [coloredBadge, ctx, stateText],
    [ctx, stateText],
    [`${formatInt(ctxPct)}%`, stateLabel]
  ];
  for (const parts of levels) {
    const line = fitUsage(parts);
    if (line !== null) return line;
  }
  return fit(`${formatInt(ctxPct)}% ${stateLabel}`, width);
}

function tokenParts(metrics: TokenMetrics | null, config: Config) {
  let full = "", short = "", bare = "", single = "";
  const pos = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
  if (config.showTokens && metrics) {
    const inp = pos(metrics.inputTokens), out = pos(metrics.outputTokens), ratio = metrics.cacheHitRatio;
    if (inp + out > 0) {
      bare = `Tokens ${formatTokens(inp + out)}`;
      const pct = typeof ratio === "number" && Number.isFinite(ratio) ? clampInt(Math.trunc(ratio * 100 + 0.5)) : null;
      const paint = (text: string) => pct === null ? "" : ` ${colorize(`(${formatInt(pct)}% ${text})`, hitColor(pct), config.color)}`;
      full = `${bare} [in ${formatTokens(inp)}${paint("cached")} · out ${formatTokens(out)}]`;
      short = `${bare}${paint("hit")}`;
      single = colorize(pct === null ? bare : `${bare} (${formatInt(pct)}% hit)`, colorMuted, config.color);
    }
  }
  const ttftVal = config.showTokenSpeed ? pos(metrics?.ttftSeconds) : 0;
  const tpsVal = config.showTokenSpeed ? pos(metrics?.tokensPerSecond) : 0;
  const ttft = ttftVal > 0 ? colorize(`TTFT ${ttftVal.toFixed(1)}s`, colorMuted, config.color) : "";
  const speed = tpsVal > 0 ? colorize(`${tpsVal >= 10 ? Math.round(tpsVal) : tpsVal.toFixed(1)} tok/s`, colorCyan, config.color) : "";
  return { full, short, bare, single, ttft, speed };
}

function hitColor(pct: number): string {
  return pct >= 70 ? colorGreen : pct >= 30 ? colorYellow : colorMuted;
}

// Speed comes last so its changing width never shifts the other fields.
function renderTokenLine(metrics: TokenMetrics | null, config: Config, width: number, sessionModel: string, orchRoles: OrchestratorRoles | null): string {
  const { full, short, bare, ttft, speed } = tokenParts(metrics, config);
  const line = joinHeader(full, ttft, speed);
  // An Orchestrator alternates two models with their own caches, so its numbers jump at each switch.
  const subLabels = line !== "" && config.showModel && metrics?.model && (orchRoles !== null || /orchestrator/i.test(sessionModel))
    ? resolveSubmodelLabels(metrics.model, orchRoles)
    : null;
  const fullLabel = subLabels ? colorize(subLabels.fullLabel, colorBlue, config.color) : "";
  const arrowLabel = subLabels && subLabels.arrowLabel !== subLabels.fullLabel
    ? colorize(subLabels.arrowLabel, colorBlue, config.color)
    : "";
  const plainLabel = subLabels ? colorize(subLabels.plainLabel, colorBlue, config.color) : "";
  const candidates = [
    fullLabel !== "" ? joinHeader(fullLabel, line) : "",
    arrowLabel !== "" ? joinHeader(arrowLabel, line) : "",
    plainLabel !== "" ? joinHeader(plainLabel, line) : "",
    line,
    joinHeader(short, ttft, speed),
    joinHeader(short, speed),
    short,
    bare || joinHeader(ttft, speed),
    speed
  ].filter(Boolean);
  for (const candidate of candidates) if (visibleLen(candidate) <= width) return candidate;
  return candidates.length > 0 ? fit(candidates[candidates.length - 1], width) : "";
}

function renderModelSegment(shortModel: string, rawPlan: string, config: Config): string {
  const trimmed = rawPlan.trim();
  const knownTier = trimmed.match(/^(?:Google AI\s+)?(Pro|Ultra|Free)$/i);
  const plan = knownTier ? title(knownTier[1]) : "Plan ?";
  if (config.showModel && shortModel !== "") {
    return `${withIcon(config, " ", "")}${shortModel} | ${renderPlan(plan, config)}`;
  }
  if (plan === "Pro") {
    return `${withIcon(config, " ", "")}${renderPlan(plan, config)} Tier`;
  }
  return `${withIcon(config, " ", "")}${plan}`;
}

// A Map, so a value such as "constructor" cannot resolve to an inherited property.
const modeLabels = new Map<string, [string, string]>([
  ["plan", ["Plan", colorCyan]],
  ["accept-edits", ["Accept Edits", colorYellow]],
  ["auto", ["Auto", colorOrange]]
]);

// The mode is a session setting like the model and plan, so it closes the model segment rather than
// sitting beside the agent state, which changes every turn. It comes last in that segment, so its own
// colour ends where the segment's blue would have ended anyway. An unknown mode still shows, but only
// when it is a plain identifier: the value comes from the CLI and is never printed raw.
function renderMode(raw: unknown, config: Config): string {
  if (!config.showMode || typeof raw !== "string") return "";
  const mode = raw.toLowerCase();
  if (mode === "" || mode === "default") return "";
  const known = modeLabels.get(mode);
  if (known) return ` | ${colorize(known[0], known[1], config.color)}`;
  if (!/^[a-z][a-z0-9-]{0,23}$/.test(mode)) return "";
  const label = mode.split("-").filter(Boolean).map(title).join(" ");
  return ` | ${colorize(label, colorYellow, config.color)}`;
}

function renderPlan(plan: string, config: Config): string {
  if (plan === "Pro") {
    return `${withIcon(config, " ", "")}Pro`;
  }
  return plan;
}

function renderGitSegment(branch: string, config: Config): string {
  if (branch === "git") {
    return `${withIcon(config, " ", "")}git`;
  }
  return `${withIcon(config, " ", "")}${branch}`;
}

function resetSuffix(config: Config, reset: string): string {
  return ` ${withIcon(config, "↻ ", "")}Reset ${reset}`;
}

function inlineResetSuffix(config: Config, reset: string): string {
  if (reset === "") {
    return "";
  }
  return ` (${withIcon(config, "↻ ", "")}${reset})`;
}

function withIcon(config: Config, icon: string, fallback: string): string {
  return config.showIcons ? icon : fallback;
}

function quotaInfo(cache: Cache | null | undefined, modelDisplay: string, officialQuota: Record<string, OfficialQuotaBucket> | undefined, now: Date): QuotaDisplay {
  const cachedBuckets = liveCachedBuckets(cache, now);
  if (cachedBuckets !== null) {
    // Which buckets apply is the plan's call, and a payload carrying Gemini quota states it for this
    // session; a cache read under another plan must not decide it. A payload without Gemini quota says
    // nothing about Argon, so then the cache is all there is.
    const merged = mergeQuotaBuckets(officialQuota ?? {}, cachedBuckets, now, cache?.timestamp);
    const plan = officialQuota && geminiPlanKeys.some(key => Object.prototype.hasOwnProperty.call(officialQuota, key)) ? officialQuota : merged;
    const mergedInfo = officialQuotaInfo(merged, modelDisplay, now, plan);
    if (mergedInfo !== null) {
      return mergedInfo;
    }
  }
  const cacheInfo = cacheQuotaInfo(cache, modelDisplay, now);
  const official = officialQuotaInfo(officialQuota, modelDisplay, now);
  if (official !== null) {
    const blocksLegacy5h = officialQuota && officialQuotaKeys(modelDisplay, officialQuota).some(({ key, label }) =>
      label === "5h" && officialQuota[key]?.disabled === true);
    if (official.selected && cacheInfo?.selected && !blocksLegacy5h && cacheIsFresh(cache, now)) {
      return mergeFreshCacheQuota(official, cacheInfo);
    }
    return official;
  }
  if (cacheInfo !== null) {
    return cacheInfo;
  }
  return noQuota();
}

function cacheQuotaInfo(cache: Cache | null | undefined, modelDisplay: string, now: Date): QuotaDisplay | null {
  const [quota, ok] = matchModel(cache, modelDisplay);
  if (!ok || quota === null) {
    return null;
  }
  const deadline = typeof quota.resetTime === "string" ? Date.parse(quota.resetTime) : NaN;
  if (!(deadline > now.getTime() || (isUnsetResetTime(deadline) && quota.remainingFraction === 1))) return null;
  const usagePct = quotaUsagePercent(quota);
  const reset = usagePct > 0 ? formatResetClock(quota.resetTime) : "";
  return quotaDisplay([{ label: "", usagePct, reset }]);
}

// Allow clock and serialization skew when comparing two window deadlines.
const windowResetDriftMs = 60 * 1000;

// The buckets a `/usage` refresh cached, minus any whose window has already reset: such a reading
// describes a window that no longer exists. Untouched buckets (remaining_fraction === 1) with an
// unset sentinel reset_time (Unix epoch 0 or Go zero time) are kept as live 100% readings with no
// countdown; consumed buckets with a sentinel reset_time or out-of-range values are dropped.
function liveCachedBuckets(cache: Cache | null | undefined, now: Date): Record<string, OfficialQuotaBucket> | null {
  if (!cache?.quota || typeof cache.quota !== "object") {
    return null;
  }
  const live: Record<string, OfficialQuotaBucket> = {};
  for (const [key, bucket] of Object.entries(cache.quota)) {
    if (!bucket) continue;
    if (bucket.disabled === true) {
      if (cacheIsFresh(cache, now)) live[key] = { disabled: true };
      continue;
    }
    const remaining = bucket.remaining_fraction;
    const amount = bucket.remaining_amount;
    const reset = typeof bucket.reset_time === "string" ? Date.parse(bucket.reset_time) : Number.NaN;
    const fractionValid = typeof remaining === "number" && Number.isFinite(remaining) && remaining >= 0 && remaining <= 1;
    if (!fractionValid && !validQuotaAmount(amount)) continue;
    // The shared cache has no account identity. An undated reading cannot even
    // establish the window it belongs to. Only use such readings from this session.
    if (!Number.isFinite(reset)) continue;
    const reading = { ...(fractionValid ? { remaining_fraction: remaining } : { remaining_amount: amount }), reset_time: bucket.reset_time };
    if (isUnsetResetTime(reset)) {
      if (remaining === 1 || (!fractionValid && cacheIsFresh(cache, now))) {
        live[key] = reading;
      }
      continue;
    }
    if (reset <= now.getTime()) {
      continue;
    }
    // A countdown from now, so a cached window reads like one straight from the payload.
    live[key] = { ...reading, reset_in_seconds: Math.trunc((reset - now.getTime()) / 1000) };
  }
  return Object.keys(live).length > 0 ? live : null;
}

// The payload carries no fetch time, so freshness is read off the quota itself. A payload reading
// whose window has already reset yields to a live cached reading (for an untouched sentinel cache
// with no reset_time of its own, only when the cache's query-start timestamp falls between the ended
// window's reset_time and now). A consumed payload with only a sentinel reset_time and no live
// countdown yields to a cached bucket that has a valid future reset_time. When both readings are
// live and consumed (< 1) and their reset_times differ by more than 60 s in either direction (e.g.
// after a mid-window server reset or an account switch where the shared /usage cache belongs to
// another account), the payload wins, because the shared cache carries no account identity.
// Otherwise two live readings are the same window, and the lower remainder wins. Absolute amounts
// follow the same rules, except that a live payload amount stands against a cached amount with no
// valid reset. A live amount and a live percentage cannot be compared, so there the payload stands.
function mergeQuotaBuckets(
  official: Record<string, OfficialQuotaBucket>,
  cached: Record<string, OfficialQuotaBucket>,
  now: Date,
  cacheTimestamp?: unknown
): Record<string, OfficialQuotaBucket> {
  const merged: Record<string, OfficialQuotaBucket> = { ...official };
  for (const [key, fromCache] of Object.entries(cached)) {
    const fromPayload = Object.prototype.hasOwnProperty.call(official, key) ? official[key] : undefined;
    // A disabled state in the payload stands, and a cached one cannot overrule a reading from the
    // active account.
    if (fromPayload && (fromPayload.disabled === true || fromCache.disabled === true)) {
      continue;
    }
    const payloadAmount = absoluteReading(fromPayload);
    const cacheAmount = absoluteReading(fromCache);
    if (!fromPayload || (!Number.isFinite(fromPayload.remaining_fraction) && payloadAmount === undefined)) {
      merged[key] = fromCache;
      continue;
    }
    const percentages = payloadAmount === undefined && cacheAmount === undefined;
    const payloadRemaining = payloadAmount ?? fromPayload.remaining_fraction ?? 1;
    const cacheRemaining = cacheAmount ?? fromCache.remaining_fraction ?? 1;
    const payloadReset = typeof fromPayload.reset_time === "string" ? Date.parse(fromPayload.reset_time) : Number.NaN;
    const cacheReset = typeof fromCache.reset_time === "string" ? Date.parse(fromCache.reset_time) : Number.NaN;
    const payloadUnset = isUnsetResetTime(payloadReset);
    const payloadHasLiveSeconds = Number.isFinite(fromPayload.reset_in_seconds) && (fromPayload.reset_in_seconds ?? 0) > 0;
    const payloadHasReset = Number.isFinite(payloadReset) && payloadReset > 0;
    const cacheHasReset = Number.isFinite(cacheReset) && cacheReset > 0;

    if (percentages && payloadRemaining < 1 && payloadUnset && !payloadHasLiveSeconds) {
      if (cacheHasReset) {
        merged[key] = fromCache;
      }
      continue;
    }

    const payloadEnded = payloadHasReset && payloadReset <= now.getTime();
    if (payloadEnded) {
      if (cacheHasReset) {
        merged[key] = fromCache;
      } else if (typeof cacheTimestamp === "string") {
        const cacheTimeMs = Date.parse(cacheTimestamp);
        if (Number.isFinite(cacheTimeMs) && cacheTimeMs >= payloadReset && cacheTimeMs <= now.getTime()) {
          merged[key] = fromCache;
        }
      }
      continue;
    }

    // Two live readings of different kinds cannot be compared, so the payload stands.
    if ((payloadAmount === undefined) !== (cacheAmount === undefined)) {
      continue;
    }

    // A cached amount without a reset cannot be tied to the live payload's window.
    if (!percentages && !cacheHasReset && (payloadHasReset || payloadHasLiveSeconds)) {
      continue;
    }

    // Untouched percentages can report floating deadlines. Absolute balances
    // have no known maximum, so compare their deadlines even when one is zero.
    const compareResets = !percentages || (payloadRemaining < 1 && cacheRemaining < 1);
    if (compareResets && payloadHasReset && cacheHasReset && Math.abs(payloadReset - cacheReset) > windowResetDriftMs) {
      continue;
    }

    // On a tie the cached reading wins too: its countdown is computed from now, the payload's from
    // whenever the CLI last fetched.
    if (cacheRemaining <= payloadRemaining) {
      merged[key] = fromCache;
    }
  }
  return merged;
}

// The amount a bucket is read by: a fraction, where there is one, comes first.
function absoluteReading(bucket: OfficialQuotaBucket | undefined): number | undefined {
  return bucket && !Number.isFinite(bucket.remaining_fraction) && validQuotaAmount(bucket.remaining_amount) ? bucket.remaining_amount : undefined;
}

function cacheIsFresh(cache: Cache | null | undefined, now: Date): boolean {
  if (typeof cache?.timestamp !== "string") {
    return false;
  }
  const cacheTime = new Date(cache.timestamp);
  if (Number.isNaN(cacheTime.getTime())) {
    return false;
  }
  const age = now.getTime() - cacheTime.getTime();
  return age >= 0 && age <= 5 * 60 * 1000;
}

// `plan` is the reading that decides which buckets apply to the model; it defaults to the buckets read.
function officialQuotaInfo(
  officialQuota: Record<string, OfficialQuotaBucket> | undefined,
  modelDisplay: string,
  now: Date,
  plan: Record<string, OfficialQuotaBucket> | undefined = officialQuota
): QuotaDisplay | null {
  if (!officialQuota) {
    return null;
  }
  const keys = officialQuotaKeys(modelDisplay, plan ?? officialQuota);
  const buckets: QuotaWindowDisplay[] = [];
  let sawKnownBucket = false;
  for (const { key, label } of keys) {
    if (!Object.prototype.hasOwnProperty.call(officialQuota, key)) {
      continue;
    }
    sawKnownBucket = true;
    const bucket = officialQuota[key];
    if (!bucket || bucket.disabled === true) continue;
    // Filter after merging so a valid successor can replace an ended window.
    // The relative countdown can be left over from the CLI's previous fetch.
    const deadline = typeof bucket.reset_time === "string" ? Date.parse(bucket.reset_time) : NaN;
    if (deadline > 0 && deadline <= now.getTime()) continue;
    if (Number.isFinite(bucket.remaining_fraction)) {
      const usagePct = quotaUsagePercent({
        remainingFraction: bucket.remaining_fraction ?? 1,
        resetTime: bucket.reset_time ?? ""
      });
      const reset = usagePct > 0 ? formatOfficialReset(bucket) : "";
      buckets.push({ label, usagePct, reset });
    } else if (validQuotaAmount(bucket.remaining_amount)) {
      buckets.push({ label, remainingAmount: bucket.remaining_amount, reset: formatOfficialReset(bucket) });
    }
  }
  if (buckets.length === 0) {
    return sawKnownBucket ? noQuota() : null;
  }
  return quotaDisplay(buckets);
}

function mergeFreshCacheQuota(official: QuotaDisplay, cache: QuotaDisplay): QuotaDisplay {
  const cacheWindow = cache.selected;
  const cachedPercent = cacheWindow?.usagePct;
  if (cacheWindow === null || cachedPercent === undefined) {
    return official;
  }
  const windows = official.windows.map(window => {
    if (window.label !== "5h" || window.usagePct === undefined) {
      return window;
    }
    if (cachedPercent <= window.usagePct) {
      return window;
    }
    return { label: window.label, usagePct: cachedPercent, reset: cacheWindow.reset };
  });
  const hasFiveHourWindow = windows.some(window => window.label === "5h");
  if (!hasFiveHourWindow && official.selected?.usagePct !== undefined && cachedPercent > official.selected.usagePct) {
    return cache;
  }
  return quotaDisplay(windows);
}

function quotaDisplay(windows: QuotaWindowDisplay[]): QuotaDisplay {
  // A used-up amount counts as fully used; any other amount has no scale to compare with a percentage.
  const used = (window: QuotaWindowDisplay) => window.remainingAmount === 0 ? 100 : window.usagePct ?? -1;
  let selected = windows[0] ?? null;
  for (const window of windows.slice(1)) {
    if (used(window) > used(selected)) {
      selected = window;
    }
  }
  return { selected, windows };
}

function noQuota(): QuotaDisplay {
  return { selected: null, windows: [] };
}

// Historically (CLI 1.4.x on Pro plans), /usage listed Gemini 4 Argon as a group of its own with a
// weekly limit and no 5-hour one. Current plans (observed on Pro and Ultra with CLI 1.5.15) count
// Argon against the shared Gemini buckets and send no Argon bucket; its absence falls through to
// them, while keeping compatibility whenever a payload or cache still carries the separate bucket.
const argonWeeklyKey = "gemini-argon-wtu-weekly";
// The buckets whose presence tells which of the two a plan is.
const geminiPlanKeys = ["gemini-5h", "gemini-weekly", argonWeeklyKey];

function officialQuotaKeys(modelDisplay: string, quota: Record<string, OfficialQuotaBucket>): Array<{ key: string; label: string }> {
  const normalized = modelDisplay.toLowerCase();
  if (normalized.includes("claude") || normalized.includes("gpt") || normalized.includes("oss")) {
    return [{ key: "3p-5h", label: "5h" }, { key: "3p-weekly", label: "W" }];
  }
  // Orchestrator (X) names its planner, Gemini 4 X; execution always goes to Gemini 4 Hydrogen, which
  // draws on the Gemini buckets. Argon's own weekly bucket would cover the planner's share at most.
  if (normalized.includes("argon") && !normalized.includes("orchestrator") && Object.prototype.hasOwnProperty.call(quota, argonWeeklyKey)) {
    return [{ key: argonWeeklyKey, label: "W" }];
  }
  return [{ key: "gemini-5h", label: "5h" }, { key: "gemini-weekly", label: "W" }];
}

function formatResetClock(reset: unknown): string {
  if (typeof reset !== "string" || reset === "") {
    return "";
  }
  const target = new Date(reset.replace("Z", "+00:00"));
  if (Number.isNaN(target.getTime()) || target.getTime() <= 0) {
    return "";
  }
  return `${pad2(target.getHours())}:${pad2(target.getMinutes())}`;
}

function formatOfficialReset(bucket: OfficialQuotaBucket): string {
  if (Number.isFinite(bucket.reset_in_seconds) && (bucket.reset_in_seconds ?? 0) > 0) {
    return formatResetDuration(bucket.reset_in_seconds ?? 0);
  }
  return formatResetClock(bucket.reset_time ?? "");
}

function formatResetDuration(seconds: number): string {
  let totalMinutes = Math.max(0, Math.trunc(seconds / 60));
  const days = Math.trunc(totalMinutes / (24 * 60));
  totalMinutes -= days * 24 * 60;
  const hours = Math.trunc(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return `${formatInt(days)}d ${formatInt(hours)}h`;
  }
  if (hours > 0) {
    return `${formatInt(hours)}h ${formatInt(minutes)}m`;
  }
  return `${formatInt(minutes)}m`;
}

function contextValue(config: Config, payload: Payload, pct: number): string {
  const tokens = tokenDetail(payload);
  switch (config.contextValue) {
    case "tokens":
      if (tokens !== "") {
        return tokens.replace(/^\(/, "").replace(/\)$/, "");
      }
      break;
    case "both":
      if (tokens !== "") {
        return `${formatInt(pct)}% ${tokens}`;
      }
      break;
  }
  return `${formatInt(pct)}%`;
}

// Since 1.5.30 the percentage uses the session's auto-compaction ceiling, while
// context_window_size remains the raw model capacity. Older percentages included volatile output.
function compactionPercent(payload: Payload): number | undefined {
  const pct = payload.context_window?.used_percentage;
  return typeof pct === "number" && pct >= 0 && pct <= 100 && cliAtLeast(payload.version, 1, 5, 30)
    ? Math.round(pct) : undefined;
}

function contextPercent(payload: Payload): number {
  const effective = compactionPercent(payload);
  if (effective !== undefined) return effective;
  const ctx = payload.context_window;
  const inputTokens = ctx?.total_input_tokens ?? 0;
  const windowSize = ctx?.context_window_size ?? 0;
  if (Number.isFinite(inputTokens) && Number.isFinite(windowSize) && inputTokens > 0 && windowSize > 0) {
    return clampInt(Math.trunc((inputTokens / windowSize) * 100 + 0.5));
  }

  const upstream = ctx?.used_percentage ?? 0;
  if (!Number.isFinite(upstream)) {
    return 0;
  }
  return clampInt(Math.trunc(upstream + 0.5));
}

function usageLabel(config: Config, quota: QuotaDisplay, withBar: boolean, withWindowLabels = config.showQuotaLabels): string {
  if (quota.windows.length > 1) {
    const separator = withWindowLabels ? " | " : " |  ";
    return `Usage ${quota.windows.map(window => usageWindowLabel(config, window, withBar, withWindowLabels)).join(separator)}`;
  }
  const window = quota.selected;
  if (window === null) return "";
  const reset = window.reset === "" ? "" : resetSuffix(config, window.reset);
  return `Usage ${quotaWindowPrefix(window, withWindowLabels)}${quotaBar(config, window, withBar)}${usageValue(config, window)}${reset}`;
}

function usageWindowLabel(config: Config, window: QuotaWindowDisplay, withBar: boolean, withWindowLabels: boolean): string {
  return quotaWindowPrefix(window, withWindowLabels) + quotaBar(config, window, withBar, 10) + usageValue(config, window, true) + inlineResetSuffix(config, window.reset);
}

function quotaWindowPrefix(window: QuotaWindowDisplay, enabled: boolean): string {
  if (!enabled || window.label === "") return "";
  const label = window.label === "W" ? "7d" : window.label;
  return `${label} `;
}

function quotaBar(config: Config, window: QuotaWindowDisplay, withBar: boolean, width?: number): string {
  return withBar && config.showProgressBar && window.usagePct !== undefined ? `${usageBar(config, window.usagePct, width)} ` : "";
}

function usageValue(config: Config, window: QuotaWindowDisplay, inline = false): string {
  if (window.remainingAmount !== undefined) return `${formatQuotaAmount(window.remainingAmount)} left`;
  if (config.usageValue === "remaining") {
    return `${formatInt(100 - window.usagePct)}%${inline ? "" : " left"}`;
  }
  return `${formatInt(window.usagePct)}%`;
}

function usageBar(config: Config, usagePct: number, width = 8): string {
  const fillPct = config.usageValue === "remaining" ? 100 - usagePct : usagePct;
  return progressBarWithColor(fillPct, usagePct, width, config.color);
}

function tokenDetail(payload: Payload): string {
  const ctx = payload.context_window;
  const total = ctx?.total_input_tokens;
  const windowSize = ctx?.context_window_size ?? 0;
  if (typeof total !== "number" || total <= 0 || windowSize <= 0) {
    return "";
  }
  const suffix = compactionPercent(payload) === undefined ? "" : " raw";
  return `(${formatTokens(total)}/${formatTokens(windowSize)}${suffix})`;
}

function formatTokens(n: number): string {
  // From 999,500 the "k" form would round up to "1000k".
  if (n >= 999_500) {
    if (n % 1_000_000 === 0) {
      return `${formatInt(n / 1_000_000)}M`;
    }
    return `${Number((n / 1_000_000).toFixed(1))}M`;
  }
  if (n >= 1000) {
    return `${formatInt((n + 500) / 1000)}k`;
  }
  return formatInt(n);
}

function progressBar(pct: number, width: number, color: boolean): string {
  return progressBarWithColor(pct, pct, width, color);
}

function progressBarWithColor(fillPct: number, colorPct: number, width: number, color: boolean): string {
  fillPct = clampInt(fillPct);
  colorPct = clampInt(colorPct);
  let filled = Math.trunc((fillPct / 100) * width + 0.5);
  if (filled < 0) filled = 0;
  if (filled > width) filled = width;
  const bar = `${"█".repeat(filled)}${"░".repeat(width - filled)}`;
  if (!color) {
    return bar;
  }
  return colorize(bar, percentageColor(colorPct), true);
}

function percentageColor(pct: number): string {
  if (pct >= 90) return colorRed;
  if (pct >= 75) return colorOrange;
  if (pct >= 50) return colorYellow;
  return colorGreen;
}

function state(raw: unknown): string {
  const text = typeof raw === "string" ? raw : "";
  switch (text.toLowerCase()) {
    case "":
    case "idle":
      return "Idle";
    case "thinking":
      return "Thinking";
    case "working":
      return "Working";
    case "tool_use":
      return "Tool";
    case "reviewing":
      return "Reviewing";
    case "initializing":
      return "Initializing";
    case "authenticating":
      return "Auth";
    case "error":
      return "Error";
    default:
      return title(text.replace(/_/g, " "));
  }
}

function stateColor(label: string): string {
  switch (label) {
    case "Idle":
      return colorGreen;
    case "Thinking":
    case "Working":
    case "Tool":
    case "Reviewing":
      return colorYellow;
    case "Error":
      return colorRed;
    case "Auth":
    case "Initializing":
      return colorCyan;
    default:
      return colorCyan;
  }
}

function colorize(input: string, colorCode: string, enabled: boolean): string {
  if (!enabled || input === "") {
    return input;
  }
  return `${colorCode}${input}${colorReset}`;
}

function join(...parts: string[]): string {
  return parts.filter(part => part !== "").join("  ");
}

function joinHeader(...parts: string[]): string {
  return parts.filter(part => part !== "").join(" │ ");
}

function fit(input: string, width: number): string {
  if (width <= 0 || visibleLen(input) <= width) {
    return input;
  }
  return truncateColumns(input, width);
}

function clampInt(n: number): number {
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

function formatInt(n: number): string {
  return Math.trunc(n).toString(10);
}

function pad2(n: number): string {
  if (n < 10) {
    return `0${formatInt(n)}`;
  }
  return formatInt(n);
}

function title(raw: string): string {
  const fields = raw.trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < fields.length; i++) {
    const runes = Array.from(fields[i].toLowerCase());
    if (runes.length > 0 && runes[0] >= "a" && runes[0] <= "z") {
      runes[0] = runes[0].toUpperCase();
    }
    fields[i] = runes.join("");
  }
  if (fields.length === 0) {
    return "Active";
  }
  return fields.join(" ");
}
