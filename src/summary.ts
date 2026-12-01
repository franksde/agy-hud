import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { stripBom, TitleSource } from "./config";

export const safeConversationId = /^[0-9A-Za-z_-]{1,128}$/;

// The summary is free text the user or the model chose, so it is reduced to one plain line: control
// characters (newlines, ESC/OSC sequences, BEL) would otherwise break the HUD layout or reach the
// terminal as commands. Format characters (bidi overrides, zero-width spaces) are dropped, so an
// invisible title cannot take up columns or reorder the line. ZWNJ, ZWJ and tag characters stay: they
// shape visible text (word breaks, ZWJ emoji, subdivision flags) and cost no columns of their own.
export function sanitizeTitleText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/\p{Cc}/gu, " ")
    .replace(/(?![\u200C\u200D\u{E0020}-\u{E007F}])\p{Cf}/gu, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

export function extractUserRequest(content: string): string {
  const reqMatch = content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
  let body: string;
  if (reqMatch && reqMatch[1]) {
    body = reqMatch[1];
  } else {
    const openIdx = content.indexOf("<USER_REQUEST>");
    if (openIdx >= 0) {
      body = content.slice(openIdx + "<USER_REQUEST>".length);
    } else {
      body = content
        .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/g, " ")
        .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/g, " ");
    }
  }
  return sanitizeTitleText(body.replace(/https?:\/\/(?:www\.)?/gi, ""));
}

export interface ReadFirstPromptOptions {
  homedir?: string;
  brainDir?: string;
  maxBytes?: number;
}

export function resolveTranscriptPath(
  conversationId: unknown,
  homedir: string = os.homedir(),
  brainDir?: string
): string | null {
  if (typeof conversationId !== "string" || !safeConversationId.test(conversationId)) {
    return null;
  }
  const base = brainDir || (homedir ? path.join(homedir, ".gemini", "antigravity-cli", "brain") : "");
  return base ? path.join(base, conversationId, ".system_generated", "logs", "transcript.jsonl") : null;
}

// Reads only the leading bytes of the conversation transcript to locate the first USER_INPUT entry,
// avoiding full-file scans on long sessions while staying well within the status-line time budget.
export function readFirstUserPrompt(conversationId: unknown, opts: ReadFirstPromptOptions = {}): string {
  const transcriptPath = resolveTranscriptPath(conversationId, opts.homedir, opts.brainDir);
  if (!transcriptPath) return "";
  const maxBytes = opts.maxBytes ?? 16384;
  let fd: number | undefined;
  try {
    fd = fs.openSync(transcriptPath, "r");
    const buf = Buffer.alloc(maxBytes);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    if (bytesRead <= 0) return "";
    const chunk = buf.toString("utf8", 0, bytesRead);
    for (const line of chunk.split("\n")) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line) as { type?: unknown; content?: unknown };
        if (entry && entry.type === "USER_INPUT" && typeof entry.content === "string") {
          const text = extractUserRequest(entry.content);
          if (text !== "") return text;
        }
      } catch {
        // A very large first prompt can cross the read buffer boundary; extract its prefix directly.
        if (line.includes('"USER_INPUT"') && line.includes("<USER_REQUEST>")) {
          const marker = "<USER_REQUEST>";
          const start = line.indexOf(marker);
          if (start >= 0) {
            let raw = line.slice(start + marker.length);
            const endTag = raw.indexOf("</USER_REQUEST>");
            if (endTag >= 0) raw = raw.slice(0, endTag);
            raw = raw
              .replace(/\\n/g, " ")
              .replace(/\\r/g, " ")
              .replace(/\\t/g, " ")
              .replace(/\\"/g, '"')
              .replace(/\\\\/g, "\\");
            const text = sanitizeTitleText(raw.replace(/https?:\/\/(?:www\.)?/gi, ""));
            if (text !== "") return text;
          }
        }
      }
    }
  } catch {
    return "";
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
  return "";
}

export function titlesFilePath(
  env: NodeJS.ProcessEnv = process.env,
  homedir: string = os.homedir()
): string {
  const explicit = env.AGY_HUD_TITLES;
  if (explicit) {
    return explicit;
  }
  const xdg = env.XDG_CONFIG_HOME;
  if (xdg && path.isAbsolute(xdg)) {
    return path.join(xdg, "agy-hud", "titles.json");
  }
  if (!homedir) {
    return "";
  }
  return path.join(homedir, ".config", "agy-hud", "titles.json");
}

export function loadCustomTitles(filePath: string): Record<string, string> {
  if (!filePath) return {};
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(stripBom(raw)) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, string> = {};
    for (const [id, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!safeConversationId.test(id)) continue;
      const clean = sanitizeTitleText(val);
      if (clean !== "") {
        out[id] = clean;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeCustomTitles(filePath: string, titles: Record<string, string>): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(titles, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

export function getCustomTitle(conversationId: unknown, filePath: string): string {
  if (typeof conversationId !== "string" || !safeConversationId.test(conversationId)) {
    return "";
  }
  const titles = loadCustomTitles(filePath);
  return titles[conversationId] ?? "";
}

export function setCustomTitle(conversationId: string, title: string, filePath: string): string {
  if (!safeConversationId.test(conversationId)) {
    throw new Error("Invalid conversation ID.");
  }
  if (!filePath) {
    throw new Error("Could not determine custom titles file path.");
  }
  const clean = sanitizeTitleText(title);
  if (clean === "") {
    throw new Error("Summary text must not be empty.");
  }
  const titles = loadCustomTitles(filePath);
  titles[conversationId] = clean;
  writeCustomTitles(filePath, titles);
  return clean;
}

export function clearCustomTitle(conversationId: string, filePath: string): boolean {
  if (!safeConversationId.test(conversationId)) {
    throw new Error("Invalid conversation ID.");
  }
  if (!filePath) {
    return false;
  }
  const titles = loadCustomTitles(filePath);
  if (!Object.prototype.hasOwnProperty.call(titles, conversationId)) {
    return false;
  }
  delete titles[conversationId];
  writeCustomTitles(filePath, titles);
  return true;
}

export function listCustomTitles(filePath: string): Array<[string, string]> {
  return Object.entries(loadCustomTitles(filePath));
}

export interface ResolveTitleInput {
  conversationTitle?: unknown;
  firstPrompt?: string;
  customTitle?: string;
  envTitle?: string;
  source?: TitleSource;
}

export function resolveTitle(input: ResolveTitleInput): string {
  const envText = sanitizeTitleText(input.envTitle);
  if (envText !== "") return envText;
  const customText = sanitizeTitleText(input.customTitle);
  if (customText !== "") return customText;

  const title = sanitizeTitleText(input.conversationTitle);
  const prompt = sanitizeTitleText(input.firstPrompt);
  const source = input.source ?? "title";

  if (source === "first_prompt") {
    return prompt || title;
  }
  if (source === "auto") {
    return title || prompt;
  }
  if (source === "both") {
    if (title !== "" && prompt !== "" && title !== prompt) {
      return `${title} · ${prompt}`;
    }
    return title || prompt;
  }
  return title;
}
