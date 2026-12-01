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

// The "content" string of a JSON line that was cut off: everything up to the last whole character or
// escape, decoded as JSON.
function decodeCutContent(line: string): string {
  const match = /"content":\s*"((?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*)/.exec(line);
  return match ? (JSON.parse(`"${match[1]}"`) as string) : "";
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
        // A very large first prompt can cross the read buffer boundary; decode the part that was read.
        const text = line.includes('"USER_INPUT"') ? extractUserRequest(decodeCutContent(line)) : "";
        if (text !== "") return text;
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

// One text file per conversation. Saving a title never reads or rewrites another conversation's, so
// windows that save at the same time need no lock, and one damaged file costs one title.
export function titlesDir(
  env: NodeJS.ProcessEnv = process.env,
  homedir: string = os.homedir()
): string {
  const explicit = env.AGY_HUD_TITLES_DIR;
  if (explicit) {
    return explicit;
  }
  const xdg = env.XDG_CONFIG_HOME;
  if (xdg && path.isAbsolute(xdg)) {
    return path.join(xdg, "agy-hud", "titles");
  }
  if (!homedir) {
    return "";
  }
  return path.join(homedir, ".config", "agy-hud", "titles");
}

const titleExt = ".txt";

function titlePath(conversationId: string, dir: string): string {
  if (!safeConversationId.test(conversationId)) {
    throw new Error("Invalid conversation ID.");
  }
  if (!dir) {
    throw new Error("Could not determine the custom titles directory.");
  }
  return path.join(dir, conversationId + titleExt);
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

// "" when no title is set; throws when there is one that cannot be read.
export function getCustomTitle(conversationId: string, dir: string): string {
  try {
    return sanitizeTitleText(stripBom(fs.readFileSync(titlePath(conversationId, dir), "utf8")));
  } catch (error) {
    if (isMissing(error)) return "";
    throw error;
  }
}

export function setCustomTitle(conversationId: string, title: string, dir: string): string {
  const filePath = titlePath(conversationId, dir);
  const clean = sanitizeTitleText(title);
  if (clean === "") {
    throw new Error("Summary text must not be empty.");
  }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = path.join(dir, `.${conversationId}.${process.pid}.${Date.now()}.tmp`);
  try {
    fs.writeFileSync(tmpPath, `${clean}\n`, { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  } catch (error) {
    fs.rmSync(tmpPath, { force: true });
    throw error;
  }
  return clean;
}

export function clearCustomTitle(conversationId: string, dir: string): boolean {
  try {
    fs.unlinkSync(titlePath(conversationId, dir));
    return true;
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

export function listCustomTitles(dir: string): Array<[string, string]> {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
  return names
    .filter(name => name.endsWith(titleExt))
    .map(name => name.slice(0, -titleExt.length))
    .filter(id => safeConversationId.test(id))
    .sort()
    .map((id): [string, string] => [id, getCustomTitle(id, dir)])
    .filter(([, title]) => title !== "");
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
