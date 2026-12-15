// Unknown and prerelease formats stay on the legacy path. A session may predate the agy on PATH.
export function cliAtLeast(version: unknown, major: number, minor: number, patch: number): boolean {
  if (typeof version !== "string" || !/^v?\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)) return false;
  const [a, b, c] = version.replace(/^v/, "").split(".").map(Number);
  return a !== major ? a > major : b !== minor ? b > minor : c >= patch;
}
