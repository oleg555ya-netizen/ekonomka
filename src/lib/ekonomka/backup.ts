import type { AppState } from "./types";
import { upgradeState } from "./upgrade";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Accepts a saved `ekonomka.json` backup. Broken files return null and leave the current household untouched. */
export function parseImportedBackup(raw: string): AppState | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!isRecord(value)) return null;
    if (value.version !== 2 && value.version !== 3) return null;
    if (!Array.isArray(value.products) || !Array.isArray(value.list) || !isRecord(value.settings)) return null;
    const next = upgradeState(value as AppState);
    if (!next || (next.version !== 2 && next.version !== 3) || !Array.isArray(next.products) || !Array.isArray(next.list) || !next.settings) {
      return null;
    }
    return next;
  } catch {
    return null;
  }
}
