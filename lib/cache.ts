import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { CACHE_DIR } from "./config";
import type { Activity } from "./types";

/**
 * Local mode only: collecting takes a couple of minutes, so keep the last
 * result on disk (inside this project, gitignored) and reuse it until the
 * user asks for a refresh.
 */
const file = (year: number) => path.join(CACHE_DIR, `local-activity-${year}.json`);

export async function readCachedActivity(year: number): Promise<{ activity: Activity; savedAt: string } | null> {
  try {
    return JSON.parse(await readFile(file(year), "utf8"));
  } catch {
    return null;
  }
}

export async function writeCachedActivity(activity: Activity) {
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file(activity.year), JSON.stringify({ activity, savedAt: new Date().toISOString() }), {
    mode: 0o600,
  });
}
