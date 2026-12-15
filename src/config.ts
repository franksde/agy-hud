import fs from "node:fs";

export type TitleSource = "title" | "auto" | "first_prompt" | "both";
export type TitlePriority = "low" | "high";

export interface Config {
  showModel: boolean;
  showProgressBar: boolean;
  multiline: boolean;
  color: boolean;
  showGitBranch: boolean;
  showCWD: boolean;
  showAgentState: boolean;
  showCost: boolean;
  showTitle: boolean;
  titleSource: TitleSource;
  titleMaxColumns: number;
  titlePriority: TitlePriority;
  showMode: boolean;
  showIcons: boolean;
  showTokens: boolean;
  showTokenSpeed: boolean;
  contextValue: string;
  usageValue: string;
  showQuotaLabels: boolean;
  debug: boolean;
}

export function defaultConfig(): Config {
  return {
    showModel: true,
    showProgressBar: true,
    multiline: true,
    color: true,
    showGitBranch: true,
    showCWD: true,
    showAgentState: true,
    showCost: true,
    showTitle: false,
    titleSource: "title",
    titleMaxColumns: 24,
    titlePriority: "low",
    showMode: true,
    showIcons: true,
    showTokens: false,
    showTokenSpeed: false,
    contextValue: "percent",
    usageValue: "remaining",
    showQuotaLabels: false,
    debug: false
  };
}

export function loadFromPaths(paths: string[]): Config {
  for (const configPath of paths) {
    let raw: string;
    try {
      raw = fs.readFileSync(configPath, "utf8");
    } catch {
      continue;
    }
    return parseConfig(raw);
  }
  return defaultConfig();
}

export function parseConfig(raw: string): Config {
  try {
    return merge(defaultConfig(), JSON.parse(stripBom(raw)));
  } catch {
    return defaultConfig();
  }
}

// Notepad and Windows PowerShell's Set-Content -Encoding utf8 start a UTF-8 file with a byte order
// mark, which JSON.parse rejects.
export function stripBom(text: string): string {
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
}

function merge(base: Config, patch: Record<string, unknown>): Config {
  if (typeof patch.show_model === "boolean") base.showModel = patch.show_model;
  if (typeof patch.show_progress_bar === "boolean") base.showProgressBar = patch.show_progress_bar;
  if (typeof patch.multiline === "boolean") base.multiline = patch.multiline;
  if (typeof patch.color === "boolean") base.color = patch.color;
  if (typeof patch.show_git_branch === "boolean") base.showGitBranch = patch.show_git_branch;
  if (typeof patch.show_cwd === "boolean") base.showCWD = patch.show_cwd;
  if (typeof patch.show_agent_state === "boolean") base.showAgentState = patch.show_agent_state;
  if (typeof patch.show_cost === "boolean") base.showCost = patch.show_cost;
  if (typeof patch.show_title === "boolean") base.showTitle = patch.show_title;
  if (
    patch.title_source === "title" ||
    patch.title_source === "auto" ||
    patch.title_source === "first_prompt" ||
    patch.title_source === "both"
  ) {
    base.titleSource = patch.title_source;
  }
  if (
    typeof patch.title_max_columns === "number" &&
    Number.isFinite(patch.title_max_columns) &&
    patch.title_max_columns >= 8
  ) {
    base.titleMaxColumns = Math.min(200, Math.trunc(patch.title_max_columns));
  }
  if (patch.title_priority === "low" || patch.title_priority === "high") {
    base.titlePriority = patch.title_priority;
  }
  if (typeof patch.show_mode === "boolean") base.showMode = patch.show_mode;
  if (typeof patch.show_icons === "boolean") base.showIcons = patch.show_icons;
  if (typeof patch.show_tokens === "boolean") base.showTokens = patch.show_tokens;
  if (typeof patch.show_token_speed === "boolean") base.showTokenSpeed = patch.show_token_speed;
  if (typeof patch.context_value === "string" && patch.context_value !== "") base.contextValue = patch.context_value;
  if (typeof patch.usage_value === "string" && patch.usage_value !== "") base.usageValue = patch.usage_value;
  if (typeof patch.show_quota_labels === "boolean") base.showQuotaLabels = patch.show_quota_labels;
  if (typeof patch.debug === "boolean") base.debug = patch.debug;
  return base;
}
